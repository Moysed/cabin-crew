// What a player sees of the MR guide (guide-mr.js: the amber arrow, its label, the floating toasts) and the boards
// (hud-mr.js: one by each door, one on my left wrist) through a flight, in Meta's WebXR emulator (IWER, metaQuest3)
// lined up on Mond's room tape. Stills only, for a look: <outDir>/<n>-<name>.png, plus the guide's state per still.
//   CDP_GPU=1 CDP_W=1280 CDP_H=720 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=th&venue=mondroom" test/browser/mr-tour.cdp.mjs <outDir>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

globalThis.location = { search: '?venue=mondroom' };
const L = await import('../../src/cabin/layout.js');
const { venueMarks } = await import('../../src/venue.js');

const IWER = 'D:/Folder Project/cabin-crew/.tmp/iwer/node_modules/iwer/build/iwer.min.js';
const outDir = resolve(process.argv[4] || '.tmp/mr-tour');

export default async function (page) {
  mkdirSync(outDir, { recursive: true });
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

  let head = { x: 0, z: 0, yaw: 0, pitch: -0.08 };
  let wristOut = false;
  const pose = (h) => ev(`(() => { const d = __xr, y = ${h.yaw}, p = ${h.pitch};
    const sy = Math.sin(y / 2), cy = Math.cos(y / 2), sp = Math.sin(p / 2), cp = Math.cos(p / 2);
    d.position.set(${h.x}, 1.6, ${h.z}); d.quaternion.set(cy * sp, sy * cp, -sy * sp, cy * cp);
    const c = Math.cos(y), s = Math.sin(y), at = (dx, dy, dz) => [${h.x} + c * dx + s * dz, 1.6 + dy, ${h.z} - s * dx + c * dz];
    const k = d.controllers;
    if (${wristOut}) { k.left.position.set(...at(-0.05, -0.38, -0.32)); k.left.quaternion.set(0, sy, 0, cy); }
    else { k.left.position.set(...at(-0.22, -0.55, -0.3)); k.left.quaternion.set(0, sy, 0, cy); }
    k.right.position.set(...at(0.22, -0.55, -0.3)); k.right.quaternion.set(0, sy, 0, cy);
    return true; })()`);
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  const hs = (g) => json(`game.headsetAt(${g[0]}, ${g[1]})`);
  const at = async (g, h = {}) => { const p = await hs(g); head = { ...head, x: p[0], z: p[1], ...h }; await pose(head); };
  const face = async (g, pitch = -0.08) => { const p = await hs(g); head = { ...head, yaw: yawTo(p[0] - head.x, p[1] - head.z), pitch }; await pose(head); };
  const faceWorld = async (w) => { // a world point [x, y, z]: yaw and pitch to it
    const p = await hs([w[0], w[2]]); const dx = p[0] - head.x, dz = p[1] - head.z;
    head = { ...head, yaw: yawTo(dx, dz), pitch: Math.atan2(w[1] - 1.6, Math.hypot(dx, dz)) }; await pose(head);
  };
  let n = 0;
  const still = async (name) => {
    await page.wait(700);
    const r = await page.cdp('Page.captureScreenshot', { format: 'png' });
    const file = `${String(n++).padStart(2, '0')}-${name}.png`;
    writeFileSync(join(outDir, file), Buffer.from(r.result.data, 'base64'));
    const g = await json('({ guide: game.guide(), wrist: game.wristUp(), phase: game.state.flight?.phase?.id ?? game.state.phase, where: game.mrInfo()?.where })');
    page.log(file, JSON.stringify(g));
    return g;
  };
  const trig = async () => { await ev('__xr.controllers.right.updateButtonValue("trigger", 1)'); await page.wait(200); await ev('__xr.controllers.right.updateButtonValue("trigger", 0)'); await page.wait(200); };

  // into MR, lined up on the tape
  await ev('document.documentElement.style.background = document.body.style.background = "#6d6a64"');
  await pose(head);
  await page.cdp('Runtime.evaluate', { expression: 'document.getElementById("mr-btn").click()', userGesture: true });
  await page.waitFor('!!game.mrInfo()', 10000);
  await page.wait(800);
  await still('placing');
  const V = venueMarks('mondroom'), gap = Math.hypot(V.blue[0] - V.red[0], V.blue[1] - V.red[1]);
  for (const m of [[1, -1], [1 + gap * 0.6, -1 - gap * 0.8]]) {
    head = { ...head, x: m[0] - 0.3, z: m[1] + 0.3 }; await pose(head);
    await ev(`__xr.controllers.right.position.set(${m[0]}, 0.06, ${m[1]})`); await page.wait(300); await trig();
  }
  await page.waitFor('!game.floorInfo().running', 5000);

  // the lobby in the crew room, then the flight on
  const S = L.ROOM_SPOT.L1, Z = L.CREW_ROOM.door.z;
  await at([S.x, S.z]); await face([L.CREW_ROOM.screen.x, Z]);
  await still('room-lobby');
  wristOut = true; head.pitch = -0.75; await pose(head); await still('room-lobby-wrist'); wristOut = false; head.pitch = -0.08; await pose(head);
  await json(`game.send({ t: "start", cabin: "${L.PLAN.key}" })`);
  await page.waitFor('game.state.phase === "flight"', 5000);
  await page.wait(1500);
  let g = await still('room-briefing-start');
  if (g.guide?.step?.at) { await faceWorld(g.guide.step.at); await still('room-briefing-target'); }
  wristOut = true; head.pitch = -0.75; await pose(head); await still('room-briefing-wrist'); wristOut = false;
  await face([L.CREW_ROOM.screen.x, Z]); await page.wait(4000); await still('room-briefing-later');

  // the Purser's go, then walk to the aircraft and on board
  await ev('(() => { game.client.session.world.briefing.go = true; game.state.flight.world.briefing.go = true; return true; })()');
  for (const w of [[-8.6, S.z], [-8.6, Z], [-7.6, Z], [L.BRIDGE_MOUTH + 0.4, Z]]) {
    const p = await hs(w); const steps = Math.ceil(Math.hypot(p[0] - head.x, p[1] - head.z) / 0.25);
    const x0 = head.x, z0 = head.z; head.yaw = yawTo(p[0] - x0, p[1] - z0);
    for (let i = 1; i <= steps; i++) { head = { ...head, x: x0 + ((p[0] - x0) * i) / steps, z: z0 + ((p[1] - z0) * i) / steps }; await pose(head); await page.wait(60); }
  }
  await page.waitFor('game.mrInfo().where === "cabin" && !game.mrInfo().fading', 8000);
  const st = L.STATION.L1;
  await at([st.stand.x, st.stand.z]); await face([st.door.x, st.door.z]);
  g = await still('cabin-L1-door');
  await faceWorld([st.board.x, st.board.y, st.board.z]); await still('cabin-L1-board');
  if (g.guide?.step?.at) { await faceWorld(g.guide.step.at); await still('cabin-target'); }
  await face([0, 2]); await still('cabin-aisle');
  wristOut = true; head.pitch = -0.75; await pose(head); await still('cabin-wrist'); wristOut = false;

  // later in the flight: boarding
  for (let i = 0; i < 6 && (await ev('game.state.flight.phase.id')) !== 'boarding'; i++) { await json('game.send({ t: "skip" })'); await page.wait(800); }
  await page.wait(2000);
  await at([st.stand.x, st.stand.z]); await face([0, 2]);
  g = await still('boarding-aisle');
  await faceWorld([st.board.x, st.board.y, st.board.z]); await still('boarding-L1-board');
  if (g.guide?.step?.at) { await faceWorld(g.guide.step.at); await still('boarding-target'); }
  wristOut = true; head.pitch = -0.75; await pose(head); await still('boarding-wrist'); wristOut = false;
  page.log('tour ok', n);
}
