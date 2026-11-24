// The view through the windows (cabin/outside.js): a ray from the eye through each window, traced against the
// world the aircraft is in (outside-path.js). Bangkok Suvarnabhumi at the departure, the plains and the Gulf en route,
// Phuket at the arrival. What is in it, and why (Mond 2026-11-24: "like a real airport, research it"):
//
//  - Runways to ICAO Annex 14: white side stripes; threshold "piano keys" 30 m long from 6 m in, 1.8 m wide and 1.8 m
//    apart; the designator 9 m tall; the centre line 30 m stripes with 20 m gaps; touchdown-zone pairs every 150 m
//    (3, 3, 2, 2, 1 stripes); the aiming point, two bars 60 m long, 400 m in. Rubber laid down in the touchdown zone.
//    Raised edge-light fixtures every 60 m. Suvarnabhumi's runways are 60 m wide, Phuket's 45 m.
//  - Taxiways: a yellow centre line, double yellow edge lines, and the runway holding-position marking (two solid
//    lines on the holding side, two dashed on the runway side) with a red mandatory sign beside it.
//  - The apron: concrete slabs, a yellow lead-in line and stop bar on every stand, red equipment-restraint lines,
//    the white service road behind the tails, the yellow taxilane.
//  - Suvarnabhumi: a glass concourse finger under an arched roof (the main terminal's long roof behind it), aircraft
//    nose-in at the gates either side with their jet bridges, tugs, baggage carts, belt loaders and catering trucks;
//    the tall control tower; flat land beyond: paddies, fish ponds and canals; Bangkok's towers low in the haze.
//  - Phuket: the Andaman Sea west of runway 09 with islands, the surf on Mai Khao beach and a line of casuarinas,
//    forest and red roofs inland, green hills to the east and south; the terminal on the south side.
//  - Our own wing (swept, with its flap line and a sharklet) and engine, from the windows over the wing.
// Liveries are made up (no real airline's).


export const VERT = /* glsl */ `
varying vec3 vWorld;
varying vec2 vUv;
varying float vMidY;
void main() {
  vUv = uv;
  vec4 p = vec4(position, 1.0), mid = vec4(0.0, 0.0, 0.0, 1.0);
  #ifdef USE_INSTANCING
  p = instanceMatrix * p; mid = instanceMatrix * mid;
  #endif
  vec4 w = modelMatrix * p;
  vWorld = w.xyz; vMidY = (modelMatrix * mid).y;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const FRAG = /* glsl */ `
uniform mat4 uCabinInv;  // the scene's world -> the cabin's frame (floor at y 0, nose toward -Z)
uniform vec3 uPos;       // the aircraft in its airport's frame: x, the cabin floor's height above the ground, z
uniform float uYaw, uPitch, uRoll, uTime, uRound, uWingZ;
#ifndef SCENE
#define SCENE 0
#endif
#define uScene float(SCENE)
uniform vec4 uPlanes[6]; // the aircraft parked at this airport's gates: x, z, heading, livery (< 0: an empty stand)
uniform int uPlaneN;
varying vec3 vWorld;
varying vec2 vUv;
varying float vMidY; // the window's centre height

const vec3 SUN = vec3(0.4472, 0.5367, -0.7155);
const float CLOUD_H = 1800.0;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
// 1 between a and b, softened by a pixel's width so thin paint does not shimmer
float band(float x, float a, float b) { float f = fwidth(x) + 1e-4; return clamp(smoothstep(a - f, a + f, x) - smoothstep(b - f, b + f, x), 0.0, 1.0); }
float rect(vec2 p, vec2 a, vec2 b) { return band(p.x, a.x, b.x) * band(p.y, a.y, b.y); }

