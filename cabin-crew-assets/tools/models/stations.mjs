// Group 3: stations and service areas.
import { C, box, cyl, cone, lathe, tube, ext, tor, GRIP_UP, shift } from '../lib.mjs';

const doorGrey = '#d6dade';

// ---- galley counter: front at z = +0.275
const GF = 0.235; // door plane centre
const galley = [
  box('carcass', [1.1, 1.0, 0.5], [0, 0.5, -0.025], C.alu),
  box('toe kick', [1.08, 0.06, 0.04], [0, 0.03, 0.21], C.mDark),
  box('worktop', [1.12, 0.04, 0.56], [0, 1.02, 0.005], C.mMid),
  box('worktop splash', [1.12, 0.12, 0.03], [0, 1.1, -0.26], C.mMid),
  // cart bays (left two): the drinks cart bay carries the coral band
  ...[-0.37, -0.01].flatMap((x, i) => [
    box(`bay door ${i + 1}`, [0.34, 0.86, 0.02], [x, 0.5, GF], doorGrey),
    box(`bay band ${i + 1}`, [0.34, 0.06, 0.012], [x, 0.7, GF + 0.012], i === 0 ? C.coral : C.navy, { colorVariance: 0 }),
    box(`bay door pull ${i + 1}`, [0.04, 0.14, 0.03], [x + 0.12, 0.45, GF + 0.02], C.mDark),
  ]),
  box('latch bar', [0.72, 0.045, 0.04], [-0.19, 0.85, 0.268], C.red),
  box('latch mount', [0.05, 0.08, 0.05], [-0.54, 0.85, 0.255], C.mDark),
  box('latch mount 2', [0.05, 0.08, 0.05], [0.16, 0.85, 0.255], C.mDark),
  // ovens and drawer bank (right column)
  ...[0.82, 0.53].flatMap((y, i) => [
    box(`oven ${i + 1}`, [0.34, 0.27, 0.025], [0.36, y, GF + 0.004], doorGrey),
    box(`oven window ${i + 1}`, [0.24, 0.12, 0.012], [0.36, y - 0.02, GF + 0.02], C.black),
    box(`oven handle ${i + 1}`, [0.26, 0.025, 0.03], [0.36, y + 0.095, GF + 0.03], C.mLight),
  ]),
  box('drawer', [0.34, 0.095, 0.025], [0.36, 0.115, GF + 0.004], doorGrey, { repeat: { count: [1, 3, 1], step: [0, 0.105, 0] } }),
  box('drawer pull', [0.12, 0.022, 0.03], [0.36, 0.13, GF + 0.022], C.mDark, { repeat: { count: [1, 3, 1], step: [0, 0.105, 0] } }),
  // coffee maker on the right of the worktop
  box('coffee maker body', [0.2, 0.28, 0.16], [0.33, 1.18, -0.17], C.mDark),
  box('coffee maker head', [0.2, 0.07, 0.24], [0.33, 1.285, -0.12], C.mDark, { taper: [1, 0.9] }),
  box('coffee maker plate', [0.2, 0.025, 0.22], [0.33, 1.052, -0.13], C.black),
  box('coffee maker light', [0.05, 0.025, 0.02], [0.33, 1.285, 0.0], C.green, { glow: 1.2 }),
  lathe('coffee jug', [[0, 0], [0.055, 0], [0.06, 0.06], [0.05, 0.11], [0.04, 0.12], [0, 0.12]], [0.33, 1.064, -0.06], C.glass, { colorVariance: 0 }),
  cyl('coffee in jug', 0.058, 0.06, [0.33, 1.1, -0.06], '#4a3426', { segments: 10, radiusTop: 0.06, radiusBottom: 0.056, radius: undefined }),
  // sink on the left of the worktop
  box('sink basin', [0.3, 0.012, 0.24], [-0.27, 1.044, -0.04], C.mDark),
  box('sink rim front', [0.34, 0.025, 0.025], [-0.27, 1.05, 0.093], C.mLight),
  box('sink rim back', [0.34, 0.025, 0.025], [-0.27, 1.05, -0.173], C.mLight),
  box('sink rim side', [0.025, 0.025, 0.24], [-0.427, 1.05, -0.04], C.mLight),
  box('sink rim side 2', [0.025, 0.025, 0.24], [-0.113, 1.05, -0.04], C.mLight),
  tube('tap', [[-0.27, 1.04, -0.22], [-0.27, 1.22, -0.22], [-0.27, 1.25, -0.17], [-0.27, 1.21, -0.1]], 0.016, C.mLight, { segments: 8 }),
  cyl('tap knob', 0.025, 0.03, [-0.2, 1.06, -0.22], C.mLight, { segments: 8 }),
];

