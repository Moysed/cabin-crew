// What seated passengers handle that opens or comes apart (Mond 2026-11-25: "let the book open, and put the earphones
// really in the ears"). The asset's book is one closed box, so seated-b's book is rebuilt here as two halves hinged at
// the spine and one loose leaf for a page turn; every seated passenger with nothing in the hands gets a pair of
// earbuds, modelled in their ears. pax-life.js moves them: each part is rigid (it turns about the spine, or rides one
// hand, or the head), never stretched.
// paxG (a vertex attribute; in the shader paxW.w = 10 + part, as WebGL has no attribute slot to spare) says which part a vertex is on: 2 the half held in the hand
// (back cover and its pages), 3 the half that opens (front cover and its pages), 4 the leaf, 5 an earbud.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** The open book: each half this far up from flat (rad), so the pages make a shallow V toward the reader. */
export const BOOK_BETA = 0.3;
/** Arm angles (pax-life.js paxPose: sp, sy, eb) for reading the open book: both hands up in front, apart. */
export const READ_OPEN = { sp: -0.28, sy: -0.04, eb: -0.5 };
/**
 * Holding something out to a crew member in the aisle (the boarding pass, Mond 2026-12-02: "the passenger really
 * hands it over"): the arm forward and out toward the aisle, the forearm a little up. people.js eases it in (paxGive).
 */
export const GIVE_POSE = { sp: -0.9, sy: -1.0, eb: -0.3 };
/** A hand to the hip pocket (the earbuds). */
export const POCKET_POSE = { sp: 0.25, sy: -0.22, eb: 0.45 };
/**
 * A hand beside the head with an earbud at the ear: the elbow out to the side and the forearm up, so nothing passes
 * through the chest or the face (Mond 2026-11-25: the forearms went into the chest). Solved offline against the torso
 * and head of seated-c (.tmp/settle/solve_ear2.py): hand 3-4 cm in front of the ear, outside the head.
 */
export const EAR_POSE = { sp: -1.6, sy: -0.9, eb: -1.07 };

/** pax-life.js's arm, as a matrix: forearm about the elbow (eb), then the arm about the shoulder (sp, then sy). */
export function armPose(arm, s, { sp, sy, eb }) {
  const S = new THREE.Vector3(s * arm.shoulder[0], arm.shoulder[1], arm.shoulder[2]);
  const E = new THREE.Vector3(s * arm.elbow[0], arm.elbow[1], arm.elbow[2]);
  const T = (v) => new THREE.Matrix4().makeTranslation(v.x, v.y, v.z);
  return T(S).multiply(new THREE.Matrix4().makeRotationY(-s * sy)).multiply(new THREE.Matrix4().makeRotationX(sp)).multiply(T(S.clone().negate()))
    .multiply(T(E)).multiply(new THREE.Matrix4().makeRotationX(eb)).multiply(T(E.clone().negate()));
}

/** The middle of a hand at rest (side s): 3.5 cm on from the wrist along the forearm. */
export function handAt(arm, s) {
  const w = new THREE.Vector3(s * arm.wrist[0], arm.wrist[1], arm.wrist[2]), e = new THREE.Vector3(s * arm.elbow[0], arm.elbow[1], arm.elbow[2]);
  return w.clone().add(w.clone().sub(e).normalize().multiplyScalar(0.035));
}

/** A box in a frame (o: origin, u v w: unit axes, right-handed), spanning [u0,u1] x [v0,v1] x [w0,w1], one colour. */
function box(o, u, v, w, [u0, u1], [v0, v1], [w0, w1], color) {
  const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), p = g.attributes.position, n = p.count;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), at = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = u0 + (p.getX(i) + 0.5) * (u1 - u0), b = v0 + (p.getY(i) + 0.5) * (v1 - v0), c = w0 + (p.getZ(i) + 0.5) * (w1 - w0);
    at.copy(o).addScaledVector(u, a).addScaledVector(v, b).addScaledVector(w, c);
    pos.set([at.x, at.y, at.z], i * 3); col.set([color.r, color.g, color.b], i * 3);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}

const colourOf = (g) => new THREE.Color(g.attributes.color.getX(0), g.attributes.color.getY(0), g.attributes.color.getZ(0));

