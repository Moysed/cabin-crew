// The cabin's low-poly models (cabin-crew-assets, copied to assets/models by scripts/sync-models.mjs).
// Loads the GLBs the cabin needs before the first frame and bakes each into plain geometries, so everything can share
// ONE vertex-coloured material and batch: a model is its "base" geometry (shared Lambert material), an optional "glow"
// geometry (lit parts: one shared unlit material) and named parts that keep a material of their own so the game can
// recolour them (the door's status-lamp, the call light, the lavatory sign).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addOutline } from './toon.js';
import { PAX_POSE, addPaxAttributes, paxify } from './pax-life.js';
import { buildBook, buildEarbuds, appendParts } from './pax-props.js';

/**
 * Materials shared by every model. shell: walls, floor and ceiling (see-through in MR, so not shared with the rest).
 * toon.js applyToon() swaps base and shell for the cartoon ones and adds MAT.outline, before the cabin is built.
 */
export const MAT = {
  base: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  shell: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
};
MAT.base.name = 'cabin-models'; MAT.shell.name = 'cabin-shell'; MAT.glow.name = 'cabin-glow';
/** Parts that keep their own material (recoloured by the game). */
const NAMED = new Set(['status-lamp', 'call-light', 'lav-sign']);

/** Every model the cabin draws. */
export const CABIN_MODELS = [
  'seat-base', 'seat-back', 'seat-tray', 'wall-module', 'wall-module-exit', 'window-shade', 'bin-module', 'bin-door',
  'call-light', 'seatbelt-sign', 'floor-light', 'ceiling-end', 'exit-sign', 'door-frame', 'door-leaf', 'door-lever', 'door-handle', 'slide',
  'galley-shell', 'galley-upper-shell', 'galley-oven-door', 'galley-drawer', 'galley-locker-door', 'coffee-jug', 'drinks-pack', 'meal-box', 'meal', 'ice-bucket', 'lavatory-shell', 'lav-leaf', 'lav-door-centre', 'rear-locker', 'jump-seat', 'review-card', 'handset-cradle',
  'handset', 'equipment-rack', 'status-tag-ok', 'status-tag-bad', 'extinguisher', 'extinguisher-body', 'ext-pin', 'oxygen-bottle',
  'first-aid-kit', 'megaphone', 'smoke-hood', 'fire-bag', 'aed', 'torch', 'life-vests', 'fire-kit',
  'demo-belt', 'demo-belt-l', 'demo-belt-r', 'demo-exits', 'demo-mask', 'demo-vest', 'demo-card', 'demo-devices',
  'passenger-seated-a', 'passenger-seated-b', 'passenger-seated-c', 'passenger-seated-d', 'passenger-seated-e', 'passenger-seated-f', 'passenger-child-seated',
  'passenger-standing-a', 'passenger-standing-b', 'passenger-standing-c', 'passenger-standing-d', 'passenger-standing-e', 'passenger-standing-f', 'passenger-child-standing', 'ground-staff', 'boarding-pass', 'big-bag', 'bag-tag', 'blanket',
  'sick-bag', 'belt-open', 'laptop', 'aisle-bag', 'fire-device', 'containment-bag',
  'cart-body', 'water-bottle', 'juice-carton', 'coffee-pot', 'cup',
  'flame', 'crew-seated', 'crew-body', 'crew-head', 'crew-hand', 'crew-f-body', 'crew-f-head', 'crew-f-hand',
  'briefing-table', 'briefing-screen', 'crew-trolley', 'crew-lockers', 'wall-clock', 'question-card',
];

/** Plain geometry: non-indexed, position + normal + float RGB colour, in the model's own frame. */
function plain(mesh) {
  let g = mesh.geometry.clone();
  g.applyMatrix4(mesh.matrixWorld);
  if (g.index) g = g.toNonIndexed();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', g.getAttribute('position'));
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  out.setAttribute('normal', g.getAttribute('normal'));
  const n = g.getAttribute('position').count, col = new Float32Array(n * 3), src = g.getAttribute('color');
  const c = mesh.material.color ?? new THREE.Color(1, 1, 1);
  for (let i = 0; i < n; i++) {
    col[i * 3] = src ? src.getX(i) : c.r; col[i * 3 + 1] = src ? src.getY(i) : c.g; col[i * 3 + 2] = src ? src.getZ(i) : c.b;
  }
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // a model's designed shapes (morph targets named "face-...": crew-f-head's faces) ride along as plain offsets per
  // vertex; crew-look.js gives each person one. (The other morph targets are not kept: nothing here plays them.)
  const morphs = g.morphAttributes.position, turns = g.morphAttributes.normal, names = mesh.morphTargetDictionary;
  if (morphs && names) {
    for (const [name, i] of Object.entries(names)) if (name.startsWith('face-') && morphs[i]) (out.userData.shapes ??= {})[name] = { position: morphs[i].array, normal: turns?.[i]?.array ?? null };
  }
  return out;
}

