// The OLD whole-view safety fade (prox-fade.js, now only with ?fade=full; the default is real-reveal.js's windows, as in
// Woodshop: offline-reveal.cdp.mjs) on a PC: Mond's room (?venue=mondroom), the cabin lined up on its tape with a pretend
// controller (as offline-venue), then a pretend head walked toward the back wall, the parked car and a hand on the L1
// door; at each spot the frame as the headset would composite it (game.prox.shot: the layer over a stand-in room) goes
// on a contact sheet. Checks: the fade per distance, the alpha left (0 at full passthrough), one extra draw call,
// the kept panel (?fade=debug's readout) still drawn over full passthrough, nothing at all while placing.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=th&venue=mondroom&fade=full-debug" test/browser/offline-proxfade.cdp.mjs <outDir>
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { venueMarks, VENUES, toCabin } from '../../src/venue.js';
import { toHeadset, fadeFor } from '../../src/prox.js';
import { rigFrom } from '../../src/floor-place.js';
import { STATION } from '../../src/cabin/layout.js';

const check = (ok, what) => { if (!ok) throw new Error(`FAILED: ${what}`); };
const outDir = resolve(process.argv[4] || '.tmp/proxfade');

export default async function (page) {
  mkdirSync(outDir, { recursive: true });
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`(async () => JSON.stringify(await (${e})))()`) ?? 'null');
  await page.waitFor('!!window.game?.floorTest && !!window.game?.prox', 30000);
  await page.wait(1500);

  // line the cabin up on the tape: red at (1, -1), blue 10 m on at a slant (the headset's own space)
  const V = venueMarks('mondroom'), gap = Math.hypot(V.blue[0] - V.red[0], V.blue[1] - V.red[1]);
  const R = [1, -1], B = [1 + gap * 0.6, -1 - gap * 0.8];
  await ev('game.floorTest()');
  await page.wait(150);
  // while placing: the fade is off even with a head pushed into the wall
  await ev('game.prox.sim({ head: [0, 1.6, 0], obstacles: [{ kind: "room", poly: [[5, 5], [5.1, 5], [5.1, 5.1]], source: "sim", name: "x" }] })');
  await page.wait(300);
  let pi = await json('game.prox.info()');
  check(pi.k === 0, `no fade while placing: ${JSON.stringify(pi)}`);
  await ev('game.prox.sim(null)');
  await ev(`__fp.low = [${R[0]}, 0.03, ${R[1]}]; __fp.trig = true`);
  await page.wait(150);
  await ev(`__fp.low = [${B[0]}, 0.03, ${B[1]}]; __fp.trig = true`);
  await page.wait(150);
  await ev('__fp.low = null');
  const f = await json('game.floorInfo()');
  check(!f.running && f.layoutId === 'venue-mondroom', `placed on the tape: ${JSON.stringify(f)}`);
  pi = await json('game.prox.info()');
  check(pi.placed === 'venue' && pi.venue === 5, `the venue's walls and 4 keep-out boxes: ${JSON.stringify(pi)}`);
  check(pi.k === 0, `no fade on a PC without MR: ${JSON.stringify(pi)}`);
  const rig = rigFrom(STATION.L1.stand, f.p, f.th, f.y);
  const room = VENUES.mondroom;
  const hs = (vx, vz) => { const c = toCabin([vx, 0, vz], room); return toHeadset([c[0], c[2]], rig); };
  const gameAt = (vx, vz) => { const c = toCabin([vx, 0, vz], room); return [c[0], c[2]]; };

  const shots = [];
  async function spot(name, vx, vz, yaw, { hand = null, pitch = -0.05, expect } = {}) {
    const h = hs(vx, vz), g = gameAt(vx, vz);
    const hands = hand ? [[...((p) => [p[0], hand[1], p[1]])(hs(hand[0], hand[2]))]] : [];
    await ev(`game.prox.sim({ head: [${h[0]}, 1.6, ${h[1]}], hands: ${JSON.stringify(hands)} })`);
    await ev(`game.teleport(${g[0]}, ${g[1]}, ${yaw}); game.look(${yaw}, ${pitch})`);
    await page.wait(700); // (the ease, and the readout's 4 Hz)
    const i = await json('game.prox.info()');
    const s = await json(`game.prox.shot({ w: 480, h: 300, label: ${JSON.stringify(`${name}: d ${i.d?.toFixed(2)} m (${i.name}, ${i.from})  fade ${i.k.toFixed(2)}`)} })`);
    writeFileSync(join(outDir, `${name.replace(/[^a-z0-9]+/gi, '-')}.png`), Buffer.from(s.url.split(',')[1], 'base64'));
    page.log(`${name}: d ${i.d} ${i.source}/${i.name} from ${i.from} k ${i.k} alpha ${s.alpha} rgbMax ${s.rgbMax} calls ${s.calls}`);
    if (expect != null) check(Math.abs(i.k - expect) < 0.02, `${name}: fade ${i.k}, expected ${expect}`);
    shots.push({ name, url: s.url, ...i, alpha: s.alpha, rgbMax: s.rgbMax, calls: s.calls });
    return { i, s };
  }
  // the back wall (venue z -5.76) from the aisle, at venue x 3: facing it is the cabin's +x (yaw -PI/2)
  const W = -Math.PI / 2;
  const wall = [];
  for (const d of [1.2, 0.7, 0.55, 0.47, 0.4, 0.3, 0.25, 0.1]) wall.push(await spot(`wall ${d} m`, 3, -5.76 + d, W, { expect: fadeFor(d) }));
  // the parked car (venue z -2.005 .. -0.135, x -5.07 .. -1.0) from the cabin side: facing venue +z is the cabin's -x
  const car = [];
  for (const d of [1.0, 0.5, 0.2]) car.push(await spot(`car ${d} m`, -3, -2.005 - d, Math.PI / 2, { expect: fadeFor(d) }));
  // standing at L1 and a hand on its door's lever: both clear of the car since the short cabin moved east of it
  // (Mond 2026-12-01; this used to expect the hand in the car, and its cabin -> venue sum left out the cabin's x)
  const L1 = STATION.L1, [cx, , cz] = room.cabin.position; // (cabin -> venue, the cabin turned 90: x = cabin z + cx, z = cz - cabin x)
  const doorV = [L1.door.z + cx, 1.1, cz - L1.door.x], standV = [L1.stand.z + cx, cz - L1.stand.x];
  await spot('L1 standing', standV[0], standV[1], Math.PI / 2, { expect: 0 });
  await spot('L1 hand on door', standV[0], standV[1], Math.PI / 2, { hand: doorV, expect: 0 });

  // the erase itself: full fade leaves alpha 0 (only the kept readout panel), none leaves the cabin covering the view
  const far = wall[0].s, full = wall[wall.length - 1].s;
  check(far.alpha > 0.95, `fully virtual: the layer covers the view (alpha ${far.alpha})`);
  check(full.alpha < 0.05, `full passthrough: only the kept readout is left (alpha ${full.alpha})`);
  // drop the sim: the fade lets go
  await ev('game.prox.sim(null)');
  await page.wait(500);
  pi = await json('game.prox.info()');
  check(pi.k === 0, `sim off: no fade: ${JSON.stringify(pi)}`);
  // its cost, from one spot in one go (no frame between): k 0, k 0.5, k 1 (no readout now: nothing kept)
  const cost = await json(`(async () => { const s = []; for (const k of [0, 0.5, 1]) { game.prox.force(k); const r = await game.prox.shot({ w: 480, h: 300, label: 'forced fade ' + k }); s.push({ k, calls: r.calls, alpha: r.alpha, rgbMax: r.rgbMax, url: r.url }); } game.prox.force(null); return s; })()`);
  for (const c of cost) { page.log(`forced ${c.k}: calls ${c.calls} alpha ${c.alpha} rgbMax ${c.rgbMax}`); shots.push({ name: `forced ${c.k}`, url: c.url }); }
  check(cost[1].calls === cost[0].calls + 1 && cost[2].calls === cost[0].calls + 1, `the fade costs one draw call: ${cost.map((c) => c.calls)}`);
  check(Math.abs(cost[1].alpha - cost[0].alpha * 0.5) < 0.01, `half fade halves the alpha: ${cost[0].alpha} -> ${cost[1].alpha}`);
  check(cost[2].alpha === 0 && cost[2].rgbMax === 0, `full fade: nothing left at all: alpha ${cost[2].alpha}, rgb ${cost[2].rgbMax}`);

  // the contact sheets (4 across), drawn in the page
  async function sheet(name, list) {
    const url = await ev(`(async () => {
      const list = ${JSON.stringify(list.map((x) => x.url))}, cols = 4, w = 480, h = 300;
      const c = document.createElement('canvas'); c.width = cols * w; c.height = Math.ceil(list.length / cols) * h;
      const g = c.getContext('2d');
      for (let i = 0; i < list.length; i++) { const im = new Image(); im.src = list[i]; await im.decode(); g.drawImage(im, (i % cols) * w, Math.floor(i / cols) * h); }
      return c.toDataURL('image/png');
    })()`);
    const file = join(outDir, `${name}.png`);
    writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    page.log(`sheet ${file}`);
  }
  await sheet('sheet-wall', shots.filter((x) => x.name.startsWith('wall')));
  await sheet('sheet-car-door', shots.filter((x) => !x.name.startsWith('wall') && !x.name.startsWith('forced')));
  await sheet('sheet-forced', shots.filter((x) => x.name.startsWith('forced')));
  writeFileSync(join(outDir, 'readings.json'), JSON.stringify(shots.map(({ url, ...r }) => r), null, 1));
  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${JSON.stringify(errs)}`);
  page.log('proxfade ok');
}
