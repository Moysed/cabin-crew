// Group 2: the cabin shell, one module per seat row (0.8 m along the cabin).
import { C, box, cyl, lathe, tube, ext, holePanel, ovalBezel, placeY, shift, toSpec } from '../lib.mjs';

// ---- side wall. Inner face at z = 0, back to z = -0.16; length along X.
const WIN = { y: 1.13, a: 0.16, b: 0.2 }; // window centre and half opening
const ZF = -0.075; // window belt face
function wallParts(exit) {
  const p = [
    box('back skin', [0.8, 2.3, 0.02], [0, 1.15, -0.15], C.trim),
    box('kick strip', [0.8, 0.09, 0.05], [0, 0.045, -0.085], C.mMid),
    box('lower panel', [0.8, 0.54, 0.06], [0, 0.36, -0.1], C.panel),
    box('armrest ledge', [0.8, 0.07, 0.14], [0, 0.655, -0.07], C.trim, { taper: [1, 0.8] }),
    holePanel('window belt', C.panel, [-0.4, 0.69, 0.4, 1.57], 0, WIN.y, WIN.a, WIN.b, ZF, -0.14, -0.13, 16),
    ovalBezel('window bezel', C.wall, 0, WIN.y, WIN.a, WIN.b, 0.035, -0.05, -0.08, ZF, 16),
    cyl('window glass', 0.168, 0.01, [0, WIN.y, -0.126], C.glass, { rotation: [90, 0, 0], scale: [1, 1, 1.25], segments: 16, colorVariance: 0, gradient: { color: C.glassL, axis: 'z', start: 0, end: 1 } }),
    box('dado rail', [0.8, 0.045, 0.05], [0, 1.57, -0.06], C.trim),
    box('upper panel', [0.8, 0.76, 0.05], [0, 1.95, -0.065], C.panel, { rotation: [5.6, 0, 0] }),
  ];
  if (exit) {
    // overwing hatch: rounded exit-green outline round the window, red handle recess at the top
    const hw = 0.25, y0 = 0.73, y1 = 1.52, r = 0.08, z = -0.064;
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
const binParts = [
  box('bin back', [0.8, 0.4, 0.06], [0, 0.2, 0.03], C.trim),
  box('bin shelf', [0.8, 0.045, 0.8], [0, 0.0575, 0.4], C.panel),
  box('bin liner', [0.74, 0.02, 0.7], [0, 0.085, 0.42], '#a8a192'),
  box('bin top', [0.8, 0.04, 0.81], [0, 0.33, 0.4], C.panel, { rotation: [-7.1, 0, 0] }),
  ext('bin end', [[0, 0], [0.8, 0], [0.8, 0.4], [0, 0.3]], 0.02, [0.39, 0, 0], C.panel, { rotation: [0, -90, 0] }),
  ext('bin end (other side)', [[0, 0], [0.8, 0], [0.8, 0.4], [0, 0.3]], 0.02, [-0.39, 0, 0], C.panel, { rotation: [0, -90, 0] }),
  box('bin front rail', [0.8, 0.05, 0.04], [0, 0.055, 0.78], C.trim),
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
  box('door lower lip', [0.78, 0.03, 0.045], [0, -0.345, 0.0], C.trim),
  box('latch', [0.2, 0.05, 0.03], [0, -0.3, 0.02], C.mDark),
  box('latch bar', [0.14, 0.02, 0.02], [0, -0.3, 0.035], C.alu),
];

export const models = [
  { id: 'wall-module', name: 'Wall Module', tags: ['wall', 'shell', 'kitbash'], parts: wallParts(false),
    desc: 'One seat row of cabin side wall (0.8 m) seen from the aisle: lower panel, armrest ledge, rounded window with a deep reveal, upper panel leaning in. Inner face at z = 0.',
    origin: 'floor, centre of the row; inner face at z = 0, wall goes back to z = -0.16; tile along X every 0.8 m', sockets: wallSockets },
  { id: 'wall-module-exit', name: 'Wall Module Exit', tags: ['wall', 'shell', 'exit', 'kitbash'], parts: wallParts(true),
    desc: 'The exit-row wall module: an overwing hatch outlined in exit green round the window, with a red handle recess.',
    origin: 'as wall-module', sockets: { ...wallSockets, hatchHandle: [0, 1.425, -0.032] } },
  { id: 'window-shade', name: 'Window Shade', tags: ['window', 'shade', 'prop'],
    parts: [box('shade', [0.3, 0.34, 0.02], [0, -0.17, 0], C.cream), box('shade pull', [0.12, 0.03, 0.03], [0, -0.32, 0.012], C.trim), box('shade rib', [0.3, 0.02, 0.025], [0, -0.06, 0.004], '#ddd6c4', { repeat: { count: [1, 2, 1], step: [0, -0.1, 0] } })],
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
      box('sign rim', [0.48, 0.14, 0.052], [0, -0.15, 0], C.mDark),
      ...[1, -1].flatMap((s) => [
        box('belt strap left', [0.12, 0.035, 0.012], [-0.1, -0.15, 0.026 * s], C.white, { glow: 1.3 }),
        box('belt strap right', [0.12, 0.035, 0.012], [0.1, -0.15, 0.026 * s], C.white, { glow: 1.3 }),
        box('buckle', [0.075, 0.07, 0.014], [0, -0.15, 0.027 * s], C.white, { glow: 1.3 }),
        box('buckle slot', [0.042, 0.024, 0.012], [0, -0.15, 0.033 * s], C.black),
      ]),
    ],
    desc: 'The hanging fasten-seatbelt sign: dark box, a lit belt-and-buckle pictogram on both faces, two hanger rods.',
    origin: 'top of the hanger rods (bin-module socket sign or the ceiling)', sockets: {} },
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
