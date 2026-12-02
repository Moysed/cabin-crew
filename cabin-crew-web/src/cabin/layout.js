// The cabin as plain data: where every thing a crew member can reach sits, in the cabin frame of
// PROTOCOL.md section 6 (metres, +Y up, aisle along Z, nose at -Z, left (L doors, seats A B C) is -X,
// origin on the floor in the middle of the cabin). No three.js here: the server can reuse this file
// later for reach checks ("was that hand really on the L1 lever?").

import { cabinPlan } from '../../../cabin-crew-core/src/cabin-plan.js';
import { PAGE_VENUE, venueCabin } from '../venue.js';
/** This page's cabin plan (core cabin-plan.js), from its venue: a short cabin where the whole one does not fit. */
export const PLAN = cabinPlan(venueCabin(PAGE_VENUE));
/** How far the aft end (lavatories, doors 2, aft galley) moves up in a short cabin: the seat rows it leaves out. */
const AFT = (8 - PLAN.rows) * 0.8;

export const CABIN = {
  halfWidth: 1.95, // inner face of the side walls
  front: -5.0, // inner face of the forward bulkhead
  rear: 5.6 - AFT, // inner face of the aft bulkhead (the aft end as on a classic A320: lavatories, then doors 2, then the aft galley)
  height: 2.3,
  eye: 1.6,
};

export const ROWS = PLAN.rows;
export const SEAT_X = { A: -1.55, B: -1.05, C: -0.55, D: 0.55, E: 1.05, F: 1.55 };
export const SEAT = { width: 0.46, depth: 0.46, cushionY: 0.42, backTop: 1.1 };
export const rowZ = (row) => -2.8 + (row - 1) * 0.8;

/** "3C" -> { row: 3, letter: 'C', x, z }; "5" (a bin row) -> { row: 5, letter: null, x: null, z } */
export function seatAt(seat) {
  const m = /^(\d+)([A-F])?$/.exec(String(seat));
  if (!m) return null;
  const row = Number(m[1]);
  const letter = m[2] ?? null;
  return { row, letter, x: letter ? SEAT_X[letter] : null, z: rowZ(row) };
}

// ------------------------------------------------------------------ the models (cabin-crew-assets/manifest.json)
// Sockets are points in a model's own frame (metres, +Y up, the model's front faces +Z). They are copied here so this
// file stays the single source of where things are; build-models.js places each model at the origin named here.
export const SOCKET = {
  wall: { window: [0, 1.13, -0.126], shade: [0, 1.3, -0.1], bin: [0, 1.65, -0.066] }, // wall-module: inner face at z 0
  bin: { door: [0, 0.4, 0.82] }, // bin-module (origin: lower back edge) -> bin-door hinge
  doorFrame: { leaf: [-0.53, 0, 0] },
  doorLeaf: { lamp: [0.53, 1.24, 0.11], lever: [0.86, 0.56, 0.1], handle: [0.53, 1, 0.15], window: [0.53, 1.5, 0.08] },
  seatBase: { back: [0, 0.4, -0.19], sit: [0, 0.43, 0] },
  seatBack: { tray: [0, 0.297, -0.113] },
  seated: { lap: [0, 0.6, 0.12] }, // passenger-seated-*: origin = the seat's floor centre
  standing: { hand: [0.165, 1.16, 0.25] },
  rack: { slots: [[-0.12, 0.3], [0.12, 0.3], [0, 0.86], [0, 1.22]] }, // equipment-rack slot1..4: [x, shelf top]
  jumpSeat: { sit: [0, 0.505, 0.02] },
  cradle: { handset: [0, 0.205, 0.025] },
  galley: { latch: [-0.19, 0.85, 0.29], bay: [-0.37, 0, 0.275], water: [-0.27, 1.19, -0.1], ice: [0.02, 1.04, 0.1] },
  lavatory: { handle: [0.3, 1, 0.413] },
  locker: { blanket: [-0.08, 0.025, 0], sickbag: [0.165, 0.025, 0] },
  cart: { water: [0, 0.925, 0.2], juice: [0, 0.925, 0], coffee: [0, 0.925, -0.2], brake: [-0.07, 0.07, 0.385], cups: [-0.09, 1.035, 0.02] },
};
/** Model heights (manifest sizes), for the middle of a thing that stands on its base. */
export const KIT_H = { extinguisher: 0.43, oxygen: 0.41, first_aid: 0.23, megaphone: 0.22, smoke_hood: 0.29, fire_bag: 0.34, aed: 0.27, torch: 0.2, life_vests: 0.25 };

