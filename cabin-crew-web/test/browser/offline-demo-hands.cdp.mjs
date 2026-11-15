// The safety demo by hand, offline, with a simulated controller (window.game.hand drives the same code as MR):
// each prop taken off the stand (life size in the hand), held low it does not count, held up in front of me while I
// face the passengers it does; let go, it is back on its peg.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/offline-demo-hands.cdp.mjs
// Throws (exit code 1) on any wrong result or page error.
const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };
const ORDER = ['belt', 'exits', 'mask', 'vest', 'card', 'devices'];

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  const hand = (side, h) => json(`game.hand("${side}", ${h === null ? 'null' : JSON.stringify(h)})`);
  const hide = () => ev('document.querySelectorAll("#card, #alarm").forEach(e => e.hidden = true)');
  const take = async (side, pos) => { await hand(side, { pos, grip: false }); await page.wait(80); await hand(side, { pos, grip: true }); await page.wait(150); };
  const skip = async () => {
    const before = await ev('game.state.flight?.phase?.id');
    await json('game.send({ t: "skip" })');
    await page.waitFor(`game.state.phase !== "flight" || game.state.flight.phase.id !== "${before}"`, 3000);
  };
  const done = () => json('game.state.flight.world.demo ?? []');

  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('(() => { const s = game.client.session; s.join("d1", "R1 idle", "R1"); s.join("d2", "L2 idle", "L2"); s.join("d3", "R2 idle", "R2"); })()');
  await page.wait(300);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  while ((await ev('game.state.flight.phase.id')) !== 'doors') await skip();
  await ev('(() => { const s = game.client.session; s.skipped += 31; s.tick(Date.now()); })()');
  await page.waitFor('game.state.flight.runs.some(r => r.id === "safety_demo")', 3000);
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 4000);

  for (const [i, id] of ORDER.entries()) {
    const item = `demo:${id}`;
    const home = await json(`game.itemNow("${item}")`);
    await ev(`game.teleport(0, ${home[2] + 0.7}, 0); game.look(0, -0.1)`); // facing the stand
    await page.wait(150);
    await take('right', home);
    check((await json('game.hands()')).right === item, `the hand takes the ${id} off the stand`);
    await ev('game.look(Math.PI, 0)'); // turned round to the passengers
    if (i === 0) {
      await hand('right', { head: [0.1, -0.75, -0.3], grip: true }); // held low, by my belt
      await page.wait(1700);
      check(!(await done()).includes(id) && !(await json('game.demoHands()'))[item].showing, `${id} held low: nobody can see it`);
    }
    await hand('right', { head: [0, -0.1, -0.45], grip: true });
    await page.wait(300);
    check((await json('game.demoHands()'))[item].showing, `${id} held up in front of me: showing`);
    if (id === 'vest') { await hide(); await page.wait(100); await page.shot('demo-1-vest'); }
    await page.waitFor(`(game.state.flight.world.demo ?? []).includes("${id}")`, 2500);
    await hand('right', { head: [0, -0.1, -0.45], grip: false });
    await page.wait(150);
    const back = await json(`game.itemNow("${item}")`);
    check(Math.hypot(back[0] - home[0], back[1] - home[1], back[2] - home[2]) < 0.005, `${id} goes back on its peg`);
    await hand('right', null);
  }
  check((await done()).length === ORDER.length, `all six shown: ${await done()}`);

  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${errs.join(' | ')}`);
  page.log('OFFLINE SAFETY DEMO BY HAND TEST PASSED');
}