// ---- galley upper lockers: origin bottom back edge centre, front at z = 0.4
const galleyUpper = [
  box('carcass', [1.1, 0.84, 0.38], [0, 0.42, 0.19], C.alu),
  box('header', [1.11, 0.08, 0.4], [0, 0.86, 0.2], C.navy),
  box('header stripe', [1.112, 0.02, 0.402], [0, 0.81, 0.2], C.coral, { colorVariance: 0 }),
  box('locker door', [0.34, 0.37, 0.02], [-0.36, 0.2, 0.385], doorGrey, { repeat: { count: [3, 2, 1], step: [0.36, 0.4, 0] } }),
  box('locker latch', [0.07, 0.035, 0.03], [-0.36, 0.34, 0.398], C.mDark, { repeat: { count: [3, 2, 1], step: [0.36, 0.4, 0] } }),
  box('bottom lip', [1.104, 0.034, 0.04], [0, 0.015, 0.38], C.mMid), // (2 mm proud of the carcass sides and bottom: flush, they flickered)
];

// ---- the galley split into the pieces a hand moves (the game builds the galley from these, not from 'galley')
const OVEN_Y = [0.82, 0.53];
const ovenDoorN = (i) => [`oven ${i}`, `oven window ${i}`, `oven handle ${i}`];
const galleyMoving = [...ovenDoorN(1), ...ovenDoorN(2), 'drawer', 'drawer pull', 'coffee jug', 'coffee in jug'];
const galleyShell = [
  ...galley.filter((p) => !galleyMoving.includes(p.name)),
  ...OVEN_Y.map((y, i) => box(`oven inside ${i + 1}`, [0.3, 0.23, 0.01], [0.36, y, GF - 0.01], '#2b2e33')), // seen when its door is down
  box('drawer slots', [0.34, 0.31, 0.01], [0.36, 0.22, GF - 0.01], '#2b2e33'),
];
const pick = (list, names) => list.filter((p) => names.includes(p.name));
// an oven door: origin on its hinge, the bottom edge on the door plane; it opens by turning on X (top out, +Z)
const ovenDoor = shift(pick(galley, ovenDoorN(1)), [-0.36, -(OVEN_Y[0] - 0.135), -GF]);
// a drawer: its front and pull, and the box behind that comes out with it; origin: the back of its front, in the middle
const one = (p) => { const q = structuredClone(p); delete q.repeat; return q; };
const galleyDrawer = shift([
  ...pick(galley, ['drawer', 'drawer pull']).map(one),
  box('drawer box', [0.32, 0.08, 0.3], [0.36, 0.11, GF - 0.152], C.mLight),
  box('drawer cups', [0.26, 0.05, 0.22], [0.36, 0.14, GF - 0.15], C.paper),
], [-0.36, -0.115, -GF]);
// an overhead locker door: origin on its hinge (the left edge, at the door's back, half way up); it opens by turning on Y
const lockerDoor = shift(pick(galleyUpper, ['locker door', 'locker latch']).map(one), [0.53, -0.2, -0.375]);
const galleyUpperShell = [
  ...galleyUpper.filter((p) => !['locker door', 'locker latch'].includes(p.name)),
  box('locker inside', [0.32, 0.35, 0.01], [-0.36, 0.2, 0.37], '#2b2e33', { repeat: { count: [3, 2, 1], step: [0.36, 0.4, 0] } }),
];
const coffeeJug = shift(pick(galley, ['coffee jug']), [-0.33, -1.064, 0.06]);

