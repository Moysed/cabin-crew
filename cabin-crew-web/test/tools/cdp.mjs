// Drive a headless Edge over the DevTools Protocol, with no dependencies (Node 24 has WebSocket).
// Used to play the client in tests: open a page, run scripted steps in it, take screenshots.
//
//   node test/tools/cdp.mjs <url> <script.mjs> [outDir]
// The script module exports `default async function (page)` where page has:
//   eval(expr) -> value (awaits promises), shot(name), wait(ms), log(...)

import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const [, , url, scriptPath, outArg] = process.argv;
const outDir = resolve(outArg || join(dirname(fileURLToPath(import.meta.url)), '../../../.tmp/cdp'));
mkdirSync(outDir, { recursive: true });
const port = 9300 + Math.floor(Math.random() * 500);

// Each run gets its own browser profile: two runs sharing one would land in the same browser process.
const profileDir = join(outDir, `cdp-profile-${process.pid}`);

const browser = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${port}`,
  // CDP_GPU=1: the machine's own GPU (performance runs); otherwise swiftshader (the same picture everywhere).
  ...(process.env.CDP_GPU ? ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
  `--user-data-dir=${profileDir}`, '--window-size=1400,900', '--no-first-run', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    target = list.find((t) => t.type === 'page');
  } catch { /* not up yet */ }
}
if (!target) { browser.kill(); throw new Error('Edge did not start'); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let nextId = 1;
const pending = new Map();
const logs = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === 'Runtime.consoleAPICalled') logs.push(`[console.${m.params.type}] ` + m.params.args.map((a) => a.value ?? a.description).join(' '));
  if (m.method === 'Runtime.exceptionThrown') logs.push('[exception] ' + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
});
// A call the browser never answers (the page navigated away under it) gives up after 30 s instead of hanging the run.
const call = (method, params = {}) => new Promise((res, rej) => {
  const id = nextId++;
  const timer = setTimeout(() => { pending.delete(id); rej(new Error(`no answer from the browser to ${method}`)); }, 30000);
  pending.set(id, (m) => { clearTimeout(timer); res(m); });
  ws.send(JSON.stringify({ id, method, params }));
});

await call('Runtime.enable');
await call('Page.enable');
await call('Emulation.setDeviceMetricsOverride', { width: Number(process.env.CDP_W ?? 1400), height: Number(process.env.CDP_H ?? 900), deviceScaleFactor: 1, mobile: !!process.env.CDP_MOBILE });
await call('Page.navigate', { url });

const page = {
  async eval(expression) {
    const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text);
    return r.result?.result?.value;
  },
  async waitFor(expression, ms = 30000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      try { if (await this.eval(expression)) return true; } catch { /* page still loading */ }
      await sleep(200);
    }
    throw new Error(`timed out waiting for ${expression}`);
  },
  async shot(name) {
    const r = await call('Page.captureScreenshot', { format: 'png' });
    const file = join(outDir, `${name}.png`);
    writeFileSync(file, Buffer.from(r.result.data, 'base64'));
    return file;
  },
  wait: sleep,
  log: (...a) => console.log(...a),
  // A raw DevTools Protocol call (Profiler, HeapProfiler, Performance): { result } or { error }.
  cdp: call,
};

let failed = false;
try {
  const mod = await import(pathToFileURL(resolve(scriptPath)).href);
  await mod.default(page);
} catch (e) {
  failed = true;
  console.error('SCRIPT FAILED:', e.message);
} finally {
  if (logs.length) console.log(logs.slice(-30).join('\n'));
  // Shut the browser down through its own protocol (the process we spawned may only be a launcher),
  // then make sure of it, then remove this run's profile so nothing piles up.
  await Promise.race([call('Browser.close'), sleep(2000)]).catch(() => {});
  ws.close();
  spawnSync('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore', timeout: 5000 });
  try { browser.kill(); } catch { /* gone */ }
  for (let i = 0; i < 25; i++) {
    try { rmSync(profileDir, { recursive: true, force: true }); break; } catch { await sleep(300); }
  }
}
process.exit(failed ? 1 : 0); // do not wait on anything a script left open