// ------------------------------------------------------------------ hits: the nearest so far
float gT; vec3 gC; vec3 gN; vec3 gP; float gId; vec3 gLiv;
float shade(vec3 n) { return 0.62 + 0.38 * max(dot(n, vec3(0.42, 0.82, -0.38)), 0.0); }
void hitBox(vec3 o, vec3 d, vec3 mn, vec3 mx, vec3 c, float id) {
  vec3 inv = 1.0 / d, t0 = (mn - o) * inv, t1 = (mx - o) * inv, tn = min(t0, t1), tf = max(t0, t1);
  float a = max(max(tn.x, tn.y), tn.z), b = min(min(tf.x, tf.y), tf.z);
  if (b < a || a <= 0.0 || a >= gT) return;
  gT = a; gC = c; gId = id; gP = o + d * a;
  gN = a == tn.x ? vec3(-sign(d.x), 0.0, 0.0) : a == tn.y ? vec3(0.0, -sign(d.y), 0.0) : vec3(0.0, 0.0, -sign(d.z));
}
void hitCap(vec3 ro, vec3 rd, vec3 pa, vec3 pb, float r, vec3 c, float id) { // a capsule (iq)
  vec3 ba = pb - pa, oa = ro - pa;
  float baba = dot(ba, ba), bard = dot(ba, rd), baoa = dot(ba, oa), rdoa = dot(rd, oa), oaoa = dot(oa, oa);
  float a = baba - bard * bard, b = baba * rdoa - baoa * bard, cc = baba * oaoa - baoa * baoa - r * r * baba, h = b * b - a * cc;
  if (h < 0.0) return;
  float t = (-b - sqrt(h)) / a, y = baoa + t * bard;
  if (y <= 0.0 || y >= baba) { vec3 oc = y <= 0.0 ? oa : ro - pb; b = dot(rd, oc); cc = dot(oc, oc) - r * r; h = b * b - cc; if (h <= 0.0) return; t = -b - sqrt(h); }
  if (t <= 0.0 || t >= gT) return;
  gT = t; gC = c; gId = id; gP = ro + rd * t;
  gN = normalize(gP - (pa + ba * clamp(dot(gP - pa, ba) / baba, 0.0, 1.0)));
}
void hitCylY(vec3 o, vec3 d, vec2 c, float r, float y0, float y1, vec3 col, float id) { // upright, with a lid
  vec2 oc = o.xz - c;
  float a = dot(d.xz, d.xz), b = dot(oc, d.xz), cc = dot(oc, oc) - r * r, h = b * b - a * cc;
  if (h < 0.0) return;
  float t = (-b - sqrt(h)) / a, y = o.y + d.y * t;
  if (t > 0.0 && t < gT && y > y0 && y < y1) { gT = t; gC = col; gId = id; gP = o + d * t; gN = vec3((gP.x - c.x) / r, 0.0, (gP.z - c.y) / r); return; }
  float tl = (y1 - o.y) / d.y; vec3 p = o + d * tl;
  if (tl > 0.0 && tl < gT && length(p.xz - c) < r) { gT = tl; gC = col; gId = id; gP = p; gN = vec3(0.0, 1.0, 0.0); }
}
void hitArchX(vec3 o, vec3 d, float cy, float cz, float r, float x0, float x1, float above, vec3 col, float id) { // an arched roof along x
  vec2 oc = vec2(o.y - cy, o.z - cz), dd = d.yz;
  float a = dot(dd, dd), b = dot(oc, dd), cc = dot(oc, oc) - r * r, h = b * b - a * cc;
  if (h < 0.0) return;
  float t = (-b - sqrt(h)) / a; vec3 p = o + d * t;
  if (t <= 0.0 || t >= gT || p.y < above || p.x < x0 || p.x > x1) return;
  gT = t; gC = col; gId = id; gP = p; gN = normalize(vec3(0.0, p.y - cy, p.z - cz));
}