// ---- the service from scratch: what is loaded onto the cart in the galley (all origin base centre, front +Z)
const drinksPack = [
  box('basket floor', [0.3, 0.012, 0.2], [0, 0.006, 0], C.mMid),
  ...[[-1, 0], [1, 0]].map(([sx]) => box(`basket end ${sx}`, [0.012, 0.08, 0.2], [sx * 0.144, 0.04, 0], C.mMid)),
  ...[-1, 1].map((sz) => box(`basket side ${sz}`, [0.3, 0.06, 0.012], [0, 0.03, sz * 0.094], C.mMid)),
  box('basket handle', [0.3, 0.02, 0.02], [0, 0.2, 0], C.mDark),
  ...[-1, 1].map((sx) => box(`handle post ${sx}`, [0.016, 0.2, 0.016], [sx * 0.14, 0.1, 0], C.mDark)),
  ...[-0.09, -0.03].map((x, i) => cyl(`water ${i + 1}`, 0.028, 0.17, [x, 0.097, -0.04], C.glass, { segments: 8 })),
  ...[-0.09, -0.03].map((x, i) => cyl(`water cap ${i + 1}`, 0.014, 0.02, [x, 0.19, -0.04], C.navy, { segments: 6 })),
  ...[0.04, 0.1].map((x, i) => box(`juice ${i + 1}`, [0.05, 0.16, 0.05], [x, 0.092, 0.035], C.juice)),
  ...[0.04, 0.1].map((x, i) => box(`juice top ${i + 1}`, [0.05, 0.025, 0.02], [x, 0.18, 0.035], C.white, { taper: [1, 0.3] })),
];
const mealBox = [
  box('carrier', [0.26, 0.15, 0.2], [0, 0.075, 0], C.alu),
  box('carrier lid', [0.27, 0.02, 0.21], [0, 0.16, 0], C.mMid),
  box('carrier band', [0.262, 0.03, 0.202], [0, 0.1, 0], C.coral, { colorVariance: 0 }),
  box('carrier handle', [0.12, 0.022, 0.03], [0, 0.182, 0], C.mDark),
  box('carrier latch', [0.05, 0.04, 0.012], [0, 0.12, 0.105], C.mDark),
];
const meal = [
  box('meal dish', [0.15, 0.035, 0.11], [0, 0.0175, 0], C.white, { taper: [1, 0.9] }),
  box('meal foil', [0.152, 0.008, 0.112], [0, 0.038, 0], C.mLight),
  box('meal tab', [0.03, 0.004, 0.02], [0.06, 0.044, 0.04], C.coral, { colorVariance: 0 }),
];

// ---- ice bucket (held), origin at base
const iceBucket = [
  lathe('bucket', [[0, 0], [0.062, 0], [0.066, 0.012], [0.082, 0.15], [0.074, 0.15], [0, 0.14]], [0, 0, 0], C.mLight, { segments: 10 }),
  tor('rim', 0.082, 0.009, [0, 0.15, 0], C.alu, { rotation: [90, 0, 0], segments: 10, tubeSegments: 4 }),
  box('ear', [0.03, 0.03, 0.05], [0.087, 0.125, 0], C.mMid, { mirror: true }),
  ...[[0.03, 0.155, 0.02, 20], [-0.025, 0.16, 0.03, -15], [0.0, 0.158, -0.035, 35], [-0.04, 0.152, -0.02, 10], [0.04, 0.15, -0.035, -30], [0.0, 0.178, 0.0, 45]].map(([x, y, z, r], i) =>
    box('ice ' + (i + 1), [0.036, 0.034, 0.036], [x, y, z], C.glassL, { rotation: [r / 2, r, r / 3], colorVariance: 0 })),
  box('tong arm', [0.022, 0.12, 0.014], [0.04, 0.175, 0.012], C.alu, { rotation: [0, 0, -28] }),
  box('tong arm 2', [0.022, 0.12, 0.014], [0.052, 0.17, -0.012], C.alu, { rotation: [0, 0, -36] }),
  box('tong hinge', [0.03, 0.026, 0.042], [0.075, 0.222, 0], C.mDark, { rotation: [0, 0, -32] }),
];

