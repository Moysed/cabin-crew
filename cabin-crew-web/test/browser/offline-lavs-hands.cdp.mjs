// Both lavatories by hand, offline, with simulated controllers: lav E's door (not a task) folds open when pushed and
// shuts when let go; with the door held open the other hand runs the tap and presses the flush. A PC click works too.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/offline-lavs-hands.cdp.mjs
// Throws (exit code 1) on any wrong result or page error.
const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  const hand = (side, h) => json(`game.hand("${side}", ${h === null ? 'null' : JSON.stringify(h)})`);
  const lavs = () => json('game.lavs()');
  const take = async (side, pos) => { await hand(side, { pos, grip: false }); await page.wait(80); await hand(side, { pos, grip: true }); await page.wait(120); };

  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  for (let i = 0; i < 6 && (await ev('game.state.flight.phase.id')) !== 'cruise'; i++) { await ev('game.send({ t: "skip" })'); await page.wait(300); }
  check((await ev('game.state.flight.phase.id')) === 'cruise', 'in the cruise');
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 4000);

  // ---------------------------------------------------------------- lav E: push the door in, it folds open
  const fold = await json('game.itemNow("lav2")');
  const h = [fold[0], 1.0, fold[2] + 0.06]; // its handle: a metre up on the fold; the door faces aft, in is -Z
  await ev(`game.teleport(${h[0] + 0.2}, ${h[2] + 0.9}, 0); game.look(0, -0.15); document.querySelector("#hud").style.opacity = 0`);
  await page.wait(250);
  check((await lavs()).E.door === 0, 'lav E is shut');
  await take('right', h);
  check((await json('game.hands()')).right === 'lav2', `the hand takes lav E's door: ${(await json('game.hands()')).right}`);
  for (const dz of [0.08, 0.16, 0.24]) { await hand('right', { pos: [h[0], h[1], h[2] - dz], grip: true }); await page.wait(60); }
  const open = (await lavs()).E.door;
  check(open > 0.2, `pushed in: lav E folds open: ${open}`);
  check(!(await ev('!!game.state.flight.world.secure?.lav')), 'lav E is not the checked lavatory');

  // ---------------------------------------------------------------- the other hand: the tap, then the flush
  const tap = await json('game.itemNow("tap:E")');
  await ev(`game.teleport(${h[0] - 0.35}, ${h[2] + 0.7}, 0.5); game.look(0.5, -0.45)`);
  await take('left', tap);
  check((await lavs()).E.tap === true, 'the tap runs');
  check((await json('game.hands()')).left === null, 'a tap is not held');
  await page.shot('lavs-1-tap');
  await hand('left', { pos: tap, grip: false }); await page.wait(80);
  const flush = await json('game.itemNow("flush:E")');
  await take('left', flush);
  check((await lavs()).E.flush === true, 'the flush swirls');
  await hand('left', null);
  await page.wait(3200);
  const after = await lavs();
  check(!after.E.tap && !after.E.flush, `the water stops by itself: ${JSON.stringify(after.E)}`);

  // ---------------------------------------------------------------- let go of the door: it folds shut
  await hand('right', { pos: [h[0], h[1], h[2] - 0.24], grip: false });
  await page.wait(800);
  check((await lavs()).E.door === 0, `let go: lav E folds shut: ${(await lavs()).E.door}`);

  // ---------------------------------------------------------------- PC: a click runs lav D's tap and opens lav E
  await json('game.clickOn("tap:D")');
  check((await lavs()).D.tap === true, 'a click runs lav D tap');
  await json('game.clickOn("lav2")');
  check((await lavs()).E.door > 0.2, 'a click opens lav E');
  await json('game.clickOn("lav2")');
  check((await lavs()).E.door === 0, 'a click shuts lav E');

  const e = await json('window.__errors');
  if (e?.length) fail('page errors: ' + e.join(' | '));
  page.log('OFFLINE LAVS BY HAND TEST PASSED');
}
