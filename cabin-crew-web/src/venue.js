// A real venue the cabin is played in: its play area, the tape marks on its floor (a red and a blue mark, metres apart,
// from its LowPoly Studio template) and where the cabin lies there (the cabin frame's origin and turn in the venue).
// In MR floor-place.js fits the cabin to the tape: touch the red, then touch or point at the blue. Happitat unless
// ?venue=home (Mond 2026-11-17: "ล็อกให้ใช้ Happitat place ไปเลย"). (Cabin Crew's copy of Woodshop's src/venue.js.)
import happitat from './venues/happitat.json' with { type: 'json' };
import mondroom from './venues/mondroom.json' with { type: 'json' };

export const VENUES = Object.freeze({ happitat, mondroom });

/** The venue this page plays (?venue=, Mond's room when none; main.js VENUE_KEY), or null outside a browser (the tests). */
export const PAGE_VENUE = globalThis.location ? (new URLSearchParams(globalThis.location.search).get('venue') ?? 'mondroom') : null;
/** The cabin plan a venue plays (venue.json "cabin": { "plan" }, core cabin-plan.js): 'full' unless it says. */
export const venueCabin = (key) => VENUES[key]?.cabin?.plan ?? 'full';

/** A venue point [x, y, z] in the cabin's frame. */
export function toCabin(p, v) {
  const [sx, , sz] = v.cabin.position, yaw = (v.cabin.yaw ?? 0) * Math.PI / 180;
  const dx = p[0] - sx, dz = p[2] - sz, c = Math.cos(yaw), s = Math.sin(yaw);
  return [dx * c - dz * s, p[1], dx * s + dz * c];
}

/**
 * Where the crew room lies in a venue with no room for it beside the cabin (venue.json "room": { spot, toward }, venue
 * frame [x, z]): door L1's crew member's place at the briefing table (ROOM_SPOT.L1) is on `spot`, and the room's +X
 * (from the table toward the door and the jet bridge) points at `toward`. Returned in the cabin's frame as a spot
 * { x, z, yaw } (yaw as the PC rig's) for ROOM_SPOT.L1's own yaw (spotYaw), or null: the room beside door L1 as drawn.
 * (Mond's room, 2026-12-01: on the tape the jet bridge's mouth fell outside the back wall, so nobody could board.)
 */
export function roomInCabin(v, spotYaw) {
  if (!v?.room) return null;
  const a = toCabin([v.room.spot[0], 0, v.room.spot[1]], v), b = toCabin([v.room.toward[0], 0, v.room.toward[1]], v);
  const yawD = Math.atan2(-(b[0] - a[0]), -(b[2] - a[2])); // (the PC rig's yaw facing that way: forward is (-sin, -cos))
  return { x: a[0], z: a[2], yaw: spotYaw + yawD + Math.PI / 2 }; // (the room's +X faces yaw -PI/2)
}

/** The venue's jet bridge outside door L1: { length } in metres from the fuselage skin, or null (the whole of it). */
export const venueBridge = (key) => VENUES[key]?.bridge ?? null;

/** The venue's marks in the cabin's frame: { venue, title, name, red: [x, z], blue: [x, z] } (its default pair, or the named one). */
export function venueMarks(key, set = null) {
  const v = VENUES[key];
  if (!v) return null;
  const pair = (set && v.sets.find((s) => s.name === set)) ?? v.sets.find((s) => s.default) ?? v.sets[0];
  const r = toCabin(pair.red, v), b = toCabin(pair.blue, v);
  return { venue: v.id, title: v.title ?? v.name, name: pair.name, red: [r[0], r[2]], blue: [b[0], b[2]] };
}
