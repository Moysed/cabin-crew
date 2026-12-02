#!/usr/bin/env node
// Cabin Crew -> LowPoly Studio: the static cabin, as the game draws it, as scene objects.
//
// It does not retype a single number. It runs the game's own builder (src/cabin/build-models.js buildModelCabin, the
// one main.js calls) in node, with a recording stand-in for the model library: every model the builder places (a mesh,
// an instance, a merged static model) is read back from the finished scene graph as its world matrix in the cabin frame,
// turned into LowPoly's position / rotation (degrees, XYZ) / scale, and grouped by kind under "cabin-models".
// What stays out (people, hand-held props, runtime-only things) is in SKIP below, each with its reason.
//
//   node tools/lowpoly-sync.mjs                       counts per kind; writes the subtree and the spec list
//   node tools/lowpoly-sync.mjs --merge <scene.json>  + the whole scene doc with only "cabin-models" replaced
//   node tools/lowpoly-sync.mjs --check <scene.json>  compare a scene (get_scene dump) with what the game places
//
// <scene.json>: what the lowpoly MCP get_scene returned (the whole reply, or just its "data"). Model ids come from
// tools/lowpoly-models.json (spec id -> LowPoly model id); a model missing there is listed in specs-to-upload.json.
// Output goes to ../.tmp/lowpoly-sync/ (the cabin-crew repo's .tmp).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(here, '..');
const ASSETS = resolve(WEB, '..', 'cabin-crew-assets');
const OUT = resolve(WEB, '..', '.tmp', 'lowpoly-sync');
const IDS_FILE = join(here, 'lowpoly-models.json');

// ------------------------------------------------------------------ what goes in, and where
/** Model id -> kind (the sub-group under cabin-models). */
const KIND = {
  'seat-base': 'seats', 'seat-back': 'seats', 'seat-tray': 'seats',
  'wall-module': 'walls', 'wall-module-exit': 'walls', 'ceiling-end': 'walls',
  'bin-module': 'bins', 'bin-door': 'bins',
  'floor-light': 'lights-signs', 'seatbelt-sign': 'lights-signs', 'exit-sign': 'lights-signs',
  'door-frame': 'doors', 'door-leaf': 'doors', 'door-lever': 'doors', 'door-handle': 'doors',
  'jump-seat': 'stations', 'review-card': 'stations', 'handset-cradle': 'stations', 'equipment-rack': 'stations',
  'galley-shell': 'galley', 'galley-upper-shell': 'galley', 'galley-oven-door': 'galley', 'galley-drawer': 'galley', 'galley-locker-door': 'galley',
  'lavatory-shell': 'lav', 'lav-leaf': 'lav', 'lav-door-centre': 'lav', 'rear-locker': 'lav',
  'cart-body': 'cart',
};
const KIND_NAME = {
  seats: 'Seats (base, back, tray)', walls: 'Wall modules + ceiling ends', bins: 'Overhead bins', 'lights-signs': 'Floor lights + signs',
  doors: 'Doors (frame, leaf, lever, handle)', stations: 'Door stations (jump seat, card, handset cradle, rack)',
  galley: 'Galleys (front mirrored, aft)', lav: 'Lavatories + rear locker', cart: 'Drinks cart (at home)',
};
/** Models the builder places that stay out of the scene, and why. Anything placed that is in neither list stops the run. */
const SKIP = {
  handset: 'hand-held (taken off its cradle for calls)',
  'extinguisher-body': 'hand-held kit on the rack', 'ext-pin': 'hand-held kit (the extinguisher pin)', 'oxygen-bottle': 'hand-held kit on the rack',
  'first-aid-kit': 'hand-held kit on the rack', megaphone: 'hand-held kit on the rack', 'smoke-hood': 'hand-held kit on the rack',
  'fire-bag': 'hand-held kit on the rack', aed: 'hand-held kit on the rack', torch: 'hand-held kit on the rack', 'life-vests': 'hand-held kit on the rack',
  'coffee-jug': 'hand-held (galley coffee jug)', 'drinks-pack': 'hand-held (service: carried to the cart)', 'meal-box': 'hand-held (service: carried to the oven / cart)',
  'water-bottle': 'hand-held (galley + cart drinks)', 'juice-carton': 'hand-held (cart drink)', 'coffee-pot': 'hand-held (cart drink)',
  'ice-bucket': 'hand-held (fire drill)', 'bag-tag': 'hand-held (oversized bag drill)', blanket: 'hand-held (call bells)', 'sick-bag': 'hand-held (call bells)',
  cup: 'hand-held (cart cups)', meal: 'hand-held, hidden until the meals are on the cart',
  'demo-belt-l': 'hand-held safety-demo prop', 'demo-belt-r': 'hand-held safety-demo prop', 'demo-exits': 'hand-held safety-demo prop',
  'demo-mask': 'hand-held safety-demo prop', 'demo-vest': 'hand-held safety-demo prop', 'demo-card': 'hand-held safety-demo prop', 'demo-devices': 'hand-held safety-demo prop',
};
/** Placed by the builder but not drawn at the start (hidden, zero-scale instance, count 0): reported, never emitted. */
const RUNTIME_NOTE = {
  slide: 'escape slide: hidden until a door opens armed', 'crew-seated': 'person (crew in the jump seat), hidden until seated',
  'ground-staff': 'person, hidden', 'crew-trolley': 'crew bag in the bin, hidden until stowed', 'window-shade': 'all shades start up (zero-scale instances)',
  'status-tag-ok': 'runtime tag (count 0)', 'status-tag-bad': 'runtime tag (count 0)', 'aisle-bag': 'runtime carry-on (count 0)',
  'call-light': 'runtime (a ringing seat)',
};

