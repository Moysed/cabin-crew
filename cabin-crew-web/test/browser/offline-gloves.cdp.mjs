// Your hands on the controllers (controller-hands.js), on a PC: pretend controllers in front of the camera. The glove
// must load, sit at each controller and curl: open, the trigger (index), the grip (the other three) and a thumb on A.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/offline-gloves.cdp.mjs
// (Woodshop has the same test: its own copy.)
const check = (ok, what) => { if (!ok) throw new Error(`FAILED: ${what}`); };

export default async function (page) {
  const json = async (e) => JSON.parse(await page.eval(`(async () => JSON.stringify(await (${e})))()`) ?? 'null');
  await page.waitFor('!!window.game?.gloveTest', 30000);
  let g = await json('game.gloveTest([0, 0, 0])');
  check(g.right?.visible && g.left?.visible, `both gloves drawn: ${JSON.stringify(g)}`);
  check(g.right.bones === 15 && g.left.bones === 15, `15 finger bones each: ${g.right.bones} ${g.left.bones}`);
  await page.wait(200);
  await page.shot('gloves-1-open');
  g = await json('game.gloveTest([1, 0, 0])');
  check(g.right.curls[0] === 1 && g.right.curls[1] === 0, `the trigger curls the index: ${JSON.stringify(g.right.curls)}`);
  await page.wait(200);
  await page.shot('gloves-2-trigger');
  g = await json('game.gloveTest([1, 1, 1])');
  check(g.right.curls[1] === 1 && g.right.curls[2] === 1, `the grip and the thumb: ${JSON.stringify(g.right.curls)}`);
  await page.wait(200);
  await page.shot('gloves-3-fist');
  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${JSON.stringify(errs)}`);
  page.log('gloves ok');
}
