// The jolts of the turbulence: the aircraft drops, hard, a few times while it lasts (50 s, flight.js). Every screen
// works them out from the same clock (the snapshot's turbulence.began, flight seconds), so the whole crew feels the
// same drop at the same moment: a thump and a buzz in the hands (outside.js), everyone grabbing their armrests and their
// heads snapping (pax-life.js paxJolt), and the passengers whose belts are still open thrown up out of their seats into
// the bins, then dropped back askew (people.js). Mond 2026-11-24: "the unbelted ones should fly out of their seats".
//
// The first comes 8 s in: a crew that heard the Captain's warning (30 s before) has the belts on by then, a crew that
// did not watches people hit the ceiling, which is what the belt step's own reason says happens.

/** [seconds after the turbulence began, how hard 0..1] */
export const JOLTS = [[8, 1], [17.5, 0.55], [27, 1], [36, 0.7], [44, 0.9]];
/** How long one throw lasts (s): up, pinned against the bins, down, a bounce, then slumped. */
export const THROW_S = 1.2;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The latest jolt at e seconds into the turbulence: { i, tau (s since it hit), sev } or null before the first. */
export function lastJolt(e) {
  let out = null;
  JOLTS.forEach(([at, sev], i) => { if (e >= at) out = { i, tau: e - at, sev }; });
  return out;
}

/** The jolt felt by everyone now, 0..1: a sharp hit and a quick fade (heads snap, hands grab). */
export function joltNow(e) {
  const j = lastJolt(e);
  if (!j) return 0;
  return j.sev * smooth(0, 0.06, j.tau) * Math.exp(-Math.max(0, j.tau - 0.06) * 3.2);
}

const fr = (x) => x - Math.floor(x);
const pick = (seed, k) => fr(Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453);

/**
 * An unbelted passenger thrown by the jolts: { lift (m), pitch, roll, yaw (rad), dx (m, toward the aisle) }.
 * seed: their own number (each one flies their own way, and differently each jolt). side: -1 left of the aisle, +1 right.
 */
export function thrown(e, seed, side) {
  const out = { lift: 0, pitch: 0, roll: 0, yaw: 0, dx: 0 };
  const j = lastJolt(e);
  if (!j) return out;
  const r = (k) => pick(seed + j.i * 3.17, k);
  const H = (0.3 + 0.16 * r(1)) * j.sev, t = j.tau;
  let lift;
  if (t < 0.26) lift = H * Math.sin((Math.PI / 2) * (t / 0.26)); // up out of the seat
  else if (t < 0.42) lift = H; // pinned against the bins
  else if (t < 0.78) lift = H * (1 - ((t - 0.42) / 0.36) ** 2); // falling back
  else if (t < 1.05) lift = 0.05 * j.sev * Math.sin(Math.PI * (t - 0.78) / 0.27); // a bounce on the cushion
  else lift = 0;
  const air = H > 0 ? lift / H : 0;
  // tumbling while in the air; once down they stay askew a while (dazed), easing back over a few seconds
  const askew = Math.exp(-Math.max(0, t - THROW_S) / 2.5) * smooth(0.6, 1.0, t) * j.sev;
  out.lift = lift;
  out.pitch = (r(2) - 0.5) * (0.9 * air + 0.35 * askew);
  out.roll = (r(3) - 0.5) * (0.8 * air + 0.4 * askew);
  out.yaw = (r(4) - 0.5) * (0.6 * air + 0.3 * askew);
  out.dx = -side * (0.04 + 0.08 * r(5)) * (air + 0.5 * askew); // thrown a little toward the aisle
  return out;
}