// ------------------------------------------------------------------ a gate stand, in its own frame
// (an A320-sized twin nose toward -z, its cabin floor's centre over the origin, the L1 door at z -4.2 on the -x side;
// its jet bridge, its tug, carts, belt loader and catering truck). The parts are DATA (outside-kit.js), traced in one
// loop whose count is a uniform: the compiler cannot unroll it, so the box test is in the program once. Written out
// as calls it was in it ~30 times per stand and the program took 17 s to compile (Mond 2026-11-24: "loads forever").
uniform vec3 uKitA[32], uKitB[32]; // each box's corners
uniform vec4 uKitC[32];            // its colour, and what it is (id; 13 takes the livery's colour)
uniform int uKitN;
uniform vec4 uCapA[4], uCapB[4];   // capsules: the ends (and the radius in A.w)
uniform vec4 uCapC[4];
uniform int uCapN;
vec3 toLocal(vec3 v, float yaw) { float c = cos(yaw), s = sin(yaw); return vec3(v.x * c - v.z * s, v.y, v.x * s + v.z * c); }
vec3 livery(float k);
void stand(vec3 o, vec3 d, vec4 q) { // q: x, z, heading, livery (< 0: no aircraft on it, only its bridge and crew)
  vec3 lo = toLocal(o - vec3(q.x, 0.0, q.y), q.z), ld = toLocal(d, q.z);
  vec3 m = lo - vec3(-3.0, 4.0, 2.0); float b = dot(m, ld), cc = dot(m, m) - 27.0 * 27.0;
  if ((cc > 0.0 && b > 0.0) || b * b - cc < 0.0) return; // (the ray misses the stand altogether)
  bool plane = q.w >= 0.0;
  vec3 liv = livery(abs(q.w));
  float before = gT;
  for (int i = 0; i < uKitN; i++) {
    vec4 c = uKitC[i];
    if (!plane && c.w >= 10.0) continue;
    hitBox(lo, ld, uKitA[i], uKitB[i], c.w == 13.0 ? liv : c.rgb, c.w);
  }
  for (int i = 0; i < uCapN; i++) {
    if (!plane) break;
    hitCap(lo, ld, uCapA[i].xyz, uCapB[i].xyz, uCapA[i].w, uCapC[i].rgb, uCapC[i].w);
  }
  if (gT < before) gLiv = liv;
}
vec3 livery(float k) {
  float h = fract(k * 0.618 + 0.13);
  return h < 0.2 ? vec3(0.08, 0.42, 0.45) : h < 0.4 ? vec3(0.42, 0.16, 0.45) : h < 0.6 ? vec3(0.75, 0.17, 0.16) : h < 0.8 ? vec3(0.10, 0.18, 0.40) : vec3(0.92, 0.50, 0.12);
}

// our own wing and engine, in the cabin's frame (the floor at y 0, the cabin wall at |x| 1.95)
void ownWing(vec3 o, vec3 d) {
  for (int i = 0; i < 2; i++) {
    float sd = i == 0 ? -1.0 : 1.0;
    // the top of the wing: a plane rising 9 cm a metre outward (dihedral)
    vec3 n = vec3(-0.09 * sd, 1.0, 0.0); float c0 = -0.62 - 0.09 * 2.0;
    float dn = dot(n, d);
    if (abs(dn) > 1e-4) {
      float t = (c0 - dot(n, o)) / dn; vec3 p = o + d * t; float ax = sd * p.x;
      float le = uWingZ + 0.47 * (ax - 2.0), ch = 3.7 - 2.4 * (ax - 2.0) / 15.0;
      if (t > 0.0 && t < gT && ax > 1.95 && ax < 17.0 && p.z > le && p.z < le + ch) { gT = t; gC = vec3(0.80, 0.82, 0.84); gId = 20.0; gP = vec3(ax, p.y, (p.z - le) / ch); gN = normalize(n); }
    }
    hitBox(o, d, vec3(min(sd * 16.8, sd * 17.05), -0.6 + 0.09 * 15.0, uWingZ + 6.8), vec3(max(sd * 16.8, sd * 17.05), 0.9 + 0.09 * 15.0, uWingZ + 8.0), vec3(0.78, 0.8, 0.82), 21.0); // the sharklet
    hitCap(o, d, vec3(sd * 5.7, -1.55, uWingZ - 3.5), vec3(sd * 5.7, -1.55, uWingZ - 0.3), 0.98, vec3(0.88, 0.89, 0.9), 12.0);
    hitBox(o, d, vec3(sd * 5.7 - 0.2, -1.1, uWingZ - 1.6), vec3(sd * 5.7 + 0.2, -0.5, uWingZ + 1.6), vec3(0.8, 0.82, 0.84), 21.0);
  }
}

