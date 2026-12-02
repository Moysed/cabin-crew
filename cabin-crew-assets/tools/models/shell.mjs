// Group 2: the cabin shell, one module per seat row (0.8 m along the cabin).
import { C, box, cyl, lathe, tube, ext, holePanel, ovalBezel, placeY, shift, toSpec } from '../lib.mjs';

// ---- side wall. Inner face at z = 0, back to z = -0.16; length along X.
// Shaped after a single-aisle airliner (A320 family: cabin 3.70 m wide, about 2.25 m high in the aisle [verify]):
// the dado slopes in toward the floor, the window belt stands nearly upright where the cabin is widest, the bins sit
// in the upper curve and the ceiling arches from the bin tops to the middle, with a lit cove along each bin row.
// Windows are rounded rectangles (about 25 x 35 cm), not portholes.
const WIN = { y: 1.13, a: 0.13, b: 0.175, e: 3.4 }; // window centre, half opening, superellipse power
const ZF = -0.075; // window belt face
// The ceiling half over one row, in this frame (z = toward the aisle, the cabin middle is z 1.95): its underside.
export const CEIL = [[0.7, 2.13], [0.95, 2.185], [1.25, 2.235], [1.6, 2.268], [1.98, 2.28]];
const ceilPanel = (name, pts, color, depth = 0.8, x = 0, drop = 0, top = 0.025) => {
  const shape = [...pts.map(([z, y]) => [z, y - drop]), ...pts.slice().reverse().map(([z, y]) => [z, y + top])];
  return ext(name, shape, depth, [x, 0, 0], color, { rotation: [0, -90, 0] });
};
// the seam strip sits inside the panels' ends and top (flush with the panel ends at the last row it flickered)
const SEAM = [[0.704, 2.131], ...CEIL.slice(1, -1), [1.976, 2.28]];
function wallParts(exit) {
  const p = [
    box('back skin', [0.8, 2.3, 0.02], [0, 1.15, -0.15], C.trim),
    box('kick strip', [0.8, 0.09, 0.05], [0, 0.045, -0.02], C.mMid),
    box('lower panel', [0.8, 0.6, 0.05], [0, 0.34, -0.06], C.panel, { rotation: [-8, 0, 0] }),
    box('air grille', [0.56, 0.05, 0.012], [0, 0.15, -0.012], '#8f8a7e', { rotation: [-8, 0, 0], colorVariance: 0 }),
    // (slats stand well proud of the grille: each one tilts with the panel, so at 4 mm some came within 2 mm and flickered)
    box('air grille slats', [0.54, 0.008, 0.01], [0, 0.135, -0.003], '#6f6b62', { rotation: [-8, 0, 0], colorVariance: 0, repeat: { count: [1, 3, 1], step: [0, 0.014, 0], frame: 'local' } }),
    box('armrest ledge', [0.8, 0.07, 0.14], [0, 0.655, -0.07], C.trim, { taper: [1, 0.8] }),
    holePanel('window belt', C.panel, [-0.4, 0.69, 0.4, 1.57], 0, WIN.y, WIN.a, WIN.b, ZF, -0.14, -0.13, 20, { e: WIN.e }),
    ovalBezel('window bezel', C.wall, 0, WIN.y, WIN.a, WIN.b, 0.04, -0.05, -0.08, ZF, 20, { e: WIN.e }),
    cyl('window glass', 0.165, 0.01, [0, WIN.y, -0.126], C.glass, { rotation: [90, 0, 0], scale: [1, 1, 1.3], segments: 16, colorVariance: 0, gradient: { color: C.glassL, axis: 'z', start: 0, end: 1 } }),
    box('dado rail', [0.8, 0.045, 0.05], [0, 1.57, -0.06], C.trim),
    box('upper panel', [0.8, 0.76, 0.05], [0, 1.95, -0.065], C.panel, { rotation: [5.6, 0, 0] }),
    // the ceiling half: a warm band by the cove, a cooler middle, a trim lip that hides the cove light
    ceilPanel('ceiling by the cove', CEIL.slice(0, 3), '#f6efdf'),
    ceilPanel('ceiling middle', CEIL.slice(2), '#efede6'),
    ceilPanel('ceiling seam', SEAM, '#d9d3c4', 0.012, 0.392, 0.006, 0.02), // the joint between two ceiling panels, across the aisle
    box('cove lip', [0.8, 0.05, 0.022], [0, 2.115, 0.705], C.trim),
    box('cove light', [0.8, 0.018, 0.05], [0, 2.075, 0.66], '#fff2cf', { colorVariance: 0 }),
  ];
  if (exit) {
    // overwing hatch (type III, about 51 x 91 cm [verify]): rounded exit-green outline round the window, red handle recess at the top
    const hw = 0.255, y0 = 0.7, y1 = 1.56, r = 0.08, z = -0.064;
    const pts = [];
    const corner = (cx, cy, a0) => { for (let k = 0; k <= 2; k++) { const t = ((a0 + k * 45) * Math.PI) / 180; pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t), z]); } };
    corner(hw - r, y0 + r, -90); corner(hw - r, y1 - r, 0); corner(-hw + r, y1 - r, 90); corner(-hw + r, y0 + r, 180);
    pts.push(pts[0], pts[1]);
    p.push(
      tube('hatch outline', pts, 0.02, C.exit, { segments: 4 }),
      box('hatch handle recess', [0.18, 0.08, 0.03], [0, 1.425, -0.07], C.red),
      box('hatch handle bar', [0.13, 0.026, 0.03], [0, 1.425, -0.047], C.mDark),
      box('hatch handle arrow', [0.03, 0.06, 0.02], [0, 1.34, -0.07], C.exit, { taper: [0.2, 1] }),
    );
  }
  return p;
}
const wallSockets = { window: [0, WIN.y, -0.126], shade: [0, WIN.y + 0.17, -0.1], bin: [0, 1.65, -0.066], ledge: [0, 0.69, -0.05] };

