// The crew room briefing in MR with no trigger (brief-gaze.js, Mond 2026-12-01), in Meta's WebXR emulator (IWER,
// metaQuest3) lined up on Mond's room tape, the trigger never pressed after placing:
//   looking at the screen before signing in does nothing; touching my card signs me in; looking at the screen starts
//   the briefing; my question opens over my card by itself; answered (on its panel), a look at the screen sends the
//   crew to the aircraft; then I walk out and board. Records <outDir>/mr-brief.mp4 and stills.
//   CDP_GPU=1 CDP_W=1280 CDP_H=720 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=th&venue=mondroom" test/browser/mr-brief.cdp.mjs <outDir>
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

globalThis.location = { search: '?venue=mondroom' };
const L = await import('../../src/cabin/layout.js');
const { venueMarks } = await import('../../src/venue.js');

const IWER = 'D:/Folder Project/cabin-crew/.tmp/iwer/node_modules/iwer/build/iwer.min.js';
const FFMPEG = 'C:/Users/nonga/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-8.0.1-full_build/bin/ffmpeg.exe';
const outDir = resolve(process.argv[4] || '.tmp/mr-brief');
const frames = join(outDir, 'frames');
const check = (ok, what) => { if (!ok) throw new Error(`FAILED: ${what}`); };

