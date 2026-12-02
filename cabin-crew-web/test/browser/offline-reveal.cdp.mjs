// The MR safety windows (real-reveal.js, as in Woodshop; Mond 2026-12-01) on a PC: Mond's room, the cabin lined up on
// its tape with a pretend controller (as offline-proxfade), then a pretend head at spots by the back wall and the parked
// car; at each, the frame as the headset would composite it (game.prox.shot: the layer over a stand-in room).
// Checks: far from everything the cabin covers the view; facing a wall up close it is gone (passthrough); looking ALONG
// the wall up close only the wall's side goes (the windows are local, not the whole view); the car shows through from
// the cabin side; nothing while placing; the readout panel stays drawn over the windows.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=th&venue=mondroom&fade=debug" test/browser/offline-reveal.cdp.mjs <outDir>
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { venueMarks, VENUES, toCabin } from '../../src/venue.js';
import { toHeadset } from '../../src/prox.js';
import { rigFrom } from '../../src/floor-place.js';
import { STATION } from '../../src/cabin/layout.js';

const check = (ok, what) => { if (!ok) throw new Error(`FAILED: ${what}`); };
const outDir = resolve(process.argv[4] || '.tmp/reveal');

export default async function (page) {
  mkdirSync(outDir, { recursive: true });
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`(async () => JSON.stringify(await (${e})))()`) ?? 'null');
  await page.waitFor('!!window.game?.floorTest && !!window.game?.prox', 30000);
  await page.wait(1500);

  const V = venueMarks('mondroom'), gap = Math.hypot(V.blue[0] - V.red[0], V.blue[1] - V.red[1]);
  const R = [1, -1], B = [1 + gap * 0.6, -1 - gap * 0.8];
  await ev('game.floorTest()');
  await page.wait(150);
  await ev('game.prox.sim({ head: [0, 1.6, 0] })');
  await page.wait(300);
  let pi = await json('game.prox.info()');
  check(pi.reveal && !pi.reveal.shown, `no windows while placing: ${JSON.stringify(pi)}`);
  await ev('game.prox.sim(null)');
  await ev(`__fp.low = [${R[0]}, 0.03, ${R[1]}]; __fp.trig = true`);
  await page.wait(150);
  await ev(`__fp.low = [${B[0]}, 0.03, ${B[1]}]; __fp.trig = true`);
  await page.wait(150);
  await ev('__fp.low = null');
  const f = await json('game.floorInfo()');
  check(!f.running && f.layoutId === 'venue-mondroom', `placed on the tape: ${JSON.stringify(f)}`);
  const rig = rigFrom(STATION.L1.stand, f.p, f.th, f.y);
  const room = VENUES.mondroom;
  const hs = (vx, vz) => { const c = toCabin([vx, 0, vz], room); return toHeadset([c[0], c[2]], rig); };
  const gameAt = (vx, vz) => { const c = toCabin([vx, 0, vz], room); return [c[0], c[2]]; };

  const shots = [];
  async function spot(name, vx, vz, yaw, pitch = -0.05) {
    const h = hs(vx, vz), g = gameAt(vx, vz);
    await ev(`game.prox.sim({ head: [${h[0]}, 1.6, ${h[1]}] })`);
    await ev(`game.teleport(${g[0]}, ${g[1]}, ${yaw}); game.look(${yaw}, ${pitch})`);
    await page.wait(700);
    const i = await json('game.prox.info()');
    const s = await json(`game.prox.shot({ w: 480, h: 300, label: ${JSON.stringify(`${name}: nearest ${i.d?.toFixed(2)} m (${i.name})  windows ${i.reveal?.surfaces}`)} })`);
    writeFileSync(join(outDir, `${name.replace(/[^a-z0-9]+/gi, '-')}.png`), Buffer.from(s.url.split(',')[1], 'base64'));
    page.log(`${name}: d ${i.d} ${i.name} alpha ${s.alpha} calls ${s.calls} reveal ${JSON.stringify(i.reveal)}`);
    shots.push({ name, url: s.url, alpha: s.alpha, d: i.d, reveal: i.reveal });
    return { i, s };
  }
  // the back wall (venue z -5.76), from the aisle by row 2 (venue x 2): the cabin's +x faces it (yaw -PI/2)
  const W = -Math.PI / 2;
  const far = await spot('aisle, far from all', 2, -3.76, W);
  const near = await spot('facing the wall 0.3 m', 2, -5.46, W);
  const along = await spot('along the wall 0.3 m', 2, -5.46, Math.PI, -0.05); // (looking toward the cockpit end, the wall on one side)
  // the car from the cabin's front left corner (venue -0.75, -2.1: inside the cabin, the car's corner 0.27 m away), looking
  // toward the cockpit end (venue -x, yaw 0), the car beyond the forward wall to the left
  const car = await spot('car by the front corner', -0.75, -2.1, 0);
  check(far.i.reveal?.shown && far.i.reveal.venue === 5, `the windows are up, the venue's walls and 4 boxes: ${JSON.stringify(far.i.reveal)}`);
  check(far.s.alpha > 0.9, `far from everything the cabin covers the view (alpha ${far.s.alpha})`);
  check(near.s.alpha < 0.35, `facing the wall up close it is passthrough (alpha ${near.s.alpha})`);
  check(along.s.alpha > near.s.alpha + 0.2 && along.s.alpha < far.s.alpha - 0.1, `along the wall only its side goes (alpha ${along.s.alpha}: between ${near.s.alpha} and ${far.s.alpha})`);
  check(car.s.alpha < far.s.alpha - 0.1 && car.s.alpha > near.s.alpha + 0.2, `the car shows through, at its own height only (alpha ${car.s.alpha})`); // (1.5 m tall, low in the view: 0.81 on 2026-12-01)
  await ev('game.prox.sim(null)');
  await page.wait(300);
  pi = await json('game.prox.info()');
  check(!pi.reveal?.shown, `sim off: no windows: ${JSON.stringify(pi.reveal)}`);

  const url = await ev(`(async () => {
    const list = ${JSON.stringify(shots.map((x) => x.url))}, cols = 2, w = 480, h = 300;
    const c = document.createElement('canvas'); c.width = cols * w; c.height = Math.ceil(list.length / cols) * h;
    const g = c.getContext('2d');
    for (let i = 0; i < list.length; i++) { const im = new Image(); im.src = list[i]; await im.decode(); g.drawImage(im, (i % cols) * w, Math.floor(i / cols) * h); }
    return c.toDataURL('image/png');
  })()`);
  writeFileSync(join(outDir, 'sheet-reveal.png'), Buffer.from(url.split(',')[1], 'base64'));
  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${JSON.stringify(errs)}`);
  page.log('reveal ok');
}
