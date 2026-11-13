// Pictures of the passengers coming alive: up close (they look at you), 1.7 s later (they moved), far, from the side.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/pax-life.cdp.mjs
export default async function (page) {
  const ev = (expr) => page.eval(expr);
  const json = async (expr) => JSON.parse(await ev(`JSON.stringify(${expr})`) ?? 'null');
  const view = async (x, z, yaw, pitch, wait = 900) => {
    await ev(`game.teleport(${x}, ${z}, ${yaw}); game.look(${yaw}, ${pitch}); (document.querySelector("#alarm") || {}).hidden = true; document.querySelector("#hud") && (document.querySelector("#hud").style.opacity = 0)`);
    await page.wait(wait);
  };
  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  await ev('game.send({ t: "skip" })');
  await page.wait(500);
  await view(0, -2.75, Math.PI, -0.12, 1500);
  await page.shot('pax-1-near');
  await page.wait(1700);
  await page.shot('pax-2-near-later');
  await view(0, 2.6, Math.PI, -0.05, 800); // far back, looking aft: they look away / wander
  await view(0, -4.2, Math.PI, -0.12, 1200);
  await page.shot('pax-3-far');
  await view(-0.15, 0.4, 0.5, -0.2, 1200);
  await page.shot('pax-4-side');
  const e = await json('window.__errors');
  if (e?.length) throw new Error('page errors: ' + e.join(' | '));
  page.log('PAX SHOTS DONE', JSON.stringify(await json('({ calls: game.drawCalls(), tris: game.triangles() })')));
}
