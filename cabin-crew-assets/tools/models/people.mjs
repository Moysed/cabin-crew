// Group 4: people. Chunky toon figures, one mesh each, no bones (the game bends them in its shader). Face +Z, a figure's left is +X.
// Built from lofts (lib.mjs loft: rounded but faceted) so heads, bodies and hair read as shapes, not boxes; big head, big hands.
import { C, box, cyl, tube, tor, ell, loft, leanX, MeshB, shift, placeY, unmirror, toSpec } from '../lib.mjs';

// ---- colours the game looks for (pax-life.js): the eyes blink, the mouth opens when they talk
const EYE = C.black;
export const EYE_LIGHT = '#fbfbf6'; // the small light in each eye (it blinks with the eye)
export const MOUTH = '#b5544c';
export const MOUTH_IN = '#4a1c1c';
const SKIN = ['#f2c8a5', '#dfa878', '#b3764e', '#7c5038'];
const HAIR = { dark: '#3b2a20', black: '#25211f', auburn: '#8a4528', blonde: '#d2ab63', grey: '#a9a69e', brown: '#5a3d2a' };
const SOLE = '#e6e0d2';

// ------------------------------------------------------------------ the head
// base = [x, y, z] under the chin (the middle of the head), k = scale. The face is a flat plane F ahead of the middle.
// What it is, bottom to top (k = 1): chin 0, mouth 0.05, nose 0.085 to 0.125, eyes 0.132, brows 0.168, top 0.26.
const F = 0.104;
// an oval plate on the face (facing +Z), its rim bevelled: centre c, half width a, half height b, standing d proud
const plate = (name, c, a, b, d, color, n = 8) => loft(name, [{ y: 0, rx: a, rz: b }, { y: d, rx: a * 0.7, rz: b * 0.7 }], color,
  { n, e: 2, open: true, colorVariance: 0, tf: ([x, y, z]) => [c[0] + x, c[1] + z, c[2] + y] });

function head(base, v, k = 1, o = {}) {
  const { skin, hair, style, brow = hair, glasses, lash, jaw = 0.09 } = v;
  const { open = true } = o; // open: the mouth modelled open (the game shuts it); false for figures the game does not animate
  const [x, y, z] = base;
  const at = (dx, dy, dz) => [x + dx * k, y + dy * k, z + dz * k];
  const R = (yy, rx, rzF, rzB, e = 3) => ({ y: y + yy * k, rx: rx * k, rz: rzF * k, rzB: rzB * k, cx: x, cz: z, e });
  const zf = z + F * k;
  const p = [
    loft('head', [R(0, jaw - 0.018, 0.098, 0.056, 2.6), R(0.022, jaw, F, 0.084), R(0.068, 0.102, F, 0.101), R(0.13, 0.108, F, 0.11), R(0.19, 0.105, F, 0.112), R(0.236, 0.084, 0.086, 0.094, 2.6), R(0.26, 0.044, 0.045, 0.05, 2.2)], skin),
    box('ear', [0.022 * k, 0.054 * k, 0.034 * k], at(0.113, 0.116, -0.012), skin, { mirror: true, taper: 0.8, colorVariance: 0 }),
    box('brow', [0.04 * k, 0.009 * k, 0.012], [x + 0.046 * k, y + 0.174 * k, zf + 0.004], brow, { mirror: true, rotation: [0, 0, -5], colorVariance: 0 }),
  ];
  for (const s of [1, -1]) {
    p.push(plate('eye', [x + s * 0.044 * k, y + 0.132 * k, zf - 0.001], 0.0145 * k, 0.0205 * k, 0.007, EYE),
      plate('eye light', [x + (s * 0.044 + 0.0045) * k, y + 0.14 * k, zf - 0.001], 0.0042 * k, 0.005 * k, 0.0085, EYE_LIGHT, 6)); // (the light is on the same side of both eyes)
    if (lash) p.push(box('lash', [0.036 * k, 0.0045 * k, 0.007], [x + s * 0.0465 * k, y + 0.1515 * k, zf + 0.003], EYE, { rotation: [0, 0, s * 7], colorVariance: 0 }));
  }
  // the nose: a wedge, nothing at the bridge and widest at the tip
  const nose = new MeshB();
  const [T, L, Rr, P] = [[0, 0.126, -0.002], [0.017, 0.082, -0.002], [-0.017, 0.082, -0.002], [0, 0.086, 0.021]].map(([a, b, c]) => nose.pt([x + a * k, y + b * k, zf + c * k]));
  nose.tri(T, L, P, [1, 0.2, 1]); nose.tri(T, P, Rr, [-1, 0.2, 1]); nose.tri(L, Rr, P, [0, -1, 0.2]);
  p.push(nose.part('nose', skin, { colorVariance: 0 }));
  // the mouth is modelled OPEN (lips round a dark inside); the game squashes it shut when they are not talking
  p.push(plate('lips', [x, y + 0.05 * k, zf - 0.001], 0.026 * k, (open ? 0.017 : 0.0045) * k, 0.006, MOUTH, 10),
    plate('mouth inside', [x, y + 0.05 * k, zf + 0.003], 0.0185 * k, (open ? 0.0105 : 0.0015) * k, 0.004, MOUTH_IN, 10));
  if (glasses) {
    const g = '#5d4a3a';
    p.push(tor('glasses', 0.03 * k, 0.003 * k, [x + 0.044 * k, y + 0.132 * k, zf + 0.012], g, { mirror: true, segments: 8, tubeSegments: 3, colorVariance: 0 }),
      box('glasses bridge', [0.03 * k, 0.006, 0.006], [x, y + 0.14 * k, zf + 0.012], g, { colorVariance: 0 }),
      box('glasses arm', [0.006, 0.007, 0.11 * k], at(0.111, 0.138, 0.05), g, { mirror: true, colorVariance: 0 }));
  }
  p.push(...hairOf(style, hair, { at, R, k, x, y, z, zf }));
  return p;
}

