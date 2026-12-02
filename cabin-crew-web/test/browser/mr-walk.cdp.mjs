// A real MR session on a PC: Meta's WebXR emulator (IWER, metaQuest3) stands in for the headset, so the game runs its
// own MR code (enterMr, floor-place on the tape, the MR rig, real-reveal, the scene swaps), driven by moving the
// emulated head and controllers as a person walking in Mond's room would. Records every frame to <outDir>/frames,
// then <outDir>/mr-walk.mp4 (ffmpeg). Checks: placed on the tape; boards once at the bridge mouth; stepping out of
// door L1 in the cabin does NOT swap scenes (Mond 2026-12-01 "เดินเข้าประตูวาปแล้วมันวาปรัวๆ").
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=th&venue=mondroom" test/browser/mr-walk.cdp.mjs <outDir>
// Needs IWER in D:/Folder Project/cabin-crew/.tmp/iwer (npm i iwer there; not a game dependency).
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

globalThis.location = { search: '?venue=mondroom' };
const L = await import('../../src/cabin/layout.js');
const { VENUES, toCabin, venueMarks } = await import('../../src/venue.js');

const IWER = 'D:/Folder Project/cabin-crew/.tmp/iwer/node_modules/iwer/build/iwer.min.js';
const FFMPEG = 'C:/Users/nonga/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-8.0.1-full_build/bin/ffmpeg.exe';
const outDir = resolve(process.argv[4] || '.tmp/mr-walk');
const frames = join(outDir, 'frames');
const check = (ok, what) => { if (!ok) throw new Error(`FAILED: ${what}`); };