/** A point p (model frame) of a model turned by yaw about +Y and standing at o, in the cabin frame. */
export function place(o, yaw, p) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: o.x + p[0] * c + p[2] * s, y: (o.y ?? 0) + p[1], z: o.z - p[0] * s + p[2] * c };
}
/** The yaw that turns a model's front (+Z) toward the aisle from a side wall (side -1 = the left wall). */
export const wallYaw = (side) => -side * Math.PI / 2;

export const STATIONS = ['L1', 'R1', 'L2', 'R2'];
// The aft end, after a classic A320 [verify]: behind the last row a lavatory on each side of the aisle (doors facing aft),
// then doors L2 and R2, then the aft galley across the rear bulkhead with a jump seat each side of it.
const LAV_Z0 = 3.2 - AFT, LAV_FACE = LAV_Z0 + 0.65; // lavatory blocks: from the end of the seat rows to their door face
const DOOR2_Z = 4.55 - AFT;
const SIDE = { L: -1, R: 1 }; // -1 = left (-X)

/** One door station: the door itself, its parts and the crew things around it. */
function station(id) {
  const side = SIDE[id[0]];
  const end = id[1] === '1' ? -1 : 1; // -1 = front, +1 = rear
  const z = end < 0 ? -4.2 : DOOR2_Z;
  const wallZ = end < 0 ? CABIN.front : CABIN.rear;
  // the door: door-frame in the side wall (cabin side toward the aisle), door-leaf on the frame's hinge socket.
  // Both sides use the same model turned to face the aisle, so the L leaf hinges on its aft edge and the R leaf on its
  // forward edge, and the lever sits toward the nose on L doors and toward the tail on R doors.
  const yaw = wallYaw(side);
  const frame = { x: side * CABIN.halfWidth, y: 0, z, yaw };
  const leaf = { ...place(frame, yaw, SOCKET.doorFrame.leaf), yaw };
  const onLeaf = (k) => place(leaf, yaw, SOCKET.doorLeaf[k]);
  // the bulkhead things face the aisle: yaw 0 on the front bulkhead, PI on the rear one
  const byaw = end < 0 ? 0 : Math.PI;
  const js = { x: side * 1.3, y: 0, z: wallZ - end * 0.21, yaw: byaw }; // jump-seat: origin floor centre, back plate (z -0.21) on the bulkhead
  const cardAt = { x: side * 1.62, y: 1.0, z: wallZ - end * 0.013, yaw: byaw }; // review-card: origin bottom centre
  const cradle = { x: side * 0.85, y: 1.095, z: wallZ - end * 0.03, yaw: byaw }; // handset-cradle: back on the bulkhead
  // equipment-rack: at the front its back is on the side wall; at the rear on the aft face of the lavatory, beside its door
  const rack = end < 0 ? { x: side * (CABIN.halfWidth - 0.111), y: 0, z: -3.32, yaw } : { x: side * 1.66, y: 0, z: LAV_FACE + 0.111, yaw: 0 };
  return {
    id, side, end,
    door: { x: side * 1.8, z, width: 0.9, height: 1.9, frame, leaf }, // the door panel sits in the side wall
    lever: onLeaf('lever'), // arming lever pivot
    window: onLeaf('window'), // round slide-armed indicator (the porthole)
    handle: onLeaf('handle'), // the big lift handle
    lamp: onLeaf('lamp'), // armed (red) / disarmed (green) lamp
    jumpseat: { ...place(js, byaw, SOCKET.jumpSeat.sit), model: js }, // the seat pad
    card: { ...place(cardAt, byaw, [0, 0.116, 0]), model: cardAt }, // silent review card beside the jump seat
    handset: { ...place(cradle, byaw, SOCKET.cradle.handset), cradle },
    board: { x: side * 1.15, y: 1.78, z: wallZ - end * 0.03 }, // the 3D HUD board (MR)
    // on the side wall between the door frame and row 1 / row 8; shelves: the shelf top under each kit item, in rack order
    rack: { ...rack, width: 0.52, shelves: SOCKET.rack.slots.map(([, y]) => y) },
    stand: { x: side * 0.8, z: z - end * 0.25, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2 }, // where the crew member stands, facing their door
  };
}
export const STATION = Object.fromEntries(STATIONS.map((s) => [s, station(s)]));

