// Group 1: the four approved models split into the pieces the game moves. Shapes and colours unchanged.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shift, rotV, sub, lathe, cyl, C, GRIP_UP } from '../lib.mjs';

const specs = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'specs');
const load = (f) => JSON.parse(readFileSync(join(specs, f + '.json'), 'utf8'));
const seat = load('seat'), door = load('door'), cart = load('cart'), ext = load('extinguisher');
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
const seatM = { roughness: 0.9, metalness: 0 };

// ---- door
const LEAF_O = [-0.53, 0, 0];
const PIVOT = [0.33, 0.56, 0.1];
const HANDLE = [0, 1.0, 0.15];
const frameN = ['frame left', 'frame top', 'sill', 'exit sign', 'exit sign arrow'];
const leverN = ['lever arm', 'lever knob'];
const handleN = ['handle bar', 'handle grip'];
const leafParts = rest(door, [...frameN, ...leverN, ...handleN]).map((p) => (p.name === 'status lamp' ? { ...p, material: 'status-lamp' } : p));
const inLeaf = (v) => sub(v, LEAF_O);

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
    parts: shift(pick(seat, seatBack), neg(HINGE)),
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
    id: 'extinguisher', name: 'Fire Extinguisher', rawSpec: ext,
    grip: ext.grip,
    origin: 'base centre; nozzle points +Z', sockets: { nozzle: [0, 0.35, 0.095], pin: [0.03, 0.392, 0.01] },
  },
];