// ------------------------------------------------------------------ paint
float digit(int n, vec2 p) { // seven segments, 3 m wide and 9 m tall, p from its bottom centre
  if (abs(p.x) > 1.7 || p.y < -0.2 || p.y > 9.2) return 0.0;
  int m = n == 0 ? 63 : n == 1 ? 6 : n == 2 ? 91 : n == 3 ? 79 : n == 4 ? 102 : n == 5 ? 109 : n == 6 ? 125 : n == 7 ? 7 : n == 8 ? 127 : 111;
  float t = 0.7, r = 0.0;
  if ((m & 1) != 0) r += rect(p, vec2(-1.5, 9.0 - t), vec2(1.5, 9.0));
  if ((m & 2) != 0) r += rect(p, vec2(1.5 - t, 4.5), vec2(1.5, 9.0));
  if ((m & 4) != 0) r += rect(p, vec2(1.5 - t, 0.0), vec2(1.5, 4.5));
  if ((m & 8) != 0) r += rect(p, vec2(-1.5, 0.0), vec2(1.5, t));
  if ((m & 16) != 0) r += rect(p, vec2(-1.5, 0.0), vec2(-1.5 + t, 4.5));
  if ((m & 32) != 0) r += rect(p, vec2(-1.5, 4.5), vec2(-1.5 + t, 9.0));
  if ((m & 64) != 0) r += rect(p, vec2(-1.5, 4.5 - t * 0.5), vec2(1.5, 4.5 + t * 0.5));
  return min(r, 1.0);
}
// u: metres from the threshold into the runway; v: across it, + on the pilot's left; hw: half its width
vec3 runway(float u, float v, float hw, int d1, int d2) {
  vec3 c = vec3(0.27, 0.28, 0.30) * (0.9 + 0.12 * noise(vec2(u, v) * 0.4));
  c *= 1.0 - 0.4 * smoothstep(0.5, 0.85, noise(vec2(u * 0.02, v * 0.3))) * band(u, 250.0, 1100.0) * (1.0 - smoothstep(3.0, 12.0, abs(v))); // rubber
  float av = abs(v), w = band(av, hw - 0.9, hw);
  float k = (av - 1.8) / 3.6;
  w += band(u, 6.0, 36.0) * step(0.0, k) * step(av, hw - 2.4) * band(fract(k), 0.0, 0.5);
  w += digit(d1, vec2(2.6 - v, u - 48.0)) + digit(d2, vec2(-2.6 - v, u - 48.0));
  w += band(av, 0.0, 0.45) * step(66.0, u) * band(fract((u - 66.0) / 50.0), 0.0, 0.6);
  w += band(u, 400.0, 460.0) * band(av, 9.0, 19.0);
  for (int i = 0; i < 5; i++) {
    float at = i < 2 ? 150.0 * float(i + 1) : 150.0 * float(i + 2), n = i < 2 ? 3.0 : i < 4 ? 2.0 : 1.0, j = (av - 9.0) / 3.3;
    w += band(u, at, at + 22.5) * step(0.0, j) * step(j, n) * band(fract(j), 0.0, 0.55);
  }
  c = mix(c, vec3(0.92), clamp(w, 0.0, 1.0) * 0.92);
  float lamp = 1.0 - smoothstep(0.2, 0.32, length(vec2(mod(u, 60.0) - 30.0, av - hw - 1.0)));
  return mix(c, vec3(0.96, 0.94, 0.82), lamp);
}
vec3 asphaltShoulder(vec2 p) { return vec3(0.36, 0.37, 0.37) * (0.92 + 0.1 * noise(p * 0.3)); }
vec3 taxiway(float along, float across) {
  vec3 c = vec3(0.31, 0.32, 0.33) * (0.92 + 0.1 * noise(vec2(along, across) * 0.5));
  float aa = abs(across), y = band(aa, 0.0, 0.15) + band(aa, 10.5, 10.75) + band(aa, 11.0, 11.25);
  return mix(c, vec3(0.95, 0.74, 0.12), clamp(y, 0.0, 1.0));
}
vec3 grass(vec2 p) { return vec3(0.40, 0.53, 0.27) * (0.88 + 0.2 * noise(p * 0.25)) * (0.96 + 0.06 * band(fract(p.x / 16.0), 0.0, 0.5)); }
vec3 paddies(vec2 p) { // the plains round Bangkok: paddies, fish ponds and canals
  vec2 s = vec2(180.0, 120.0), cell = floor(p / s), f = fract(p / s); float h = hash(cell);
  vec3 c = h < 0.18 ? vec3(0.30, 0.40, 0.43) : h < 0.55 ? vec3(0.45, 0.58, 0.30) : h < 0.82 ? vec3(0.58, 0.60, 0.36) : vec3(0.33, 0.46, 0.26);
  c *= 0.92 + 0.14 * noise(p / 22.0);
  float edge = (1.0 - band(f.x, 0.025, 1.0)) + (1.0 - band(f.y, 0.035, 1.0));
  c = mix(c, vec3(0.30, 0.42, 0.25), clamp(edge, 0.0, 1.0) * 0.55);
  float canal = 1.0 - band(abs(fract(p.y / 1450.0) - 0.5), 0.0, 0.493);
  return mix(c, vec3(0.32, 0.38, 0.38), canal);
}
vec3 forest(vec2 p) {
  vec3 c = mix(vec3(0.18, 0.33, 0.16), vec3(0.30, 0.45, 0.21), noise(p * 0.06)) * (0.78 + 0.3 * noise(p * 0.7));
  vec2 cell = floor(p / 45.0); vec2 f = fract(p / 45.0);
  if (hash(cell) > 0.9 && f.x > 0.3 && f.x < 0.7 && f.y > 0.35 && f.y < 0.65) c = vec3(0.62, 0.30, 0.20); // a red roof
  return c;
}