// The kit at each station, in rack order: the rules' own list.
export { STATION_KIT as KIT } from '../../../cabin-crew-core/src/flight.js';
import { STATION_KIT as KIT } from '../../../cabin-crew-core/src/flight.js';

/** Where an equipment item ("L1:extinguisher") sits on its rack, or null. */
export function itemAt(itemId) {
  const [st, kind] = String(itemId).split(':');
  const s = STATION[st];
  const i = KIT[st]?.indexOf(kind) ?? -1;
  if (!s || i < 0) return null;
  const [sx, sy] = SOCKET.rack.slots[i];
  const base = place(s.rack, s.rack.yaw, [sx, sy, 0]); // where the model stands; x y z is its middle
  return { x: base.x, y: base.y + KIT_H[kind] / 2, z: base.z, base: base.y, yaw: s.rack.yaw };
}

// The front galley: the galley model mirrored left to right, so its drinks cart bay is on the side where the cart parks
// (CART_HOME, x +0.82). gal(p): a galley socket in the cabin frame.
const GALLEY_AT = { x: 0, y: 0, z: CABIN.front + 0.275, mirror: true };
const gal = ([x, y, z]) => ({ x: GALLEY_AT.x - x, y, z: GALLEY_AT.z + z });
export const GALLEY = {
  x0: -0.565, x1: 0.565, z0: CABIN.front, z1: -4.44, height: 1.05, model: GALLEY_AT, upper: { x: 0, y: 1.35, z: CABIN.front },
  latch: gal(SOCKET.galley.latch),
  // for the battery fire: a water bottle standing in the sink, the ice bucket on the worktop (x y z: their middles)
  tag: { x: -0.35, y: 1.03, z: -4.425 }, // a spare bag tag hanging from the worktop edge (its loop: the hang point)
  water: { ...gal(SOCKET.galley.water), y: 1.045 + 0.111, base: 1.045 }, ice: { ...gal(SOCKET.galley.ice), y: 1.04 + 0.12, base: 1.04 },
};
// The two aft lavatories, outboard behind the last row, doors facing aft toward doors 2. The left one (lav D) is the one
// the crew checks (its door folds in); the right one (lav E) is its mirror image and stays shut.
const LAV_AT = { x: -1.35, y: 0, z: LAV_Z0 + 0.325, yaw: 0 };
export const LAV = { x0: -1.95, x1: -0.75, z0: LAV_Z0, z1: LAV_FACE, height: 2.1, model: LAV_AT, handle: place(LAV_AT, 0, SOCKET.lavatory.handle) };
export const LAV2 = { x0: 0.75, x1: 1.95, z0: LAV_Z0, z1: LAV_FACE, height: 2.1, model: { x: 1.35, y: 0, z: LAV_Z0 + 0.325, yaw: 0, mirror: true } };
// The aft galley: the galley model across the rear bulkhead between the jump seats (still: nothing in it is used yet)
export const AFT_GALLEY = { x0: -0.565, x1: 0.565, z0: CABIN.rear - 0.56, z1: CABIN.rear, model: { x: 0, y: 0, z: CABIN.rear - 0.275, yaw: Math.PI } };
/** The solid blocks a body or the cart cannot pass through. */
export const BLOCKS = [GALLEY, LAV, LAV2, AFT_GALLEY];
// Overhead bins over each seat block, |x| from inner to the wall: the bin-module on its wall-module socket
export const BINS = { y0: 1.65, y1: 2.05, inner: 1.21 };

