// Group 7: safety demo props. Held, origin at the centre, each with a grip.
import { C, box, cyl, lathe, tube, ext, tor, ell, rotV, add, GRIP_UP, GRIP_BAR } from '../lib.mjs';

const strap = '#8b8f96', clear = '#d6ecfa', hose = '#dfe8ec', vestShade = '#d39a2a';
const ARROW = [[-0.11, -0.025], [0.02, -0.025], [0.02, -0.06], [0.11, 0], [0.02, 0.06], [0.02, 0.025], [-0.11, 0.025]];
const PLANE = [[0, 0.052], [0.007, 0.042], [0.007, 0.012], [0.042, -0.004], [0.042, -0.014], [0.007, -0.006], [0.007, -0.03], [0.017, -0.04], [0.017, -0.047], [0, -0.043], [-0.017, -0.047], [-0.017, -0.04], [-0.007, -0.03], [-0.007, -0.006], [-0.042, -0.014], [-0.042, -0.004], [-0.007, 0.012], [-0.007, 0.042]];
// open life vest seen from the front: two chambers joined by the collar
const VEST = [[-0.2, -0.2], [-0.2, 0.06], [-0.17, 0.15], [-0.1, 0.21], [0, 0.23], [0.1, 0.21], [0.17, 0.15], [0.2, 0.06], [0.2, -0.2], [0.07, -0.2], [0.07, 0.06], [0.04, 0.1], [0, 0.11], [-0.04, 0.1], [-0.07, 0.06], [-0.07, -0.2]];

// folded safety card: two panels opened to a shallow V, spine at the back
const panel = (s) => {
  const th = 15 * s, R = [0, th, 0];
  const at = (x, y, z) => rotV([x, y, z], R);
  const P = (n, size, p, col, o = {}) => box(n, size, at(...p), col, { rotation: R, ...o });
  const xo = -s * 0.07;
  return [
    P('card panel', [0.14, 0.22, 0.008], [xo, 0, 0], C.paper),
    P('card header', [0.13, 0.03, 0.012], [xo, 0.085, 0.004], C.navy, { colorVariance: 0 }),
    P('pictogram', [0.042, 0.042, 0.012], [xo - 0.03, 0.035, 0.004], C.amber, { colors: [C.amber, C.exit, C.coral, C.navyL, C.mMid], repeat: { count: [2, 3, 1], step: [0.06, -0.055, 0], frame: 'local' } }),
  ];
};

