// Passengers that behave like people, at no extra draw calls: everything moves in the vertex shader.
// Every passenger runs their own routine, a new thing every 15 to 25 seconds: scroll their phone or read their book
// (the ones who hold one), doze off with the head tipped over and the eyes shut, look out of the window, chat with
// a neighbour with a hand going. Under that they always breathe, sway and blink, and they look up at a crew
// member who comes close in front of them (dozers sleep on). Turbulence wakes everyone and shakes them.
// Each passenger model gets vertex attributes when it loads (addPaxAttributes): how much of the head, the upper
// body, an arm and its forearm a vertex belongs to, and where the neck, hips, shoulder and elbow are from that vertex.
// The offsets are relative, so a model moved to its middle (centred meshes) still bends at its own joints.
import * as THREE from 'three';
import { BOOK_BETA, READ_OPEN, POCKET_POSE, EAR_POSE, GIVE_POSE, armPose as seatedArm, bookPlacement } from './pax-props.js';

/** Shared by every passenger material: the clock, the player's eyes (world) and the turbulence (0 to 1). */
export const PAX_U = {
  paxTime: { value: 0 },
  paxTarget: { value: new THREE.Vector3(0, 1.6, -100) },
  paxTurb: { value: 0 },
  /** A jolt of the turbulence now, 0..1 (cabin/jolts.js joltNow): heads snap, hands grab. */
  paxJolt: { value: 0 },
  /** For pictures and tuning: everyone does one thing (1 phone or book, 2 doze, 3 window, 4 talk, 5 hand to face, 6 just sitting); 0 = their own routine. */
  paxForce: { value: 0 },
  /** For pictures: what everyone who sits down does first (settling in, paxPose: 2 doze, 3 window, 4 talk, 5 earphones; a hand with something in it takes it out); 0 = their own. */
  paxSettlePick: { value: 0 },
  /** Up to four passengers answering a crew member right now: xyz where they sit (world), w 1 while they speak. */
  paxSpeak: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -9, 0, 0)) },
  /** One seated passenger holding something out to me (people.js offer): x, z where they sit (world), the arm (+1 left, -1 right), how far out (0 to 1). */
  paxGive: { value: new THREE.Vector4(0, -9, 0, 0) },
  /** The book that opens (seated-b, pax-props.js bookPlacement): the spine's middle and its axis, then the turn (axis, rad) and shift that carry it open between both hands. */
  paxBookO: { value: new THREE.Vector3() }, paxBookX: { value: new THREE.Vector3(0, 0, 1) },
  paxBookK: { value: new THREE.Vector3(0, 1, 0) }, paxBookPhi: { value: 0 }, paxBookM: { value: new THREE.Vector3() },
};

/**
 * The models that come alive: hip height, and what they are (the head and arm joints come from the manifest).
 * kind: 0 a passenger, 1 holds a book in the left hand (+X), -1 a phone in the right hand, 2 crew (no dozing on duty).
 */
export const PAX_POSE = {
  'passenger-seated-a': { hip: 0.5, kind: -1 }, 'passenger-seated-b': { hip: 0.5, kind: 1 },
  'passenger-seated-c': { hip: 0.5, kind: 0 }, 'passenger-seated-d': { hip: 0.5, kind: 0 },
  'passenger-seated-e': { hip: 0.5, kind: 0 }, 'passenger-seated-f': { hip: 0.5, kind: 0 },
  'passenger-child-seated': { hip: 0.48, kind: 0 },
  ...Object.fromEntries('abcdef'.split('').map((k) => [`passenger-standing-${k}`, { hip: 0.9, kind: 0, walk: true }])),
  'passenger-child-standing': { hip: 0.9, kind: 0, walk: true }, // (built at an adult's size, drawn at 0.72)
  'crew-seated': { hip: 0.5, kind: 2 },
};

// ---- walking on (the standing passengers in boarding). One walk cycle is two steps: a leg is on the floor for half
// of it, going straight back under the hip at the walking speed (so the foot does not skate), and swings forward
// with the knee bent for the other half. The body rides on the leg that is down (it bobs twice a cycle); the arms
// swing against the legs. A figure sitting down bends its hips and knees to a right angle and drops to the seat.
const LEG = 0.86; // hip joint height of the standing models (people.mjs: the legs start at 0.86)
const LEG_X = 0.088; // the hip joints sideways
const KNEE = 0.39; // knee under the hip joint
const STEP_Z = 0.26; // the foot from under the hip to the front (or back) of a step
const KNEE_FLEX = 0.75; // rad, the most a swinging knee bends
const ARM_SWING = 0.32; // rad, a hanging arm forward (or back) at most
const SIT_HIP = -1.45, SIT_KNEE = 1.45, SIT_DROP = 0.36, SIT_ARM = -0.35;
// Putting a bag away (Mond 2026-11-25: "the arms do not lift with the bag"): stow.js gives each walker their arms
// (paxStow: the right shoulder and elbow, the left shoulder and elbow, radians about X) and their body (paxStow2: how
// much of that is on, 0 to 1; a lean of everything above the hips, + forward; a squat, 0 to 1; metres the hands come in
// toward the middle, to take a bag by its two sides). A full squat: the thigh this far forward, the knee this far bent.
export const SQUAT_HIP = 0.9, SQUAT_KNEE = 1.7;
/** How far the hips come down in a squat (0 to 1): the shader's own sum. */
export const squatDrop = (c) => KNEE * (1 - Math.cos(SQUAT_HIP * c)) + (LEG - KNEE) * (1 - Math.cos((SQUAT_KNEE - SQUAT_HIP) * c));
/** Metres a passenger goes with each step (half a walk cycle): the walk cycle is distance / (2 * WALK_STEP). */
export const WALK_STEP = 2 * STEP_Z;
// Everyone walks their own way (Mond 2026-11-24: "they all walk the same, it looks unnatural"). From a walker's own
// number g (paxWalk.w, 0.05 to 0.95, fixed for the walk) come: the stride (long and slow or short and quick: the
// cycle runs 1 / stride as fast, so the feet never slide), how far the arms swing (and a quarter keep the right arm
// still, a hand on a bag strap), how much the knees bend; their posture (a forward stoop, a side-to-side sway, the
// shoulders turning against the hips); and what their eyes do (paxPose: looking up for their row, down at the pass).
// Small differences in one walk read as the same walk (Mond 2026-11-24, again: "the walk has not changed"), so each
// walker is first one of a few distinct KINDS of walker, then varied a little within it. speed: of the walking speed
// (people.js: a quick one catches up and waits behind a slow one, as in a real queue); stride: of WALK_STEP; arm: the
// swing; knee: the bend; stoop: rad forward; sway: rad side to side with the steps; twist: rad the shoulders turn;
// head: rad looking down; one: the right arm hangs still (a bag on that shoulder); lean: rad sideways (its weight).
export const GAITS = [
  { share: 0.24, speed: 1.25, stride: 1.14, arm: 1.35, knee: 1.15, stoop: 0.02, sway: 0.012, twist: 0.07, head: -0.04, one: 0, lean: 0 }, // brisk, in a hurry
  { share: 0.16, speed: 0.62, stride: 0.72, arm: 0.22, knee: 0.5, stoop: 0.26, sway: 0.025, twist: 0.02, head: 0.22, one: 0, lean: 0 }, // older, slow and stooped
  { share: 0.2, speed: 0.8, stride: 0.88, arm: 0.3, knee: 0.85, stoop: 0.12, sway: 0.01, twist: 0.02, head: 0.55, one: 1, lean: 0 }, // eyes on the phone
  { share: 0.2, speed: 1.0, stride: 1.0, arm: 1.0, knee: 1.0, stoop: 0.05, sway: 0.02, twist: 0.05, head: 0.0, one: 1, lean: 0.08 }, // a heavy bag on one shoulder
  { share: 0.2, speed: 0.92, stride: 1.04, arm: 1.2, knee: 1.05, stoop: 0.0, sway: 0.075, twist: 0.14, head: -0.06, one: 0, lean: 0 }, // loose, swinging the hips
];
const fr1 = (x) => x - Math.floor(x);
/** Which kind of walker g is (an index into GAITS). */
export function gaitOf(g) {
  const r = fr1(g * 7.77);
  let acc = 0;
  for (let i = 0; i < GAITS.length; i++) { acc += GAITS[i].share; if (r < acc) return i; }
  return GAITS.length - 1;
}
/**
 * Does walker g drag a rolling trolley behind them (bags.js bagOf)? Only one whose right arm is free. The shader says
 * the same of a walker with a bag (paxWalk.w below zero): that arm is held back and still, the handle in the hand.
 */
