// The safety demo by hand, offline, with a simulated controller (window.game.hand drives the same code as MR):
// each prop taken off the stand (life size in the hand), held low it does not count, held up in front of me while I
// face the passengers it does; put back at the peg it hangs there again. The belt is two halves, one in each hand:
// clicked in, pulled tight and opened again where the passengers see it. The exits are pointed out with an empty hand,
// arm out: the doors at the front, the wing exits, the doors at the back, the floor lights.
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
  /** Bring a held thing to its place (the hand moved so the thing lands right there) and open the hand. */
  const putBack = async (side, id, home) => {
    await hand(side, { pos: home, grip: true }); await page.wait(80);
    const now = await json(`game.itemNow("${id}")`);
    const p = home.map((v, i) => 2 * v - now[i]);
    await hand(side, { pos: p, grip: true }); await page.wait(80);
    await hand(side, { pos: p, grip: false }); await page.wait(150);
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

  // ---- the belt: tongue end in the right hand, buckle end in the left
  {
    const L = 'demo:belt', R = 'demo:belt:r';
    const homeL = await json(`game.itemNow("${L}")`), homeR = await json(`game.itemNow("${R}")`);
    await ev(`game.teleport(0, ${homeL[2] + 0.7}, 0); game.look(0, -0.1)`);
    await page.wait(150);
    await take('right', await json(`game.itemMid("${L}")`));
    await take('left', await json(`game.itemMid("${R}")`));
    let h = await json('game.hands()');
    check(h.right === L && h.left === R, `one half in each hand: ${JSON.stringify(h)}`);
    await ev('game.look(Math.PI, 0)'); // turned round to the passengers
    const lh = [-0.15, -0.2, -0.4], rh = [0.15, -0.2, -0.4];
    // wrists turned so the belt goes across in front of me (the way the crew hold it up)
    const q = await json('(() => { const c = game.three.camera, Q = c.quaternion.constructor; return c.getWorldQuaternion(new Q()).multiply(new Q().setFromAxisAngle({ x: 0, y: 1, z: 0 }, Math.PI / 2)).toArray(); })()');
    await hand('right', { head: rh, quat: q, grip: true }); await hand('left', { head: lh, quat: q, grip: true });
    await page.wait(150);
    const b0 = await json('game.beltHands()');
    check(b0.step === 'open' && b0.tip && b0.slot, `held apart: open ${JSON.stringify(b0)}`);
    // the buckle hand brings the slot onto the tongue's tip
    const lw = await json('game.three.camera.localToWorld(new game.three.camera.position.constructor(...' + JSON.stringify(lh) + ')).toArray()');
    const lp = lw.map((v, k) => v + b0.tip[k] - b0.slot[k]);
    await hand('left', { pos: lp, quat: q, grip: true });
    await page.wait(150);
    const b1 = await json('game.beltHands()');
    check(b1.step === 'in', `the tongue in the buckle: it clicks in ${JSON.stringify(b1)}`);
    await hide(); await page.wait(100); await page.shot('demo-0-belt-in');
    // pulled tight: the hands apart
    const rw = await json('game.three.camera.localToWorld(new game.three.camera.position.constructor(...' + JSON.stringify(rh) + ')).toArray()');
    const away = lp.map((v, k) => v - rw[k]), n = Math.hypot(...away);
    const lp2 = lp.map((v, k) => v + (away[k] / n) * 0.13);
    await hand('left', { pos: lp2, quat: q, grip: true });
    await page.wait(150);
    check((await json('game.beltHands()')).step === 'tight', 'the hands pulled apart: tight');
    check(!(await done()).includes('belt'), 'not shown yet: it has to be opened again');
    // the flap lifted: open
    await hand('left', { pos: [lp2[0], lp2[1] + 0.09, lp2[2]], quat: q, grip: true });
    await page.wait(150);
    const b3 = await json('game.beltHands()');
    check(b3.step === 'open' && b3.done.join() === 'in,tight,opened', `the flap lifted: open again ${JSON.stringify(b3)}`);
    await page.waitFor('(game.state.flight.world.demo ?? []).includes("belt")', 2500);
    // both halves back on the stand
    await ev(`game.teleport(0, ${homeL[2] + 0.7}, 0); game.look(0, -0.1)`);
    await putBack('right', L, homeL);
    await putBack('left', R, homeR);
    const backL = await json(`game.itemNow("${L}")`), backR = await json(`game.itemNow("${R}")`);
    check(Math.hypot(...backL.map((v, k) => v - homeL[k])) < 0.005 && Math.hypot(...backR.map((v, k) => v - homeR[k])) < 0.005, 'both halves back on the stand');
    await hand('right', null); await hand('left', null);
  }

  // ---- the exits: pointed out, not the card taken
  {
    const card = await json('game.itemNow("demo:exits")');
    await ev(`game.teleport(0, ${card[2] + 0.7}, 0); game.look(0, -0.1)`);
    await page.wait(150);
    await take('right', card);
    check((await json('game.hands()')).right === null, 'the exits card is not taken in the hand');
    await hand('right', null);
    await ev('game.look(Math.PI, 0)'); // facing the passengers
    /** An empty hand at this spot by my head, pointing at a point of the cabin. */
    const pointAt = (side, off, at) => json(`(() => {
      const c = game.three.camera, V = c.position.constructor, Q = c.quaternion.constructor;
      const p = c.localToWorld(new V(...${JSON.stringify(off)}));
      const t = game.three.cabin.localToWorld(new V(...${JSON.stringify(at)}));
      const q = new Q().setFromUnitVectors(new V(0, 0, -1), t.sub(p).normalize());
      return game.hand("${side}", { pos: p.toArray(), quat: q.toArray(), grip: false });
    })()`);
    const ex = () => json('game.exitsHands()');
    // the arm tucked in: pointing at the front doors does not count
    await pointAt('left', [-0.1, -0.3, -0.15], [-1.8, 1.0, -4.2]);
    await page.wait(700);
    check(!(await ex()).done.length, `the arm tucked in: nothing shown ${JSON.stringify(await ex())}`);
    const headZ = await json('game.three.cabin.worldToLocal(game.three.camera.getWorldPosition(new game.three.camera.position.constructor())).z');
    const steps = [
      ['front', 'left', [-0.45, -0.1, 0.05], [-1.8, 1.0, -4.2]], // behind me, over my shoulder
      ['wings', 'right', [0.45, -0.1, -0.2], [1.95, 1.12, 0.4]],
      ['rear', 'right', [0.3, -0.1, -0.45], [1.8, 1.0, 4.55]],
      ['floor', 'left', [-0.2, -0.5, -0.35], [0, 0, headZ + 2.5]],
    ];
    for (const [g, side, off, at] of steps) {
      await pointAt(side, off, at);
      await page.wait(650);
      check((await ex()).done.includes(g), `pointing at the ${g}: shown ${JSON.stringify(await ex())}`);
      await hand(side, null);
    }
    await page.waitFor('(game.state.flight.world.demo ?? []).includes("exits")', 2500);
    await hand('left', null); await hand('right', null);
  }

  for (const id of ORDER) {
    if (id === 'belt' || id === 'exits') continue;
    const item = `demo:${id}`;
    const home = await json(`game.itemNow("${item}")`);
    await ev(`game.teleport(0, ${home[2] + 0.7}, 0); game.look(0, -0.1)`); // facing the stand
    await page.wait(150);
    await take('right', home);
    check((await json('game.hands()')).right === item, `the hand takes the ${id} off the stand`);
    await ev('game.look(Math.PI, 0)'); // turned round to the passengers
    if (id === 'mask') {
      await hand('right', { head: [0.1, -0.75, -0.3], grip: true }); // held low, by my belt
      await page.wait(1700);
      check(!(await done()).includes(id) && !(await json('game.demoHands()'))[item].showing, `${id} held low: nobody can see it`);
    }
    await hand('right', { head: [0, -0.1, -0.45], grip: true });
    await page.wait(300);
    check((await json('game.demoHands()'))[item].showing, `${id} held up in front of me: showing`);
    if (id === 'vest') { await hide(); await page.wait(100); await page.shot('demo-1-vest'); }
    await page.waitFor(`(game.state.flight.world.demo ?? []).includes("${id}")`, 2500);
    await ev(`game.teleport(0, ${home[2] + 0.7}, 0); game.look(0, -0.1)`);
    await putBack('right', item, home);
    const back = await json(`game.itemNow("${item}")`);
    check(Math.hypot(back[0] - home[0], back[1] - home[1], back[2] - home[2]) < 0.005, `${id} goes back on its peg`);
    await hand('right', null);
  }
  check((await done()).length === ORDER.length, `all six shown: ${await done()}`);

  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${errs.join(' | ')}`);
  page.log('OFFLINE SAFETY DEMO BY HAND TEST PASSED');
}