export const models = [
  { id: 'demo-belt', name: 'Demo Belt', tags: ['demo', 'belt', 'held', 'grab'],
    parts: [
      box('strap', [0.17, 0.02, 0.055], [-0.13, 0, 0], strap, { colorVariance: 0 }),
      box('strap 2', [0.17, 0.02, 0.055], [0.13, 0, 0], strap, { colorVariance: 0 }),
      box('tongue', [0.06, 0.02, 0.045], [-0.04, 0.0, 0], C.mLight),
      box('buckle', [0.11, 0.04, 0.08], [0.03, 0.006, 0], C.mLight),
      box('lift flap', [0.085, 0.02, 0.066], [0.03, 0.032, 0], C.alu, { rotation: [0, 0, 8] }),
      box('flap grip', [0.022, 0.022, 0.068], [0.066, 0.042, 0], C.mDark, { rotation: [0, 0, 8] }),
    ],
    desc: 'A short length of seat belt with a big lift-flap buckle, for the safety demo. Lies along X, flap up.',
    grip: { position: [-0.16, 0, 0], rotation: GRIP_BAR }, origin: 'centre', sockets: { buckle: [0.03, 0.02, 0] } },
  { id: 'demo-exits', name: 'Demo Exits', tags: ['demo', 'card', 'exit', 'held', 'grab'],
    parts: [
      box('card', [0.3, 0.2, 0.012], [0, 0, 0], C.exit, { colorVariance: 0 }),
      ext('arrow', ARROW, 0.012, [0, 0, 0.006], C.white),
      ext('arrow back', ARROW, 0.012, [0, 0, -0.006], C.white, { rotation: [0, 180, 0] }),
    ],
    desc: 'An exit-green demo card with a white arrow on both faces.',
    grip: { position: [-0.13, 0, 0], rotation: GRIP_UP }, origin: 'centre; arrow faces +Z and points +X', sockets: {} },
  { id: 'demo-mask', name: 'Demo Mask', tags: ['demo', 'oxygen', 'mask', 'held', 'grab'],
    parts: [
      lathe('mask cup', [[0, 0], [0.02, 0.002], [0.04, 0.022], [0.046, 0.044], [0.04, 0.05], [0, 0.04]], [0, 0, -0.025], C.amber, { rotation: [90, 0, 0], segments: 10 }),
      ell('reservoir bag', [0.045, 0.07, 0.03], [0, -0.1, 0.0], clear, { detail: 1, colorVariance: 0 }),
      cyl('bag neck', 0.014, 0.04, [0, -0.04, 0.0], clear, { segments: 6 }),
      tor('elastic', 0.075, 0.009, [0, 0.03, -0.07], C.paper, { rotation: [60, 0, 0], segments: 10, tubeSegments: 4 }),
      tube('hose', [[0, -0.16, 0], [0.01, -0.2, 0.0], [0.04, -0.17, -0.02], [0.06, 0.05, -0.04], [0.05, 0.2, -0.04]], 0.009, hose, { segments: 6 }),
    ],
    desc: 'An oxygen demo mask: amber cup facing +Z, clear reservoir bag, elastic strap and the supply hose.',
    grip: { position: [0.05, 0.18, -0.04], rotation: GRIP_UP }, origin: 'centre of the mask cup', sockets: { face: [0, 0, 0.03] } },
  { id: 'demo-vest', name: 'Demo Vest', tags: ['demo', 'life-vest', 'held', 'grab'],
    parts: [
      ext('vest', VEST, 0.06, [0, 0, 0], C.amber, { colorVariance: 0 }),
      ext('vest seam', VEST.map(([x, y]) => [x * 1.02, y * 1.02]), 0.014, [0, 0, 0], vestShade, { colorVariance: 0 }),
      box('waist strap', [0.46, 0.03, 0.02], [0, -0.13, 0.03], C.mDark),
      box('strap clip', [0.05, 0.04, 0.03], [0, -0.13, 0.035], C.mLight),
      tube('toggle cord', [[-0.13, -0.2, 0.02], [-0.13, -0.25, 0.03]], 0.006, C.mDark, { segments: 4 }),
      tube('toggle cord 2', [[0.13, -0.2, 0.02], [0.13, -0.25, 0.03]], 0.006, C.mDark, { segments: 4 }),
      box('pull toggle', [0.035, 0.045, 0.025], [-0.13, -0.27, 0.03], C.red),
      box('pull toggle 2', [0.035, 0.045, 0.025], [0.13, -0.27, 0.03], C.red),
      tube('mouth tube', [[0.11, 0.06, 0.03], [0.12, 0.13, 0.05], [0.11, 0.18, 0.06]], 0.011, vestShade, { segments: 6 }),
      cyl('mouth piece', 0.015, 0.025, [0.11, 0.19, 0.062], C.mDark, { segments: 6 }),
      cyl('vest light', 0.018, 0.03, [-0.12, 0.08, 0.035], C.paper, { rotation: [90, 0, 0], segments: 8 }),
    ],
    desc: 'An amber life vest shown open for the demo, with red pull toggles and a mouth tube. Front faces +Z.',
    grip: { position: [0, 0.22, 0], rotation: GRIP_UP }, origin: 'centre', sockets: { toggleL: [-0.13, -0.27, 0.045], toggleR: [0.13, -0.27, 0.045], mouthTube: [0.11, 0.2, 0.062] } },
  { id: 'demo-card', name: 'Demo Card', tags: ['demo', 'card', 'held', 'grab'],
    parts: [...panel(1), ...panel(-1), box('spine', [0.016, 0.22, 0.012], [0, 0, -0.002], C.mMid)],
    desc: 'A folded safety card opened into a shallow V, with a navy header and coloured pictogram blocks on each panel.',
    grip: { position: [0, -0.09, 0], rotation: GRIP_UP }, origin: 'centre (the spine)', sockets: {} },
  { id: 'demo-devices', name: 'Demo Devices', tags: ['demo', 'phone', 'held', 'grab'],
    parts: [
      box('phone', [0.08, 0.16, 0.014], [0, 0, 0], C.black),
      box('screen', [0.068, 0.138, 0.006], [0, 0.002, 0.008], C.navyD, { glow: 0.6, colorVariance: 0 }),
      ext('plane', PLANE, 0.006, [0, 0.005, 0.013], C.white, { glow: 1.0 }),
      box('camera', [0.022, 0.03, 0.006], [-0.02, 0.055, -0.008], C.mDark),
    ],
    desc: 'A phone held up for the demo, an aeroplane pictogram on the lit screen (flight mode).',
    grip: { position: [0, -0.03, 0], rotation: GRIP_UP }, origin: 'centre; screen faces +Z', sockets: {} },
];
