// Shared helpers for the Cabin Crew model generator.
// Every helper returns one plain ModelSpec part. Numbers are rounded when the spec is written.

export const C = {
  navy: '#2f5586', navyD: '#24405f', navyL: '#33598c', cream: '#ece6d6', coral: '#e8674a',
  wall: '#e9e4d8', panel: '#dcd6c8', trim: '#b9b2a2', pack: '#cfc9bb',
  mLight: '#c8ccd2', mMid: '#8d939b', alu: '#c3c8ce', mDark: '#3a3f47', black: '#2a2e36',
  red: '#d9483b', green: '#4fb86a', amber: '#f0b23a', exit: '#2f8f52',
  glass: '#8fc3e8', glassL: '#d6ecfa', paper: '#f4f1e8', juice: '#f29a3a', white: '#f4f6f2',
  skin: ['#f0c9a4', '#d9a577', '#a9714b', '#6f4a33'],
};
const MEANING = new Set([C.red, C.green, C.amber, C.exit]);

// Rough largest extent of a part, to keep colour noise off small details.
function extent(p) {
  switch (p.shape) {
    case 'box': return Math.max(...p.size);
    case 'cylinder': return Math.max(2 * (p.radius ?? Math.max(p.radiusTop ?? 0, p.radiusBottom ?? 0)), p.height);
    case 'cone': return Math.max(2 * p.radius, p.height);
    case 'ellipsoid': case 'sphere': return 2 * (Array.isArray(p.radius) ? Math.max(...p.radius) : p.radius);
    case 'lathe': return Math.max(...p.profile.map(([r, y]) => Math.max(2 * r, y)));
    case 'torus': return 2 * (p.radius + p.tube);
    default: return 0;
  }
}
function fin(p) {
  if (p.colorVariance === undefined && (MEANING.has(p.color) || extent(p) < 0.12)) p.colorVariance = 0;
  for (const k of Object.keys(p)) if (p[k] === undefined) delete p[k];
  return p;
}
export const box = (name, size, position, color, o = {}) => fin({ name, shape: 'box', size, position, color, ...o });
export const cyl = (name, radius, height, position, color, o = {}) => fin({ name, shape: 'cylinder', radius, height, segments: 10, position, color, ...o });
export const cone = (name, radius, height, position, color, o = {}) => fin({ name, shape: 'cone', radius, height, segments: 8, position, color, ...o });
export const lathe = (name, profile, position, color, o = {}) => fin({ name, shape: 'lathe', profile, segments: 10, position, color, ...o });
export const tube = (name, points, radius, color, o = {}) => fin({ name, shape: 'tube', points, radius, segments: 6, cap: 0, color, ...o });
export const ext = (name, points, depth, position, color, o = {}) => fin({ name, shape: 'extrude', points, depth, position, color, ...o });
export const tor = (name, radius, t, position, color, o = {}) => fin({ name, shape: 'torus', radius, tube: t, segments: 12, tubeSegments: 5, position, color, ...o });
export const ell = (name, radius, position, color, o = {}) => fin({ name, shape: 'ellipsoid', radius, detail: 1, position, color, ...o });

// ---- vector bits
export const add = (a, b) => a.map((v, i) => v + b[i]);
export const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const D = Math.PI / 180;
// rotate a vector by Euler XYZ degrees (three.js order: R = Rx * Ry * Rz)
export function rotV(v, r = [0, 0, 0]) {
  let [x, y, z] = v;
  const [a, b, c] = r.map((d) => d * D);
  [x, y] = [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c)];
  [x, z] = [x * Math.cos(b) + z * Math.sin(b), -x * Math.sin(b) + z * Math.cos(b)];
  [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
  return [x, y, z];
}

// Mesh builder: faces are given with an outward hint, the winding is fixed to match it.
export class MeshB {
  constructor() { this.v = []; this.f = []; }
  pt(p) { this.v.push(p); return this.v.length - 1; }
  tri(a, b, c, hint) {
    const [A, B, Cc] = [this.v[a], this.v[b], this.v[c]];
    const n = cross(sub(B, A), sub(Cc, A));
    this.f.push(dot(n, hint) >= 0 ? [a, b, c] : [a, c, b]);
  }
  quad(a, b, c, d, hint) { this.tri(a, b, c, hint); this.tri(a, c, d, hint); }
  part(name, color, o = {}) { return fin({ name, shape: 'mesh', autoWinding: false, vertices: this.v, faces: this.f, color, ...o }); }
}

