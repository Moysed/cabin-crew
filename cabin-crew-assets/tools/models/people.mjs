// Group 4: people. Static chunky figures, one mesh each, no bones. Face +Z, a figure's left is +X.
import { C, box, cyl, lathe, tube, tor, ell, shift, placeY, toSpec } from '../lib.mjs';

const EYE = C.black;
export const MOUTH = '#b5544c';
export const MOUTH_IN = '#4a1c1c';
const HAIR = { dark: '#3b2a20', black: '#25211f', auburn: '#7a4128', blonde: '#cfa863', grey: '#9a978f' };
const HEAD = [[0, 0], [0.055, 0], [0.098, 0.042], [0.116, 0.1], [0.114, 0.16], [0.096, 0.212], [0.058, 0.243], [0, 0.252]];
const ROT8 = [0, 22.5, 0]; // turn an 8-sided lathe so a flat face looks forward

// head + face + hair. base = [x, y, z] of the head's bottom centre, k = scale.
// open: the mouth modelled open (the game shuts it); false for figures the game does not animate (a shut mouth)
function head(base, skin, hair, style, k = 1, open = true) {
  const [x, y, z] = base;
  const at = (dx, dy, dz) => [x + dx * k, y + dy * k, z + dz * k];
  const front = 0.107 * k; // flat front face distance at eye height
  const p = [
    lathe('head', HEAD.map(([r, h]) => [r * k, h * k]), [x, y, z], skin, { segments: 8, rotation: ROT8 }),
    box('eye', [0.03 * k, 0.042 * k, 0.02], [x + 0.045 * k, y + 0.112 * k, z + front + 0.002], EYE, { mirror: true, colorVariance: 0 }),
    box('ear', [0.03 * k, 0.06 * k, 0.045 * k], at(0.116, 0.115, -0.01), skin, { mirror: true }),
    // the rest of the face: brows in the hair colour, a nose, a mouth (MOUTH is matched by the game: it moves when they talk)
    box('brow', [0.046 * k, 0.011 * k, 0.012], [x + 0.046 * k, y + 0.15 * k, z + 0.106 * k + 0.004], hair, { mirror: true, rotation: [0, 0, -6], colorVariance: 0 }),
    box('nose', [0.026 * k, 0.04 * k, 0.026 * k], [x, y + 0.083 * k, z + 0.103 * k + 0.008 * k], skin, { taper: [0.8, 1], colorVariance: 0 }),
    box('nose tip', [0.03 * k, 0.014 * k, 0.012 * k], [x, y + 0.066 * k, z + 0.103 * k + 0.014 * k], skin, { colorVariance: 0 }),
    // the mouth is modelled OPEN (an oval: lips round a dark inside); the game squashes it shut when they are not talking
    ell('lips', [0.024 * k, (open ? 0.016 : 0.004) * k, 0.006], [x, y + 0.036 * k, z + 0.0915 * k + 0.002], MOUTH, { detail: 1, colorVariance: 0 }),
    ell('mouth inside', [0.018 * k, (open ? 0.0105 : 0.0018) * k, 0.005], [x, y + 0.036 * k, z + 0.0915 * k + 0.0045], MOUTH_IN, { detail: 1, colorVariance: 0 }),
  ];
  const cap = (r0, y0) => lathe('hair cap', [[r0 * k, y0 * k], [0.126 * k, 0.2 * k], [0.108 * k, 0.236 * k], [0.066 * k, 0.264 * k], [0, 0.274 * k]], [x, y, z], hair, { segments: 8, rotation: ROT8 });
  if (style === 'crop') p.push(cap(0.121, 0.165), box('hair nape', [0.2 * k, 0.12 * k, 0.07 * k], at(0, 0.15, -0.085), hair), box('sideburn', [0.03 * k, 0.07 * k, 0.07 * k], at(0.112, 0.15, -0.035), hair, { mirror: true }));
  if (style === 'bob') p.push(cap(0.121, 0.165), box('hair back', [0.25 * k, 0.21 * k, 0.1 * k], at(0, 0.12, -0.07), hair, { taper: [1.02, 1] }), box('hair side', [0.04 * k, 0.17 * k, 0.17 * k], at(0.118, 0.12, -0.01), hair, { mirror: true, taper: [1, 0.85] }));
  if (style === 'bun') p.push(cap(0.121, 0.165), box('hair nape', [0.2 * k, 0.12 * k, 0.07 * k], at(0, 0.15, -0.085), hair), ell('bun', [0.065 * k, 0.06 * k, 0.065 * k], at(0, 0.26, -0.08), hair, { detail: 1 }));
  if (style === 'curly') p.push(lathe('curls', [[0.135 * k, 0.15 * k], [0.158 * k, 0.2 * k], [0.15 * k, 0.255 * k], [0.115 * k, 0.295 * k], [0.06 * k, 0.315 * k], [0, 0.32 * k]], at(0, 0, -0.02), hair, { segments: 8, rotation: ROT8 }), box('hair nape', [0.22 * k, 0.12 * k, 0.07 * k], at(0, 0.14, -0.09), hair));
  if (style === 'pigtails') p.push(cap(0.121, 0.165), box('hair nape', [0.2 * k, 0.12 * k, 0.07 * k], at(0, 0.15, -0.085), hair), ell('pigtail', [0.045 * k, 0.06 * k, 0.045 * k], at(0.14, 0.17, -0.04), hair, { mirror: true, detail: 0 }));
  return p;
}