// The safety-demo props, in the order they are shown. No stand in the aisle (a real crew has none: Mond 2026-11-24):
// they lie flat on top of the drinks cart, which waits at the front galley by door L1 and the first rows, and the
// crew take them from there. DEMO_ON_CART: [x, z] on the cart's top (its frame: the long side along z), beside the
// drinks (x 0) and clear of the cups (x -0.09, z -0.06 .. 0.12) and the meal carrier's spot (z 0.33).
export const DEMO_ORDER = ['belt', 'exits', 'mask', 'vest', 'card', 'devices'];
// Each at least 0.18 m from the next, more than a hand's 0.16 m reach (hands.js), so a hand on one never takes its
// neighbour (the exits card, pointed at and never taken, most of all).
export const DEMO_ON_CART = { belt: [0.1, -0.3], mask: [0.1, -0.12], vest: [0.1, 0.06], card: [0.1, 0.24], exits: [-0.09, -0.28], devices: [-0.1, 0.3] };
export const DEMO_TOP = 1.045; // just above the cart's top (the cups stand at 1.035)
/** Where a demo prop lies while the cart is at home (world, the cabin frame); the model look keeps them on the cart itself. */
export const demoAt = (id) => {
  const [x, z] = DEMO_ON_CART[id];
  return { x: CART_HOME.x + x, y: DEMO_TOP, z: CART_HOME.z + z };
};

/** Where a cabin fault (from world.secure.faults) shows, by its kind. */
export function faultAt(fault) {
  const s = seatAt(fault.seat);
  if (!s) return null;
  const side = s.x == null ? -1 : Math.sign(s.x);
  switch (fault.kind) {
    // the seat's own back, reclined about its hinge (seat-base socket back: aft of the seat, the seats face the nose)
    case 'seatback': return { x: s.x, y: 0.75, z: s.z + 0.3 };
    // the tray table in front of that seat, on the back of the seat ahead (row 1 has none ahead: its own tray, behind it)
    case 'tray': { const row = s.row > 1 ? s.row - 1 : s.row; return { x: s.x, y: 0.7, z: rowZ(row) + 0.43, row }; }
    case 'belt': return lapOf(s);
    case 'bag': return { x: side * 0.12, y: 0.14, z: s.z };
    // the window shade of that row, pulled down in the window reveal
    case 'shade': return { x: side * (CABIN.halfWidth + 0.05), y: 1.13, z: s.z };
    // the left bin of that row, its door swung up toward the aisle
    case 'bin': return { x: -(BINS.inner - 0.18), y: 1.98, z: s.z };
    case 'device': { const l = lapOf(s); return { ...l, y: l.y + 0.1 }; } // a laptop on the lap
    default: return { x: s.x ?? 0, y: 0.6, z: s.z };
  }
}

/** How far an open bin door is turned about its hinge (negative: up and toward the aisle). */
export const BIN_OPEN = -1.2;
/** A seated passenger's lap (passenger-seated socket lap, turned to face the nose). */
function lapOf(s) { return { x: s.x, y: SOCKET.seated.lap[1], z: s.z - SOCKET.seated.lap[2] }; }

/** The burning device, at the fire's seat: on the lap (its middle). */
export function fireAt(fire) {
  const s = seatAt(fire?.seat);
  return s ? { ...lapOf(s), y: SOCKET.seated.lap[1] + 0.015 } : null;
}

