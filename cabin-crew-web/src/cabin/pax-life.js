// Passengers that look alive, at no extra draw calls: everything moves in the vertex shader.
// They breathe, sway a little, lean forward now and then, blink, look around, and turn their heads to look at
// you when you come close (not all of them, not all the time). In turbulence they get shaken.
// Each passenger model gets two vertex attributes when it loads (addPaxAttributes): how much of the head and of
// the upper body a vertex belongs to, and where the neck and the hips are from that vertex. The offsets are relative,
// so a model moved to its middle (centred meshes) still turns about its own neck.
import * as THREE from 'three';

/** Shared by every passenger material: the clock, the player's eyes (world) and the turbulence (0 to 1). */
export const PAX_U = {
  paxTime: { value: 0 },
  paxTarget: { value: new THREE.Vector3(0, 1.6, -100) },
  paxTurb: { value: 0 },
};

/** The models that come alive: hip height (the head comes from the manifest's head socket). */
export const PAX_POSE = {
  'passenger-seated-a': { hip: 0.5 }, 'passenger-seated-b': { hip: 0.5 }, 'passenger-seated-c': { hip: 0.5 },
  'passenger-seated-d': { hip: 0.5 }, 'passenger-child-seated': { hip: 0.49 },
  'passenger-standing-a': { hip: 0.9 }, 'passenger-standing-b': { hip: 0.9 }, 'crew-seated': { hip: 0.5 },
};

