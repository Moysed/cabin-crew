// A check, not part of the game (Mond 2026-11-25: "the hands do not really hold the bags"): where the GPU really draws
// each standing passenger's hands. The hand's vertices of one instance are drawn with that instance's own buffers
// through the passengers' own shader (pax-life.js paxify: paxPose + paxWalkPose), each vertex to a pixel of its own
// in a float target that holds its position in the cabin; read back and averaged. people.js grips() checks the same
// hands with the shader's sums done in JS: this says whether those sums are the shader's.
import * as THREE from 'three';

/**
 * renderer: the game's; meshOf(look): that look's instanced mesh. which: [{ look, i }] (people.js grips() entries). Returns [{ look, i, R: [x, y, z],
 * L: [x, y, z] }] (the middle of the right and the left hand as drawn, in the cabin).
 */
export function gpuHands(renderer, which, meshOf) {
  const out = [];
  for (const { look, i } of which) {
    const im = meshOf(look);
    if (!im?.geometry.userData.paxJoints?.hips) { out.push({ look, i, err: `no mesh ${look}` }); continue; }
    const rig = im.geometry.userData.paxJoints, px = drawVerts(renderer, im, i, [...rig[-1].hand, ...rig[1].hand]), n = px.length / 4;
    const mean = (from, to) => { const s = [0, 0, 0]; let k = 0; for (let j = from; j < to; j++) { if (px[j * 4 + 3] < 0.5) continue; s[0] += px[j * 4]; s[1] += px[j * 4 + 1]; s[2] += px[j * 4 + 2]; k++; } return k ? { p: s.map((v) => v / k), k } : null; };
    const r = mean(0, rig[-1].hand.length), l = mean(rig[-1].hand.length, n);
    out.push({ look, i, R: r?.p ?? null, L: l?.p ?? null, kR: r?.k ?? 0, nR: rig[-1].hand.length });
  }
  return out;
}

/**
 * The phone or the book a seated passenger holds (pax-life.js: paxM + 10 on its vertices), as the GPU draws it for
 * instance i of look: its size (the longest distance between two of its vertices, m; rigid in the hand it stays its
 * rest size; shrunk into the hand before it is taken out it is about 0) and its rest size. Mond 2026-11-25: the book
 * stretched from the hand to the lap.
 */
export function gpuProp(renderer, meshOf, look, i) {
  const im = meshOf(look), A = im?.geometry.attributes;
  if (!A?.paxM) return { look, i, err: `no mesh ${look}` };
  const verts = [];
  for (let v = 0; v < A.paxM.count; v++) if (A.paxM.getX(v) > 7) verts.push(v);
  if (!verts.length) return { look, i, err: 'nothing held' };
  const px = drawVerts(renderer, im, i, verts), pts = [], rest = verts.map((v) => [A.position.getX(v), A.position.getY(v), A.position.getZ(v)]);
  for (let j = 0; j < verts.length; j++) if (px[j * 4 + 3] > 0.5) pts.push([px[j * 4], px[j * 4 + 1], px[j * 4 + 2]]);
  const span = (P) => { let d = 0; for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) d = Math.max(d, Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1], P[a][2] - P[b][2])); return d; };
  const c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length, s[2] + p[2] / pts.length], [0, 0, 0]);
  // the book that opens (pax-props.js): each part on its own, rigid (its size against its rest size): 2 the held half,
  // 3 the other half, 4 the leaf
  const groups = {};
  for (const g of [2, 3, 4]) {
    const js = verts.map((v, j) => (Math.round(A.paxW.getW(v)) === 10 + g ? j : -1)).filter((j) => j >= 0);
    if (!js.length) continue;
    const P = js.filter((j) => px[j * 4 + 3] > 0.5).map((j) => [px[j * 4], px[j * 4 + 1], px[j * 4 + 2]]);
    groups[g] = { span: span(P), rest: span(js.map((j) => rest[j])), at: P.reduce((t, q) => [t[0] + q[0] / P.length, t[1] + q[1] / P.length, t[2] + q[2] / P.length], [0, 0, 0]) };
  }
  return { look, i, n: verts.length, drawn: pts.length, span: span(pts), rest: span(rest), at: c, groups };
}

/**
 * The earbuds of instance i of a seated look as the GPU draws them (Mond 2026-11-25: "put the earphones really in the
 * ears"): per side, the middle of the bud, the ear it goes in (the head's own vertex nearest the bud at rest, drawn
 * the same way), the distance between them now and at rest, and the bud's size against its rest size.
 */