/** The passenger beside the fire (move_passengers): the neighbouring seat in the same block of three. */
export function fireNeighbour(seat) {
  const s = seatAt(seat);
  if (!s?.letter) return null;
  const letters = 'ABCDEF', i = letters.indexOf(s.letter);
  return `${s.row}${letters[i % 3 === 2 ? i - 1 : i + 1]}`;
}

// ------------------------------------------------------------------ passengers and their trouble
export const EXIT_ROW = PLAN.exitRow; // (core flight.js draws the passengers from the same plan)

/** A passenger figure: a box body (unit height, scaled) and a ball head. */
export const PAX = {
  w: 0.36, d: 0.24, headR: 0.1,
  sit: { bodyY: 0.77, bodyH: 0.55, headY: 1.15, labelY: 1.42 },
  stand: { bodyY: 0.7, bodyH: 1.4, headY: 1.52, labelY: 1.84 },
};
/** Where someone sits in a seat ("3C"). */
export function sitAt(seat) {
  const s = seatAt(seat);
  return s?.letter ? { x: s.x, z: s.z, standing: false, seat } : null; // the model's origin is the seat's floor centre
}
/** Where someone stands in the aisle beside a seat's row (the seat mix-up). */
export function standAt(seat) {
  const s = seatAt(seat);
  return s?.letter ? { x: Math.sign(s.x) * 0.13, z: s.z - 0.08, standing: true, seat: null } : null;
}
/** Where someone who steps out of the aisle stands (session.js 'aside'): in the legroom of a free seat ("3D"), clear of the aisle. */
export function asideAt(seat) {
  const s = seatAt(seat);
  return s?.letter ? { x: s.x, z: s.z - 0.36, standing: true, seat: null } : null; // (between the seat's cushion and the seat back in front)
}
/** The boarding pass a passenger holds up, in front of them toward the aisle. */
export function passAt(fig) {
  // standing (facing the nose): in the bent arm's hand (passenger-standing socket hand); seated: held up toward the aisle
  const h = SOCKET.standing.hand;
  return fig.standing ? { x: fig.x - h[0], y: h[1] + 0.04, z: fig.z - h[2] - 0.02 } : { x: fig.x - Math.sign(fig.x) * 0.22, y: 0.98, z: fig.z - 0.2 };
}
/** The open seatbelt (turbulence): the two loose ends on the passenger's lap. */
export function beltAt(seat) {
  const s = seatAt(seat);
  return s?.letter ? lapOf(s) : null;
}

// The exit row: a hatch outline on each wall and a label on the aisle floor
export const EXIT_HATCH = { z: rowZ(EXIT_ROW), y: 1.12, w: 0.62, h: 1.0 };

// The oversized bag stands in the aisle by its owner's row; the ground staff take it at door L1
export const BAG = { w: 0.3, h: 0.82, d: 0.5 }; // (the big check-in case, side on to the aisle: bags.js BIG_CASE, Mond 2026-11-25)
export function bagAt(seat) {
  const s = seatAt(seat);
  return s?.letter ? { x: Math.sign(s.x) * 0.06, y: BAG.h / 2, z: s.z + 0.32 } : null;
}
export const HANDOVER = { x: -1.72, y: 1.0, z: STATION.L1.door.z, staff: { x: -2.35, z: STATION.L1.door.z } };

