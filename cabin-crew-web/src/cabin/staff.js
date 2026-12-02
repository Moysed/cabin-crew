// The ground staff who take the oversized bag at door L1 (Mond 2026-11-25: "gimme the employee of receiving luggage
// and walk away"). Called down the jet bridge when a crew member tags the bag, they come down the side of the bridge
// (the boarding passengers come down its middle) and wait outside the door. When the bag is handed over (session.js
// bag_to_door: handedAt) the case stands at the door; they reach for its pulled-out handle, take it, a nod, turn round
// and drag it back up the bridge and out through the gate. All of it from the room's times on the flight clock: every
// screen sees them in the same place, and one that joins late sees them where they are by then.
// Pure numbers: people.js draws them (a standing passenger's walk, in a hi-vis vest: build-models.js STAFF_LOOK) and
// puts the case in their hand from where the shader draws that hand (bags.js caseInHand), as it does every carry-on.
import { along, pathLen } from './aisle.js';
import { BRIDGE_DARK } from './layout.js';

/** Their own number (pax-life.js GAITS): a brisk walker, the right arm free for a handle, nothing in the left hand. */
export const STAFF_SEED = 0.52;
export const STAFF_V = 1.2; // m/s
const CALL_S = 1.5; // s from the tag to their setting off (a call on the radio)
// Down the side of the bridge (z0 -5.0): the boarding passengers come down its middle (z -4.2), and while the bag holds
// the aisle up a queue of them stands there all the way back to the gate (seed 1729: eight at once), so the lane keeps
// a body clear of theirs. Dragged behind on the way out, the case is a little into the wall (5 cm at most): the bridge
// is 1.6 m wide, a queue and a person with a 48 cm case do not fit side by side in it.
const LANE = -4.686, OUT = -4.6; // z: coming down (and waiting), going back with the case behind (its hand is on the wall side)
const AT = [-2.83, LANE]; // where they wait, facing in through door L1 (+X); the case is set down at their front right
const DOOR = [[-8.7, -4.55], [-7.4, -4.55]]; // through the gate lounge's door (its jamb at z -4.7)
export const IN_PATH = [...DOOR, [-6.4, LANE], AT];
// With the bridge cut short (layout.js bridgeCut, Mond 2026-11-26) they wait nearer the door, in the light before the
// dark (their back 0.25 m clear of it), and walk the same way otherwise: out of the dark and back into it.
const CUT_AT_X = -2.45; // (at most this far out: a 0.8 m bridge)
const routes = new Map();
function route(cut) {
  const k = cut ?? 'all';
  if (!routes.has(k)) {
    const at = cut == null ? AT : [Math.min(CUT_AT_X, Math.max(AT[0], cut + BRIDGE_DARK + 0.25)), LANE];
    const inP = cut == null ? IN_PATH : [...DOOR, [-6.4, LANE], at];
    const outP = [[at[0] - 0.15, OUT], [-6.4, OUT], ...DOOR.slice().reverse(), [-9.2, -4.55]];
    routes.set(k, { at, inP, outP, lenIn: pathLen(inP), lenOut: pathLen(outP) });
  }
  return routes.get(k);
}
/** Their arms reaching for the handle (stow.js: shoulder then elbow, right then left, rad about X, minus is forward). */
export const REACH_ARMS = [-0.55, -0.5, 0.06, -0.14];
/** Seconds from when the case is down at the door and they are there: the hand on the handle, the nod, the turn, off. */
export const STAFF_T = { reach: 0.2, grip: 1.0, nod: 1.2, nodEnd: 2.0, turn: 2.3, walk: 3.5 };
const LEAN = 0.08; // rad: leaning in to the case while they hold it
const smooth01 = (k) => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };

