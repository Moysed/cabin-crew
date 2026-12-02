// Everyone on their feet in the cabin while boarding, played forward together (Mond 2026-11-25: "passengers must not
// walk through each other; if one is in trouble the others wait"). The walking-on queue, the mix-up's second passenger,
// whoever is shown to another seat and a bag left in the aisle are one set of bodies: nobody steps into the space of
// another (CLEAR, centre to centre) unless it takes them further away. It runs on a fixed step from the start of
// boarding, from the room's state only (the flight clock and world.boarding), so every screen, and one that joins
// late, has the same people in the same places. No three.js: plain numbers, tested in test/aisle.test.mjs.
//
// The single aisle cannot be got round (a 3+3 cabin, seats to the walls, one door in): a body in the aisle holds up
// everyone behind it until it moves. What the crew can do about it is ask them to step into a free row (session.js
// 'aside').

export const DT = 0.1; // s: the fixed step (a screen draws between the last two steps: always a tenth of a second behind)
export const CLEAR = 0.5; // m centre to centre: someone standing is not walked into closer than this (a body is about 0.36 wide)
export const STEP_BEHIND = 0.75; // m: the queue, to the back of the one ahead
export const SIT_T = 0.8; // s: sitting down, or getting up
const EASE_WALK = 7; // per second: from standing to walking (and back)
// A walker in the queue steps like a person (Mond 2026-11-25: "the waiting should look natural"): they speed up and slow
// down (never a slide at full stride from a standstill), stop short of the one ahead, and once stopped they stand a
// moment and only set off again when there is a real step to take (no twitching between walking and standing for every
// few centimetres the queue creeps).
const ACCEL = 1.6; // m/s/s: setting off
const DECEL = 2.0; // m/s/s: the most they slow down by (so they stop where the room ends, not past it)
const GO_GAP = 0.3; // m: the room it takes to set off again (a step)
const MIN_STOP = 0.8; // s: standing at least this long once stopped
const PROBE = [0.1, 0.2, 0.35, 0.5, 0.7]; // m ahead: where they look for someone in the way (beside the queue order)
const MIN_AMT = 0.25; // the shortest step, as a share of a full one (the walk cycle runs on distance / this)

export const legLen = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const pathLen = (p) => p.slice(1).reduce((n, q, i) => n + legLen(p[i], q), 0);
/** Where along a path (metres from its start) someone is, and which way they face (yaw: the models face +Z). */
export function along(p, s) {
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], l = legLen(a, b);
    if (s <= l || i === p.length - 1) {
      const k = l ? Math.min(1, Math.max(0, s / l)) : 1;
      return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) };
    }
    s -= l;
  }
  return { x: p[0][0], z: p[0][1], yaw: 0 };
}

/**
 * walkers: [{ key, at, path, v, stow, hold }] in the order they step in: they walk their path (into the aisle, to
 *   their row), spend stow seconds there and sit (seated). hold: they stop at the end and stay standing (the mix-up's
 *   second passenger, who finds their seat taken).
 * movers: [{ key, at, path, v, up, sit, prev, after, ignore }]: someone shown elsewhere, from at on. up: they get up out
 *   of a seat first (the path starts at that seat's aisle spot, which must be free); sit: they sit down at the end, or
 *   stay standing there. prev: the walker or mover (the same person) they take over from, once that one has got where it
 *   was going. after: a mover that must be out of its seat first. ignore: a key whose body does not count at the start.
 *   A mover going toward the nose (against the queue) waits in their seat until nobody coming down the aisle is in the
 *   way, and while they wait or walk the queue is held at the door.
 * Either may have until: the second they are gone from the cabin (no longer anybody's obstacle).
 * obstacles: [{ x, z, r, from, until }]: something standing in the aisle between those seconds (the oversized bag).
 * sDoor: metres along every walker's path to the door (where the queue is held).
 */