// ---- seated adult: hips on the cushion (0.43), back against the seat back (leaning 8 deg)
// The arms and hands are painted in materials named arm-<something> (one per colour: the baker keeps one colour a material): the game finds them by it and bends them at the shoulder and
// the elbow (pax-life.js); what a hand holds is "arm" too, so it moves with the hand. Joints: ARM sockets (left, +X).
const ARM = { shoulderL: [0.2, 0.96, -0.14], elbowL: [0.205, 0.67, -0.075], wristL: [0.1, 0.615, 0.14] };
const ARM_CHILD = { shoulderL: [0.15, 0.81, -0.13], elbowL: [0.155, 0.6, -0.07], wristL: [0.08, 0.565, 0.08] };
const HELD = {
  phone: () => [box('phone', [0.07, 0.012, 0.135], [-0.085, 0.637, 0.2], '#22262d', { material: 'arm-phone', colorVariance: 0 }),
    box('phone screen', [0.058, 0.004, 0.115], [-0.085, 0.645, 0.2], '#7fb0d6', { material: 'arm-screen', colorVariance: 0 })],
  book: () => [box('book', [0.14, 0.035, 0.19], [0.085, 0.648, 0.205], '#a8573f', { material: 'arm-book', colorVariance: 0 }),
    box('book pages', [0.13, 0.026, 0.004], [0.085, 0.648, 0.302], C.paper, { material: 'arm-pages', colorVariance: 0 })],
};
function seated(v) {
  const { skin, top, bottom, shoes = C.black, hair, style, holds } = v;
  const sh = 0.2; // shoulder x
  return [
    box('hips', [0.33, 0.15, 0.3], [0, 0.505, -0.07], bottom),
    cyl('thigh', null, 0.4, [0.09, 0.51, 0.1], bottom, { mirror: true, radius: undefined, radiusTop: 0.064, radiusBottom: 0.074, segments: 8, rotation: [90, 0, 0] }),
    cyl('shin', null, 0.44, [0.09, 0.3, 0.29], bottom, { mirror: true, radius: undefined, radiusTop: 0.064, radiusBottom: 0.054, segments: 8, rotation: [-6, 0, 0] }),
    box('shoe', [0.11, 0.075, 0.2], [0.09, 0.04, 0.34], shoes, { mirror: true, taper: [0.92, 0.8] }),
    box('torso', [0.31, 0.43, 0.22], [0, 0.795, -0.1], top, { rotation: [-8, 0, 0], taper: [1.14, 0.92] }),
    box('collar', [0.15, 0.04, 0.14], [0, 1.0, -0.13], top, { rotation: [-8, 0, 0] }),
    cyl('neck', 0.052, 0.1, [0, 1.03, -0.125], skin, { segments: 8 }),
    tube('arm', [[sh, 0.96, -0.14], [sh + 0.005, 0.67, -0.075], [0.1, 0.615, 0.14]], [0.058, 0.052, 0.046], top, { mirror: true, segments: 8, material: 'arm-sleeve' }),
    box('hand', [0.08, 0.05, 0.1], [0.085, 0.605, 0.19], skin, { mirror: true, rotation: [0, 12, 0], material: 'arm-skin' }),
    ...head([0, 1.035, -0.1], skin, hair, style),
    ...(holds ? HELD[holds]() : []),
  ];
}

