// Boarding by hand, offline, with simulated controllers (window.game.hand drives the same code as MR):
// the two boarding passes in the seat mix-up taken out of the passengers' hands and held up to read; the oversized bag
// (tagged with the trigger) does not lift in one hand, comes up in both arms, set down in the aisle it is back where it
// was, carried to the ground staff at L1 and let go there it is handed over.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/offline-boarding-hands.cdp.mjs
// Throws (exit code 1) on any wrong result or page error.
const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };
const rowZ = (row) => -2.8 + (row - 1) * 0.8;

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  const hand = (side, h) => json(`game.hand("${side}", ${h === null ? 'null' : JSON.stringify(h)})`);
  const hide = () => ev('document.querySelectorAll("#card, #alarm").forEach(e => e.hidden = true)');
  const jumpTo = (t) => ev(`(() => { const s = game.client.session; s.skipped += Math.max(0, ${t} - s.flight.t); s.tick(Date.now()); return s.flight.t; })()`);
  const take = async (side, pos) => { await hand(side, { pos, grip: false }); await page.wait(80); await hand(side, { pos, grip: true }); await page.wait(150); };
  const skip = async () => {
    const before = await ev('game.state.flight?.phase?.id');
    await json('game.send({ t: "skip" })');
    await page.waitFor(`game.state.phase !== "flight" || game.state.flight.phase.id !== "${before}"`, 3000);
  };

  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('(() => { const s = game.client.session; s.fixedSeed = 17; s.join("d1", "R1 idle", "R1"); s.join("d2", "L2 idle", "L2"); s.join("d3", "R2 idle", "R2"); })()');
  await page.wait(300);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  const T = await json('game.client.session.flight.phaseStart');
  const fw = await json('(() => { const w = game.client.session.flight.world; return { mixup: w.mixup, bag: w.bag }; })()');
  while ((await ev('game.state.flight.phase.id')) !== 'boarding') await skip();
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 6000);

  // ---------------------------------------------------------------- the seat mix-up: read both passes
  const X = fw.mixup.seat;
  await jumpTo(T.boarding + fw.mixup.at + 0.5);
  await page.waitFor(`game.state.flight.world.boarding.mixup && game.interactables.includes("pass:stand:${X}")`, 3000);
  await ev(`game.teleport(0, ${rowZ(Number(X.slice(0, -1))) - 1.0}, Math.PI); game.look(Math.PI, -0.3)`);
  await page.wait(200);
  for (const side of ['sit', 'stand']) {
    const id = `pass:${side}:${X}`;
    const at = await json(`game.itemNow("${id}")`);
    await take('right', at);
    check((await json('game.hands()')).right === id, `the hand takes the ${side} pass out of their hand`);
    await ev(`game.teleport(0.25, ${rowZ(Number(X.slice(0, -1))) - 1.5}, Math.PI); game.look(Math.PI, -0.3)`); // (a step back from the one standing in the aisle)
    await hand('right', { head: [0, -0.04, -0.3], grip: true });
    await page.wait(300);
    check(!(await ev(`game.state.flight.world.boarding.mixup.checked.${side}`)), `${side}: a glance is not a read`);
    if (side === 'sit') { await hide(); await page.shot('boarding-1-pass'); }
    await page.waitFor(`game.state.flight.world.boarding.mixup.checked.${side}`, 2000);
    await page.wait(200);
    check((await json('game.hands()')).right === null, `${side}: read, the pass goes back to its passenger`);
    await hand('right', null);
  }
  check((await json('game.state.flight.world.boarding.mixup.wrong')) === fw.mixup.wrong, 'both read: the room knows who is in the wrong seat');

  // ---------------------------------------------------------------- the oversized bag: tagged, then both arms
  await jumpTo(T.boarding + fw.bag.at + 0.5);
  await page.waitFor('game.state.flight.world.boarding.bag && game.interactables.includes("bag")', 3000);
  await ev('game.clickOn("bag")'); // the tag goes on with the trigger
  await page.waitFor('game.state.flight.world.boarding.bag.state === "tagged"', 2000);
  const bag = await json('game.itemNow("bag")');
  await ev(`game.teleport(0, ${bag[2] - 0.9}, Math.PI); game.look(Math.PI, -0.5)`);
  await page.wait(200);
  let L = [bag[0] - 0.2, bag[1], bag[2]], R = [bag[0] + 0.2, bag[1], bag[2]];
  await take('right', R);
  check((await json('game.bagHands()'))?.hands === 1, 'one hand on the bag');
  await hand('right', { pos: [R[0], R[1] + 0.3, R[2]], grip: true });
  await page.wait(120);
  check(Math.abs((await json('game.itemNow("bag")'))[1] - bag[1]) < 0.01, 'one hand: too heavy, it stays down');
  await hand('right', { pos: R, grip: true });
  await take('left', L);
  check((await json('game.bagHands()'))?.hands === 2, 'both hands on the bag');
  const lift = async (dx, dy, dz) => {
    L = [L[0] + dx, L[1] + dy, L[2] + dz]; R = [R[0] + dx, R[1] + dy, R[2] + dz];
    await hand('left', { pos: L, grip: true }); await hand('right', { pos: R, grip: true });
    await page.wait(60);
  };
  await lift(0, 0.4, 0);
  check(Math.abs((await json('game.itemNow("bag")'))[1] - (bag[1] + 0.4)) < 0.02, 'in both arms it comes up');
  await hide();
  await page.shot('boarding-2-bag-lifted');
  // set down in the aisle: back where it was
  await hand('left', { pos: L, grip: false }); await page.wait(150);
  check((await json('game.bagHands()'))?.hands === 0, 'one arm off: it goes down');
  check(Math.hypot(...(await json('game.itemNow("bag")')).map((v, i) => v - bag[i])) < 0.01, 'back in the aisle');
  await hand('right', { pos: R, grip: false }); await page.wait(100);

  // up again and to the ground staff at L1
  L = [bag[0] - 0.2, bag[1], bag[2]]; R = [bag[0] + 0.2, bag[1], bag[2]];
  await take('left', L); await take('right', R);
  await lift(0, 0.4, 0);
  const spot = await json('game.itemNow("bag:door")');
  const steps = 10;
  for (let i = 0; i < steps; i++) {
    await lift((spot[0] - bag[0]) / steps, 0, (spot[2] - bag[2]) / steps);
    const at = await json('game.itemNow("bag")');
    await ev(`game.teleport(${at[0] * 0.5}, ${at[2] + 0.8}, 0)`);
  }
  check(!(await ev('game.state.flight.world.boarding.bag.state === "gone"')), 'carried there: not handed over until I let go');
  await hand('left', { pos: L, grip: false });
  await page.waitFor('game.state.flight.world.boarding.bag.state === "gone"', 2000);
  await hand('right', { pos: R, grip: false });
  await page.wait(150);
  check((await ev('game.hold')) === null, 'handed over: my arms are empty');
  await hand('left', null); await hand('right', null);

  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${errs.join(' | ')}`);
  page.log('OFFLINE BOARDING BY HAND TEST PASSED');
}