/** One GLB scene -> { base, glow, named: { name: { geo, color } } }. */
function bake(scene, { book = false } = {}) {
  scene.updateMatrixWorld(true);
  const parts = { base: [], glow: [] }, named = {}, bookParts = {};
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material, g = plain(o);
    if (NAMED.has(m.name)) {
      const col = (m.emissive && m.emissive.getHex() ? m.emissive : m.color).clone();
      named[m.name] = { geo: g, color: col };
    } else if (m.emissive && m.emissive.getHex() !== 0) parts.glow.push(g);
    else if (/^arm-/.test(m.name)) { // a passenger's arm (pax-life.js bends it): the baker put its colour in the material
      const c = g.attributes.color;
      for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * m.color.r, c.getY(i) * m.color.g, c.getZ(i) * m.color.b);
      g.userData.arm = /^arm-(phone|screen|book|pages)$/.test(m.name) ? 2 : 1; // (2: what the hand holds, the phone or the book: pax-life.js brings it out of a pocket)
      if (book && /^arm-(book|pages)$/.test(m.name)) (bookParts[m.name] ??= []).push(g); // (rebuilt below as a book that opens)
      else parts.base.push(g);
    } else parts.base.push(g);
  });
  // the book (seated-b): the asset's closed box, rebuilt as two halves on a hinge and a leaf (pax-props.js; Mond
  // 2026-11-25: "let the book open"), in the same place and colours
  let bookFrame = null;
  if (bookParts['arm-book']) {
    const merge1 = (l) => (l.length === 1 ? l[0] : mergeGeometries(l));
    const bk = buildBook(merge1(bookParts['arm-book']), merge1(bookParts['arm-pages'] ?? bookParts['arm-book']));
    for (const g of bk.parts) { g.userData.arm = 2; parts.base.push(g); }
    bookFrame = bk.frame;
  }
  // a model with arms: every vertex says whether it is on an arm (paxArm 1) before the parts merge; and which part of
  // the book (paxG, pax-props.js)
  if (parts.base.some((g) => g.userData.arm)) {
    for (const g of parts.base) g.setAttribute('paxArm', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(g.userData.arm || 0), 1));
    for (const g of parts.base) g.setAttribute('paxG', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(g.userData.group || 0), 1));
  }
  const merge = (list) => (list.length ? (list.length === 1 ? list[0] : mergeGeometries(list)) : null);
  return { base: merge(parts.base), glow: merge(parts.glow), named, book: bookFrame };
}

/** Flip the winding of a non-indexed geometry (after a mirror). */
function flipWinding(g) {
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name], s = a.itemSize, arr = a.array;
    for (let t = 0; t < a.count; t += 3) {
      for (let k = 0; k < s; k++) { const i1 = (t + 1) * s + k, i2 = (t + 2) * s + k; const v = arr[i1]; arr[i1] = arr[i2]; arr[i2] = v; }
    }
  }
  return g;
}

/**
 * Load the models (ids) and the manifest. Rejects if any of them fails: the page then draws the greybox.
 * Returns the model library (see createLib).
 */