export function gpuBuds(renderer, meshOf, look, i) {
  const im = meshOf(look), A = im?.geometry.attributes;
  if (!A?.paxM) return { look, i, err: `no mesh ${look}` };
  const out = { look, i };
  const at = (v) => [A.position.getX(v), A.position.getY(v), A.position.getZ(v)];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const mean = (P) => P.reduce((s, p) => [s[0] + p[0] / P.length, s[1] + p[1] / P.length, s[2] + p[2] / P.length], [0, 0, 0]);
  const span = (P) => { let d = 0; for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) d = Math.max(d, dist(P[a], P[b])); return d; };
  for (const s of [1, -1]) {
    const buds = [];
    for (let v = 0; v < A.paxW.count; v++) if (A.paxW.getW(v) > 14.5 && A.paxS.getW(v) === s) buds.push(v);
    if (!buds.length) { out[s] = null; continue; }
    const c0 = mean(buds.map(at));
    // the ear point: where the bud sits at rest, carried by the head. Four head vertices round it (not in one plane);
    // the bud's middle in their affine frame at rest is the same in their frame as drawn (the head is rigid)
    const head = [];
    for (let v = 0; v < A.paxW.count; v++) if (A.paxW.getW(v) < 0.5 && A.paxS.getW(v) === 0 && A.paxW.getX(v) > 0.99) head.push([dist(at(v), c0), v]);
    head.sort((a, b) => a[0] - b[0]);
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const det = (a, b, c) => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    const anc = [];
    for (const [, v] of head) {
      const P0 = anc.map(at), p = at(v);
      if (anc.length === 1 && dist(P0[0], p) < 0.01) continue;
      if (anc.length === 2 && Math.hypot(...(() => { const a = sub(P0[1], P0[0]), b = sub(p, P0[0]); return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; })()) < 1e-4) continue;
      if (anc.length === 3 && Math.abs(det(sub(P0[1], P0[0]), sub(P0[2], P0[0]), sub(p, P0[0]))) < 1e-6) continue;
      anc.push(v); if (anc.length === 4) break;
    }
    const R0 = anc.map(at), e1 = sub(R0[1], R0[0]), e2 = sub(R0[2], R0[0]), e3 = sub(R0[3], R0[0]), r = sub(c0, R0[0]), D = det(e1, e2, e3);
    const w = [det(r, e2, e3) / D, det(e1, r, e3) / D, det(e1, e2, r) / D]; // (c0 = R0 + w . (e1 e2 e3))
    const px = drawVerts(renderer, im, i, [...buds, ...anc]);
    const P = buds.map((_, j) => [px[j * 4], px[j * 4 + 1], px[j * 4 + 2]]);
    const Q = anc.map((_, k) => [px[(buds.length + k) * 4], px[(buds.length + k) * 4 + 1], px[(buds.length + k) * 4 + 2]]);
    const f1 = sub(Q[1], Q[0]), f2 = sub(Q[2], Q[0]), f3 = sub(Q[3], Q[0]);
    const e = [0, 1, 2].map((k) => Q[0][k] + w[0] * f1[k] + w[1] * f2[k] + w[2] * f3[k]);
    const c = mean(P);
    out[s] = { bud: c.map((x) => +x.toFixed(4)), ear: e.map((x) => +x.toFixed(4)), d: +dist(c, e).toFixed(4), size: +(span(P) / span(buds.map(at))).toFixed(4) };
  }
  return out;
}

/** Vertices `verts` of instance i of an instanced passenger mesh, each to a pixel of its own: [x, y, z, 1] in the cabin per vertex. */
function drawVerts(renderer, im, i, verts) {
  {
    const A = im.geometry.attributes;
    const n = verts.length, W = 64, H = Math.ceil(n / W);
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'paxW', 'paxP', 'paxS', 'paxE', 'paxM']) {
      if (!A[name]) continue;
      const a = A[name], sz = a.itemSize, arr = new Float32Array(n * 3 * sz);
      verts.forEach((v, j) => { for (let c = 0; c < 3; c++) for (let e = 0; e < sz; e++) arr[(j * 3 + c) * sz + e] = a.array[v * sz + e]; });
      g.setAttribute(name, new THREE.BufferAttribute(arr, sz));
    }
    for (const name of ['paxWalk', 'paxStow', 'paxStow2']) if (A[name]) g.setAttribute(name, new THREE.InstancedBufferAttribute(Float32Array.from(A[name].array.slice(i * 4, i * 4 + 4)), 4)); // (a seated look has paxWalk only)
    const base = Array.isArray(im.material) ? im.material[0] : im.material;
    const m = new THREE.MeshBasicMaterial();
    m.onBeforeCompile = (sh, r) => {
      base.onBeforeCompile.call(base, sh, r); // (the passengers' own: paxify)
      const vEnd = sh.vertexShader.lastIndexOf('}');
      sh.vertexShader = `varying vec3 vPgW;\n${sh.vertexShader.slice(0, vEnd)}
  vec4 pgW = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
  vPgW = pgW.xyz;
  int pgI = gl_VertexID / 3, pgC = gl_VertexID - pgI * 3;
  vec2 pgPx = vec2(float(pgI % ${W}), float(pgI / ${W})) + 0.5;
  vec2 pgOff = pgC == 0 ? vec2(-1.0, -1.0) : pgC == 1 ? vec2(3.0, -1.0) : vec2(-1.0, 3.0);
  gl_Position = vec4((pgPx + pgOff * 0.5) / vec2(${W}.0, ${H}.0) * 2.0 - 1.0, 0.0, 1.0);
}`;
      const fEnd = sh.fragmentShader.lastIndexOf('}');
      sh.fragmentShader = `varying vec3 vPgW;\n${sh.fragmentShader.slice(0, fEnd)}  gl_FragColor = vec4(vPgW, 1.0);\n}`;
    };
    m.customProgramCacheKey = () => 'gpugrip';
    m.depthTest = false; m.depthWrite = false; m.side = THREE.DoubleSide;
    const probe = new THREE.InstancedMesh(g, m, 1);
    const M = new THREE.Matrix4();
    im.getMatrixAt(i, M); probe.setMatrixAt(0, M.premultiply(im.matrixWorld)); // (the probe stands at the origin: the mesh's own place goes in its instance)
    probe.frustumCulled = false;
    const sc = new THREE.Scene(); sc.add(probe);
    const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const prev = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), xr = renderer.xr.enabled;
    renderer.xr.enabled = false;
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear();
    renderer.render(sc, new THREE.OrthographicCamera());
    const px = new Float32Array(W * H * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
    renderer.setRenderTarget(prev); renderer.setClearColor(cc, ca); renderer.xr.enabled = xr;
    rt.dispose(); g.dispose(); m.dispose();
    return px;
  }
}
