// The Worker: serves the page and runs the rooms.
// GameRoom is a thin shell around CrewSession (the rules, in ../cabin-crew-core). See ../PROTOCOL.md section 7.
import { routeRoom } from './sdk/router.js';
import { FortalRoom } from './sdk/room.js';
import { CrewSession } from '../../cabin-crew-core/src/session.js';
import { CABIN_PLANS } from '../../cabin-crew-core/src/cabin-plan.js';
import { checkLayout, LAYOUT_KEY } from './layout.js';

export default {
  async fetch(request, env) {
    return (await routeRoom(request, env, { aud: env.FORTAL_AUD, rooms: env.ROOMS })) ?? env.ASSETS.fetch(request);
  },
};

const TICK_MS = 250;
const RATE = 20; // intents a second per player (a burst of RATE is allowed)
const INTENTS = new Set(['seat', 'ready', 'start', 'act', 'cart', 'again', 'skip', 'talk', 'part', 'fx', 'put']);
const short = (v) => v == null || (typeof v === 'string' && v.length <= 40);

/** What is wrong with this intent's shape, if anything. (CrewSession checks the meaning.) */
function shapeError(msg) {
  if (msg.t === 'seat' && !(typeof msg.station === 'string' && msg.station.length <= 8)) return 'bad_station';
  if (msg.t === 'start' && !(msg.cabin == null || Object.hasOwn(CABIN_PLANS, msg.cabin))) return 'bad_target'; // (the host's cabin plan)
  if (msg.t === 'act' && !(typeof msg.id === 'string' && msg.id.length <= 40)) return 'bad_action';
  if (msg.t === 'act' && !short(msg.target)) return 'bad_target';
  if (msg.t === 'part' && !(typeof msg.key === 'string' && msg.key.length <= 24 && typeof msg.u === 'number')) return 'bad_target';
  if (msg.t === 'fx' && !(typeof msg.id === 'string' && msg.id.length <= 16)) return 'bad_target';
  if (msg.t === 'put' && !(typeof msg.id === 'string' && msg.id.length <= 40 && (msg.at === null || (Array.isArray(msg.at) && msg.at.length === 8)))) return 'bad_target';
  if (msg.t === 'cart' && msg.do !== 'take' && msg.do !== 'park') return 'bad_action';
  if (msg.t === 'cart' && msg.do === 'park' && !(Number.isFinite(msg.x) && Number.isFinite(msg.z))) return 'bad_target';
  if (msg.t === 'talk' && !(typeof msg.seat === 'string' && msg.seat.length <= 4 && typeof msg.q === 'string' && msg.q.length <= 12)) return 'bad_target';
  if (msg.t === 'talk' && !(msg.item == null || (typeof msg.item === 'string' && msg.item.length <= 16))) return 'bad_target';
  return null;
}

/** The room's dev switches, from its name. Only with CC_DEV=on (local .dev.vars); production has none. */
function roomConfig(name, env) {
  if (env?.CC_DEV !== 'on') return { dev: false, speed: 1, seed: null };
  const seed = /-s(\d+)/.exec(name ?? '')?.[1];
  return { dev: true, speed: name?.startsWith('x10-') ? 10 : 1, seed: seed != null ? Number(seed) : null };
}

export class GameRoom extends FortalRoom {
  maxPlayers = 8;
  saved = ['seat'];

  constructor(ctx, env) {
    super(ctx, env);
    this.layout = null; // the host's tape marks (worker/layout.js): kept in storage, it outlives a session
    ctx.blockConcurrencyWhile(async () => { this.layout = (await ctx.storage.get(LAYOUT_KEY)) ?? null; });
  }

  /** The host's layout (or null): kept, and sent to everyone. */
  setLayout(layout) {
    this.layout = layout;
    if (layout) this.ctx.storage.put(LAYOUT_KEY, layout);
    else this.ctx.storage.delete(LAYOUT_KEY);
    this.broadcast({ t: 'layout', layout });
  }

  /** The SDK forgets an empty room's storage after a while; the layout stays (the same room tomorrow). */
  async alarm() {
    await super.alarm();
    if (this.layout && !(await this.ctx.storage.get(LAYOUT_KEY))) await this.ctx.storage.put(LAYOUT_KEY, this.layout);
  }

  /** The layout's messages ({ t:'layout' } from a player, { t:'layoutClear' }): true when it was one. */
  layoutMessage(me, msg, now) {
    if (me.spec) return msg.t === 'layout' || msg.t === 'layoutClear';
    if (msg.t === 'layoutClear') { if (this.layout) this.setLayout(null); return true; }
    if (msg.t !== 'layout') return false;
    const layout = checkLayout(msg.layout);
    if (layout) this.setLayout({ ...layout, by: me.name ?? '', at: now });
    return true;
  }

