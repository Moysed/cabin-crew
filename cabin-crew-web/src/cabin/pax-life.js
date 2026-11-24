// Passengers that behave like people, at no extra draw calls: everything moves in the vertex shader.
// Every passenger runs their own routine, a new thing every 15 to 25 seconds: scroll their phone or read their book
// (the ones who hold one), doze off with the head tipped over and the eyes shut, look out of the window, chat with
// a neighbour with a hand going. Under that they always breathe, sway and blink, and they look up at a crew
// member who comes close in front of them (dozers sleep on). Turbulence wakes everyone and shakes them.
// Each passenger model gets vertex attributes when it loads (addPaxAttributes): how much of the head, the upper
// body, an arm and its forearm a vertex belongs to, and where the neck, hips, shoulder and elbow are from that vertex.
// The offsets are relative, so a model moved to its middle (centred meshes) still bends at its own joints.
import * as THREE from 'three';

/** Shared by every passenger material: the clock, the player's eyes (world) and the turbulence (0 to 1). */
export const PAX_U = {
  paxTime: { value: 0 },
  paxTarget: { value: new THREE.Vector3(0, 1.6, -100) },
  paxTurb: { value: 0 },
  /** A jolt of the turbulence now, 0..1 (cabin/jolts.js joltNow): heads snap, hands grab. */
  paxJolt: { value: 0 },
  /** For pictures and tuning: everyone does one thing (1 phone or book, 2 doze, 3 window, 4 talk, 5 hand to face, 6 just sitting); 0 = their own routine. */
  paxForce: { value: 0 },
  /** Up to four passengers answering a crew member right now: xyz where they sit (world), w 1 while they speak. */
  paxSpeak: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -9, 0, 0)) },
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
attribute vec4 paxL; // a leg or an arm that swings: its hip (shoulder) minus position (xyz); w: side (+1 left) times the leg's share (0 to 1), or 2 + the arm's swing share
attribute vec4 paxK; // walkers: the elbow minus position (xyz), w how much of the vertex is forearm
vec3 paxWalkPose(vec3 p, vec3 q) {
  float amt = paxWalk.y, sit = paxWalk.z;
  if (paxM < 3.5) return q; // (only the walkers; one standing still still holds their hands their way)
  float uL = fract(paxWalk.x), g = paxWalk.w;
  vec4 GA, GB; float glean; paxGait(g, GA, GB, glean); // what kind of walker (pax-life.js GAITS)
  float st = GA.x * (0.95 + 0.1 * fract(g * 3.17)); // their stride (strideOf)
  float kf = GA.z * (0.9 + 0.2 * fract(g * 4.13)); // how much their knees bend
  float ak = GA.y * (0.85 + 0.3 * fract(g * 5.71)); // their arm swing
  // their hands (Mond 2026-11-24: "why are the hands the same on everyone"): the left swings free or holds the boarding
  // pass up in front; the right swings, holds a phone up to read (eyes on the phone), or grips a bag strap at the chest
  // (a bag on the shoulder). Standing still (g >= 1, people.js) the pass is up: it is what they are showing.
  float poseL = g >= 1.0 || (GA.x > 0.8 && fract(g * 9.3) < 0.4) ? 1.0 : 0.0;
  float poseR = GB.z > 0.3 ? 2.0 : GB.w > 0.5 ? 3.0 : 0.0;
  float zs = ${f(STEP_Z)} * st * (1.0 - 2.0 * fract(2.0 * uL)); // the foot on the floor
  float drop = mix((${f(LEG)} - sqrt(${f(LEG * LEG)} - zs * zs)) * amt, ${f(SIT_DROP)}, sit);
  float part = abs(paxL.w), side = sign(paxL.w);
  if (part > 0.0 && part <= 1.0) { // a leg: the knee, then the whole leg about the hip
    float u = fract(uL + (side > 0.0 ? 0.0 : 0.5));
    float z, flex = 0.0;
    if (u < 0.5) z = ${f(STEP_Z)} * st * (1.0 - 4.0 * u);
    else { float a = 6.2832 * (u - 0.5); z = -${f(STEP_Z)} * st * cos(a); flex = ${f(KNEE_FLEX)} * kf * sin(a); }
    float hipA = mix(-asin(z / ${f(LEG)}) * amt, ${f(SIT_HIP)}, sit);
    float kneeA = mix(flex * amt, ${f(SIT_KNEE)}, sit);
    vec3 hip = p + paxL.xyz, knee = hip - vec3(0.0, ${f(KNEE)}, 0.0);
    vec3 r = mix(q, paxRotX(kneeA) * (q - knee) + knee, smoothstep(${f(KNEE - 0.04)}, ${f(KNEE + 0.04)}, paxL.y));
    r = paxRotX(hipA) * (r - hip) + hip;
    q = mix(q, r, part);
  } else if (part >= 2.0) { // an arm, against the leg on its side; first the forearm about the elbow (their hand pose)
    float pose = side > 0.0 ? poseL : poseR;
    float free = pose < 0.5 ? 1.0 : 0.1; // (a hand that holds something hardly swings)
    float sw = mix(side * ${f(ARM_SWING)} * ak * free * (part - 2.0) * cos(6.2832 * uL) * amt, ${f(SIT_ARM)} * (part - 2.0), sit);
    float bend = pose < 0.5 ? -0.12 - 0.12 * amt : pose < 1.5 ? -1.97 : pose < 2.5 ? -1.8 : -2.45;
    float lift = pose > 1.5 && pose < 2.5 ? -0.3 : pose > 2.5 ? 0.12 : 0.0; // (the phone: the upper arm forward; the strap: tucked in)
    vec3 el = p + paxK.xyz;
    q = mix(q, paxRotX(bend * (1.0 - sit)) * (q - el) + el, paxK.w);
    vec3 sh = p + paxL.xyz;
    q = paxRotX(sw + lift * (1.0 - sit)) * (q - sh) + sh;
  }
  q.y -= drop;
  return q;
}
`;

const GLSL = /* glsl */ `
${gaitGLSL()}
uniform float paxTime, paxTurb, paxForce, paxJolt;
uniform vec3 paxTarget;
uniform vec4 paxSpeak[4];
attribute vec4 paxW; // head weight, upper body weight, eye (mouth) centre minus y, 1 on an eye, 2 on the lips, 3 inside the mouth
attribute vec4 paxP; // neck minus position (xyz), hips minus position (y)
attribute vec4 paxS; // shoulder minus position (xyz), arm side (+1 left, -1 right, 0 not an arm)
attribute vec4 paxE; // elbow minus position (xyz), forearm weight
attribute float paxM; // what the model is (PAX_POSE kind; 4: a standing passenger who walks on)
attribute vec4 paxWalk; // per instance (standing passengers only): walk cycle, walking 0 to 1, sitting down 0 to 1, their own number
mat3 paxRotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 paxRotX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 paxRotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
float paxHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