// ------------------------------------------------------------------ before the flight: the crew room and the jet bridge
// The crew start in a crew room at the gate (the briefing), then walk the jet bridge to door L1. Both sit outside the
// cabin on its left (-X), in the same frame. Walls are plain boxes (like the cabin shell).
const L1Z = -4.2; // = STATION.L1.door.z
/** The jet bridge: from the fuselage outside door L1 to the crew room. Inner faces. */
export const BRIDGE = { x0: -7.7, x1: -2.01, z0: L1Z - 0.8, z1: L1Z + 0.8, height: 2.3 };
/** How much of the jet bridge the cabin scene draws outside door L1 (crew-room.js stub): boarding passengers walk up it. */
export const BRIDGE_STUB = 5.6; // (all of it, to the gate's door: the crew room is the other scene's end of it)
/** The crew room at the gate. Inner faces; its doorway into the jet bridge is on its +X wall. */
export const CREW_ROOM = {
  x0: -12.9, x1: -7.7, z0: -6.8, z1: -1.6, height: 2.6,
  door: { z: L1Z, width: 1.0, height: 2.1 },
  screen: { x: -12.9, y: 1.55, z: L1Z }, // on the far wall, facing +X
  table: { x: -10.3, z: L1Z, top: 1.0 }, // long side along X
  lockers: { x: -10.6, z: -6.8 }, // on the -Z wall, doors toward +Z
  clock: { x: -7.7, y: 2.3, z: -5.6 },
};
// where each crew member stands at the table for the briefing, facing the screen (-X): yaw PI/2 on the PC rig
const SPOT_YAW = Math.PI / 2;
export const ROOM_SPOT = {
  L1: { x: -10.95, z: L1Z - 0.75, yaw: SPOT_YAW }, R1: { x: -10.95, z: L1Z + 0.75, yaw: SPOT_YAW },
  L2: { x: -9.65, z: L1Z - 0.75, yaw: SPOT_YAW }, R2: { x: -9.65, z: L1Z + 0.75, yaw: SPOT_YAW },
};
/** The question card on the table in front of each spot (base centre; the card faces its crew member). */
export const ROOM_CARD = Object.fromEntries(Object.entries(ROOM_SPOT).map(([st, p]) => {
  const side = p.z < L1Z ? -1 : 1;
  return [st, { x: p.x, y: CREW_ROOM.table.top + 0.025, z: L1Z + side * 0.27, yaw: side < 0 ? Math.PI : 0 }];
}));
/** True when a point is outside the cabin: in the jet bridge or the crew room. */
export const offCabin = (p) => p.x < -CABIN.halfWidth - 0.05;
/** Walking this far along the jet bridge takes you into the aircraft (a fade to the cabin). */
export const BRIDGE_END = BRIDGE.x1 - 0.55;
/** Lined up on a real court (MR on tape): you board a step into the jet bridge instead. Its end lies 8.4 m from the
 *  table, more than the Happitat court is wide (7 m): at its mouth it is 3.7 m (the LowPoly plan, 2026-11-17). */
export const BRIDGE_MOUTH = BRIDGE.x0 + 0.5;
/** A venue with no room for the jet bridge outside door L1 (venue.json "bridge": { "length" }) draws only that much of
 *  it, fading into the dark (Mond 2026-11-26: Mond's room, a parked car and a hedge are out there). Where it is cut (x),
 *  or null: the whole bridge. Only the picture: everyone still walks the whole of it, unseen in the dark. */
export const bridgeCut = (bridge) => (bridge?.length > 0 ? BRIDGE.x1 - bridge.length : null);
/** How far before the cut the dark begins: the last of it fades to black. */
export const BRIDGE_DARK = 0.32;

// Where a body (radius r) may stand: the cabin; or the jet bridge, the crew room and the doorway between them.
// The two are separate scenes (a fade between them), so there is no way through door L1. For the PC rig.
const DOOR_ROOM = { x0: CREW_ROOM.x1 - 0.5, x1: BRIDGE.x0 + 0.5, z0: L1Z - CREW_ROOM.door.width / 2, z1: L1Z + CREW_ROOM.door.width / 2 };
const AREAS = [
  { x0: -CABIN.halfWidth, x1: CABIN.halfWidth, z0: CABIN.front, z1: CABIN.rear },
  BRIDGE, CREW_ROOM, DOOR_ROOM,
];
export function canStand(p, r) {
  const inBox = (b) => p.x >= b.x0 + r && p.x <= b.x1 - r && p.z >= b.z0 + r && p.z <= b.z1 - r;
  // a doorway is narrow: the body only needs its middle inside it, the walls on each side still hold
  const inDoor = (b) => p.x >= b.x0 && p.x <= b.x1 && p.z >= b.z0 + r * 0.4 && p.z <= b.z1 - r * 0.4;
  return AREAS.slice(0, 3).some(inBox) || inDoor(DOOR_ROOM);
}

