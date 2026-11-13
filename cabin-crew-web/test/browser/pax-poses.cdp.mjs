// Pictures of each passenger activity forced on everyone (game.paxForce): phone or book, doze, window, talk, hand to face.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/pax-poses.cdp.mjs
export default async function (page) {
  const ev = (expr) => page.eval(expr);
  const json = async (expr) => JSON.parse(await ev(`JSON.stringify(${expr})`) ?? 'null');
  const view = async (x, z, yaw, pitch, wait = 700) => {
    await ev(`game.teleport(${x}, ${z}, ${yaw}); game.look(${yaw}, ${pitch}); (document.querySelector("#alarm") || {}).hidden = true; document.querySelector("#hud").style.opacity = 0`);
    await page.wait(wait);
  };
  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  await ev('game.send({ t: "skip" })');
  await page.wait(500);
  // stand far forward so nobody looks at me; zoom with a view from the aisle a few rows ahead, slightly side-on
  for (const [n, name] of [[1, 'use'], [2, 'doze'], [3, 'gaze'], [4, 'talk'], [5, 'rub']]) {
    await ev(`game.paxForce(${n})`);
    await view(0.05, -1.6, Math.PI + 0.35, -0.3, 2200);
    await page.shot(`pose-${name}`);
  }
  await ev('game.paxForce(0)');
  const e = await json('window.__errors');
  if (e?.length) throw new Error('page errors: ' + e.join(' | '));
  page.log('POSES DONE');
}