export const dragsTrolley = (g) => { const k = GAITS[gaitOf(g)]; return !(k.head > 0.3 || k.one > 0.5) && fr1(g * 13.7) < 0.55; };
// A walker's pose runs on the flight clock (Mond 2026-11-25: the queue waiting "should look natural", and every screen
// sees the same thing), not the screen's own: it rides in paxWalk.x with the walk cycle (no attribute left for it):
// the cycle's fraction plus twice the clock in 64ths of a second (whole numbers: fract() still gives the cycle back).
const CLOCK_Q = 64, CLOCK_WRAP = 480; // (wrapped: float precision; a wrap is one small jump every eight minutes)
/** paxWalk.x for walk cycle u at clock t (seconds; null: this screen's own clock). */
export const packWalk = (u, t) => {
  const c = ((t ?? performance.now() / 1000) % CLOCK_WRAP + CLOCK_WRAP) % CLOCK_WRAP;
  return u - Math.floor(u) + 2 * Math.round(c * CLOCK_Q);
};
// ---- The shader's pose of a standing passenger, on the CPU (Mond 2026-11-25: "the hands do not really hold the bags,
// and the bags do not move with them"). A bag is placed from where the shader puts the hand that holds it (or the
// shoulder or the back it hangs on), with the same numbers the instance is drawn with (paxInstance) and the same sums
// in the same order as paxPose + paxWalkPose below. Change one, change the other: test/browser grip readout measures it.
const frc = (x) => x - Math.floor(x);
const sstep = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const mixN = (a, b, k) => a + (b - a) * k;
const mix3 = (a, b, k) => [mixN(a[0], b[0], k), mixN(a[1], b[1], k), mixN(a[2], b[2], k)];
const rX = (a, v) => { const c = Math.cos(a), n = Math.sin(a); return [v[0], v[1] * c - v[2] * n, v[1] * n + v[2] * c]; };
const rY = (a, v) => { const c = Math.cos(a), n = Math.sin(a); return [c * v[0] + n * v[2], v[1], -n * v[0] + c * v[2]]; };
const rZ = (a, v) => { const c = Math.cos(a), n = Math.sin(a); return [c * v[0] - n * v[1], n * v[0] + c * v[1], v[2]]; };
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const gaitV = (g) => { const k = GAITS[gaitOf(g)]; return { A: [k.stride, k.arm, k.knee, k.stoop], B: [k.sway, k.twist, k.head, k.one], lean: k.lean }; };
/** The shader's paxIdx. */
export const idleHash = (n, g, s) => frc(n * 0.6180339887 + g * (9.13 + s) + frc(n * n * 0.0137));
/** The shader's paxIdleWhat: { act, e, sd }. */
export function idleWhat(g, t, bagged) {
  const L = 4 + 3 * frc(g * 5.3), k = (t + g * 41) / L, u = frc(k) * L;
  const r = idleHash(Math.floor(k), g, 0), sd = idleHash(Math.floor(k), g, 3.7) > 0.5 ? 1 : -1;
  const e = sstep(0, 0.9, u) * sstep(L, L - 0.9, u);
  let act = Math.min(5, Math.floor(r * 6));
  const { A, B } = gaitV(g);
  const phoneR = B[2] > 0.3, strapR = B[3] > 0.5, passL = A[0] > 0.8 && frc(g * 9.3) < 0.4;
  const pack = phoneR || (strapR && frc(g * 13.7) >= 0.6);
  if (phoneR && act > 1.5) act = 3;
  if (act === 3 && !phoneR && (bagged || strapR)) act = passL ? 0 : 4;
  if (act === 4 && passL) act = 1;
  if (act === 5 && !pack) act = 2;
  return { act, e, sd };
}
/** The shader's paxWeight. */
export const weightOn = (g, t) => 2 * sstep(-0.5, 0.5, Math.sin(t * (0.36 + 0.3 * frc(g * 3.3)) * 0.5 + g * 20)) - 1;

/**
 * The numbers a standing passenger's instance is drawn with (build-models.js add: paxWalk, paxStow, paxStow2):
 * walk (people.js: u, amt, sit, seed, bag, t, idle) or null (standing still: still, their number), stow (stow.js
 * stowFrame) or null, k their size (a child's walk cycle is in their own steps).
 */
export function paxInstance(walk, stow, k = 1, still = 0.5) {
  const w = [packWalk((walk?.u ?? 0) / k, walk?.t), walk?.amt ?? 0, walk?.sit ?? 0, walk ? (walk.bag ? -walk.seed : walk.seed) : 1 + still];
  const on = stow?.ka > 0;
  return { w, s: on ? [stow.arms[0], stow.arms[1], stow.arms[2], stow.arms[3]] : [walk?.idle ?? 0, 0, 0, 0], s2: on ? [stow.ka, stow.lean, stow.squat, stow.inward] : [0, 0, 0, 0] };
}

// what the shader works out once per instance (paxWalkPose's top, paxPose's walker numbers)
function poseOf(inst, U) {
  const [wx, amt, sit, ww] = inst.w, g = Math.abs(ww), bagged = ww < 0;
  const { A, B, lean } = gaitV(g);
  const ka = inst.s2[0], ia = ka <= 0 ? Math.min(1, Math.max(0, inst.s[0])) : 0, t = Math.floor(wx) / (2 * CLOCK_Q);
  const o = { wx, amt, sit, g, bagged, A, B, glean: lean, ka, sq: inst.s2[2], ia, t, uL: frc(wx), turb: U?.turb ?? 0, jolt: U?.jolt ?? 0 };
  o.st = A[0] * (0.95 + 0.1 * frc(g * 3.17));
  o.ak = A[1] * (0.85 + 0.3 * frc(g * 5.71));
  o.poseL = g >= 1 || (A[0] > 0.8 && frc(g * 9.3) < 0.4) ? 1 : 0;
  o.poseR = B[2] > 0.3 ? 2 : B[3] > 0.5 ? 3 : bagged ? (frc(g * 13.7) < 0.55 ? 4 : 5) : 0;
  const zs = STEP_Z * o.st * (1 - 2 * frc(2 * o.uL));
  o.drop = mixN((LEG - Math.sqrt(LEG * LEG - zs * zs)) * amt, SIT_DROP, sit) + squatDrop(o.sq);
  o.act = 0; o.ie = 0; o.sd = 0; o.wsh = 0;
  if (o.ia > 0) { const w = idleWhat(g, o.t, bagged); o.act = w.act; o.ie = w.e; o.sd = w.sd; o.wsh = weightOn(g, o.t); }
  return o;
}
// paxPose for a walker: the upper body (wy: paxW.y; pp: paxP), nothing else touches a vertex below the neck
function upperBody(q, p, wy, pp, o, inst) {
  if (wy <= 0) return q;
  const h = o.g, h2 = frc(h * 7.31 + 0.137), ph = h * 6.2832, t = o.t;
  const hips = add3(p, [pp[0], pp[3], pp[2]]);
  const v = sub3(q, hips);
  v[1] *= 1 + Math.sin(t * 1.7 + ph) * 0.016;
  const shake = o.turb * (0.035 * Math.sin(t * 17 + ph) + 0.02 * Math.sin(t * 23 + ph * 3));
  let sway = 0.022 * Math.sin(t * 0.31 + ph * 1.3) + shake;
  let lean = 0.06 * sstep(0.55, 1, Math.sin(t * 0.11 + ph * 2));
  let twist = 0;
  const wa = o.amt, gp = 6.2832 * o.uL, up = 1 - o.sit;
  lean += (o.A[3] + 0.03 * frc(h * 6.7)) * up * (1 - inst.s2[0]);
  sway += o.B[0] * (0.85 + 0.3 * frc(h * 8.3)) * Math.sin(gp) * wa - o.glean * up;
  twist = o.B[1] * (0.85 + 0.3 * frc(h * 9.1)) * Math.sin(gp) * wa;
  if (o.ia > 0) {
    sway += o.ia * (-0.035 * o.wsh + (o.act < 0.5 ? 0.07 * o.sd * o.ie : 0));
    twist += o.ia * 0.05 * Math.sin(t * 0.21 + ph * 2);
    lean += o.ia * (o.act > 2.5 && o.act < 4.5 ? 0.06 * o.ie : 0);
  }
  const rr = add3(rY(twist, rZ(sway, rX(lean, v))), hips);
  const jl = o.jolt * (0.7 + 0.6 * h2);
  rr[1] += o.turb * 0.012 * Math.sin(t * 19 + ph * 2) + jl * 0.045 * wy;
  return mix3(q, rr, wy);
}
// paxWalkPose for an arm vertex: l4 its shoulder (minus position) and side * (2 + swing share), k4 its elbow and forearm share
function armPose(q, p, l4, k4, o, inst) {
  const part = Math.abs(l4[3]), side = Math.sign(l4[3]);
  const pose = side > 0 ? o.poseL : o.poseR, free = pose < 0.5 ? 1 : 0.1;
  const sw = mixN(side * ARM_SWING * o.ak * free * (part - 2) * Math.cos(6.2832 * o.uL) * o.amt, SIT_ARM * (part - 2), o.sit);
  let bend = pose < 0.5 ? -0.12 - 0.12 * o.amt : pose < 1.5 ? -1.97 : pose < 2.5 ? -1.8 : pose < 3.5 ? -2.45 : pose < 4.5 ? -0.05 : -0.08;
  let lift = pose > 1.5 && pose < 2.5 ? -0.3 : pose > 2.5 && pose < 3.5 ? 0.12 : pose > 3.5 && pose < 4.5 ? 0.26 : 0;
  if (o.ia > 0) {
    const tw = o.t, g = o.g;
    let ib = pose < 0.5 ? -0.2 - 0.05 * Math.sin(tw * 0.8 + g * 9 + side) : bend, il = pose < 0.5 ? 0.02 * Math.sin(tw * 0.5 + g * 7 + side) : lift;
    if (side < 0 && pose > 3.5 && pose < 4.5) { ib = -1.0; il = -0.12; }
    if (side < 0 && o.act === 3 && pose < 2.5) { ib = mixN(ib, -1.8, o.ie); il = mixN(il, -0.3, o.ie); }
    if (side > 0 && o.act === 4 && pose < 0.5) { ib = mixN(ib, -1.75, o.ie); il = mixN(il, -0.38, o.ie); }
    if (o.act === 5 && (side > 0 ? o.poseL < 0.5 : o.poseR < 0.5)) {
      const pull = o.ie * (side > 0 || o.poseL > 0.5 ? 1 : 0);
      ib = mixN(ib, -2.45 + 0.12 * Math.sin(tw * 3 + g * 5), pull); il = mixN(il, 0.12, pull);
    }
    bend = mixN(bend, ib, o.ia); lift = mixN(lift, il, o.ia);
  }
  const ka = o.ka, S = inst.s;
  const el = add3(p, [k4[0], k4[1], k4[2]]);
  q = mix3(q, p, ka);
  q = mix3(q, add3(rX(mixN(bend * (1 - o.sit), side > 0 ? S[3] : S[1], ka), sub3(q, el)), el), k4[3]);
  const sh = add3(p, [l4[0], l4[1], l4[2]]);
  q = add3(rX(mixN(sw + lift * (1 - o.sit), side > 0 ? S[2] : S[0], ka), sub3(q, sh)), sh);
  q[0] -= side * inst.s2[3] * ka * Math.min(1, Math.max(0, l4[1] / 0.55));
  return q;
}
// the end of paxWalkPose: a stow's lean (lw: 1 an arm, else paxW.y), the drop, the weight over one leg
function endPose(q, p, lw, pp, o, inst) {
  if (lw > 0 && inst.s2[1] !== 0) { const hc = [p[0] + pp[0], p[1] + pp[3], 0]; q = mix3(q, add3(rX(inst.s2[1], sub3(q, hc)), hc), lw); }
  q = [q[0], q[1] - o.drop, q[2]];
  if (o.ia > 0) q[0] += 0.028 * o.ia * o.wsh * Math.min(1, Math.max(0, p[1] / LEG));
  return q;
}
/**
 * A vertex of a standing passenger's model as the shader draws it (model frame, before the instance's matrix), from its
 * own attributes (A: the geometry's, vi its index) and the instance's (paxInstance shape). U: { turb, jolt } (PAX_U).
 * Only the body below the neck (a head or an eye vertex: null).
 */