// ---- hair. A cap is a shell 12 mm off the skull whose rim runs from the front hairline (height `front`) down to the nape (`back`).
function hairOf(style, color, { at, R, k, x, y, z, zf }) {
  const cap = (front, back) => {
    const rzF = 0.114, rzB = 0.125, t = (front - back) / (rzF + rzB), y0 = front - t * rzF, y1 = Math.max(0.224, front + 0.014);
    return loft('hair', [{ ...R(y0, 0.12, rzF, rzB), tilt: t }, { ...R(y1, 0.12, 0.115, 0.127), tilt: 0.08 }, R(0.254, 0.096, 0.096, 0.106, 2.6), R(0.276, 0.05, 0.05, 0.056, 2.2)], color);
  };
  // hair hanging at the sides and the back (its front is inside the head, so the face stays clear)
  const curtain = (y0, rx, back = 0.108) => loft('hair sides', [R(y0, rx - 0.008, 0.06, back - 0.008), R(0.1, rx, 0.066, back), R(0.2, rx - 0.004, 0.07, back)].map((r) => ({ ...r, cz: z - 0.02 * k })), color);
  const hb = (name, size, pos, o = {}) => box(name, size.map((q) => q * k), at(...pos), color, o);
  const he = (name, r, pos, detail = 0, o = {}) => ell(name, r.map((q) => q * k), at(...pos), color, { detail, ...o });
  const bangs = (h = 0.05, tilt = 0) => hb('bangs', [0.19, h, 0.03], [0, 0.224 - h / 2, F + 0.006], { rotation: [-5, 0, tilt] });
  switch (style) {
    case 'crop': return [cap(0.2, 0.05), hb('fringe', [0.17, 0.042, 0.06], [0.012, 0.218, 0.086], { rotation: [-16, 0, -7] })];
    case 'side': return [cap(0.205, 0.045), hb('fringe', [0.13, 0.05, 0.07], [-0.03, 0.226, 0.08], { rotation: [-14, 0, 12] }), hb('parting', [0.06, 0.03, 0.14], [0.055, 0.262, 0.01], { rotation: [0, 0, -18] })];
    case 'grey': return [cap(0.234, 0.05), hb('side hair', [0.03, 0.07, 0.11], [0.113, 0.165, -0.03], { mirror: true })];
    case 'bob': return [cap(0.214, 0.11), curtain(0.012, 0.13), bangs(0.05)];
    case 'pixie': return [cap(0.2, 0.06), hb('fringe', [0.2, 0.06, 0.04], [0.006, 0.2, F + 0.004], { rotation: [-6, 0, -14] }), hb('side lock', [0.03, 0.1, 0.07], [0.118, 0.13, 0.02], { mirror: true })];
    case 'bun': return [cap(0.204, 0.06), he('bun', [0.06, 0.056, 0.06], [0, 0.268, -0.092], 1)];
    case 'ponytail': return [cap(0.204, 0.07), bangs(0.036, -6),
      tube('ponytail', [at(0, 0.236, -0.1), at(0, 0.17, -0.196), at(0, 0.03, -0.172)], [0.036 * k, 0.05 * k, 0.02 * k], color, { segments: 6, cap: 0.5 }),
      hb('hair tie', [0.05, 0.03, 0.05], [0, 0.232, -0.112], { rotation: [40, 0, 0] })];
    case 'curly': return [he('curls', [0.148, 0.108, 0.138], [0, 0.218, -0.03], 1, { jitter: 0.05 }), he('curls nape', [0.123, 0.09, 0.09], [0, 0.13, -0.066], 1, { jitter: 0.05 })];
    case 'pigtails': return [cap(0.208, 0.07), bangs(0.045),
      he('pigtail', [0.052, 0.066, 0.052], [0.152, 0.1, -0.03], 0, { mirror: true }), hb('pigtail tie', [0.03, 0.03, 0.03], [0.122, 0.135, -0.03], { mirror: true })];
    default: return [];
  }
}

// ------------------------------------------------------------------ the body
// The upper body is written once, in the frame of someone sitting bolt upright on a seat (waist 0.45, shoulders 0.905, the
// base of the neck 0.972, its middle at z -0.07); a frame then leans it back into the seat, or stands it up.
const PIVOT = [0, 0.47, -0.07];
const FR = {
  seated: { tf: leanX(-8, PIVOT), rot: -8 },
  standing: { tf: ([x, y, z]) => [x, 0.88 + (y - 0.45) * 0.93, z + 0.07], rot: 0 },
};
const BUILD = {
  m: { sh: 0.182, waist: 0.146, chest: 0.166, neck: 0.055, arm: 1 },
  f: { sh: 0.164, waist: 0.13, chest: 0.152, neck: 0.047, arm: 0.92 },
};
const fbox = (fr, name, size, pos, color, o = {}) => box(name, size, fr.tf(pos), color, { colorVariance: 0, ...o, rotation: [fr.rot + (o.rotation?.[0] ?? 0), o.rotation?.[1] ?? 0, o.rotation?.[2] ?? 0] });
const ring = (y, rx, rz, o = {}) => ({ y, rx, rz, cz: -0.07, e: 3, ...o });

