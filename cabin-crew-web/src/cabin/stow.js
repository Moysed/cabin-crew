// A passenger putting their carry-on away, as a person does it (Mond 2026-11-25: "the arms do not lift with the bag,
// only the bag floats up: make the stowing look real"). One timeline per way of stowing, in seconds from when they
// reach their row; every number is a keyframe eased to the next, so nothing pops:
//   'two'   a trolley, a duffel, a case, a big backpack: turn to the bin, the left hand up to open it, the handle
//           pushed down, both hands on the bag (bent to it), swung up to the chest (leaning back under it), pressed up
//           and forward into the bin with both arms out, a shove, the left hand up again to shut the door, then sit.
//   'one'   a light bag that goes up (row 1: a bulkhead in front): the same, lifted in the right hand alone.
//   'under' a small bag: off the shoulder into the right hand, a step into the row, a squat, set down and pushed under
//           the seat in front, up again, then sit. The bin stays shut.
// The arms are angles for the walk shader (pax-life.js paxStow: shoulder and elbow of each arm, about X; a lean of the
// body about the hips; a squat), and the hand is worked out here from the same angles (handAt: the shader's own
// sums), so the bag is in the hands because it is placed from them. No models needed: plain numbers.
import { squatDrop } from './pax-life.js';

export const SIT_T = 0.8; // s: the end of their time at the row is sitting down
const smooth01 = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/** A track [[t, v], ...] at time t: eased from each key to the next, held before the first and after the last. */
export function track(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) return keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * smooth01((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
  return keys[keys.length - 1][1];
}

const HANG = [0.0, -0.12]; // an arm at rest: [shoulder, elbow]
// the lift with both hands (and the left hand opening and shutting the bin); 'one' uses the right arm's track alone
const TWO = {
  T: 4.0, sit: 3.2, turn: [0, 0.4], open: 0.32, shut: 2.8, gone: 3.25, handle: 0.35,
  shR: [[0.4, 0.05], [0.95, -0.2], [1.55, -0.62], [2.2, -2.42], [2.45, -2.5], [2.9, -0.3], [3.2, 0]],
  elR: [[0.4, -0.1], [0.95, -0.3], [1.55, -1.75], [2.2, -0.2], [2.45, -0.08], [2.9, -0.35], [3.2, -0.12]],
  shL: [[0, 0], [0.4, -2.6], [0.58, -2.45], [0.95, -0.2], [1.55, -0.62], [2.2, -2.42], [2.45, -2.5], [2.75, -2.62], [3.0, -2.3], [3.3, 0]],
  elL: [[0, -0.12], [0.4, -0.25], [0.95, -0.3], [1.55, -1.75], [2.2, -0.2], [2.45, -0.08], [2.75, -0.2], [3.0, -0.6], [3.3, -0.12]],
  lean: [[0, 0], [0.4, -0.05], [0.6, -0.02], [0.95, 0.38], [1.55, -0.13], [2.2, 0.05], [2.45, 0.12], [2.9, -0.02], [3.3, 0]], // (back under the load at the chest, forward to reach the bin)
  squat: [[0.5, 0], [0.95, 0.42], [1.55, 0.05], [2.0, 0]],
  hold: [[0.5, 0], [0.95, 1]], // the bag: from where it was carried into the hands
  shove: [[2.2, 0], [2.45, 1]], // ...and out of them into the bin
  ka: [[0, 0], [0.2, 1], [3.3, 1], [3.55, 0]],
};
const ONE_L = { // (the left arm when the right lifts alone: only the bin's door)
  shL: [[0, 0], [0.4, -2.6], [0.6, -2.4], [1.0, 0], [2.45, 0], [2.75, -2.62], [3.0, -2.3], [3.3, 0]],
  elL: [[0, -0.12], [0.4, -0.25], [1.0, -0.12], [2.45, -0.12], [2.75, -0.2], [3.0, -0.6], [3.3, -0.12]],
};
const UNDER = {
  T: 3.5, sit: 2.7, turn: [0, 0.5], step: [0.5, 1.3],
  shR: [[0.1, 0], [0.32, -0.4], [0.62, 0.0], [1.3, 0.0], [2.0, -0.7], [2.2, -0.98], [2.7, 0]],
  elR: [[0.1, -0.1], [0.32, -1.35], [0.62, -0.1], [1.3, -0.1], [2.0, -0.1], [2.2, -0.05], [2.7, -0.12]],
  shL: [[1.3, 0], [2.0, -0.35], [2.7, 0]], elL: [[1.3, -0.12], [2.0, -0.5], [2.7, -0.12]],
  lean: [[1.3, 0], [2.0, 0.34], [2.2, 0.38], [2.7, 0]],
  squat: [[1.3, 0], [2.0, 0.9], [2.2, 0.9], [2.7, 0]],
  hold: [[0.12, 0], [0.6, 1]],
  shove: [[2.0, 0], [2.25, 1]],
  ka: [[0, 0], [0.2, 1], [2.75, 1], [2.95, 0]],
};

/** How this bag is put away: { mode: 'two' | 'one' | 'under' | 'none', T (seconds at the row), sit (when they sit down) }. */
export function stowPlan(bag) {
  if (!bag) return { mode: 'none', T: SIT_T + 0.5, sit: 0.5 };
  if (bag.under) return { mode: 'under', T: UNDER.T, sit: UNDER.sit };
  const light = bag.kind === 'tote' || bag.kind === 'shoulder';
  return { mode: light ? 'one' : 'two', T: TWO.T, sit: TWO.sit };
}

/**
 * Where a hand is, in the passenger's own frame (they face +Z, +X their left), at full size:
 * joint: { S, E, G } the shoulder, the elbow and the grip of that arm at rest (pax-life.js addPaxAttributes);
 * side +1 left, -1 right; sh, el: the angles; inward: metres the hand is brought toward the middle; lean, squat: the body.
 * (the shader's order: the forearm about the elbow, the arm about the shoulder, inward, the lean about the hips, the drop)
 */
export function handAt(joint, side, sh, el, inward, lean, squat, hip = 0.9) {
  const rx = (a, y, z) => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
  const { S, E, G } = joint;
  let [y, z] = rx(el, G[1] - E[1], G[2] - E[2]);
  [y, z] = rx(sh, E[1] + y - S[1], E[2] + z - S[2]);
  [y, z] = rx(lean, S[1] + y - hip, S[2] + z);
  return [G[0] - side * inward, hip + y - squatDrop(squat), z];
}

// how each kind is held: half the width between the hands, and its middle from its own origin (bags.js: their frames)
export const GRIP = {
  trolley: { half: 0.17, mid: [0, 0.34, -0.115] }, // (held a little above its middle: the hands on its upper sides)
  backpack: { half: 0.15, mid: [0, -0.2, -0.075] },
  duffel: { half: 0.27, mid: [0, -0.27, 0], yaw: Math.PI / 2 }, // across them, a hand at each end
  case: { half: 0.185, mid: [0, 0.14, 0] },
  tote: { half: 0.05, mid: [0, -0.27, 0] },
  shoulder: { half: 0.06, mid: [-0.07, -0.7, 0] },
};
// in one hand: where the hand is on it, from its own origin (the tote by its grip, a backpack by its loop, a shoulder bag by its strap low down)
export const IN_HAND = { tote: [0, 0, 0], backpack: [0, 0.05, -0.03], shoulder: [-0.05, -0.46, 0], duffel: [0, 0, 0], case: [0, 0.27, 0], trolley: [0, 0.54, -0.115] };
const PITCH = { // how it is turned as it goes up (top first into the bin)
  trolley: [[0.95, 0], [1.55, 0.75], [2.2, 1.45], [2.45, 1.57]],
  backpack: [[0.95, 0], [1.55, 0.35], [2.2, 1.25], [2.45, 1.5]],
};

/**
 * The stow at t seconds: the passenger's body and their bag.
 * bag: bags.js bagOf; joints: { 1: {S,E,G}, [-1]: {S,E,G} } (null: no arms known, the bag moves on its own);
 * o: { k (their size), stoop (their walk's own lean), arm0: [sh, el] (the right arm as they arrived) }.
 * Returns { yawK (0 the way they came, 1 facing the seat side, 2 facing the nose), stepK (0 in the aisle, 1 in their
 * row), arms: [shR, elR, shL, elL], ka, lean, squat, inward, sitK (0 to 1), binOpen, binShut (now past those moments),
 * bag: { o: [x, y, z] its origin in their frame, pitch, yaw (added to theirs), handle } | null (gone into the bin),
 * shove (0 to 1: out of the hands, to where it ends up) }.
 */
export function stowFrame(bag, joints, t, o = {}) {
  const plan = stowPlan(bag), K = plan.mode === 'under' ? UNDER : TWO, k = o.k ?? 1, stoop = o.stoop ?? 0;
  const out = { mode: plan.mode, yawK: 1, stepK: 0, arms: [0, -0.12, 0, -0.12], ka: 0, lean: 0, squat: 0, inward: 0, sitK: Math.max(0, Math.min(1, (t - plan.sit) / SIT_T)), binOpen: false, binShut: false, bag: null, shove: 0 };
  if (plan.mode === 'none') return out;
  const a0 = o.arm0 ?? HANG;
  const one = plan.mode !== 'two';
  const L = plan.mode === 'one' ? ONE_L : K;
  out.arms = [track([[0, a0[0]], ...K.shR], t), track([[0, a0[1]], ...K.elR], t), track(L.shL, t), track(L.elL, t)];
  out.ka = track(K.ka, t);
  out.lean = (stoop * 0.35 + track(K.lean, t) * (plan.mode === 'one' ? 0.5 : 1)) * out.ka; // (they straighten up to it, whatever their walk; a light bag: half the effort)
  out.squat = track(K.squat, t) * (plan.mode === 'one' ? 0.3 : 1);
  out.yawK = smooth01((t - K.turn[0]) / (K.turn[1] - K.turn[0]));
  if (plan.mode === 'under') { out.stepK = smooth01((t - K.step[0]) / (K.step[1] - K.step[0])); out.yawK += out.stepK; }
  else { out.binOpen = t >= K.open; out.binShut = t >= K.shut; }
  const g = GRIP[bag.kind] ?? GRIP.case, s = bag.scale;
  if (!one && joints) out.inward = Math.abs(joints[-1].G[0]) - (g.half * s + 0.03) / k; // (the hands on its two sides)
  out.shove = track(K.shove, t);
  out.hold = track(K.hold, t);
  if (plan.mode !== 'under' && t >= K.gone) return out; // (in the bin, the door shut on it)
  if (!joints) { out.bag = { free: true, handle: t < (K.handle ?? 0) }; return out; }
  const hR = handAt(joints[-1], -1, out.arms[0], out.arms[1], out.inward, out.lean, out.squat).map((v) => v * k);
  let at, pitch = 0, yaw = 0;
  if (one) { // hanging from the right hand
    const h = IN_HAND[bag.kind] ?? IN_HAND.tote;
    if (plan.mode === 'one') pitch = track([[1.55, 0], [2.2, -0.9], [2.45, -1.3]], t); // (swung up and in, its bottom first)
    const c = Math.cos(pitch), sn = Math.sin(pitch), hy = h[1] * s, hz = h[2] * s;
    at = [hR[0] - h[0] * s, hR[1] - (hy * c - hz * sn), hR[2] - (hy * sn + hz * c)];
  } else { // between the two hands
    const hL = handAt(joints[1], 1, out.arms[2], out.arms[3], out.inward, out.lean, out.squat).map((v) => v * k);
    pitch = PITCH[bag.kind] ? track(PITCH[bag.kind], t) : 0;
    yaw = g.yaw ?? 0;
    const c = Math.cos(pitch), sn = Math.sin(pitch), my = g.mid[1] * s, mz = g.mid[2] * s;
    at = [(hR[0] + hL[0]) / 2, (hR[1] + hL[1]) / 2 - (my * c - mz * sn), (hR[2] + hL[2]) / 2 - (my * sn + mz * c)];
  }
  out.bag = { o: at, pitch, yaw, handle: t < (K.handle ?? 0) };
  return out;
}