export function walkerVertex(A, vi, inst, U) {
  const g4 = (a) => [a.getX(vi), a.getY(vi), a.getZ(vi), a.getW(vi)];
  const p = [A.position.getX(vi), A.position.getY(vi), A.position.getZ(vi)], W = g4(A.paxW), pp = g4(A.paxP), l4 = g4(A.paxS), k4 = g4(A.paxE);
  if (W[0] > 0 || W[3] > 0.5) return null;
  const o = poseOf(inst, U);
  let q = upperBody([...p], p, W[1], pp, o, inst);
  const part = Math.abs(l4[3]);
  if (part >= 2) q = armPose(q, p, l4, k4, o, inst);
  else if (part > 0) return null; // (a leg: not needed here)
  return endPose(q, p, part >= 2 ? 1 : W[1], pp, o, inst);
}
/**
 * A point of a standing passenger as the shader poses it (model frame at full size, before their instance's matrix),
 * from their rig (pax-life.js addPaxAttributes userData.paxJoints: joints[side] { S, E, G, share }, hips, hip):
 * where: { arm: side, at: a point on that hand (default its grip G) } | { body: [x, y, z] a point on the upper body }.
 * Returns { p, R } (R: the columns of how a small piece there is turned: [x, y, z] axes).
 */
export function posePoint(rig, inst, where, U) {
  const o = poseOf(inst, U), hip = rig.hip, wyOf = (y) => sstep(hip + 0.1, hip + 0.45, y);
  const at = (pt) => {
    const pp = [rig.hips[0] - pt[0], 0, rig.hips[2] - pt[2], hip - pt[1]];
    if (where.arm) {
      const j = rig[where.arm], l4 = [...sub3(j.S, pt), where.arm * (2 + j.share)], k4 = [...sub3(j.E, pt), 1];
      let q = upperBody([...pt], pt, wyOf(pt[1]), pp, o, inst);
      q = armPose(q, pt, l4, k4, o, inst);
      return endPose(q, pt, 1, pp, o, inst);
    }
    const q = upperBody([...pt], pt, 1, pp, o, inst);
    return endPose(q, pt, 1, pp, o, inst);
  };
  const base = where.arm ? (where.at ?? rig[where.arm].G) : where.body, d = 0.01;
  const p = at(base);
  const ax = (v) => sub3(at(add3(base, v)), p).map((x) => x / d);
  return { p, R: [ax([d, 0, 0]), ax([0, d, 0]), ax([0, 0, d])] };
}
/** A walker's stride, as a share of WALK_STEP (the shader's own formula). */
export const strideOf = (g) => GAITS[gaitOf(g)].stride * (0.95 + 0.1 * fr1(g * 3.17));
/** A walker's speed, as a share of the walking speed (people.js). */
export const speedOf = (g) => GAITS[gaitOf(g)].speed * (0.93 + 0.14 * fr1(g * 5.31));
// the same in the shader: the kind's numbers as an if-chain (GLSL ES has no table of structs to index)
const gaitGLSL = () => {
  const f4 = (x) => x.toFixed(4);
  let acc = 0;
  const rows = GAITS.map((k, i) => {
    acc += k.share;
    const cond = i === GAITS.length - 1 ? 'else' : `${i ? 'else ' : ''}if (r < ${f4(acc)})`;
    return `  ${cond} { A = vec4(${f4(k.stride)}, ${f4(k.arm)}, ${f4(k.knee)}, ${f4(k.stoop)}); B = vec4(${f4(k.sway)}, ${f4(k.twist)}, ${f4(k.head)}, ${f4(k.one)}); lean = ${f4(k.lean)}; }`;
  });
  return `void paxGait(float g, out vec4 A, out vec4 B, out float lean) {
  float r = fract(g * 7.77);
${rows.join(String.fromCharCode(10))}
}`;
};

/**
 * The walk, as the shader does it (for tests): cycle u (1 = two steps), walking 0 to 1, sitting down 0 to 1.
 * Angles about the hip / knee in radians (negative hip: the foot forward; positive knee: the foot back), drop in metres.
 */
export function walkPose(u, amt, sit, g = null) {
  const fr = (x) => x - Math.floor(x), mix = (a, b, k) => a + (b - a) * k;
  const st = g == null ? 1 : strideOf(g), kf = g == null ? 1 : GAITS[gaitOf(g)].knee * (0.9 + 0.2 * fr(g * 4.13));
  const leg = (v) => {
    let z, flex = 0;
    if (v < 0.5) z = STEP_Z * st * (1 - 4 * v);
    else { const a = 2 * Math.PI * (v - 0.5); z = -STEP_Z * st * Math.cos(a); flex = KNEE_FLEX * kf * Math.sin(a); }
    return { hip: mix(-Math.asin(z / LEG) * amt, SIT_HIP, sit), knee: mix(flex * amt, SIT_KNEE, sit) };
  };
  const L = leg(fr(u)), R = leg(fr(u + 0.5));
  const zs = STEP_Z * st * (1 - 4 * 0.5 * fr(2 * fr(u)));
  return { hipL: L.hip, kneeL: L.knee, hipR: R.hip, kneeR: R.knee, drop: mix((LEG - Math.sqrt(LEG * LEG - zs * zs)) * amt, SIT_DROP, sit) };
}