function torso(fr, b, color, name = 'torso', grow = 0) {
  const g = grow;
  return loft(name, [ring(0.45, b.waist + 0.006 + g, 0.108 + g), ring(0.6, b.waist + g, 0.108 + g), ring(0.79, b.chest + g, 0.118 + g, { rzB: 0.112 + g }),
    ring(0.9, b.sh - 0.012 + g, 0.104 + g), ring(0.952, b.sh - 0.046 + g, 0.09 + g), ring(0.976, 0.078 + g, 0.07 + g)], color, { tf: fr.tf });
}
// where the chest's front is at a height (upright frame)
const frontZ = (yy) => { const pts = [[0.45, 0.038], [0.6, 0.038], [0.79, 0.048], [0.9, 0.034], [0.95, 0.016]]; for (let i = 0; i + 1 < pts.length; i++) if (yy <= pts[i + 1][0]) { const [a, za] = pts[i], [c, zc] = pts[i + 1]; return za + ((zc - za) * (yy - a)) / (c - a); } return 0.016; };

// What they wear over the torso: small things in a second colour, standing a little proud.
const OUTFIT = {
  hoodie: (fr, v, b) => [
    loft('hood', [ring(0.89, 0.105, 0.05, { cz: -0.158 }), ring(0.945, 0.118, 0.062, { cz: -0.16 }), ring(0.985, 0.08, 0.04, { cz: -0.155 })], v.top, { tf: fr.tf }),
    fbox(fr, 'pocket', [0.2, 0.085, 0.02], [0, 0.545, frontZ(0.545) + 0.002], v.trim ?? v.top, { taper: [0.78, 1] }),
    ...[1, -1].map((s) => fbox(fr, 'drawstring', [0.012, 0.085, 0.012], [s * 0.032, 0.87, frontZ(0.87) + 0.004], C.cream)),
    loft('hem', [ring(0.45, b.waist + 0.014, 0.116), ring(0.485, b.waist + 0.012, 0.116)], v.trim ?? v.top, { tf: fr.tf }),
  ],
  shirt: (fr, v) => [
    loft('collar', [ring(0.95, 0.088, 0.078, { cz: -0.066 }), ring(0.99, 0.068, 0.062, { cz: -0.062 })], v.collar ?? v.top, { tf: fr.tf }),
    fbox(fr, 'placket', [0.024, 0.4, 0.012], [0, 0.7, 0.046], v.collar ?? v.top),
    ...[0.84, 0.72, 0.6].map((yy) => fbox(fr, 'button', [0.014, 0.014, 0.008], [0, yy, frontZ(yy) + 0.008], C.cream)),
  ],
  cardigan: (fr, v) => [
    fbox(fr, 'inner top', [0.1, 0.45, 0.02], [0, 0.705, 0.04], v.inner ?? C.cream),
    loft('collar', [ring(0.95, 0.084, 0.074, { cz: -0.066 }), ring(0.982, 0.07, 0.062, { cz: -0.064 })], v.inner ?? C.cream, { tf: fr.tf }),
  ],
  blouse: (fr, v) => [
    fbox(fr, 'neckline', [0.09, 0.075, 0.014], [0, 0.918, frontZ(0.918) + 0.001], v.skin, { taper: [0.08, 1], rotation: [0, 0, 180] }),
    loft('hem', [ring(0.45, BUILD.f.waist + 0.016, 0.118), ring(0.475, BUILD.f.waist + 0.012, 0.116)], v.top, { tf: fr.tf }),
  ],
  vest: (fr, v, b) => [
    torso(fr, { ...b, sh: b.sh - 0.014 }, v.vest, 'vest', 0.008),
    loft('collar', [ring(0.955, 0.086, 0.076, { cz: -0.066 }), ring(0.992, 0.066, 0.06, { cz: -0.062 })], v.top, { tf: fr.tf }),
    fbox(fr, 'shirt front', [0.07, 0.07, 0.014], [0, 0.915, frontZ(0.915) + 0.009], v.top, { taper: [0.1, 1], rotation: [0, 0, 180] }),
  ],
  tee: (fr, v) => [
    loft('neck band', [ring(0.958, 0.078, 0.07, { cz: -0.066 }), ring(0.98, 0.068, 0.062, { cz: -0.064 })], v.trim ?? v.top, { tf: fr.tf }),
    ...(v.headphones ? [
      tor('headphones', 0.1, 0.016, fr.tf([0, 0.99, -0.07]), '#2c2f36', { rotation: [-90 + fr.rot, 0, 0], arc: 180, segments: 9, tubeSegments: 4, colorVariance: 0 }),
      ...[1, -1].map((s) => fbox(fr, 'ear cup', [0.028, 0.06, 0.06], [s * 0.1, 0.962, -0.03], '#2c2f36')),
      ...[1, -1].map((s) => fbox(fr, 'ear pad', [0.01, 0.046, 0.046], [s * 0.082, 0.962, -0.03], C.cream)),
    ] : []),
  ],
  blazer: (fr, v) => [
    fbox(fr, 'shirt', [0.1, 0.12, 0.014], [0, 0.885, frontZ(0.885) + 0.001], C.white, { taper: [0.08, 1], rotation: [0, 0, 180] }),
    loft('scarf', [ring(0.948, 0.09, 0.08, { cz: -0.066 }), ring(0.99, 0.074, 0.068, { cz: -0.062 })], C.coral, { tf: fr.tf, colorVariance: 0 }),
    fbox(fr, 'scarf knot', [0.05, 0.04, 0.03], [0.03, 0.95, 0.018], C.coral),
    fbox(fr, 'scarf tail', [0.045, 0.1, 0.02], [0.05, 0.89, 0.036], C.coral, { rotation: [0, 0, -14] }),
    fbox(fr, 'badge', [0.055, 0.026, 0.012], [-0.085, 0.82, frontZ(0.82) + 0.002], C.cream),
    ...[0.7, 0.6].map((yy) => fbox(fr, 'button', [0.018, 0.018, 0.01], [0, yy, frontZ(yy) + 0.006], '#d8b46a')),
  ],
  plain: () => [],
};