/**
 * The ground staff at flight second `now` for the room's oversized bag (session.js world.boarding.bag), or null (not
 * called, or the door shut on it). { ph: in | wait | reach | hold | turn | out | off, fig: { x, z, yaw, walk: { s (m:
 * their walk cycle), amt, idle, bag }, stow (stow.js numbers) | null } | null (out of sight), held (their hand on the
 * handle: the case goes where the hand is), park (the case: 1 stood upright, 0 dragged), caseYaw, drop (the case is
 * down at the door), t0 (flight second they start for it: drop and they are there) }. cut: where the venue's jet bridge
 * is cut short (layout.js bridgeCut), or null.
 */
export function staffAt(bag, now, cut = null) {
  const { at: AT, inP: IN_PATH, outP: OUT_PATH, lenIn, lenOut } = route(cut);
  if (!bag || bag.takenAt == null || (bag.state !== 'tagged' && bag.state !== 'gone')) return null;
  const go = bag.takenAt + CALL_S, there = go + lenIn / STAFF_V;
  const H = bag.handedAt ?? (bag.state === 'gone' ? bag.takenAt : null); // (an older room: gone with no time, as it was taken)
  const drop = H != null && now >= H, t0 = H == null ? Infinity : Math.max(H, there);
  const base = { held: false, park: 1, caseYaw: 0, drop, t0 }; // (set down side on to them: its handle toward the middle of the bridge, its body along the wall)
  if (now < go) return { ph: 'off', fig: null, ...base };
  if (now < there) { // coming down the bridge
    const s = (now - go) * STAFF_V, at = along(IN_PATH, s);
    return { ph: 'in', fig: { ...at, walk: { s, amt: 0.15 + 0.85 * smooth01(Math.min(s, lenIn - s) / 0.5), idle: 0, bag: false }, stow: null }, ...base };
  }
  const u = now - t0, wait = { x: AT[0], z: AT[1], yaw: Math.PI / 2 };
  if (!(u >= 0)) return { ph: 'wait', fig: { ...wait, walk: { s: lenIn, amt: 0, idle: 1, bag: false }, stow: null }, ...base };
  const T = STAFF_T;
  if (u < T.turn) { // a hand out to the handle, on it, a nod (they lean in and back as one)
    const ka = smooth01((u - T.reach) / (T.grip - T.reach)), nod = 0.1 * Math.sin(Math.PI * smooth01((u - T.nod) / (T.nodEnd - T.nod)));
    return { ph: u < T.grip ? 'reach' : 'hold', fig: { ...wait, walk: { s: lenIn, amt: 0, idle: 1 - ka, bag: false }, stow: { ka, arms: REACH_ARMS, lean: LEAN * ka + nod, squat: 0, inward: 0 } }, ...base, held: u >= T.grip };
  }
  if (u < T.walk) { // turning round with it: the arm goes from in front to back by their side, the case from stood to tipped onto its wheels
    const k = smooth01((u - T.turn) / (T.walk - T.turn));
    return { ph: 'turn', fig: { x: AT[0] - 0.15 * k, z: AT[1] + (OUT - LANE) * k, yaw: Math.PI / 2 + Math.PI * k,
      walk: { s: lenIn + 0.4 * k, amt: 0.6 * Math.sin(Math.PI * k), idle: 0, bag: true }, stow: { ka: 1 - k, arms: REACH_ARMS, lean: LEAN * (1 - k), squat: 0, inward: 0 } },
      ...base, held: true, park: 1 - k, caseYaw: -Math.PI / 2 * k }; // (the case swings round on its spinners to trail behind them)
  }
  const tw = u - T.walk, s = STAFF_V * (tw < 0.5 ? tw * tw : tw - 0.25); // (setting off: half a second to get up to speed)
  if (s >= lenOut) return null; // through the gate: gone
  const at = along(OUT_PATH, s);
  return { ph: 'out', fig: { ...at, walk: { s: lenIn + 0.4 + s, amt: Math.min(smooth01(s / 0.6), smooth01((lenOut - s) / 0.4) * 0.85 + 0.15), idle: 0, bag: true }, stow: null }, ...base, held: true, park: 0, caseYaw: at.yaw };
}
