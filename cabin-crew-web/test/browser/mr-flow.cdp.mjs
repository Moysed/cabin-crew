// A whole flight in MR, recorded: Meta's WebXR emulator (IWER, metaQuest3) lined up on Mond's room tape, from the
// lobby through the briefing (touch the card, look at the screen, the question), the walk to the aircraft, then every
// phase to the debrief. In the cabin the player walks (the headset moves) to each next step the guide shows, looks at
// it, reaches for it and does it (game.clickOn: the same intent as the hand would send; the hand moves there in the
// picture, its exact gesture is not played). Nothing of mine to do: the clock is fast-forwarded (a time-lapse).
// A caption (DOM, top left) names the phase and the step. Writes <outDir>/mr-flow.mp4 and <outDir>/flow.log.
//   CDP_GPU=1 CDP_W=1280 CDP_H=720 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=th&venue=mondroom" test/browser/mr-flow.cdp.mjs <outDir>
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

globalThis.location = { search: '?venue=mondroom' };
const L = await import('../../src/cabin/layout.js');
const { venueMarks } = await import('../../src/venue.js');

const IWER = 'D:/Folder Project/cabin-crew/.tmp/iwer/node_modules/iwer/build/iwer.min.js';
const FFMPEG = 'C:/Users/nonga/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-8.0.1-full_build/bin/ffmpeg.exe';
const outDir = resolve(process.argv[4] || '.tmp/mr-flow');
const frames = join(outDir, 'frames');
const logFile = join(outDir, 'flow.log');
const MAX_FRAMES = 5400; // (6 min at 15 fps)
const check = (ok, what) => { if (!ok) throw new Error(`FAILED: ${what}`); };

