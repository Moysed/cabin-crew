// The cabin as plain data: where every thing a crew member can reach sits, in the cabin frame of
// PROTOCOL.md section 6 (metres, +Y up, aisle along Z, nose at -Z, left (L doors, seats A B C) is -X,
// origin on the floor in the middle of the cabin). No three.js here: the server can reuse this file
// later for reach checks ("was that hand really on the L1 lever?").

export const CABIN = {
  halfWidth: 1.95, // inner face of the side walls
  front: -5.0, // inner face of the forward bulkhead
  rear: 5.0, // inner face of the aft bulkhead
  height: 2.3,
  eye: 1.6,
};

export const ROWS = 8;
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

export const STATIONS = ['L1', 'R1', 'L2', 'R2'];
const SIDE = { L: -1, R: 1 }; // -1 = left (-X)

/** One door station: the door itself, its parts and the crew things around it. */
function station(id) {
  const side = SIDE[id[0]];
  const end = id[1] === '1' ? -1 : 1; // -1 = front, +1 = rear
  const z = 4.2 * end;
  const wallZ = end < 0 ? CABIN.front : CABIN.rear;
  return {
    id, side, end,
    door: { x: side * 1.8, z, width: 0.9, height: 1.9 }, // the door panel sits in the side wall
    lever: { x: side * 1.84, y: 0.9, z: z + 0.25 }, // arming lever
    window: { x: side * 1.86, y: 1.5, z: z - 0.2 }, // round slide-armed indicator
    handle: { x: side * 1.83, y: 1.15, z: z - 0.12 }, // the big lift handle
    jumpseat: { x: side * 1.3, y: 0.5, z: wallZ - end * 0.22 }, // folds down from the bulkhead
    card: { x: side * 1.3, y: 1.0, z: wallZ - end * 0.04 }, // silent review card above the jump seat
    handset: { x: side * 0.85, y: 1.3, z: wallZ - end * 0.06 },
    board: { x: side * 1.15, y: 1.78, z: wallZ - end * 0.03 }, // the 3D HUD board (MR)
    rack: { x: side * 1.88, z: end * 3.42, width: 0.6, shelves: [0.55, 0.85, 1.15, 1.45] }, // on the side wall between the door and row 1 / row 8
    stand: { x: side * 0.8, z: end * 3.95, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2 }, // where the crew member stands, facing their door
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
  return { x: s.rack.x - s.side * 0.08, y: s.rack.shelves[i] + 0.09, z: s.rack.z + s.end * 0.17 };
}

export const GALLEY = {
  x0: -0.55, x1: 0.55, z0: CABIN.front, z1: -4.45, height: 1.05, latch: { x: 0, y: 0.85, z: -4.42 },
  water: { x: -0.35, y: 1.16, z: -4.62 }, ice: { x: 0.35, y: 1.13, z: -4.62 }, // for the battery fire
};
export const LAV = { x0: -0.6, x1: 0.6, z0: 4.35, z1: CABIN.rear, height: 2.1, handle: { x: 0.3, y: 1.0, z: 4.32 } };
export const BINS = { y0: 1.72, y1: 2.12, inner: 1.15 }; // overhead bins over each seat block, |x| from inner to the wall

// The demo stand at the head of the aisle: six props in the order they are shown, two per shelf.
export const DEMO_ORDER = ['belt', 'exits', 'mask', 'vest', 'card', 'devices'];
export const DEMO_STAND = { x: 0, z: -3.55 };
export const demoAt = (id) => {
  const i = DEMO_ORDER.indexOf(id);
  return { x: DEMO_STAND.x + (i % 2 ? 0.16 : -0.16), y: 1.45 - Math.floor(i / 2) * 0.3, z: DEMO_STAND.z };
};

/** Where a cabin fault (from world.secure.faults) shows, by its kind. */
export function faultAt(fault) {
  const s = seatAt(fault.seat);
  if (!s) return null;
  const side = s.x == null ? -1 : Math.sign(s.x);
  switch (fault.kind) {
    case 'seatback': return { x: s.x, y: 0.8, z: s.z + 0.34 };
    case 'tray': return { x: s.x, y: 0.68, z: s.z - 0.32 };
    case 'belt': return { x: s.x - 0.1, y: 0.5, z: s.z - 0.14 };
    case 'bag': return { x: side * 0.12, y: 0.15, z: s.z };
    case 'shade': return { x: side * (CABIN.halfWidth - 0.02), y: 1.3, z: s.z };
    case 'bin': return { x: -(BINS.inner - 0.12), y: BINS.y0 - 0.1, z: s.z };
    case 'device': return { x: s.x + 0.1, y: 0.52, z: s.z + 0.06 };
    default: return { x: s.x ?? 0, y: 0.6, z: s.z };
  }
}

/** The burning device, at the fire's seat. */
export function fireAt(fire) {
  const s = seatAt(fire?.seat);
  return s ? { x: s.x, y: 0.5, z: s.z } : null;
}

/** The passenger beside the fire (move_passengers): the neighbouring seat in the same block of three. */
export function fireNeighbour(seat) {
  const s = seatAt(seat);
  if (!s?.letter) return null;
  const letters = 'ABCDEF', i = letters.indexOf(s.letter);
  return `${s.row}${letters[i % 3 === 2 ? i - 1 : i + 1]}`;
}

// ------------------------------------------------------------------ passengers and their trouble
export { EXIT_ROW } from '../../../cabin-crew-core/src/flight.js';
import { EXIT_ROW } from '../../../cabin-crew-core/src/flight.js';

/** A passenger figure: a box body (unit height, scaled) and a ball head. */
export const PAX = {
  w: 0.36, d: 0.24, headR: 0.1,
  sit: { bodyY: 0.77, bodyH: 0.55, headY: 1.15, labelY: 1.42 },
  stand: { bodyY: 0.7, bodyH: 1.4, headY: 1.52, labelY: 1.84 },
};
/** Where someone sits in a seat ("3C"). */
export function sitAt(seat) {
  const s = seatAt(seat);
  return s?.letter ? { x: s.x, z: s.z + 0.03, standing: false, seat } : null;
}
/** Where someone stands in the aisle beside a seat's row (the seat mix-up). */
export function standAt(seat) {
  const s = seatAt(seat);
  return s?.letter ? { x: Math.sign(s.x) * 0.13, z: s.z - 0.08, standing: true, seat: null } : null;
}
/** The boarding pass a passenger holds up, in front of them toward the aisle. */
export function passAt(fig) {
  return fig.standing ? { x: fig.x, y: 1.22, z: fig.z - 0.2 } : { x: fig.x - Math.sign(fig.x) * 0.22, y: 0.98, z: fig.z - 0.2 };
}
/** The open seatbelt (turbulence): hanging off the aisle side of the seat. */
export function beltAt(seat) {
  const s = seatAt(seat);
  return s?.letter ? { x: s.x - Math.sign(s.x) * 0.2, y: 0.46, z: s.z - 0.12 } : null;
}

// The exit row: a hatch outline on each wall and a label on the aisle floor
export const EXIT_HATCH = { z: rowZ(EXIT_ROW), y: 1.12, w: 0.62, h: 1.0 };

// The oversized bag stands in the aisle by its owner's row; the ground staff take it at door L1
export const BAG = { w: 0.42, h: 0.56, d: 0.3 };
export function bagAt(seat) {
  const s = seatAt(seat);
  return s?.letter ? { x: Math.sign(s.x) * 0.06, y: BAG.h / 2, z: s.z + 0.32 } : null;
}
export const HANDOVER = { x: -1.72, y: 1.0, z: STATION.L1.door.z, staff: { x: -2.35, z: STATION.L1.door.z } };

// The drinks cart: parked beside the front galley; its bay plate is on the galley front
import { CART_HOME } from '../../../cabin-crew-core/src/session.js';
export const CART = { w: 0.32, l: 0.72, h: 0.98, home: CART_HOME }; // (the room owns where home is)
export const CART_DRINKS = ['water', 'juice', 'coffee'];
export const CART_BAY = { x: 0.32, y: 0.48, z: -4.445 };
export const CART_REACH = 1.5; // serving: the cart within this of me
/** Keep a cart centre inside the cabin and out of the galley and lavatory blocks. */
export function clampCart(p) {
  const hx = CART.w / 2, hz = CART.l / 2;
  p.x = Math.max(-CABIN.halfWidth + hx + 0.05, Math.min(CABIN.halfWidth - hx - 0.05, p.x));
  p.z = Math.max(CABIN.front + hz + 0.02, Math.min(CABIN.rear - hz - 0.02, p.z));
  for (const b of [GALLEY, LAV]) {
    if (p.x + hx <= b.x0 || p.x - hx >= b.x1) continue;
    if (b === GALLEY && p.z - hz < b.z1) p.z = b.z1 + hz;
    if (b === LAV && p.z + hz > b.z0) p.z = b.z0 - hz;
  }
  return p;
}

// The rear galley locker: blankets and sick bags (call bells)
export const LOCKER = { x: -0.84, y: 0.75, z: 4.83, w: 0.4, h: 0.4, d: 0.3, blanket: { x: -0.93, y: 0.98, z: 4.8 }, sickbag: { x: -0.73, y: 1.01, z: 4.8 } };

// The "fasten seatbelt" signs, hanging from the ceiling at both ends of the seat rows
export const SIGNS = [{ z: -3.3, facing: 1 }, { z: 3.35, facing: -1 }];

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
    case 'stow_cart': return 'cart:bay';
    case 'brake_cart': return 'cart:brake';
    case 'fasten_belt': return `belt:${target}`;
    default:
      if (action?.startsWith('demo_')) return `demo:${action.slice(5)}`;
      return null;
  }
}

/** Reach rules from PROTOCOL.md section 6. */
export const REACH = { hand: 0.25, look: 2.5 };