// ---- an arm from shoulder S to elbow E to wrist W. sleeve: 'long' (default) or 'short' (skin below the sleeve).
// mat: true names the materials arm-<colour> so the game can find and bend the arm (seated figures).
function arm(v, b, S, E, W, mat) {
  const k = b.arm, M = (m) => (mat ? { material: m } : {});
  const mix = (a, c, t) => a.map((q, i) => q + (c[i] - q) * t);
  if (v.sleeve === 'short') return [
    tube('sleeve', [S, mix(S, E, 0.52)], [0.06 * k, 0.057 * k], v.top, { segments: 8, cap: 0.5, ...M('arm-sleeve') }),
    tube('upper arm', [mix(S, E, 0.4), E], [0.047 * k, 0.044 * k], v.skin, { segments: 8, cap: 0.5, ...M('arm-skin') }),
    tube('forearm', [E, W], [0.045 * k, 0.037 * k], v.skin, { segments: 8, cap: 0.4, ...M('arm-skin') }),
  ];
  return [
    tube('upper arm', [S, E], [0.058 * k, 0.051 * k], v.top, { segments: 8, cap: 0.5, ...M('arm-sleeve') }),
    tube('forearm', [E, W], [0.051 * k, 0.043 * k], v.top, { segments: 8, cap: 0.4, ...M('arm-sleeve') }),
  ];
}
// ---- a mitten hand. Its own frame: the wrist at the origin, fingers along +Z, flat. s = +1 a left hand (thumb toward -X).
// over: the thumb lies on top of what the hand holds, this high.
function hand(s, skin, { over = 0, mat = false, k = 1 } = {}) {
  const o = { colorVariance: 0, ...(mat ? { material: 'arm-skin' } : {}) };
  return [
    box('palm', [0.08 * k, 0.036 * k, 0.086 * k], [0, 0, 0.04 * k], skin, { ...o, taper: [0.94, 0.96] }),
    box('fingers', [0.076 * k, 0.028 * k, 0.058 * k], [0, -0.01 * k, 0.104 * k], skin, { ...o, rotation: [18, 0, 0], taper: [0.92, 0.9] }),
    over ? box('thumb', [0.028 * k, 0.024 * k, 0.062 * k], [-s * 0.024 * k, over, 0.052 * k], skin, { ...o, rotation: [0, s * 30, 0] })
      : box('thumb', [0.028 * k, 0.026 * k, 0.06 * k], [-s * 0.05 * k, -0.004 * k, 0.046 * k], skin, { ...o, rotation: [0, -s * 28, 0] }),
  ];
}
// what a hand holds (in the hand's frame), and how high the thumb sits on it
const HELD = {
  phone: { over: 0.036, parts: () => [box('phone', [0.074, 0.012, 0.145], [0, 0.025, 0.078], '#22262d', { material: 'arm-phone', colorVariance: 0 }),
    box('phone screen', [0.062, 0.004, 0.126], [0, 0.032, 0.08], '#8fc0e4', { material: 'arm-screen', colorVariance: 0 })] },
  book: { over: 0.058, parts: () => [box('book', [0.14, 0.036, 0.19], [0, 0.037, 0.08], '#a8573f', { material: 'arm-book', colorVariance: 0 }),
    box('book pages', [0.13, 0.026, 0.006], [0, 0.037, 0.176], C.paper, { material: 'arm-pages', colorVariance: 0 }),
    box('book pages side', [0.006, 0.026, 0.18], [0.07, 0.037, 0.08], C.paper, { material: 'arm-pages', colorVariance: 0 })] },
};

// ---- a shoe: toe low and round, the ankle high at the back. (cx, z0) = where the ankle is.
const shoe = (cx, z0, color, sole = SOLE, y0 = 0) => [
  box('sole', [0.108, 0.028, 0.262], [cx, y0 + 0.014, z0 + 0.05], sole, { colorVariance: 0 }),
  loft('shoe', [{ y: y0 + 0.028, rx: 0.052, rz: 0.126, cx, cz: z0 + 0.05 }, { y: y0 + 0.074, rx: 0.049, rz: 0.1, cx, cz: z0 + 0.03 }, { y: y0 + 0.118, rx: 0.046, rz: 0.054, cx, cz: z0 }], color, { n: 6, open: true }),
];

