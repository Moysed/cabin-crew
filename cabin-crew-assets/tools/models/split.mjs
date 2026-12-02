// Group 1: the four approved models split into the pieces the game moves. Shapes and colours unchanged.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shift, rotV, sub, lathe, cyl, C, GRIP_UP } from '../lib.mjs';

const specs = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'specs');
const load = (f) => JSON.parse(readFileSync(join(specs, f + '.json'), 'utf8'));
const seat = load('seat'), door = load('door'), cart = load('cart'), ext = load('extinguisher'), lav = load('lavatory'), dbelt = load('demo-belt');
const pick = (spec, names) => {
  const out = spec.parts.filter((p) => names.includes(p.name));
  if (out.length !== names.length) throw new Error('missing part in ' + spec.name + ': ' + names.filter((n) => !out.some((p) => p.name === n)));
  return structuredClone(out);
};
const rest = (spec, names) => structuredClone(spec.parts.filter((p) => !names.includes(p.name)));
const neg = (v) => v.map((x) => -x);

// ---- seat
const HINGE = [0, 0.4, -0.19];
const trayP = seat.parts.find((p) => p.name === 'tray table');
const TRAY_EDGE = sub(trayP.position, rotV([0, trayP.size[1] / 2, 0], trayP.rotation));
const seatBack = ['back', 'lumbar pad', 'back bolster', 'headrest', 'headrest wing', 'headrest cover', 'cover stripe', 'back shell', 'seat pocket', 'safety card'];
const seatTray = ['tray table', 'tray latch'];
// shared planes flickered: the back shell's ends lay 0.4 mm off the back's, the cover stripe 0.3 mm off the cover's
// back; the shell now reaches 4 mm past the back at both ends and the stripe stands 3 mm proud of the cover
const seatBackFix = { 'back shell': { size: [0.405, 0.648, 0.03] }, 'cover stripe': { size: [0.316, 0.02, 0.112] } };
const seatBackParts = pick(seat, seatBack).map((p) => ({ ...p, ...seatBackFix[p.name] }));
const seatM = { roughness: 0.9, metalness: 0 };

// ---- door
const LEAF_O = [-0.53, 0, 0];
const PIVOT = [0.33, 0.56, 0.1];
const HANDLE = [0, 1.0, 0.15];
const frameN = ['frame left', 'frame top', 'sill', 'exit sign', 'exit sign arrow'];
const leverN = ['lever arm', 'lever knob'];
const handleN = ['handle bar', 'handle grip'];
const leafParts = rest(door, [...frameN, ...leverN, ...handleN]).map((p) => (p.name === 'status lamp' ? { ...p, material: 'status-lamp' }
  // the livery stripe stands 2 mm proud of the slab's edges too (flush with them the red flickered through the cream)
  : p.name === 'livery stripe' ? { ...p, size: [1.064, p.size[1], p.size[2]] }
  // and the slide pack's underside 4 mm above the slab's (they shared a plane)
  : p.name === 'slide pack' ? { ...p, size: [p.size[0], 0.336, p.size[2]], position: [p.position[0], 0.212, p.position[2]] } : p));
const inLeaf = (v) => sub(v, LEAF_O);

// ---- lavatory: its bi-fold door comes out so a hand can push it open (the leaves fold in at the middle)
const LAV_FACE = 0.335; // the door's plane (the leaves' middle)
const LAV_HINGE = [0.0225, 0, LAV_FACE]; // the first leaf's hinge on the left post (its outer edge)
const lavLeaf = ['door leaf'];
const lavCentre = ['fold hinge', 'handle plate', 'handle', 'slider frame', 'slider vacant', 'no smoking disc', 'cigarette', 'cigarette tip', 'no smoking ring', 'no smoking bar'];

// ---- cart
const drinks = { water: ['water bottle', 'water cap'], juice: ['juice carton', 'juice carton top', 'juice label'], coffee: ['coffee pot', 'coffee pot band', 'coffee pot handle'] };
const TOP = 0.925;
const cartM = { roughness: 0.85, metalness: 0 };

