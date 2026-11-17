// Placing the cabin on the real floor by hand (floor-place.js), on a PC with a pretend right controller: point at the
// floor and pull the trigger (the ghost goes there), turn it with the stick, "Start here". The rig it gives then puts
// the L1 door station's spot exactly on that floor point, facing the way the ghost's arrow pointed.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&venue=home&lang=en" test/browser/offline-floor.cdp.mjs
import { STATION } from '../../src/cabin/layout.js';

const check = (ok, what) => { if (!ok) throw new Error(`FAILED: ${what}`); };
const near = (a, b, e = 0.01) => Math.abs(a - b) < e;

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`(async () => JSON.stringify(await (${e})))()`) ?? 'null');
  const frames = (n) => page.wait(n * 20);
  await page.waitFor('window.game?.state?.phase === "lobby"', 20000);

  await ev('game.floorTest()');
  await frames(4);
  let info = await json('game.floorInfo()');
  check(info.running && !info.placed, `placing, nothing put down yet: ${JSON.stringify(info)}`);
  // ---- step 1, the floor's height (Order Up!'s way): rest the controller on the floor, held still a second
  check(info.step === 'level', `the floor step first: ${info.step}`);
  await ev('__fp.low = [0.2, 0.05, -0.4]');
  await page.waitFor('game.floorInfo().holdK > 0.3', 3000);
  await page.shot('cabin-floor-0-level-hold');
  await page.waitFor('game.floorInfo().step === "place"', 4000);
  info = await json('game.floorInfo()');
  check(near(info.y, 0.05) && info.floorFrom === 'rest', `the floor where the controller rested: ${JSON.stringify(info)}`);
  await ev('__fp.low = null');
  // again, by the trigger: the controller on a floor 4 cm under Quest's (the grid follows it first)
  await ev('game.floorButton("fp:level")');
  await frames(2);
  check((await json('game.floorInfo()')).step === 'level', 'the floor step again');
  await ev('__fp.low = [0.5, -0.04, -1]');
  await frames(2);
  await ev('__fp.trig = true');
  await frames(3);
  info = await json('game.floorInfo()');
  check(info.step === 'place' && near(info.y, -0.04) && info.floorFrom === 'controller', `the floor where the controller was: ${JSON.stringify(info)}`);
  await ev('__fp.low = null');


  await ev('__fp.ray = { o: [0, 1.4, 0], d: [1, -1.44, -2] }'); // (to the floor as set, 4 cm down)
  await frames(5);
  info = await json('game.floorInfo()');
  check(info.pointing && info.cursor && near(info.cursor[0], 1) && near(info.cursor[1], -2), `the cursor is where the ray meets the floor: ${JSON.stringify(info.cursor)}`);
  await ev('__fp.trig = true');
  await frames(5);
  info = await json('game.floorInfo()');
  check(info.placed && near(info.p[0], 1) && near(info.p[1], -2), `put down there: ${JSON.stringify(info.p)}`);
  await ev('__fp.stick = [1, 0]');
  await frames(20);
  await ev('__fp.stick = [0, 0]');
  info = await json('game.floorInfo()');
  check(info.th < -0.1, `the stick turned it: th ${info.th}`);
  await page.shot('cabin-floor-1');

  await ev('game.floorButton("fp:ok")');
  await frames(3);
  info = await json('game.floorInfo()');
  check(!info.running, 'placing is over');
  const s = STATION.L1.stand;
  const r = await json(`game.floorRig({ p: [1, -2], th: ${info.th}, y: -0.04 })`);
  check(near(r.y, 0.04), `the rig 4 cm up, so the cabin's floor is on the real one: ${r.y}`);
  const c = Math.cos(r.yaw), sn = Math.sin(r.yaw);
  const g = [1 * c + -2 * sn + r.x, -1 * sn + -2 * c + r.z];
  check(near(g[0], s.x) && near(g[1], s.z), `the floor point is L1's spot in the cabin: ${g}`);
  check(near(r.yaw, s.yaw - info.th, 1e-6), 'facing: the arrow is the way you face');
  page.log('floor ok');
}