// ---- seated child: smaller, legs dangling off the cushion, head at about 0.95
function seatedChild(v) {
  const { skin, top, bottom, shoes = C.navyD, hair, style } = v;
  return [
    box('hips', [0.26, 0.12, 0.24], [0, 0.49, -0.08], bottom),
    cyl('thigh', null, 0.28, [0.07, 0.5, 0.04], bottom, { mirror: true, radius: undefined, radiusTop: 0.05, radiusBottom: 0.058, segments: 8, rotation: [90, 0, 0] }),
    cyl('shin', null, 0.28, [0.07, 0.36, 0.2], bottom, { mirror: true, radius: undefined, radiusTop: 0.05, radiusBottom: 0.044, segments: 8, rotation: [-12, 0, 0] }),
    box('shoe', [0.085, 0.06, 0.14], [0.07, 0.2, 0.25], shoes, { mirror: true, taper: [0.92, 0.8] }),
    box('torso', [0.24, 0.29, 0.17], [0, 0.69, -0.115], top, { rotation: [-8, 0, 0], taper: [1.1, 0.92] }),
    cyl('neck', 0.042, 0.07, [0, 0.835, -0.13], skin, { segments: 8 }),
    tube('arm', [[0.15, 0.81, -0.13], [0.155, 0.6, -0.07], [0.08, 0.565, 0.08]], [0.045, 0.04, 0.036], top, { mirror: true, segments: 8, material: 'arm-sleeve' }),
    box('hand', [0.065, 0.04, 0.08], [0.068, 0.56, 0.12], skin, { mirror: true, rotation: [0, 12, 0], material: 'arm-skin' }),
    ...head([0, 0.85, -0.11], skin, hair, style, 0.9),
  ];
}