// ---- overhead bin. Origin at the lower back edge centre; opening faces +Z.
// back, shelf, top and rail fit between the two ends (x +-0.38), and the shelf between the back and the rail:
// flush with the ends' outer faces (and the back's) their faces shared a plane and flickered
const binParts = [
  box('bin back', [0.76, 0.4, 0.06], [0, 0.2, 0.03], C.trim),
  box('bin shelf', [0.76, 0.045, 0.7], [0, 0.0575, 0.41], C.panel),
  box('bin liner', [0.74, 0.02, 0.7], [0, 0.085, 0.42], '#a8a192'),
  box('bin top', [0.76, 0.04, 0.81], [0, 0.33, 0.4], C.panel, { rotation: [-7.1, 0, 0] }),
  ext('bin end', [[0, 0], [0.8, 0], [0.8, 0.4], [0, 0.3]], 0.02, [0.39, 0, 0], C.panel, { rotation: [0, -90, 0] }),
  ext('bin end (other side)', [[0, 0], [0.8, 0], [0.8, 0.4], [0, 0.3]], 0.02, [-0.39, 0, 0], C.panel, { rotation: [0, -90, 0] }),
  box('bin front rail', [0.76, 0.052, 0.042], [0, 0.055, 0.781], C.trim), // (2 mm proud of the ends' front edge)
  box('psu panel', [0.6, 0.03, 0.26], [0, 0.025, 0.52], C.pack),
  cyl('reading light ring', 0.042, 0.016, [0.12, 0.012, 0.5], C.mDark, { mirror: true }),
  cyl('reading light lens', 0.03, 0.016, [0.12, 0.004, 0.5], C.paper, { mirror: true }),
  cyl('air vent', 0.04, 0.02, [-0.24, 0.012, 0.5], C.alu),
  cyl('air vent nozzle', 0.016, 0.02, [-0.24, 0.0, 0.5], C.mDark),
];
const binSockets = { door: [0, 0.4, 0.82], bag: [0, 0.095, 0.42], call: [0.24, 0.01, 0.5], light1: [0.12, 0, 0.5], light2: [-0.12, 0, 0.5], vent: [-0.24, 0, 0.5], sign: [0, 0.035, 0.74] };

// bin door: curved, origin at the top edge (hinge), hangs down, closed.
const bow = (t) => 0.012 + 0.012 * Math.sin(Math.PI * t);
const doorProfile = [];
for (let k = 0; k <= 4; k++) doorProfile.push([bow(k / 4), -0.36 * (k / 4)]);
for (let k = 4; k >= 0; k--) doorProfile.push([bow(k / 4) - 0.028, -0.36 * (k / 4)]);
const doorParts = [
  ext('door', doorProfile, 0.78, [0, 0, 0], C.wall, { rotation: [0, -90, 0] }),
  box('door lower lip', [0.784, 0.036, 0.047], [0, -0.346, 0.0], C.trim), // (a few mm proud of the door panel, under it too)
  box('latch', [0.2, 0.05, 0.03], [0, -0.3, 0.02], C.mDark),
  box('latch bar', [0.14, 0.02, 0.02], [0, -0.3, 0.035], C.alu),
];