// ---- lavatory block: front at z = 0.325, door x 0.02..0.58, handle at x 0.3, y 1.0
const LZ = 0.325;
const lavatory = [
  box('block', [1.2, 2.0, 0.65], [0, 1.0, 0], C.panel),
  box('cornice', [1.22, 0.1, 0.66], [0, 2.05, 0.0], C.trim),
  box('kick strip', [1.2, 0.08, 0.03], [0, 0.04, LZ - 0.01], C.mMid),
  box('wall inset', [0.5, 1.6, 0.02], [-0.3, 1.0, LZ], C.wall),
  box('waste flap', [0.26, 0.12, 0.03], [-0.3, 0.92, LZ + 0.012], C.mLight),
  box('waste flap pull', [0.12, 0.025, 0.03], [-0.3, 0.95, LZ + 0.03], C.mDark),
  box('door post', [0.04, 1.95, 0.045], [0.0, 0.975, LZ + 0.005], C.trim),
  box('door post 2', [0.04, 1.95, 0.045], [0.6, 0.975, LZ + 0.005], C.trim),
  box('door head', [0.64, 0.05, 0.045], [0.3, 1.95, LZ + 0.005], C.trim),
  box('door leaf', [0.275, 1.88, 0.03], [0.16, 0.99, LZ + 0.01], C.cream, { rotation: [0, -4, 0] }),
  box('door leaf 2', [0.275, 1.88, 0.03], [0.44, 0.99, LZ + 0.01], C.cream, { rotation: [0, 4, 0] }),
  cyl('fold hinge', 0.016, 1.84, [0.3, 0.99, LZ + 0.03], C.mLight, { segments: 8 }),
  box('handle plate', [0.13, 0.22, 0.02], [0.3, 1.02, LZ + 0.04], C.mDark),
  box('handle', [0.11, 0.045, 0.045], [0.3, 1.0, LZ + 0.065], C.mLight),
  box('slider frame', [0.13, 0.055, 0.025], [0.3, 1.2, LZ + 0.045], C.black),
  box('slider vacant', [0.055, 0.032, 0.012], [0.27, 1.2, LZ + 0.059], C.green, { material: 'lav-sign', glow: 0.8 }),
  // no-smoking pictogram on the upper door
  cyl('no smoking disc', 0.075, 0.012, [0.3, 1.6, LZ + 0.042], C.white, { rotation: [90, 0, 0], segments: 12 }),
  box('cigarette', [0.085, 0.022, 0.012], [0.3, 1.6, LZ + 0.05], C.mMid),
  box('cigarette tip', [0.02, 0.022, 0.012], [0.25, 1.6, LZ + 0.05], C.coral, { colorVariance: 0 }),
  tor('no smoking ring', 0.066, 0.011, [0.3, 1.6, LZ + 0.05], C.red, { segments: 12, tubeSegments: 4, colorVariance: 0 }),
  box('no smoking bar', [0.13, 0.018, 0.012], [0.3, 1.6, LZ + 0.058], C.red, { rotation: [0, 0, -45] }),
];

// ---- rear locker: wall cabinet, back at z = -0.15
const rearLocker = [
  // (back, top, bottom and lip sit between the sides, not flush with their outer faces: flush faces flicker)
  box('back', [0.46, 0.56, 0.02], [0, 0.3, -0.14], C.trim),
  box('side', [0.02, 0.6, 0.3], [0.24, 0.3, 0], C.panel, { mirror: true }),
  box('top', [0.46, 0.02, 0.3], [0, 0.59, 0], C.panel),
  box('bottom', [0.46, 0.025, 0.3], [0, 0.0125, 0], C.panel),
  box('shelf', [0.46, 0.02, 0.3], [0, 0.29, 0], C.panel),
  box('divider', [0.02, 0.28, 0.3], [0.08, 0.15, 0], C.panel),
  box('hole liner', [0.46, 0.25, 0.01], [0, 0.155, -0.128], '#a8a192'),
  box('locker door', [0.46, 0.27, 0.02], [0, 0.44, 0.14], C.wall),
  box('locker latch', [0.08, 0.035, 0.03], [0, 0.54, 0.155], C.mDark),
  box('front lip', [0.46, 0.04, 0.02], [0, 0.045, 0.141], C.trim),
];