export default async function (page) {
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  writeFileSync(logFile, '');
  const log = (...a) => { const l = a.join(' '); appendFileSync(logFile, l + '\n'); page.log(l); };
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

  // ------------------------------------------------------------- headset, frames, caption
  let head = { x: 0, z: 0, yaw: 0, pitch: -0.08 }, reach = null;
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
    if (n >= MAX_FRAMES) return;
    const r = await page.cdp('Page.captureScreenshot', { format: 'jpeg', quality: 70 });
    writeFileSync(join(frames, `f${String(n++).padStart(5, '0')}.jpg`), Buffer.from(r.result.data, 'base64'));
  };
  const hold = async (k) => { for (let i = 0; i < k; i++) { await page.wait(55); await frame(); } };
  const caption = (a, b = '') => ev(`(() => { let c = document.getElementById('__cap'); if (!c) { c = document.createElement('div'); c.id = '__cap';
    c.style.cssText = 'position:fixed;left:14px;top:12px;z-index:99999;font:600 17px system-ui,"Noto Sans Thai",sans-serif;color:#fff;background:rgba(20,24,32,.72);padding:8px 12px;border-radius:8px;max-width:760px;line-height:1.35;pointer-events:none';
    document.body.appendChild(c); } c.innerHTML = ${JSON.stringify(`<b>${a}</b>`)} + (${JSON.stringify(b)} ? '<br><span style="font-weight:500;opacity:.9">' + ${JSON.stringify(b)} + '</span>' : ''); return true; })()`);
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  const hs = (g) => json(`game.headsetAt(${g[0]}, ${g[1]})`);
  const turnTo = async (yaw, pitch, k = 8) => {
    const y0 = head.yaw, p0 = head.pitch; let d = yaw - y0; d = Math.atan2(Math.sin(d), Math.cos(d));
    k = Math.max(2, Math.round(k * Math.min(1, Math.abs(d) / 1.2 + 0.3)));
    for (let i = 1; i <= k; i++) { head = { ...head, yaw: y0 + (d * i) / k, pitch: p0 + ((pitch - p0) * i) / k }; await pose(head); await page.wait(30); await frame(); }
  };
  const lookAtWorld = async (w, k = 8) => { const p = await hs([w[0], w[2]]); const dx = p[0] - head.x, dz = p[1] - head.z; await turnTo(yawTo(dx, dz), Math.max(-1.1, Math.min(0.6, Math.atan2(w[1] - 1.6, Math.hypot(dx, dz)))), k); };
  const walkWorld = async (g) => {
    const p = await hs(g); const dx = p[0] - head.x, dz = p[1] - head.z, dist = Math.hypot(dx, dz);
    if (dist < 0.05) return;
    await turnTo(yawTo(dx, dz), -0.08, 6);
    const k = Math.max(1, Math.round(dist / 0.08)), x0 = head.x, z0 = head.z;
    for (let i = 1; i <= k; i++) { head = { ...head, x: x0 + (dx * i) / k, z: z0 + (dz * i) / k }; await pose(head); await page.wait(30); await frame(); }
  };
  const trig = async () => { await ev('__xr.controllers.right.updateButtonValue("trigger", 1)'); await hold(3); await ev('__xr.controllers.right.updateButtonValue("trigger", 0)'); await hold(3); };
  const phaseOf = () => json('({ phase: game.state.phase, id: game.state.flight?.phase?.id ?? null, where: game.mrInfo()?.where })');
  const PH = { briefing: 'บรีฟ', preflight: 'เช็กก่อนบิน', boarding: 'รับผู้โดยสาร', doors: 'ประตูและสาธิต', takeoff: 'ขึ้นบิน', cruise: 'Cruise', landing: 'ลงจอด', debrief: 'สรุปหลังบิน' };
  const jump = (s) => ev(`(() => { const x = game.client.session; x.skipped += ${s}; x.tick(Date.now()); return x.flight.t; })()`);

  // ------------------------------------------------------------- 1. into MR, lined up on the tape
  await ev('document.documentElement.style.background = document.body.style.background = "#6d6a64"');
  await caption('1. เข้า MR แล้ววางห้องให้ตรงเทป', 'แตะเทปแดง แล้วเทปน้ำเงิน ด้วยปลายจอยขวา + Trigger');
  await pose(head);
  await page.cdp('Runtime.evaluate', { expression: 'document.getElementById("mr-btn").click()', userGesture: true });
  await page.waitFor('!!game.mrInfo()', 10000);
  await hold(10);
  const V = venueMarks('mondroom'), gap = Math.hypot(V.blue[0] - V.red[0], V.blue[1] - V.red[1]);
  for (const m of [[1, -1], [1 + gap * 0.6, -1 - gap * 0.8]]) {
    const tx = m[0] - 0.3, tz = m[1] + 0.3, k = Math.round(Math.hypot(tx - head.x, tz - head.z) / 0.08) || 1, x0 = head.x, z0 = head.z;
    for (let i = 1; i <= k; i++) { head = { ...head, x: x0 + ((tx - x0) * i) / k, z: z0 + ((tz - z0) * i) / k, pitch: -0.6 }; await pose(head); await page.wait(30); await frame(); }
    await ev(`__xr.controllers.right.position.set(${m[0]}, 0.06, ${m[1]})`); await hold(6); await trig(); await hold(6);
  }
  await page.waitFor('!game.floorInfo().running', 5000);
  head.pitch = -0.08;

  // ------------------------------------------------------------- 2. the lobby: start the flight
  await ev('(() => { game.client.session.fixedSeed = 17; return true; })()');
  const S = L.ROOM_SPOT.L1, Z = L.CREW_ROOM.door.z, scr = await json('game.item("brief:screen").pos');
  let p = await hs([S.x, S.z]); head = { ...head, x: p[0], z: p[1] }; await pose(head);
  await caption('2. ห้องพักลูกเรือ: เริ่มเที่ยวบิน', 'คุณเป็น L1 (Purser) อีก 3 ตำแหน่งเป็นผู้ช่วย');
  await lookAtWorld(scr, 10); await hold(15);
  await json(`game.send({ t: "start", cabin: "${L.PLAN.key}" })`);
  await page.waitFor('game.state.phase === "flight"', 5000);
  await hold(10);

  // ------------------------------------------------------------- 3. the briefing, no trigger
  const brief = () => json('game.state.flight.world.briefing');
  const card = await json('game.itemMid("brief:card:L1")');
  await caption('3. บรีฟ: แตะการ์ดตัวเองเพื่อลงชื่อ', 'ไม่ต้องหยิบ ไม่ต้องกด Trigger');
  await lookAtWorld(card, 10); await hold(8);
  p = await hs([card[0], card[2]]);
  for (let i = 1; i <= 10; i++) { reach = [head.x + (p[0] - head.x) * (i / 10), 1.05 + (card[1] - 1.05) * (i / 10), head.z + (p[1] - head.z) * (i / 10)]; await pose(head); await hold(1); }
  await hold(14); reach = null; await pose(head);
  check((await brief()).signed?.L1, 'signed in by touch');
  await caption('3. บรีฟ: Purser มองจอบรีฟค้างไว้เพื่อเริ่ม', 'วงแหวนวิ่งเต็มแล้วเริ่มเอง');
  await lookAtWorld(scr, 10);
  for (let i = 0; i < 50 && !(await brief()).started; i++) await hold(1);
  check((await brief()).started, 'briefing started by a look');
  await hold(12);
  await caption('3. บรีฟ: คำถามความปลอดภัย + ปฐมพยาบาล', 'ขึ้นเหนือการ์ดเอง ตอบด้วยลำแสงจากมือ');
  await lookAtWorld([card[0], 1.34, card[2]], 10);
  await page.waitFor('!!game.callsOpen()?.quiz', 6000);
  await hold(14);
  const q = await json('(() => { const w = game.client.session.flight.world; return { safe: w.quiz.L1.right, aid: w.aid?.L1?.right ?? null }; })()');
  await ev(`game.tapCall(${q.safe})`); await hold(16);
  if (q.aid != null) { await page.waitFor('!!game.callsOpen()?.quiz', 6000); await hold(12); await ev(`game.tapCall(${q.aid})`); await hold(16); }
  check((await brief()).answered?.L1, 'answered');
  await caption('3. บรีฟ: มองจออีกครั้งเพื่อพาลูกเรือไปที่เครื่อง');
  await lookAtWorld(scr, 10);
  for (let i = 0; i < 50 && !(await brief()).go; i++) await hold(1);
  check((await brief()).go, 'go by a look');
  await hold(10);

  // ------------------------------------------------------------- 4. to the aircraft
  await caption('4. เดินไปที่เครื่อง', 'ลากกระเป๋าลูกเรือ ออกประตูห้อง ตามทางเชื่อม');
  const bagStep = await json('game.step()');
  if (bagStep?.id?.startsWith('crewbag:') && bagStep.at) { await walkWorld([bagStep.at[0] + 0.5, bagStep.at[2]]); await lookAtWorld(bagStep.at, 8); await ev(`game.clickOn(${JSON.stringify(bagStep.id)})`); await hold(10); }
  for (const w of [[-8.6, S.z], [-8.6, Z], [L.BRIDGE_MOUTH + 0.4, Z]]) await walkWorld(w);
  for (let i = 0; i < 40 && (await phaseOf()).where !== 'cabin'; i++) await hold(1);
  check((await phaseOf()).where === 'cabin', 'boarded');
  await hold(14);
  log('on board', JSON.stringify(await phaseOf()));

  // ------------------------------------------------------------- 5. the flight: follow the guide, phase by phase
  const st = L.STATION.L1.stand;
  p = await hs([st.x, st.z]); head = { ...head, x: p[0], z: p[1] };
  const standFor = (a) => { // where to stand to reach a thing at [x, y, z] (cabin frame = world here)
    const [x, , z] = a;
    if (Math.abs(x) > 0.55) { const sx = Math.sign(x) * Math.min(1.25, Math.max(0, Math.abs(x) - 0.6)); return [sx, z]; }
    return [0, z + (z < -3 ? 0.6 : -0.6)];
  };
  let lastKey = null, same = 0, phaseId = null, phaseStartN = n;
  const did = [];
  while (n < MAX_FRAMES) {
    const ph = await phaseOf();
    if (ph.phase !== 'flight') break;
    if (ph.id !== phaseId) { phaseId = ph.id; phaseStartN = n; lastKey = null; same = 0; log('phase', ph.id, 'frame', n); }
    if (ph.id === 'debrief') { await caption(`สรุปหลังบิน`, 'คะแนนและสิ่งที่พลาดอยู่บนบอร์ด'); await lookAtWorld([L.STATION.L1.board.x, L.STATION.L1.board.y, L.STATION.L1.board.z], 10); await hold(120); break; }
    if (ph.where !== 'cabin') { await hold(5); await jump(3); continue; }
    const step = await json('game.step()');
    const left = MAX_FRAMES - n;
    if (!step || !step.id || !step.at || same >= 3 || n - phaseStartN > 900 || left < 300) {
      // nothing of mine to do here (or stuck): a time-lapse to the next thing
      await caption(`${PH[ph.id] ?? ph.id}`, step?.text ? `${step.text}  (เร่งเวลา)` : 'ยังไม่มีงานของ L1: เร่งเวลา');
      if (same >= 3 || n - phaseStartN > 900 || left < 300) { log('skip phase', ph.id, 'stuck on', lastKey, same); await json('game.send({ t: "skip" })'); same = 0; lastKey = null; await hold(10); continue; }
      await jump(6); await hold(4); continue;
    }
    same = step.key === lastKey ? same + 1 : 0;
    lastKey = step.key;
    await caption(`${PH[ph.id] ?? ph.id}`, step.text);
    const sp = standFor(step.at);
    await walkWorld(sp);
    await lookAtWorld(step.at, 8);
    const ap = await hs([step.at[0], step.at[2]]);
    for (let i = 1; i <= 6; i++) { reach = [head.x + (ap[0] - head.x) * (i / 6) * 0.9, 1.05 + (step.at[1] - 1.05) * (i / 6), head.z + (ap[1] - head.z) * (i / 6) * 0.9]; await pose(head); await hold(1); }
    const r = await json(`game.clickOn(${JSON.stringify(step.id)})`);
    await hold(8);
    reach = null; await pose(head);
    did.push({ phase: ph.id, key: step.key, id: step.id, r: r?.id ?? r?.local ?? r?.error ?? Object.keys(r ?? {})[0] ?? null });
    log('step', ph.id, step.key, step.id, '->', JSON.stringify(r)?.slice(0, 120));
    if (r?.quiz || r?.calls || r?.talk) { // a panel opened: take its first ready line
      await hold(8);
      const pick = await json('(() => { const c = game.calls() ?? []; const i = Math.max(0, c.findIndex((x) => x.ready)); game.tapCall(i); return { i, n: c.length, open: game.callsOpen() && Object.keys(game.callsOpen()) }; })()').catch((e) => String(e));
      await hold(8);
      if (r?.calls) { await ev('game.sendCalls()').catch(() => {}); await hold(10); } // (the handset: pick the line, then send it)
      log('  panel', JSON.stringify(pick));
    }
  }
  log('end', JSON.stringify(await phaseOf()), 'frames', n, 'steps', did.length);
  writeFileSync(join(outDir, 'steps.json'), JSON.stringify(did, null, 1));
  const errs = await json('window.__errors ?? []');
  if (errs.length) log('page errors', JSON.stringify(errs).slice(0, 400));
  const v = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', '-framerate', '15', '-i', join(frames, 'f%05d.jpg'), '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', join(outDir, 'mr-flow.mp4')], { encoding: 'utf8' });
  check(v.status === 0, `ffmpeg: ${v.stderr}`);
  log('mr flow ok', join(outDir, 'mr-flow.mp4'));
}