// ---- where the arched ceiling ends (the door areas have a flat ceiling at 2.3): one panel across the cabin that
// closes the space above the curve and above the last bins. Model frame: x across the cabin, faces +Z and -Z.
const endPts = (() => {
  const half = [[0, 1.92], [0.76, 2.05], ...CEIL.slice(0, -1)].map(([z, y]) => [1.95 - z, y]); // wall -> middle
  const left = half.map(([x, y]) => [-x, y]), right = half.slice().reverse();
  return [...left, [0, 2.28], ...right, [1.96, 2.335], [-1.96, 2.335]];
})();

// ---- a hanging EXIT sign: green, lit, white block letters on both faces
function exitLetters(z) { // read from the side the face looks to: the -Z face is drawn mirrored
  const f = z < 0 ? -1 : 1;
  const s = 0.011, h = 0.056, y = -0.07, q = { glow: 1.4, colorVariance: 0 };
  const L = (x, w, hh, dy = 0, rot) => box('letter', [w, hh, 0.006], [f * x, y + dy, z], C.white, { ...q, ...(rot ? { rotation: [0, 0, f * rot] } : {}) });
  const ex = (x) => [L(x - 0.014, s, h), L(x, 0.038, s, h / 2 - s / 2), L(x - 0.002, 0.032, s, 0), L(x, 0.038, s, -h / 2 + s / 2)];
  const xx = (x) => [L(x, s, h * 1.12, 0, 34), L(x, s, h * 1.12, 0, -34)];
  const ii = (x) => [L(x, s, h)];
  const tt = (x) => [L(x, 0.04, s, h / 2 - s / 2), L(x, s, h)];
  return [...ex(-0.072), ...xx(-0.018), ...ii(0.024), ...tt(0.062)];
}
const exitSign = [
  cyl('hanger rod', 0.009, 0.03, [0.09, -0.015, 0], C.mMid, { mirror: true, segments: 8 }),
  box('sign case', [0.25, 0.1, 0.045], [0, -0.07, 0], C.mDark),
  box('sign face', [0.235, 0.086, 0.051], [0, -0.07, 0], C.exit, { glow: 0.9 }), // (3 mm proud of the case; 1 mm flickered)
  ...exitLetters(0.0255), ...exitLetters(-0.0255),
];

