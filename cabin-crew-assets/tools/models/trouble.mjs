// Group 5: passenger trouble.
import { C, box, cyl, lathe, tube, ext, tor, ribbon, rotV, add, GRIP_UP, GRIP_BAR } from '../lib.mjs';

const strap = '#8b8f96'; // seat belt webbing, as on the approved seat
const bagBlue = '#5b6f8c', bagRib = '#4f6280';
const fireRed = C.red, fireRedD = '#b83b30';
const FLAME = [[0, -0.05], [0.03, -0.04], [0.04, -0.015], [0.035, 0.015], [0.026, 0.034], [0.022, 0.06], [0.009, 0.03], [0, 0.076], [-0.011, 0.03], [-0.022, 0.05], [-0.031, 0.02], [-0.04, -0.012], [-0.032, -0.038]];
const FLAME_IN = [[0, -0.036], [0.02, -0.026], [0.024, 0.0], [0.013, 0.02], [0.006, 0.008], [0, 0.036], [-0.008, 0.008], [-0.016, 0.016], [-0.022, -0.008], [-0.018, -0.028]];

// ---- slide: lies level outside the door, like a slide-raft, out along -Z. The cabin floor is the real floor in
// mixed reality, so nothing may go below y = 0. Path points are [y, z] of the side tubes' centre line.
const P0 = [0.17, -0.2], P1 = [0.17, -1.7], P2 = [0.26, -3.05];
const N = 9;
const path = [], tang = [];
for (let i = 0; i < N; i++) {
  const t = i / (N - 1), u = 1 - t;
  path.push([u * u * P0[0] + 2 * u * t * P1[0] + t * t * P2[0], u * u * P0[1] + 2 * u * t * P1[1] + t * t * P2[1]]);
  const d = [2 * u * (P1[0] - P0[0]) + 2 * t * (P2[0] - P1[0]), 2 * u * (P1[1] - P0[1]) + 2 * t * (P2[1] - P1[1])];
  const l = Math.hypot(...d);
  tang.push([0, d[0] / l, d[1] / l]);
}
const SX = 0.35, SR = 0.15;
const slideTube = '#c3c8ce', slideFloor = '#9aa0a8';
const slide = [
  box('girt bar', [0.8, 0.05, 0.08], [0, 0.03, -0.03], C.mDark),
  cyl('head tube', 0.17, 1.0, [0, P0[0], P0[1]], slideTube, { rotation: [0, 0, 90], segments: 10 }),
  tube('side tube', path.map(([y, z]) => [SX, y, z]), SR, slideTube, { segments: 10 }),
  tube('side tube (other side)', path.map(([y, z]) => [-SX, y, z]), SR, slideTube, { segments: 10 }),
  cyl('toe tube', 0.17, 1.0, [0, P2[0], P2[1]], slideTube, { rotation: [0, 0, 90], segments: 10 }),
  ribbon('sliding floor', slideFloor, path.map(([y, z], i) => add([0, y, z], [0, -tang[i][2] * -0.07, tang[i][1] * -0.07]).map((v, k) => (k === 1 ? v : v))), [1, 0, 0], tang.map(([, ty, tz]) => [0, -tz, ty]), 0.72, 0.05),
  // amber stripes: rings round the side tubes and a band on the head tube
  ...[2, 4, 6].flatMap((i) => [SX, -SX].map((x) => cyl('stripe', SR + 0.012, 0.12, [x, path[i][0], path[i][1]], C.amber, { rotation: [(Math.atan2(tang[i][2], tang[i][1]) * 180) / Math.PI, 0, 0], segments: 10, colorVariance: 0 }))),
  cyl('head stripe', 0.178, 0.12, [0, P0[0], P0[1]], C.amber, { rotation: [0, 0, 90], segments: 10, colorVariance: 0 }),
  cyl('toe stripe', 0.178, 0.12, [0, P2[0], P2[1]], C.amber, { rotation: [0, 0, 90], segments: 10, colorVariance: 0 }),
];

// ---- flame: four teardrop tongues side by side, each poking out of the others
const tongue = (name, r, h, pos, color, glow) => lathe(name, [[0, 0], [r * 0.7, h * 0.06], [r, h * 0.26], [r * 0.78, h * 0.5], [r * 0.36, h * 0.78], [0, h]], pos, color, { segments: 6, glow, colorVariance: 0 });
const flame = [
  tongue('tongue big', 0.062, 0.3, [0, 0, -0.01], C.red, 1.2),
  tongue('tongue back', 0.04, 0.17, [-0.02, 0, -0.065], C.red, 1.2),
  tongue('tongue orange', 0.046, 0.22, [0.048, 0, 0.036], C.juice, 1.6),
  tongue('tongue amber', 0.036, 0.15, [-0.042, 0, 0.044], C.amber, 2),
];