// A skin over rings, bottom to top, closed at both ends: heads, bodies, hair, anything rounded but chunky.
// ring: { y, rx, rz, rzB?, cx?, cz?, e?, tilt? } is a superellipse (e 2 = oval, 4 = nearly a box) with one flat facet
// straight ahead (+Z). rx is the half width, rz the half depth ahead of the centre and rzB behind it (default rz);
// tilt lifts the front and drops the back (y changes by tilt per metre of z). o.n = points per ring;
// o.tf = (v) => v moves every vertex afterwards (a lean, a mirror, a turn); o.open leaves the bottom open.
export function loft(name, rings, color, o = {}) {
  const { n = 8, tf, open, e: e0 = 2.6, ...rest } = o;
  const m = new MeshB();
  const pw = (c, e) => Math.sign(c) * Math.abs(c) ** (2 / e);
  const mid = [];
  const rows = rings.map((r) => {
    const e = r.e ?? e0, cx = r.cx ?? 0, cz = r.cz ?? 0;
    const ts = Array.from({ length: n }, (_, i) => (2 * Math.PI * (i + 0.5)) / n); // from +Z toward +X
    const sx = Math.max(...ts.map((t) => Math.abs(pw(Math.sin(t), e)))), sz = Math.max(...ts.map((t) => Math.abs(pw(Math.cos(t), e))));
    const pts = ts.map((t) => {
      const c = pw(Math.cos(t), e) / sz, s = pw(Math.sin(t), e) / sx;
      const z = (c >= 0 ? r.rz : r.rzB ?? r.rz) * c;
      return [cx + r.rx * s, r.y + (r.tilt ?? 0) * z, cz + z];
    }).map((v) => (tf ? tf(v) : v));
    mid.push(pts.reduce((a, v) => add(a, v), [0, 0, 0]).map((q) => q / n));
    return pts.map((v) => m.pt(v));
  });
  for (let k = 0; k + 1 < rows.length; k++) {
    const A = rows[k], B = rows[k + 1], c = add(mid[k], mid[k + 1]).map((q) => q / 2);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const q = [A[i], A[j], B[j], B[i]].map((x) => m.v[x]).reduce((a, v) => add(a, v), [0, 0, 0]).map((x) => x / 4);
      m.quad(A[i], A[j], B[j], B[i], sub(q, c));
    }
  }
  const fan = (row, c, hint) => { const ci = m.pt(c); for (let i = 0; i < n; i++) m.tri(row[i], row[(i + 1) % n], ci, hint); };
  if (!open) fan(rows[0], mid[0], sub(mid[0], mid[1]));
  fan(rows.at(-1), mid.at(-1), sub(mid.at(-1), mid.at(-2)));
  return m.part(name, color, rest);
}
// Turn a point about the X axis through `pivot` by deg (negative leans the top back, toward -Z).
export const leanX = (deg, pivot) => (v) => add(rotV(sub(v, pivot), [deg, 0, 0]), pivot);

