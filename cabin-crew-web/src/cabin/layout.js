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

// Handset calls (PROTOCOL.md section 6): done on the handset, not on an object.
export const CALL_ACTIONS = new Set([
  'pa_arm_doors', 'pa_disarm_doors', 'report_door', 'report_captain_doors', 'report_cabin_ready',
  'report_captain_secure', 'report_fire_out', 'report_defect', 'report_secure', 'call_for_help', 'call_flight_deck',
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
    default:
      if (action?.startsWith('demo_')) return `demo:${action.slice(5)}`;
      return null;
  }
}

/** Reach rules from PROTOCOL.md section 6. */
export const REACH = { hand: 0.25, look: 2.5 };