// ---- jump seat: origin floor centre, wall plate back at z = -0.21
const jumpSeat = [
  box('wall plate', [0.45, 1.25, 0.03], [0, 0.625, -0.195], C.trim),
  box('seat frame', [0.42, 0.03, 0.36], [0, 0.415, 0.0], C.mDark),
  box('seat pad', [0.42, 0.08, 0.36], [0, 0.465, 0.01], C.navy, { taper: [0.96, 0.92] }),
  box('hinge bracket', [0.03, 0.14, 0.12], [0.2, 0.44, -0.13], C.mDark, { mirror: true }),
  box('back pad', [0.4, 0.42, 0.07], [0, 0.8, -0.145], C.navy, { taper: [0.94, 1] }),
  box('headrest', [0.3, 0.17, 0.08], [0, 1.12, -0.14], C.navyL, { taper: [0.92, 0.9] }),
  box('harness strap', [0.05, 0.52, 0.016], [0, 0.79, -0.107], '#6c7178', { rotation: [0, 0, 36], colorVariance: 0 }),
  box('harness strap 2', [0.05, 0.52, 0.016], [0, 0.79, -0.104], '#6c7178', { rotation: [0, 0, -36], colorVariance: 0 }),
  cyl('buckle', 0.045, 0.02, [0, 0.79, -0.092], C.mLight, { rotation: [90, 0, 0], segments: 10 }),
  cyl('buckle centre', 0.022, 0.012, [0, 0.79, -0.08], C.mDark, { rotation: [90, 0, 0], segments: 8 }),
  box('strap anchor', [0.05, 0.04, 0.03], [0.16, 1.0, -0.115], C.mDark, { mirror: true }),
];

// ---- small crew bits
const reviewCard = [
  box('card', [0.16, 0.22, 0.01], [0, 0.11, 0], C.paper),
  box('header', [0.15, 0.04, 0.012], [0, 0.165, 0.002], C.amber),
  ...[[0.12, 0.12], [0.1, 0.09], [0.12, 0.06], [0.07, 0.03]].map(([w, y], i) => box('line ' + (i + 1), [w, 0.014, 0.012], [(w - 0.12) / 2, y, 0.002], C.mDark)),
  box('clip', [0.07, 0.04, 0.026], [0, 0.205, 0], C.mDark),
  box('clip lever', [0.05, 0.02, 0.012], [0, 0.222, 0.016], C.mMid),
];
const handsetCradle = [
  box('plate', [0.12, 0.3, 0.02], [0, 0.15, -0.02], C.mDark),
  box('bed', [0.08, 0.19, 0.012], [0, 0.205, -0.006], C.black),
  box('hook', [0.04, 0.03, 0.05], [0, 0.285, 0.0], C.mMid),
  box('hook lip', [0.04, 0.03, 0.015], [0, 0.3, 0.02], C.mMid),
  box('key', [0.024, 0.018, 0.012], [-0.03, 0.03, -0.006], C.mLight, { repeat: { count: [3, 3, 1], step: [0.03, 0.025, 0] } }),
];
const handset = [
  box('handle', [0.04, 0.15, 0.03], [0, 0, -0.01], C.mDark),
  box('ear piece', [0.06, 0.055, 0.04], [0, 0.083, 0.005], C.mDark, { taper: [1, 0.85] }),
  box('mouth piece', [0.06, 0.055, 0.04], [0, -0.083, 0.005], C.mDark, { taper: [1, 0.85], rotation: [180, 0, 0] }),
  box('ear grille', [0.036, 0.03, 0.012], [0, 0.083, 0.024], C.black),
  box('mouth grille', [0.036, 0.03, 0.012], [0, -0.083, 0.024], C.black),
  box('talk button', [0.025, 0.035, 0.012], [0, 0.0, 0.008], C.mLight),
];

// ---- equipment rack: three shelves (top surfaces at 0.30, 0.86, 1.22). The bottom bay is tall: the extinguisher
// and the oxygen bottle (0.43 m) stand side by side there, split by a divider; one item on each upper shelf.
const RW = 0.52;
const SH = [0.3, 0.86, 1.22];
const SLOTS = [[-0.12, SH[0]], [0.12, SH[0]], [0, SH[1]], [0, SH[2]]];
const rack = [
  // (back plate and plinth fit between the uprights: flush with their outer faces they flickered)
  box('back plate', [RW - 0.06, 1.7, 0.02], [0, 0.85, -0.1], C.panel),
  box('upright', [0.03, 1.7, 0.22], [RW / 2 - 0.015, 0.85, 0], C.trim, { mirror: true }),
  box('plinth', [RW - 0.06, 0.08, 0.22], [0, 0.04, 0], C.mMid),
  box('header bar', [RW + 0.02, 0.124, 0.23], [0, 1.642, 0.005], C.navy), // (top 4 mm above the uprights and back plate)
  box('header stripe', [RW + 0.022, 0.02, 0.232], [0, 1.57, 0.005], C.coral, { colorVariance: 0 }),
  ...SH.flatMap((y, i) => [
    box(`shelf ${i + 1}`, [RW - 0.06, 0.025, 0.2], [0, y - 0.0125, 0], C.alu),
    box(`shelf ${i + 1} lip`, [RW - 0.06, 0.05, 0.02], [0, y + 0.015, 0.1], C.mMid),
  ]),
  box('bay divider', [0.02, 0.3, 0.16], [0, SH[0] + 0.15, -0.02], C.trim),
  box('bay strap', [RW - 0.06, 0.03, 0.015], [0, SH[0] + 0.3, 0.095], C.mDark),
];