export async function loadModels(ids = CABIN_MODELS, base = '/models/') {
  const res = await fetch(`${base}manifest.json`, { cache: 'no-cache' }); // (always the newest: it names each GLB's version)
  if (!res.ok) throw new Error(`manifest.json: HTTP ${res.status}`);
  const manifest = await res.json();
  const loader = new GLTFLoader();
  const baked = new Map();
  await Promise.all(ids.map(async (id) => {
    const m = manifest.models[id];
    if (!m) throw new Error(`${id} is not in the manifest`);
    const gltf = await loader.loadAsync(base + m.file + (m.v ? `?v=${m.v}` : ''));
    const pose = PAX_POSE[id];
    const b = bake(gltf.scene, { book: pose?.kind === 1 && !pose.walk });
    // a seated passenger with empty hands: earbuds, in the ears (pax-props.js; they come out of a pocket when they sit)
    let ears = null;
    if (pose && !pose.walk && pose.kind === 0 && b.base && m.sockets?.head && m.sockets.shoulderL) {
      const eb = buildEarbuds(b.base, m.sockets.head);
      if (eb) { b.base = appendParts(b.base, eb.parts); ears = eb.ears; }
    }
    // a passenger: the shader breathes, blinks and turns their head (pax-life.js)
    if (pose && b.base && m.sockets?.head) addPaxAttributes(b.base, { head: m.sockets.head, hip: pose.hip, arm: m.sockets.shoulderL ? { shoulder: m.sockets.shoulderL, elbow: m.sockets.elbowL, wrist: m.sockets.wristL } : null, kind: pose.kind, walk: !!pose.walk, book: b.book, ears });
    baked.set(id, b);
  }));
  return createLib(baked, manifest);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
/** A matrix: at (x y z), turned by yaw about Y (then pitch about X, roll about Z, in the turned frame), uniform scale. */
export function matrixAt(x, y, z, yaw = 0, pitch = 0, scale = 1, out = new THREE.Matrix4(), roll = 0) {
  _q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ'));
  return out.compose(_v.set(x, y, z), _q, _s.set(scale, scale, scale));
}

/** The passenger copies of the shared materials (and of the outlines, which must move the same way). */
function makePaxMaterials() {
  if (MAT.pax?.userData.from === MAT.base) return;
  MAT.pax = paxify(MAT.base);
  MAT.pax.userData.from = MAT.base;
  if (MAT.outline) {
    const st = MAT.outline.userData.styles;
    const styles = { plain: paxify(st.plain), glow: paxify(st.glow), hover: paxify(st.hover) };
    for (const m of Object.values(styles)) m.userData.styles = styles;
    MAT.paxOutline = styles.plain;
  } else MAT.paxOutline = null;
}
/** The outline that goes with a material (none for the shell or a material of its own kind). */
const outlineFor = (mat) => (mat.userData.pax ? MAT.paxOutline : mat === MAT.base || mat.userData.ownOf === MAT.base ? MAT.outline : null);

export function createLib(baked, manifest) {
  makePaxMaterials();
  const isPax = (id) => !!baked.get(id)?.base?.userData.pax;
  const info = (id) => manifest.models[id];
  const geo = (id, part = 'base') => baked.get(id)?.[part] ?? null;
  const centres = new Map(); // id -> Vector3 (bounding-box middle in the model frame)
  const centred = new Map(); // `${id}|${part}` -> geometry moved so that middle is at 0
  const centre = (id) => {
    if (!centres.has(id)) { const b = info(id).bounds; centres.set(id, new THREE.Vector3().fromArray(b.min).add(_v.fromArray(b.max)).multiplyScalar(0.5)); }
    return centres.get(id);
  };
  const geoC = (id, part, g) => {
    const k = `${id}|${part}`;
    if (!centred.has(k)) { const c = centre(id); centred.set(k, g.clone().translate(-c.x, -c.y, -c.z)); }
    return centred.get(k);
  };

  const lib = {
    manifest, info, geo, centre,
    sockets: (id) => info(id).sockets ?? {},
    has: (id) => baked.has(id),

    /**
     * A mesh of one model: the base part, with the glow part and the named parts as children.
     * own: the base gets its own material (an interactable glows on its own); centred: the mesh's origin is the
     * middle of the model (put() still takes the model's own origin); glowMat: a material for the glow part.
     */
    mesh(id, { own = false, centred: cen = false, glowMat = MAT.glow } = {}) {
      const b = baked.get(id);
      if (!b) throw new Error(`model ${id} not loaded`);
      const g = (part, gg) => (cen ? geoC(id, part, gg) : gg);
      const pax = isPax(id);
      const mat = pax ? (own ? paxify(MAT.base, { shareColor: false }) : MAT.pax) : own ? MAT.base.clone() : MAT.base;
      if (own) mat.userData.ownOf = MAT.base;
      const mesh = new THREE.Mesh(b.base ? g('base', b.base) : new THREE.BufferGeometry(), mat);
      mesh.name = id;
      mesh.userData.model = id;
      if (cen) mesh.userData.centre = centre(id).clone();
      if (b.glow) { const gm = new THREE.Mesh(g('glow', b.glow), glowMat); gm.name = `${id}:glow`; mesh.add(gm); mesh.userData.glow = gm; }
      addOutline(mesh, outlineFor(mat));
      mesh.userData.named = {};
      for (const [name, n] of Object.entries(b.named)) {
        const nm = new THREE.Mesh(g(name, n.geo), new THREE.MeshBasicMaterial({ color: n.color, toneMapped: false }));
        nm.name = `${id}:${name}`;
        mesh.add(nm);
        mesh.userData.named[name] = nm;
      }
      return mesh;
    },

    /** Place a mesh by its model origin o ({x y z}) and yaw (and scale): handles centred meshes. */
    put(mesh, o, yaw = 0, scale = 1) {
      const c = mesh.userData.centre;
      mesh.rotation.set(0, yaw, 0);
      mesh.scale.setScalar(scale);
      mesh.position.set(o.x, o.y ?? 0, o.z);
      if (c) mesh.position.add(_v.copy(c).multiplyScalar(scale).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw));
      return mesh;
    },

    /** An InstancedMesh of one part of a model (count instances, all hidden until set). */
    instanced(id, count, { part = 'base', material } = {}) {
      const g = geo(id, part);
      if (!g) return null;
      const im = new THREE.InstancedMesh(g, material ?? (part === 'glow' ? MAT.glow : isPax(id) ? MAT.pax : MAT.base), count);
      im.name = `${id}:${part}*${count}`;
      im.frustumCulled = false; // instances move (doors, shades): no stale bounds
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      for (let i = 0; i < count; i++) im.setMatrixAt(i, zero);
      if (part === 'base') addOutline(im, outlineFor(im.material));
      return im;
    },

    /** An InstancedMesh of geometry built in code (non-indexed, with a colour attribute), in the models' look. */
    instancedGeometry(g, count, name = 'built') {
      const im = new THREE.InstancedMesh(g, MAT.base, count);
      im.name = `${name}*${count}`;
      im.frustumCulled = false;
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      for (let i = 0; i < count; i++) im.setMatrixAt(i, zero);
      addOutline(im, outlineFor(im.material));
      return im;
    },

    /** One mesh of geometry built in code (non-indexed, with a colour attribute), in the models' look. own: its own material (it glows, or takes a colour, on its own). */
    built(g, { own = false, name = 'built' } = {}) {
      const mat = own ? MAT.base.clone() : MAT.base;
      if (own) mat.userData.ownOf = MAT.base;
      const m = new THREE.Mesh(g, mat);
      m.name = name;
      addOutline(m, outlineFor(mat));
      return m;
    },

    /**
     * A batch of static models merged into one mesh per material: add(id, matrix) as often as needed, then build().
     * A mirrored matrix (negative determinant) is fine. Named parts come back as their own meshes.
     */
    batch(material = MAT.base) {
      const base = [], glow = [], named = [];
      return {
        add(id, matrix) {
          const b = baked.get(id);
          if (!b) throw new Error(`model ${id} not loaded`);
          const flip = matrix.determinant() < 0;
          // (a model's outline normals are not turned by applyMatrix4: the merged mesh gets its own in build())
          const tf = (g) => { const c = g.clone().applyMatrix4(matrix); for (const a of ['olNormal', 'paxW', 'paxP', 'paxS', 'paxE', 'paxArm', 'paxL']) c.deleteAttribute(a); return flip ? flipWinding(c) : c; };
          if (b.base) base.push(tf(b.base));
          if (b.glow) glow.push(tf(b.glow));
          const out = {};
          for (const [name, n] of Object.entries(b.named)) {
            const nm = new THREE.Mesh(tf(n.geo), new THREE.MeshBasicMaterial({ color: n.color, toneMapped: false }));
            nm.name = `${id}:${name}`;
            named.push(nm);
            out[name] = nm;
          }
          return out;
        },
        /** Merge raw geometry (with a colour attribute) into the base part. */
        addGeometry(g) { base.push(g); },
        build() {
          const meshes = [];
          if (base.length) {
            const m = new THREE.Mesh(mergeGeometries(base), material);
            if (material === MAT.base) addOutline(m, MAT.outline);
            meshes.push(m);
          }
          if (glow.length) meshes.push(new THREE.Mesh(mergeGeometries(glow), MAT.glow));
          return [...meshes, ...named];
        },
      };
    },

    /** Triangles of one model (all parts), for the budget log. */
    tris: (id) => info(id)?.tris ?? 0,
  };
  return lib;
}

/** A box with a flat vertex colour (for walls, floor and ceiling), non-indexed so it merges with the models. */
export function colourBox(w, h, d, x, y, z, color) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.deleteAttribute('uv');
  g.translate(x, y, z);
  const c = new THREE.Color(color), n = g.getAttribute('position').count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/**
 * An invisible hit shape for something drawn inside a bigger model: interact.js shows its glow as a soft colour.
 * Give it the shape of the thing (a disc on a round window), or the glow reads as a box floating in the cabin.
 * A part that an instance draws (an open bin door, a reclined back) is better as a mesh of its own: see faultMesh.
 */
export function hitShape(geometry) {
  const m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, visible: false, toneMapped: false }));
  m.userData.hit = true;
  return m;
}
export const hitBox = (w, h, d) => hitShape(new THREE.BoxGeometry(w, h, d));