export function createAisle({ walkers = [], movers = [], obstacles = [], sDoor = 0 }) {
  const W = walkers.map((w) => ({ ...w, type: 'walk', len: pathLen(w.path), s: 0, sPrev: 0, amt: 0, amtPrev: 0, left: w.stow, leftPrev: w.stow, in: false, tIn: null, seated: false, done: false,
    vel: 0, c: 0, cPrev: 0, idle: 0, idlePrev: 0, tStop: -1e9 })); // (c: distance on the walk cycle; idle: 0 walking to 1 waiting)
  const byKey = new Map();
  for (const w of W) byKey.set(w.key, w);
  const M = movers.map((m) => {
    const len = pathLen(m.path), z = m.path.map((p) => p[1]);
    return { ...m, type: 'move', len, s: 0, sPrev: 0, amt: 0, amtPrev: 0, state: 'wait', tUp: null, tWalk: null, tSit: null,
      fwd: m.path.at(-1)[1] < m.path[0][1] - 0.3, zLo: Math.min(...z) - CLEAR, zHi: Math.max(...z) + CLEAR };
  });
  // prev / after name a mover by its id, or are one of the walkers or movers given (the body played here is a copy)
  const ref = (k) => (k == null ? null : typeof k === 'object' ? W[walkers.indexOf(k)] ?? M[movers.indexOf(k)] ?? null : M.find((m) => m.id === k) ?? null);
  for (const m of M) { m.prev = ref(m.prev); m.after = ref(m.after); }
  const all = [...W, ...M];
  const sim = { t: 0, walkers: W, movers: M, held: false };

  /** Where a body stands now (null: not in the aisle, not yet on board, or sitting). */
  function posOf(a, t) {
    if (a.type === 'walk') return a.seated || a.done || !a.in ? null : along(a.path, a.s);
    if (a.state === 'wait' || a.state === 'done') return null;
    if (a.state === 'up') return { x: a.path[0][0], z: a.path[0][1] };
    return along(a.path, a.s);
  }
  /** Would stepping from p0 to p1 take `me` into someone's space (closer than CLEAR, and closer than before)? */
  function blocked(me, p0, p1, t) {
    for (const b of all) {
      if (b === me) continue;
      const q = posOf(b, t);
      if (!q) continue;
      const d1 = Math.hypot(p1.x - q.x, p1.z - q.z);
      if (d1 < CLEAR && d1 < Math.hypot(p0.x - q.x, p0.z - q.z) - 1e-9) return b;
    }
    for (const o of obstacles) {
      if (t < o.from || t >= o.until) continue;
      const d1 = Math.hypot(p1.x - o.x, p1.z - o.z);
      if (d1 < (o.r ?? CLEAR) && d1 < Math.hypot(p0.x - o.x, p0.z - o.z) - 1e-9) return o;
    }
    return null;
  }
  /** Nobody within CLEAR of p (but those in `not`: bodies, or keys). */
  function free(p, t, not) {
    for (const b of all) {
      if (not.includes(b) || not.includes(b.key)) continue;
      const q = posOf(b, t);
      if (q && Math.hypot(p.x - q.x, p.z - q.z) < CLEAR) return false;
    }
    return true;
  }
  const there = (a) => !a || (a.type === 'walk' ? a.in && (a.hold ? a.s >= a.len - 1e-6 : a.seated) : a.state === 'there');
  const outOfSeat = (a) => !a || a.state === 'walk' || a.state === 'sit' || a.state === 'there' || a.state === 'done';
  /** Anyone still coming down the aisle through the stretch a forward mover will use. */
  const oncoming = (m) => W.some((w) => !w.seated && !w.done && w.in && w.s > sDoor + 1e-6
    && w.path.at(-1)[1] >= m.zLo && along(w.path, w.s).z <= m.zHi);
  /** Someone shown elsewhere already on their way the other way along the same stretch (they would meet face to face). */
  const facing = (m) => M.some((o) => {
    if (o === m || o.fwd === m.fwd || (o.state !== 'up' && o.state !== 'walk')) return false;
    const z0 = along(o.path, o.s).z, z1 = o.path.at(-1)[1];
    return Math.max(z0, z1) >= m.zLo && Math.min(z0, z1) <= m.zHi;
  });
  const ready = (m, t) => t >= m.at && there(m.prev) && outOfSeat(m.after);

  sim.step = () => {
    const t = (sim.t = Math.round((sim.t + DT) * 1000) / 1000);
    for (const a of all) { a.sPrev = a.s; a.amtPrev = a.amt; if (a.type === 'walk') { a.leftPrev = a.left; a.cPrev = a.c; a.idlePrev = a.idle; } }
    // a passenger going against the queue: the crew hold the boarding at the door until they are through
    sim.held = M.some((m) => m.fwd && (m.state === 'up' || m.state === 'walk' || (m.state === 'wait' && ready(m, t))));
    const advance = (a, lim) => {
      const s1 = Math.max(a.s, Math.min(lim, a.s + a.v * DT));
      if (s1 > a.s && !blocked(a, along(a.path, a.s), along(a.path, s1), t)) a.s = s1;
    };
    // a walker's step: the room ahead (the queue order, the door, anyone or anything in the way), a speed that rises and
    // falls within it, and the walk cycle run on the distance at the length of step that speed takes
    const stepWalker = (w, lim, t) => {
      let room = Math.max(0, lim - w.s), toEnd = lim >= w.len - 1e-6; // (toEnd: the room ends at their own row)
      const p0 = along(w.path, w.s);
      for (const d of PROBE) {
        if (d > room) break;
        if (blocked(w, p0, along(w.path, w.s + d), t)) { room = Math.max(0, d - 0.12); toEnd = false; break; }
      }
      if (toEnd && room < 0.03) { w.s = w.len; w.vel = 0; w.amt = 0; return; } // (there)
      if (w.vel === 0 && ((room < GO_GAP && !toEnd) || t - w.tStop < MIN_STOP)) return; // (standing: until there is a step to take)
      const vt = Math.min(w.v, Math.sqrt(2 * DECEL * Math.max(0, room - 0.02)));
      w.vel = room < 0.03 ? 0 : vt < w.vel ? vt : Math.min(vt, w.vel + ACCEL * DT);
      const ds = Math.min(w.vel * DT, room);
      if (ds > 1e-6 && !blocked(w, p0, along(w.path, w.s + ds), t)) {
        w.s += ds;
        w.amt = Math.min(1, w.vel / (0.7 * w.v));
        w.c += ds / Math.max(w.amt, MIN_AMT);
      } else w.vel = 0;
      if (w.vel === 0) { w.amt = 0; w.tStop = t; }
    };
    let ahead = null;
    for (const w of W) {
      if (w.until != null && t >= w.until) w.done = true; // (gone: the mix-up's second passenger left with the ground staff)
      if (w.seated || w.done) continue;
      if (!w.in) { // in order: nobody after them is in yet either; and they wait in the gate lounge until there is room on the bridge
        if (t < w.at || (ahead && ahead.s < STEP_BEHIND)) break;
        w.in = true; w.tIn = t;
      }
      if (w.s < w.len) {
        let lim = ahead ? Math.min(w.len, ahead.s - STEP_BEHIND) : w.len;
        if (sim.held && w.s <= sDoor + 1e-6) lim = Math.min(lim, sDoor);
        stepWalker(w, lim, t);
      } else {
        w.vel = 0; w.amt = 0;
        if (!w.hold && (w.left -= DT) <= 0) { w.seated = true; w.tSeated = t; continue; } // (tSeated: pax-life.js settles them in from then)
      }
      // waiting in the queue (not at their row yet): eased in after they have stood a moment, out at once as they go
      const waiting = w.s < w.len - 1e-6 && w.vel === 0 && t - w.tStop >= 0.4;
      w.idle += ((waiting ? 1 : 0) - w.idle) * Math.min(1, DT * (waiting ? 1.5 : 6));
      ahead = w;
    }
    for (const m of M) {
      if (m.until != null && t >= m.until) m.state = 'done';
      const s0 = m.s;
      if (m.state === 'wait' && ready(m, t) && (!m.up || free({ x: m.path[0][0], z: m.path[0][1] }, t, [m, m.prev, m.ignore])) && (!m.fwd || !oncoming(m)) && !facing(m)) {
        if (m.prev) { m.prev.done = true; if (m.prev.type === 'move') m.prev.state = 'done'; }
        m.state = m.up ? 'up' : 'walk'; m.tUp = t; if (!m.up) m.tWalk = t;
      } else if (m.state === 'up' && t - m.tUp >= SIT_T - 1e-6) { m.state = 'walk'; m.tWalk = t; }
      if (m.state === 'walk') {
        if (m.s < m.len) advance(m, m.len);
        if (m.s >= m.len - 1e-6) { m.state = m.sit ? 'sit' : 'there'; m.tSit = t; }
      } else if (m.state === 'sit' && t - m.tSit >= SIT_T - 1e-6) m.state = 'done';
      m.amt += ((m.s > s0 + 1e-5 ? 1 : 0) - m.amt) * Math.min(1, DT * EASE_WALK);
    }
  };
  /** Play on to boarding second t (the step just past it). */
  sim.to = (t) => { for (let guard = 0; sim.t < t - 1e-9 && guard < 4000; guard++) sim.step(); return sim; };
  /** How far between the last two steps t is (0: the one before, 1: the last one). */
  sim.alpha = (t) => Math.min(1, Math.max(0, (t - (sim.t - DT)) / DT));
  /** Walkers still to get past aisle point z (on their way, not there yet, and in front of it): held up by whoever stands there. */
  // (a passenger already up and walking to another seat counts too, whichever way they go)
  sim.behind = (z) => [
    ...W.filter((w) => !w.seated && !w.done && w.in && w.s < w.len - 1e-6 && w.path.at(-1)[1] > z + 0.2 && along(w.path, w.s).z < z),
    ...M.filter((m) => m.state === 'walk' && (z - along(m.path, m.s).z) * (m.path.at(-1)[1] - z) > 0 && Math.abs(m.path.at(-1)[1] - z) > 0.2),
  ].map((a) => a.key);
  sim.byKey = byKey;
  return sim;
}