export const models = [
  {
    id: 'seat-base', name: 'Seat Base', material: seatM,
    desc: 'Economy seat without its back: legs, pan, cushion, armrests, belt. 0.46 m wide, cushion top at 0.43 m. Faces +Z.',
    tags: ['seat', 'prop', 'kitbash'],
    parts: rest(seat, [...seatBack, ...seatTray]),
    origin: 'floor centre; front faces +Z',
    sockets: { back: HINGE, sit: [0, 0.43, 0], belt: [0, 0.453, 0.1] },
  },
  {
    id: 'seat-back', name: 'Seat Back', material: seatM,
    desc: 'Economy seat back with headrest, cover, pocket and card, drawn upright as approved (leaning 8 deg). Origin at the recline hinge.',
    tags: ['seat', 'prop', 'kitbash'],
    parts: shift(seatBackParts, neg(HINGE)),
    origin: 'recline hinge (seat-base socket back); rotate about local X to recline',
    sockets: { tray: sub(TRAY_EDGE, HINGE) },
  },
  {
    id: 'seat-tray', name: 'Seat Tray', material: seatM,
    desc: 'The tray table and its latch, drawn stowed against the seat back. Origin at its lower edge, the hinge.',
    tags: ['seat', 'tray', 'prop'],
    parts: shift(pick(seat, seatTray), neg(TRAY_EDGE)),
    origin: 'lower edge centre = hinge (seat-back socket tray); rotate about local X to lower it',
    sockets: {},
  },
  {
    id: 'door-frame', name: 'Door Frame', material: seatM,
    desc: 'The cabin door frame, sill and exit sign. 1.24 m wide, 2.23 m tall. The cabin side faces +Z.',
    tags: ['door', 'prop', 'kitbash'],
    parts: pick(door, frameN),
    origin: 'floor centre; cabin side faces +Z',
    sockets: { leaf: LEAF_O, sign: [0, 2.16, 0.045] },
  },
  {
    id: 'door-leaf', name: 'Door Leaf', material: seatM,
    desc: 'The door leaf: slab, panels, porthole, status lamp, handle mounts, arming plate, slide pack, assist handle. Origin on the hinge edge at the floor.',
    tags: ['door', 'prop', 'kitbash'],
    parts: shift(leafParts, neg(LEAF_O)),
    origin: 'floor on the hinge edge (door-frame socket leaf); swing about local Y',
    recolour: { 'status-lamp': 'the red status lamp (material name status-lamp)' },
    sockets: { lamp: inLeaf([0, 1.24, 0.11]), lever: inLeaf(PIVOT), handle: inLeaf(HANDLE), window: inLeaf([0, 1.5, 0.08]) },
  },
  {
    id: 'door-lever', name: 'Door Lever', material: seatM,
    desc: 'The arming lever arm and amber knob, pointing down (disarmed). Origin at the pivot.',
    tags: ['door', 'lever', 'prop'],
    parts: shift(pick(door, leverN), neg(PIVOT)),
    origin: 'pivot (door-leaf socket lever); rotate about local Z, 180 deg = armed (up, red side)',
    sockets: { knob: sub([0.33, 0.4, 0.17], PIVOT) },
  },
  {
    id: 'door-handle', name: 'Door Handle', material: seatM,
    desc: 'The big door handle bar with its red grip. Origin at the bar centre.',
    tags: ['door', 'handle', 'prop'],
    parts: shift(pick(door, handleN), neg(HANDLE)),
    origin: 'bar centre (door-leaf socket handle)',
    sockets: { grab: [0, 0, 0.0] },
  },
  {
    id: 'cart-body', name: 'Cart Body', material: cartM,
    desc: 'The drinks cart without the drinks, with both pedals and the cup stacks. 0.32 m wide, 0.84 m long, 0.99 m high. The brake end faces +Z.',
    tags: ['cart', 'trolley', 'prop', 'kitbash'],
    parts: rest(cart, Object.values(drinks).flat()),
    origin: 'floor centre; brake end faces +Z',
    sockets: { water: [0, TOP, 0.2], juice: [0, TOP, 0], coffee: [0, TOP, -0.2], brake: [-0.07, 0.07, 0.385], release: [0.07, 0.07, 0.385], cups: [-0.09, 1.035, 0.02], push: [0, 0.99, 0.4], pushBack: [0, 0.99, -0.4] },
  },
  {
    id: 'water-bottle', name: 'Water Bottle', material: cartM,
    desc: 'A water bottle from the cart, 0.22 m tall. Origin at its base.',
    tags: ['bottle', 'drink', 'held', 'grab'],
    parts: shift(pick(cart, drinks.water), [0, -TOP, -0.2]),
    grip: { position: [0, 0.1, 0], rotation: GRIP_UP },
    origin: 'base centre', sockets: { pour: [0, 0.222, 0] },
  },
  {
    id: 'juice-carton', name: 'Juice Carton', material: cartM,
    desc: 'An orange juice carton from the cart, 0.21 m tall. Origin at its base.',
    tags: ['carton', 'drink', 'held', 'grab'],
    parts: shift(pick(cart, drinks.juice), [0, -TOP, 0]),
    grip: { position: [0, 0.09, 0], rotation: GRIP_UP },
    origin: 'base centre', sockets: { pour: [0, 0.21, 0] },
  },
  {
    id: 'coffee-pot', name: 'Coffee Pot', material: cartM,
    desc: 'The coffee pot from the cart, handle on +X. Origin at its base.',
    tags: ['coffee', 'drink', 'held', 'grab'],
    parts: shift(pick(cart, drinks.coffee), [0, -TOP, 0.2]),
    grip: { position: [0.1, 0.085, 0], rotation: GRIP_UP },
    origin: 'base centre; handle on +X', sockets: { pour: [-0.05, 0.17, 0] },
  },
  {
    id: 'cup', name: 'Cup', material: cartM,
    desc: 'One paper cup like the ones stacked on the cart, 9 cm tall. Origin at its base.',
    tags: ['cup', 'drink', 'held', 'grab'],
    parts: [
      lathe('cup', [[0, 0], [0.027, 0], [0.036, 0.09], [0.03, 0.09], [0.022, 0.016], [0, 0.016]], [0, 0, 0], C.paper),
      cyl('cup band', null, 0.022, [0, 0.056, 0], C.navy, { radius: undefined, radiusTop: 0.0356, radiusBottom: 0.0334 }),
    ],
    grip: { position: [0, 0.045, 0], rotation: GRIP_UP },
    origin: 'base centre', sockets: { fill: [0, 0.07, 0] },
  },
  {
    id: 'lavatory-shell', name: 'Lavatory Shell', material: lav.material,
    desc: 'The lavatory without its door leaves and the parts on the door middle: the block, posts, head, waste flap.',
    tags: ['lavatory', 'station', 'kitbash'],
    // the block is hollow behind the door (a small room: walls, toilet, basin, mirror, light) so the door folds into it
    parts: [
      ...rest(lav, [...lavLeaf, 'door leaf 2', ...lavCentre, 'block']),
      { name: 'block', shape: 'box', size: [0.6, 2, 0.65], position: [-0.3, 1, 0], color: '#dcd6c8' },
      { name: 'room side', shape: 'box', size: [0.03, 2, 0.65], position: [0.585, 1, 0], color: '#dcd6c8' },
      { name: 'room back', shape: 'box', size: [0.57, 2, 0.03], position: [0.285, 1, -0.31], color: '#cfc8b6' },
      // (ceiling and floor stop at the room back's inner face: flush with its outer face they flickered)
      { name: 'room ceiling', shape: 'box', size: [0.57, 0.05, 0.59], position: [0.285, 1.975, 0], color: '#e9e4d8' },
      { name: 'room floor', shape: 'box', size: [0.57, 0.02, 0.59], position: [0.285, 0.01, 0], color: '#8a8f96' },
      { name: 'toilet base', shape: 'box', size: [0.28, 0.38, 0.3], position: [0.3, 0.19, -0.14], color: '#eeeeea' },
      { name: 'toilet seat', shape: 'box', size: [0.34, 0.04, 0.36], position: [0.3, 0.4, -0.12], color: '#f6f6f2' },
      { name: 'basin', shape: 'box', size: [0.2, 0.08, 0.16], position: [0.47, 0.85, -0.2], color: '#c8ccd2' },
      { name: 'mirror', shape: 'box', size: [0.4, 0.35, 0.01], position: [0.3, 1.45, -0.29], color: '#b9c6cc' },
      { name: 'room light', shape: 'box', size: [0.3, 0.02, 0.2], position: [0.3, 1.94, -0.1], color: '#fff6d8' },
    ],
    origin: 'bottom centre (as lavatory); door faces +Z',
    sockets: { hinge: LAV_HINGE, fold: [0.3, 0, LAV_FACE] },
  },
  {
    id: 'lav-leaf', name: 'Lavatory Door Leaf', material: lav.material,
    desc: 'One leaf of the bi-fold lavatory door, flat (the game turns it). 0.275 x 1.88 m.',
    tags: ['lavatory', 'door', 'prop'],
    parts: pick(lav, lavLeaf).map((p) => ({ ...p, position: [0.1375, p.position[1], 0], rotation: [0, 0, 0] })),
    origin: 'its hinge edge at the floor; it reaches +X; face +Z',
  },
  {
    id: 'lav-door-centre', name: 'Lavatory Door Middle', material: lav.material,
    desc: 'What sits on the fold of the lavatory door: the fold hinge, the handle and its plate, the vacant/occupied slider, the no-smoking sign.',
    tags: ['lavatory', 'door', 'handle', 'prop'],
    parts: shift(pick(lav, lavCentre), [-0.3, 0, -LAV_FACE]),
    origin: 'the fold line at the floor, on the door plane; face +Z',
    sockets: { handle: [0, 1.0, 0.065] },
  },
  {
    id: 'extinguisher-body', name: 'Fire Extinguisher Without Pin', material: ext.material,
    desc: 'The extinguisher with its safety pin taken out (the pin is ext-pin, put on at the pin socket and pulled out by a hand).',
    tags: ['extinguisher', 'fire', 'prop'],
    parts: rest(ext, ['safety pin']),
    grip: ext.grip,
    origin: 'base centre; nozzle points +Z', sockets: { nozzle: [0, 0.35, 0.095], pin: [0.03, 0.392, 0.01] },
  },
  {
    id: 'ext-pin', name: 'Extinguisher Safety Pin', material: ext.material,
    desc: 'The safety pin ring of the extinguisher, on its own.',
    tags: ['extinguisher', 'fire', 'prop'],
    parts: shift(pick(ext, ['safety pin']), [-0.03, -0.392, -0.01]),
    origin: 'the pin ring centre',
  },
  {
    id: 'demo-belt-l', name: 'Demo Belt Tongue Half', material: dbelt.material,
    desc: 'The safety demo belt, the half with the metal tongue (one hand holds it). Fastened, demo-belt-r sits at x +0.03.',
    tags: ['demo', 'belt', 'prop'],
    parts: pick(dbelt, ['strap', 'tongue']),
    grip: dbelt.grip,
    origin: 'as demo-belt (the middle of the fastened belt)', sockets: { tip: [-0.01, 0, 0], buckle: [0.03, 0, 0] },
  },
  {
    id: 'demo-belt-r', name: 'Demo Belt Buckle Half', material: dbelt.material,
    desc: 'The safety demo belt, the half with the buckle and its lift flap (the other hand holds it).',
    tags: ['demo', 'belt', 'prop'],
    parts: shift(pick(dbelt, ['strap 2', 'buckle', 'lift flap', 'flap grip']), [-0.03, 0, 0]),
    origin: 'the buckle middle', sockets: { slot: [-0.055, 0, 0] },
  },
  {
    id: 'extinguisher', name: 'Fire Extinguisher', rawSpec: ext,
    grip: ext.grip,
    origin: 'base centre; nozzle points +Z', sockets: { nozzle: [0, 0.35, 0.095], pin: [0.03, 0.392, 0.01] },
  },
];
