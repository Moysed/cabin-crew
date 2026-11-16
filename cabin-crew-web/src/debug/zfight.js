// Finding z-fighting: faces of two different meshes (or two instances) that lie in the same plane, face the same
// way and overlap, so the depth test cannot tell which is in front and the picture flickers as you move.
// A test/debug tool (game.zfight()), not part of the game.
import * as THREE from 'three';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _m = new THREE.Matrix4(), _im = new THREE.Matrix4();

function pathOf(o) {
  const out = [];
  for (let x = o; x && out.length < 4; x = x.parent) if (x.name) out.push(x.name);
  return out.join(' < ') || o.type;
}
function colourOf(mat) {
  const m = Array.isArray(mat) ? mat[0] : mat;
  return m?.color ? `#${m.color.getHexString()}` : '';
}

/** Area of the overlap of two convex polygons in 2D (Sutherland-Hodgman). */
function clipArea(p, q) {
  let out = p;
  for (let i = 0; i < q.length && out.length; i++) {
    const [ax, ay] = q[i], [bx, by] = q[(i + 1) % q.length];
    const side = (x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    const inp = out;
    out = [];
    for (let j = 0; j < inp.length; j++) {
      const [px, py] = inp[j], [qx, qy] = inp[(j + 1) % inp.length];
      const sp = side(px, py), sq = side(qx, qy);
      if (sp >= 0) out.push([px, py]);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([px + (qx - px) * t, py + (qy - py) * t]); }
    }
  }
  let a = 0;
  for (let i = 0; i < out.length; i++) { const [x0, y0] = out[i], [x1, y1] = out[(i + 1) % out.length]; a += x0 * y1 - x1 * y0; }
  return Math.abs(a) / 2;
}

/**
 * Every pair of surfaces that z-fight: [{ a, b, area (m2), at [x,y,z], gap (m) }], biggest first.
 * tol: how close two parallel planes count as the same (m). minArea: ignore tiny touches (m2).
 */