// ---- standing adult (1.7 m): left arm (+X) bent forward, right arm hanging
function standing(v, H = 1.7) {
  const { skin, top, bottom, shoes = C.black, hair, style } = v;
  const s = H / 1.7;
  const Y = (y) => y * s;
  const p = [
    box('shoe', [0.11, 0.08, 0.25], [0.09, 0.04, 0.035], shoes, { mirror: true, taper: [0.92, 0.8] }),
    cyl('leg', null, Y(0.8), [0.09, Y(0.47), 0], bottom, { mirror: true, radius: undefined, radiusTop: 0.08, radiusBottom: 0.06, segments: 8 }),
    box('hips', [0.32, Y(0.17), 0.22], [0, Y(0.875), 0], bottom),
    box('torso', [0.31, Y(0.46), 0.22], [0, Y(1.18), 0], top, { taper: [1.14, 0.94] }),
    box('collar', [0.15, 0.04, 0.14], [0, Y(1.41), 0], top),
    cyl('neck', 0.052, 0.08, [0, Y(1.435), -0.005], skin, { segments: 8 }),
    tube('arm', [[-0.2, Y(1.38), 0], [-0.215, Y(1.1), 0.0], [-0.205, Y(0.87), 0.025]], [0.058, 0.052, 0.046], top, { segments: 8 }),
    box('hand', [0.075, 0.1, 0.085], [-0.205, Y(0.81), 0.03], skin),
    ...head([0, Y(1.45), -0.01], skin, hair, style, 1, !v.shut),
  ];
  return { p, Y };
}
function standingPassenger(v) {
  const { p, Y } = standing(v);
  const { top, skin } = v;
  p.push(
    tube('arm bent', [[0.2, Y(1.38), 0], [0.215, Y(1.1), -0.01], [0.17, Y(1.15), 0.2]], [0.058, 0.052, 0.046], top, { segments: 8 }),
    box('hand bent', [0.075, 0.085, 0.1], [0.165, Y(1.16), 0.25], skin, { rotation: [0, -10, 0] }),
  );
  return p;
}
function groundStaff(v) {
  const { p: all, Y } = standing({ ...v, style: 'crop', shut: true }, 1.75);
  const p = all.filter((q) => q.name !== 'collar');
  const { top, skin } = v;
  const vest = C.amber, band = '#c8ccd2';
  p.push(
    box('vest', [0.33, Y(0.4), 0.24], [0, Y(1.2), 0], vest, { taper: [1.12, 0.94] }),
    box('vest band', [0.344, 0.04, 0.25], [0, Y(1.08), 0], band, { colorVariance: 0 }),
    box('vest band 2', [0.355, 0.04, 0.25], [0, Y(1.24), 0], band, { colorVariance: 0 }),
    box('vest shoulder', [0.07, 0.03, 0.2], [0.11, Y(1.405), 0], vest, { mirror: true }),
    tube('arm raised', [[0.2, Y(1.38), 0], [0.35, Y(1.36), 0.03], [0.36, Y(1.56), 0.06]], [0.058, 0.052, 0.046], top, { segments: 8 }),
    box('fist', [0.085, 0.09, 0.09], [0.36, Y(1.6), 0.065], skin),
    box('thumb', [0.03, 0.06, 0.035], [0.335, Y(1.665), 0.07], skin),
    // ear defenders
    cyl('ear cup', 0.05, 0.045, [0.128, Y(1.45) + 0.115, -0.01], C.mDark, { mirror: true, rotation: [0, 0, 90], segments: 8 }),
    tor('ear band', 0.135, 0.014, [0, Y(1.45) + 0.13, -0.01], C.mDark, { arc: 180, segments: 8, tubeSegments: 3 }),
  );
  return p;
}

// ---- cabin crew in the Fortal Air uniform: navy suit, coral scarf, cream name badge, hair in a bun under a small cap
const CREW = { skin: C.skin[1], top: C.navy, bottom: C.navyD, hair: HAIR.dark, style: 'bun' };
const scarf = (y, z, lean = 0) => [
  box('scarf', [0.17, 0.05, 0.16], [0, y, z], C.coral, { rotation: [lean, 0, 0], colorVariance: 0 }),
  box('scarf tail', [0.05, 0.11, 0.03], [0.05, y - 0.065, z + 0.09], C.coral, { rotation: [lean, 0, -12], colorVariance: 0 }),
];
const cap = (y, z) => [
  cyl('cap', 0.092, 0.055, [0, y, z], C.navy, { segments: 8, rotation: ROT8 }),
  cyl('cap band', 0.096, 0.02, [0, y - 0.018, z], C.coral, { segments: 8, rotation: ROT8, colorVariance: 0 }),
];
// sitting in a jump seat (same pose as a seated passenger)
function crewSeated() {
  const p = seated(CREW).filter((q) => q.name !== 'collar');
  p.push(...scarf(1.0, -0.13, -8), box('badge', [0.055, 0.028, 0.014], [0.09, 0.9, 0.022], C.cream, { rotation: [-8, 0, 0], colorVariance: 0 }), ...cap(1.035 + 0.285, -0.1));
  return p;
}
// another player's body: standing, no head and no arms (their real head and hands are drawn where they really are)
function crewBody() {
  const { p, Y } = standing(CREW);
  const out = p.filter((q) => ['shoe', 'leg', 'hips', 'torso', 'neck'].includes(q.name));
  out.push(
    ...scarf(Y(1.41), 0, 0),
    box('badge', [0.055, 0.028, 0.014], [0.09, Y(1.28), 0.112], C.cream, { colorVariance: 0 }),
    cyl('shoulder', 0.068, 0.11, [0.2, Y(1.35), 0], C.navy, { mirror: true, rotation: [0, 0, 90], segments: 8 }),
    box('jacket hem', [0.335, 0.04, 0.236], [0, Y(0.975), 0], C.navyD),
  );
  return out;
}
// another player's head: the origin is between the eyes, where their headset is. Faces +Z.
const crewHead = () => [...head([0, -0.112, -0.105], CREW.skin, CREW.hair, CREW.style, 1, false), ...cap(-0.112 + 0.285, -0.105)];
// another player's hand: a mitt with a navy cuff toward the wrist (+Z). The origin is the palm.
const crewHand = () => [
  box('palm', [0.085, 0.05, 0.11], [0, 0, 0], CREW.skin, { taper: [0.9, 1] }),
  box('thumb', [0.03, 0.035, 0.055], [0.05, 0.005, -0.01], CREW.skin, { rotation: [0, -20, 0] }),
  cyl('cuff', 0.05, 0.06, [0, 0, 0.082], C.navy, { rotation: [90, 0, 0], segments: 8 }),
];

