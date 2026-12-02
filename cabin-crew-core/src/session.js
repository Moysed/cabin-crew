// One game room's brain: who sits where, the flight clock, the helper crew, and the state
// of the cabin that every player sees. Plain JS: the Cloudflare room and the offline
// in-tab room both wrap this same class. See PROTOCOL.md for the messages.
//
// The rule: a player's device only asks ("I pulled the arm lever on L1"). This class
// decides what happened and everyone shows the result.

import { Flight, PHASES, searchZones } from './flight.js';
import { CABIN_PLANS, cabinPlan } from './cabin-plan.js';
import { createTalk, QUESTIONS, passLine } from './talk.js';
import { blankTally, crewReport } from './awards.js';

// how long a passenger's answer stays over their head (flight seconds): long enough to read it
const bubbleFor = (line) => Math.min(11, Math.max(5, 4 + Math.max(line.en.length, line.th.length * 1.3) / 9));

export const STATIONS = [
  { station: 'L1', role: 'purser', name: { en: 'Purser', th: 'Purser' } },
  { station: 'R1', role: 'fa', name: { en: 'Crew R1', th: 'ลูกเรือ R1' } },
  { station: 'L2', role: 'fa', name: { en: 'Crew L2', th: 'ลูกเรือ L2' } },
  { station: 'R2', role: 'fa', name: { en: 'Crew R2', th: 'ลูกเรือ R2' } },
];
const OPPOSITE = { L1: 'R1', R1: 'L1', L2: 'R2', R2: 'L2' };
const GROUND = { id: 'ground', role: 'ground', station: null };

// The drinks cart is one shared thing: the room knows who pushes it and where it was last parked.
// While someone pushes it, every screen draws it in front of that player, so its place is not sent 20 times a second.
export const CART_HOME = { x: 0.82, z: -4.56 };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// (the briefing used to be a short wait before it had content; the name stays for the callers)
export const GREYBOX_PHASES = PHASES;
// When the Purser takes the crew to the aircraft, the briefing ends this long after: time to walk the jet bridge.
export const WALK_TO_AIRCRAFT = 15;

// The phases before the passengers come on board: nobody to talk to yet.
export const NO_PASSENGERS = new Set(['briefing', 'preflight']);

// what a 'part' and an 'fx' intent may name (the screens' keys: PROTOCOL.md)
const PART_KEY = /^(back|tray|bin|shade|oven|drawer|locker|carrier):[A-Za-z0-9:-]{1,12}$/;
const FX_ID = /^(tap|flush|gtap|gknob|brew):[A-Z]$/;
const LOOK_KEY = /^((pocket|under):[1-9]:-?1|lav:[DE])$/; // what a 'look' intent may name (the search: flight.js SEARCH_ZONES)
const ITEM_ID = /^[A-Za-z0-9:_-]{1,40}$/;

const NPC = {
  actionTime: 3, // seconds a helper takes to do one thing
  ownDelay: 1.5, // wait before doing a step that is plainly theirs
  crossDelay: 10, // wait for the human opposite before cross-checking for them
  jobDelay: 6, // wait before taking one of the three fire jobs
  helpDelay: 8, // wait before helping with a step anyone can do
  serviceDelay: 35, // passengers are the players' job: helpers step in late, so ignored passengers do notice
  groundDelay: 3, // the ground staff signal comes this long after the doors are ready
};

export class CrewSession {
  constructor({ seed = null, speed = 1, phases = GREYBOX_PHASES, random = Math.random, dev = false } = {}) {
    Object.assign(this, { fixedSeed: seed, speed, phases, random, dev });
    this.v = 0;
    this.phase = 'lobby'; // lobby | flight | debrief
    this.players = new Map(); // id -> { id, name, ready }
    this.seats = Object.fromEntries(STATIONS.map((s) => [s.station, null])); // station -> player id
    this.flight = null;
    this.world = null;
    this.result = null;
    this.rows = null;
    this.events = [];
    this.changed = true;
  }

  // ------------------------------------------------------------------ players and seats

  seatOf(id) {
    return STATIONS.find((s) => this.seats[s.station] === id)?.station ?? null;
  }

  /** A player arrives. They get the seat they ask for if it is free, else the next free one. */
  join(id, name, want = null) {
    this.players.set(id, { id, name: String(name ?? '').slice(0, 16) || 'Crew', ready: false });
    const free = (st) => st && st in this.seats && this.seats[st] == null;
    const station = free(want) ? want : STATIONS.map((s) => s.station).find(free) ?? null;
    if (station) this.seats[station] = id;
    this.#touch({ type: 'joined', player: id, station });
    return station;
  }

  /** A player is gone. In a flight their station's jobs become anyone's (no helper crew), their own steps excused. */
  leave(id) {
    if (!this.players.has(id)) return;
    if (this.world?.cart?.holder && this.world.cart.holder === this.seatOf(id)) this.world.cart.holder = null; // the cart is back where it was last parked
    this.players.delete(id);
    for (const st of Object.keys(this.seats)) if (this.seats[st] === id) this.seats[st] = null;
    if (this.flight && this.phase === 'flight') this.flight.setAway(STATIONS.map((s) => s.station).filter((st) => this.seats[st] == null));
    this.#touch({ type: 'left', player: id });
  }

  // ------------------------------------------------------------------ what players ask for

