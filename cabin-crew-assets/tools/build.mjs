// Writes specs/<id>.json for every model, bakes glb/<id>.glb with the LowPoly baker, writes manifest.json.
//   node tools/build.mjs                        -> all models
//   node tools/build.mjs seat-base door-leaf    -> only these (the manifest keeps the others)
//   node tools/build.mjs --check <name>         -> also writes a test composite to ../.tmp/cc/<name>.json
//   node tools/build.mjs --check wide:<id>      -> the model plus a thin pole, so the preview camera frames a wide model
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { specText, toSpec } from './lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// the LowPoly toolkit: LOWPOLY_DIR on this machine, else where it lives on the machine this was first built on
const T = (process.env.LOWPOLY_DIR ?? 'C:/Users/forta/OneDrive/Desktop/moysed/AI/Almondo-local/ψ/tools/lowpoly').replaceAll('\\', '/');
const sdk = await import('file:///' + T + '/sdk/lowpoly-bake.js');

const groups = ['split', 'shell', 'stations', 'people', 'trouble', 'emergency', 'demo', 'briefing'];
const defs = [];
const checks = {};
for (const g of groups) {
  const f = join(root, 'tools', 'models', g + '.mjs');
  if (!existsSync(f)) continue;
  const mod = await import('file:///' + f.replace(/\\/g, '/'));
  defs.push(...mod.models);
  Object.assign(checks, mod.checks ?? {});
}

async function bounds(spec) {
  const built = await sdk.buildModel(spec);
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  built.root.updateMatrixWorld(true);
  built.root.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position, e = o.matrixWorld.elements;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const w = [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
      for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], w[k]); mx[k] = Math.max(mx[k], w[k]); }
    }
  });
  return { min: mn, max: mx };
}

const args = process.argv.slice(2);
while (args.includes('--check')) {
  const ci = args.indexOf('--check');
  const name = args[ci + 1];
  let spec;
  if (name.startsWith('wide:')) {
    const d = name.endsWith('+') ? { name: name.slice(5, -1), parts: checks[name.slice(5, -1)](Object.fromEntries(defs.map((x) => [x.id, x]))).parts } : defs.find((x) => x.id === name.slice(5));
    const b = await bounds(d.rawSpec ?? toSpec(d));
    const w = Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]), h = Math.max(2.1 * w, b.max[1] - b.min[1]);
    const cy = (b.max[1] + b.min[1]) / 2;
    spec = toSpec({ name: 'Check ' + d.name, desc: 'temp', parts: [...(d.rawSpec?.parts ?? d.parts), { name: 'scale pole', shape: 'box', size: [0.02, h, 0.02], position: [(b.max[0] + b.min[0]) / 2, cy, b.min[2] + 0.02], color: '#2b2d33' }] });
  } else spec = checks[name](Object.fromEntries(defs.map((d) => [d.id, d])));
  mkdirSync(join(root, '..', '.tmp', 'cc'), { recursive: true });
  writeFileSync(join(root, '..', '.tmp', 'cc', name.replace(':', '-').replace('+', '') + '.json'), specText(spec));
  const v = sdk.validateSpec(spec);
  console.log('check', name, 'errors', v.errors.length, 'tris', v.triangles);
  args.splice(ci, 2);
}
const only = new Set(args);
const checkOnly = process.argv.includes('--check') && !only.size;

const manPath = join(root, 'manifest.json');
const manifest = existsSync(manPath) ? JSON.parse(readFileSync(manPath, 'utf8')) : { models: {} };
const r3 = (x) => Math.round(x * 1000) / 1000;
let failed = 0;
for (const def of defs) {
  if (checkOnly || (only.size && !only.has(def.id))) continue;
  const spec = def.rawSpec ?? toSpec(def);
  if (!def.rawSpec) writeFileSync(join(root, 'specs', def.id + '.json'), specText(spec));
  const v = sdk.validateSpec(spec);
  for (const w of v.warnings ?? []) console.log(def.id, 'warning:', typeof w === 'string' ? w : JSON.stringify(w));
  if (v.errors?.length) { failed++; for (const e of v.errors) console.log(def.id, 'ERROR:', typeof e === 'string' ? e : JSON.stringify(e)); continue; }
  const { glb, triangles } = await sdk.bakeGlb(spec);
  writeFileSync(join(root, 'glb', def.id + '.glb'), Buffer.from(glb));
  const { min: mn, max: mx } = await bounds(spec);
  const entry = {
    file: `glb/${def.id}.glb`,
    size: mx.map((v, k) => Math.round((v - mn[k]) * 100) / 100),
    bounds: { min: mn.map(r3), max: mx.map(r3) },
    tris: triangles,
    origin: def.origin,
    sockets: Object.fromEntries(Object.entries(def.sockets ?? {}).map(([k, p]) => [k, p.map(r3)])),
  };
  if (def.grip) entry.grip = { position: def.grip.position.map(r3), rotation: def.grip.rotation };
  if (def.recolour) entry.recolour = def.recolour;
  if (def.note) entry.note = def.note;
  manifest.models[def.id] = entry;
  console.log(`${def.id.padEnd(24)} tris ${String(triangles).padStart(4)}  size ${entry.size.join(' x ')}`);
}
// keep manifest order = definition order; one model per block, short arrays on one line
const ordered = {};
for (const d of defs) if (manifest.models[d.id]) ordered[d.id] = manifest.models[d.id];
for (const k of Object.keys(manifest.models)) if (!ordered[k]) ordered[k] = manifest.models[k];
writeFileSync(manPath, JSON.stringify({ models: ordered }, null, 1).replace(/\[\s+([^\[\]{}]*?)\s+\]/g, (m, a) => '[' + a.replace(/\s+/g, ' ') + ']') + '\n');
if (failed) { console.log(failed, 'model(s) failed'); process.exit(2); }