const SEATED = {
  a: { skin: C.skin[0], top: '#5b7f6e', bottom: '#3f4a5a', hair: HAIR.dark, style: 'crop', holds: 'phone', look: 'short dark crop, sage top, slate trousers, light skin, a phone in the right hand' },
  b: { skin: C.skin[1], top: '#8d6e8a', bottom: '#4a4f57', hair: HAIR.black, style: 'bob', holds: 'book', look: 'black bob, mauve top, charcoal trousers, a book in the left hand' },
  c: { skin: C.skin[2], top: '#4f7f86', bottom: '#6b5a48', hair: HAIR.auburn, style: 'bun', look: 'auburn bun, teal top, brown trousers' },
  d: { skin: C.skin[3], top: '#6f7fa6', bottom: '#3a3f47', hair: HAIR.black, style: 'curly', look: 'big curly hair, periwinkle top, dark trousers, deep skin' },
};
const seatedSockets = { lap: [0, 0.6, 0.12], head: [0, 1.16, -0.1], handL: [0.085, 0.63, 0.19], handR: [-0.085, 0.63, 0.19], ...ARM };

export const models = [
  ...Object.entries(SEATED).map(([k, v]) => ({
    id: `passenger-seated-${k}`, name: `Passenger Seated ${k.toUpperCase()}`, tags: ['person', 'passenger', 'seated', 'npc'], parts: seated(v),
    desc: `An adult passenger sitting in an economy seat, hands on the lap: ${v.look}.`,
    origin: 'seat floor centre (drops straight into seat-base); faces +Z', sockets: seatedSockets,
  })),
  { id: 'passenger-child-seated', name: 'Passenger Child Seated', tags: ['person', 'passenger', 'child', 'seated', 'npc'],
    parts: seatedChild({ skin: C.skin[1], top: '#7fa3c9', bottom: '#4a5a6a', hair: HAIR.dark, style: 'pigtails' }),
    desc: 'A child sitting in an economy seat (exit-row trouble), legs dangling, head at about 0.95 m.',
    origin: 'seat floor centre; faces +Z', sockets: { lap: [0, 0.56, 0.06], head: [0, 0.96, -0.11], ...ARM_CHILD } },
  { id: 'passenger-standing-a', name: 'Passenger Standing A', tags: ['person', 'passenger', 'standing', 'npc'],
    parts: standingPassenger({ skin: C.skin[2], top: '#7d8a5e', bottom: '#3f4a5a', hair: HAIR.black, style: 'crop' }),
    desc: 'An adult passenger standing in the aisle, left arm bent forward, hand empty (the boarding pass is separate): olive top, short black hair.',
    origin: 'floor centre; faces +Z', sockets: { hand: [0.165, 1.16, 0.25], head: [0, 1.58, -0.01] } },
  { id: 'passenger-standing-b', name: 'Passenger Standing B', tags: ['person', 'passenger', 'standing', 'npc'],
    parts: standingPassenger({ skin: C.skin[0], top: '#9a6f6a', bottom: '#4a4f57', hair: HAIR.blonde, style: 'bob' }),
    desc: 'An adult passenger standing in the aisle, left arm bent forward, hand empty: dusty rose top, blonde bob.',
    origin: 'floor centre; faces +Z', sockets: { hand: [0.165, 1.16, 0.25], head: [0, 1.58, -0.01] } },
  { id: 'ground-staff', name: 'Ground Staff', tags: ['person', 'crew', 'standing', 'npc'],
    parts: groundStaff({ skin: C.skin[1], top: '#4c5a6e', bottom: '#3a4558', hair: HAIR.dark }),
    desc: 'Ground staff at the door: amber hi-vis vest with two grey reflective bands, ear defenders, left arm raised in a thumbs-up.',
    origin: 'floor centre; faces +Z', sockets: { head: [0, 1.62, -0.01] } },
];