// ------------------------------------------------------------------ seated adult
// Hips on the cushion (0.43), the back against the seat back (leaning 8 deg), hands on the thighs.
// The arms are in arm-<colour> materials: the game bends them at the shoulder and the elbow (sockets shoulderL, elbowL, wristL).
const SEAT_HEAD = [0, 1.022, -0.085];
function seated(v) {
  const fr = FR.seated, b = BUILD[v.build ?? 'm'];
  const { skin, top, bottom, shoes = C.black, holds } = v;
  const S = fr.tf([b.sh + 0.008, 0.905, -0.07]), E = [b.sh + 0.014, 0.645, -0.045], W = [0.112, 0.626, 0.17];
  const p = [
    loft('hips', [{ y: 0.43, rx: 0.17, rz: 0.15, cz: -0.06, e: 3.4 }, { y: 0.5, rx: 0.176, rz: 0.158, cz: -0.06, e: 3.4 }, { y: 0.575, rx: 0.158, rz: 0.122, cz: -0.07, e: 3 }], bottom),
    torso(fr, b, top),
    ...(OUTFIT[v.outfit ?? 'plain'](fr, v, b)),
    tube('neck', [fr.tf([0, 0.95, -0.07]), [SEAT_HEAD[0], SEAT_HEAD[1] + 0.03, SEAT_HEAD[2] - 0.01]], b.neck, skin, { segments: 8 }),
    ...head(SEAT_HEAD, v, v.headK ?? 1.1),
  ];
  for (const s of [1, -1]) {
    const X = ([x, y, z]) => [s * x, y, z];
    const item = holds && (holds === 'book' ? 1 : -1) === s ? HELD[holds] : null;
    p.push(
      tube('thigh', [X([0.094, 0.512, -0.04]), X([0.1, 0.512, 0.3])], [0.088, 0.073], bottom, { segments: 8, cap: 0.5 }),
      tube('shin', [X([0.1, 0.505, 0.31]), X([0.1, 0.1, 0.325])], [0.067, 0.053], bottom, { segments: 8, cap: 0.3 }),
      ...shoe(s * 0.1, 0.33, shoes, v.sole),
      ...arm(v, b, X(S), X(E), X(W), true),
      ...placeY([...hand(s, skin, { over: item?.over, mat: true }), ...(item ? item.parts() : [])], -s * 20, X([W[0] - 0.006, W[1] - 0.012, W[2] + 0.014])),
    );
  }
  return { parts: p, sockets: { lap: [0, 0.6, 0.12], head: [SEAT_HEAD[0], SEAT_HEAD[1] + 0.11, SEAT_HEAD[2]], handL: [0.1, 0.64, 0.22], handR: [-0.1, 0.64, 0.22], shoulderL: S, elbowL: E, wristL: W } };
}

// Everything smaller about a point (a child is an adult figure with a big head, made smaller where they sit).
function scaled({ parts, sockets }, s, piv) {
  const P = (v) => v.map((q, i) => piv[i] + (q - piv[i]) * s);
  const mul = (q) => (Array.isArray(q) ? q.map((r) => r * s) : q * s);
  const out = unmirror(parts).map((p) => {
    const q = structuredClone(p);
    if (q.shape === 'mesh') q.vertices = q.vertices.map(P);
    else if (q.shape === 'tube') { q.points = q.points.map(P); q.radius = mul(q.radius); }
    else {
      q.position = P(q.position ?? [0, 0, 0]);
      for (const key of ['size', 'radius', 'radiusTop', 'radiusBottom', 'height', 'tube']) if (q[key] != null) q[key] = mul(q[key]);
    }
    return q;
  });
  return { parts: out, sockets: Object.fromEntries(Object.entries(sockets).map(([key, v]) => [key, P(v)])) };
}

