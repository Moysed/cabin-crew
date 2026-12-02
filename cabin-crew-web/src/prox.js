// The safety fade, its maths (Mond 2026-11-26: "ทำระบบถ้าเดินไปใกล้ๆกำเเพงหรืออะไรให้เเบบ fade เป็น passthrough 100%"):
// in MR, walking up to a real wall or a real obstacle fades the virtual world out to full passthrough, so you see the
// real thing before you walk into it; walking away fades it back. No three.js here (node tests): prox-fade.js does the
// headset side (planes, meshes, the boundary, the full-screen erase) and calls these.
// Everything is in the headset's own floor space (local-floor, the rig's inside: where camera.position and the
// controllers' positions are), x / z on the floor, y up. An obstacle is one of:
//   { kind: 'room',  poly: [[x, z], ...] }             a room outline (walls): inside is free, outside is "in the wall"
//   { kind: 'solid', poly: [[x, z], ...], y0?, y1? }   a thing standing on the floor (a car, a table): inside is touching
//   { kind: 'seg',   a: [x, z], b: [x, z], y0?, y1? }  a wall piece seen from the side (a vertical plane's foot)
// each with a source ('planes' | 'mesh' | 'venue' | 'bounds') and a name. y0 / y1: its bottom and top (none: floor to ceiling).
import { toCabin } from './venue.js';

/** m and s: fully virtual at FAR m or more, full passthrough at NEAR m or less (smoothstep between); EASE_IN s to fade
 *  out toward passthrough, EASE_OUT s back (a little slower: no flicker at the edge). KNEE m: an obstacle lower than
 *  that does not count for the head (a table does); FLOOR / CEIL m: horizontal planes under / over are the floor and the
 *  ceiling. REFRESH s: planes and meshes are re-read this often. */
export const PROX = Object.freeze({ FAR: 0.7, NEAR: 0.25, EASE_IN: 0.15, EASE_OUT: 0.3, KNEE: 0.5, FLOOR: 0.12, CEIL: 2.1, REFRESH: 0.25, BIG_MESH: 25 });

/** How faded (0 fully virtual .. 1 full passthrough) at d m from the nearest obstacle. */
export function fadeFor(d, { FAR, NEAR } = PROX) {
  if (!(d < FAR)) return 0;
  if (d <= NEAR) return 1;
  const t = (FAR - d) / (FAR - NEAR);
  return t * t * (3 - 2 * t);
}

/** One step of the eased fade toward target (linear, at most dt / EASE_IN up and dt / EASE_OUT down). */
export function easeTo(cur, target, dt, { EASE_IN, EASE_OUT } = PROX) {
  if (target > cur) return Math.min(target, cur + dt / EASE_IN);
  return Math.max(target, cur - dt / EASE_OUT);
}

/** From point (x, z) to the segment a b. */
export function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)) : 0;
  return Math.hypot(x - (a[0] + t * dx), z - (a[1] + t * dz));
}

/** Is (x, z) inside the polygon (closed, either winding)? */
export function inside(x, z, poly) {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) ins = !ins;
  }
  return ins;
}

/** From (x, z) to the polygon's edges (closed). */
export function edgeDist(x, z, poly) {
  let d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) d = Math.min(d, segDist(x, z, poly[j], poly[i]));
  return d;
}

/** From a point p ([x, y, z]) to an obstacle, m (0: in it / through the wall). head: only the floor distance counts, and
 *  obstacles under the knee are ignored; a hand: the distance in 3D where the obstacle's height is known. */
export function distTo(o, p, head = true, { KNEE, FLOOR } = PROX) {
  if (o.y1 != null && o.y1 < FLOOR) return Infinity; // (the floor itself)
  if (head && o.y1 != null && o.y1 < KNEE) return Infinity; // (a low thing: you step round it, you don't walk into it face first)
  const [x, y, z] = p;
  let dh;
  if (o.kind === 'room') dh = inside(x, z, o.poly) ? edgeDist(x, z, o.poly) : 0;
  else if (o.kind === 'solid') dh = inside(x, z, o.poly) ? 0 : edgeDist(x, z, o.poly);
  else dh = segDist(x, z, o.a, o.b);
  if (head || o.kind === 'room') return dh;
  const dy = Math.max(0, (o.y0 ?? -Infinity) - y, y - (o.y1 ?? Infinity));
  return Math.hypot(dh, dy);
}

