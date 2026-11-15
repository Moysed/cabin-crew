// Group 8: the crew room at the gate, where the Purser runs the briefing before the crew walk to the aircraft.
// The room's walls, floor and ceiling and the jet bridge are plain boxes in the game (like the cabin shell):
// these are the things in it.
import { C, box, cyl, lathe, tube, tor } from '../lib.mjs';

const wood = '#cdbfa6', woodD = '#b9a98c';

// ---- the briefing table: a high table to stand at, top at 1.0 m, 1.8 x 0.8
const table = [
  box('top', [1.8, 0.05, 0.8], [0, 0.995, 0], wood),
  box('edge band', [1.82, 0.03, 0.82], [0, 0.958, 0], C.navy, { colorVariance: 0 }),
  box('coral line', [1.822, 0.008, 0.822], [0, 0.94, 0], C.coral, { colorVariance: 0 }),
  ...[-0.6, 0.6].flatMap((x, i) => [
    cyl(`post ${i + 1}`, 0.05, 0.92, [x, 0.47, 0], C.mMid, { segments: 10 }),
    box(`foot ${i + 1}`, [0.14, 0.035, 0.62], [x, 0.018, 0], C.mDark),
    box(`head ${i + 1}`, [0.14, 0.03, 0.5], [x, 0.93, 0], C.mDark),
  ]),
  box('rail', [1.2, 0.04, 0.04], [0, 0.3, 0], C.mMid),
  // what is left on it: a stack of papers and two cups
  box('papers', [0.21, 0.018, 0.29], [0.15, 1.029, 0.05], C.paper, { rotation: [0, 12, 0] }),
  box('papers top', [0.21, 0.004, 0.29], [0.16, 1.04, 0.04], '#e8e3d6', { rotation: [0, 4, 0] }),
  lathe('cup', [[0, 0], [0.032, 0], [0.04, 0.09], [0.036, 0.09], [0, 0.085]], [-0.3, 1.02, -0.12], C.white, { segments: 10 }),
  lathe('cup 2', [[0, 0], [0.032, 0], [0.04, 0.09], [0.036, 0.09], [0, 0.085]], [0.55, 1.02, 0.18], C.white, { segments: 10 }),
  box('cup sleeve', [0.075, 0.03, 0.075], [-0.3, 1.065, -0.12], C.coral, { colorVariance: 0 }),
];

// ---- the briefing screen: hangs on the wall, origin at the back centre (on the wall), front +Z
const screen = [
  box('mount', [0.4, 0.3, 0.03], [0, 0, 0.015], C.mDark),
  box('frame', [1.7, 1.0, 0.05], [0, 0, 0.055], C.black),
  box('bezel', [1.62, 0.92, 0.01], [0, 0, 0.083], '#1d2026', { colorVariance: 0 }),
  box('logo bar', [0.24, 0.025, 0.012], [0, -0.475, 0.082], C.mMid, { colorVariance: 0 }),
  box('power light', [0.02, 0.012, 0.012], [0.78, -0.475, 0.082], C.green, { glow: 1.2, colorVariance: 0 }),
];

// ---- a crew trolley bag, handle up, origin floor centre
const BH = 0.56;
const trolley = [
  box('shell', [0.38, BH, 0.24], [0, 0.04 + BH / 2, 0], C.navy, { taper: [0.97, 0.97] }),
  box('front pocket', [0.3, 0.3, 0.03], [0, 0.26, 0.13], C.navyD),
  box('pocket zip', [0.3, 0.012, 0.035], [0, 0.415, 0.13], C.mMid, { colorVariance: 0 }),
  box('corner guard', [0.06, 0.06, 0.25], [0.17, 0.07, 0], C.black, { mirror: true }),
  box('top handle', [0.14, 0.025, 0.03], [0, 0.04 + BH + 0.025, 0.04], C.black),
  ...[-0.14, 0.14].map((x, i) => cyl(`wheel ${i + 1}`, 0.035, 0.03, [x, 0.035, -0.09], C.black, { rotation: [0, 0, 90], segments: 8 })),
  tube('handle bar', [[-0.12, 0.04 + BH, -0.1], [-0.12, 1.0, -0.1]], 0.012, C.alu, { segments: 6 }),
  tube('handle bar 2', [[0.12, 0.04 + BH, -0.1], [0.12, 1.0, -0.1]], 0.012, C.alu, { segments: 6 }),
  box('handle grip', [0.28, 0.035, 0.04], [0, 1.01, -0.1], C.black),
  box('tag', [0.06, 0.09, 0.008], [0.12, 0.66, 0.06], C.coral, { rotation: [10, 0, -8], colorVariance: 0 }),
];