// ------------------------------------------------------------------ a browser just enough for the builder
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.location ??= { search: '' };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }), fonts: { ready: Promise.resolve() } };
globalThis.navigator ??= { userAgent: 'node' };

const THREE = await import('three');
const { createLib, MAT } = await import('../src/cabin/models.js');
const { buildModelCabin } = await import('../src/cabin/build-models.js');
const L = await import('../src/cabin/layout.js');

// ------------------------------------------------------------------ the recording model library
const manifest = JSON.parse(readFileSync(join(ASSETS, 'manifest.json'), 'utf8'));
/** A stand-in geometry (one triangle, with the attributes the builder reads): where a model goes is all we keep. */
function stub() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
  return g;
}
const baked = new Map(Object.keys(manifest.models).map((id) => [id, { base: stub(), glow: null, named: {}, book: null }]));
const real = createLib(baked, manifest);
const lib = {
  ...real,
  // the real instanced mesh, tagged with its model (only the base part: a glow part is the same model again)
  instanced(id, count, opts = {}) {
    if ((opts.part ?? 'base') !== 'base') return null;
    const im = real.instanced(id, count, opts);
    if (im) im.userData.model = id;
    return im;
  },
  // a batch that keeps every model it is given: build() hands back one placeholder per model, at its matrix
  batch(material = MAT.base) {
    const list = [];
    return {
      add(id, matrix) { if (!baked.has(id)) throw new Error(`model ${id} not loaded`); list.push({ id, matrix: matrix.clone() }); return {}; },
      addGeometry() { procedural.n++; },
      build() {
        return list.map(({ id, matrix }) => {
          const m = new THREE.Mesh(new THREE.BufferGeometry(), material);
          m.matrixAutoUpdate = false; m.matrix.copy(matrix); m.userData.model = id; m.userData.batched = true;
          return m;
        });
      },
    };
  },
};
const procedural = { n: 0 };

// ------------------------------------------------------------------ build the cabin and read back every placement
const cabin = buildModelCabin(lib);
cabin.root.updateMatrixWorld(true);
const placed = []; // { model, M (cabin frame, the model's own origin) }
const hidden = new Map(); // model -> count placed but not drawn at the start
const note = (id) => hidden.set(id, (hidden.get(id) ?? 0) + 1);
const im4 = new THREE.Matrix4();
(function walk(o) {
  if (!o.visible) { o.traverse((c) => c.userData.model && note(c.userData.model)); return; }
  const id = o.userData.model;
  if (id) {
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.instanceMatrix.count; i++) {
        o.getMatrixAt(i, im4);
        if (i >= o.count || Math.abs(im4.determinant()) < 1e-9) { note(id); continue; }
        placed.push({ model: id, M: o.matrixWorld.clone().multiply(im4), i });
      }
    } else if (o.material?.visible === false) note(id);
    else {
      const M = o.matrixWorld.clone();
      const c = o.userData.centre; // a centred mesh: its geometry was moved so the middle is at 0; the model origin is at -c
      if (c) M.multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
      placed.push({ model: id, M });
    }
  }
  for (const c of o.children) walk(c);
})(cabin.root);

