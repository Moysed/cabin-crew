#!/usr/bin/env node
// Fortal Game SDK · sync tool. One file, no dependencies (Node 18+). Lives in a game's folder next to
// fortal-sdk.config.json and fortal-sdk.lock.json.
//   node fortal-sdk.mjs create <folder> [--from <sdk url>] [--kit wizard,pickup]   a new game from the starter (then npm install, sync)
//   node fortal-sdk.mjs init <sdk url> [--client src/sdk] [--server worker/sdk] [--kit wizard]
//   node fortal-sdk.mjs add <kit>                      turn on an optional module (a kit), then sync
//   node fortal-sdk.mjs sync [--dry-run] [--force]     download / update / remove what changed
//   node fortal-sdk.mjs status                         what sync would do
// A file you edited since the last sync is never overwritten (sync lists it; --force replaces it). Text is compared
// with LF line endings, so Windows checkouts (CRLF) don't look edited. The tool updates itself when a newer one is out.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const VERSION = '0.4.0';
const CONFIG = 'fortal-sdk.config.json', LOCK = 'fortal-sdk.lock.json';
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const opt = (f, d) => { const i = args.indexOf(f); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const norm = (buf) => Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
const hash = (buf) => createHash('sha256').update(norm(buf)).digest('hex');
const readJson = (f, d = null) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
const say = (s) => console.log(s);

async function get(url, as = 'text') {
  const res = await fetch(url, { headers: { 'cache-control': 'no-cache' } });
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return as === 'json' ? res.json() : Buffer.from(await res.arrayBuffer());
}
const kitsOpt = () => args.flatMap((a, i) => (a === '--kit' && args[i + 1] ? args[i + 1].split(',') : []));
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); return false; };

async function init() {
  const url = args[1];
  if (!url || !/^https?:\/\//.test(url)) { say('usage: node fortal-sdk.mjs init <sdk url> [--client src/sdk] [--server worker/sdk]'); process.exit(1); }
  const config = { url: url.endsWith('/') ? url : `${url}/`, client: opt('--client', 'src/sdk'), server: opt('--server', 'worker/sdk'), modules: kitsOpt() };
  writeFileSync(CONFIG, `${JSON.stringify(config, null, 2)}\n`);
  say(`wrote ${CONFIG}; now: node fortal-sdk.mjs sync`);
}

async function sync({ dryRun = false, force = false, status = false } = {}) {
  const config = readJson(CONFIG);
  if (!config?.url) { say(`no ${CONFIG} here: run init first`); process.exit(1); }
  const manifest = await get(`${config.url}manifest.json`, 'json');
  // a newer tool: replace this file and run again with the same arguments
  if (manifest.cli && newer(manifest.cli.version, VERSION) && !dryRun && !status) {
    const me = fileURLToPath(import.meta.url);
    writeFileSync(me, await get(`${config.url}${manifest.cli.path}`));
    say(`updated the sync tool ${VERSION} → ${manifest.cli.version}`);
    const r = spawnSync(process.execPath, [me, ...args], { stdio: 'inherit' });
    process.exit(r.status ?? 0);
  }
  const lock = readJson(LOCK, { files: {} });
  const where = (f) => join(config[f.target] ?? f.target, f.path);
  const seen = new Set(), edited = [];
  let added = 0, updated = 0, removed = 0, same = 0;
  for (const f of manifest.files) {
    if (f.target === 'starter' || f.target === 'starter-kit') continue; // (the starter is for create, not for games)
    if (f.module && !(config.modules ?? []).includes(f.module)) continue; // (a kit this game hasn't turned on)
    const key = `${f.target}/${f.path}`, dest = where(f);
    seen.add(key);
    const local = existsSync(dest) ? hash(readFileSync(dest)) : null;
    if (local === f.hash) { same++; lock.files[key] = f.hash; continue; }
    if (local && local !== lock.files[key] && !force) { edited.push(dest); continue; } // (edited here since the last sync)
    say(`${local ? 'update' : 'add   '} ${dest}`);
    local ? updated++ : added++;
    if (dryRun || status) continue;
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, norm(await get(`${config.url}files/${key}`)));
    lock.files[key] = f.hash;
  }
  for (const key of Object.keys(lock.files)) {
    if (seen.has(key)) continue;
    const [target, ...rest] = key.split('/'), dest = join(config[target] ?? target, rest.join('/'));
    if (existsSync(dest) && hash(readFileSync(dest)) !== lock.files[key] && !force) { edited.push(`${dest} (gone from the SDK)`); continue; }
    say(`remove ${dest}`);
    removed++;
    if (dryRun || status) continue;
    if (existsSync(dest)) unlinkSync(dest);
    delete lock.files[key];
  }
  if (!dryRun && !status) writeFileSync(LOCK, `${JSON.stringify({ version: manifest.version, url: config.url, files: lock.files }, null, 2)}\n`);
  // the npm packages the SDK's files import
  const pkg = readJson('package.json', {}), have = { ...pkg.dependencies, ...pkg.devDependencies };
  const missing = Object.entries(manifest.peerDeps ?? {}).filter(([n]) => !have[n]).map(([n, v]) => `${n}@${v}`);
  say(`fortal-sdk ${manifest.version}: ${added} added, ${updated} updated, ${removed} removed, ${same} unchanged${dryRun || status ? ' (nothing written)' : ''}`);
  if (edited.length) say(`kept your edits (sync --force replaces them):\n  ${edited.join('\n  ')}`);
  if (missing.length) say(`the SDK needs: npm i ${missing.join(' ')}`);
}