// ------------------------------------------------------------------ standing adult (about 1.72 m)
// left: what the left arm (+X) does: 'bent' (held forward, a boarding pass goes in the hand), 'thumb' (raised, thumbs up), 'none'.
// mat: the arms and hands in arm-<colour> materials, so the game can find them and swing them as the passenger walks on.
const STAND_HEAD = [0, 1.412, 0.004];
function standing(v, { left = 'bent', arms = true, withHead = true, open = true, mat = false } = {}) {
  const fr = FR.standing, b = BUILD[v.build ?? 'm'];
  const { skin, top, bottom, shoes = C.black } = v;
  const p = [
    loft('hips', [ring(0.76, 0.15, 0.108, { cz: 0 }), ring(0.84, b.waist + 0.03, 0.118, { cz: 0 }), ring(0.93, b.waist + 0.012, 0.112, { cz: 0 })], bottom),
    torso(fr, b, top),
    ...(OUTFIT[v.outfit ?? 'plain'](fr, v, b)),
    tube('neck', [fr.tf([0, 0.95, -0.07]), [0, STAND_HEAD[1] + 0.03, 0]], b.neck, skin, { segments: 8 }),
  ];
  if (withHead) p.push(...head(STAND_HEAD, v, v.headK ?? 1.1, { open }));
  for (const s of [1, -1]) {
    const X = ([x, y, z]) => [s * x, y, z];
    // (a ring of vertices at the knee, 0.39 under the hip: the game bends the leg there as they walk and sit down)
    p.push(tube('leg', [X([0.086, 0.86, 0]), X([0.088, 0.47, 0.002]), X([0.09, 0.1, 0.004])], [0.094, 0.08, 0.064], bottom, { segments: 8, cap: 0.3 }), ...shoe(s * 0.09, 0, shoes, v.sole));
    if (!arms) continue;
    const S = fr.tf([b.sh + 0.008, 0.905, -0.07]);
    if (s === 1 && left === 'bent') {
      const E = [b.sh + 0.03, 1.045, -0.012], W = [0.178, 1.125, 0.17];
      p.push(...arm(v, b, S, E, W, mat), ...placeY(hand(1, skin, { mat }), -8, [0.174, 1.125, 0.185]));
    } else if (s === 1 && left === 'thumb') {
      const E = [b.sh + 0.13, 1.25, 0.03], W = [b.sh + 0.15, 1.45, 0.07];
      p.push(...arm(v, b, S, E, W), box('fist', [0.09, 0.09, 0.09], [W[0] + 0.004, W[1] + 0.05, W[2] + 0.004], skin, { colorVariance: 0 }),
        box('thumb', [0.032, 0.07, 0.036], [W[0] - 0.02, W[1] + 0.125, W[2] + 0.008], skin, { colorVariance: 0 }));
    } else {
      const E = X([b.sh + 0.03, 1.04, -0.008]), W = X([b.sh + 0.036, 0.815, 0.03]);
      const o = { colorVariance: 0, ...(mat ? { material: 'arm-skin' } : {}) };
      p.push(...arm(v, b, X(S), E, W, mat),
        box('palm', [0.036, 0.088, 0.08], [W[0], W[1] - 0.04, W[2] + 0.004], skin, { ...o, taper: [0.96, 0.94] }),
        box('fingers', [0.03, 0.056, 0.074], [W[0] - s * 0.004, W[1] - 0.106, W[2] + 0.012], skin, { ...o, rotation: [-16, 0, 0] }),
        box('thumb', [0.026, 0.056, 0.028], [W[0] - s * 0.002, W[1] - 0.05, W[2] + 0.05], skin, { ...o, rotation: [24, 0, 0] }));
    }
  }
  return p;
}

// ---- ground staff at the door: hi-vis vest, ear defenders, thumbs up
function groundStaff(v) {
  const fr = FR.standing, b = BUILD.m;
  const band = '#d2d6dc';
  const p = standing(v, { left: 'thumb', open: false });
  const strip = (y0, y1) => loft('vest band', [ring(y0, (y0 < 0.7 ? b.waist : b.chest) + 0.022, 0.134), ring(y1, (y1 < 0.7 ? b.waist : b.chest) + 0.022, 0.134)], band, { tf: fr.tf, colorVariance: 0 });
  p.push(
    torso(fr, { ...b, sh: b.sh - 0.016 }, C.amber, 'vest', 0.012),
    strip(0.55, 0.6), strip(0.74, 0.79),
    ...[1, -1].map((s) => fbox(fr, 'vest brace', [0.045, 0.2, 0.012], [s * 0.085, 0.86, frontZ(0.86) + 0.014], band, { rotation: [-6, 0, 0] })),
    // ear defenders
    cyl('ear cup', 0.052, 0.05, [0.136, STAND_HEAD[1] + 0.128, -0.008], C.mDark, { mirror: true, rotation: [0, 0, 90], segments: 8 }),
    tor('ear band', 0.146, 0.014, [0, STAND_HEAD[1] + 0.15, -0.008], C.mDark, { arc: 180, segments: 8, tubeSegments: 3 }),
  );
  return p;
}

// ------------------------------------------------------------------ cabin crew in the Fortal Airways uniform
// navy suit over a white shirt, coral scarf, cream name badge, hair in a bun under a small navy cap with a coral band
const CREW = { skin: SKIN[1], top: C.navy, bottom: C.navyD, shoes: C.black, sole: '#1d2026', jaw: 0.086, hair: HAIR.dark, style: 'bun', build: 'f', outfit: 'blazer', lash: true };
const crewCap = (base, k = 1.1) => {
  const tip = ([x, y, z]) => [x + base[0], y + base[1], z + base[2]];
  return [
    loft('cap', [{ y: 0.262 * k, rx: 0.088 * k, rz: 0.1 * k, cz: 0.004 }, { y: 0.318 * k, rx: 0.082 * k, rz: 0.094 * k, cz: 0.004 }], C.navy, { e: 2.4, tf: tip }),
    loft('cap band', [{ y: 0.26 * k, rx: 0.092 * k, rz: 0.104 * k, cz: 0.004 }, { y: 0.28 * k, rx: 0.092 * k, rz: 0.104 * k, cz: 0.004 }], C.coral, { e: 2.4, tf: tip, colorVariance: 0 }),
  ];
};
// sitting in a jump seat (the same pose as a seated passenger)
function crewSeated() {
  const m = seated(CREW);
  m.parts.push(...crewCap(SEAT_HEAD));
  return m;
}
// another player's body: standing, no head and no arms (their real head and hands are drawn where they really are)
function crewBody() {
  const fr = FR.standing, b = BUILD.f;
  const p = standing(CREW, { arms: false, withHead: false });
  for (const s of [1, -1]) { const S = fr.tf([s * (b.sh + 0.006), 0.905, -0.07]); p.push(tube('shoulder', [S, [S[0] + s * 0.004, S[1] - 0.1, S[2]]], [0.056, 0.052], C.navy, { segments: 8, cap: 0.5 })); }
  return p;
}
// another player's head: the origin is between the eyes, where their headset is. Faces +Z.
const HEAD_AT = [0, -0.132 * 1.1, -F * 1.1];
const crewHead = () => [...head(HEAD_AT, CREW, 1.1, { open: false }), ...crewCap(HEAD_AT)];
// another player's hand: a mitt with a navy cuff toward the wrist (+Z). The origin is the palm.
const crewHand = () => [
  box('palm', [0.088, 0.05, 0.11], [0, 0, 0], CREW.skin, { taper: [0.9, 1], colorVariance: 0 }),
  box('fingers', [0.08, 0.04, 0.05], [0, -0.006, -0.07], CREW.skin, { rotation: [-14, 0, 0], colorVariance: 0 }),
  box('thumb', [0.03, 0.035, 0.06], [0.052, 0.004, -0.012], CREW.skin, { rotation: [0, -22, 0], colorVariance: 0 }),
  cyl('cuff', 0.052, 0.06, [0, 0, 0.082], C.navy, { rotation: [90, 0, 0], segments: 8 }),
  cyl('cuff trim', 0.055, 0.014, [0, 0, 0.058], C.coral, { rotation: [90, 0, 0], segments: 8, colorVariance: 0 }),
];

