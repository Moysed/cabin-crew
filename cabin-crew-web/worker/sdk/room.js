// Fortal Game SDK · server/room.js
// A multiplayer room as a Cloudflare Durable Object, the way Rustline and Destiny Star run theirs:
//   - WebSockets with the hibernation API; each player's record lives in their socket's attachment
//   - join / welcome / leave, reconnects (the same tab key gets its saved fields back, even after the room restarted)
//   - positions relayed ('s'), voice relayed ('rtc'), ping / pong, idle players dropped
//   - Fortal OS: a verified player (sub, name) when the router (routeRoom) checked a launch token
// Your game extends it:
//   export class GameRoom extends FortalRoom {
//     onMessage(ws, me, msg, now) { if (msg.t === 'cast') { ...; return true; } }   // your messages
//     onJoin(me) {} onLeave(me) {} welcomeExtra() { return { doors: this.doors }; }
//     saved = ['house', 'score'];   // player fields kept through reconnects (by tab key)
//   }
// Protocol (JSON):
//   client → room  { t:'s', p:[x,y,z], y, rm, h?, l?, r? }  { t:'ping', c }  { t:'rtc', to, d }  { t:'set', data }
//   room → client  { t:'welcome', id, you, players, now, ...welcomeExtra() }  { t:'join', player }  { t:'leave', id }
//                  { t:'s', id, ... }  { t:'pong', c }  { t:'rtc', from, d }  { t:'set', id, data }
//                  { t:'pos', p }   (to one player: onPosition moved them, e.g. snapped back)
import { DurableObject } from 'cloudflare:workers';

