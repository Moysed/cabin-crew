// The venue in the link (no ?venue: Mond's room, the default; floor-place.js venue mode), on a PC with a pretend right controller: no
// floor step, no ghost. Touch the red tape (the controller on the floor, the trigger: the floor's height too), then touch
// the blue tape: the game must land so those two real spots are the venue's red and blue marks in the game frame.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/offline-venue.cdp.mjs
// (Woodshop has the same test: its own copy.)
import { venueMarks } from '../../src/venue.js';

const check = (ok, what) => { if (!ok) throw new Error(`FAILED: ${what}`); };
const near = (a, b, e = 0.01) => Math.abs(a - b) < e;

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`(async () => JSON.stringify(await (${e})))()`) ?? 'null');
  const settle = () => page.wait(150);
  await page.waitFor('!!window.game?.floorTest', 30000);
  const KEY = new URL(process.argv[2]).searchParams.get('venue') ?? 'mondroom';
  const V = venueMarks(KEY);
  const gap = Math.hypot(V.blue[0] - V.red[0], V.blue[1] - V.red[1]);

  await ev('game.floorTest()');
  await settle();
  let f = await json('game.floorInfo()');
  check(f.running && f.step === 'red' && f.role === 'venue', `at Happitat: straight to the red tape: ${JSON.stringify(f)}`);
  // the real tape, somewhere in the headset's own space: red at (1, -1), blue gap m away at a slant
  const R = [1, -1], B = [1 + gap * 0.6, -1 - gap * 0.8];
  await ev(`__fp.low = [${R[0]}, 0.03, ${R[1]}]; __fp.trig = true`);
  await settle();
  f = await json('game.floorInfo()');
  check(f.step === 'blue' && near(f.y, 0.03) && f.red && near(f.red[0], R[0]), `red touched, the floor at its height: ${JSON.stringify(f)}`);
  await page.shot('venue-1-red');
  await ev(`__fp.low = [${B[0]}, 0.03, ${B[1]}]; __fp.trig = true`);
  await settle();
  await ev('__fp.low = null');
  f = await json('game.floorInfo()');
  check(!f.running && f.layoutId === `venue-${KEY}`, `blue touched: placed: ${JSON.stringify(f)}`);
  const r = await json(`game.floorRig({ p: ${JSON.stringify(f.p)}, th: ${f.th}, y: ${f.y} })`);
  const c = Math.cos(r.yaw), s = Math.sin(r.yaw);
  const g = (h) => [h[0] * c + h[1] * s + r.x, -h[0] * s + h[1] * c + r.z];
  const gr = g(R), gb = g(B);
  check(near(gr[0], V.red[0]) && near(gr[1], V.red[1]), `the red tape is the venue's red mark in the game: ${gr} vs ${V.red}`);
  check(near(gb[0], V.blue[0]) && near(gb[1], V.blue[1]), `the blue tape is the venue's blue mark: ${gb} vs ${V.blue}`);
  check(near(r.y, -0.03), `the floor at the tape's height: rig y ${r.y}`);
  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${JSON.stringify(errs)}`);
  page.log('venue ok');
}