const f = (x) => x.toFixed(4);
const WALK_GLSL = /* glsl */ `
// A walker's limbs ride in the seated figures' arm attributes (a model is one or the other, and a program has only 16
// attributes: the two that stow.js needs took the last ones):
// paxL: a leg or an arm that swings: its hip (shoulder) minus position (xyz); w: side (+1 left) times the leg's share (0 to 1), or 2 + the arm's swing share
// paxK: the elbow minus position (xyz), w how much of the vertex is forearm
#define paxL paxS
#define paxK paxE
vec3 paxWalkPose(vec3 p, vec3 q) {
  float amt = paxWalk.y, sit = paxWalk.z;
  if (paxKind() < 3.5) return q; // (only the walkers; one standing still still holds their hands their way)
  float uL = fract(paxWalk.x), g = abs(paxWalk.w);
  bool bagged = paxWalk.w < 0.0; // (a carry-on in the right hand: people.js, Mond 2026-11-25)
  vec4 GA, GB; float glean; paxGait(g, GA, GB, glean); // what kind of walker (pax-life.js GAITS)
  float st = GA.x * (0.95 + 0.1 * fract(g * 3.17)); // their stride (strideOf)
  float kf = GA.z * (0.9 + 0.2 * fract(g * 4.13)); // how much their knees bend
  float ak = GA.y * (0.85 + 0.3 * fract(g * 5.71)); // their arm swing
  // their hands (Mond 2026-11-24: "why are the hands the same on everyone"): the left swings free or holds the boarding
  // pass up in front; the right swings, holds a phone up to read (eyes on the phone), or grips a bag strap at the chest
  // (a bag on the shoulder). Standing still (g >= 1, people.js) the pass is up: it is what they are showing.
  float poseL = g >= 1.0 || (GA.x > 0.8 && fract(g * 9.3) < 0.4) ? 1.0 : 0.0;
  // ...or, with a carry-on: holds a trolley's handle behind them (4: the arm back and still, it is being dragged) or
  // carries a bag at their side (5: the arm straight down, hardly swinging)
  float poseR = GB.z > 0.3 ? 2.0 : GB.w > 0.5 ? 3.0 : bagged ? (fract(g * 13.7) < 0.55 ? 4.0 : 5.0) : 0.0;
  float zs = ${f(STEP_Z)} * st * (1.0 - 2.0 * fract(2.0 * uL)); // the foot on the floor
  float drop = mix((${f(LEG)} - sqrt(${f(LEG * LEG)} - zs * zs)) * amt, ${f(SIT_DROP)}, sit);
  float ka = paxStow2.x, sq = paxStow2.z; // (stowing a bag: their arms and body are stow.js's)
  // waiting in the queue (paxIdleAmt): the weight on one leg, the other knee easy; the hands do what they are doing
  float ia = paxIdleAmt(), tw = paxWalkT(), ie = 0.0, sd = 0.0, act = 0.0, wsh = 0.0;
  if (ia > 0.0) { act = paxIdleWhat(g, tw, ie, sd); wsh = paxWeight(g, tw); }
  drop += ${f(KNEE)} * (1.0 - cos(${f(SQUAT_HIP)} * sq)) + ${f(LEG - KNEE)} * (1.0 - cos(${f(SQUAT_KNEE - SQUAT_HIP)} * sq));
  float part = abs(paxL.w), side = sign(paxL.w);
  if (part > 0.0 && part <= 1.0) { // a leg: the knee, then the whole leg about the hip
    float u = fract(uL + (side > 0.0 ? 0.0 : 0.5));
    float z, flex = 0.0;
    if (u < 0.5) z = ${f(STEP_Z)} * st * (1.0 - 4.0 * u);
    else { float a = 6.2832 * (u - 0.5); z = -${f(STEP_Z)} * st * cos(a); flex = ${f(KNEE_FLEX)} * kf * sin(a); }
    float relax = ia * clamp(-side * wsh, 0.0, 1.0); // (the leg not stood on: the knee eases, the foot a little forward)
    float hipA = mix(-asin(z / ${f(LEG)}) * amt, ${f(SIT_HIP)}, sit) - ${f(SQUAT_HIP)} * sq - 0.1 * relax;
    float kneeA = mix(flex * amt, ${f(SIT_KNEE)}, sit) + ${f(SQUAT_KNEE)} * sq + 0.22 * relax;
    vec3 hip = p + paxL.xyz, knee = hip - vec3(0.0, ${f(KNEE)}, 0.0);
    vec3 r = mix(q, paxRotX(kneeA) * (q - knee) + knee, smoothstep(${f(KNEE - 0.04)}, ${f(KNEE + 0.04)}, paxL.y));
    r = paxRotX(hipA) * (r - hip) + hip;
    q = mix(q, r, part);
  } else if (part >= 2.0) { // an arm, against the leg on its side; first the forearm about the elbow (their hand pose)
    float pose = side > 0.0 ? poseL : poseR;
    float free = pose < 0.5 ? 1.0 : 0.1; // (a hand that holds something hardly swings)
    float sw = mix(side * ${f(ARM_SWING)} * ak * free * (part - 2.0) * cos(6.2832 * uL) * amt, ${f(SIT_ARM)} * (part - 2.0), sit);
    float bend = pose < 0.5 ? -0.12 - 0.12 * amt : pose < 1.5 ? -1.97 : pose < 2.5 ? -1.8 : pose < 3.5 ? -2.45 : pose < 4.5 ? -0.05 : -0.08;
    float lift = pose > 1.5 && pose < 2.5 ? -0.3 : pose > 2.5 && pose < 3.5 ? 0.12 : pose > 3.5 && pose < 4.5 ? 0.26 : 0.0; // (the phone: the upper arm forward; the strap: tucked in; the trolley: back)
    if (ia > 0.0) { // waiting: a trolley stood beside them, a hand on its handle; the phone, the watch, a strap; else hanging easy
      float ib = pose < 0.5 ? -0.2 - 0.05 * sin(tw * 0.8 + g * 9.0 + side) : bend, il = pose < 0.5 ? 0.02 * sin(tw * 0.5 + g * 7.0 + side) : lift;
      if (side < 0.0 && pose > 3.5 && pose < 4.5) { ib = -1.0; il = -0.12; }
      float iw = ia;
      if (side < 0.0 && act == 3.0 && pose < 2.5) { ib = mix(ib, -1.8, ie); il = mix(il, -0.3, ie); } // (the phone up to read)
      if (side > 0.0 && act == 4.0 && pose < 0.5) { ib = mix(ib, -1.75, ie); il = mix(il, -0.38, ie); } // (the wrist up to read the watch)
      if (act == 5.0 && (side > 0.0 ? poseL < 0.5 : poseR < 0.5)) { // (a hand to a backpack strap: never one that holds a bag)
        float pull = ie * (side > 0.0 || poseL > 0.5 ? 1.0 : 0.0);
        ib = mix(ib, -2.45 + 0.12 * sin(tw * 3.0 + g * 5.0), pull); il = mix(il, 0.12, pull);
      }
      bend = mix(bend, ib, iw); lift = mix(lift, il, iw);
    }
    vec3 el = p + paxK.xyz;
    q = mix(q, p, ka); // (stowing: the arm from its own rest, so the hand is exactly where stow.js works it out)
    q = mix(q, paxRotX(mix(bend * (1.0 - sit), side > 0.0 ? paxStow.w : paxStow.y, ka)) * (q - el) + el, paxK.w);
    vec3 sh = p + paxL.xyz;
    q = paxRotX(mix(sw + lift * (1.0 - sit), side > 0.0 ? paxStow.z : paxStow.x, ka)) * (q - sh) + sh;
    q.x -= side * paxStow2.w * ka * clamp(paxL.y / 0.55, 0.0, 1.0); // the hands in to the bag's sides: more, the further down the arm
  }
  // stowing: everything above the hips leans as one piece, the arms with it (after the arms: they turn about their own joints)
  float lw = part >= 2.0 ? 1.0 : paxW.y;
  if (lw > 0.0 && paxStow2.y != 0.0) { vec3 hc = vec3(p.x + paxP.x, p.y + paxP.w, 0.0); q = mix(q, paxRotX(paxStow2.y) * (q - hc) + hc, lw); }
  q.y -= drop;
  // waiting: the hips and everything above over the leg they stand on (the feet stay where they are)
  if (ia > 0.0) q.x += 0.028 * ia * wsh * clamp(p.y / ${f(LEG)}, 0.0, 1.0);
  return q;
}
`;