// A superellipse point: e 2 = oval, bigger = a rounded rectangle (an airliner window is about 3 to 4).
const se = (c, e) => Math.sign(c) * Math.abs(c) ** (2 / e);
// A flat panel (front face at z = zf, edges back to zb) with an oval hole whose wall runs back to zh.
// rect = [x0, y0, x1, y1]; hole centre (cx, cy), half sizes (a, b); n points round the hole; o.e = superellipse power.
export function holePanel(name, color, rect, cx, cy, a, b, zf, zb, zh, n = 16, o = {}) {
  const [x0, y0, x1, y1] = rect;
  const { e = 2, ...oo } = o;
  o = oo;
  const m = new MeshB();
  const ov = [], ovB = [], rp = [], side = [];
  for (let i = 0; i < n; i++) {
    const t = (2 * Math.PI * i) / n;
    const dx = a * se(Math.cos(t), e), dy = b * se(Math.sin(t), e);
    ov.push(m.pt([cx + dx, cy + dy, zf]));
    ovB.push(m.pt([cx + dx, cy + dy, zh]));
    const cands = [];
    if (dx > 1e-9) cands.push([(x1 - cx) / dx, 0]);
    if (dy > 1e-9) cands.push([(y1 - cy) / dy, 1]);
    if (dx < -1e-9) cands.push([(x0 - cx) / dx, 2]);
    if (dy < -1e-9) cands.push([(y0 - cy) / dy, 3]);
    cands.sort((p, q) => p[0] - q[0]);
    const [k, s] = cands[0];
    rp.push(m.pt([cx + dx * k, cy + dy * k, zf]));
    side.push(s);
  }
  const corners = [[x1, y1], [x0, y1], [x0, y0], [x1, y0]]; // after side 0,1,2,3 going CCW
  const Z = [0, 0, 1];
  const loop = []; // rect boundary in CCW order (front)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    m.quad(ov[i], rp[i], rp[j], ov[j], Z);
    loop.push(m.v[rp[i]]);
    let s = side[i];
    while (s !== side[j]) {
      const c = m.pt([...corners[s], zf]);
      m.tri(rp[i], c, rp[j], Z);
      loop.push(m.v[c]);
      s = (s + 1) % 4;
    }
    // hole wall faces the hole axis
    const mid = [cx, cy, (zf + zh) / 2];
    const centre = add(add(m.v[ov[i]], m.v[ov[j]]), add(m.v[ovB[i]], m.v[ovB[j]])).map((q) => q / 4);
    m.quad(ov[i], ov[j], ovB[j], ovB[i], sub(mid, centre).map((q, k) => (k === 2 ? 0 : q)));
  }
  // outer edge walls back to zb
  const L = loop.length;
  const ctr = [(x0 + x1) / 2, (y0 + y1) / 2, 0];
  for (let i = 0; i < L; i++) {
    const p = loop[i], q = loop[(i + 1) % L];
    if (Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9) continue;
    const a1 = m.pt(p), b1 = m.pt([p[0], p[1], zb]), c1 = m.pt([q[0], q[1], zb]), d1 = m.pt(q);
    const midp = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0];
    m.quad(a1, b1, c1, d1, sub(midp, ctr));
  }
  return m.part(name, color, o);
}

// A raised oval bezel ring: front face at zr between (a,b) and (a+w,b+w); outer wall back to zf, inner wall back to zh.
export function ovalBezel(name, color, cx, cy, a, b, w, zr, zf, zh, n = 16, o = {}) {
  const { e = 2, ...oo } = o;
  o = oo;
  const m = new MeshB();
  const iF = [], oF = [], oB = [], iB = [];
  for (let i = 0; i < n; i++) {
    const t = (2 * Math.PI * i) / n, c = se(Math.cos(t), e), s = se(Math.sin(t), e);
    iF.push(m.pt([cx + a * c, cy + b * s, zr]));
    oF.push(m.pt([cx + (a + w) * c, cy + (b + w) * s, zr]));
    oB.push(m.pt([cx + (a + w) * c, cy + (b + w) * s, zf]));
    iB.push(m.pt([cx + a * c, cy + b * s, zh]));
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const t = (2 * Math.PI * (i + 0.5)) / n, out = [Math.cos(t), Math.sin(t), 0];
    m.quad(iF[i], oF[i], oF[j], iF[j], [0, 0, 1]);
    m.quad(oF[i], oB[i], oB[j], oF[j], out);
    m.quad(iF[i], iF[j], iB[j], iB[i], out.map((q) => -q));
  }
  return m.part(name, color, o);
}

// A closed tube of rectangular section swept along a path (a ribbon with thickness), for slides and straps.
// path: points; side: unit vector across the ribbon; up(i): normal at point i. width across, thick along normal.
export function ribbon(name, color, path, side, normals, width, thick, o = {}) {
  const m = new MeshB();
  const rows = path.map((p, i) => {
    const n = normals[i];
    const hs = side.map((q) => (q * width) / 2), hn = n.map((q) => (q * thick) / 2);
    return [add(sub(p, hs), hn), add(add(p, hs), hn), sub(add(p, hs), hn), sub(sub(p, hs), hn)].map((v) => m.pt(v));
  });
  for (let i = 0; i + 1 < rows.length; i++) {
    const A = rows[i], B = rows[i + 1], n = normals[i];
    const outs = [n, side, n.map((q) => -q), side.map((q) => -q)];
    for (let k = 0; k < 4; k++) m.quad(A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k], outs[k === 0 ? 0 : k === 1 ? 1 : k === 2 ? 2 : 3]);
  }
  const t0 = sub(path[0], path[1]), t1 = sub(path.at(-1), path.at(-2));
  m.quad(...rows[0], t0);
  m.quad(...rows.at(-1), t1);
  return m.part(name, color, o);
}