// ---- status tags: origin at the hang loop (top centre)
const tick = [[-0.03, 0.0], [-0.018, 0.012], [-0.006, 0.0], [0.022, 0.028], [0.034, 0.016], [-0.006, -0.024]];
const tag = (col, glyph) => [
  box('tag', [0.1, 0.06, 0.01], [0, -0.04, 0], col),
  tor('loop', 0.01, 0.004, [0, -0.005, 0], C.mMid, { segments: 8, tubeSegments: 4, rotation: [0, 90, 0] }),
  ...glyph,
];

// ---- demo stand: pegs in two columns
const PEGS = [[-0.16, 1.45], [-0.16, 1.15], [-0.16, 0.85], [0.16, 1.45], [0.16, 1.15], [0.16, 0.85]];
const demoStand = [
  box('board', [0.6, 1.5, 0.04], [0, 0.95, 0], C.navy),
  box('board header', [0.6, 0.07, 0.046], [0, 1.665, 0], C.coral, { colorVariance: 0 }),
  box('leg', [0.04, 0.24, 0.035], [0.22, 0.12, 0], C.mDark, { mirror: true }),
  box('foot', [0.06, 0.03, 0.3], [0.22, 0.015, 0], C.mDark, { mirror: true }),
  ...PEGS.flatMap(([x, y], i) => [
    box(`spot ${i + 1}`, [0.22, 0.26, 0.012], [x, y - 0.09, 0.022], C.cream),
    cyl(`peg ${i + 1}`, 0.015, 0.08, [x, y, 0.06], C.mLight, { rotation: [90, 0, 0], segments: 6 }),
    cyl(`peg ${i + 1} knob`, 0.024, 0.02, [x, y, 0.1], C.mMid, { rotation: [90, 0, 0], segments: 6 }),
  ]),
];