// ------------------------------------------------------------------ who is on board
const SEATED = {
  a: { build: 'm', skin: SKIN[0], top: '#7f9c7a', trim: '#6c8868', bottom: '#465166', shoes: '#3c4048', hair: HAIR.dark, style: 'crop', outfit: 'hoodie', holds: 'phone',
    look: 'a young man in a sage hoodie, short dark hair, a phone in the right hand' },
  b: { build: 'f', skin: SKIN[1], top: '#9a6f8f', inner: C.cream, bottom: '#4a4f57', shoes: '#7a4a3a', hair: HAIR.black, style: 'bob', outfit: 'cardigan', holds: 'book', lash: true, jaw: 0.086,
    look: 'a woman with a black bob and a fringe, a mauve cardigan over a cream top, a book in the left hand' },
  c: { build: 'f', skin: SKIN[2], top: '#ece4d2', bottom: '#7a5a48', shoes: '#3c4048', hair: HAIR.auburn, style: 'bun', outfit: 'blouse', lash: true, jaw: 0.086,
    look: 'a woman with an auburn bun in a cream blouse and brown trousers' },
  d: { build: 'm', skin: SKIN[3], top: '#c79c52', collar: '#f1ece0', bottom: '#3a3f47', shoes: '#5a4030', hair: HAIR.black, style: 'curly', outfit: 'shirt',
    look: 'a man with big curly hair in an ochre shirt with a pale collar, deep skin' },
  e: { build: 'm', skin: SKIN[0], top: '#f1ece0', vest: '#8a4450', bottom: '#5b5348', shoes: '#4a3528', hair: HAIR.grey, style: 'grey', outfit: 'vest', glasses: true,
    look: 'an older man with thin grey hair and round glasses, a burgundy sweater vest over a white shirt' },
  f: { build: 'f', skin: SKIN[1], top: '#d59a9c', trim: '#f1ece0', bottom: '#56617a', shoes: '#f1ece0', hair: HAIR.brown, style: 'ponytail', outfit: 'tee', sleeve: 'short', headphones: true, lash: true, jaw: 0.086,
    look: 'a young woman with a brown ponytail in a dusty pink T-shirt, headphones round the neck' },
};
const KID = { build: 'f', skin: SKIN[1], top: '#8fb5dc', trim: '#f1ece0', bottom: '#4a5a6a', shoes: '#d9694c', hair: HAIR.dark, style: 'pigtails', outfit: 'tee', sleeve: 'short', headK: 1.34 };
// The passengers on their feet, walking on: the same six people as SEATED, letter for letter (passenger-standing-c is
// passenger-seated-c standing up), so nobody turns into someone else when they sit down (Mond 2026-11-24: "why does
// the person change model after sitting"). The hand is empty: the boarding pass is separate, and whatever they hold in
// their seat (a phone, a book) comes out once they sit.
const STANDING = SEATED;

const seatedModel = (k, v) => {
  const m = seated(v);
  return { id: `passenger-seated-${k}`, name: `Passenger Seated ${k.toUpperCase()}`, tags: ['person', 'passenger', 'seated', 'npc'], parts: m.parts,
    desc: `An adult passenger sitting in an economy seat, hands on the thighs: ${v.look}.`,
    origin: 'seat floor centre (drops straight into seat-base); faces +Z', sockets: m.sockets };
};
const kid = scaled(seated(KID), 0.72, [0, 0.43, -0.19]);
const crewSeat = crewSeated();