const GLSL = /* glsl */ `
${gaitGLSL()}
uniform float paxTime, paxTurb, paxForce, paxJolt, paxSettlePick;
uniform vec3 paxTarget;
uniform vec3 paxBookO, paxBookX, paxBookK, paxBookM; uniform float paxBookPhi; // (the book that opens: pax-props.js bookPlacement)
uniform vec4 paxSpeak[4];
uniform vec4 paxGive;
attribute vec4 paxW; // head weight, upper body weight, eye (mouth) centre minus y, 1 on an eye, 2 on the lips, 3 inside the mouth
attribute vec4 paxP; // neck minus position (xyz), hips minus position (y)
attribute vec4 paxS; // shoulder minus position (xyz), arm side (+1 left, -1 right, 0 not an arm); a walker (paxM 4): paxL
attribute vec4 paxE; // elbow minus position (xyz), forearm weight; a walker: paxK
attribute vec4 paxM; // x: what the model is (PAX_POSE kind; 4: a standing passenger who walks on), + 10 on the phone or the book in the hand; yzw: an earbud's way from the ear to the fingers
float paxPart() { return paxW.w > 11.5 ? paxW.w - 10.0 : 0.0; } // (pax-props.js: 2 the book's held half, 3 its other half, 4 the leaf, 5 an earbud; 0 none)
float paxKind() { return paxM.x > 7.0 ? paxM.x - 10.0 : paxM.x; } // (the phone or the book: addPaxAttributes marks it, so it can come out of a pocket)
attribute vec4 paxWalk; // per instance (standing passengers only): walk cycle, walking 0 to 1, sitting down 0 to 1, their own number
attribute vec4 paxStow; // per instance, putting a bag away (stow.js): the right shoulder, right elbow, left shoulder, left elbow (rad)
attribute vec4 paxStow2; // ...how much of it is on (0 to 1), the body's lean about the hips (rad), a squat (0 to 1), the hands in (m)
mat3 paxRotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 paxRotX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 paxRotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
vec3 paxRod(vec3 x, vec3 a, float g) { return x * cos(g) + cross(a, x) * sin(g) + a * dot(a, x) * (1.0 - cos(g)); } // (x turned by g about the unit axis a)
float paxHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// a walker's clock (pax-life.js packWalk) and how much they are waiting in the queue (paxStow.x while no bag is being put
// away: people.js, from aisle.js: 0 walking, 1 standing waiting)
float paxWalkT() { return floor(paxWalk.x) / ${2 * 64}.0; }
float paxIdx(float n, float g, float s) { return fract(n * 0.6180339887 + g * (9.13 + s) + fract(n * n * 0.0137)); }
float paxIdleAmt() { return paxKind() > 3.5 && paxStow2.x <= 0.0 ? clamp(paxStow.x, 0.0, 1.0) : 0.0; }
// What someone waiting in the queue is doing (Mond 2026-11-25: "natural, not stiff"): one thing for 4 to 7 s, then
// another, in their own order on the flight clock. 0 looking ahead at the hold-up (a lean to see past), 1 up at the
// bins, 2 looking round, 3 the phone, 4 the watch, 5 a backpack strap. What their hands hold already rules some out.
// e: eased in and out within the slot; sd: a side (+1 their left).
float paxIdleWhat(float g, float t, out float e, out float sd) {
  float L = 4.0 + 3.0 * fract(g * 5.3), k = (t + g * 41.0) / L, u = fract(k) * L;
  float r = paxIdx(floor(k), g, 0.0); // (not paxHash: sin() of a big number is not the same on a GPU and in JS)
  sd = paxIdx(floor(k), g, 3.7) > 0.5 ? 1.0 : -1.0;
  e = smoothstep(0.0, 0.9, u) * smoothstep(L, L - 0.9, u);
  float act = min(5.0, floor(r * 6.0));
  vec4 A, B; float l; paxGait(g, A, B, l);
  bool phoneR = B.z > 0.3, strapR = B.w > 0.5, bag = paxWalk.w < 0.0;
  bool passL = A.x > 0.8 && fract(g * 9.3) < 0.4;
  bool pack = phoneR || (strapR && fract(g * 13.7) >= 0.6);
  if (phoneR && act > 1.5) act = 3.0; // (the phone already in their hand: mostly that)
  if (act == 3.0 && !phoneR && (bag || strapR)) act = passL ? 0.0 : 4.0; // (the right hand is busy: the watch on the left)
  if (act == 4.0 && passL) act = 1.0;
  if (act == 5.0 && !pack) act = 2.0;
  return act;
}

// which foot a waiting walker stands on: -1 the right to 1 the left, swapping every 5 to 9 s
float paxWeight(float g, float t) { return 2.0 * smoothstep(-0.5, 0.5, sin(t * (0.36 + 0.3 * fract(g * 3.3)) * 0.5 + g * 20.0)) - 1.0; }

vec3 paxPose(vec3 p) {
  if (paxW.x + paxW.y + paxW.w + abs(paxS.w) <= 0.0) return p; // legs and hips stay in the seat
  mat4 M = modelMatrix;
  #ifdef USE_INSTANCING
  M = M * instanceMatrix;
  #endif
  vec3 o = (M * vec4(0., 0., 0., 1.)).xyz;
  // one number per passenger (per seat). A passenger walking on has their own (paxWalk.w): from where they stand it
  // changed every 10 cm, and the head snapped to a new look with every step (Mond 2026-11-24: the neck jerks)
  bool walker = paxKind() > 3.5;
  float h = walker ? abs(paxWalk.w) : paxHash(floor(o.xz * 10.0 + 0.5));
  float h2 = walker ? fract(abs(paxWalk.w) * 7.31 + 0.137) : paxHash(floor(o.zx * 7.0 + 3.5));
  float ph = h * 6.2832;
  float t = walker ? paxWalkT() : paxTime; // (on their feet: the flight clock, the same on every screen)
  mat3 R = mat3(M);
  bool crew = paxKind() > 1.5 && !walker;
  float holds = crew || walker ? 0.0 : paxKind(); // -1 phone (right hand), +1 book (left hand), 0 nothing

  // ---- the routine: one activity per slot of 15 to 25 s, eased in and out
  float L = 15.0 + 10.0 * h;
  float k = (t + h * 37.0) / L;
  float u = fract(k) * L;
  float r = paxHash(vec2(floor(k), h * 91.0));
  float use = 0.0, doze = 0.0, gaze = 0.0, talk = 0.0;
  if (crew) { gaze = step(0.6, r); }
  else if (holds != 0.0) { use = step(r, 0.5); doze = step(0.5, r) * step(r, 0.68); gaze = step(0.68, r) * step(r, 0.84); talk = step(0.84, r); }
  else { doze = step(r, 0.28); gaze = step(0.28, r) * step(r, 0.52); talk = step(0.52, r) * step(r, 0.78); }
  if (paxForce > 0.5) { use = float(paxForce == 1.0) * abs(holds); doze = float(paxForce == 2.0) * (crew ? 0.0 : 1.0); gaze = float(paxForce == 3.0); talk = float(paxForce == 4.0); u = L * 0.5; }
  float e = smoothstep(0.0, 1.8, u) * smoothstep(L, L - 1.8, u) * (1.0 - 0.8 * paxTurb); // turbulence: everyone stops
  use *= e; doze *= e; gaze *= e; talk *= e;
  if (walker) { use = 0.0; doze = 0.0; gaze = 0.0; talk = 0.0; } // on their feet: none of the seated routines
  // holding something out to me (people.js offer, paxGive): whatever they were doing stops, they look at me
  float giveMe = walker ? 0.0 : paxGive.w * step(length(paxGive.xy - o.xz), 0.3);
  use *= 1.0 - giveMe; doze *= 1.0 - giveMe; gaze *= 1.0 - giveMe; talk *= 1.0 - giveMe;

  // ---- settling in (Mond 2026-11-25: "when passengers just sat, change the behavior, gradually: grabbing the phone,
  // grabbing a book"): from the second they sat down (people.js: paxWalk.x on this clock, paxWalk.y 1; the aisle knows
  // when), each in their own time. A shuffle back into the seat, the belt from beside the hips to the lap (click), a
  // look round the cabin and out of the window; then the first thing they do: the phone out of a pocket, the book out
  // of the seat pocket in front (a hand goes there and comes back with it), or eyes shut, the window, a word with the
  // neighbour, earphones in and eyes shut. 7 to 40 s after sitting; then, after a while of it, their routine above.
  float sa = 1e4; // s since they sat (long ago: everyone already in their seat)
  if (!walker && !crew && paxWalk.y > 0.5) sa = max(0.0, paxTime - paxWalk.x);
  float h3 = fract(h * 5.17 + h2 * 2.3);
  float tb = 1.4 + 1.2 * h2; // the belt
  float tA = tb + 5.0 + 32.0 * h3 * h3; // the first thing they do
  float tF = tA + 14.0 + 10.0 * h; // their routine takes over
  float sw0 = (1.0 - smoothstep(tF, tF + 2.5, sa)) * step(paxForce, 0.5);
  float sw = sw0 * (1.0 - paxTurb); // (turbulence: they stop and hold on, as everyone does)
  float fa = fract(h * 7.3 + h2 * 1.7);
  float pick = holds != 0.0 ? 1.0 : fa < 0.3 ? 2.0 : fa < 0.55 ? 3.0 : fa < 0.8 ? 4.0 : 5.0; // (paxForce numbers: 1 the phone or the book; 5 earphones, then eyes shut)
  if (paxSettlePick > 0.5 && holds == 0.0) pick = paxSettlePick; // (pictures: everyone the same)
  float firstOn = holds != 0.0 ? smoothstep(tA + 1.3, tA + 2.3, sa) : pick == 5.0 ? smoothstep(tA + 2.6, tA + 3.6, sa) : smoothstep(tA + 0.2, tA + 1.6, sa);
  use = mix(use, firstOn * abs(holds), sw); doze = mix(doze, firstOn * float(pick == 2.0 || pick == 5.0), sw);
  gaze = mix(gaze, firstOn * float(pick == 3.0), sw); talk = mix(talk, firstOn * float(pick == 4.0), sw);
  float shuf = sw * smoothstep(0.0, 0.3, sa) * smoothstep(2.4, 1.4, sa); // shuffling back into the seat
  float belt = sw * smoothstep(tb, tb + 0.5, sa) * smoothstep(tb + 3.2, tb + 2.6, sa);
  float bk = clamp((sa - tb) / 3.2, 0.0, 1.0), bSide = 1.0 - smoothstep(0.25, 0.5, bk); // (the two ends from beside the hips, then together on the lap)
  float look = sw * smoothstep(tb + 2.9, tb + 3.7, sa) * smoothstep(tA + 0.3, tA - 0.5, sa); // round the cabin, out of the window
  float fetch = sw * abs(holds) * smoothstep(tA - 0.1, tA + 0.6, sa) * smoothstep(tA + 2.2, tA + 1.5, sa); // a hand to the pocket, or to the seat pocket
  // earbuds (Mond 2026-11-25: "put the earphones really in the ears"): a hand to each hip pocket, a bud in each comes
  // out, up beside the head and into the ear (from then on on the head: it tips with a doze), the hands back down;
  // worn from then on, all flight (someone who sat down before we saw them has them in)
  float earP = float(pick == 5.0 && holds == 0.0);
  float pocket = sw * earP * smoothstep(tA - 0.1, tA + 0.5, sa) * smoothstep(tA + 1.1, tA + 0.7, sa);
  float earW = sw * earP * smoothstep(tA + 0.8, tA + 1.6, sa) * smoothstep(tA + 2.9, tA + 2.2, sa);
  float budShow = smoothstep(tA + 0.7, tA + 0.8, sa); // (out of the pocket in the hand)
  float att = earP * step(tA + 1.95, sa); // (in the ear: the hand is there, still, at this moment; at once, as a blend of two turns would squash it)
  float show = 1.0 - sw0 * abs(holds) * (1.0 - smoothstep(tA + 0.85, tA + 1.05, sa)); // the phone or the book: in the hand from the pocket on
  float tilt = h2 > 0.5 ? 1.0 : -1.0; // which way a dozer's head falls, which neighbour a talker turns to
  // the book (Mond 2026-11-25: "let the book open"): once it is up in front it opens, both hands on it, and it shuts
  // before it goes down to the lap or away; settling in, only once it is out of the seat pocket and up. Now and then a
  // page turns (the leaf, 1 s), every 7 to 13 s
  float bopen = holds > 0.0 ? smoothstep(0.8, 0.98, use) * (1.0 - sw0 * (1.0 - smoothstep(tA + 2.3, tA + 3.0, sa))) : 0.0;
  float tP = 7.0 + 6.0 * h, turn = smoothstep(0.0, 1.0 / tP, fract(t / tP + h * 3.7)) * smoothstep(0.9, 1.0, bopen);

  // ---- the head: idle wander, then the activity, then the player
  float yaw = 0.3 * sin(t * 0.21 + ph) + 0.2 * sin(t * 0.53 + ph * 2.3);
  float pitch = 0.05 * sin(t * 0.37 + ph * 1.7) - 0.03;
  float roll = 0.05 * sin(t * 0.29 + ph);
  float still = max(use, doze); // reading or asleep: the head stops wandering
  yaw *= 1.0 - still; roll *= 1.0 - still;
  if (walker) { // on their feet: mostly ahead, and in turns of 3 to 6 s their own habits (eased in and out, by time
    // only: never by where they are, which made the head snap with every step)
    yaw *= 0.35; roll *= 0.5;
    float Lw = 3.0 + 3.0 * fract(h * 4.7), kw = (t + h * 29.0) / Lw, sl = fract(kw) * Lw;
    float rw = paxHash(vec2(floor(kw), h * 57.0));
    float ew = smoothstep(0.0, 0.8, sl) * smoothstep(Lw, Lw - 0.8, sl) * (1.0 - paxWalk.z);
    float seek = step(rw, 0.2 + 0.5 * fract(h * 3.9)) * ew; // up at the row numbers on the bins (some look a lot)
    float chk = step(0.78, rw) * ew; // down at the boarding pass in the left hand
    float sideW = paxHash(vec2(floor(kw), h * 13.0)) > 0.5 ? 1.0 : -1.0;
    vec4 hA, hB; float hl; paxGait(h, hA, hB, hl);
    pitch += hB.z * (1.0 - paxWalk.z); seek *= 1.0 - step(0.3, hB.z); // (eyes on a phone: down, and not looking for the row)
    yaw = mix(yaw, sideW * (0.55 + 0.2 * sin(t * 0.9 + ph)), seek); pitch = mix(pitch, -0.3, seek);
    yaw = mix(yaw, 0.22, chk); pitch = mix(pitch, 0.5, chk);
    // waiting in the queue: what they are doing with their eyes (paxIdleWhat), a slow wander in between
    float ia = paxIdleAmt();
    if (ia > 0.0) {
      float ie, sd, act = paxIdleWhat(h, t, ie, sd);
      float iy = 0.12 * sin(t * 0.37 + ph), ip = 0.04 * sin(t * 0.29 + ph * 1.3); // (between things: ahead, idly)
      float ay = act < 0.5 ? 0.1 * sin(t * 0.6 + ph) : act < 1.5 ? sd * 0.45 : act < 2.5 ? 0.85 * sin(t * 0.55 + ph) : act < 3.5 ? -0.1 : act < 4.5 ? 0.3 : sd * 0.25;
      float ap = act < 0.5 ? -0.08 : act < 1.5 ? -0.42 : act < 2.5 ? 0.02 : act < 3.5 ? 0.55 + 0.03 * sin(t * 2.1) : act < 4.5 ? 0.6 : 0.35;
      iy = mix(iy, ay, ie); ip = mix(ip, ap, ie);
      yaw = mix(yaw, iy, ia); pitch = mix(pitch, ip, ia); roll *= 1.0 - 0.5 * ia;
    }
  }
  pitch = mix(pitch, 0.42 + 0.03 * sin(t * 0.7 + ph), use);
  yaw += use * holds * 0.16;
  pitch = mix(pitch, 0.38, doze); roll = mix(roll, 0.38 * tilt, doze); yaw += doze * 0.18 * tilt;
  vec3 wd = transpose(R) * vec3(sign(o.x + 1e-4), 0., 0.); // toward the window on this side
  yaw = mix(yaw, clamp(atan(wd.x, wd.z), -1.2, 1.2) + 0.15 * sin(t * 0.4 + ph), gaze); pitch = mix(pitch, -0.04, gaze);
  yaw = mix(yaw, 0.85 * tilt, talk); pitch += talk * 0.05 * sin(t * 5.5 + ph) * smoothstep(-0.2, 0.6, sin(t * 0.9 + ph));
  // settling in: eyes down to the buckle; round the cabin, now and then out of the window; down to the pocket
  pitch = mix(pitch, 0.5, belt); yaw *= 1.0 - 0.8 * belt;
  float lr = 0.7 * sin((sa - tb) * 0.7 + ph) + 0.2 * sin(sa * 1.9 + ph * 2.0), win = smoothstep(0.2, 0.6, sin(sa * 0.45 + ph * 3.0));
  yaw = mix(yaw, mix(lr, clamp(atan(wd.x, wd.z), -1.2, 1.2), win), look); pitch = mix(pitch, -0.06 + 0.08 * sin(sa * 0.5 + ph), look);
  pitch = mix(pitch, holds > 0.0 ? 0.55 : 0.4, fetch); yaw += fetch * holds * (holds < 0.0 ? 0.35 : 0.12);
  pitch = mix(pitch, 0.4, pocket);
  yaw = mix(yaw, 0.0, earW); pitch = mix(pitch, 0.0, earW); roll = mix(roll, 0.0, earW); // (still: the buds go in where the ears are)
  pitch += 0.18 * bopen; // (the open book is held lower)

  vec3 neck = p + paxP.xyz;
  vec3 hips = p + vec3(paxP.x, paxP.w, paxP.z);
  vec3 headW = (M * vec4(neck + vec3(0., 0.12, 0.), 1.)).xyz;
  vec3 d = transpose(R) * (paxTarget - headW);
  float dist = length(d.xz);
  float near = smoothstep(3.2, 1.2, dist);
  float front = smoothstep(-0.6, 0.0, d.z / max(dist, 1e-3));
  float attn = smoothstep(-0.25, 0.35, sin(t * 0.17 + ph * 5.0)) * step(0.3, h2) * (1.0 - use * 0.7);
  attn = max(attn, smoothstep(1.5, 0.9, dist)); // right next to them: they look up (from the phone too)
  float speak = 0.0;
  for (int i = 0; i < 4; i++) speak = max(speak, paxSpeak[i].w * step(length(paxSpeak[i].xz - o.xz), 0.28));
  // thrown out of the seat (an open belt, people.js lifts the whole body: its height off the floor says so)
  float air = 0.0;
  #ifdef USE_INSTANCING
  air = walker ? 0.0 : smoothstep(0.03, 0.16, instanceMatrix[3].y);
  #endif
  // a jolt: every head snaps down then back (later for some), and in the air it rattles about
  float jl = paxJolt * (0.7 + 0.6 * h2);
  float w = max(max(near * front * attn * (1.0 - doze), speak), giveMe) * step(paxForce, 0.5) * (1.0 - earW) * (1.0 - max(air, min(1.0, jl * 2.0))); // (a forced pose for pictures: nobody looks at the camera)
  yaw = mix(yaw, clamp(atan(d.x, d.z), -1.15, 1.15), w);
  pitch = mix(pitch, clamp(-atan(d.y, max(dist, 0.2)), -0.5, 0.35), w);
  roll *= 1.0 - w;
  float shake = paxTurb * (0.035 * sin(t * 17.0 + ph) + 0.02 * sin(t * 23.0 + ph * 3.0));
  pitch += jl * 0.3 + air * 0.35 * sin(t * 9.0 + ph * 3.0);
  yaw += air * 0.5 * sin(t * 7.0 + ph); roll += air * 0.3 * sin(t * 11.0 + ph * 2.0);
  yaw += paxTurb * 0.25 * sin(t * 1.3 + ph * 4.0);

  vec3 q = p;
  // ---- blink (shut while dozing)
  if (paxW.w > 1.5 && paxW.w < 3.5) { // the mouth (modelled open): shut at rest, opening and closing in syllables while they talk
    float syll = 0.5 + 0.5 * sin(t * 13.0 + ph) * sin(t * 4.1 + ph * 2.0); // uneven, like words
    float words = max(talk * smoothstep(-0.2, 0.6, sin(t * 0.9 + ph)), speak); // a talker pauses; an answer runs on
    float open = clamp(words * (0.25 + 0.75 * syll) + doze * 0.25, 0.0, 1.0);
    // shut: the lips close to a thin line and the dark inside goes flat (gone) behind them
    q.y += paxW.z * (1.0 - open) * (paxW.w > 2.5 ? 1.0 : 0.84);
  } else if (paxW.w > 0.5 && paxW.w < 1.5) {
    float f = fract(t * (0.22 + 0.12 * h) + h);
    float b = smoothstep(0.955, 0.968, f) * (1.0 - smoothstep(0.982, 0.995, f));
    q.y += paxW.z * max(b, doze) * 0.88;
  }

  // ---- the book (pax-props.js): each half turns about the spine (the leaf from the held half to the other as a page
  // turns), then all of it is carried open to between the hands; rigid, part by part, all the way
  float part = paxPart();
  if (part > 1.5 && part < 4.5) {
    float ga = part < 2.5 ? ${f(BOOK_BETA)} : part < 3.5 ? ${f(Math.PI - BOOK_BETA)} : ${f(BOOK_BETA)} + ${f(Math.PI - 2 * BOOK_BETA)} * turn;
    q = paxBookO + paxRod(q - paxBookO, paxBookX, ga * bopen);
    q = paxBookO + paxRod(q - paxBookO, paxBookK, paxBookPhi * bopen) + paxBookM * bopen;
  }
  bool bud = part > 4.5;
  vec3 qb = q; // (an earbud as the hand carries it)
  // ---- the arms: forearm about the elbow, then the whole arm about the shoulder
  if (paxS.w != 0.0 && paxKind() < 3.5) { // (a walker's arms are paxWalkPose's)
    float s = paxS.w;
    float mine = step(0.5, holds * s); // this is the hand with the phone or the book
    float sp = 0.0, sy = 0.0, eb = 0.0;
    // reading: the hand comes up in front of the chest, a thumb scrolls now and then
    // the book: both hands up in front and apart, the book open between them (pax-props.js READ_OPEN; the other hand
    // comes to the far half as it opens)
    float bk2 = step(0.5, holds);
    vec3 rd = mix(vec3(-0.32, 0.38, -1.0 + 0.04 * sin(t * 9.0) * step(0.6, sin(t * 0.8 + ph))), vec3(${f(READ_OPEN.sp)}, ${f(READ_OPEN.sy)}, ${f(READ_OPEN.eb)}), bk2);
    float uo = use * bopen * (1.0 - mine) * bk2;
    sp += use * mine * rd.x + uo * ${f(READ_OPEN.sp)}; sy += use * mine * rd.y + uo * ${f(READ_OPEN.sy)}; eb += use * mine * rd.z + uo * ${f(READ_OPEN.eb)};
    // talking: the hand on the talking side lifts and moves with the words
    float talkArm = talk * step(0.0, s * tilt);
    sp += talkArm * (-0.18 + 0.1 * sin(t * 2.3 + ph)); sy += talkArm * 0.15; eb += talkArm * (-0.6 - 0.3 * sin(t * 3.1 + ph + 1.0));
    // dozing: the arms go slack (a little lower)
    eb += doze * 0.08;
    // settling in: both hands out beside the hips for the belt's ends, then together on the lap (click, a tug); the
    // phone's hand down to the pocket at the hip, the book's forward to the seat pocket in front; both hands to the ears
    sp += belt * (bSide * 0.15 - (1.0 - bSide) * 0.12); sy += belt * (bSide * -0.3 + (1.0 - bSide) * 0.32);
    eb += belt * (bSide * 0.3 - (1.0 - bSide) * 0.25 + 0.06 * sin(sa * 14.0) * step(0.55, bk));
    float fm = fetch * mine;
    sp += fm * (holds < 0.0 ? 0.25 : -0.9); sy += fm * (holds < 0.0 ? -0.22 : 0.05); eb += fm * (holds < 0.0 ? 0.45 : 0.35);
    // earbuds: a hand to each hip pocket; then each beside the head, the elbow out, the bud at the ear (pax-props.js
    // EAR_POSE: nothing through the chest or the face), pressed in, and still as it goes in
    sp += pocket * ${f(POCKET_POSE.sp)}; sy += pocket * ${f(POCKET_POSE.sy)}; eb += pocket * ${f(POCKET_POSE.eb)};
    sp += earW * ${f(EAR_POSE.sp)}; sy += earW * ${f(EAR_POSE.sy)}; eb += earW * (${f(EAR_POSE.eb)} + 0.05 * sin(sa * 11.0) * smoothstep(tA + 1.5, tA + 1.6, sa) * smoothstep(tA + 1.78, tA + 1.7, sa));
    // now and then a hand comes up to the face (rub an eye, scratch the chin), not while busy with something else
    float cyc = fract(t * 0.045 + h * 3.0 + (s > 0.0 ? 0.5 : 0.0));
    if (paxForce == 5.0) cyc = 0.09;
    float rub = (walker ? 0.0 : 1.0) * (1.0 - sw) * smoothstep(0.0, 0.05, cyc) * smoothstep(0.13, 0.08, cyc) * step(0.55, fract(h * 13.0 + s)) * (1.0 - max(max(use, doze), talk)) * (1.0 - paxTurb);
    sp += rub * -0.55; sy += rub * 0.55; eb += rub * (-1.75 + 0.06 * sin(t * 11.0));
    // turbulence: hands grip the armrests (a little out and down)
    eb += paxTurb * 0.12;
    // a jolt: the hands come up and out to grab something; thrown out of the seat, the arms flail
    sp += jl * -0.7; sy += jl * 0.35; eb += jl * -0.5;
    sp += air * (-1.5 + 0.7 * sin(t * 13.0 + ph + s * 1.7)); sy += air * (0.7 + 0.4 * sin(t * 9.0 + ph * 2.0 + s));
    eb += air * (-0.9 + 0.6 * sin(t * 15.0 + ph + s));
    // holding something out to me (the boarding pass): this arm, eased in over whatever else it was doing
    float gv = giveMe * step(0.5, s * paxGive.z);
    sp = mix(sp, ${f(GIVE_POSE.sp)}, gv); sy = mix(sy, ${f(GIVE_POSE.sy)}, gv); eb = mix(eb, ${f(GIVE_POSE.eb)}, gv);
    vec3 base = bud ? p + paxM.yzw : p; // (an earbud: in the fingers, paxM.yzw on from the ear)
    vec3 sh = base + paxS.xyz, el = base + paxE.xyz, qa = bud ? q + paxM.yzw : q;
    if (paxM.x > 7.0) qa = mix(el + vec3(-0.08 * s, -0.024, 0.26), qa, show); // (the phone or the book: in the hand, or not yet: shrunk into it)
    if (bud) qa = mix(el + vec3(-0.08 * s, -0.024, 0.26), qa, budShow); // (an earbud: still in the pocket)
    if (paxE.w > 0.0) qa = mix(qa, paxRotX(eb) * (qa - el) + el, paxE.w);
    qa = paxRotY(-s * sy) * paxRotX(sp) * (qa - sh) + sh;
    if (bud) qb = qa; else q = qa;
  }

  // ---- the head on the neck
  if (paxW.x > 0.0) q = mix(q, paxRotY(yaw) * paxRotX(pitch + shake) * paxRotZ(roll) * (q - neck) + neck, paxW.x);
  if (bud) q = mix(qb, q, att); // (an earbud: in the hand, then in the ear, on the head)

  // ---- the upper body: breathing (slower and deeper asleep), a slow sway, leaning forward now and then
  if (paxW.y > 0.0) {
    vec3 v = q - hips;
    float br = mix(sin(t * 1.7 + ph) * 0.016, sin(t * 1.0 + ph) * 0.024, doze) * (1.0 - earW);
    v.y *= 1.0 + br;
    float sway = 0.022 * sin(t * 0.31 + ph * 1.3) * (1.0 - doze) + doze * 0.05 * tilt + shake + gaze * 0.03 * sign(wd.x);
    float lean = 0.06 * smoothstep(0.55, 1.0, sin(t * 0.11 + ph * 2.0)) * (1.0 - doze) + use * 0.05 + talk * 0.03;
    float twist = 0.0;
    sway += shuf * 0.05 * sin(sa * 6.0); lean += shuf * 0.06 * sin(sa * 2.6) + belt * 0.05 + fetch * (holds > 0.0 ? 0.16 : 0.04); // (settling in: back into the seat; over the buckle; to the pocket)
    sway *= 1.0 - earW; lean *= 1.0 - earW;
    if (walker) { // walking: their own stoop, a weight shift from foot to foot, the shoulders turning against the hips
      float wa = paxWalk.y, gp = 6.2832 * fract(paxWalk.x);
      vec4 pA, pB; float pl; paxGait(h, pA, pB, pl);
      float up = 1.0 - paxWalk.z; // (on their feet: walking or waiting in the queue)
      lean += (pA.w + 0.03 * fract(h * 6.7)) * up * (1.0 - paxStow2.x); // (stowing a bag: stow.js leans them)
      sway += pB.x * (0.85 + 0.3 * fract(h * 8.3)) * sin(gp) * wa - pl * up;
      twist = pB.y * (0.85 + 0.3 * fract(h * 9.1)) * sin(gp) * wa;
      float ia = paxIdleAmt();
      if (ia > 0.0) { // waiting: the shoulders against the hips as the weight shifts, a lean to see past the hold-up
        float ie, sd, act = paxIdleWhat(h, t, ie, sd);
        sway += ia * (-0.035 * paxWeight(h, t) + (act < 0.5 ? 0.07 * sd * ie : 0.0));
        twist += ia * 0.05 * sin(t * 0.21 + ph * 2.0);
        lean += ia * (act > 2.5 && act < 4.5 ? 0.06 * ie : 0.0); // (over the phone or the watch)
      }
    }
    vec3 rr = paxRotY(twist) * paxRotZ(sway) * paxRotX(lean) * v + hips;
    rr.y += paxTurb * 0.012 * sin(t * 19.0 + ph * 2.0) - doze * 0.03 * smoothstep(0.3, 1.0, paxW.y);
    rr.y += jl * 0.045 * paxW.y; // a drop: the body lifts against the belt
    q = mix(q, rr, bud ? att : paxW.y);
  }
  return q;
}
`;