// Suvarnabhumi: the gate at the origin, the concourse face at z -15, the link taxiway at x -150, runway centre z 300
vec3 apronBKK(vec2 p) {
  vec3 c = vec3(0.66, 0.66, 0.64) * (0.94 + 0.08 * noise(p * 0.3));
  vec2 j = abs(fract(p / 5.0) - 0.5); c *= 1.0 - 0.08 * clamp(band(j.x, 0.488, 0.5) + band(j.y, 0.488, 0.5), 0.0, 1.0);
  c *= 1.0 - 0.12 * smoothstep(0.62, 0.9, noise(p * 0.12));
  float sx = p.x - 48.0 * floor(p.x / 48.0 + 0.5);
  float y = band(abs(sx), 0.0, 0.15) * step(-14.0, p.y) * step(p.y, 66.0);
  y += band(abs(sx), 0.0, 1.5) * band(p.y, -9.0, -8.6);
  y += band(abs(p.y - 70.0), 0.0, 0.15);
  float r = band(abs(abs(sx) - 24.0), 0.0, 0.15) * step(p.y, 38.0) + band(p.y, 38.0, 38.15);
  float w = band(p.y, 44.0, 44.15) + band(p.y, 54.0, 54.15) + band(p.y, 49.0, 49.15) * band(fract(p.x / 6.0), 0.0, 0.5);
  c = mix(c, vec3(0.94, 0.73, 0.12), clamp(y, 0.0, 1.0));
  c = mix(c, vec3(0.80, 0.16, 0.13), clamp(r, 0.0, 1.0));
  return mix(c, vec3(0.93), clamp(w, 0.0, 1.0));
}
vec3 groundBKK(vec2 p) {
  vec3 c = mix(grass(p), paddies(p), smoothstep(700.0, 1600.0, length(p - vec2(-1600.0, 200.0))));
  float v = p.y - 300.0;
  if (abs(v) < 38.0 && p.x < -60.0 && p.x > -4180.0) c = asphaltShoulder(p);
  if (abs(v) < 30.0 && p.x < -120.0 && p.x > -4120.0) c = runway(-120.0 - p.x, v, 30.0, 1, 9);
  if (abs(p.x + 150.0) < 11.5 && p.y > 60.0 && p.y < 270.0) {
    c = taxiway(p.y, p.x + 150.0);
    float hold = band(p.y, 219.4, 219.7) + band(p.y, 219.9, 220.2) + (band(p.y, 220.5, 220.8) + band(p.y, 221.0, 221.3)) * band(fract(p.x / 1.8), 0.0, 0.5);
    c = mix(c, vec3(0.95, 0.74, 0.12), clamp(hold, 0.0, 1.0));
  }
  if (p.y > 60.0 && p.y < 81.0 && p.x > -161.5 && p.x < 340.0) c = apronBKK(p);
  if (p.x > -340.0 && p.x < 340.0 && p.y > -15.0 && p.y < 60.0) c = apronBKK(p);
  return c;
}
void parked(vec3 o, vec3 d) {
  for (int k = 0; k < uPlaneN; k++) stand(o, d, uPlanes[k]);
}
void objectsBKK(vec3 o, vec3 d) {
  vec3 glass = vec3(0.30, 0.40, 0.48);
  hitBox(o, d, vec3(-340.0, 0.0, -45.0), vec3(340.0, 17.0, -15.0), glass, 1.0);              // the concourse finger
  hitArchX(o, d, -5.0, -30.0, 25.0, -340.0, 340.0, 17.0, vec3(0.86, 0.87, 0.88), 4.0);       // under its arched roof
  hitBox(o, d, vec3(-460.0, 0.0, -340.0), vec3(460.0, 30.0, -150.0), glass, 1.0);            // the main terminal
  hitArchX(o, d, -70.0, -245.0, 112.0, -500.0, 500.0, 30.0, vec3(0.90, 0.91, 0.92), 4.0);    // and its long roof
  hitCylY(o, d, vec2(560.0, -640.0), 6.0, 0.0, 112.0, vec3(0.72, 0.72, 0.70), 5.0);          // the control tower
  hitCylY(o, d, vec2(560.0, -640.0), 11.0, 110.0, 122.0, vec3(0.16, 0.22, 0.27), 5.0);
  hitCylY(o, d, vec2(560.0, -640.0), 0.8, 122.0, 134.0, vec3(0.8), 5.0);
  parked(o, d); // the neighbours either side, and our own empty stand (outside.js PLANES)
  hitBox(o, d, vec3(-166.5, 0.3, 219.6), vec3(-163.5, 1.3, 220.0), vec3(0.78, 0.12, 0.1), 6.0); // the runway-holding sign (red)
  hitBox(o, d, vec3(-166.5, 0.3, 76.0), vec3(-163.5, 1.3, 76.4), vec3(0.95, 0.78, 0.12), 6.0);  // a direction sign (yellow)
}