export function findZFighting(scene, { tol = 0.002, minArea = 0.0004, root = scene } = {}) {
  root.updateMatrixWorld(true);
  const tris = []; // { n:[x,y,z], d, pts:[[x,y,z]x3], owner, mesh, double }
  root.traverseVisible((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.every((m) => !m || m.visible === false || m.depthTest === false || m.colorWrite === false || m.polygonOffset)) return;
    if (mats.every((m) => m.transparent && m.opacity < 0.05)) return;
    // which way its faces can be seen from: front only, back only (an inverted-hull outline), or both
    const sides = mats.some((m) => m.side === THREE.DoubleSide) ? [1, -1] : mats.every((m) => m.side === THREE.BackSide) ? [-1] : [1];
    const outline = /outline/i.test(o.name);
    const g = o.geometry, pos = g.attributes.position, idx = g.index, col = g.attributes.color;
    const groups = g.groups?.length ? g.groups : null;
    const count = idx ? idx.count : pos.count;
    const instances = o.isInstancedMesh ? o.count : 1;
    for (let k = 0; k < instances; k++) {
      _m.copy(o.matrixWorld);
      if (o.isInstancedMesh) { o.getMatrixAt(k, _im); _m.multiply(_im); }
      const owner = o.isInstancedMesh ? `${o.uuid}#${k}` : o.uuid;
      for (let i = 0; i + 2 < count; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        _a.fromBufferAttribute(pos, i0).applyMatrix4(_m);
        _b.fromBufferAttribute(pos, i1).applyMatrix4(_m);
        _c.fromBufferAttribute(pos, i2).applyMatrix4(_m);
        const n = new THREE.Vector3().subVectors(_b, _a).cross(new THREE.Vector3().subVectors(_c, _a));
        const len = n.length();
        if (len < 1e-7) continue;
        n.divideScalar(len);
        // what this face looks like: its material and colour (vertex colour, or the instance's colour)
        const mi = groups ? groups.find((gr) => i >= gr.start && i < gr.start + gr.count)?.materialIndex ?? 0 : 0;
        const mat = mats[mi] ?? mats[0];
        let rgb = mat?.color ? [mat.color.r, mat.color.g, mat.color.b] : [1, 1, 1];
        if (col) rgb = rgb.map((v, c) => v * (col.getComponent(i0, c) + col.getComponent(i1, c) + col.getComponent(i2, c)) / 3);
        if (o.isInstancedMesh && o.instanceColor) rgb = rgb.map((v, c) => v * o.instanceColor.array[k * 3 + c]);
        const look = `${mat?.uuid}|${rgb.map((v) => Math.round(v * 40)).join(',')}`;
        tris.push({ look, rgb, id: tris.length, n: [n.x, n.y, n.z], d: n.dot(_a), pts: [_a.toArray(), _b.toArray(), _c.toArray()], owner, mesh: o, sides, outline, area: len / 2 });
      }
    }
  });
  // buckets by plane: the normal rounded, and the distance in steps of tol (a face also goes in the next step)
  const buckets = new Map();
  const nkey = (n) => n.map((v) => Math.round(v * 50)).join(',');
  for (const t of tris) {
    const s = Math.floor(t.d / tol);
    for (const ds of [s, s + 1]) {
      const key = `${nkey(t.n)}|${ds}`;
      let b = buckets.get(key);
      if (!b) buckets.set(key, (b = []));
      b.push(t);
    }
  }
  const pairs = new Map();
  const seen = new Set();
  for (const b of buckets.values()) {
    if (b.length < 2) continue;
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
      const p = b[i], q = b[j];
      if (p.owner === q.owner && p.look === q.look) continue; // (inside one merged mesh only parts that look different count)
      const dot = p.n[0] * q.n[0] + p.n[1] * q.n[1] + p.n[2] * q.n[2];
      if (Math.abs(dot) < 0.999) continue;
      if (p.outline && q.outline) continue; // (two dark outlines: no visible flicker)
      if (p.look === q.look) continue; // (same material, same colour: they flicker into each other unseen)
      // both must be seen from the same side: a front face and an outline's back face never draw together
      const sg = dot > 0 ? 1 : -1;
      if (!p.sides.some((x) => q.sides.some((y) => x * y === sg))) continue;
      const gap = Math.abs(p.d - (dot > 0 ? q.d : -q.d));
      if (gap > tol) continue;
      // 2D basis on p's plane
      const n = new THREE.Vector3(...p.n);
      const u = new THREE.Vector3(Math.abs(n.x) < 0.9 ? 1 : 0, Math.abs(n.x) < 0.9 ? 0 : 1, 0).cross(n).normalize();
      const v = new THREE.Vector3().crossVectors(n, u);
      const to2 = (pt) => { const w = new THREE.Vector3(...pt); return [w.dot(u), w.dot(v)]; };
      const orient = (poly) => { let a = 0; for (let k = 0; k < 3; k++) { const [x0, y0] = poly[k], [x1, y1] = poly[(k + 1) % 3]; a += x0 * y1 - x1 * y0; } return a < 0 ? poly.reverse() : poly; };
      const P = orient(p.pts.map(to2)), Q = orient(q.pts.map(to2));
      // quick box test
      const bx = (A) => [Math.min(...A.map((x) => x[0])), Math.max(...A.map((x) => x[0])), Math.min(...A.map((x) => x[1])), Math.max(...A.map((x) => x[1]))];
      const [a0, a1, a2, a3] = bx(P), [b0, b1, b2, b3] = bx(Q);
      if (a1 <= b0 || b1 <= a0 || a3 <= b2 || b3 <= a2) continue;
      const area = clipArea(P, Q);
      if (area < 1e-6) continue;
      const tri = p.id < q.id ? `${p.id}|${q.id}` : `${q.id}|${p.id}`;
      if (seen.has(tri)) continue; // (the same two faces met in two buckets)
      seen.add(tri);
      const c0 = p.pts.reduce((s, x) => [s[0] + x[0] / 3, s[1] + x[1] / 3, s[2] + x[2] / 3], [0, 0, 0]);
      const where = c0.map((v) => Math.round(v * 2)).join(','); // (one row per half-metre spot)
      const key = `${[`${p.owner}/${p.look}`, `${q.owner}/${q.look}`].sort().join('|')}|${where}`;
      let r = pairs.get(key);
      if (!r) pairs.set(key, (r = { a: p.mesh, b: q.mesh, area: 0, at: [0, 0, 0], gap: 0, n: p.n, ca: p.rgb, cb: q.rgb, box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] }));
      for (const pt of p.pts) for (let c = 0; c < 3; c++) { r.box[c] = Math.min(r.box[c], pt[c]); r.box[c + 3] = Math.max(r.box[c + 3], pt[c]); }
      r.area += area;
      const c = p.pts.reduce((s, x) => [s[0] + x[0] / 3, s[1] + x[1] / 3, s[2] + x[2] / 3], [0, 0, 0]);
      r.at = c;
      r.gap = Math.max(r.gap, gap);
    }
  }
  return [...pairs.values()].filter((r) => r.area >= minArea).sort((x, y) => y.area - x.area).map((r) => ({
    a: `${pathOf(r.a)} ${colourOf(r.a.material)}`, b: `${pathOf(r.b)} ${colourOf(r.b.material)}`,
    area: +r.area.toFixed(4), at: r.at.map((x) => +x.toFixed(2)), gap: +(r.gap * 1000).toFixed(1), n: r.n.map((x) => +x.toFixed(2)),
    ua: r.a.uuid, ub: r.b.uuid, ca: '#' + new THREE.Color(...r.ca).getHexString(), cb: '#' + new THREE.Color(...r.cb).getHexString(), box: r.box.map((x) => +x.toFixed(2)),
  }));
}