export const models = [
  { id: 'wall-module', name: 'Wall Module', tags: ['wall', 'shell', 'kitbash'], parts: wallParts(false),
    desc: 'One seat row of cabin side wall (0.8 m) seen from the aisle: lower panel, armrest ledge, rounded window with a deep reveal, upper panel leaning in. Inner face at z = 0.',
    origin: 'floor, centre of the row; inner face at z = 0, wall goes back to z = -0.16; tile along X every 0.8 m', sockets: wallSockets },
  { id: 'wall-module-exit', name: 'Wall Module Exit', tags: ['wall', 'shell', 'exit', 'kitbash'], parts: wallParts(true),
    desc: 'The exit-row wall module: an overwing hatch outlined in exit green round the window, with a red handle recess.',
    origin: 'as wall-module', sockets: { ...wallSockets, hatchHandle: [0, 1.425, -0.032] } },
  { id: 'window-shade', name: 'Window Shade', tags: ['window', 'shade', 'prop'],
    parts: [box('shade', [0.27, 0.35, 0.02], [0, -0.175, 0], C.cream), box('shade pull', [0.11, 0.03, 0.03], [0, -0.325, 0.012], C.trim), box('shade rib', [0.27, 0.02, 0.025], [0, -0.06, 0.004], '#ddd6c4', { repeat: { count: [1, 2, 1], step: [0, -0.1, 0] } })],
    desc: 'The pull-down window shade, drawn closed. Origin at its top edge; slide along -Y to close, +Y to open.',
    origin: 'top edge centre (wall-module socket shade); open = move up 0.34', sockets: { pull: [0, -0.32, 0.03] } },
  { id: 'bin-module', name: 'Bin Module', tags: ['bin', 'overhead', 'shell', 'kitbash'], parts: binParts,
    desc: 'One seat row of overhead bin, open at the front: body, sloped top, underside with two reading lights and an air vent.',
    origin: 'lower back edge centre (wall-module socket bin); opening faces +Z', sockets: binSockets },
  { id: 'bin-door', name: 'Bin Door', tags: ['bin', 'door', 'shell'], parts: doorParts,
    desc: 'The curved overhead bin door with a latch, drawn closed. Origin at its top edge (the hinge).',
    origin: 'top edge = hinge (bin-module socket door); rotate about local X (negative = swing up and open)', sockets: { latch: [0, -0.3, 0.045] } },
  { id: 'call-light', name: 'Call Light', tags: ['light', 'shell'],
    parts: [cyl('mount ring', 0.034, 0.01, [0, -0.005, 0], C.alu, { segments: 8 }), lathe('dome', [[0, -0.034], [0.02, -0.029], [0.03, -0.017], [0.03, -0.008], [0, -0.008]], [0, 0, 0], '#e8eef3', { material: 'call-light', colorVariance: 0, segments: 8 })],
    desc: 'A small call-light dome that hangs under the bin. The game recolours the dome (material call-light).',
    origin: 'top centre (mount); the dome hangs down -Y', recolour: { 'call-light': 'the dome' }, sockets: {} },
  { id: 'seatbelt-sign', name: 'Seatbelt Sign', tags: ['sign', 'shell'],
    parts: [
      cyl('hanger rod', 0.011, 0.07, [0.17, -0.035, 0], C.mMid, { mirror: true, segments: 8 }),
      box('sign box', [0.5, 0.16, 0.05], [0, -0.15, 0], C.black),
      box('sign rim', [0.48, 0.14, 0.056], [0, -0.15, 0], C.mDark), // (3 mm proud of the box; 1 mm flickered)
      ...[1, -1].flatMap((s) => [
        box('belt strap left', [0.12, 0.035, 0.012], [-0.1, -0.15, 0.026 * s], C.white, { glow: 1.3 }),
        box('belt strap right', [0.12, 0.035, 0.012], [0.1, -0.15, 0.026 * s], C.white, { glow: 1.3 }),
        box('buckle', [0.075, 0.07, 0.014], [0, -0.15, 0.027 * s], C.white, { glow: 1.3 }),
        box('buckle slot', [0.042, 0.024, 0.012], [0, -0.15, 0.033 * s], C.black),
      ]),
    ],
    desc: 'The hanging fasten-seatbelt sign: dark box, a lit belt-and-buckle pictogram on both faces, two hanger rods.',
    origin: 'top of the hanger rods (bin-module socket sign or the ceiling)', sockets: {} },
  { id: 'ceiling-end', name: 'Ceiling End', tags: ['ceiling', 'shell'], parts: [ext('end panel', endPts, 0.03, [0, 0, 0], C.wall)],
    desc: 'The panel where the arched cabin ceiling meets the flat ceiling of a door area: closes the space above the arch and above the last bins.',
    origin: 'floor, cabin middle, at the end of the bin rows; spans the cabin width (3.9 m)', sockets: {} },
  { id: 'exit-sign', name: 'Exit Sign', tags: ['sign', 'exit', 'shell'], parts: exitSign,
    desc: 'A hanging EXIT sign: dark case, lit green face, white block letters on both faces.',
    origin: 'top of the hanger rods (on the ceiling); faces +Z and -Z', sockets: {} },
  { id: 'floor-light', name: 'Floor Light', tags: ['light', 'floor', 'shell'],
    parts: [box('housing', [0.12, 0.014, 0.3], [0, 0.007, 0], C.mDark), box('lens', [0.07, 0.012, 0.26], [0, 0.014, 0], '#f3ead2', { glow: 1.5, colorVariance: 0 })],
    desc: 'One strip of aisle floor path lighting, long axis along Z.',
    origin: 'floor centre; long axis Z', sockets: {} },
];

// test composite: one seat row with wall, bin, door, shade and three seats
export const checks = {
  row: (m) => {
    const seat = (z, who) => [...(who ? m['passenger-seated-' + who].parts : []), ...m['seat-base'].parts.map((p) => ({ ...p })), ...shift(m['seat-back'].parts, [0, 0.4, -0.19]), ...shift(shift(m['seat-tray'].parts, m['seat-back'].sockets.tray), [0, 0.4, -0.19])].flatMap((p) => placeY([p], 90, [0, 0, z]));
    const wall = placeY(m['wall-module'].parts, 0, [0, 0, 0]);
    const bin = shift(m['bin-module'].parts, [0, 1.65, -0.066]);
    const door = shift(m['bin-door'].parts, [0, 2.05, 0.754]);
    const shade = shift(m['window-shade'].parts, [0.0, WIN.y + 0.17, -0.1]);
    return toSpec({ name: 'Check Row', desc: 'temp', parts: [...wall, ...shade, ...bin, ...door, ...seat(0.35, 'a'), ...seat(0.83, 'b'), ...seat(1.31, 'd')].map((p) => p) , sockets: {} });
  },
};
