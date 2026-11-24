// The headset guide (guide-mr.js) on a PC with ?guide=1: an arrow over my next step, a toast in front, a burst where
// I did a step. Lobby (no step) -> pre-flight: the arrow stands over an equipment item that glows -> check it: a
// burst, and the arrow moves on.
//   node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en&guide=1" test/browser/offline-guide.cdp.mjs
// Throws (exit code 1) on any wrong result or page error.

const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const ev = (expr) => page.eval(expr);
  const json = async (expr) => JSON.parse(await ev(`JSON.stringify(${expr})`) ?? 'null');
  const errors = async () => { const e = await json('window.__errors'); if (e?.length) fail(`page errors: ${e.join(' | ')}`); };

  await page.waitFor('window.game?.state?.phase === "lobby"', 20000);
  await page.wait(300);
  let g = await json('game.guide()');
  check(g?.on === true, `the guide is on with ?guide=1: ${JSON.stringify(g)}`);
  check(g.step === null, 'no step in the lobby');

  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  const r = await json('game.send({ t: "skip" })');
  check(r?.ok, `skip ok: ${JSON.stringify(r)}`);
  await page.waitFor('game.state.flight.phase.id === "preflight"', 3000);
  await page.wait(1500); // (the fade on board)

  // the arrow stands over what glows for me
  g = await json('game.guide()');
  check(g.step?.key, `a step in pre-flight: ${JSON.stringify(g)}`);
  // (the green way's arrow shows the spot now, cabin/path-guide.js: the old amber one stays hidden)
  const pg = await json('game.pathGuide()');
  check(g.step.at && pg?.on && Math.hypot(pg.arrow[0] - g.step.at[0], pg.arrow[2] - g.step.at[2]) < 0.05, `the green arrow stands over the step: ${JSON.stringify({ step: g.step, pg })}`);
  const glowing = await json('game.glowing()');
  check(glowing.some((id) => id.startsWith('item:L1:')), `my equipment glows: ${glowing}`);
  page.log('step:', g.step.key, g.step.text, 'at', g.step.at.map((v) => v.toFixed(2)).join(','));
  await page.shot('01-arrow');

  // do it: a burst there, a toast in front, and the arrow moves on
  const first = g.step.key;
  const kit = await json('Object.keys(game.state.flight.world.equipment).filter(k => k.startsWith("L1:"))');
  await ev(`game.clickOn("item:${kit[0]}")`);
  await page.wait(80);
  g = await json('game.guide()');
  check((await ev('game.doneFx()')) > 0, `a tick where I checked it (cabin/done-fx.js): ${JSON.stringify(g)}`);
  check(g.toast?.visible, 'the toast floats in front');
  await page.shot('02-done');
  for (const id of kit.slice(1)) await ev(`game.clickOn("item:${id}")`);
  await page.wait(300);
  g = await json('game.guide()');
  check(g.step?.key !== first, `the step moved on: ${first} -> ${g.step?.key}`);
  page.log('next:', g.step?.key, g.step?.text, g.step?.at ? 'pointed' : 'words only');
  await page.shot('03-next');
  await errors();
}