// The drinks cart: parked beside the front galley; its bay plate is on the galley front
import { CART_HOME } from '../../../cabin-crew-core/src/session.js';
export const CART = { w: 0.32, l: 0.72, h: 0.98, home: CART_HOME }; // (the room owns where home is)
export const CART_DRINKS = ['water', 'juice', 'coffee'];
export const CART_BAY = { ...gal(SOCKET.galley.bay), y: 0.5 }; // the drinks cart bay door (the coral band)
export const CART_REACH = 1.5; // serving: the cart within this of me
const SEATS_AISLE = 0.34, SEATS_Z0 = rowZ(1) - 0.45, SEATS_Z1 = rowZ(ROWS) + 0.45; // the aisle between the seat blocks, and where the rows are
/** Keep a cart centre inside the cabin and out of the galley and lavatory blocks. */
export function clampCart(p) {
  const hx = CART.w / 2, hz = CART.l / 2;
  p.x = Math.max(-CABIN.halfWidth + hx + 0.05, Math.min(CABIN.halfWidth - hx - 0.05, p.x));
  p.z = Math.max(CABIN.front + hz + 0.02, Math.min(CABIN.rear - hz - 0.02, p.z));
  for (const b of BLOCKS) {
    if (p.x + hx <= b.x0 || p.x - hx >= b.x1) continue;
    if (b === GALLEY && p.z - hz < b.z1) p.z = b.z1 + hz;
    else if (b !== GALLEY && p.z + hz > b.z0 && p.z - hz < b.z1) p.z = b.z0 - hz;
  }
  // the seat rows: among them it stays in the aisle; outside the aisle it stops against the first (or last) row.
  // (pushed out the shorter way: a cart in the aisle pushed sideways stays in the aisle)
  const inX = Math.abs(p.x) + hx - SEATS_AISLE, front = p.z + hz - SEATS_Z0, rear = SEATS_Z1 - (p.z - hz);
  if (inX > 0 && front > 0 && rear > 0) {
    if (inX <= Math.min(front, rear)) p.x = Math.sign(p.x) * (SEATS_AISLE - hx);
    else if (front < rear) p.z = SEATS_Z0 - hz;
    else p.z = SEATS_Z1 + hz;
  }
  return p;
}

// The rear galley locker: blankets and sick bags (call bells)
// The rear-locker hangs on lav D's side wall that faces the aisle, its pigeonholes toward the aisle (x y z: its middle)
const LOCKER_AT = { x: -0.75 + 0.15, y: 0.45, z: 3.52 - AFT, yaw: Math.PI / 2 };
const lockerAt = (k, h) => { const p = place(LOCKER_AT, LOCKER_AT.yaw, SOCKET.locker[k]); return { ...p, y: p.y + h / 2, base: p.y }; };
export const LOCKER = {
  x: -0.6, y: 0.75, z: 3.52 - AFT, w: 0.32, h: 0.6, d: 0.5, model: LOCKER_AT,
  blanket: lockerAt('blanket', 0.078), sickbag: lockerAt('sickbag', 0.191),
};

// The "fasten seatbelt" signs, hanging from the ceiling at both ends of the seat rows
export const SIGNS = [{ z: -3.3, facing: 1 }, { z: 3.35 - AFT, facing: -1 }];

