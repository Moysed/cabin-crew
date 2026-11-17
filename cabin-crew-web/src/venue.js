// A real venue the cabin is played in: its play area, the tape marks on its floor (a red and a blue mark, metres apart,
// from its LowPoly Studio template) and where the cabin lies there (the cabin frame's origin and turn in the venue).
// In MR floor-place.js fits the cabin to the tape: touch the red, then touch or point at the blue. Happitat unless
// ?venue=home (Mond 2026-11-17: "ล็อกให้ใช้ Happitat place ไปเลย"). (Cabin Crew's copy of Woodshop's src/venue.js.)
import happitat from './venues/happitat.json' with { type: 'json' };

export const VENUES = Object.freeze({ happitat });

/** A venue point [x, y, z] in the cabin's frame. */
export function toCabin(p, v) {
  const [sx, , sz] = v.cabin.position, yaw = (v.cabin.yaw ?? 0) * Math.PI / 180;
  const dx = p[0] - sx, dz = p[2] - sz, c = Math.cos(yaw), s = Math.sin(yaw);
  return [dx * c - dz * s, p[1], dx * s + dz * c];
}

/** The venue's marks in the cabin's frame: { venue, title, name, red: [x, z], blue: [x, z] } (its default pair, or the named one). */
export function venueMarks(key, set = null) {
  const v = VENUES[key];
  if (!v) return null;
  const pair = (set && v.sets.find((s) => s.name === set)) ?? v.sets.find((s) => s.default) ?? v.sets[0];
  const r = toCabin(pair.red, v), b = toCabin(pair.blue, v);
  return { venue: v.id, title: v.title ?? v.name, name: pair.name, red: [r[0], r[2]], blue: [b[0], b[2]] };
}