// Phuket: runway 09's threshold at the origin, the runway along +x, the terminal south (+z)
float shoreX(float z) { return -330.0 + 25.0 * sin(z / 190.0) + 12.0 * sin(z / 57.0); }
vec3 sea(vec2 p, vec3 e, float shoreDist) {
  vec3 c = mix(vec3(0.22, 0.58, 0.60), vec3(0.05, 0.24, 0.42), smoothstep(0.0, 1400.0, shoreDist));
  c *= 0.92 + 0.12 * noise(p * 0.04 + vec2(uTime * 0.05, 0.0));
  return c + vec3(1.0, 0.95, 0.8) * pow(max(dot(reflect(e, vec3(0.0, 1.0, 0.0)), SUN), 0.0), 60.0) * 0.55;
}
vec3 groundHKT(vec2 p, vec3 e) {
  float sh = shoreX(p.y), sd = sh - p.x;
  vec3 c;
  if (sd > 0.0) {
    c = sea(p, e, sd);
    float isl = fbm(p / 2600.0 + 3.7) - smoothstep(4000.0, 1500.0, sd) * 0.3; // islands out in the Andaman Sea
    if (isl > 0.60) c = isl > 0.625 ? forest(p) : vec3(0.86, 0.80, 0.64);
    c = mix(c, vec3(0.95, 0.96, 0.95), band(sd, 2.0, 16.0) * (0.55 + 0.45 * noise(vec2(p.y * 0.08, uTime * 0.6)))); // surf
  } else if (sd > -38.0) c = vec3(0.88, 0.82, 0.66) * (0.95 + 0.08 * noise(p * 0.5));   // Mai Khao beach
  else if (sd > -70.0) c = vec3(0.16, 0.30, 0.15) * (0.8 + 0.3 * noise(p * 0.5));      // casuarinas
  else c = mix(grass(p), forest(p), smoothstep(160.0, 420.0, abs(p.y + 0.0)) * smoothstep(-200.0, 0.0, -abs(p.x - 1500.0) + 1900.0));
  if (abs(p.y) < 30.0 && p.x > -60.0 && p.x < 3060.0 && sd < 0.0) c = asphaltShoulder(p);
  if (abs(p.y) < 22.5 && p.x > 0.0 && p.x < 3000.0) c = runway(p.x, -p.y, 22.5, 0, 9);
  if (abs(p.x - 780.0) < 11.5 && p.y > 20.0 && p.y < 110.0) c = taxiway(p.y, p.x - 780.0);
  if (p.x > 470.0 && p.x < 1130.0 && p.y > 100.0 && p.y < 166.0) {
    c = vec3(0.66, 0.66, 0.64) * (0.94 + 0.08 * noise(p * 0.3));
    float sx = p.x - 780.0 - 50.0 * floor((p.x - 780.0) / 50.0 + 0.5);
    float y = band(abs(sx), 0.0, 0.15) * step(110.0, p.y) + band(abs(sx), 0.0, 1.5) * band(p.y, 160.6, 161.0) + band(abs(p.y - 112.0), 0.0, 0.15);
    c = mix(c, vec3(0.94, 0.73, 0.12), clamp(y, 0.0, 1.0));
    c = mix(c, vec3(0.80, 0.16, 0.13), band(abs(abs(sx) - 25.0), 0.0, 0.15) * step(124.0, p.y));
  }
  return c;
}
void objectsHKT(vec3 o, vec3 d) {
  hitBox(o, d, vec3(470.0, 0.0, 166.0), vec3(1130.0, 15.0, 215.0), vec3(0.62, 0.70, 0.74), 1.0); // the terminal
  hitBox(o, d, vec3(462.0, 15.0, 160.0), vec3(1138.0, 17.0, 220.0), vec3(0.88, 0.86, 0.82), 4.0); // its roof
  hitCylY(o, d, vec2(1260.0, 190.0), 4.5, 0.0, 44.0, vec3(0.86, 0.85, 0.82), 5.0);
  hitCylY(o, d, vec2(1260.0, 190.0), 8.0, 44.0, 51.0, vec3(0.16, 0.22, 0.27), 5.0);
  parked(o, d);
}