  async fetch(request) {
    const name = new URL(request.url).pathname.split('/')[3];
    if (name) this.roomName = decodeURIComponent(name).toLowerCase();
    return super.fetch(request);
  }

  /** The session, made on first use. After the object restarted (hibernation) it rebuilds from the open sockets, in the lobby. */
  room() {
    if (this.session) return this.session;
    // the name also rides in every player's record, for a wake-up that came from a message and not a fetch
    this.roomName ??= this.players().find((p) => p.room)?.room ?? '';
    this.session = new CrewSession(roomConfig(this.roomName, this.env));
    this.bucket = new Map();
    for (const ws of this.ctx.getWebSockets()) {
      const me = ws.deserializeAttachment();
      if (!me || me.spec) continue;
      this.session.join(me.id, me.name, me.seat);
      this.keepSeat(ws, me);
    }
    return this.session;
  }

  /** Keep the player's station (and the room's name) in their record, so a reconnect or a restart gets it back. */
  keepSeat(ws, me) {
    const seat = this.session.seatOf(me.id);
    if (seat === me.seat && me.room === this.roomName) return;
    me.seat = seat;
    me.room = this.roomName;
    this.update(ws, me);
  }

  /** The ticker stops by itself when the room is empty; this starts it again (no-op while it runs). */
  tick() {
    this.startTicker(TICK_MS, (now) => { this.room().tick(now); this.pump(now); });
  }

  /** Send what changed: events, then the new snapshot. */
  pump(now = Date.now()) {
    const s = this.room();
    const { events, changed } = s.flush();
    if (events.length) this.broadcast({ t: 'cc-ev', events });
    if (changed) this.broadcast({ t: 'cc', state: s.snapshot(now) });
  }

  welcomeExtra() {
    return { cc: this.room().snapshot(Date.now()), layout: this.layout };
  }

  onJoin(me, ws) {
    const s = this.room();
    if (!s.players.has(me.id)) s.join(me.id, me.name, me.seat); // (room() may have just rebuilt itself, this socket included)
    this.keepSeat(ws, me);
    this.tick();
    this.pump(); // the welcome went out before this join: everyone, the newcomer too, gets a snapshot with them in it
  }

  onLeave(me) {
    this.room().leave(me.id);
    this.bucket.delete(me.id);
    this.pump(); // (in a flight their station is a helper's from now on)
  }

  onSpectate(me) {
    this.room().leave(me.id);
    this.pump();
  }

  onMessage(ws, me, msg, now) {
    if (this.layoutMessage(me, msg, now)) return true;
    if (!INTENTS.has(msg.t)) return false;
    const s = this.room();
    this.tick();
    const n = typeof msg.n === 'number' && Number.isFinite(msg.n) ? msg.n : undefined;
    const reply = (r) => { try { ws.send(JSON.stringify({ t: 'cc-re', n, ...r })); } catch { /* gone */ } };

    // a token bucket per player: RATE a second, bursts up to RATE
    const b = this.bucket.get(me.id) ?? { tokens: RATE, at: now };
    b.tokens = Math.min(RATE, b.tokens + ((now - b.at) / 1000) * RATE);
    b.at = now;
    this.bucket.set(me.id, b);
    if (b.tokens < 1) { reply({ ok: false, reason: 'too_fast' }); return true; }
    b.tokens -= 1;

    const bad = shapeError(msg);
    if (bad) { reply({ ok: false, reason: bad }); return true; }
    const intent = { t: msg.t };
    if (msg.t === 'seat') intent.station = msg.station;
    if (msg.t === 'ready') intent.on = !!msg.on;
    if (msg.t === 'cart') { intent.do = msg.do; intent.x = msg.x; intent.z = msg.z; }
    if (msg.t === 'act') { intent.id = msg.id; intent.target = msg.target ?? null; }
    if (msg.t === 'talk') { intent.seat = msg.seat; intent.q = msg.q; intent.item = msg.item ?? null; }
    if (msg.t === 'part') { intent.key = msg.key; intent.u = msg.u; }
    if (msg.t === 'fx') intent.id = msg.id;
    if (msg.t === 'put') { intent.id = msg.id; intent.at = msg.at; }

    const r = s.intent(me.id, intent, now);
    this.keepSeat(ws, me);
    reply(r);
    this.pump(now);
    return true;
  }
}