export const models = [
  ...Object.entries(SEATED).map(([k, v]) => seatedModel(k, v)),
  { id: 'passenger-child-seated', name: 'Passenger Child Seated', tags: ['person', 'passenger', 'child', 'seated', 'npc'], parts: kid.parts,
    desc: 'A child sitting in an economy seat (exit-row trouble): pigtails, a light blue T-shirt, legs dangling off the cushion.',
    origin: 'seat floor centre; faces +Z', sockets: kid.sockets },
  // the child of the exit row, on their feet: the same girl as passenger-child-seated, built at an adult's size so the
  // game's walk (its leg lengths and steps) fits her as it is, and drawn at 0.72 (build-models.js CHILD_K)
  { id: 'passenger-child-standing', name: 'Passenger Child Standing', tags: ['person', 'passenger', 'child', 'standing', 'npc'],
    parts: standing(KID, { mat: true, left: 'hang' }),
    desc: 'The exit-row child standing in the aisle (drawn at 0.72 of this size): pigtails, a light blue T-shirt, left arm bent forward. The arms are in arm- materials (the game swings them as she walks).',
    origin: 'floor centre; faces +Z', sockets: { hand: [0.165, 1.16, 0.25], head: [0, STAND_HEAD[1] + 0.11, STAND_HEAD[2]] } },
  ...Object.entries(STANDING).map(([k, v]) => ({
    id: `passenger-standing-${k}`, name: `Passenger Standing ${k.toUpperCase()}`, tags: ['person', 'passenger', 'standing', 'npc'], parts: standing(v, { mat: true, left: 'hang' }), // (both arms hang: the game bends the elbows, cabin-crew-web pax-life.js HANDS)
    desc: `An adult passenger standing in the aisle, left arm bent forward, hand empty (the boarding pass is separate): ${v.look}. The arms are in arm- materials (the game swings them as they walk).`,
    origin: 'floor centre; faces +Z', sockets: { hand: [0.165, 1.16, 0.25], head: [0, STAND_HEAD[1] + 0.11, STAND_HEAD[2]] },
  })),
  { id: 'ground-staff', name: 'Ground Staff', tags: ['person', 'crew', 'standing', 'npc'],
    parts: groundStaff({ build: 'm', skin: SKIN[1], top: '#4c5a6e', bottom: '#3a4558', shoes: C.black, sole: '#1d2026', hair: HAIR.dark, style: 'crop' }),
    desc: 'Ground staff at the door: amber hi-vis vest with grey reflective bands, ear defenders, left arm raised in a thumbs-up.',
    origin: 'floor centre; faces +Z', sockets: { head: [0, STAND_HEAD[1] + 0.11, STAND_HEAD[2]] } },
  { id: 'crew-seated', name: 'Crew Seated', tags: ['person', 'crew', 'seated', 'npc'], parts: crewSeat.parts,
    desc: 'A cabin crew member in the Fortal Airways uniform sitting in a jump seat: navy suit over a white shirt, coral scarf, cream badge, hair in a bun under a small navy cap.',
    origin: 'seat floor centre, hips at y 0.43 (lift it to the jump seat pad); faces +Z', sockets: { head: crewSeat.sockets.head, shoulderL: crewSeat.sockets.shoulderL, elbowL: crewSeat.sockets.elbowL, wristL: crewSeat.sockets.wristL } },
  { id: 'crew-body', name: 'Crew Body', tags: ['person', 'crew', 'player', 'avatar'], parts: crewBody(),
    desc: 'The body of another player: standing in the Fortal Airways uniform, with no head and no arms (head and hands are separate and follow the real ones).',
    origin: 'floor centre; faces +Z', sockets: { neck: [0, 1.4, 0] } },
  { id: 'crew-head', name: 'Crew Head', tags: ['person', 'crew', 'player', 'avatar'], parts: crewHead(),
    desc: 'The head of another player: hair in a bun under a small navy cap with a coral band.',
    origin: 'between the eyes (where the headset is); faces +Z', sockets: {} },
  { id: 'crew-hand', name: 'Crew Hand', tags: ['person', 'crew', 'player', 'avatar'], parts: crewHand(),
    desc: 'The hand of another player: a mitt with a navy cuff.',
    origin: 'the palm; fingers toward -Z, cuff toward +Z', sockets: {} },
];

// test composites: a seat (base + back + tray) with passenger a and the child next to it; everyone side by side
export const checks = {
  seated: (m) => {
    const seat = (dx) => [...shift(m['seat-base'].parts, [dx, 0, 0]), ...shift(m['seat-back'].parts, [dx, 0.4, -0.19]), ...shift(shift(m['seat-tray'].parts, m['seat-back'].sockets.tray), [dx, 0.4, -0.19])];
    return toSpec({ name: 'Check Seated', desc: 'temp', parts: [...seat(0), ...shift(m['passenger-seated-a'].parts, [0, 0, 0]), ...seat(0.52), ...shift(m['passenger-child-seated'].parts, [0.52, 0, 0])] });
  },
  seated3a: (m) => toSpec({ name: 'Check Seated ABC', desc: 'temp', parts: ['a', 'b', 'c'].flatMap((k, i) => shift(m['passenger-seated-' + k].parts, [(i - 1) * 0.56, 0, 0])) }),
  seated3b: (m) => toSpec({ name: 'Check Seated DEF', desc: 'temp', parts: ['d', 'e', 'f'].flatMap((k, i) => shift(m['passenger-seated-' + k].parts, [(i - 1) * 0.56, 0, 0])) }),
  standing: (m) => toSpec({ name: 'Check Standing', desc: 'temp', parts: [...shift(m['passenger-standing-a'].parts, [-0.62, 0, 0]), ...m['passenger-standing-b'].parts, ...shift(m['ground-staff'].parts, [0.62, 0, 0])] }),
  crew: (m) => toSpec({ name: 'Check Crew', desc: 'temp', parts: [...shift(m['crew-seated'].parts, [-0.6, 0, 0]), ...m['crew-body'].parts, ...shift(m['crew-head'].parts, [0, 1.58, 0]), ...shift(m['crew-hand'].parts, [0.3, 1.1, 0.2]), ...shift(m['passenger-child-seated'].parts, [0.62, 0, 0])] }),
};
