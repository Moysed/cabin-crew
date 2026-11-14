// Pictures of the people in the cabin (no checks): rows from the aisle, a row close up, from behind, the crew seat.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/people-look.cdp.mjs
export default async function (page) {
  const ev = (expr) => page.eval(expr);
  const json = async (expr) => JSON.parse(await ev(`JSON.stringify(${expr})`) ?? 'null');
  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  await ev('game.send({ t: "skip" })'); // boarding: people stand in the aisle
  await page.wait(600);
  const shot = async (name, x, z, yaw, pitch, fov = 70) => {
    await ev(`game.teleport(${x}, ${z}, ${yaw}); game.look(${yaw}, ${pitch}); game.zoom(${fov}); (document.querySelector("#alarm") || {}).hidden = true; document.querySelector("#hud").style.opacity = 0`);
    await page.wait(900);
    await page.shot(name);
  };
  const talk = async () => json('game.interactables.filter(id => id.startsWith("talk:"))');
  const seatZ = async (id) => (await json(`game.item("${id}").pos`))[2];
  await shot('people-1-boarding', 0, -1.4, Math.PI, -0.12);
  for (let i = 0; i < 4; i++) { await ev('game.send({ t: "skip" })'); await page.wait(150); } // cruise
  await ev('game.paxForce(6)');
  const ids = await talk();
  const z3 = await seatZ(ids.find((t) => /^talk:3/.test(t)) ?? ids[0]);
  await shot('people-2-aisle', 0, z3 - 2.2, Math.PI, -0.2, 60);
  await shot('people-3-row-left', 0.1, z3 - 0.55, Math.PI + 0.75, -0.3, 62);
  await shot('people-4-row-right', -0.1, z3 - 0.55, Math.PI - 0.75, -0.3, 62);
  await shot('people-5-behind', 0, z3 + 1.6, 0, -0.25, 60);
  await ev('game.paxForce(0)');
  await shot('people-6-alive', 0, z3 - 1.5, Math.PI, -0.22, 45);
  await ev('game.zoom()');
  const e = await json('window.__errors');
  if (e?.length) throw new Error('page errors: ' + e.join(' | '));
  page.log('PEOPLE SHOTS DONE');
}