/**
 * The asset's closed book (models.js bake: the arm-book box and the arm-pages edges, in the model's frame) rebuilt as
 * two halves and a leaf in the same place and colours. Returns { parts: [geometry with userData.group], frame } where
 * frame = { o: the middle of the spine, u: spine to the page edge, v: up through the covers, w: along the spine,
 * width, thick, length }.
 */
export function buildBook(cover, pages) {
  const p = cover.attributes.position, corners = [];
  for (let i = 0; i < p.count; i++) {
    const c = new THREE.Vector3().fromBufferAttribute(p, i);
    if (!corners.some((k) => k.distanceTo(c) < 1e-4)) corners.push(c);
  }
  if (corners.length !== 8) throw new Error(`the book is not a box (${corners.length} corners)`);
  const mid = corners.reduce((a, c) => a.add(c), new THREE.Vector3()).multiplyScalar(1 / 8);
  const c0 = corners[0], edges = corners.slice(1).map((c) => c.clone().sub(c0)).sort((a, b) => a.length() - b.length());
  const ev = edges[0], eu = edges.find((e) => Math.abs(e.clone().normalize().dot(ev.clone().normalize())) < 0.01);
  const ew = edges.find((e) => Math.abs(e.clone().normalize().dot(ev.clone().normalize())) < 0.01 && Math.abs(e.clone().normalize().dot(eu.clone().normalize())) < 0.01 && e !== eu);
  const thick = ev.length(), width = eu.length(), length = ew.length();
  const v = ev.clone().normalize(); if (v.y < 0) v.negate();
  const pc = new THREE.Vector3(), pp = pages.attributes.position;
  for (let i = 0; i < pp.count; i++) pc.add(new THREE.Vector3().fromBufferAttribute(pp, i));
  pc.multiplyScalar(1 / pp.count);
  const u = eu.clone().normalize(); if (pc.clone().sub(mid).dot(u) < 0) u.negate(); // (the page edges are on the far side from the spine)
  const w = new THREE.Vector3().crossVectors(u, v); // (u v w right-handed: box() keeps the faces outward)
  const o = mid.clone().addScaledVector(u, -width / 2);
  const ink = colourOf(cover), paper = colourOf(pages);
  const ct = thick * 0.1, pv = thick / 2 - ct, L = length / 2;
  const part = (g, group) => { g.userData.group = group; return g; };
  const parts = [
    part(box(o, u, v, w, [0, width], [-thick / 2, -pv], [-L, L], ink), 2), // the back cover (in the hand)
    part(box(o, u, v, w, [0.003, width - 0.006], [-pv, 0], [-L + 0.005, L - 0.005], paper), 2),
    part(box(o, u, v, w, [0.003, width - 0.006], [0, pv], [-L + 0.005, L - 0.005], paper), 3), // the half that opens
    part(box(o, u, v, w, [0, width], [pv, thick / 2], [-L, L], ink), 3),
    part(box(o, u, v, w, [0.004, width - 0.007], [0, 0.0012], [-L + 0.006, L - 0.006], paper), 4), // the leaf (inside, shut)
  ];
  return { parts, frame: { o, u, v, w, width, thick, length } };
}

/** Rodrigues: x turned by ang about the unit axis a (through the origin). */
const rod = (x, a, ang) => x.clone().multiplyScalar(Math.cos(ang)).add(new THREE.Vector3().crossVectors(a, x).multiplyScalar(Math.sin(ang))).addScaledVector(a, a.dot(x) * (1 - Math.cos(ang)));

/**
 * Where the open book goes (pax-life.js paxBook*): opened about the spine (halves at BOOK_BETA and pi - BOOK_BETA), it
 * is carried from where the closed book sits in the left hand to between both hands in READ_OPEN, the pages toward the
 * eyes: each hand at the outside edge of its half, behind the cover. As one turn about an axis through the spine and a
 * shift, so it stays rigid on the way (bopen 0..1 scales both). Returns the uniforms' values and how far each hand
 * ends from its half's edge.
 */
