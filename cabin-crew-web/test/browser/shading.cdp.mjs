// Quick pictures of how the models are shaded (toon by default, ?look=flat, ?outline=0), with the draw cost of the first view.
//   node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/shading.cdp.mjs   (TAG=name for the file names, CDP_GPU=1 for the real GPU)
const tag = process.env.TAG || 'toon';
export default async function (page) {
  const ev = (expr) => page.eval(expr);
  const json = async (expr) => JSON.parse(await ev(`JSON.stringify(${expr})`) ?? 'null');
  const view = async (x, z, yaw, pitch, wait = 900) => {
    await ev(`game.teleport(${x}, ${z}, ${yaw}); game.look(${yaw}, ${pitch}); (document.querySelector("#alarm") || {}).hidden = true`);
    await page.wait(wait);
  };
  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  await ev('game.send({ t: "skip" })');
  await page.wait(500);
  await view(-1.2, -4.0, Math.PI, -0.1, 1500);
  page.log(tag, JSON.stringify(await json('({ shading: game.shading, calls: game.drawCalls(), tris: game.triangles() })')));
  await page.shot(`${tag}-1-aisle`);
  await view(-0.45, -2.75, 0.68, -0.25);
  await page.shot(`${tag}-2-l1`);
  await view(0.9, -3.3, 0.45, -0.3);
  await page.shot(`${tag}-3-galley`);
  await view(0, -0.6, 0, -0.25);
  await page.shot(`${tag}-4-fwd`);
  const e = await json('window.__errors');
  if (e?.length) throw new Error('page errors: ' + e.join(' | '));
}