models.push(
  { id: 'crew-seated', name: 'Crew Seated', tags: ['person', 'crew', 'seated', 'npc'], parts: crewSeated(),
    desc: 'A cabin crew member in the Fortal Air uniform sitting in a jump seat: navy suit, coral scarf, cream badge, hair in a bun under a small navy cap.',
    origin: 'seat floor centre, hips at y 0.43 (lift it to the jump seat pad); faces +Z', sockets: { head: [0, 1.16, -0.1], ...ARM } },
  { id: 'crew-body', name: 'Crew Body', tags: ['person', 'crew', 'player', 'avatar'], parts: crewBody(),
    desc: 'The body of another player: standing in the Fortal Air uniform, with no head and no arms (head and hands are separate and follow the real ones).',
    origin: 'floor centre; faces +Z', sockets: { neck: [0, 1.48, 0] } },
  { id: 'crew-head', name: 'Crew Head', tags: ['person', 'crew', 'player', 'avatar'], parts: crewHead(),
    desc: 'The head of another player: hair in a bun under a small navy cap with a coral band.',
    origin: 'between the eyes (where the headset is); faces +Z', sockets: {} },
  { id: 'crew-hand', name: 'Crew Hand', tags: ['person', 'crew', 'player', 'avatar'], parts: crewHand(),
    desc: 'The hand of another player: a mitt with a navy cuff.',
    origin: 'the palm; fingers toward -Z, cuff toward +Z', sockets: {} },
);

// test composite: a seat (base + back + tray) with passenger a, and the child next to it
export const checks = {
  seated: (m) => {
    const seat = (dx) => [...shift(m['seat-base'].parts, [dx, 0, 0]), ...shift(m['seat-back'].parts, [dx, 0.4, -0.19]), ...shift(shift(m['seat-tray'].parts, m['seat-back'].sockets.tray), [dx, 0.4, -0.19])];
    return toSpec({ name: 'Check Seated', desc: 'temp', parts: [...seat(0), ...shift(m['passenger-seated-a'].parts, [0, 0, 0]), ...seat(0.52), ...shift(m['passenger-child-seated'].parts, [0.52, 0, 0])] });
  },
  seated4: (m) => toSpec({ name: 'Check Seated Four', desc: 'temp', parts: ['a', 'b', 'c', 'd'].flatMap((k, i) => shift(m['passenger-seated-' + k].parts, [(i - 1.5) * 0.55, 0, 0])) }),
  standing: (m) => toSpec({ name: 'Check Standing', desc: 'temp', parts: [...shift(m['passenger-standing-a'].parts, [-0.6, 0, 0]), ...m['passenger-standing-b'].parts, ...shift(m['ground-staff'].parts, [0.6, 0, 0])] }),
};