export default async function (page) {
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`(async () => JSON.stringify(await (${e})))()`) ?? 'null');
  await page.cdp('Page.addScriptToEvaluateOnNewDocument', {
    source: readFileSync(IWER, 'utf8') + `
      ;(() => { const d = new IWER.XRDevice(IWER.metaQuest3); d.installRuntime({ forceInstall: true }); d.stereoEnabled = false;
        d.fovy = 1.6; d.position.set(0, 1.6, 0); window.__xr = d; })();`,
  });
  await page.cdp('Page.reload');
  await page.waitFor('window.game?.state?.phase === "lobby" && !!window.__xr', 30000);
  await page.wait(1200);

  // the headset: head (yaw, pitch) and both hands; a hand can be put somewhere (world point, via the rig)
  let head = { x: 0, z: 0, yaw: 0, pitch: -0.08 }, reach = null; // reach: [x, y, z] headset space for the right hand
  const pose = (h) => ev(`(() => { const d = __xr, y = ${h.yaw}, p = ${h.pitch};
    const sy = Math.sin(y / 2), cy = Math.cos(y / 2), sp = Math.sin(p / 2), cp = Math.cos(p / 2);
    d.position.set(${h.x}, 1.6, ${h.z}); d.quaternion.set(cy * sp, sy * cp, -sy * sp, cy * cp);
    const c = Math.cos(y), s = Math.sin(y), at = (dx, dy, dz) => [${h.x} + c * dx + s * dz, 1.6 + dy, ${h.z} - s * dx + c * dz];
    const k = d.controllers;
    k.left.position.set(...at(-0.22, -0.55, -0.3)); k.left.quaternion.set(0, sy, 0, cy);
    ${reach ? `k.right.position.set(${reach[0]}, ${reach[1]}, ${reach[2]});` : 'k.right.position.set(...at(0.22, -0.55, -0.3));'} k.right.quaternion.set(0, sy, 0, cy);
    return true; })()`);
  let n = 0;
  const frame = async () => {
    const r = await page.cdp('Page.captureScreenshot', { format: 'jpeg', quality: 72 });
    writeFileSync(join(frames, `f${String(n++).padStart(5, '0')}.jpg`), Buffer.from(r.result.data, 'base64'));
  };
  const hold = async (k) => { for (let i = 0; i < k; i++) { await page.wait(60); await frame(); } };
  const still = (name) => copyFileSync(join(frames, `f${String(n - 1).padStart(5, '0')}.jpg`), join(outDir, `${name}.jpg`));
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  const hs = (g) => json(`game.headsetAt(${g[0]}, ${g[1]})`);
  const turnTo = async (yaw, pitch, k = 10) => {
    const y0 = head.yaw, p0 = head.pitch; let d = yaw - y0; d = Math.atan2(Math.sin(d), Math.cos(d));
    for (let i = 1; i <= k; i++) { head = { ...head, yaw: y0 + (d * i) / k, pitch: p0 + ((pitch - p0) * i) / k }; await pose(head); await page.wait(40); await frame(); }
  };
  const lookAtWorld = async (w, k = 10) => { const p = await hs([w[0], w[2]]); const dx = p[0] - head.x, dz = p[1] - head.z; await turnTo(yawTo(dx, dz), Math.atan2(w[1] - 1.6, Math.hypot(dx, dz)), k); };
  const walk = async (x, z) => {
    const dx = x - head.x, dz = z - head.z, dist = Math.hypot(dx, dz), k = Math.max(1, Math.round(dist / 0.06));
    if (dist > 0.05) await turnTo(yawTo(dx, dz), -0.08, 6);
    const x0 = head.x, z0 = head.z;
    for (let i = 1; i <= k; i++) { head = { ...head, x: x0 + (dx * i) / k, z: z0 + (dz * i) / k }; await pose(head); await page.wait(40); await frame(); }
  };
  const brief = () => json('game.state.flight.world.briefing');
  const trig = async () => { await ev('__xr.controllers.right.updateButtonValue("trigger", 1)'); await hold(3); await ev('__xr.controllers.right.updateButtonValue("trigger", 0)'); await hold(3); };

  // into MR, lined up on the tape (the only triggers of the run)
  await ev('document.documentElement.style.background = document.body.style.background = "#6d6a64"');
  await pose(head);
  await page.cdp('Runtime.evaluate', { expression: 'document.getElementById("mr-btn").click()', userGesture: true });
  await page.waitFor('!!game.mrInfo()', 10000);
  const V = venueMarks('mondroom'), gap = Math.hypot(V.blue[0] - V.red[0], V.blue[1] - V.red[1]);
  for (const m of [[1, -1], [1 + gap * 0.6, -1 - gap * 0.8]]) {
    head = { ...head, x: m[0] - 0.3, z: m[1] + 0.3 }; await pose(head);
    await ev(`__xr.controllers.right.position.set(${m[0]}, 0.06, ${m[1]})`); await hold(4); await trig();
  }
  await page.waitFor('!game.floorInfo().running', 5000);
  await ev('(() => { const s = game.client.session; s.fixedSeed = 17; return true; })()');
  await json(`game.send({ t: "start", cabin: "${L.PLAN.key}" })`);
  await page.waitFor('game.state.phase === "flight"', 5000);
  const me = await json('game.lookState().station');
  check(me === 'L1', `I am L1 (the Purser): ${me}`);

  // at my spot at the table
  const S = L.ROOM_SPOT.L1, Z = L.CREW_ROOM.door.z, scr = await json('game.item("brief:screen").pos');
  let p = await hs([S.x, S.z]); head = { ...head, x: p[0], z: p[1] };
  await lookAtWorld(scr, 1); await hold(10);
  let g = await json('game.guide()');
  page.log('step', g.step?.key, '|', g.step?.text);
  check(/แตะการ์ด/.test(g.step?.text ?? ''), `the step says touch your card: ${g.step?.text}`);
  // control: looking at the screen before anyone signed in does nothing
  await hold(30);
  let bg = await json('game.briefGaze()'), b = await brief();
  check(!b.started && bg.progress === 0, `looking at the screen before signing in does nothing: ${JSON.stringify(bg)} started ${b.started}`);
  still('1-not-signed-look-screen');

  // touch my card
  const card = await json('game.itemMid("brief:card:L1")');
  await lookAtWorld(card, 10); await hold(6); still('2-my-card');
  p = await hs([card[0], card[2]]);
  for (let i = 1; i <= 8; i++) { reach = [head.x + (p[0] - head.x) * (i / 8), 1.05 + (card[1] - 1.05) * (i / 8), head.z + (p[1] - head.z) * (i / 8)]; await pose(head); await hold(1); }
  await hold(12); still('3-touched-card');
  b = await brief();
  check(b.signed?.L1, `touching my card signed me in: ${JSON.stringify(b.signed)}`);
  reach = null; await pose(head);

  // look at the screen: the ring fills, the briefing starts
  await page.waitFor('game.state.flight.world.briefing.signed && Object.keys(game.state.seats.filter(s => s.player)).length > 0', 3000);
  g = await json('game.guide()'); page.log('step', g.step?.key, '|', g.step?.text);
  await lookAtWorld(scr, 12);
  let mid = null;
  for (let i = 0; i < 40 && !(await brief()).started; i++) { await hold(1); bg = await json('game.briefGaze()'); if (bg.progress > 0.4 && bg.progress < 0.9 && !mid) { mid = bg.progress; still('4-ring-filling'); } }
  b = await brief();
  check(b.started && mid, `looking at the screen started the briefing (ring seen at ${mid}): ${JSON.stringify(await json('game.briefGaze()'))}`);
  await hold(10); still('5-briefing-started');

  // my question opens over my card by itself (at the table): answer it on its panel
  await lookAtWorld(card, 12);
  await page.waitFor('!!game.callsOpen()?.quiz', 6000).catch(async (e) => { page.log('dbg', JSON.stringify(await json('({ bg: game.briefGaze(), open: game.callsOpen(), b: game.state.flight.world.briefing })'))); throw e; });
  await lookAtWorld([card[0], 1.34, card[2]], 10); await hold(8); still('6-question-open'); // (the panel stands over the card: hud-mr.js)
  const q = await json('(() => { const w = game.client.session.flight.world; return { safe: w.quiz.L1.right, aid: w.aid?.L1?.right ?? null }; })()');
  await ev(`game.tapCall(${q.safe})`); await hold(15);
  if (q.aid != null) { await page.waitFor('!!game.callsOpen()?.quiz', 6000).catch(async (e) => { page.log('dbg', JSON.stringify(await json('({ bg: game.briefGaze(), open: game.callsOpen(), b: game.state.flight.world.briefing })'))); throw e; }); await hold(8); still('7-aid-question'); await ev(`game.tapCall(${q.aid})`); await hold(15); }
  b = await brief();
  check(b.answered?.L1, `answered: ${JSON.stringify(b.answered)}`);

  // look at the screen: go to the aircraft
  g = await json('game.guide()'); page.log('step', g.step?.key, '|', g.step?.text);
  await lookAtWorld(scr, 12);
  for (let i = 0; i < 40 && !(await brief()).go; i++) await hold(1);
  b = await brief();
  check(b.go, `looking at the screen sent the crew to the aircraft: ${JSON.stringify(await json('game.briefGaze()'))}`);
  await hold(10); still('8-go');

  // out of the room and on board
  for (const w of [[-8.6, S.z], [-8.6, Z], [L.BRIDGE_MOUTH + 0.4, Z]]) { p = await hs(w); await walk(p[0], p[1]); }
  for (let i = 0; i < 40 && (await json('game.mrInfo()')).where !== 'cabin'; i++) await hold(1);
  check((await json('game.mrInfo()')).where === 'cabin', 'boarded');
  await hold(20); still('9-on-board');

  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${JSON.stringify(errs)}`);
  const v = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', '-framerate', '15', '-i', join(frames, 'f%05d.jpg'), '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', join(outDir, 'mr-brief.mp4')], { encoding: 'utf8' });
  check(v.status === 0, `ffmpeg: ${v.stderr}`);
  page.log('mr brief ok', n, 'frames', join(outDir, 'mr-brief.mp4'));
}