/** The nearest obstacle to any of the points ([{ id, p, head }]): { d, from, source, name } (d Infinity: none). */
export function nearest(points, obstacles) {
  let best = { d: Infinity, from: null, source: null, name: null };
  for (const pt of points) {
    if (!pt?.p) continue;
    for (const o of obstacles) {
      const d = distTo(o, pt.p, pt.head ?? pt.id === 'head');
      if (d < best.d) best = { d, from: pt.id, source: o.source, name: o.name ?? null };
    }
  }
  return best;
}

/** A game-frame (cabin) floor point [x, z] in the headset's floor space, for a rig { x, z, yaw } (floor-place.js rigFrom:
 *  game g = R(yaw) h + t, three.js rotation.y), so h = R(-yaw) (g - t). */
export function toHeadset(g, rig) {
  const dx = g[0] - rig.x, dz = g[1] - rig.z, c = Math.cos(rig.yaw), s = Math.sin(rig.yaw);
  return [dx * c - dz * s, dx * s + dz * c];
}

/** A venue's walls (walls: its outline, [[x, z], ...]), play area and keep-out boxes (venue frame) as obstacles in the
 *  headset's floor space, through the cabin frame (venue.js toCabin) and the placed rig (the cabin lined up on the tape). */
export function venueObstacles(v, rig) {
  if (!v || !rig) return [];
  const h = ([x, z]) => { const c = toCabin([x, 0, z], v); return toHeadset([c[0], c[2]], rig); };
  const rect = (b) => [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]];
  const out = [];
  if (v.walls?.length >= 3) out.push({ kind: 'room', poly: v.walls.map(h), source: 'venue', name: 'walls' });
  if (v.play) out.push({ kind: 'room', poly: rect(v.play).map(h), source: 'venue', name: 'play area' });
  for (const b of v.keepOut ?? []) out.push({ kind: 'solid', poly: rect(b).map(h), y0: b.y0, y1: b.y1, source: 'venue', name: b.name });
  return out;
}

/** A detected plane (its polygon's corners in the headset's space, [[x, y, z], ...]) as an obstacle, or null (the floor,
 *  the ceiling). vertical: a wall, a door, a window, the side of a couch (its foot on the floor, a segment); horizontal:
 *  a table or a seat top (a solid thing from the floor up to it). */
export function planeObstacle({ orientation, label, pts }, { FLOOR, CEIL } = PROX) {
  if (!pts?.length || label === 'floor' || label === 'ceiling') return null;
  let y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  if (orientation === 'vertical') {
    let a = null, b = null, far = -1; // (the foot: the two corners farthest apart on the floor)
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][2] - pts[j][2]);
      if (d > far) { far = d; a = pts[i]; b = pts[j]; }
    }
    if (!a) return null;
    return { kind: 'seg', a: [a[0], a[2]], b: [b[0], b[2]], y0, y1, source: 'planes', name: label || 'wall' };
  }
  const y = (y0 + y1) / 2;
  if (y < FLOOR || y > CEIL) return null;
  return { kind: 'solid', poly: hull(pts.map((p) => [p[0], p[2]])), y0: 0, y1: y, source: 'planes', name: label || 'surface' };
}

/** A detected mesh's bounding box (its 8 corners in the headset's space) as a solid obstacle, or null: Quest's whole-room
 *  scan ('global mesh'), the floor and the ceiling, and anything that covers more than BIG_MESH m² (a room, not a thing). */
export function meshObstacle({ label, pts }, { FLOOR, BIG_MESH } = PROX) {
  if (!pts?.length || label === 'global mesh' || label === 'floor' || label === 'ceiling') return null;
  let y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  if (y1 < FLOOR) return null;
  const poly = hull(pts.map((p) => [p[0], p[2]]));
  if (area(poly) > BIG_MESH) return null;
  return { kind: 'solid', poly, y0, y1, source: 'mesh', name: label || 'object' };
}

/** The convex hull of floor points (monotone chain). */
export function hull(ps) {
  const p = [...ps].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** A polygon's area (m²). */
export function area(poly) {
  let s = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) s += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1]);
  return Math.abs(s) / 2;
}