// ---- moving parts between frames
// Mirrored parts become two explicit parts so they survive a change of origin.
export function unmirror(parts) {
  const out = [];
  for (const p of parts) {
    if (!p.mirror) { out.push(p); continue; }
    const { mirror, ...base } = p;
    out.push(base);
    const q = structuredClone(base);
    q.name = (q.name ?? 'part') + ' (other side)';
    if (q.position) q.position = [-q.position[0], q.position[1], q.position[2]];
    if (q.rotation) q.rotation = [q.rotation[0], -q.rotation[1], -q.rotation[2]];
    if (q.points && q.shape === 'tube') q.points = q.points.map(([x, y, z]) => [-x, y, z]);
    if (q.shape === 'extrude' || q.shape === 'mesh') throw new Error('cannot unmirror ' + q.shape);
    out.push(q);
  }
  return out;
}
// Move parts by d (the new origin is old origin + o => pass d = -o).
export function shift(parts, d) {
  return (d[0] ? unmirror(parts) : parts).map((p) => {
    const q = structuredClone(p);
    if (q.shape === 'tube' && !q.position) q.points = q.points.map((v) => add(v, d));
    else if (q.shape === 'mesh' && !q.position) q.vertices = q.vertices.map((v) => add(v, d));
    else q.position = add(q.position ?? [0, 0, 0], d);
    return q;
  });
}
// Euler XYZ (degrees) <-> matrix, three.js conventions.
function eMat(r = [0, 0, 0]) {
  const cols = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => rotV(v, r));
  return [0, 1, 2].map((i) => [cols[0][i], cols[1][i], cols[2][i]]);
}
const mmul = (A, B) => A.map((row, i) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
function matE(m) {
  const y = Math.asin(Math.max(-1, Math.min(1, m[0][2])));
  let x, z;
  if (Math.abs(m[0][2]) < 0.9999999) { x = Math.atan2(-m[1][2], m[2][2]); z = Math.atan2(-m[0][1], m[0][0]); }
  else { x = Math.atan2(m[2][1], m[1][1]); z = 0; }
  return [x / D, y / D, z / D];
}
// Place parts with a rotation about Y (degrees) then a translation (used for test composites and kit pieces).
export function placeY(parts, deg, d) {
  const RY = eMat([0, deg, 0]);
  return unmirror(parts).map((p) => {
    const q = structuredClone(p);
    const R = (v) => add(rotV(v, [0, deg, 0]), d);
    if (q.shape === 'tube' && !q.position) q.points = q.points.map(R);
    else if (q.shape === 'mesh' && !q.position) q.vertices = q.vertices.map(R);
    else {
      q.position = R(q.position ?? [0, 0, 0]);
      if (deg) q.rotation = matE(mmul(RY, eMat(q.rotation ?? [0, 0, 0])));
    }
    return q;
  });
}

// ---- writing
const r4 = (x) => (typeof x === 'number' ? Math.round(x * 10000) / 10000 : x);
function round(o) {
  if (Array.isArray(o)) return o.map(round);
  if (o && typeof o === 'object') { const q = {}; for (const k of Object.keys(o)) q[k] = round(o[k]); return q; }
  return r4(o);
}
export function specText(spec) {
  const { parts, ...head } = round(spec);
  const lines = Object.entries(head).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  lines.push('  "parts": [\n' + parts.map((p) => '    ' + JSON.stringify(p)).join(',\n') + '\n  ]');
  return '{\n' + lines.join(',\n') + '\n}\n';
}

// A model definition -> spec. def: { id, name, desc, tags, parts, grip, sockets, origin, cv }
export function toSpec(def) {
  const spec = {
    name: 'Cabin Crew ' + def.name,
    description: def.desc,
    tags: ['cabin-crew', 'aircraft', ...(def.tags ?? [])],
    jitter: 0,
    colorVariance: def.cv ?? 0.012,
    material: def.material ?? { roughness: 0.85, metalness: 0 },
  };
  if (def.grip) spec.grip = def.grip;
  if (def.sockets && Object.keys(def.sockets).length)
    spec.markers = Object.entries(def.sockets).map(([k, p]) => ({ kind: 'point', name: k, position: p, tags: ['socket'] }));
  spec.parts = def.parts;
  return spec;
}

export const GRIP_UP = [-90, 0, 180]; // upright things held round the middle (as the approved extinguisher)
export const GRIP_BAR = [0, 90, 90]; // horizontal carry handle along X, hand hanging below the arm
export const GRIP_GUN = [-90, 0, -90]; // pistol grip, business end along +Z