vec3 sky(vec3 e) {
  float k = clamp(e.y, 0.0, 1.0);
  vec3 hor = vec3(0.80, 0.87, 0.93), zen = mix(vec3(0.32, 0.53, 0.82), vec3(0.17, 0.36, 0.72), clamp(uPos.y / 9000.0, 0.0, 1.0));
  vec3 c = mix(hor, zen, pow(k, 0.55));
  float s = max(dot(e, SUN), 0.0);
  return c + vec3(1.0, 0.95, 0.85) * (pow(s, 600.0) * 2.0 + pow(s, 12.0) * 0.16);
}

vec3 attitudeRot(vec3 v) { // the cabin's frame to its airport's: roll, then pitch, then the heading
  float cr = cos(uRoll), sr = sin(uRoll), cp = cos(uPitch), sp = sin(uPitch), cy = cos(uYaw), sy = sin(uYaw);
  v = vec3(v.x * cr - v.y * sr, v.x * sr + v.y * cr, v.z);
  v = vec3(v.x, v.y * cp - v.z * sp, v.y * sp + v.z * cp);
  return vec3(v.x * cy + v.z * sy, v.y, -v.x * sy + v.z * cy);
}

void main() {
  vec2 q = abs(vUv - 0.5) * 2.0;
  float m = uRound > 0.5 ? dot(q, q) : pow(q.x, 3.4) + pow(q.y, 3.4);
  if (m > 1.0) discard;
  // Up close the view is traced from the real eye, so it moves with the head exactly like a real window (Mond
  // 2026-11-24: walking up to a window, the view "tilted up" and made him dizzy: the eye was pinned to the window's
  // height, so the view ignored his head going up and down and looked up at the sky from above it). Only far away,
  // where a window is a few pixels and parallax cannot be felt, it eases toward a seated eye, so from the aisle
  // the windows still show the horizon and not just the ground.
  vec3 eye = cameraPosition;
  float far = smoothstep(1.2, 3.0, length(eye.xz - vWorld.xz));
  eye.y = mix(eye.y, vMidY + 0.04, 0.7 * far);
  vec3 eyeC = (uCabinInv * vec4(eye, 1.0)).xyz, dC = normalize((uCabinInv * vec4(vWorld, 1.0)).xyz - eyeC) + vec3(1e-6);
  gT = 1e9; gId = 0.0; gLiv = vec3(0.0);
  ownWing(eyeC, dC);
  vec3 e = normalize(attitudeRot(dC)) + vec3(1e-6), o = uPos + attitudeRot(eyeC);
  bool low = o.y < 700.0;
  #if SCENE == 0
  if (low) objectsBKK(o, e);
  #elif SCENE == 2
  if (low) objectsHKT(o, e);
  #endif

  vec3 col = sky(e);
  float dist = 1e9;
  if (e.y < 0.0) {
    float t = o.y / -e.y; vec2 p = o.xz + e.xz * t; dist = t;
    #if SCENE == 0
    col = groundBKK(p);
    #elif SCENE == 2
    col = groundHKT(p, e);
    #else
    float land = fbm(p / 26000.0); col = land < 0.46 ? sea(p, e, 3000.0) : land < 0.47 ? vec3(0.84, 0.80, 0.64) : mix(paddies(p), forest(p), smoothstep(0.55, 0.65, land));
    #endif
  }
  // far away: green hills east and south of Phuket; Bangkok's towers low in the haze to the west
  float az = atan(e.z, e.x), D = uScene > 1.5 ? 9000.0 : 26000.0;
  if (uScene != 1.0 && (e.y >= 0.0 || dist > D)) {
    float hm = uScene > 1.5
      ? (140.0 + 420.0 * fbm(vec2(az * 5.0, 1.3))) * max(smoothstep(-0.2, 0.5, cos(az)), 0.8 * smoothstep(0.1, 0.7, sin(az)))
      : (25.0 + 190.0 * step(0.72, hash(vec2(floor(az * 380.0), 3.0))) * hash(vec2(floor(az * 380.0), 9.0))) * smoothstep(-0.75, -0.9, cos(az));
    if (e.y < (hm - o.y) / D) { col = uScene > 1.5 ? mix(vec3(0.20, 0.36, 0.22), vec3(0.32, 0.45, 0.34), noise(vec2(az * 60.0, e.y * 200.0))) : vec3(0.52, 0.56, 0.60); dist = D; }
  }
  if (gT < min(dist, 1e8)) {
    vec3 c = gC, n = gN, p = gP;
    if (gId == 1.0) { // glass: mullions, floor bands, the sky in it
      c = mix(gC, sky(reflect(e, n)) * 0.7, 0.35);
      c = mix(c, vec3(0.85), clamp(band(fract(p.x / 4.5), 0.0, 0.05) + band(fract(p.y / 4.2), 0.0, 0.06), 0.0, 1.0));
    } else if (gId == 10.0) { // a fuselage: belly, cheatline, the windows, the cockpit
      if (p.y < 3.0) c = vec3(0.70, 0.72, 0.74);
      c = mix(c, gLiv, band(p.y, 3.55, 3.85));
      c = mix(c, vec3(0.12, 0.14, 0.18), band(p.y, 4.4, 4.68) * band(fract(p.z / 0.53), 0.0, 0.42) * band(p.z, -7.0, 16.0));
      c = mix(c, vec3(0.1, 0.12, 0.16), band(p.y, 4.55, 5.05) * band(p.z, -10.4, -9.2));
    } else if (gId == 20.0) { // our wing: panel lines, the flaps and spoilers' line, the slats
      c *= 0.96 + 0.05 * band(fract(p.x / 1.3), 0.0, 0.04);
      c = mix(c, vec3(0.45, 0.47, 0.5), band(p.z, 0.7, 0.715) + band(p.z, 0.1, 0.11) * 0.7);
      c = mix(c, vec3(0.3), band(p.x, 2.6, 2.8) * band(p.z, 0.2, 0.5) * 0.4); // a walkway / anti-slip panel
    }
    col = c * shade(n); dist = gT;
  }
  if (dist < 1e8) col = mix(col, vec3(0.80, 0.86, 0.92), 1.0 - exp(-dist / mix(9000.0, 110000.0, clamp(o.y / 8000.0, 0.0, 1.0))));
  // the cloud deck, seen from below or from above, and a white-out flying through it
  float toDeck = (CLOUD_H - o.y) / (abs(e.y) < 1e-4 ? 1e-4 : e.y);
  if (toDeck > 0.0 && toDeck < dist) {
    float c = smoothstep(0.48, 0.72, fbm((o + e * toDeck).xz / 900.0 + vec2(0.0, uTime * 0.004)));
    col = mix(col, o.y > CLOUD_H ? vec3(0.97) : vec3(0.78, 0.80, 0.83), c * exp(-toDeck / 40000.0));
  }
  col = mix(col, vec3(0.9, 0.92, 0.94), (1.0 - smoothstep(0.0, 140.0, abs(o.y - CLOUD_H))) * (0.75 + 0.25 * noise(vec2(uTime * 3.0, o.x * 0.01))));
  col *= 1.0 - 0.18 * smoothstep(0.55, 1.0, m); // the glass: a faint vignette toward the frame
  if (any(isnan(col))) col = vec3(1.0, 0.0, 1.0); // (dev: shows a bad ray)
  gl_FragColor = vec4(col, 1.0);
}`;