const unknown = [...new Set(placed.map((p) => p.model))].filter((id) => !KIND[id] && !SKIP[id]);
if (unknown.length) { console.error('placed but not classified (add to KIND or SKIP):', unknown.join(' ')); process.exit(1); }

// ------------------------------------------------------------------ labels (for names and spot checks), from layout.js
const near = (list, p) => list.reduce((b, c) => (Math.hypot(c.x - p.x, c.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? c : b));
const SEATS = []; for (let r = 1; r <= L.ROWS; r++) for (const [l, x] of Object.entries(L.SEAT_X)) SEATS.push({ k: `${r}${l}`, x, z: L.rowZ(r) });
const STS = L.STATIONS.map((k) => ({ k, x: L.STATION[k].door.x, z: L.STATION[k].door.z }));
const rowOf = (p) => `row ${Math.round((p.z - L.rowZ(1)) / 0.8) + 1} ${p.x < 0 ? 'L' : 'R'}`;
function label(model, p) {
  const k = KIND[model];
  if (k === 'seats') return near(SEATS, p).k;
  if (k === 'doors' || k === 'stations') return near(STS, p).k;
  if (k === 'galley') return p.z < 0 ? 'front' : 'aft';
  if (model === 'rear-locker') return 'by lav D';
  if (k === 'lav') return p.x < 0 ? 'lav D (L)' : 'lav E (R)';
  if (model === 'wall-module' || model === 'wall-module-exit' || model === 'bin-module' || model === 'bin-door') return rowOf(p);
  if (model === 'ceiling-end') return p.z < 0 ? 'front' : 'rear';
  return `z ${p.z.toFixed(2)}`;
}

// ------------------------------------------------------------------ LowPoly objects
const r3 = (v) => Math.round(v * 1000) / 1000 + 0; // (+0: no -0)
const r2 = (v) => Math.round(v * 100) / 100 + 0;
const DEG = 180 / Math.PI;
function trs(M) {
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  M.decompose(p, q, s);
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  // XYZ (a, b, c) is the same turn as (a + 180, 180 - b, c + 180): keep the one with less x and z (a yaw of 180
  // reads [0, 180, 0], not [-180, 0, -180])
  const wrap = (a) => { const d = ((a * DEG + 180) % 360 + 360) % 360 - 180; return d === -180 ? 180 : d; };
  const A = [e.x, e.y, e.z].map(wrap), B = [wrap(e.x + Math.PI), wrap(Math.PI - e.y), wrap(e.z + Math.PI)];
  const rot = (Math.abs(B[0]) + Math.abs(B[2]) + 1e-6 < Math.abs(A[0]) + Math.abs(A[2]) ? B : A).map(r2);
  const sc = [s.x, s.y, s.z].map(r3);
  return { p, position: [p.x, p.y, p.z].map(r3), rotation: rot, scale: sc.every((v) => v === 1) ? 1 : sc.every((v) => v === sc[0]) ? sc[0] : sc };
}
const ids = existsSync(IDS_FILE) ? JSON.parse(readFileSync(IDS_FILE, 'utf8')) : {};
const kept = placed.filter((p) => KIND[p.model]);
const used = [...new Set(kept.map((p) => p.model))].sort();
const missing = used.filter((id) => !ids[id]);
const seq = new Map();
const subtree = [{ id: 'cabin-models', type: 'group', name: 'Cabin models (from the game: tools/lowpoly-sync.mjs)', parent: 'cabin' }];
for (const k of [...new Set(Object.values(KIND))]) if (kept.some((p) => KIND[p.model] === k)) subtree.push({ id: `cm-${k}`, type: 'group', name: KIND_NAME[k], parent: 'cabin-models' });
for (const pl of kept) {
  const n = (seq.get(pl.model) ?? 0) + 1; seq.set(pl.model, n);
  const t = trs(pl.M);
  const o = { id: `cm-${pl.model}-${n}`, name: `${pl.model} ${label(pl.model, t.p)}`, model: ids[pl.model] ?? `MISSING:${pl.model}`, parent: `cm-${KIND[pl.model]}`, position: t.position };
  if (t.rotation.some((v) => v !== 0)) o.rotation = t.rotation;
  if (t.scale !== 1) o.scale = t.scale;
  subtree.push(o);
}

// ------------------------------------------------------------------ report
const byKind = {}, byModel = {};
for (const pl of kept) { byKind[KIND[pl.model]] = (byKind[KIND[pl.model]] ?? 0) + 1; byModel[pl.model] = (byModel[pl.model] ?? 0) + 1; }
const skipped = {};
for (const pl of placed) if (SKIP[pl.model]) skipped[pl.model] = (skipped[pl.model] ?? 0) + 1;
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'cabin-models.json'), JSON.stringify(subtree, null, 1));
writeFileSync(join(OUT, 'specs-to-upload.json'), JSON.stringify(missing.map((id) => ({ id, spec: join(ASSETS, 'specs', `${id}.json`) })), null, 1));
writeFileSync(join(OUT, 'placements.json'), JSON.stringify({ byKind, byModel, skipped, hidden: Object.fromEntries(hidden), proceduralBoxes: procedural.n }, null, 1));
console.log(`game places ${kept.length} cabin models (${used.length} distinct), per kind:`, byKind);
console.log('per model:', byModel);
console.log('skipped (drawn, but people / hand-held):', skipped);
console.log('not drawn at start:', Object.fromEntries(hidden), '(why: RUNTIME_NOTE in this file)');
console.log(`procedural boxes (shell, floor, ceiling, jet-bridge stub: no spec): ${procedural.n}`);
if (missing.length) console.log(`NOT IN ${IDS_FILE} yet (upload these specs first):`, missing.join(' '));