// ---- belt-open: two loose ends lying on a lap, buckle open. Origin = the lap point.
const beltEnd = (s) => [
  box('belt rising', [0.105, 0.014, 0.046], [s * 0.125, -0.045, 0], strap, { rotation: [0, 0, -61 * s], colorVariance: 0 }),
  box('belt lying', [0.08, 0.014, 0.046], [s * 0.065, 0.0, 0.005], strap, { rotation: [0, 6 * s, 0], colorVariance: 0 }),
];
const beltOpen = [
  ...beltEnd(-1), ...beltEnd(1),
  box('tongue', [0.05, 0.01, 0.036], [-0.015, 0.0, 0.008], C.mLight),
  box('buckle body', [0.07, 0.026, 0.056], [0.03, 0.008, 0.006], C.mLight),
  box('buckle flap', [0.055, 0.012, 0.046], [0.012, 0.035, 0.006], C.alu, { rotation: [0, 0, -55] }),
  box('buckle slot', [0.03, 0.012, 0.03], [0.045, 0.02, 0.006], C.mDark),
];

export const models = [
  { id: 'boarding-pass', name: 'Boarding Pass', tags: ['card', 'paper', 'held', 'grab'],
    parts: [
      box('card', [0.15, 0.09, 0.006], [0, 0, 0], C.paper),
      box('header band', [0.146, 0.024, 0.01], [-0.002, 0.03, 0], C.navy, { colorVariance: 0 }),
      box('stub', [0.034, 0.086, 0.01], [0.056, -0.002, 0], C.coral),
      box('stub line', [0.022, 0.008, 0.012], [0.056, 0.012, 0], C.paper),
      box('stub line 2', [0.022, 0.008, 0.012], [0.056, -0.008, 0], C.paper),
      ...[[0.08, 0.004], [0.06, -0.012], [0.09, -0.028]].map(([w, y], i) => box('printed line ' + (i + 1), [w, 0.008, 0.01], [-0.066 + w / 2, y, 0], C.mDark)),
    ],
    desc: 'A paper boarding pass: navy header band, coral tear-off stub, printed lines. Lies in the XY plane, front +Z.',
    grip: { position: [-0.05, -0.01, 0], rotation: GRIP_UP }, origin: 'centre', sockets: {} },
  { id: 'big-bag', name: 'Big Bag', tags: ['luggage', 'suitcase', 'held', 'grab'],
    parts: [
      box('shell', [0.4, 0.47, 0.28], [0, 0.285, 0], bagBlue, { taper: [0.98, 0.97] }),
      box('rib', [0.035, 0.4, 0.29], [-0.12, 0.285, 0], bagRib, { repeat: { count: 3, step: [0.12, 0, 0] } }),
      box('seam', [0.405, 0.475, 0.022], [0, 0.285, 0], C.mDark),
      box('bumper low', [0.06, 0.06, 0.29], [0.175, 0.075, 0], C.mDark, { mirror: true }),
      box('bumper high', [0.06, 0.06, 0.29], [0.17, 0.49, 0], C.mDark, { mirror: true }),
      box('wheel housing', [0.07, 0.04, 0.08], [0.15, 0.045, -0.1], C.black, { mirror: true }),
      cyl('wheel', 0.03, 0.03, [0.15, 0.03, -0.11], C.black, { mirror: true, rotation: [0, 0, 90], segments: 8 }),
      box('foot', [0.05, 0.03, 0.05], [0.15, 0.03, 0.1], C.black, { mirror: true }),
      cyl('handle rod', 0.012, 0.05, [0.09, 0.525, -0.1], C.mMid, { mirror: true, segments: 6 }),
      box('handle bar', [0.24, 0.032, 0.04], [0, 0.545, -0.1], C.mDark),
    ],
    desc: 'A hard-shell suitcase too big for the bin: ribs, corner bumpers, two wheels, telescopic handle (retracted).',
    grip: { position: [0, 0.545, -0.1], rotation: GRIP_BAR }, origin: 'floor centre; front faces +Z', sockets: { tag: [0.09, 0.535, -0.1] } },
  { id: 'bag-tag', name: 'Bag Tag', tags: ['tag', 'paper', 'luggage'],
    parts: [
      tor('loop', 0.018, 0.006, [0, -0.02, 0], C.amber, { segments: 8, tubeSegments: 4, colorVariance: 0, scale: [1, 1, 0.7] }),
      box('tag', [0.06, 0.1, 0.008], [0, -0.09, 0], C.amber),
      box('tag band', [0.06, 0.016, 0.01], [0, -0.05, 0], C.navy, { colorVariance: 0 }),
      box('bar', [0.005, 0.035, 0.01], [-0.02, -0.105, 0], C.black, { repeat: { count: 6, step: [0.008, 0, 0] } }),
      box('code line', [0.04, 0.008, 0.01], [0, -0.13, 0], C.black),
    ],
    desc: 'A looped amber paper bag tag with a bar code.', origin: 'top of the loop (hang point)', sockets: {} },
  { id: 'blanket', name: 'Blanket', tags: ['blanket', 'soft', 'held', 'grab'],
    parts: [
      box('folded body', [0.3, 0.07, 0.19], [0, 0.035, -0.015], C.navy),
      cyl('front fold', 0.035, 0.3, [0, 0.035, 0.075], C.navyL, { rotation: [0, 0, 90], segments: 8 }),
      box('fold line', [0.304, 0.008, 0.194], [0, 0.023, -0.015], C.navyD, { colorVariance: 0 }),
      box('fold line 2', [0.304, 0.008, 0.194], [0, 0.047, -0.015], C.navyD, { colorVariance: 0 }),
      box('edge band', [0.3, 0.014, 0.04], [0, 0.071, -0.085], C.coral, { colorVariance: 0 }),
      box('edge band side', [0.04, 0.014, 0.19], [0.13, 0.071, -0.015], C.coral, { colorVariance: 0 }),
    ],
    desc: 'A folded navy cabin blanket with a coral edge band.', grip: { position: [0, 0.035, 0], rotation: GRIP_BAR }, origin: 'base centre', sockets: {} },
  { id: 'sick-bag', name: 'Sick Bag', tags: ['bag', 'paper', 'held', 'grab'],
    parts: [
      box('bag', [0.12, 0.15, 0.06], [0, 0.075, 0], C.paper, { taper: [1, 0.8] }),
      box('fold', [0.124, 0.045, 0.04], [0, 0.163, 0.006], '#e6e1d3', { rotation: [-18, 0, 0] }),
      box('band', [0.122, 0.024, 0.062], [0, 0.105, 0], C.coral, { taper: [1, 0.95], colorVariance: 0 }),
    ],
    desc: 'A white paper sick bag with a folded top and a coral band.', grip: { position: [0, 0.16, 0], rotation: GRIP_UP }, origin: 'base centre', sockets: {} },
  { id: 'belt-open', name: 'Belt Open', tags: ['belt', 'seat', 'prop'], parts: beltOpen,
    desc: 'Two loose seat belt ends lying open on a lap: the tongue on the left, the buckle on the right with its flap up.',
    origin: 'the lap point between the ends (put it on a seated passenger socket lap)', sockets: {} },
  { id: 'laptop', name: 'Laptop', tags: ['laptop', 'device', 'held', 'grab'],
    parts: [
      box('base', [0.3, 0.018, 0.21], [0, 0.009, 0], C.alu),
      box('keyboard', [0.26, 0.012, 0.1], [0, 0.016, -0.025], C.mDark),
      box('touchpad', [0.08, 0.01, 0.05], [0, 0.016, 0.065], C.mMid),
      box('lid', [0.3, 0.2, 0.012], add([0, 0.018, -0.105], rotV([0, 0.1, -0.006], [-15, 0, 0])), C.alu, { rotation: [-15, 0, 0] }),
      box('screen', [0.27, 0.17, 0.006], add([0, 0.018, -0.105], rotV([0, 0.105, 0.002], [-15, 0, 0])), '#9fd0f0', { rotation: [-15, 0, 0], glow: 0.6, colorVariance: 0 }),
    ],
    desc: 'An open laptop, screen lit pale blue. Hinge at the back, screen faces +Z.', grip: { position: [0, 0.01, 0.0], rotation: GRIP_BAR }, origin: 'base centre', sockets: {} },
  { id: 'aisle-bag', name: 'Aisle Bag', tags: ['luggage', 'bag', 'soft', 'held', 'grab'],
    parts: [
      box('body', [0.36, 0.2, 0.2], [0, 0.11, 0], '#7b6a58', { taper: [0.9, 0.85] }),
      box('bottom', [0.362, 0.03, 0.202], [0, 0.015, 0], '#5e5144'),
      box('pocket', [0.24, 0.1, 0.03], [0, 0.085, 0.1], '#6e5f4f', { taper: [1, 0.9] }),
      box('zip', [0.3, 0.012, 0.028], [0, 0.21, 0], C.mDark),
      tube('handle', [[-0.08, 0.2, 0.05], [-0.06, 0.27, 0.05], [0.06, 0.27, 0.05], [0.08, 0.2, 0.05]], 0.011, '#5e5144', { segments: 6 }),
      tube('handle back', [[-0.08, 0.2, -0.05], [-0.06, 0.27, -0.05], [0.06, 0.27, -0.05], [0.08, 0.2, -0.05]], 0.011, '#5e5144', { segments: 6 }),
    ],
    desc: 'A soft cabin bag left in the aisle, two carry handles.', grip: { position: [0, 0.27, 0], rotation: GRIP_BAR }, origin: 'floor centre', sockets: {} },
  { id: 'fire-device', name: 'Fire Device', tags: ['device', 'fire', 'held', 'grab'],
    parts: [
      box('body', [0.14, 0.02, 0.07], [0, 0.01, 0], '#4a515b', { segments: [6, 1, 3], paint: [{ color: C.black, sphere: { center: [0.07, 0.02, 0.035], radius: 0.045 } }] }),
      box('blister', [0.05, 0.008, 0.04], [0.048, 0.02, 0.016], C.black, { rotation: [0, 12, 0] }),
      box('ember', [0.026, 0.008, 0.022], [0.058, 0.025, 0.022], C.red, { glow: 1.6 }),
      box('crack', [0.03, 0.006, 0.008], [0.036, 0.025, 0.008], C.amber, { glow: 1.4, rotation: [0, 30, 0] }),
      box('port', [0.012, 0.008, 0.03], [-0.068, 0.01, 0], C.black),
    ],
    desc: 'A power bank lying flat, scorched and glowing at one corner. 0.14 x 0.02 x 0.07.', grip: { position: [-0.02, 0.01, 0], rotation: GRIP_BAR }, origin: 'base centre', sockets: { hot: [0.06, 0.02, 0.025] } },
  { id: 'containment-bag', name: 'Containment Bag', tags: ['bag', 'fire', 'emergency'],
    parts: [
      box('body', [0.28, 0.17, 0.24], [0, 0.085, 0], fireRed, { taper: [0.94, 0.9], colorVariance: 0.012 }),
      box('flap top', [0.29, 0.03, 0.25], [0, 0.18, 0], fireRedD, { taper: [0.97, 0.95] }),
      box('flap front', [0.29, 0.07, 0.02], [0, 0.145, 0.122], fireRedD),
      box('seal', [0.2, 0.024, 0.014], [0, 0.132, 0.136], C.black),
      ext('flame', FLAME, 0.012, [0, 0.07, 0.115], C.paper, { scale: [1.1, 1.0, 1] }),
      ext('flame core', FLAME_IN, 0.012, [0, 0.064, 0.121], C.amber),
      tube('loop', [[-0.06, 0.19, 0], [-0.04, 0.23, 0], [0.04, 0.23, 0], [0.06, 0.19, 0]], 0.012, C.black, { segments: 6 }),
    ],
    desc: 'The fire containment bag standing closed and full, flap sealed, flame pictogram.', origin: 'floor centre; front faces +Z', grip: { position: [0, 0.23, 0], rotation: GRIP_BAR }, sockets: {} },
  { id: 'slide', name: 'Slide', tags: ['slide', 'escape', 'inflatable'], parts: slide,
    desc: 'The inflated escape slide: two fat side tubes, head and toe tubes, a sliding floor between them, grey with amber stripes. Lies level on the floor outside the door sill, out along -Z, with the toe turned up a little. Nothing goes below y = 0.',
    origin: 'door sill, floor level, centre; the slide runs out along -Z', sockets: { sill: [0, 0, 0], foot: [0, 0, -3.2] } },
  { id: 'flame', name: 'Flame', tags: ['fire', 'flame', 'effect'], parts: flame,
    desc: 'A small fire: four chunky tongues of flame, red outside, orange and amber in front. Stands on what is burning.',
    origin: 'base centre; the bright tongues face +Z', sockets: {} },
];
