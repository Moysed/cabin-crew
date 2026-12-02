// Small secondary motion, so a thing in the hand feels like it has weight (Mond 2026-11-30: "ของแต่ละอันมี physics ...
// small animations but feel immersive"). No physics engine: a damped spring per thing, cheap enough for Quest.
//   sway:   a thing in the hand tilts about the grip, its bottom lagging behind the hand's acceleration, then swings
//           back (heavy things slow and deep, light ones quick and small); lifted off its wheels, the trolley hangs
//           from the hand like a pendulum.
//   settle: let go of a thing and it falls onto what is under it, lands with a little wobble and comes to rest.
// Pure maths on plain numbers: hands.js turns the angles into rotations (test/jiggle.test.mjs).

/** Spring settings: k stiffness (1/s^2), c damping (1/s), gain (rad per m/s^2 of hand acceleration), max (rad). */
export const SWAY = {
  light: { k: 110, c: 13, gain: 0.006, max: 0.12 }, // a card, a boarding pass, a tag
  normal: { k: 70, c: 9, gain: 0.011, max: 0.2 }, // a handset, a drink, a demo prop
  heavy: { k: 38, c: 6, gain: 0.018, max: 0.24 }, // an extinguisher, the fire bag, the ice bucket
  tool: { k: 80, c: 11, gain: 0.008, max: 0.1 }, // a tool being aimed: a little life, not enough to spoil the aim
  hang: { k: 10, c: 1.6, gain: 0.03, max: 0.5 }, // the trolley lifted off the floor: a pendulum about the hand (g / L)
  roll: { k: 55, c: 7, gain: 0.012, max: 0.1 }, // the trolley on its wheels: it rocks side to side round a turn
};
const A_MAX = 30; // m/s^2: more than this is a jump (a test hand, a teleport, a lost frame), not a swing

/** A fresh spring: tilt (x, z) and its speed, and the hand's last position and velocity. */
export const makeSway = () => ({ ax: 0, az: 0, vx: 0, vz: 0, p: null, v: null, roll: 0, vroll: 0, rolled: 0 });

/** The hand's acceleration from its last two frames (world, m/s^2), clamped; [0,0,0] on the first frames or a jump. */
export function handAccel(s, pos, dt) {
  if (!(dt > 0) || dt > 0.1) { s.p = [pos.x, pos.y, pos.z]; s.v = null; return [0, 0, 0]; }
  const p = [pos.x, pos.y, pos.z];
  if (!s.p || Math.hypot(p[0] - s.p[0], p[1] - s.p[1], p[2] - s.p[2]) > 0.5) { s.p = p; s.v = null; return [0, 0, 0]; }
  const v = [(p[0] - s.p[0]) / dt, (p[1] - s.p[1]) / dt, (p[2] - s.p[2]) / dt];
  const a = s.v ? [(v[0] - s.v[0]) / dt, (v[1] - s.v[1]) / dt, (v[2] - s.v[2]) / dt] : [0, 0, 0];
  s.p = p;
  s.v = s.v ? [s.v[0] * 0.5 + v[0] * 0.5, s.v[1] * 0.5 + v[1] * 0.5, s.v[2] * 0.5 + v[2] * 0.5] : v; // (a little smoothing: hand tracking jitters)
  const n = Math.hypot(a[0], a[1], a[2]);
  return n > A_MAX ? a.map((x) => (x * A_MAX) / n) : a;
}

/** One spring step toward target (semi-implicit Euler, substepped so a slow frame cannot blow it up). */
function spring(x, v, target, cfg, dt) {
  const n = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    v += (-cfg.k * (x - target) - cfg.c * v) * h;
    x += v * h;
  }
  return [Math.max(-cfg.max, Math.min(cfg.max, x)), v];
}

/**
 * Step the tilt for a hand acceleration a = [ax, ay, az] (world). Returns the tilt { x, z } (rad, about the world X and
 * Z axes through the grip): the bottom of the thing lags behind the hand (the hand speeds up +X: the bottom swings -X).
 */
export function stepSway(s, a, dt, cfg = SWAY.normal) {
  const tx = Math.max(-cfg.max, Math.min(cfg.max, a[2] * cfg.gain));
  const tz = Math.max(-cfg.max, Math.min(cfg.max, -a[0] * cfg.gain));
  [s.ax, s.vx] = spring(s.ax, s.vx, tx, cfg, dt);
  [s.az, s.vz] = spring(s.az, s.vz, tz, cfg, dt);
  return { x: s.ax, z: s.az };
}

/** The trolley rocking on its wheels: the hand's acceleration across the way it is pulled (side: unit [x, z]). */
export function stepRoll(s, a, side, dt, cfg = SWAY.roll) {
  const lateral = a[0] * side[0] + a[2] * side[1];
  [s.roll, s.vroll] = spring(s.roll, s.vroll, -lateral * cfg.gain, cfg, dt);
  return s.roll;
}

/** Wheels on a cabin floor: a small rattle (m, up) for the distance rolled, more the faster it goes. */
export function rumble(s, moved, speed) {
  s.rolled += moved;
  return 0.0025 * Math.min(1, speed / 1.2) * (Math.sin(s.rolled * 37) * 0.6 + Math.sin(s.rolled * 91) * 0.4);
}

const G = 9.8, WOBBLE = 0.55; // m/s^2; seconds the landing wobble lasts
/**
 * A thing let go: from where the hand left it (height above its rest: drop, m) it falls onto its rest, then wobbles.
 * Returns { t: 0, fall: s, kick: rad } for stepSettle. minFall: at least this long to get there (a lean to stand up).
 */
export function makeSettle(drop, minFall = 0) {
  const d = Math.max(0, drop);
  const fall = Math.max(minFall, Math.sqrt((2 * d) / G)); // (minFall: time to turn upright even with no drop)
  return { t: 0, fall, kick: Math.min(0.18, 0.05 + Math.sqrt(2 * G * d) * 0.05) };
}
/**
 * Where a settling thing is at s.t (advance it by dt first): k (0..1) of the way from the release pose to the rest
 * (falling: speeding up), lift (m) above the rest (falling, or a little bounce), tilt (rad) of the wobble. done once still.
 */
export function stepSettle(s, dt) {
  s.t += dt;
  if (s.t < s.fall) { const u = s.t / s.fall; return { k: u * u, lift: 0, tilt: 0, done: false }; }
  const w = s.t - s.fall;
  if (w >= WOBBLE) return { k: 1, lift: 0, tilt: 0, done: true };
  const e = Math.exp(-7 * w);
  return { k: 1, lift: Math.max(0, Math.sin(w * 26)) * 0.006 * e * (s.kick / 0.18), tilt: s.kick * e * Math.sin(w * 19), done: false };
}