// ------------------------------------------------------------------ --merge / --check against a scene dump
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const loadScene = (f) => { const j = JSON.parse(readFileSync(f, 'utf8')); return j.data?.objects ? j.data : j.objects ? j : j.scene ?? j; };
/** Every object id in the cabin-models subtree of a scene. */
function subtreeIds(objects) {
  const inside = new Set(['cabin-models']);
  let grew = true;
  while (grew) { grew = false; for (const o of objects) if (o.parent && inside.has(o.parent) && !inside.has(o.id)) { inside.add(o.id); grew = true; } }
  return inside;
}
if (arg('--merge')) {
  if (missing.length) { console.error('cannot merge: models without a LowPoly id (see above)'); process.exit(1); }
  const doc = loadScene(arg('--merge'));
  const drop = subtreeIds(doc.objects);
  const out = { ...doc, objects: [...doc.objects.filter((o) => !drop.has(o.id)), ...subtree] };
  for (const k of ['id', 'owner_id', 'visibility', 'created_at', 'updated_at', 'owner_name', 'can_edit', 'can_manage', 'url']) delete out[k];
  const f = arg('--out') ?? join(OUT, 'scene-merged.json');
  writeFileSync(f, JSON.stringify(out));
  console.log(`merged: kept ${doc.objects.length - (drop.size - (doc.objects.some((o) => o.id === 'cabin-models') ? 0 : 1))} objects, replaced cabin-models with ${subtree.length} -> ${f}`);
}
if (arg('--check')) {
  const doc = loadScene(arg('--check'));
  const inSub = subtreeIds(doc.objects);
  const rev = Object.fromEntries(Object.entries(ids).map(([k, v]) => [v, k]));
  const sc = {}, want = Object.fromEntries(subtree.filter((o) => o.model).map((o) => [o.id, o]));
  let same = 0, diff = [];
  for (const o of doc.objects) {
    if (!inSub.has(o.id) || !o.model) continue;
    const k = KIND[rev[o.model]] ?? `?${o.model}`;
    sc[k] = (sc[k] ?? 0) + 1;
    const w = want[o.id];
    if (w && JSON.stringify([w.position, w.rotation ?? [0, 0, 0], w.scale ?? 1, w.model]) === JSON.stringify([o.position, o.rotation ?? [0, 0, 0], o.scale ?? 1, o.model])) same++;
    else diff.push(o.id);
  }
  console.log('\nkind            game  scene');
  let ok = true;
  for (const k of [...new Set([...Object.keys(byKind), ...Object.keys(sc)])]) {
    const g = byKind[k] ?? 0, s = sc[k] ?? 0;
    if (g !== s) ok = false;
    console.log(`${k.padEnd(14)} ${String(g).padStart(5)} ${String(s).padStart(6)}${g === s ? '' : '  <-- differs'}`);
  }
  console.log(`total          ${String(kept.length).padStart(5)} ${String(Object.values(sc).reduce((a, b) => a + b, 0)).padStart(6)}`);
  console.log(`transforms identical to the game's: ${same}; differing or extra: ${diff.length}${diff.length ? ' ' + diff.slice(0, 10).join(' ') : ''}`);
  const others = doc.objects.filter((o) => !inSub.has(o.id)).length;
  console.log(`objects outside cabin-models: ${others}`);
  if (!ok || diff.length) process.exit(1);
}