vec3 paxPose(vec3 p) {
  if (paxW.x + paxW.y + paxW.w + abs(paxS.w) <= 0.0) return p; // legs and hips stay in the seat
  mat4 M = modelMatrix;
  #ifdef USE_INSTANCING
  M = M * instanceMatrix;
  #endif
  vec3 o = (M * vec4(0., 0., 0., 1.)).xyz;
  // one number per passenger (per seat). A passenger walking on has their own (paxWalk.w): from where they stand it
  // changed every 10 cm, and the head snapped to a new look with every step (Mond 2026-11-24: the neck jerks)
  bool walker = paxM > 3.5;
  float h = walker ? paxWalk.w : paxHash(floor(o.xz * 10.0 + 0.5));
  float h2 = walker ? fract(paxWalk.w * 7.31 + 0.137) : paxHash(floor(o.zx * 7.0 + 3.5));
  float ph = h * 6.2832;
  float t = paxTime;
  mat3 R = mat3(M);
  bool crew = paxM > 1.5 && !walker;
  float holds = crew || walker ? 0.0 : paxM; // -1 phone (right hand), +1 book (left hand), 0 nothing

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
  float tilt = h2 > 0.5 ? 1.0 : -1.0; // which way a dozer's head falls, which neighbour a talker turns to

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
  }
  pitch = mix(pitch, 0.42 + 0.03 * sin(t * 0.7 + ph), use);
  yaw += use * holds * 0.16;
  pitch = mix(pitch, 0.38, doze); roll = mix(roll, 0.38 * tilt, doze); yaw += doze * 0.18 * tilt;
  vec3 wd = transpose(R) * vec3(sign(o.x + 1e-4), 0., 0.); // toward the window on this side
  yaw = mix(yaw, clamp(atan(wd.x, wd.z), -1.2, 1.2) + 0.15 * sin(t * 0.4 + ph), gaze); pitch = mix(pitch, -0.04, gaze);
  yaw = mix(yaw, 0.85 * tilt, talk); pitch += talk * 0.05 * sin(t * 5.5 + ph) * smoothstep(-0.2, 0.6, sin(t * 0.9 + ph));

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
  float w = max(near * front * attn * (1.0 - doze), speak) * step(paxForce, 0.5) * (1.0 - max(air, min(1.0, jl * 2.0))); // (a forced pose for pictures: nobody looks at the camera)
  yaw = mix(yaw, clamp(atan(d.x, d.z), -1.15, 1.15), w);
  pitch = mix(pitch, clamp(-atan(d.y, max(dist, 0.2)), -0.5, 0.35), w);
  roll *= 1.0 - w;
  float shake = paxTurb * (0.035 * sin(t * 17.0 + ph) + 0.02 * sin(t * 23.0 + ph * 3.0));
  pitch += jl * 0.3 + air * 0.35 * sin(t * 9.0 + ph * 3.0);
  yaw += air * 0.5 * sin(t * 7.0 + ph); roll += air * 0.3 * sin(t * 11.0 + ph * 2.0);
  yaw += paxTurb * 0.25 * sin(t * 1.3 + ph * 4.0);

  vec3 q = p;
  // ---- blink (shut while dozing)
  if (paxW.w > 1.5) { // the mouth (modelled open): shut at rest, opening and closing in syllables while they talk
    float syll = 0.5 + 0.5 * sin(t * 13.0 + ph) * sin(t * 4.1 + ph * 2.0); // uneven, like words
    float words = max(talk * smoothstep(-0.2, 0.6, sin(t * 0.9 + ph)), speak); // a talker pauses; an answer runs on
    float open = clamp(words * (0.25 + 0.75 * syll) + doze * 0.25, 0.0, 1.0);
    // shut: the lips close to a thin line and the dark inside goes flat (gone) behind them
    q.y += paxW.z * (1.0 - open) * (paxW.w > 2.5 ? 1.0 : 0.84);
  } else if (paxW.w > 0.5) {
    float f = fract(t * (0.22 + 0.12 * h) + h);
    float b = smoothstep(0.955, 0.968, f) * (1.0 - smoothstep(0.982, 0.995, f));
    q.y += paxW.z * max(b, doze) * 0.88;
  }

  // ---- the arms: forearm about the elbow, then the whole arm about the shoulder
  if (paxS.w != 0.0) {
    float s = paxS.w;
    float mine = step(0.5, holds * s); // this is the hand with the phone or the book
    float sp = 0.0, sy = 0.0, eb = 0.0;
    // reading: the hand comes up in front of the chest, a thumb scrolls now and then
    sp += use * mine * -0.32; sy += use * mine * 0.38; eb += use * mine * (-1.0 + 0.04 * sin(t * 9.0) * step(0.6, sin(t * 0.8 + ph)));
    // talking: the hand on the talking side lifts and moves with the words
    float talkArm = talk * step(0.0, s * tilt);
    sp += talkArm * (-0.18 + 0.1 * sin(t * 2.3 + ph)); sy += talkArm * 0.15; eb += talkArm * (-0.6 - 0.3 * sin(t * 3.1 + ph + 1.0));
    // dozing: the arms go slack (a little lower)
    eb += doze * 0.08;
    // now and then a hand comes up to the face (rub an eye, scratch the chin), not while busy with something else
    float cyc = fract(t * 0.045 + h * 3.0 + (s > 0.0 ? 0.5 : 0.0));
    if (paxForce == 5.0) cyc = 0.09;
    float rub = (walker ? 0.0 : 1.0) * smoothstep(0.0, 0.05, cyc) * smoothstep(0.13, 0.08, cyc) * step(0.55, fract(h * 13.0 + s)) * (1.0 - max(max(use, doze), talk)) * (1.0 - paxTurb);
    sp += rub * -0.55; sy += rub * 0.55; eb += rub * (-1.75 + 0.06 * sin(t * 11.0));
    // turbulence: hands grip the armrests (a little out and down)
    eb += paxTurb * 0.12;
    // a jolt: the hands come up and out to grab something; thrown out of the seat, the arms flail
    sp += jl * -0.7; sy += jl * 0.35; eb += jl * -0.5;
    sp += air * (-1.5 + 0.7 * sin(t * 13.0 + ph + s * 1.7)); sy += air * (0.7 + 0.4 * sin(t * 9.0 + ph * 2.0 + s));
    eb += air * (-0.9 + 0.6 * sin(t * 15.0 + ph + s));
    vec3 sh = p + paxS.xyz, el = p + paxE.xyz;
    if (paxE.w > 0.0) q = mix(q, paxRotX(eb) * (q - el) + el, paxE.w);
    q = paxRotY(-s * sy) * paxRotX(sp) * (q - sh) + sh;
  }

  // ---- the head on the neck
  if (paxW.x > 0.0) q = mix(q, paxRotY(yaw) * paxRotX(pitch + shake) * paxRotZ(roll) * (q - neck) + neck, paxW.x);

  // ---- the upper body: breathing (slower and deeper asleep), a slow sway, leaning forward now and then
  if (paxW.y > 0.0) {
    vec3 v = q - hips;
    float br = mix(sin(t * 1.7 + ph) * 0.016, sin(t * 1.0 + ph) * 0.024, doze);
    v.y *= 1.0 + br;
    float sway = 0.022 * sin(t * 0.31 + ph * 1.3) * (1.0 - doze) + doze * 0.05 * tilt + shake + gaze * 0.03 * sign(wd.x);
    float lean = 0.06 * smoothstep(0.55, 1.0, sin(t * 0.11 + ph * 2.0)) * (1.0 - doze) + use * 0.05 + talk * 0.03;
    float twist = 0.0;
    if (walker) { // walking: their own stoop, a weight shift from foot to foot, the shoulders turning against the hips
      float wa = paxWalk.y, gp = 6.2832 * fract(paxWalk.x);
      vec4 pA, pB; float pl; paxGait(h, pA, pB, pl);
      float up = 1.0 - paxWalk.z; // (on their feet: walking or waiting in the queue)
      lean += (pA.w + 0.03 * fract(h * 6.7)) * up;
      sway += pB.x * (0.85 + 0.3 * fract(h * 8.3)) * sin(gp) * wa - pl * up;
      twist = pB.y * (0.85 + 0.3 * fract(h * 9.1)) * sin(gp) * wa;
    }
    vec3 rr = paxRotY(twist) * paxRotZ(sway) * paxRotX(lean) * v + hips;
    rr.y += paxTurb * 0.012 * sin(t * 19.0 + ph * 2.0) - doze * 0.03 * smoothstep(0.3, 1.0, paxW.y);
    rr.y += jl * 0.045 * paxW.y; // a drop: the body lifts against the belt
    q = mix(q, rr, paxW.y);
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
export function addPaxAttributes(g, { head, hip, kind = 0, arm = null, walk = false }) {
  const pos = g.attributes.position, col = g.attributes.color, isArm = g.attributes.paxArm, n = pos.count;
  const neckY = head[1] - 0.14, neckZ = head[2];
  const eye = new THREE.Color('#2a2e36'), light = new THREE.Color('#fbfbf6'); // (lib.mjs C.black: the eyes, painted with no colour variance; people.mjs EYE_LIGHT: the light in them)
  const W = new Float32Array(n * 4), P = new Float32Array(n * 4), S = new Float32Array(n * 4), E = new Float32Array(n * 4);
  const eyes = [], mouth = [];
  const lip = new THREE.Color('#b5544c'), inside = new THREE.Color('#4a1c1c'); // (people.mjs MOUTH, MOUTH_IN)
  let eyeMin = Infinity, eyeMax = -Infinity, mMin = Infinity, mMax = -Infinity;
  const near = (c, i) => Math.abs(col.getX(i) - c.r) < 0.004 && Math.abs(col.getY(i) - c.g) < 0.004 && Math.abs(col.getZ(i) - c.b) < 0.004;
  const fore = arm ? new THREE.Vector3().fromArray(arm.wrist).sub(new THREE.Vector3().fromArray(arm.elbow)).normalize() : null;
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    W[i * 4] = smooth(neckY - 0.02, neckY + 0.03, y);
    W[i * 4 + 1] = smooth(hip + 0.1, hip + 0.45, y);
    P[i * 4] = head[0] - x; // (the neck is under the middle of the head)
    P[i * 4 + 1] = neckY - y;
    P[i * 4 + 2] = neckZ - z;
    P[i * 4 + 3] = hip - y;
    if (arm && isArm?.getX(i) > 0.5) {
      const s = x >= head[0] ? 1 : -1;
      const [sx, sy, sz] = arm.shoulder, [ex, ey, ez] = arm.elbow;
      S[i * 4] = s * sx - x; S[i * 4 + 1] = sy - y; S[i * 4 + 2] = sz - z; S[i * 4 + 3] = s;
      E[i * 4] = s * ex - x; E[i * 4 + 1] = ey - y; E[i * 4 + 2] = ez - z;
      const along = (x - s * ex) * fore.x * s + (y - ey) * fore.y + (z - ez) * fore.z;
      E[i * 4 + 3] = smooth(-0.03, 0.02, along);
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
  if (walk) {
    // the shoulders from the arm vertices (people.mjs arm- materials): the top of each arm; a hanging arm swings
    // all the way, the one held up in front (the boarding pass) a little
    const arms = { 1: [], [-1]: [] };
    if (isArm) for (let i = 0; i < n; i++) if (isArm.getX(i) > 0.5) arms[pos.getX(i) >= head[0] ? 1 : -1].push(i);
    const sh = {};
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
  if (walk && isArm) {
    for (const s of [1, -1]) {
      const list = [];
      for (let i = 0; i < n; i++) if (isArm.getX(i) > 0.5 && (pos.getX(i) >= head[0] ? 1 : -1) === s) list.push(i);
      if (!list.length) continue;
      const ys = list.map((i) => pos.getY(i)), top = Math.max(...ys), low = Math.min(...ys);
      const ey = top - 0.47 * (top - low); // (people.mjs: a hanging arm's elbow, 1.04 of a shoulder at ~1.33 and fingertips at ~0.70)
      const ring = list.filter((i) => Math.abs(pos.getY(i) - ey) < 0.03);
      const ex = ring.reduce((a, i) => a + pos.getX(i), 0) / ring.length, ez = ring.reduce((a, i) => a + pos.getZ(i), 0) / ring.length;
      for (const i of list) {
        K[i * 4] = ex - pos.getX(i); K[i * 4 + 1] = ey - pos.getY(i); K[i * 4 + 2] = ez - pos.getZ(i);
        K[i * 4 + 3] = smooth(ey + 0.02, ey - 0.03, pos.getY(i));
      }
    }
  }
  g.setAttribute('paxK', new THREE.BufferAttribute(K, 4));
  g.setAttribute('paxL', new THREE.BufferAttribute(Lw, 4));
  g.setAttribute('paxW', new THREE.BufferAttribute(W, 4));
  g.setAttribute('paxP', new THREE.BufferAttribute(P, 4));
  g.setAttribute('paxS', new THREE.BufferAttribute(S, 4));
  g.setAttribute('paxE', new THREE.BufferAttribute(E, 4));
  g.setAttribute('paxM', new THREE.BufferAttribute(new Float32Array(n).fill(walk ? 4 : kind), 1)); // (4: walks on)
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