  /**
   * One request from a player.
   *   { t:'seat', station }  { t:'ready', on }  { t:'start' }  { t:'act', id, target }  { t:'again' }  { t:'skip' } (dev)
   *   { t:'talk', seat, q, item? } (say something to a passenger: talk.js QUESTIONS)
   * Returns { ok, reason? }. now: the room clock in ms.
   */
  intent(id, msg, now) {
    const me = this.players.get(id);
    if (!me || !msg || typeof msg.t !== 'string') return { ok: false, reason: 'unknown' };
    switch (msg.t) {
      case 'seat': {
        if (this.phase !== 'lobby') return { ok: false, reason: 'not_now' };
        if (!(msg.station in this.seats)) return { ok: false, reason: 'bad_station' };
        const holder = this.seats[msg.station];
        if (holder && holder !== id) return { ok: false, reason: 'taken' };
        for (const st of Object.keys(this.seats)) if (this.seats[st] === id) this.seats[st] = null;
        this.seats[msg.station] = id;
        me.ready = false;
        this.#touch();
        return { ok: true };
      }
      case 'ready': {
        if (this.phase !== 'lobby' || !this.seatOf(id)) return { ok: false, reason: 'not_now' };
        me.ready = !!msg.on;
        this.#touch();
        return { ok: true };
      }
      case 'start': {
        if (this.phase !== 'lobby') return { ok: false, reason: 'not_now' };
        if (!this.seatOf(id)) return { ok: false, reason: 'no_seat' };
        if (this.seats.L1 == null) return { ok: false, reason: 'no_purser' };
        this.cabin = CABIN_PLANS[msg.cabin] ? msg.cabin : 'full'; // (the host's venue: a short cabin where the whole one does not fit)
        this.#start(now);
        return { ok: true };
      }
      case 'act': {
        if (this.phase !== 'flight') return { ok: false, reason: 'not_now' };
        const station = this.seatOf(id);
        if (!station) return { ok: false, reason: 'no_seat' };
        if (typeof msg.id !== 'string' || msg.id.length > 40) return { ok: false, reason: 'bad_action' };
        if (msg.target != null && (typeof msg.target !== 'string' || msg.target.length > 40)) return { ok: false, reason: 'bad_target' };
        if (msg.id === 'answer_safety' || msg.id === 'answer_wrong' || msg.id === 'answer_twice_wrong' || msg.id === 'search_zone') return { ok: false, reason: 'bad_action' }; // (a search is done by opening the compartments: 'part')
        if (msg.id === 'sign_in' && msg.target !== station) return { ok: false, reason: 'bad_target' }; // (you sign in for yourself only) // (only the room says which it was)
        this.#clock(now);
        if (msg.id === 'answer') { // the briefing question: { id:'answer', target:'<my station>:<choice>' }
          const [st, pick] = String(msg.target ?? '').split(':');
          const b0 = this.world.briefing;
          const aid = this.flight.world.aid?.[st];
          const first = !b0.safe[st] && aid; // the safety question, with the first-aid one still to come
          const q = b0.safe[st] ? aid : this.flight.world.quiz[st];
          if (st !== station || !q || !/^\d$/.test(pick ?? '')) return { ok: false, reason: 'bad_target' };
          const right = Number(pick) === q.right;
          if (right && first && b0.started && this.flight.phase?.id === 'briefing') { // on to the first-aid question (the step completes when both are answered)
            b0.safe[st] = true;
            b0.questions[st] = { id: aid.id, kind: 'aid', q: aid.q, choices: aid.choices };
            this.changed = true; // (a new snapshot: the card shows the first-aid question)
            return { ok: true, kind: 'progress', flags: [], right, more: true };
          }
          const r = this.#do(this.#crew(station), right ? 'answer_safety' : 'answer_wrong', station, id);
          if (r.kind === 'none') return { ok: false, reason: 'not_now' };
          let stood = false;
          if (!right && r.kind !== 'none') {
            const b = this.world.briefing; b.wrong[station] = (b.wrong[station] ?? 0) + 1;
            const key = `${station}:${b.safe[station] ? 'aid' : 'safety'}`;
            b.miss[key] = (b.miss[key] ?? 0) + 1;
            if (b.miss[key] === 2) { this.#do(this.#crew(station), 'answer_twice_wrong', station, id); stood = true; } // (on a real flight: off it)
          }
          return { ok: true, kind: r.kind, flags: r.flags ?? [], right, stood };
        }
        // a child and their parent move together, and not before you have asked them both (they tell you so)
        const fam = msg.id === 'reseat_passenger' ? this.world.boarding.exitRow.find((x) => x.seat === msg.target && x.with) : null;
        const other = fam ? this.world.boarding.exitRow.find((x) => x.seat === fam.with) : null;
        if (fam && other && !other.moved && fam.briefed && !other.briefed) { // (not asked them at all: the usual "ask first" below)
          const parent = fam.child ? other.seat : fam.seat;
          this.#say(parent, this.talk.exit(parent, 'together'), station);
          return { ok: false, reason: 'together' };
        }
        const r = this.#do(this.#actorFor(station, msg.id, msg.target ?? null), msg.id, msg.target ?? null, id, station);
        if (fam && other && !other.moved && r.kind === 'step') this.#do(this.#actorFor(station, msg.id, other.seat), msg.id, other.seat, id, station);
        return r.kind === 'none' ? { ok: false, reason: 'not_now' } : { ok: true, kind: r.kind, flags: r.flags ?? [] };
      }
      case 'again': {
        if (this.phase !== 'debrief') return { ok: false, reason: 'not_now' };
        this.phase = 'lobby';
        this.flight = null;
        this.world = null;
        this.result = null;
        this.rows = null;
        for (const p of this.players.values()) p.ready = false;
        this.#touch({ type: 'lobby' });
        return { ok: true };
      }
      case 'cart': { // { t:'cart', do:'take' } or { t:'cart', do:'park', x, z }
        if (this.phase !== 'flight') return { ok: false, reason: 'not_now' };
        const station = this.seatOf(id);
        if (!station) return { ok: false, reason: 'no_seat' };
        const cart = this.world.cart;
        if (msg.do === 'take') {
          if (cart.holder && cart.holder !== station) return { ok: false, reason: 'taken' };
          cart.holder = station;
          this.#touch({ type: 'cart', do: 'take', crew: station, player: id });
          return { ok: true };
        }
        if (msg.do === 'park') {
          if (cart.holder !== station) return { ok: false, reason: 'not_yours' };
          if (!Number.isFinite(msg.x) || !Number.isFinite(msg.z)) return { ok: false, reason: 'bad_target' };
          cart.x = clamp(msg.x, -1.6, 1.6);
          cart.z = clamp(msg.z, -4.7, 4.7);
          cart.holder = null;
          this.#touch({ type: 'cart', do: 'park', crew: station, player: id });
          return { ok: true };
        }
        return { ok: false, reason: 'bad_action' };
      }
      case 'talk': {
        if (this.phase !== 'flight' || NO_PASSENGERS.has(this.flight.phase?.id)) return { ok: false, reason: 'not_now' };
        const station = this.seatOf(id);
        if (!station) return { ok: false, reason: 'no_seat' };
        if (typeof msg.seat !== 'string' || !this.talk.has(msg.seat)) return { ok: false, reason: 'bad_target' };
        if (!QUESTIONS.includes(msg.q)) return { ok: false, reason: 'bad_action' };
        this.#clock(now);
        const item = typeof msg.item === 'string' && msg.item.length <= 16 ? msg.item : null;
        // the child of the exit row talks like a child (and is drawn as one) from the start
        const kid = this.world.boarding.exitRow.some((e) => e.seat === msg.seat && e.child);
        const bumpy = !!this.world.turbulence && !this.world.turbulence.soon;
        const r = this.talk.ask(msg.seat, msg.q, { phase: this.flight.phase?.id, turbulence: bumpy, item, kid });
        const t = this.flight.t;
        const tw = this.world.talk;
        tw.bubbles = tw.bubbles.filter((b) => b.seat !== msg.seat);
        tw.bubbles.push({ seat: msg.seat, q: msg.q, line: r.line, until: t + bubbleFor(r.line), crew: station });
        const nb = this.#beside(msg.seat);
        const kidNb = nb && this.world.boarding.exitRow.some((e) => e.seat === nb && e.child);
        const cut = nb ? this.talk.cutIn(nb, { phase: this.flight.phase?.id, turbulence: bumpy, kid: kidNb }) : null;
        if (cut) this.#say(nb, cut, station);
        tw.known = this.talk.known();
        tw.told = this.talk.told();
        const mine = this.#mark(station, id);
        mine.talks += 1;
        if (r.found) mine.found += 1;
        if (r.solved) mine.solved += 1;
        this.#touch({ type: 'talk', seat: msg.seat, q: msg.q, crew: station, player: id, found: r.found ?? null, solved: r.solved ?? null, t });
        return { ok: true, kind: r.kind, line: r.line };
      }
      case 'part': { // { t:'part', key, u }: where a player left a cabin part (seat back, tray, bin, shade, galley door, the meal carrier)
        if (this.phase !== 'flight') return { ok: false, reason: 'not_now' };
        const station = this.seatOf(id);
        if (!station) return { ok: false, reason: 'no_seat' };
        if (typeof msg.key !== 'string' || !PART_KEY.test(msg.key)) return { ok: false, reason: 'bad_target' };
        if (!Number.isFinite(msg.u) || msg.u < 0 || msg.u > 3) return { ok: false, reason: 'bad_target' };
        const parts = (this.world.parts ??= {});
        const u = Math.round(msg.u * 1000) / 1000;
        if (u === 0) delete parts[msg.key]; else parts[msg.key] = u; // (a part that is home is not listed: the snapshot stays small)
        this.#touch({ type: 'part', key: msg.key, u, crew: station, player: id });
        const searched = u >= 0.5 ? this.#searchPart(msg.key, station, id) : null;
        return searched ? { ok: true, searched, kind: searched.kind } : { ok: true };
      }
      case 'look': { // { t:'look', key }: I looked into a seat pocket, under a seat or into a lavatory, in the security search
        if (this.phase !== 'flight') return { ok: false, reason: 'not_now' };
        const station = this.seatOf(id);
        if (!station) return { ok: false, reason: 'no_seat' };
        if (typeof msg.key !== 'string' || !LOOK_KEY.test(msg.key)) return { ok: false, reason: 'bad_target' };
        const searched = this.#searchPart(msg.key, station, id);
        return searched ? { ok: true, searched, kind: searched.kind } : { ok: false, reason: 'not_now' };
      }
      case 'put': { // { t:'put', id, at }: a thing set down (at: [frame 0 cabin | 1 cart, x, y, z, qx, qy, qz, qw]) or picked up (null)
        if (this.phase !== 'flight') return { ok: false, reason: 'not_now' };
        const station = this.seatOf(id);
        if (!station) return { ok: false, reason: 'no_seat' };
        if (typeof msg.id !== 'string' || !ITEM_ID.test(msg.id)) return { ok: false, reason: 'bad_target' };
        const at = msg.at;
        const okAt = at === null || (Array.isArray(at) && at.length === 8 && at.every(Number.isFinite) && (at[0] === 0 || at[0] === 1) && at.slice(1, 4).every((v) => Math.abs(v) < 20) && at.slice(4).every((v) => Math.abs(v) <= 1.01));
        if (!okAt) return { ok: false, reason: 'bad_target' };
        const down = (this.world.down ??= {});
        if (at === null) delete down[msg.id]; else down[msg.id] = at.map((v) => Math.round(v * 1000) / 1000);
        this.#touch({ type: 'put', id: msg.id, down: at !== null, crew: station, player: id });
        return { ok: true };
      }
      case 'fx': { // { t:'fx', id }: a tap, a flush or the coffee maker was used: the others see and hear it (nothing is kept)
        if (this.phase !== 'flight') return { ok: false, reason: 'not_now' };
        const station = this.seatOf(id);
        if (!station) return { ok: false, reason: 'no_seat' };
        if (typeof msg.id !== 'string' || !FX_ID.test(msg.id)) return { ok: false, reason: 'bad_target' };
        this.events.push({ type: 'fx', id: msg.id, crew: station, player: id });
        return { ok: true };
      }
      case 'aside': { // { t:'aside', target:'stand:<seat>' }: ask the passenger standing in the aisle to step into a free row, so the queue behind them can pass (Mond 2026-11-25)
        if (this.phase !== 'flight' || this.flight.phase?.id !== 'boarding') return { ok: false, reason: 'not_now' };
        const station = this.seatOf(id);
        if (!station) return { ok: false, reason: 'no_seat' };
        this.#clock(now);
        const m = this.world.boarding.mixup;
        if (!m || m.over || m.resolved) return { ok: false, reason: 'not_now' };
        if (msg.target !== `stand:${m.seat}`) return { ok: false, reason: 'bad_target' }; // (the one in their own seat is out of the way already)
        if (m.aside) return { ok: true, kind: 'repeat' };
        const to = this.#asideSeat(m.seat);
        if (!to) return { ok: false, reason: 'no_room' };
        m.aside = { at: this.flight.t, to, crew: station };
        this.#touch({ type: 'aside', target: msg.target, to, crew: station, player: id });
        return { ok: true, kind: 'aside', to };
      }
      case 'skip': {
        if (!this.dev || this.phase !== 'flight') return { ok: false, reason: 'not_now' };
        const next = this.phases[this.flight.phaseIndex + 1];
        if (next) {
          const target = this.flight.phaseStart[next.id];
          this.skipped += target - this.#time(now);
          this.#handle(this.flight.tick(target)); // exactly on the phase start, whatever the rounding says
        }
        this.#clock(now);
        return { ok: true };
      }
      default:
        return { ok: false, reason: 'unknown' };
    }
  }

  // ------------------------------------------------------------------ the clock

  /** Call a few times a second with the room clock in ms. */
  tick(now) {
    if (this.phase === 'flight') this.#clock(now);
  }

  #time(now) {
    return ((now - this.startedAt) / 1000) * this.speed + this.skipped;
  }