const GLSL = /* glsl */ `
uniform float paxTime, paxTurb;
uniform vec3 paxTarget;
attribute vec4 paxW; // head weight, upper body weight, eye centre minus y, 1 on an eye
attribute vec4 paxP; // neck minus position (xyz), hips minus position (y)
mat3 paxRotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 paxRotX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 paxRotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
float paxHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 paxPose(vec3 p) {
  if (paxW.x + paxW.y + paxW.w <= 0.0) return p; // legs and hips stay in the seat
  mat4 M = modelMatrix;
  #ifdef USE_INSTANCING
  M = M * instanceMatrix;
  #endif
  vec3 o = (M * vec4(0., 0., 0., 1.)).xyz;
  float h = paxHash(floor(o.xz * 10.0 + 0.5)); // one number per passenger (per seat)
  float h2 = paxHash(floor(o.zx * 7.0 + 3.5));
  float ph = h * 6.2832;
  float t = paxTime;
  vec3 neck = p + paxP.xyz;
  vec3 hips = p + vec3(paxP.x, paxP.w, paxP.z);
  vec3 q = p;

  // blink: a few times a minute, each one about a tenth of a second
  if (paxW.w > 0.5) {
    float f = fract(t * (0.22 + 0.12 * h) + h);
    float b = smoothstep(0.955, 0.968, f) * (1.0 - smoothstep(0.982, 0.995, f));
    q.y += paxW.z * b * 0.85;
  }

  // the head: wanders, and looks at you when you are close and in front (some people, some of the time)
  float yaw = 0.32 * sin(t * 0.21 + ph) + 0.22 * sin(t * 0.53 + ph * 2.3);
  float pitch = 0.05 * sin(t * 0.37 + ph * 1.7) - 0.03;
  float roll = 0.05 * sin(t * 0.29 + ph);
  // now and then: turned to the neighbour for a while, nodding as if they chat
  float chat = smoothstep(0.62, 0.9, sin(t * 0.085 + ph * 3.1)) * step(0.45, fract(h * 7.3));
  yaw = mix(yaw, (h2 > 0.5 ? 0.85 : -0.85), chat);
  pitch += chat * 0.05 * sin(t * 5.5 + ph) * smoothstep(-0.2, 0.6, sin(t * 0.9 + ph));
  mat3 R = mat3(M);
  vec3 head = (M * vec4(neck + vec3(0., 0.12, 0.), 1.)).xyz;
  vec3 d = transpose(R) * (paxTarget - head);
  float dist = length(d.xz);
  float near = smoothstep(3.2, 1.2, dist);
  float front = smoothstep(-0.6, 0.0, d.z / max(dist, 1e-3));
  float attn = smoothstep(-0.25, 0.35, sin(t * 0.17 + ph * 5.0)) * step(0.3, h2);
  attn = max(attn, smoothstep(1.5, 0.9, dist)); // right next to them: everyone looks up
  float w = near * front * attn;
  yaw = mix(yaw, clamp(atan(d.x, d.z), -1.15, 1.15), w);
  pitch = mix(pitch, clamp(-atan(d.y, max(dist, 0.2)), -0.5, 0.35), w);
  roll *= 1.0 - w;
  // turbulence: heads bob and glance about
  float shake = paxTurb * (0.035 * sin(t * 17.0 + ph) + 0.02 * sin(t * 23.0 + ph * 3.0));
  yaw += paxTurb * 0.25 * sin(t * 1.3 + ph * 4.0);
  if (paxW.x > 0.0) q = mix(q, paxRotY(yaw) * paxRotX(pitch + shake) * paxRotZ(roll) * (q - neck) + neck, paxW.x);

  // the upper body: breathing, a slow sway, leaning forward now and then (never back: the seat is there)
  if (paxW.y > 0.0) {
    vec3 v = q - hips;
    v.y *= 1.0 + 0.016 * sin(t * 1.7 + ph);
    float sway = 0.022 * sin(t * 0.31 + ph * 1.3) + shake;
    float lean = 0.06 * smoothstep(0.55, 1.0, sin(t * 0.11 + ph * 2.0));
    vec3 r = paxRotZ(sway) * paxRotX(lean) * v + hips;
    r.y += paxTurb * 0.012 * sin(t * 19.0 + ph * 2.0);
    q = mix(q, r, paxW.y);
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
 * Give a passenger geometry (non-indexed, in the model's own frame) its paxW / paxP attributes.
 * head: the manifest's head socket [x, y, z] (the middle of the head); hip: the hip height.
 */
export function addPaxAttributes(g, { head, hip }) {
  const pos = g.attributes.position, col = g.attributes.color, n = pos.count;
  const neckY = head[1] - 0.14, neckZ = head[2];
  const eye = new THREE.Color('#2a2e36'); // (lib.mjs C.black: the eyes, painted with no colour variance)
  const W = new Float32Array(n * 4), P = new Float32Array(n * 4);
  const eyes = [];
  let eyeMin = Infinity, eyeMax = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    W[i * 4] = smooth(neckY - 0.02, neckY + 0.03, y);
    W[i * 4 + 1] = smooth(hip + 0.1, hip + 0.45, y);
    P[i * 4] = head[0] - x; // (the neck is under the middle of the head)
    P[i * 4 + 1] = neckY - y;
    P[i * 4 + 2] = neckZ - z;
    P[i * 4 + 3] = hip - y;
    if (col && y > neckY && Math.abs(col.getX(i) - eye.r) < 0.004 && Math.abs(col.getY(i) - eye.g) < 0.004 && Math.abs(col.getZ(i) - eye.b) < 0.004) {
      eyes.push(i);
      eyeMin = Math.min(eyeMin, y); eyeMax = Math.max(eyeMax, y);
    }
  }
  const eyeC = (eyeMin + eyeMax) / 2;
  for (const i of eyes) { W[i * 4 + 2] = eyeC - pos.getY(i); W[i * 4 + 3] = 1; }
  g.setAttribute('paxW', new THREE.BufferAttribute(W, 4));
  g.setAttribute('paxP', new THREE.BufferAttribute(P, 4));
  g.userData.pax = true;
  return eyes.length;
}

/** Every frame: the clock, where the player's eyes are, and how rough the air is (eased). */
export function updatePaxLife(time, eyes, turbulence, dt) {
  PAX_U.paxTime.value = time;
  PAX_U.paxTarget.value.copy(eyes);
  const want = turbulence ? 1 : 0, u = PAX_U.paxTurb;
  u.value += (want - u.value) * Math.min(1, dt * 1.5);
}