// Handset calls (PROTOCOL.md section 6): done on the handset, not on an object.
export const CALL_ACTIONS = new Set([
  'pa_arm_doors', 'pa_disarm_doors', 'report_door', 'report_captain_doors', 'report_cabin_ready',
  'report_captain_secure', 'report_fire_out', 'report_defect', 'report_secure', 'call_for_help', 'call_flight_deck',
  'pa_seatbelts',
]);

/**
 * The id of the object an action is done on (the interactable the game screen builds), or null.
 * station: the acting player's station (calls go to their own handset).
 */
export function objectFor(action, target, station = null) {
  if (CALL_ACTIONS.has(action)) return station ? `${station}:handset` : null;
  switch (action) {
    case 'arm_door': case 'disarm_door': return `${target}:lever`;
    case 'crosscheck_door': return `${target}:window`;
    case 'open_door': return `${target}:handle`;
    case 'check_item': return `item:${target}`;
    case 'sit_jumpseat': return `${target}:jumpseat`;
    case 'silent_review': return `${target}:card`;
    case 'fix_fault': return `fault:${target}`;
    case 'secure_galley': return 'galley';
    // the service from scratch (build-models.js): the front coffee maker fills the jug the cart pot is poured from
    case 'brew_coffee': return 'brew:F';
    case 'fill_pot': return 'gal:jug';
    case 'load_cart': return 'gal:pack';
    case 'heat_meals': case 'load_meals': return 'gal:meals';
    case 'check_lav': return 'lav';
    case 'extinguish': case 'pour_water': case 'bag_device': case 'pickup_device': case 'use_ice': case 'monitor_device':
      return 'fire';
    case 'move_passengers': return 'fire:passenger';
    case 'fetch_backup': return 'fire';
    // passengers: the person themselves (a seat, or sit:/stand: in a seat mix-up)
    case 'brief_exit_row': case 'reseat_passenger': case 'answer_call':
    case 'serve_water': case 'serve_juice': case 'serve_coffee': case 'give_blanket': case 'give_sickbag':
      return target ? `pax:${target}` : null;
    case 'check_boarding_pass': return `pass:${target}`;
    case 'tag_bag': return 'bag';
    case 'bag_to_door': return 'bag:door';
    case 'stow_crew_bag': return `crewbag:${String(target).split(':')[0]}`; // (main.js: the bin, once I carry it)
    case 'stow_cart': return 'cart:bay';
    case 'brake_cart': return 'cart:brake';
    case 'fasten_belt': return `belt:${target}`;
    case 'start_briefing': case 'go_to_aircraft': return 'brief:screen';
    case 'answer_safety': case 'sign_in': return target ? `brief:card:${target}` : null;
    case 'search_zone': return target ? `search:${target}` : null;
    default:
      if (action?.startsWith('demo_')) return `demo:${action.slice(5)}`;
      return null;
  }
}

// The security search before boarding (core flight.js SEARCH_ZONES): one spot per zone, where its crew member
// searches. The forward and aft galley stowage, and the overhead bins over rows 1-4 (left) and 5-8 (right).
export const SEARCH_SPOTS = {
  'zone:fwd': { x: 0, y: 1.75, z: CABIN.front + 0.32, w: 0.9, h: 0.4, d: 0.3 },
  // (each over its half of the rows: rows 1-4 and 5-8, or 1-2 and 3-4 in a short cabin)
  'zone:rows1': { x: -1.45, y: 1.85, z: rowZ((1 + ROWS / 2) / 2), w: 0.6, h: 0.3, d: (ROWS / 2 - 1) * 0.8 + 0.2 },
  'zone:rows5': { x: 1.45, y: 1.85, z: rowZ((ROWS / 2 + 1 + ROWS) / 2), w: 0.6, h: 0.3, d: (ROWS / 2 - 1) * 0.8 + 0.2 },
  'zone:aft': { x: 0, y: 1.75, z: CABIN.rear - 0.32, w: 0.9, h: 0.4, d: 0.3 },
};

/** Reach rules from PROTOCOL.md section 6. */
export const REACH = { hand: 0.25, look: 2.5 };
