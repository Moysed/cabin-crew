// Group 6: emergency equipment. Held, origin at the base, each with a grip.
import { C, box, cyl, cone, lathe, tube, ext, tor, GRIP_UP, GRIP_BAR, GRIP_GUN } from '../lib.mjs';

const orange = '#e8823a', fireRedD = '#b83b30', glove = '#cdb98f', caseGrey = '#4a515b', white = '#f2f1ec';
const FLAME = [[0, -0.05], [0.03, -0.04], [0.04, -0.015], [0.035, 0.015], [0.026, 0.034], [0.022, 0.06], [0.009, 0.03], [0, 0.076], [-0.011, 0.03], [-0.022, 0.05], [-0.031, 0.02], [-0.04, -0.012], [-0.032, -0.038]];
const FLAME_IN = [[0, -0.036], [0.02, -0.026], [0.024, 0.0], [0.013, 0.02], [0.006, 0.008], [0, 0.036], [-0.008, 0.008], [-0.016, 0.016], [-0.022, -0.008], [-0.018, -0.028]];
const HEART = [[0, -0.045], [0.045, -0.005], [0.05, 0.02], [0.04, 0.038], [0.022, 0.044], [0.006, 0.036], [0, 0.028], [-0.006, 0.036], [-0.022, 0.044], [-0.04, 0.038], [-0.05, 0.02], [-0.045, -0.005]];
const BOLT = [[0.008, 0.036], [-0.018, 0.0], [-0.002, 0.0], [-0.012, -0.036], [0.018, 0.006], [0.002, 0.006]];
const scale2 = (pts, k) => pts.map(([x, y]) => [x * k, y * k]);

// oxygen coil: a hexagonal helix round the bottle
const coil = [];
for (let i = 0; i <= 12; i++) {
  const a = (i / 5) * 2 * Math.PI;
  coil.push([0.057 * Math.sin(a), 0.3 - i * 0.015, 0.057 * Math.cos(a)]);
}

// handle arch along X on top of a case
const arch = (name, w, y0, h, z, r, col) => tube(name, [[-w, y0, z], [-w * 0.8, y0 + h, z], [w * 0.8, y0 + h, z], [w, y0, z]], r, col, { segments: 6 });