/** A new game from the SDK's starter, in an empty folder. */
async function create() {
  const dir = args[1];
  let url = opt('--from', 'https://fortal-os.fortal-interactive.workers.dev/fgs/');
  if (!url.endsWith('/')) url += '/';
  if (!dir) { say('usage: node fortal-sdk.mjs create <folder> [--from <sdk url>]'); process.exit(1); }
  if (existsSync(dir) && readdirSync(dir).length) { say(`${dir} isn't empty`); process.exit(1); }
  const manifest = await get(`${url}manifest.json`, 'json');
  for (const f of manifest.files.filter((x) => x.target === 'starter')) {
    const dest = join(dir, f.path);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, norm(await get(`${url}files/starter/${f.path}`)));
  }
  const kits = kitsOpt();
  for (const f of manifest.files.filter((x) => x.target === 'starter-kit' && kits.includes(x.module))) { // the kits' starter parts
    const dest = join(dir, f.path.split('/').slice(1).join('/'));
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, norm(await get(`${url}files/starter-kit/${f.path}`)));
  }
  if (kits.length) { // src/kits.js and worker/kits.js list the kits' parts: src/<kit>-play.js (<kit>Kit), worker/<kit>-room.js (<kit>RoomKit)
    const has = (p) => manifest.files.some((x) => x.target === 'starter-kit' && x.path === p);
    const list = (side, file, fn, name, head) => {
      const on = kits.filter((k) => has(`${k}/${side}/${file(k)}`));
      const lines = [...head, ...on.map((k) => `import { ${fn(k)} } from './${file(k)}';`), '', `export const ${name} = [${on.map(fn).join(', ')}];`, ''];
      writeFileSync(join(dir, side, 'kits.js'), lines.join('\n'));
    };
    list('src', (k) => `${k}-play.js`, (k) => `${k}Kit`, 'KITS', ['// The optional SDK kits this game uses (made by `fortal-sdk.mjs create --kit`). A kit here is (game) => hooks:', '// { update(dt), click() → true if it took the click, key(code) → true if it took the key, ownsTrigger, hint }.']);
    list('worker', (k) => `${k}-room.js`, (k) => `${k}RoomKit`, 'ROOM_KITS', ["// The room's side of the optional SDK kits (see src/kits.js). Each is (room) => hooks:", '// { onJoin(me, ws), onLeave(me), onMessage(ws, me, msg, now) → true if handled, welcomeExtra(me) → fields }.']);
  }
  writeFileSync(join(dir, 'fortal-sdk.mjs'), await get(`${url}${manifest.cli.path}`));
  writeFileSync(join(dir, CONFIG), `${JSON.stringify({ url, client: 'src/sdk', server: 'worker/sdk', modules: kits }, null, 2)}\n`);
  say(`made ${dir} from the Fortal Game SDK ${manifest.version} starter${kits.length ? ` with ${kits.join(', ')}` : ''}. Next:\n  cd ${dir}\n  npm install\n  node fortal-sdk.mjs sync\n  npm run dev`);
}

/** Turn on a kit (an optional module) in this game's config. */
async function addKit() {
  const config = readJson(CONFIG), kit = args[1];
  if (!config?.url || !kit) { say('usage (in a game folder): node fortal-sdk.mjs add <kit>'); process.exit(1); }
  const manifest = await get(`${config.url}manifest.json`, 'json');
  const kits = [...new Set(manifest.files.map((f) => f.module).filter(Boolean))];
  if (!kits.includes(kit)) { say(`no kit "${kit}" (there are: ${kits.join(', ') || 'none'})`); process.exit(1); }
  config.modules = [...new Set([...(config.modules ?? []), kit])];
  writeFileSync(CONFIG, `${JSON.stringify(config, null, 2)}
`);
  say(`turned on the ${kit} kit`);
  await sync();
}

const cmd = args[0];
if (cmd === 'create') await create();
else if (cmd === 'init') await init();
else if (cmd === 'add') await addKit();
else if (cmd === 'sync') await sync({ dryRun: flag('--dry-run'), force: flag('--force') });
else if (cmd === 'status') await sync({ status: true });
else say(`fortal-sdk ${VERSION}\n  create <folder> [--from <sdk url>]\n  init <sdk url> [--client src/sdk] [--server worker/sdk]\n  sync [--dry-run] [--force]\n  status`);