  /** The security search: a compartment opened in pre-flight counts for its zone; the last one searches the zone. */
  #searchPart(key, station, player) {
    if (!(this.flight?.entries ?? []).some((e) => e.key === 'equipment_check' && e.run && !e.run.complete)) return null;
    if (this.flight.phase?.id !== 'preflight') return null;
    const zone = Object.values(searchZones(cabinPlan(this.flight.world.cabin))).find((z) => z.parts.includes(key));
    if (!zone || this.world.searched[zone.id]) return null;
    const seen = (this.world.opened[zone.id] ??= []);
    if (!seen.includes(key)) { seen.push(key); this.changed = true; } // (the snapshot carries it: the screen stops asking)
    const out = { zone: zone.id, seen: seen.length, of: zone.parts.length, kind: 'progress' };
    if (seen.length < zone.parts.length) return out;
    const r = this.#do(this.#crew(station), 'search_zone', zone.id, player);
    return { ...out, kind: r?.kind ?? 'step', done: true };
  }

  #crew(station) {
    return this.flight.crew.find((c) => c.station === station);
  }

  #start(now) {
    const seed = this.fixedSeed ?? Math.floor(this.random() * 2 ** 31);
    const crew = STATIONS.map((s) => ({ id: s.station, role: s.role, station: s.station, name: s.name }));
    // the more real players, the more lands at once in the cruise (flight.js PEAK)
    const load = STATIONS.filter((s) => this.seats[s.station] != null).length;
    this.flight = new Flight({ seed, crew, phases: this.phases, load, cabin: this.cabin ?? 'full' });
    this.flight.setAway(STATIONS.map((s) => s.station).filter((st) => this.seats[st] == null)); // no helper crew: the players do it all
    this.tally = Object.fromEntries(STATIONS.map((s) => [s.station, blankTally()])); // who did what, for the debrief (awards.js)
    for (const s of STATIONS) if (this.seats[s.station] != null) this.#mark(s.station, this.seats[s.station]); // (a player who never lifts a finger is on the list too)
    this.startedAt = now;
    this.skipped = 0;
    this.phase = 'flight';
    this.result = null;
    this.rows = null;
    this.npc = Object.fromEntries(STATIONS.map((s) => [s.station, { busyUntil: 0, todo: null }]));
    this.seen = new Map(); // hint -> flight time it first became possible
    const w = this.flight.world;
    const questions = Object.fromEntries(Object.entries(w.quiz).map(([st, q]) => [st, { id: q.id, kind: 'safety', q: q.q, choices: q.choices }])); // (never which one is right)
    this.world = {
      story: w.story, // the flight of the day: airline, flight number, route, rough time, passengers
      briefing: { started: false, questions, signed: {}, safe: {}, answered: {}, wrong: {}, miss: {}, go: false }, // safe: the safety question done, the first-aid one showing
      doors: Object.fromEntries(w.doors.map((d) => [d, { armed: false, open: w.exitDoors.includes(d), slide: false }])),
      equipment: Object.fromEntries(w.equipment.map((i) => [i, { checked: false, defect: null, reported: false }])),
      secure: null,
      crewBags: {}, // each crew member's own bag: station -> 'stowed' once it is in their crew bin (before: in the crew room)
      searched: {}, // the security search before boarding: zone id -> done
      opened: {}, // ...and the compartments opened so far in each zone: zone id -> [part keys]
      seated: {},
      demo: [],
      fire: null,
      boarding: {
        arrive: w.boardAt, // seat -> seconds into boarding when they step in at door L1 (boardingOrder in flight.js)
        // child: a child is plain to see (the screens draw a child from the door on, Mond 2026-11-24: a grown-up who
        // turned into a child when asked read as a bug); whether they are fit to sit there (unfit) is still found by asking
        exitRow: w.exitRow.seats.map((seat) => ({ seat, child: w.exitRow.unfit.some((u) => u.seat === seat && u.kind === 'child'), with: w.exitRow.unfit.find((u) => u.seat === seat)?.with ?? null, briefed: false, unfit: null, moved: false, to: null, upset: false })),
        mixup: null,
        bag: null,
      },
      service: null,
      calls: [],
      turbulence: null, // { soon, unbelted, cartBraked }: soon = the Captain has warned of it and it has not begun
      captain: null, // what the Captain last told the Purser on the interphone, while it matters: { id, at, until }
      cart: { holder: null, x: CART_HOME.x, z: CART_HOME.z },
      talk: { bubbles: [], known: [], told: [] }, // answers over heads, the problems crew have found, who has begun their story (talk.js)
    };
    // passengers already in some other trouble get no hidden problem as well
    // (a short cabin's 18 passengers all have a drink, a call or a belt to see to: there only the big troubles count, or
    // nobody would be left with a problem to find; cabin-plan.js, Mond 2026-12-01)
    const busy = [...w.exitRow.seats, w.mixup.seat, w.bag.seat, w.fire?.seat,
      ...(w.cabin === 'short' ? [] : [...w.service.orders.map((o) => o.seat), ...w.calls.map((c) => c.seat), ...w.turbulence.unbelted])].filter(Boolean);
    this.talk = createTalk(seed, w.passengers, busy, this.phases.map((p) => p.id));
    this.#touch({ type: 'started', seed });
    this.#handle(this.flight.start(0));
  }

  #clock(now) {
    const t = Math.max(this.flight.t, this.#time(now));
    this.#handle(this.flight.tick(t));
    if (this.phase !== 'flight') return;
    this.#helpers(t);
    const tw = this.world?.talk;
    if (tw?.bubbles.some((b) => b.until <= t)) { tw.bubbles = tw.bubbles.filter((b) => b.until > t); this.changed = true; }
    // the clock on players' screens comes from startedAt, so a plain tick changes nothing to send
  }

  #handle(events) {
    for (const e of events) {
      this.events.push(e);
      this.changed = true;
      if (e.type === 'phase') {
        if (e.id === 'preflight') this.world.briefing.questions = null; // (done with: keeps the snapshots small)
        if (e.id === 'doors') for (const d of Object.values(this.world.doors)) d.open = false; // the gate agent shuts the door
        if (e.id === 'debrief') return this.#finish();
      }
      if (e.type === 'warn' && e.run === 'turbulence') {
        const fw = this.flight.world;
        this.world.turbulence = { soon: true, unbelted: fw.turbulence.unbelted.map((seat) => ({ seat, fastened: false })), cartBraked: false };
        this.world.captain = { id: 'turbulence_soon', at: e.t, until: e.opensAt };
      }
      if (e.type === 'open') {
        const set = e.run === 'secure_takeoff' ? this.flight.world.secureTakeoff : e.run === 'secure_landing' ? this.flight.world.secureLanding : null;
        if (set) this.world.secure = { run: e.run, galley: false, lav: false, faults: set.faults.map((f) => ({ ...f, fixed: false })) };
        if (e.run.startsWith('seated_')) this.world.seated = {};
        if (e.run === 'safety_demo') this.world.demo = [];
        if (e.run === 'battery_fire') this.world.fire = { ...this.flight.world.fire, state: 'burning' };
        const fw = this.flight.world;
        if (e.run === 'seat_mixup') this.world.boarding.mixup = { seat: fw.mixup.seat, since: e.t ?? this.flight.t, checked: { sit: false, stand: false }, onPass: { sit: fw.mixup.wrong === `sit:${fw.mixup.seat}` ? fw.mixup.to : fw.mixup.seat, stand: fw.mixup.wrong === `stand:${fw.mixup.seat}` ? fw.mixup.to : fw.mixup.seat }, wrong: null, to: null, resolved: false, upset: null, over: false }; // (onPass: the seat printed on each pass: the wrong one's was given another seat)
        if (e.run === 'giant_bag') this.world.boarding.bag = { seat: fw.bag.seat, state: 'aisle', since: e.t ?? this.flight.t, takenAt: null, handedAt: null }; // (since, takenAt: when it stood in the aisle, for the queue behind it; handedAt: when the ground staff took it at the door)
        if (e.run === 'cart_service') {
          this.world.service = {
            orders: fw.service.orders.map((o) => ({ ...o, served: false })),
            meals: fw.service.meals.map((seat) => ({ seat, served: false })),
            prep: { brewed: false, pot: false, drinks: false, heated: false, meals: false }, // what is on the cart (made from scratch)
            stowed: false, over: false,
          };
        }
        if (e.run.startsWith('call_')) this.world.calls.push({ run: e.run, seat: fw.calls[Number(e.run.slice(5)) - 1].seat, need: null, state: 'ringing' });
        if (e.run === 'turbulence') {
          // what the crew got ready after the Captain's warning stays as it is
          this.world.turbulence = { unbelted: fw.turbulence.unbelted.map((seat) => ({ seat, fastened: false })), cartBraked: false, ...this.world.turbulence, soon: false, began: e.t }; // (began: the jolts run by it, web cabin/jolts.js)
          this.world.captain = null;
        }
      }
      if (e.type === 'close') {
        const b = this.world.boarding;
        if (e.run === 'seat_mixup' && b.mixup) { b.mixup.over = true; b.mixup.overAt ??= e.t ?? this.flight.t; } // (overAt: when the one in the aisle left with the ground staff, and the queue behind them could move)
        if (e.run === 'giant_bag' && b.bag && b.bag.state !== 'gone') b.bag.state = 'left'; // still in the cabin when the door shut
        if (e.run === 'cart_service' && this.world.service) this.world.service.over = true;
        if (e.run.startsWith('call_')) this.world.calls = this.world.calls.filter((c) => c.run !== e.run);
        if (e.run === 'turbulence') { this.world.turbulence = null; this.world.captain = null; }
        if (e.run.startsWith('secure_') && this.world.secure?.run === e.run) this.world.secure = null;
        if (e.run === 'battery_fire' && this.world.fire && this.world.fire.state !== 'bagged') this.world.fire.state = 'left';
      }
    }
  }

  #finish() {
    this.phase = 'debrief';
    this.result = this.flight.result();
    this.rows = this.flight.debrief();
    // looking after the passengers you talked to (talk.js): part of the passengers score, and a row for each left alone
    const care = this.talk?.report(this.flight.t);
    if (care?.care != null) {
      const p = this.result.scores.passengers;
      this.result.scores.passengers = p == null ? care.care : 0.75 * p + 0.25 * care.care;
      this.result.scores.care = care.care;
      this.rows.push(...care.rows);
    }
    // the Captain's warning: did it reach the crew? (only the Purser was told)
    const warn = this.flight.warning();
    if (warn) {
      const real = STATIONS.map((s) => s.station).filter((st) => this.tally[st].player != null);
      this.tally.L1.relayed = warn.by.filter((st) => st !== 'L1' && real.includes(st)).length;
      this.tally.L1.kept = real.length > 1 && warn.ahead === 0 ? 1 : 0;
      this.result.warning = { lead: warn.lead, total: warn.total, ahead: warn.ahead };
      if (warn.ahead === 0) this.rows.push(warn.row);
    }
    // who did what, one award each, and how the team did when everything came at once
    const report = crewReport(STATIONS.map((s) => ({ station: s.station, ...this.tally[s.station] })));
    this.result.crew = report.crew;
    this.result.helpers = report.helpers;
    this.result.load = this.flight.load;
    this.result.peak = this.flight.peak();
    this.#touch({ type: 'debrief', grade: this.result.grade, stars: this.result.stars });
  }

  /** The tally of a station, with the real player now acting from it written on it. */
  #mark(station, player) {
    const c = this.tally[station];
    c.player = player;
    c.name = this.players.get(player)?.name ?? null;
    return c;
  }

  // ------------------------------------------------------------------ doing things

  /** Someone (a player, a helper, the ground staff) does one thing. The flight decides what it meant. */
  /**
   * Who a player acts as. No helper crew: a job of a station nobody plays (or of the Purser, when nobody is the
   * Purser) is done in that station's name, so its cross-check can still be someone else's; a cross-check of my own
   * door, when the station that would check it is empty, is done in an empty station's name.
   */
  #actorFor(station, id, target) {
    const me = this.#crew(station);
    const h = this.flight.hints().find((x) => x.action === id && (x.target ?? null) === (target ?? null) && !x.quiet);
    if (!h) return me;
    if (h.cover && h.by === 'owner') return this.#crew(h.owner) ?? me;
    if (h.cover && typeof h.by === 'string' && h.by !== 'any') return this.#crew(STATIONS.find((s) => s.role === h.by)?.station) ?? me;
    const out = typeof h.by === 'object' ? h.not : h.group ? h.taken : [];
    if (out.includes(me.id)) return this.flight.crew.find((c) => this.flight.cover.awayIds.has(c.id) && !out.includes(c.id)) ?? me;
    return me;
  }

  /** A passenger says something out loud (a bubble over them). */
  /** A seat nobody sits in or is shown to, in the row furthest from `fromRow` (not the exit row): or null. */
  #spareSeat(fromRow) {
    const fw = this.flight.world;
    const used = new Set([...(fw.passengers ?? []), ...(fw.exitRow?.unfit ?? []).map((u) => u.to), fw.mixup?.to].filter(Boolean));
    const exitRows = new Set((fw.exitRow?.seats ?? []).map((x) => parseInt(x, 10)));
    const rows = Math.max(...(fw.passengers ?? ['8A']).map((x) => parseInt(x, 10)));
    const order = [...Array(rows).keys()].map((i) => i + 1).filter((r) => !exitRows.has(r)).sort((a, b) => Math.abs(b - fromRow) - Math.abs(a - fromRow) || a - b);
    for (const r of order) for (const l of 'ABCDEF') if (!used.has(`${r}${l}`)) return `${r}${l}`;
    return null;
  }
  /**
   * Where the passenger standing in the aisle at seat X steps aside to: a free aisle seat (C or D) they stand in front
   * of, out of the aisle. Their own row across the aisle first, then the rows behind (the aisle aft of them is clear:
   * the queue is in front of them); a side of a row nobody sits in beats one where somebody still has to get past them
   * to their seat.
   */
  #asideSeat(X) {
    const fw = this.flight.world, w = this.world;
    const used = new Set([...(fw.passengers ?? []), ...(fw.exitRow?.unfit ?? []).map((u) => u.to), fw.mixup?.to, w.fire?.movedTo].filter(Boolean));
    const row = parseInt(X, 10), mine = 'ABC'.includes(X.slice(-1)) ? 'C' : 'D', other = mine === 'C' ? 'D' : 'C';
    const rows = Math.max(...(fw.passengers ?? ['8A']).map((x) => parseInt(x, 10)));
    const order = [`${row}${other}`];
    for (let r = row + 1; r <= rows; r++) order.push(`${r}${mine}`, `${r}${other}`);
    // (never a row ahead: the queue they hold up is there, and they would have to walk back through it)
    // best a side of a row with nobody in it at all (nobody has to get past them to a window seat), else any free aisle
    // seat, else the legroom across the aisle in their own row, in front of whoever sits there
    const block = (s) => (s.endsWith('C') ? 'ABC' : 'DEF').split('').map((l) => `${parseInt(s, 10)}${l}`);
    return order.find((s) => block(s).every((x) => !used.has(x))) ?? order.find((s) => !used.has(s)) ?? order[0];
  }
  #say(seat, line, crew = null) {
    if (!line || !this.world?.talk) return;
    const tw = this.world.talk, t = this.flight.t;
    tw.bubbles = tw.bubbles.filter((b) => b.seat !== seat);
    tw.bubbles.push({ seat, q: 'say', line, until: t + bubbleFor(line), crew });
    this.changed = true;
  }
  /** Who sits right beside a seat, on the same side of the aisle (null: nobody). */
  #beside(seat) {
    const row = parseInt(seat, 10), L = seat.slice(-1), side = 'ABC'.includes(L) ? 'ABC' : 'DEF';
    const i = side.indexOf(L);
    const moved = new Set(this.world.boarding.exitRow.filter((e) => e.moved).map((e) => e.seat));
    for (const j of [i + 1, i - 1]) {
      const s = `${row}${side[j] ?? ''}`;
      if (side[j] && this.talk.has(s) && !moved.has(s) && !moved.has(seat)) return s;
    }
    return null;
  }

  #do(actor, id, target, player = null, tallyAt = actor.station) {
    const r = this.flight.act({ id, target: target ?? undefined, actor });
    if (r.kind === 'none' || r.kind === 'repeat') return r;
    if (this.tally[tallyAt]) {
      if (player == null) { if (r.kind === 'step') this.tally[tallyAt].helper += 1; }
      else {
        const c = this.#mark(tallyAt, player);
        if (r.kind === 'step') {
          c.did += 1;
          c.acts[id] = (c.acts[id] ?? 0) + 1;
          if (r.flags.includes('late')) c.late += 1;
          if (r.flags.some((f) => f !== 'late')) c.slips += 1; // too early, or somebody else's job
        }
        if (r.kind === 'violation') { c.slips += 1; c.rules[r.rule] = (c.rules[r.rule] ?? 0) + 1; }
      }
    }
    const w = this.world;
    const done = r.kind === 'step';
    if (done) {
      if (id === 'check_item' && w.equipment[target]) {
        w.equipment[target].checked = true;
        w.equipment[target].defect = this.flight.world.defects.find((d) => d.item === target)?.kind ?? null;
      }
      if (id === 'report_defect' && w.equipment[target]) w.equipment[target].reported = true;
      if (id === 'arm_door' && w.doors[target]) w.doors[target].armed = true;
      if (id === 'disarm_door' && w.doors[target]) w.doors[target].armed = false;
      if (id === 'open_door' && w.doors[target]) w.doors[target].open = true;
      if (id === 'stow_crew_bag') w.crewBags[String(target).split(':')[0]] = 'stowed';
      if (id === 'fix_fault' && w.secure) { const f = w.secure.faults.find((x) => x.id === target); if (f) f.fixed = true; }
      if (id === 'secure_galley' && w.secure) w.secure.galley = true;
      if (id === 'check_lav' && w.secure) w.secure.lav = true;
      if (id === 'sit_jumpseat') w.seated[target] = true;
      if (id === 'start_briefing') w.briefing.started = true;
      if (id === 'sign_in') w.briefing.signed[target] = true;
      if (id === 'search_zone') w.searched[target] = true;
      if (id === 'answer_safety') w.briefing.answered[target] = true;
      if (id === 'go_to_aircraft') {
        w.briefing.go = true;
        // the briefing is over: it ends once the crew have walked to the aircraft, not when its clock runs out
        const end = this.flight.phaseStart.preflight - WALK_TO_AIRCRAFT;
        if (this.flight.phase?.id === 'briefing' && this.flight.t < end) {
          this.skipped += end - this.flight.t;
          this.#handle(this.flight.tick(end));
        }
      }
      if (id.startsWith('demo_')) w.demo.push(id.slice(5));
      const fw = this.flight.world;
      const b = w.boarding;
      const inExitRow = b.exitRow.find((x) => x.seat === target);
      if (id === 'brief_exit_row' && inExitRow) {
        inExitRow.briefed = true;
        inExitRow.unfit = fw.exitRow.unfit.find((u) => u.seat === target)?.kind ?? null; // you only find out by asking
        // the answer, out loud; asking the child, the parent cuts in
        this.#say(target, this.talk.exit(target, 'answer', inExitRow.unfit ?? 'fit', inExitRow.child), actor.station);
        if (inExitRow.child && inExitRow.with) this.#say(inExitRow.with, this.talk.exit(inExitRow.with, 'cutIn'), actor.station);
      }
      if (id === 'reseat_passenger' && inExitRow) {
        inExitRow.moved = true;
        inExitRow.movedAt = this.flight.t; // (screens walk them over from then on)
        inExitRow.to = fw.exitRow.unfit.find((u) => u.seat === target)?.to ?? null;
        this.#say(target, this.talk.exit(target, 'moved', inExitRow.unfit ?? 'fit', inExitRow.child), actor.station);
      }
      if (b.mixup) {
        if (id === 'check_boarding_pass') {
          const side = target.startsWith('sit:') ? 'sit' : 'stand', X = b.mixup.seat;
          const figOf = (sd) => (sd === 'sit' ? X : `stand:${X}`); // (the screens' figure: who says it)
          const first = !b.mixup.checked[side];
          b.mixup.checked[side] = true;
          b.mixup.onPass ??= { sit: null, stand: null };
          b.mixup.onPass[side] ??= target === fw.mixup.wrong ? fw.mixup.to : X; // (what the pass says: the wrong one was given another seat)
          // out loud (Mond 2026-12-02: "react for real"): the seat on the pass as it is read; once both are read, the one
          // who got it wrong and the one who was right
          if (first) this.#say(figOf(side), passLine(figOf(side), 'read', b.mixup.onPass[side]), actor.station);
          if (b.mixup.checked.sit && b.mixup.checked.stand && !b.mixup.wrong) {
            b.mixup.wrong = fw.mixup.wrong; // both passes read: now we know
            const w = fw.mixup.wrong.startsWith('sit:') ? 'sit' : 'stand', r = w === 'sit' ? 'stand' : 'sit';
            this.#say(figOf(w), passLine(figOf(w), 'wrong', fw.mixup.to), actor.station);
            this.#say(figOf(r), passLine(figOf(r), 'right'), actor.station);
          }
        }
        if (id === 'reseat_passenger' && target === fw.mixup.wrong) {
          b.mixup.resolved = true; b.mixup.movedAt = this.flight.t; b.mixup.wrong = fw.mixup.wrong; b.mixup.to = fw.mixup.to;
          // the one in the aisle makes way first, if nobody asked them to before: into a free row, out of the way of the one
          // getting up (or of the queue, if they are the one to go) (Mond 2026-11-25)
          if (!b.mixup.aside) { const to = this.#asideSeat(b.mixup.seat); if (to) b.mixup.aside = { at: this.flight.t, to, crew: null }; }
        }
      }
      if (b.bag) {
        if (id === 'tag_bag') { b.bag.state = 'tagged'; b.bag.takenAt ??= this.flight.t; } // (out of the aisle from then: screens let the queue past)
        if (id === 'bag_to_door') { b.bag.state = 'gone'; b.bag.takenAt ??= this.flight.t; b.bag.handedAt = this.flight.t; } // (handedAt: the ground staff take it then and walk it back up the bridge, every screen from that time: Mond 2026-11-25)
      }
      if (w.service) {
        const order = id.startsWith('serve_') && id !== 'serve_meal' ? w.service.orders.find((o) => o.seat === target) : null;
        if (order) order.served = true;
        const meal = id === 'serve_meal' ? w.service.meals.find((m) => m.seat === target) : null;
        if (meal) meal.served = true;
        const PREP = { brew_coffee: 'brewed', fill_pot: 'pot', load_cart: 'drinks', heat_meals: 'heated', load_meals: 'meals' };
        if (PREP[id]) w.service.prep[PREP[id]] = true;
        if (id === 'stow_cart') { w.service.stowed = true; w.cart.holder = null; w.cart.x = CART_HOME.x; w.cart.z = CART_HOME.z; }
      }
      const call = w.calls.find((c) => c.run === r.run);
      if (call) {
        if (id === 'answer_call') { call.state = 'answered'; call.need = fw.calls[Number(call.run.slice(5)) - 1].need; }
        else call.state = 'done';
      }
      if (w.turbulence) {
        if (id === 'brake_cart') w.turbulence.cartBraked = true;
        const p = id === 'fasten_belt' ? w.turbulence.unbelted.find((x) => x.seat === target) : null;
        if (p) p.fastened = true;
      }
      if (w.fire) {
        if (id === 'extinguish') w.fire.state = 'out';
        if (id === 'pour_water') w.fire.state = 'cooled';
        if (id === 'bag_device') w.fire.state = 'bagged';
        // the passengers next to it: shown to a free seat as far from the fire as there is (screens walk them there)
        if (id === 'move_passengers' && w.fire.movedAt == null) {
          w.fire.movedAt = this.flight.t;
          w.fire.movedTo = this.#spareSeat(parseInt(w.fire.seat, 10));
        }
      }
    }
    // a passenger moved for no reason stays where they are, and is not pleased
    if (r.kind === 'violation' && r.rule === 'moved_right' && w.boarding.mixup) w.boarding.mixup.upset = target;
    if (r.kind === 'violation' && r.rule === 'moved_fit') {
      const p = w.boarding.exitRow.find((x) => x.seat === target);
      if (p) { p.upset = true; this.#say(target, this.talk.exit(target, 'moved', 'fit'), actor.station); }
    }
    if (r.kind === 'violation' && r.rule === 'slide_fired' && w.doors[target]) {
      w.doors[target].open = true;
      w.doors[target].slide = true;
    }
    this.events.push({
      type: 'did', kind: r.kind, id, target, crew: actor.id, player, run: r.run, step: r.step ?? null,
      flags: r.flags ?? [], critical: !!r.critical, violation: r.violation?.id ?? null, t: this.flight.t,
    });
    this.changed = true;
    this.#handle(r.events ?? []);
    return r;
  }

  // ------------------------------------------------------------------ helper crew (stations with no player)

  #isNpc(station) {
    return this.seats[station] == null;
  }

  #helpers(t) {
    const hints = this.flight.hints();
    const live = new Set(hints.map((h) => `${h.run}/${h.key}`));
    for (const k of this.seen.keys()) if (!live.has(k)) this.seen.delete(k);
    // (a step the Captain only warned the Purser about: the helpers have not heard, their wait starts when it begins)
    for (const h of hints) if (!h.quiet && !this.seen.has(`${h.run}/${h.key}`)) this.seen.set(`${h.run}/${h.key}`, t);

    if (this.phase !== 'flight') return;
    // no helper crew (the players do every job): only the ground staff, who are not crew, still give their signal
    for (const h of hints) {
      if (h.by !== 'ground' || h.quiet) continue;
      if (t - (this.seen.get(`${h.run}/${h.key}`) ?? t) >= NPC.groundDelay) this.#do(GROUND, h.action, h.target, null);
    }
  }

  // ------------------------------------------------------------------ what goes out to the players

  #touch(event = null) {
    if (event) this.events.push(event);
    this.changed = true;
  }

  /** Everything a screen needs. Sent whole every time: a lost or repeated message cannot put players out of step. */
  snapshot(now) {
    this.v += 1;
    const f = this.flight;
    return {
      v: this.v,
      now,
      phase: this.phase,
      dev: this.dev,
      seats: STATIONS.map((s) => ({
        station: s.station, role: s.role, name: s.name,
        player: this.seats[s.station], playerName: this.players.get(this.seats[s.station])?.name ?? null,
      })),
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, ready: p.ready, station: this.seatOf(p.id) })),
      flight: f && this.phase !== 'lobby' ? {
        seed: f.seed,
        load: f.load, // real players when the flight began
        cabin: f.world.cabin, // 'full' | 'short' (cabin-plan.js): the screens check theirs is the same
        passengers: f.world.passengers, // the seats that are taken, the same for the whole flight
        t: f.t,
        startedAt: this.startedAt,
        skipped: this.skipped,
        speed: this.speed,
        phase: f.phase ? { id: f.phase.id, title: f.phase.title, startsAt: f.phaseStart[f.phase.id], endsAt: f.phaseStart[f.phase.id] + f.phase.s } : null,
        criticals: f.criticals.length,
        runs: f.entries.filter((e) => e.state === 'open').map((e) => ({
          key: e.key,
          id: e.def.id,
          title: e.def.title,
          closesAt: e.closesAt,
          steps: e.run.steps.map((s) => ({ key: s.key, status: s.status, flags: s.flags, by: s.by })),
        })),
        hints: this.phase === 'flight' ? f.hints().map((h) => ({
          run: h.run, key: h.key, action: h.action, target: h.target, by: h.by, owner: h.owner, cover: !!h.cover, not: h.not,
          group: h.group, taken: h.taken, score: h.score, quiet: !!h.quiet,
          deadline: h.deadline, optional: h.optional, text: h.text,
        })) : [],
        world: structuredClone(this.world), // a copy: a screen must never hold the room's own object
      } : null,
      result: this.result,
      debrief: this.rows,
    };
  }

  /** What changed since the last call: one-shot events for sounds and flashes, and whether to send a new snapshot. */
  flush() {
    const out = { events: this.events, changed: this.changed };
    this.events = [];
    this.changed = false;
    return out;
  }
}