const IDLE_TIMEOUT = 90 * 1000; // silent longer than this (clients ping every 2 s): gone
const IDLE_CHECK = 30 * 1000;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const vec = (a, n, lim) => (Array.isArray(a) && a.length === n ? a.map((v) => Math.max(-lim, Math.min(lim, num(v)))) : undefined);
export const cleanName = (s, max = 16) => String(s ?? '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, max);

export class FortalRoom extends DurableObject {
  /** Player fields kept through reconnects (saved by tab key). */
  saved = [];
  /** Max players in a room. */
  maxPlayers = 16;

  constructor(ctx, env) {
    super(ctx, env);
    this.positions = new Map(); // id -> [x, y, z]: the last accepted
    this.positionAt = new Map(); // id -> ms: when that one was accepted
    this.realmOf = new Map(); // id -> the linked scene they're in
    this.lastSeen = new Map();
  }

  // ---------------------------------------------------------------- hooks (override in your room)

  /** 0.10: someone became a spectator ({ t: 'spectate' }): their messages and positions are ignored from now on. */
  onSpectate(me, ws) {}

  /** 0.10: the players taking part (not the spectators): use it for "everyone's ready", counts, "the room's empty". */
  activePlayers() { return this.players().filter((p) => !p.spec); }

  /** A player joined (after the welcome). */
  onJoin(me, ws) {}
  /** A player left. */
  onLeave(me) {}
  /** Your game's messages. Return true when handled. */
  onMessage(ws, me, msg, now) { return false; }
  /**
   * Every position update ('s'), before it's kept or relayed: check it (bounds, speed). p: [x, y, z] (numbers);
   * msg: the message as sent; this.positions / this.positionAt still hold the last accepted one.
   * Return true (or nothing): accept it. false: drop it (nothing kept, nothing relayed). [x, y, z]: accept that instead,
   * relayed to everyone and sent back to the sender as { t:'pos', p } (move them there, or they drift).
   */
  onPosition(ws, me, p, msg, now) { return true; }
  /** Extra fields for the welcome (the room's current state for a newcomer). */
  welcomeExtra(me) { return {}; }
  /** The public part of a player (what everyone sees). */
  publicInfo(p) { return { id: p.id, name: p.name, verified: !!p.fortal, data: p.data ?? {} }; }

  // ---------------------------------------------------------------- helpers

  players() { return this.ctx.getWebSockets().map((ws) => ws.deserializeAttachment()).filter(Boolean); }

  socketFor(id) { return this.ctx.getWebSockets().find((ws) => ws.deserializeAttachment()?.id === id); }

  broadcast(msg, except) {
    const data = typeof msg === 'string' ? msg : JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except || !ws.deserializeAttachment()) continue;
      try { ws.send(data); } catch { /* gone */ }
    }
  }

  /** Change a player's record (kept in their socket) and, for saved fields, in storage. */
  update(ws, me) {
    ws.serializeAttachment(me);
    if (me.key && this.saved.length) this.ctx.storage.put(`p:${me.key}`, Object.fromEntries(this.saved.map((k) => [k, me[k] ?? null])));
  }

  /** Run fn every ms while anyone is in the room (stops when it's empty). */
  startTicker(ms, fn) {
    if (this.ticker) return;
    this.ticker = setInterval(() => { if (!this.players().length) { clearInterval(this.ticker); this.ticker = null; return; } fn(Date.now()); }, ms);
  }

  // ---------------------------------------------------------------- connection

  async fetch(request) {
    const url = new URL(request.url), now = Date.now();
    if (url.pathname.endsWith('/info')) return Response.json({ players: this.players().length });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
    this.dropIdle(now);
    const key = /^[A-Za-z0-9]{8,40}$/.test(url.searchParams.get('key') ?? '') ? url.searchParams.get('key') : null;
    let previous = null;
    if (key) { // a reconnect while the old connection still hangs around: take it over
      const ghost = this.ctx.getWebSockets().find((ws) => ws.deserializeAttachment()?.key === key);
      if (ghost) { previous = ghost.deserializeAttachment(); this.leave(ghost, true); }
    }
    if (!previous && this.players().length >= this.maxPlayers) return new Response('Room full', { status: 403 });
    const saved = key && !previous ? await this.ctx.storage.get(`p:${key}`) : null;
    await this.ctx.storage.deleteAlarm();
    let fortal = null;
    try { fortal = JSON.parse(request.headers.get('x-fortal') ?? 'null'); } catch { /* none */ }
    const [client, server] = Object.values(new WebSocketPair());
    const id = crypto.randomUUID().slice(0, 8);
    const me = {
      id, key,
      name: cleanName(fortal?.name ?? url.searchParams.get('name')) || `Player-${id.slice(0, 3)}`,
      fortal: fortal?.sub ?? null,
      data: {},
      ...Object.fromEntries(this.saved.map((k) => [k, previous?.[k] ?? saved?.[k] ?? null])),
    };
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(me);
    this.lastSeen.set(id, now);
    this.ctx.storage.setAlarm(now + IDLE_CHECK);
    const others = this.players().filter((p) => p.id !== id);
    server.send(JSON.stringify({ t: 'welcome', id, you: this.publicInfo(me), players: others.map((p) => this.publicInfo(p)), now, ...(fortal?.session ? { session: fortal.session } : {}), ...this.welcomeExtra(me) }));
    this.broadcast({ t: 'join', player: this.publicInfo(me), rejoin: !!(previous || saved) }, server);
    this.onJoin(me, server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 16384) return;
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg !== 'object' || Array.isArray(msg) || typeof msg.t !== 'string') return; // ('null', '[]', '5': not a message)
    if (msg.t !== 'rtc' && raw.length > 4096) return;
    const me = ws.deserializeAttachment();
    if (!me) { try { ws.close(4001, 'idle'); } catch { /* gone */ } return; }
    const now = Date.now();
    this.lastSeen.set(me.id, now);
    switch (msg.t) {
      case 'spectate': { // 0.10: a spectator from now on (a booth TV, a stream): no say in the game (below), data.spec for everyone
        me.spec = true;
        me.data = { ...me.data, spec: true };
        this.update(ws, me);
        this.broadcast({ t: 'set', id: me.id, data: { spec: true } });
        this.onSpectate(me, ws);
        return;
      }
      case 's': { // where they are: to everyone else
        if (me.spec || !Array.isArray(msg.p)) return; // (a spectator has no place in the game)
        let p = msg.p.slice(0, 3).map(num);
        const ok = this.onPosition(ws, me, p, msg, now);
        if (ok === false) return;
        if (Array.isArray(ok)) { p = ok.slice(0, 3).map(num); try { ws.send(JSON.stringify({ t: 'pos', p })); } catch { /* gone */ } }
        this.positions.set(me.id, p);
        this.positionAt.set(me.id, now);
        this.realmOf.set(me.id, num(msg.rm) | 0);
        this.broadcast({ t: 's', id: me.id, p, y: num(msg.y), x: num(msg.x), rm: num(msg.rm) | 0, h: vec(msg.h, 7, 1000), l: vec(msg.l, 7, 1000), r: vec(msg.r, 7, 1000), ...(msg.e && typeof msg.e === 'object' ? { e: msg.e } : {}) }, ws);
        return;
      }
      case 'ping': ws.send(JSON.stringify({ t: 'pong', c: msg.c })); return;
      case 'rtc': { // voice: pass a call offer / answer / network candidate to that one player
        const to = typeof msg.to === 'string' && msg.to !== me.id ? this.socketFor(msg.to) : null;
        if (to) try { to.send(JSON.stringify({ t: 'rtc', from: me.id, d: msg.d })); } catch { /* gone */ }
        return;
      }
      case 'set': { // public per-player data (a look, an outfit...): small, kept, sent to everyone
        if (me.spec || !msg.data || typeof msg.data !== 'object' || JSON.stringify(msg.data).length > 1024) return;
        me.data = { ...me.data, ...msg.data };
        this.update(ws, me);
        this.broadcast({ t: 'set', id: me.id, data: msg.data });
        return;
      }
      default: if (!me.spec) this.onMessage(ws, me, msg, now); // (a spectator's messages never reach your game)
    }
  }

  async webSocketClose(ws) { this.leave(ws); }
  async webSocketError(ws) { this.leave(ws); }

  leave(ws, replaced = false) {
    const me = ws.deserializeAttachment();
    if (!me) return;
    ws.serializeAttachment(null);
    this.lastSeen.delete(me.id);
    this.positions.delete(me.id);
    this.positionAt.delete(me.id);
    this.realmOf.delete(me.id);
    this.onLeave(me);
    this.broadcast({ t: 'leave', id: me.id, quiet: replaced });
    try { ws.close(1000, 'bye'); } catch { /* gone */ }
    if (!this.players().length) this.ctx.storage.setAlarm(Date.now() + 10 * 60 * 1000); // empty: forget it in a while
  }

  dropIdle(now) {
    for (const ws of this.ctx.getWebSockets()) {
      const id = ws.deserializeAttachment()?.id;
      if (!id) continue;
      const seen = this.lastSeen.get(id);
      if (seen === undefined) this.lastSeen.set(id, now);
      else if (now - seen > IDLE_TIMEOUT) { try { ws.close(4001, 'idle'); } catch { /* gone */ } this.leave(ws); }
    }
  }

  async alarm() {
    if (!this.players().length) return this.ctx.storage.deleteAll();
    this.dropIdle(Date.now());
    if (this.players().length) this.ctx.storage.setAlarm(Date.now() + IDLE_CHECK);
  }
}
