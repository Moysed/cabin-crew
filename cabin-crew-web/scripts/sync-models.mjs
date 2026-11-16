// Copy the cabin models (GLBs and the manifest) from ../cabin-crew-assets into assets/models/, which the page serves
// at /models/... Run it after the models change:  node scripts/sync-models.mjs
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', '..', 'cabin-crew-assets');
const out = join(here, '..', 'assets', 'models');
mkdirSync(join(out, 'glb'), { recursive: true });

const manifest = JSON.parse(readFileSync(join(src, 'manifest.json'), 'utf8'));
let n = 0, bytes = 0;
for (const f of readdirSync(join(src, 'glb'))) {
  if (!f.endsWith('.glb')) continue;
  copyFileSync(join(src, 'glb', f), join(out, 'glb', f));
  bytes += statSync(join(out, 'glb', f)).size;
  n++;
}
// each model gets a short hash of its GLB (v): the page asks for glb/<id>.glb?v=<hash>, so a browser never keeps an old copy
for (const m of Object.values(manifest.models)) {
  try { m.v = createHash('sha1').update(readFileSync(join(out, m.file))).digest('hex').slice(0, 10); } catch { /* reported below */ }
}
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
const missing = Object.entries(manifest.models).filter(([, m]) => !readdirSync(join(out, 'glb')).includes(m.file.replace('glb/', ''))).map(([id]) => id);
console.log(`synced ${n} models (${(bytes / 1024).toFixed(0)} KB) and manifest.json to ${out}`);
if (missing.length) { console.error('manifest names models with no GLB:', missing.join(' ')); process.exit(1); }