export function bookPlacement(frame, arm, head) {
  const { o, u, v } = frame, ax = new THREE.Vector3().crossVectors(u, v); // (turning about ax takes u toward v)
  const grip = (top) => o.clone().add(rod(u.clone().multiplyScalar(frame.width - 0.025).addScaledVector(v, (top ? 1 : -1) * (frame.thick / 2 + 0.018)), ax, top ? Math.PI - BOOK_BETA : BOOK_BETA));
  const gb = grip(false), gt = grip(true);
  const L = armPose(arm, 1, READ_OPEN), R = armPose(arm, -1, READ_OPEN);
  const HL = handAt(arm, 1).applyMatrix4(L), HR = handAt(arm, -1).applyMatrix4(R);
  const eyes = new THREE.Vector3(head[0], head[1] + 0.03, head[2] + 0.08);
  const frameOf = (a, n) => { a = a.clone().normalize(); n = n.clone().addScaledVector(a, -n.dot(a)).normalize(); return new THREE.Matrix4().makeBasis(a, n, new THREE.Vector3().crossVectors(a, n)); };
  const midS = gb.clone().add(gt).multiplyScalar(0.5), midT = HL.clone().add(HR).multiplyScalar(0.5);
  const Rp = frameOf(HR.clone().sub(HL), eyes.clone().sub(midT)).multiply(frameOf(gt.clone().sub(gb), v).transpose()); // (book frame -> the hands' frame)
  const P = new THREE.Matrix4().makeTranslation(midT.x, midT.y, midT.z).multiply(Rp).multiply(new THREE.Matrix4().makeTranslation(-midS.x, -midS.y, -midS.z));
  const T = L.clone().invert().multiply(P); // (rest -> rest: the left arm's pose then puts it at P)
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(T));
  const phi = 2 * Math.acos(Math.min(1, Math.abs(q.w))), sgn = q.w < 0 ? -1 : 1;
  const K = phi > 1e-6 ? new THREE.Vector3(q.x * sgn, q.y * sgn, q.z * sgn).normalize() : new THREE.Vector3(0, 1, 0);
  const m = o.clone().applyMatrix4(T).sub(o);
  return { O: o.clone(), X: ax, K, phi, M: m, missL: gb.clone().applyMatrix4(P).distanceTo(HL), missR: gt.clone().applyMatrix4(P).distanceTo(HR) };
}

/**
 * Two earbuds in the ears of a seated passenger geometry (models.js, before addPaxAttributes): found from the head
 * socket (the outermost skin beside the head at ear height). Returns { parts, ears: { 1: centre, -1: centre } }.
 */
export function buildEarbuds(g, head) {
  const pos = g.attributes.position, arm = g.attributes.paxArm, n = pos.count, ears = {}, parts = [];
  for (const s of [1, -1]) {
    const cand = [];
    for (let i = 0; i < n; i++) {
      if (arm && arm.getX(i) > 0.5) continue;
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), dx = (x - head[0]) * s;
      if (dx > 0.09 && Math.abs(y - head[1]) < 0.07 && Math.abs(z - head[2]) < 0.08) cand.push([dx, x, y, z]);
    }
    if (!cand.length) return null;
    const far = Math.max(...cand.map((c) => c[0])), ear = cand.filter((c) => c[0] > far - 0.02);
    const c = [1, 2, 3].map((k) => ear.reduce((a, e) => a + e[k], 0) / ear.length);
    // the bud: a small white body sitting in the ear, its stem down the cheek side (like the ones people wear)
    const at = new THREE.Vector3(head[0] + s * (far - 0.004), c[1] - 0.004, c[2] + 0.006);
    ears[s] = at;
    const X = new THREE.Vector3(s, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, s); // (right-handed for either side)
    const white = new THREE.Color(0.86, 0.87, 0.88);
    for (const b of [box(at, X, Y, Z, [-0.006, 0.008], [-0.006, 0.008], [-0.007, 0.007], white), box(at, X, Y, Z, [0.0, 0.006], [-0.026, -0.006], [-0.003, 0.003], white)]) {
      b.userData.group = 5; parts.push(b);
    }
  }
  return { parts, ears };
}

/** base plus extra parts (non-indexed, position + normal + colour): the merged geometry, every part with paxArm and paxG. */
export function appendParts(base, parts, arm = 0) {
  const all = [base, ...parts].map((g) => {
    const n = g.attributes.position.count, out = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color']) out.setAttribute(k, g.attributes[k]);
    out.setAttribute('paxArm', g.attributes.paxArm ?? new THREE.BufferAttribute(new Float32Array(n).fill(g === base ? 0 : g.userData.arm ?? arm), 1));
    out.setAttribute('paxG', g.attributes.paxG ?? new THREE.BufferAttribute(new Float32Array(n).fill(g.userData.group ?? 0), 1));
    return out;
  });
  return mergeGeometries(all);
}