export const models = [
  { id: 'galley', name: 'Galley', tags: ['galley', 'station', 'kitbash'], parts: galley,
    desc: 'The front galley counter seen from the cabin: two cart bays (the coral band marks the drinks cart bay), red latch bar at 0.85 m, two ovens, a drawer bank, a sink and a coffee maker on the worktop (1.04 m).',
    origin: 'floor centre; front faces +Z',
    sockets: { latch: [-0.19, 0.85, 0.29], bay: [-0.37, 0, 0.275], bay2: [-0.01, 0, 0.275], water: [-0.27, 1.19, -0.1], ice: [0.02, 1.04, 0.1], worktop: [0.02, 1.04, 0.0], coffee: [0.33, 1.064, -0.06] },
    note: 'bay = floor at the front of the drinks cart bay (cart end flush here, cart runs in along -Z)' },
  { id: 'galley-upper', name: 'Galley Upper', tags: ['galley', 'station', 'kitbash'], parts: galleyUpper,
    desc: 'Overhead galley lockers: six compartment doors with latches under a navy header. Hangs with its bottom at 1.35 m.',
    origin: 'bottom back edge centre; front faces +Z', sockets: {} },
  { id: 'galley-shell', name: 'Galley Shell', tags: ['galley', 'station', 'kitbash'], parts: galleyShell,
    desc: 'The galley without the parts a hand moves (oven doors, drawers, the coffee jug); dark insides behind the oven doors and drawers.',
    origin: 'floor centre; front faces +Z (as galley)',
    sockets: { latch: [-0.19, 0.85, 0.29], bay: [-0.37, 0, 0.275], bay2: [-0.01, 0, 0.275], water: [-0.27, 1.19, -0.1], ice: [0.02, 1.04, 0.1], worktop: [0.02, 1.04, 0.0], coffee: [0.33, 1.064, -0.06],
      oven1: [0.36, OVEN_Y[0] - 0.135, GF], oven2: [0.36, OVEN_Y[1] - 0.135, GF], drawer1: [0.36, 0.115, GF], drawer2: [0.36, 0.22, GF], drawer3: [0.36, 0.325, GF],
      tap: [-0.27, 1.21, -0.1], tapKnob: [-0.2, 1.06, -0.22], brew: [0.33, 1.285, 0.0] } },
  { id: 'galley-oven-door', name: 'Galley Oven Door', tags: ['galley', 'prop'], parts: ovenDoor,
    desc: 'One oven door with its window and handle. Origin on the hinge (bottom edge); turns on X to open (top comes out).',
    origin: 'hinge line centre at the bottom of the door', sockets: { handle: [0, 0.23, 0.03] } },
  { id: 'galley-drawer', name: 'Galley Drawer', tags: ['galley', 'prop'], parts: galleyDrawer,
    desc: 'One galley drawer: front, pull, and the box behind it (with a stack of cups). Slides out along +Z.',
    origin: 'back of the drawer front, middle', sockets: { pull: [0, 0.015, 0.025] } },
  { id: 'galley-locker-door', name: 'Galley Locker Door', tags: ['galley', 'prop'], parts: lockerDoor,
    desc: 'One overhead galley compartment door with its latch. Origin on the hinge (left edge, back face, half way up); turns on Y.',
    origin: 'hinge line, half way up', sockets: { latch: [0.17, 0.14, 0.025] } },
  { id: 'galley-upper-shell', name: 'Galley Upper Shell', tags: ['galley', 'station', 'kitbash'], parts: galleyUpperShell,
    desc: 'The overhead galley lockers without their doors (dark insides behind them).',
    origin: 'as galley-upper', sockets: { door1: [-0.53, 0.2, 0.375] } },
  { id: 'coffee-jug', name: 'Coffee Jug', tags: ['galley', 'held', 'coffee'], parts: coffeeJug,
    desc: 'The glass jug of the coffee maker, empty (the game draws the coffee in it).',
    origin: 'base centre', sockets: { top: [0, 0.12, 0] } },
  { id: 'drinks-pack', name: 'Drinks Pack', tags: ['galley', 'service', 'held', 'grab'], parts: drinksPack,
    desc: 'A wire basket of two water bottles and two juice cartons, kept in a galley locker and loaded onto the cart.',
    grip: { position: [0, 0.2, 0], rotation: GRIP_UP }, origin: 'base centre', sockets: { handle: [0, 0.2, 0] } },
  { id: 'meal-box', name: 'Meal Carrier', tags: ['galley', 'service', 'held', 'grab'], parts: mealBox,
    desc: 'An insulated carrier for the hot meals: into the oven to heat, then onto the cart.',
    grip: { position: [0, 0.182, 0], rotation: GRIP_UP }, origin: 'base centre', sockets: { handle: [0, 0.182, 0] } },
  { id: 'meal', name: 'Hot Meal', tags: ['service', 'held', 'grab'], parts: meal,
    desc: 'One hot meal in its dish under foil, handed to a passenger.',
    grip: { position: [0, 0.03, 0], rotation: GRIP_UP }, origin: 'base centre' },
  { id: 'ice-bucket', name: 'Ice Bucket', tags: ['galley', 'held', 'grab'], parts: iceBucket,
    desc: 'A steel ice bucket with ice cubes and tongs. 0.18 m across.',
    grip: { position: [0.095, 0.125, 0], rotation: GRIP_UP }, origin: 'base centre', sockets: { scoop: [0, 0.16, 0] } },
  { id: 'lavatory', name: 'Lavatory', tags: ['lavatory', 'station', 'kitbash'], parts: lavatory,
    desc: 'The lavatory block seen from the cabin: bifold door with a handle at x 0.3, y 1.0, occupied/vacant slider above it (green = vacant), no-smoking pictogram.',
    origin: 'floor centre; front faces +Z (door face at z 0.325)', recolour: { 'lav-sign': 'the slider block (green vacant / red occupied)' },
    sockets: { handle: [0.3, 1.0, 0.413], sign: [0.27, 1.2, 0.39], door: [0.3, 0, 0.34] } },
  { id: 'rear-locker', name: 'Rear Locker', tags: ['locker', 'station'], parts: rearLocker,
    desc: 'A small wall cabinet: a closed locker above, two open pigeonholes below (wide one for the blanket, narrow one for sick bags).',
    origin: 'bottom centre; back at z = -0.15, opening faces +Z', sockets: { blanket: [-0.08, 0.025, 0.0], sickbag: [0.165, 0.025, 0.0] } },
  { id: 'jump-seat', name: 'Jump Seat', tags: ['seat', 'crew', 'station'], parts: jumpSeat,
    desc: 'A fold-down crew seat on a wall plate: seat pad at 0.5 m, back pad, headrest, an X of harness straps with a round buckle.',
    origin: 'floor centre; wall plate back at z = -0.21; faces +Z', sockets: { sit: [0, 0.505, 0.02], buckle: [0, 0.79, -0.075] } },
  { id: 'review-card', name: 'Review Card', tags: ['card', 'crew', 'prop'], parts: reviewCard,
    desc: 'A laminated silent-review card on a clip: amber header, printed lines.',
    origin: 'bottom centre; front faces +Z', sockets: { clip: [0, 0.205, 0] } },
  { id: 'handset-cradle', name: 'Handset Cradle', tags: ['interphone', 'crew', 'prop'], parts: handsetCradle,
    desc: 'The interphone wall plate with a hook and a small keypad.',
    origin: 'bottom centre; back at z = -0.03', sockets: { handset: [0, 0.205, 0.025] } },
  { id: 'handset', name: 'Handset', tags: ['interphone', 'held', 'grab'], parts: handset,
    desc: 'The interphone handset, ear piece up, cups facing +Z.',
    grip: { position: [0, 0, -0.01], rotation: GRIP_UP }, origin: 'centre', sockets: { ear: [0, 0.083, 0.03], mouth: [0, -0.083, 0.03] } },
  { id: 'equipment-rack', name: 'Equipment Rack', tags: ['rack', 'crew', 'station'], parts: rack,
    desc: 'Open wall rack, 0.52 m wide: back plate, three shelves (tops at 0.30, 0.86, 1.22 m) with retaining lips, a tall bottom bay with a divider and a strap for the two tall bottles, a navy header bar.',
    origin: 'floor centre; back at z = -0.11; faces +Z',
    sockets: { ...Object.fromEntries(SH.map((y, i) => ['shelf' + (i + 1), [0, y, 0]])), ...Object.fromEntries(SLOTS.map(([x, y], i) => ['slot' + (i + 1), [x, y, 0]])) },
    note: 'slot1 and slot2 (bottom bay, side by side) for the extinguisher and the oxygen bottle; slot3 and slot4 one per upper shelf' },
  { id: 'status-tag-ok', name: 'Status Tag OK', tags: ['tag', 'prop'], parts: tag(C.green, [ext('tick', tick, 0.012, [0, -0.042, 0.006], C.white)]),
    desc: 'A green tag with a white tick, hangs on a checked item.', origin: 'hang loop (top centre)', sockets: {} },
  { id: 'status-tag-bad', name: 'Status Tag Bad', tags: ['tag', 'prop'], parts: tag(C.red, [box('cross', [0.05, 0.013, 0.012], [0, -0.04, 0.006], C.white, { rotation: [0, 0, 45] }), box('cross 2', [0.05, 0.013, 0.012], [0, -0.04, 0.006], C.white, { rotation: [0, 0, -45] })]),
    desc: 'A red tag with a white cross, hangs on a faulty item.', origin: 'hang loop (top centre)', sockets: {} },
  { id: 'demo-stand', name: 'Demo Stand', tags: ['demo', 'stand', 'station'], parts: demoStand,
    desc: 'A slim navy board at the head of the aisle with six pegs in two columns (x -0.16 and 0.16, y 1.45, 1.15, 0.85) for the safety demo props.',
    origin: 'floor centre; faces +Z', sockets: Object.fromEntries(PEGS.map(([x, y], i) => ['peg' + (i + 1), [x, y, 0.085]])),
    note: 'peg1-3 left column top to bottom, peg4-6 right column' },
];
