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
  'passenger-standing-a': { hip: 0.9, kind: 0 }, 'passenger-standing-b': { hip: 0.9, kind: 0 },
  'crew-seated': { hip: 0.5, kind: 2 },
};

const GLSL = /* glsl */ `
uniform float paxTime, paxTurb, paxForce;
uniform vec3 paxTarget;
uniform vec4 paxSpeak[4];
attribute vec4 paxW; // head weight, upper body weight, eye (mouth) centre minus y, 1 on an eye, 2 on the lips, 3 inside the mouth
attribute vec4 paxP; // neck minus position (xyz), hips minus position (y)
attribute vec4 paxS; // shoulder minus position (xyz), arm side (+1 left, -1 right, 0 not an arm)
attribute vec4 paxE; // elbow minus position (xyz), forearm weight
attribute float paxM; // what the model is (PAX_POSE kind)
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
  float h = paxHash(floor(o.xz * 10.0 + 0.5)); // one number per passenger (per seat)
  float h2 = paxHash(floor(o.zx * 7.0 + 3.5));
  float ph = h * 6.2832;
  float t = paxTime;
  mat3 R = mat3(M);
  bool crew = paxM > 1.5;
  float holds = crew ? 0.0 : paxM; // -1 phone (right hand), +1 book (left hand), 0 nothing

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
  float tilt = h2 > 0.5 ? 1.0 : -1.0; // which way a dozer's head falls, which neighbour a talker turns to

  // ---- the head: idle wander, then the activity, then the player
  float yaw = 0.3 * sin(t * 0.21 + ph) + 0.2 * sin(t * 0.53 + ph * 2.3);
  float pitch = 0.05 * sin(t * 0.37 + ph * 1.7) - 0.03;
  float roll = 0.05 * sin(t * 0.29 + ph);
  float still = max(use, doze); // reading or asleep: the head stops wandering
  yaw *= 1.0 - still; roll *= 1.0 - still;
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
  float w = max(near * front * attn * (1.0 - doze), speak) * step(paxForce, 0.5); // (a forced pose for pictures: nobody looks at the camera)
  yaw = mix(yaw, clamp(atan(d.x, d.z), -1.15, 1.15), w);
  pitch = mix(pitch, clamp(-atan(d.y, max(dist, 0.2)), -0.5, 0.35), w);
  roll *= 1.0 - w;
  float shake = paxTurb * (0.035 * sin(t * 17.0 + ph) + 0.02 * sin(t * 23.0 + ph * 3.0));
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
    float rub = smoothstep(0.0, 0.05, cyc) * smoothstep(0.13, 0.08, cyc) * step(0.55, fract(h * 13.0 + s)) * (1.0 - max(max(use, doze), talk)) * (1.0 - paxTurb);
    sp += rub * -0.55; sy += rub * 0.55; eb += rub * (-1.75 + 0.06 * sin(t * 11.0));
    // turbulence: hands grip the armrests (a little out and down)
    eb += paxTurb * 0.12;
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
    vec3 rr = paxRotZ(sway) * paxRotX(lean) * v + hips;
    rr.y += paxTurb * 0.012 * sin(t * 19.0 + ph * 2.0) - doze * 0.03 * smoothstep(0.3, 1.0, paxW.y);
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
    sh.vertexShader = `${GLSL}\n${sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = paxPose(transformed);')}`;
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
export function addPaxAttributes(g, { head, hip, kind = 0, arm = null }) {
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
  g.setAttribute('paxW', new THREE.BufferAttribute(W, 4));
  g.setAttribute('paxP', new THREE.BufferAttribute(P, 4));
  g.setAttribute('paxS', new THREE.BufferAttribute(S, 4));
  g.setAttribute('paxE', new THREE.BufferAttribute(E, 4));
  g.setAttribute('paxM', new THREE.BufferAttribute(new Float32Array(n).fill(kind), 1));
  g.userData.pax = true;
  return eyes.length;
}

/** Every frame: the clock, where the player's eyes are, and how rough the air is (eased). */
export function updatePaxLife(time, eyes, turbulence, dt, speakers = []) {
  PAX_U.paxSpeak.value.forEach((v, i) => { const p = speakers[i]; if (p) v.set(p.x, 0, p.z, 1); else v.w = 0; });
  PAX_U.paxTime.value = time;
  PAX_U.paxTarget.value.copy(eyes);
  const want = turbulence ? 1 : 0, u = PAX_U.paxTurb;
  u.value += (want - u.value) * Math.min(1, dt * 1.5);
}