/** Every face through a world point (within tol of its plane, the point inside the triangle): what lies there. */
export function facesAt(scene, point, { tol = 0.004 } = {}) {
  scene.updateMatrixWorld(true);
  const P = new THREE.Vector3(...point), out = [], tri = new THREE.Triangle(), n = new THREE.Vector3(), q = new THREE.Vector3();
  scene.traverseVisible((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const g = o.geometry, pos = g.attributes.position, idx = g.index, col = g.attributes.color;
    const count = idx ? idx.count : pos.count, instances = o.isInstancedMesh ? o.count : 1;
    for (let k = 0; k < instances; k++) {
      _m.copy(o.matrixWorld);
      if (o.isInstancedMesh) { o.getMatrixAt(k, _im); _m.multiply(_im); }
      for (let i = 0; i + 2 < count; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        tri.set(_a.fromBufferAttribute(pos, i0).applyMatrix4(_m), _b.fromBufferAttribute(pos, i1).applyMatrix4(_m), _c.fromBufferAttribute(pos, i2).applyMatrix4(_m));
        if (tri.getArea() < 1e-8) continue;
        tri.getNormal(n);
        if (Math.abs(n.dot(q.subVectors(P, tri.a))) > tol) continue;
        tri.closestPointToPoint(P, q);
        if (q.distanceTo(P) > tol) continue;
        const c = col ? [col.getX(i0), col.getY(i0), col.getZ(i0)] : null;
        out.push({ mesh: pathOf(o), inst: o.isInstancedMesh ? k : null, n: n.toArray().map((v) => +v.toFixed(2)), off: +(n.dot(q.subVectors(P, tri.a)) * 1000).toFixed(1),
          col: c && '#' + new THREE.Color(...c).getHexString(), tri: [tri.a, tri.b, tri.c].map((v) => v.toArray().map((x) => +x.toFixed(3))) });
      }
    }
  });
  return out;
}