// ---- a bank of four crew lockers, origin floor centre, front +Z
const LW = 0.4, LH = 1.9;
const lockers = [
  box('carcass', [4 * LW, LH, 0.5], [0, LH / 2, 0], C.mLight),
  box('plinth', [4 * LW, 0.08, 0.46], [0, 0.04, 0.02], C.mDark),
  box('top', [4 * LW + 0.02, 0.03, 0.52], [0, LH + 0.015, 0], C.mMid),
  ...[0, 1, 2, 3].flatMap((i) => {
    const x = (i - 1.5) * LW;
    return [
      box(`door ${i + 1}`, [LW - 0.03, LH - 0.16, 0.02], [x, LH / 2 + 0.03, 0.255], '#d3d7dc'),
      box(`vents ${i + 1}`, [0.2, 0.018, 0.01], [x, LH - 0.25, 0.268], C.mMid, { repeat: { count: [1, 4, 1], step: [0, -0.04, 0] }, colorVariance: 0 }),
      box(`handle ${i + 1}`, [0.025, 0.16, 0.03], [x + 0.13, LH / 2, 0.275], C.mDark),
      box(`plate ${i + 1}`, [0.09, 0.05, 0.008], [x, LH - 0.42, 0.268], i % 2 ? C.navy : C.coral, { colorVariance: 0 }),
    ];
  }),
];

// ---- a wall clock, origin at the back centre (on the wall), front +Z
const clock = [
  cyl('body', 0.19, 0.045, [0, 0, 0.0225], C.white, { rotation: [90, 0, 0], segments: 16 }),
  tor('rim', 0.19, 0.018, [0, 0, 0.04], C.navy, { segments: 16, tubeSegments: 5 }),
  box('hour hand', [0.018, 0.1, 0.008], [0.02, 0.04, 0.05], C.black, { rotation: [0, 0, -30], colorVariance: 0 }),
  box('minute hand', [0.012, 0.15, 0.008], [-0.05, 0.05, 0.056], C.black, { rotation: [0, 0, 45], colorVariance: 0 }),
  box('second hand', [0.006, 0.15, 0.006], [0.0, -0.06, 0.06], C.coral, { rotation: [0, 0, 170], colorVariance: 0 }),
  cyl('pin', 0.014, 0.02, [0, 0, 0.06], C.black, { rotation: [90, 0, 0], segments: 8 }),
  ...[0, 1, 2, 3].map((i) => box(`mark ${i + 1}`, [0.02, 0.04, 0.006], [Math.sin(i * Math.PI / 2) * 0.15, Math.cos(i * Math.PI / 2) * 0.15, 0.048], C.black, { rotation: [0, 0, -i * 90], colorVariance: 0 })),
];

// ---- a question card on a little stand: each crew member's safety question, on the table in front of them.
// Origin at the base centre, the card faces +Z; the game draws the words on the face (socket face).
const card = [
  box('foot', [0.14, 0.02, 0.06], [0, 0.01, 0], C.mDark),
  box('clip', [0.05, 0.03, 0.02], [0, 0.035, 0], C.mDark),
  box('card', [0.22, 0.14, 0.008], [0, 0.115, 0], C.paper, { rotation: [-8, 0, 0], colorVariance: 0 }),
  box('band', [0.22, 0.022, 0.01], [0, 0.174, -0.008], C.coral, { rotation: [-8, 0, 0], colorVariance: 0 }),
];

export const models = [
  { id: 'briefing-table', name: 'Briefing Table', tags: ['crew room', 'furniture'], parts: table,
    desc: 'A high table the crew stand at for the briefing: wood-colour top at 1.0 m with a navy edge, two steel posts, papers and two cups on it. 1.8 x 0.8 m.',
    origin: 'floor centre; long side along X', sockets: { top: [0, 1.02, 0] } },
  { id: 'briefing-screen', name: 'Briefing Screen', tags: ['crew room', 'screen'], parts: screen,
    desc: 'A wall screen for the briefing: black frame, dark face (the game draws the flight on it), a green power light.',
    origin: 'back centre on the wall; front faces +Z', sockets: { face: [0, 0, 0.09] }, note: 'the drawn face is 1.6 x 0.9 m at socket face' },
  { id: 'crew-trolley', name: 'Crew Trolley', tags: ['crew room', 'bag'], parts: trolley,
    desc: 'A navy crew trolley bag with its handle pulled up and a coral luggage tag.',
    origin: 'floor centre; front pocket +Z' },
  { id: 'crew-lockers', name: 'Crew Lockers', tags: ['crew room', 'furniture'], parts: lockers,
    desc: 'Four steel crew lockers in a row, with vents, handles and navy and coral number plates. 1.6 x 1.9 x 0.5 m.',
    origin: 'floor centre; doors face +Z' },
  { id: 'wall-clock', name: 'Wall Clock', tags: ['crew room', 'decor'], parts: clock,
    desc: 'A round wall clock with a navy rim and a coral second hand.',
    origin: 'back centre on the wall; face +Z' },
  { id: 'question-card', name: 'Question Card', tags: ['crew room', 'interactable'], parts: card,
    desc: 'A paper card in a small stand, leaning back a little, with a coral band on top: the game writes the question on it.',
    origin: 'base centre; card faces +Z', sockets: { face: [0, 0.115, 0.006] } },
];