export default async function (page) {
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`(async () => JSON.stringify(await (${e})))()`) ?? 'null');

  // the emulator in before the game's own scripts, then a reload so it is there from the start
  await page.cdp('Page.addScriptToEvaluateOnNewDocument', {
    source: readFileSync(IWER, 'utf8') + `
      ;(() => { const d = new IWER.XRDevice(IWER.metaQuest3); d.installRuntime({ forceInstall: true }); d.stereoEnabled = false;
        d.fovy = 1.6; d.position.set(0, 1.6, 0); window.__xr = d; })();`,
  });
  await page.cdp('Page.reload');
  await page.waitFor('window.game?.state?.phase === "lobby" && !!window.__xr', 30000);
  await page.wait(1200);

  // ------------------------------------------------------------- the headset: head + both hands, yaw-only
  let head = { x: 0, z: 0, yaw: 0 };
  const pose = (h, extra = '') => ev(`(() => { const d = __xr, y = ${h.yaw}, s = Math.sin(y / 2), c = Math.cos(y / 2);
    d.position.set(${h.x}, 1.6, ${h.z}); d.quaternion.set(0, s, 0, c);
    for (const [side, ox] of [['left', -0.22], ['right', 0.22]]) { const k = d.controllers[side]; if (!k) continue;
      const cy = Math.cos(y), sy = Math.sin(y), dx = ox, dz = -0.3; // (hands down at my sides, a little ahead)
      k.position.set(${h.x} + cy * dx + sy * dz, 1.05, ${h.z} - sy * dx + cy * dz); k.quaternion.set(0, s, 0, c); }
    ${extra} return true; })()`);
  let n = 0;
  const frame = async () => {
    const r = await page.cdp('Page.captureScreenshot', { format: 'jpeg', quality: 72 });
    writeFileSync(join(frames, `f${String(n++).padStart(5, '0')}.jpg`), Buffer.from(r.result.data, 'base64'));
  };
  const hold = async (k) => { for (let i = 0; i < k; i++) { await page.wait(60); await frame(); } };
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz); // (the headset looks down -Z)
  const turn = async (yaw, k = 10) => { const y0 = head.yaw; let d = yaw - y0; d = Math.atan2(Math.sin(d), Math.cos(d));
    for (let i = 1; i <= k; i++) { head = { ...head, yaw: y0 + (d * i) / k }; await pose(head); await page.wait(40); await frame(); } };
  /** Walk the head to [x, z] (headset floor space) at about 0.7 m a second in the clip, facing the way. */
  const walk = async (x, z, { face = true, step = 0.06, each = null } = {}) => {
    const dx = x - head.x, dz = z - head.z, dist = Math.hypot(dx, dz), k = Math.max(1, Math.round(dist / step));
    if (face && dist > 0.05) await turn(yawTo(dx, dz), 6);
    const x0 = head.x, z0 = head.z;
    for (let i = 1; i <= k; i++) { head = { ...head, x: x0 + (dx * i) / k, z: z0 + (dz * i) / k }; await pose(head); await page.wait(40); await frame(); if (each) await each(); }
  };
  const trigger = async () => {
    await ev('__xr.controllers.right.updateButtonValue("trigger", 1)'); await hold(3);
    await ev('__xr.controllers.right.updateButtonValue("trigger", 0)'); await hold(3);
  };
  /** A game-world floor point in the headset's floor space, as the MR rig has it now. */
  const hs = (g) => json(`game.headsetAt(${g[0]}, ${g[1]})`);

  // ------------------------------------------------------------- into MR (the page's own button, as a click)
  await ev('document.documentElement.style.background = document.body.style.background = "#6d6a64"'); // (the "real room")
  await pose(head);
  const r = await page.cdp('Runtime.evaluate', { expression: 'document.getElementById("mr-btn").click()', userGesture: true });
  check(!r.result?.exceptionDetails, `click MR: ${JSON.stringify(r.result?.exceptionDetails)}`);
  await page.waitFor('!!game.mrInfo()', 10000);
  await hold(8);
  page.log('in MR', JSON.stringify(await json('game.mrInfo()')));

  // ------------------------------------------------------------- lined up on the tape: red, then blue
  const V = venueMarks('mondroom'), gap = Math.hypot(V.blue[0] - V.red[0], V.blue[1] - V.red[1]);
  const R = [1, -1], B = [1 + gap * 0.6, -1 - gap * 0.8];
  const touch = async (m) => {
    await walk(m[0] - 0.35, m[1] + 0.35);
    await turn(yawTo(m[0] - head.x, m[1] - head.z), 6);
    await ev(`(() => { const k = __xr.controllers.right; k.position.set(${m[0]}, 0.06, ${m[1]}); return true; })()`); // (resting on the tape)
    await hold(6); await trigger(); await hold(4);
  };
  // the pose() above puts the right hand back at my side every frame: touch() sets it after, so hold the hand there
  await touch(R);
  await touch(B);
  await page.waitFor('!game.floorInfo().running', 5000);
  const mi = await json('game.mrInfo()');
  check(mi.locked && mi.where === 'room', `placed on the tape, in the crew room: ${JSON.stringify(mi)}`);
  page.log('placed', JSON.stringify(mi));

  // ------------------------------------------------------------- the flight on, the Purser's go
  await ev('(() => { const s = game.client.session; s.fixedSeed = 17; return true; })()');
  await json(`game.send({ t: "start", cabin: "${L.PLAN.key}" })`);
  await page.waitFor('game.state.phase === "flight"', 5000);
  await ev('(() => { game.client.session.world.briefing.go = true; game.state.flight.world.briefing.go = true; return true; })()'); // (the Purser's go: the briefing itself is not this test)
  page.log('dbg', JSON.stringify(await json('({ phase: game.state.phase, fphase: game.state.flight?.phase?.id, sgo: game.client.session.world?.briefing?.go, keys: Object.keys(game.state.flight ?? {}), wkeys: Object.keys(game.state.flight?.world ?? {}).slice(0, 12) })')));
  await page.waitFor('!!game.state.flight?.world?.briefing?.go || game.state.flight?.phase?.id !== "briefing"', 5000);
  page.log('go', JSON.stringify(await json('({ phase: game.state.flight.phase.id, go: game.state.flight.world.briefing?.go, mr: game.mrInfo() })')));

  // ------------------------------------------------------------- the crew room: my table spot -> out its door -> the jet bridge
  const Z = L.CREW_ROOM.door.z, S = L.ROOM_SPOT.L1;
  let p = await hs([S.x, S.z]); head = { x: p[0], z: p[1], yaw: head.yaw };
  await turn(yawTo(...(await hs([L.CREW_ROOM.screen.x, Z])).map((v, i) => v - [head.x, head.z][i])), 14); await hold(10);
  const swaps = []; let last = 'room';
  const watch = async () => { const w = (await json('game.mrInfo()')).where; if (w !== last) { swaps.push({ frame: n, to: w }); last = w; } };
  for (const g of [[-8.6, S.z], [-8.6, Z], [L.BRIDGE_MOUTH + 0.4, Z]]) { p = await hs(g); await walk(p[0], p[1], { each: watch }); }
  for (let i = 0; i < 30 && last !== 'cabin'; i++) { await hold(1); await watch(); }
  await hold(14); await watch();
  check(swaps.length === 1 && swaps[0].to === 'cabin', `boarded once at the bridge mouth: ${JSON.stringify(swaps)}`);
  page.log('boarded', JSON.stringify(swaps));

  // ------------------------------------------------------------- the cabin: from L1's spot out of door L1 and back
  const D = L.STATION.L1.door, st = L.STATION.L1.stand;
  p = await hs([st.x, st.z]); head = { ...head, x: p[0], z: p[1] };
  const before = swaps.length;
  for (const g of [[D.x - 0.2, D.z], [D.x - 0.7, D.z]]) { p = await hs(g); await walk(p[0], p[1], { each: watch }); }
  const outside = await json('game.room()');
  await hold(25); await watch();
  p = await hs([st.x, st.z]); await walk(p[0], p[1], { each: watch });
  check(swaps.length === before, `out of door L1 and back: no scene swap (${JSON.stringify(swaps.slice(before))}, outside ${JSON.stringify(outside)})`);
  page.log('door L1 out and back: no swap; outside', JSON.stringify({ offCabin: outside.offCabin, where: outside.where }));

  // ------------------------------------------------------------- the windows: down the aisle to the back wall, then the car corner
  const room = VENUES.mondroom, gv = (vx, vz) => { const c = toCabin([vx, 0, vz], room); return [c[0], c[2]]; };
  for (const v of [[-0.2, -3.76], [2, -3.76], [2, -5.3]]) { p = await hs(gv(...v)); await walk(p[0], p[1], { each: watch }); }
  await hold(20);
  const back = await json('game.prox.info()');
  for (const v of [[2, -3.76], [-0.6, -3.76], [-0.75, -2.2]]) { p = await hs(gv(...v)); await walk(p[0], p[1], { each: watch }); }
  const carYaw = yawTo(...(await hs(gv(-2, -2.2))).map((v, i) => v - [head.x, head.z][i]));
  await turn(carYaw, 12); await hold(20);
  const car = await json('game.prox.info()');
  page.log('back wall', back.d?.toFixed(2), back.name, 'reveal', JSON.stringify(back.reveal), '| car', car.d?.toFixed(2), car.name);
  check(back.reveal?.shown && car.reveal?.shown, 'the windows were up in MR');
  check(swaps.length === before, `no scene swap anywhere in the cabin: ${JSON.stringify(swaps.slice(before))}`);

  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${JSON.stringify(errs)}`);
  page.log('frames', n);
  const v = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', '-framerate', '15', '-i', join(frames, 'f%05d.jpg'), '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', join(outDir, 'mr-walk.mp4')], { encoding: 'utf8' });
  check(v.status === 0, `ffmpeg: ${v.stderr}`);
  page.log('mr walk ok', join(outDir, 'mr-walk.mp4'));
}