export const models = [
  { id: 'oxygen-bottle', name: 'Oxygen Bottle', tags: ['oxygen', 'emergency', 'held', 'grab'],
    parts: [
      lathe('bottle', [[0, 0], [0.044, 0], [0.046, 0.012], [0.046, 0.28], [0.034, 0.318], [0.022, 0.33], [0.022, 0.345]], [0, 0, 0], C.green, { colorVariance: 0.012, segments: 8 }),
      cyl('base ring', 0.048, 0.016, [0, 0.008, 0], C.black, { segments: 8 }),
      box('regulator', [0.05, 0.045, 0.05], [0, 0.365, 0], C.mMid),
      cyl('gauge', 0.022, 0.014, [0, 0.37, 0.029], C.mDark, { rotation: [90, 0, 0], segments: 8 }),
      cyl('gauge face', 0.016, 0.008, [0, 0.37, 0.035], white, { rotation: [90, 0, 0], segments: 8 }),
      cyl('valve knob', 0.02, 0.024, [0, 0.4, 0], C.mDark, { segments: 8 }),
      cyl('outlet', 0.01, 0.03, [0.035, 0.36, 0], C.mLight, { rotation: [0, 0, 90], segments: 6 }),
      tube('coiled tube', [[0.05, 0.36, 0], [0.056, 0.32, 0.01], ...coil, [0.03, 0.115, 0.06]], 0.009, '#dfe8ec', { segments: 4 }),
      lathe('mask cup', [[0, 0], [0.018, 0.002], [0.033, 0.018], [0.038, 0.036], [0.033, 0.04], [0, 0.032]], [0, 0.1, 0.044], C.amber, { rotation: [90, 0, 0], segments: 8 }),
    ],
    desc: 'A portable oxygen bottle: green cylinder, regulator with gauge, a coiled tube and a yellow mask cup.',
    grip: { position: [0, 0.2, 0], rotation: GRIP_UP }, origin: 'base centre', sockets: { mask: [0, 0.1, 0.085] } },
  { id: 'first-aid-kit', name: 'First Aid Kit', tags: ['first-aid', 'medical', 'emergency', 'held', 'grab'],
    parts: [
      box('case', [0.3, 0.185, 0.1], [0, 0.0925, 0], white, { taper: [0.97, 0.94] }),
      box('seam', [0.304, 0.19, 0.026], [0, 0.097, 0], C.mMid), // (2 mm up off the case's bottom, 2 mm clear of the handle's flats)
      box('cross bar', [0.1, 0.032, 0.012], [0, 0.095, 0.05], C.red),
      box('cross post', [0.032, 0.1, 0.012], [0, 0.095, 0.05], C.red),
      box('latch', [0.03, 0.03, 0.02], [0.09, 0.172, 0.045], C.mDark, { mirror: true }), // (top 2 mm proud of the case top)
      arch('handle', 0.06, 0.18, 0.04, 0, 0.012, C.mDark),
    ],
    desc: 'A white first aid case with a red cross and a carry handle.',
    grip: { position: [0, 0.22, 0], rotation: GRIP_BAR }, origin: 'base centre; cross faces +Z', sockets: {} },
  { id: 'megaphone', name: 'Megaphone', tags: ['megaphone', 'emergency', 'held', 'grab'],
    parts: [
      lathe('horn', [[0, 0], [0.036, 0], [0.042, 0.05], [0.06, 0.12], [0.086, 0.18], [0.086, 0.19], [0, 0.19]], [0, 0.125, -0.02], white, { rotation: [90, 0, 0], segments: 10 }),
      cyl('horn mouth', 0.064, 0.012, [0, 0.125, 0.172], C.mDark, { rotation: [90, 0, 0], segments: 10 }),
      cyl('horn rim', 0.088, 0.02, [0, 0.125, 0.164], C.navy, { rotation: [90, 0, 0], segments: 10, colorVariance: 0 }), // (4 mm proud of the horn's end)
      cyl('body', 0.048, 0.13, [0, 0.125, -0.085], C.coral, { rotation: [90, 0, 0], segments: 10, colorVariance: 0 }),
      cyl('back cap', 0.052, 0.025, [0, 0.125, -0.155], C.mDark, { rotation: [90, 0, 0], segments: 10 }),
      box('grip', [0.036, 0.1, 0.046], [0, 0.05, -0.07], C.mDark, { rotation: [14, 0, 0] }),
      box('trigger', [0.016, 0.035, 0.022], [0, 0.065, -0.03], C.mLight),
    ],
    desc: 'A handheld megaphone: coral body, white cone horn pointing +Z, pistol grip.',
    grip: { position: [0, 0.035, -0.072], rotation: GRIP_GUN }, origin: 'base (bottom of the grip)', sockets: { mouth: [0, 0.125, 0.18] } },
  { id: 'smoke-hood', name: 'Smoke Hood', tags: ['smoke-hood', 'emergency', 'held', 'grab'],
    parts: [
      box('pouch', [0.22, 0.21, 0.09], [0, 0.105, 0], orange, { taper: [0.95, 0.88] }),
      box('top seam', [0.21, 0.025, 0.07], [0, 0.215, 0], C.mDark),
      box('pull tab', [0.045, 0.05, 0.014], [0.07, 0.24, 0], C.red),
      tor('pull ring', 0.016, 0.006, [0.07, 0.268, 0], C.mLight, { segments: 8, tubeSegments: 4 }),
      ext('hood', [[-0.06, -0.06], [-0.06, 0.0], [-0.05, 0.035], [-0.03, 0.055], [0, 0.062], [0.03, 0.055], [0.05, 0.035], [0.06, 0.0], [0.06, -0.06]], 0.012, [0, 0.1, 0.042], C.paper),
      ext('visor', [[-0.036, -0.016], [-0.036, 0.014], [-0.022, 0.03], [0.022, 0.03], [0.036, 0.014], [0.036, -0.016]], 0.012, [0, 0.1, 0.048], C.glass),
      box('neck seal', [0.13, 0.016, 0.012], [0, 0.05, 0.048], C.mDark),
    ],
    desc: 'A sealed orange smoke hood pouch with a red pull tab and a hood pictogram.',
    grip: { position: [0, 0.12, 0], rotation: GRIP_UP }, origin: 'base centre; pictogram faces +Z', sockets: { tab: [0.07, 0.25, 0] } },
  { id: 'fire-bag', name: 'Fire Bag', tags: ['fire', 'bag', 'emergency', 'held', 'grab'],
    parts: [
      box('bag', [0.3, 0.3, 0.07], [0, 0.15, 0], C.red, { colorVariance: 0.012 }),
      cyl('fold', 0.038, 0.3, [0, 0.3, 0.0], fireRedD, { rotation: [0, 0, 90], segments: 8 }),
      box('flap', [0.3, 0.1, 0.02], [0, 0.255, 0.038], fireRedD),
      box('flap strip', [0.18, 0.024, 0.014], [0, 0.22, 0.05], C.black),
      ext('flame', scale2(FLAME, 1.4), 0.012, [0, 0.11, 0.036], C.paper),
      ext('flame core', scale2(FLAME_IN, 1.4), 0.012, [0, 0.102, 0.042], C.amber),
    ],
    desc: 'A red fire-resistant bag lying flat with its fold-over flap closed and a flame pictogram.',
    grip: { position: [0, 0.3, 0], rotation: GRIP_BAR }, origin: 'base centre; pictogram faces +Z', sockets: {} },
  { id: 'aed', name: 'AED', tags: ['aed', 'medical', 'emergency', 'held', 'grab'],
    parts: [
      box('case', [0.3, 0.22, 0.1], [0, 0.11, 0], C.exit, { taper: [0.97, 0.94], colorVariance: 0.012 }),
      box('bumper', [0.306, 0.03, 0.106], [0, 0.015, 0], C.mDark),
      ext('heart', scale2(HEART, 1.3), 0.012, [0, 0.11, 0.05], white),
      ext('bolt', scale2(BOLT, 1.3), 0.012, [0, 0.11, 0.056], C.exit),
      box('status light', [0.02, 0.02, 0.012], [0.11, 0.19, 0.05], C.green, { glow: 1.2 }),
      arch('handle', 0.06, 0.215, 0.045, 0, 0.012, C.mDark),
    ],
    desc: 'An AED in an exit-green case with a heart-and-bolt pictogram and a carry handle.',
    grip: { position: [0, 0.26, 0], rotation: GRIP_BAR }, origin: 'base centre; pictogram faces +Z', sockets: {} },
  { id: 'torch', name: 'Torch', tags: ['torch', 'flashlight', 'emergency', 'held', 'grab'],
    parts: [
      cyl('tail cap', 0.021, 0.02, [0, 0.01, 0], C.mMid, { segments: 8 }),
      cyl('body', 0.02, 0.13, [0, 0.085, 0], C.black, { segments: 8 }),
      cyl('grip ring', 0.022, 0.02, [0, 0.055, 0], C.mDark, { segments: 8, repeat: { count: [1, 2, 1], step: [0, 0.04, 0] } }),
      box('switch', [0.016, 0.026, 0.012], [0, 0.125, 0.021], C.mLight),
      lathe('head', [[0.02, 0], [0.026, 0.04], [0.026, 0.05], [0.02, 0.05]], [0, 0.148, 0], C.black, { segments: 8 }),
      cyl('lens', 0.022, 0.008, [0, 0.198, 0], C.amber, { segments: 8, glow: 1.0 }),
    ],
    desc: 'A chunky hand torch standing on its tail, amber lens up.',
    grip: { position: [0, 0.08, 0], rotation: GRIP_UP }, origin: 'base (tail) centre; lens points +Y', sockets: { beam: [0, 0.2, 0] } },
  { id: 'life-vests', name: 'Life Vests', tags: ['life-vest', 'emergency', 'held', 'grab'],
    parts: [
      // (0.214 deep, not 0.22: on the rack's top shelf a 0.22 pouch put its back on the rack's back plate and its front
      // on the shelf lip, and they flickered. Sides and bottom fit between back and front, not flush with their faces)
      box('pouch back', [0.32, 0.2, 0.02], [0, 0.1, -0.097], C.navyD),
      box('pouch bottom', [0.28, 0.02, 0.174], [0, 0.01, 0], C.navyD),
      box('pouch side', [0.02, 0.12, 0.174], [0.15, 0.06, 0], C.navyD, { mirror: true }),
      box('pouch front', [0.32, 0.1, 0.02], [0, 0.05, 0.097], C.navy),
      ...[0.045, 0.095, 0.145].flatMap((y, i) => [
        box(`vest ${i + 1}`, [0.27, 0.048, 0.18], [0.006 * (i - 1), y, 0.0], C.amber, { taper: [0.95, 0.92], rotation: [0, (i - 1) * 3, 0] }),
        // (3 mm proud of the vest all round: 1 mm flickered)
        box(`vest ${i + 1} strap`, [0.03, 0.054, 0.186], [0.07 + 0.006 * (i - 1), y, 0.0], '#d39a2a', { rotation: [0, (i - 1) * 3, 0], colorVariance: 0 }),
      ]),
      box('pull toggle', [0.03, 0.022, 0.03], [-0.07, 0.172, 0.06], C.red),
      arch('handle', 0.07, 0.2, 0.035, -0.097, 0.012, C.navyD), // (on the back's middle: at -0.1 a flat of the tube lay on the rack's back plate)
    ],
    desc: 'A navy pouch holding a stack of three folded amber life vests.',
    grip: { position: [0, 0.235, -0.097], rotation: GRIP_BAR }, origin: 'base centre; open side faces +Z', sockets: {} },
  { id: 'fire-kit', name: 'Fire Kit', tags: ['fire', 'kit', 'emergency', 'held', 'grab'],
    parts: [
      box('box bottom', [0.34, 0.02, 0.2], [0, 0.01, 0], caseGrey),
      box('box front', [0.34, 0.14, 0.02], [0, 0.07, 0.09], caseGrey),
      box('box back', [0.34, 0.14, 0.02], [0, 0.07, -0.09], caseGrey),
      box('box side', [0.02, 0.14, 0.18], [0.16, 0.07, 0], caseGrey, { mirror: true }),
      box('box band', [0.344, 0.03, 0.204], [0, 0.11, 0], C.red),
      arch('carry bar', 0.16, 0.14, 0.11, 0, 0.012, C.mLight),
      // the second extinguisher, top showing
      cyl('extinguisher', 0.045, 0.16, [-0.09, 0.1, -0.035], C.red, { segments: 10 }),
      lathe('extinguisher neck', [[0.045, 0], [0.034, 0.022], [0.02, 0.032], [0.02, 0.04]], [-0.09, 0.18, -0.035], C.red, { segments: 10 }),
      box('valve', [0.045, 0.04, 0.055], [-0.09, 0.235, -0.035], C.mDark),
      box('extinguisher handle', [0.028, 0.014, 0.1], [-0.09, 0.258, -0.06], C.black),
      // gloves and the folded containment bag
      box('glove', [0.07, 0.035, 0.12], [0.03, 0.155, 0.03], glove, { rotation: [0, 20, 8] }),
      box('glove thumb', [0.03, 0.03, 0.04], [0.07, 0.16, 0.06], glove, { rotation: [0, 20, 8] }),
      box('glove 2', [0.07, 0.035, 0.12], [0.085, 0.165, 0.0], glove, { rotation: [0, -12, -6] }),
      box('glove 2 thumb', [0.03, 0.03, 0.04], [0.12, 0.17, 0.035], glove, { rotation: [0, -12, -6] }),
      box('folded bag', [0.14, 0.05, 0.15], [0.07, 0.12, -0.02], fireRedD),
    ],
    desc: 'An open-top fire kit box: a second extinguisher (top showing), fire gloves and the folded containment bag, carry bar across.',
    grip: { position: [0, 0.25, 0], rotation: GRIP_BAR }, origin: 'base centre', sockets: { extinguisher: [-0.09, 0.02, -0.035], gloves: [0.06, 0.17, 0.02], bag: [0.07, 0.145, -0.02] } },
];