/**
 * A copy of a material that poses passengers (src keeps its own shader edits, e.g. the outline's push).
 * shareColor: the copy follows src's colour (the shared materials); an interactable gets its own.
 */
export function paxify(src, { shareColor = true } = {}) {
  const ud = src.userData;
  src.userData = {}; // (clone() copies userData through JSON: the outline styles point at each other)
  const m = src.clone();
  src.userData = ud;
  if (shareColor) m.color = src.color;
  m.name = `${src.name}+pax`;
  m.userData = { ...src.userData, pax: true };
  const prev = src.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(src, sh, r);
    Object.assign(sh.uniforms, PAX_U);
    sh.vertexShader = `${GLSL}\n${WALK_GLSL}\n${sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = paxWalkPose(transformed, paxPose(transformed));')}`;
  };
  const key = src.customProgramCacheKey.bind(src);
  m.customProgramCacheKey = () => `${key()}|pax`;
  return m;
}

const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/**
 * Give a passenger geometry (non-indexed, in the model's own frame) its pose attributes.
 * head: the manifest's head socket [x, y, z] (the middle of the head); hip: the hip height; kind: PAX_POSE kind;
 * arm: { shoulder, elbow, wrist } of the left arm (+X; the right one is its mirror), with the arm vertices marked
 * by a paxArm attribute (models.js, from the "arm" material). Returns the number of eye vertices found.
 */
