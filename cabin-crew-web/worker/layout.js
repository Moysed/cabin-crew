// The room's layout: where the host put the game in the real room, as the two tape marks' places in the game frame
// (src/floor-place.js, the marks step). Everyone else shoots the same marks and lands where the host did. The room
// keeps one (GameRoom: storage, the welcome, a 'layout' broadcast on each change). After Order Up!'s worker/layout.js.
// (Same file in Woodshop and Cabin Crew: copied, not shared.)
//   client -> room  { t:'layout', layout: { id, red: [x,y,z], blue: [x,y,z] } }   (a player: the host; the last one counts)
//                   { t:'layoutClear' }
//   room -> client  { t:'layout', layout: { id, red, blue, gap, by, at } | null }  welcome: { layout }

/** m: the marks this far apart at least (flat). */
export const LAYOUT_GAP = Object.freeze({ MIN: 0.3 });
export const LAYOUT_KEY = 'layout';

const round = (x) => Math.round(x * 1e4) / 1e4;
const point = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => Number.isFinite(x) && Math.abs(x) < 200);

/** A layout from a client, checked: { id, red, blue, gap } (m, the game frame), or null. */
export function checkLayout(m) {
  if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !/^[a-z0-9]{4,24}$/i.test(m.id)) return null;
  if (!point(m.red) || !point(m.blue)) return null;
  const gap = Math.hypot(m.blue[0] - m.red[0], m.blue[2] - m.red[2]);
  if (!(gap >= LAYOUT_GAP.MIN)) return null;
  return { id: m.id, red: m.red.map(round), blue: m.blue.map(round), gap: round(gap) };
}
