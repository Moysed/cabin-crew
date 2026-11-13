// Close-up pictures of a passenger face: the mouth shut at rest, open in an oval when talking, and while answering.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/pax-face.cdp.mjs
export default async function (page) {
  const ev = (expr) => page.eval(expr);
  const json = async (expr) => JSON.parse(await ev(`JSON.stringify(${expr})`) ?? 'null');
  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  for (let i = 0; i < 5; i++) { await ev('game.send({ t: "skip" })'); await page.wait(150); }
  const talkable = await json('game.interactables.filter(id => id.startsWith("talk:"))');
  const id = talkable.find((t) => /^talk:[2-9]C$/.test(t)) ?? talkable[0];
  const [fx, , fz] = await json(`game.item("${id}").pos`);
  const dist = 1.1, face = 1.16;
  const frame = async () => {
    await ev(`game.teleport(0.05, ${fz - dist}, Math.PI); document.querySelector("#hud").style.opacity = 0; (document.querySelector("#alarm") || {}).hidden = true`);
    const dx = fx - 0.05;
    await ev(`game.look(Math.PI + ${Math.sign(dx)} * Math.atan(${Math.abs(dx)} / ${dist}), -Math.atan((1.6 - ${face}) / ${dist})); game.zoom(11)`);
  };
  await frame();
  await ev('game.paxForce(6)'); // just sitting: mouth shut
  await page.wait(1800);
  await page.shot('face-1-rest');
  await ev('game.paxForce(4)'); // chatting
  for (let i = 0; i < 3; i++) { await page.wait(160 + i * 90); await page.shot(`face-2-talk-${i}`); }
  await ev('game.paxForce(0)');
  await ev(`game.clickOn("${id}")`);
  await ev('game.call({ q: "trip" })');
  await frame();
  for (let i = 0; i < 2; i++) { await page.wait(220 + i * 130); await page.shot(`face-3-answer-${i}`); }
  await page.wait(3200); // done answering, still looking at me
  await page.shot('face-4-after');
  await ev('game.zoom()');
  const e = await json('window.__errors');
  if (e?.length) throw new Error('page errors: ' + e.join(' | '));
  page.log('FACE SHOTS DONE', id);
}