export function addPaxAttributes(g, { head, hip, kind = 0, arm = null, walk = false, book = null, ears = null }) {
  const pos = g.attributes.position, col = g.attributes.color, isArm = g.attributes.paxArm, G = g.attributes.paxG, n = pos.count;
  // which part of the book or an earbud (pax-props.js paxG) -> paxW.w = 10 + part (WebGL has no attribute slot to
  // spare); an earbud: paxM.yzw from it in the ear to it in the fingers (where EAR_POSE puts it at the ear), and its
  // arm data from there
  const B = new Float32Array(n * 3);
  const carry = {};
  if (ears && arm) for (const s of [1, -1]) carry[s] = seatedArm(arm, s, EAR_POSE).invert(); // (each vertex of a bud from where EAR_POSE puts it exactly where it sits in the ear: the bud in the fingers is turned with the hand, so at the ear it is already as worn)
  if (book && arm) {
    const bp = bookPlacement(book, arm, head);
    PAX_U.paxBookO.value.copy(bp.O); PAX_U.paxBookX.value.copy(bp.X); PAX_U.paxBookK.value.copy(bp.K); PAX_U.paxBookPhi.value = bp.phi; PAX_U.paxBookM.value.copy(bp.M);
    g.userData.paxBook = { missL: +bp.missL.toFixed(4), missR: +bp.missR.toFixed(4), phi: +bp.phi.toFixed(3) }; // (how far each hand ends from its half's edge)
  }
  const neckY = head[1] - 0.14, neckZ = head[2];
  const eye = new THREE.Color('#2a2e36'), light = new THREE.Color('#fbfbf6'); // (lib.mjs C.black: the eyes, painted with no colour variance; people.mjs EYE_LIGHT: the light in them)
  const W = new Float32Array(n * 4), P = new Float32Array(n * 4), S = new Float32Array(n * 4), E = new Float32Array(n * 4);
  const eyes = [], mouth = [];
  const lip = new THREE.Color('#b5544c'), inside = new THREE.Color('#4a1c1c'); // (people.mjs MOUTH, MOUTH_IN)
  let eyeMin = Infinity, eyeMax = -Infinity, mMin = Infinity, mMax = -Infinity;
  const near = (c, i) => Math.abs(col.getX(i) - c.r) < 0.004 && Math.abs(col.getY(i) - c.g) < 0.004 && Math.abs(col.getZ(i) - c.b) < 0.004;
  const fore = arm ? new THREE.Vector3().fromArray(arm.wrist).sub(new THREE.Vector3().fromArray(arm.elbow)).normalize() : null;
  // the phone or the book (models.js: paxArm 2) is one rigid thing in ONE hand: the side the most of it is on, and one
  // upper-body weight for all of it (Mond 2026-11-25, "what is stretching": the book crosses the middle, so by its own x
  // a quarter of it went with the other arm and stayed in the lap while the reading hand came up; its top and bottom
  // faces leaned by different amounts)
  let propSide = 0, propUp = 0, propN = 0;
  if (arm && isArm) for (let i = 0; i < n; i++) if (isArm.getX(i) > 1.5) { propSide += pos.getX(i) >= head[0] ? 1 : -1; propUp += smooth(hip + 0.1, hip + 0.45, pos.getY(i)); propN++; }
  propSide = propSide >= 0 ? 1 : -1; propUp = propN ? propUp / propN : 0;
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    W[i * 4] = smooth(neckY - 0.02, neckY + 0.03, y);
    W[i * 4 + 1] = smooth(hip + 0.1, hip + 0.45, y);
    P[i * 4] = head[0] - x; // (the neck is under the middle of the head)
    P[i * 4 + 1] = neckY - y;
    P[i * 4 + 2] = neckZ - z;
    P[i * 4 + 3] = hip - y;
    const grp = G ? G.getX(i) : 0;
    if (grp > 1.5) W[i * 4 + 3] = 10 + grp;
    if (grp > 4.5 && carry[1]) { // an earbud: on the head in the ear, and (paxM.yzw on) in a hand: that arm's data from there
      const s = x >= head[0] ? 1 : -1, c = new THREE.Vector3(x, y, z).applyMatrix4(carry[s]).sub(new THREE.Vector3(x, y, z)), cx = x + c.x, cy = y + c.y, cz = z + c.z;
      B[i * 3] = c.x; B[i * 3 + 1] = c.y; B[i * 3 + 2] = c.z;
      const [sx, sy, sz] = arm.shoulder, [ex, ey, ez] = arm.elbow;
      S[i * 4] = s * sx - cx; S[i * 4 + 1] = sy - cy; S[i * 4 + 2] = sz - cz; S[i * 4 + 3] = s;
      E[i * 4] = s * ex - cx; E[i * 4 + 1] = ey - cy; E[i * 4 + 2] = ez - cz; E[i * 4 + 3] = 1;
      W[i * 4] = 1; // (worn: all head)
      continue;
    }
    if (arm && isArm?.getX(i) > 0.5) {
      const prop = isArm.getX(i) > 1.5, s = prop ? propSide : x >= head[0] ? 1 : -1;
      if (prop) W[i * 4 + 1] = propUp;
      const [sx, sy, sz] = arm.shoulder, [ex, ey, ez] = arm.elbow;
      S[i * 4] = s * sx - x; S[i * 4 + 1] = sy - y; S[i * 4 + 2] = sz - z; S[i * 4 + 3] = s;
      E[i * 4] = s * ex - x; E[i * 4 + 1] = ey - y; E[i * 4 + 2] = ez - z;
      const along = (x - s * ex) * fore.x * s + (y - ey) * fore.y + (z - ez) * fore.z;
      E[i * 4 + 3] = prop ? 1 : smooth(-0.03, 0.02, along); // (what the hand holds goes with the forearm, all of it)
      W[i * 4] = 0; // (a hand raised to the face is not part of the head)
    }
    if (col && y > neckY && !(isArm?.getX(i) > 0.5)) {
      if (near(eye, i) || near(light, i)) { eyes.push(i); eyeMin = Math.min(eyeMin, y); eyeMax = Math.max(eyeMax, y); }
      else if (near(lip, i) || near(inside, i)) { mouth.push(i); mMin = Math.min(mMin, y); mMax = Math.max(mMax, y); }
    }
  }
  const eyeC = (eyeMin + eyeMax) / 2;
  for (const i of eyes) { W[i * 4 + 2] = eyeC - pos.getY(i); W[i * 4 + 3] = 1; }
  const mC = (mMin + mMax) / 2;
  for (const i of mouth) { W[i * 4 + 2] = mC - pos.getY(i); W[i * 4 + 3] = near(inside, i) ? 3 : 2; }
  // walking on (a standing passenger): which leg or arm a vertex swings with, and where its hip or shoulder is
  const Lw = new Float32Array(n * 4);
  const sh = {};
  if (walk) {
    // the shoulders from the arm vertices (people.mjs arm- materials): the top of each arm; a hanging arm swings
    // all the way, the one held up in front (the boarding pass) a little
    const arms = { 1: [], [-1]: [] };
    if (isArm) for (let i = 0; i < n; i++) if (isArm.getX(i) > 0.5) arms[pos.getX(i) >= head[0] ? 1 : -1].push(i);
    for (const s of [1, -1]) {
      const list = arms[s];
      if (!list.length) continue;
      const ys = list.map((i) => pos.getY(i)), top = Math.max(...ys), low = Math.min(...ys);
      const topV = list.filter((i) => pos.getY(i) > top - 0.06);
      const mx = topV.reduce((a, i) => a + pos.getX(i), 0) / topV.length, mz = topV.reduce((a, i) => a + pos.getZ(i), 0) / topV.length;
      sh[s] = { at: [mx, top - 0.05, mz], share: low < LEG + 0.04 ? 1 : 0.4 };
    }
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), s = x >= head[0] ? 1 : -1;
      if (isArm?.getX(i) > 0.5) {
        const a = sh[s];
        if (!a) continue;
        Lw[i * 4] = a.at[0] - x; Lw[i * 4 + 1] = a.at[1] - y; Lw[i * 4 + 2] = a.at[2] - z; Lw[i * 4 + 3] = s * (2 + a.share);
      } else if (y < LEG) {
        // a leg: all of it below the hips; the top fades into the hips, the middle (between the legs) stays put
        const share = smooth(0, 0.14, LEG - y) * smooth(0.004, 0.036, Math.abs(x - head[0]));
        if (share <= 0) continue;
        Lw[i * 4] = head[0] + s * LEG_X - x; Lw[i * 4 + 1] = LEG - y; Lw[i * 4 + 2] = 0 - z; Lw[i * 4 + 3] = s * share;
      }
    }
  }
  // the elbows (walkers): each arm's elbow, and how much of a vertex is forearm (the shader bends it there)
  const K = new Float32Array(n * 4);
  const joints = {}; // each arm at rest, for stow.js handAt: { S shoulder, E elbow, G where the hand grips } (+1 left, -1 right)
  if (walk && isArm) {
    for (const s of [1, -1]) {
      const list = [];
      for (let i = 0; i < n; i++) if (isArm.getX(i) > 0.5 && (pos.getX(i) >= head[0] ? 1 : -1) === s) list.push(i);
      if (!list.length) continue;
      const ys = list.map((i) => pos.getY(i)), top = Math.max(...ys), low = Math.min(...ys);
      const ey = top - 0.47 * (top - low); // (people.mjs: a hanging arm's elbow, 1.04 of a shoulder at ~1.33 and fingertips at ~0.70)
      const ring = list.filter((i) => Math.abs(pos.getY(i) - ey) < 0.03);
      const ex = ring.reduce((a, i) => a + pos.getX(i), 0) / ring.length, ez = ring.reduce((a, i) => a + pos.getZ(i), 0) / ring.length;
      const hand = list.filter((i) => pos.getY(i) < low + 0.1);
      joints[s] = { S: [...sh[s].at], E: [ex, ey, ez], G: [hand.reduce((a, i) => a + pos.getX(i), 0) / hand.length, low + 0.055, hand.reduce((a, i) => a + pos.getZ(i), 0) / hand.length], share: sh[s].share };
      Object.defineProperty(joints[s], 'hand', { value: hand }); // (its vertices: for the grip check, kept out of JSON)
      joints[s].C = [0, 1, 2].map((a) => hand.reduce((t, i) => t + [pos.getX(i), pos.getY(i), pos.getZ(i)][a], 0) / hand.length); // (the middle of the hand: what holds a handle)
      for (const i of list) {
        K[i * 4] = ex - pos.getX(i); K[i * 4 + 1] = ey - pos.getY(i); K[i * 4 + 2] = ez - pos.getZ(i);
        K[i * 4 + 3] = smooth(ey + 0.02, ey - 0.03, pos.getY(i));
      }
    }
  }
  joints.hips = [head[0], hip, neckZ]; joints.hip = hip; // (paxP: the hips under the head, at hip height, at the neck's depth)
  g.userData.paxJoints = joints;
  g.setAttribute('paxW', new THREE.BufferAttribute(W, 4));
  g.setAttribute('paxP', new THREE.BufferAttribute(P, 4));
  g.setAttribute('paxS', new THREE.BufferAttribute(walk ? Lw : S, 4)); // (a walker: its swinging limbs, paxL and paxK in the shader)
  g.setAttribute('paxE', new THREE.BufferAttribute(walk ? K : E, 4));
  const Mk = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { Mk[i * 4] = walk ? 4 : kind; Mk[i * 4 + 1] = B[i * 3]; Mk[i * 4 + 2] = B[i * 3 + 1]; Mk[i * 4 + 3] = B[i * 3 + 2]; } // (4: walks on)
  if (!walk && isArm) for (let i = 0; i < n; i++) if (isArm.getX(i) > 1.5) Mk[i * 4] += 10; // the phone or the book in the hand (models.js: paxArm 2)
  g.setAttribute('paxM', new THREE.BufferAttribute(Mk, 4));
  g.userData.pax = true;
  return eyes.length;
}

/** Every frame: the clock, where the player's eyes are, and how rough the air is (eased). */
export function updatePaxLife(time, eyes, turbulence, dt, speakers = [], jolt = 0) {
  PAX_U.paxJolt.value = jolt;
  PAX_U.paxSpeak.value.forEach((v, i) => { const p = speakers[i]; if (p) v.set(p.x, 0, p.z, 1); else v.w = 0; });
  PAX_U.paxTime.value = time;
  PAX_U.paxTarget.value.copy(eyes);
  const want = turbulence ? 1 : 0, u = PAX_U.paxTurb;
  u.value += (want - u.value) * Math.min(1, dt * 1.5);
}
