// The drinks service by hand, offline, with simulated controllers (window.game.hand drives the same code as MR):
// one hand on the cart's push handle takes it but does not move it; two hands push it up the aisle; letting go of
// both parks it. The brake pedal is pressed down. The cup is taken off the cart in one hand, the drink in the other is
// tipped over it and it fills; the cup brought to the passenger who ordered it is taken (the order is served).
// Then a call bell: answered, a blanket taken out of the rear locker and handed to the passenger who asked for it.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en&venue=happitat" test/browser/offline-service-hands.cdp.mjs   (the whole cabin: its seeds are pinned to 8 rows; Mond's room plays 4)
// Throws (exit code 1) on any wrong result or page error.
const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };
const rowZ = (row) => -2.8 + (row - 1) * 0.8;

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  const hand = (side, h) => json(`game.hand("${side}", ${h === null ? 'null' : JSON.stringify(h)})`);
  const hide = () => ev('document.querySelectorAll("#card, #alarm").forEach(e => e.hidden = true)');
  const skip = async () => {
    const before = await ev('game.state.flight?.phase?.id');
    await json('game.send({ t: "skip" })');
    await page.waitFor(`game.state.phase !== "flight" || game.state.flight.phase.id !== "${before}"`, 3000);
  };
  const jumpTo = (t) => ev(`(() => { const s = game.client.session; s.skipped += Math.max(0, ${t} - s.flight.t); s.tick(Date.now()); return s.flight.t; })()`);
  const take = async (side, pos) => { await hand(side, { pos, grip: false }); await page.wait(80); await hand(side, { pos, grip: true }); await page.wait(150); };
  const svc = () => json('game.service()');

  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('(() => { const s = game.client.session; s.fixedSeed = 17; s.join("d1", "R1 idle", "R1"); s.join("d2", "L2 idle", "L2"); s.join("d3", "R2 idle", "R2"); })()');
  await page.wait(300);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  const T = await json('game.client.session.flight.phaseStart');
  while ((await ev('game.state.flight.phase.id')) !== 'cruise') await skip();
  await ev('(() => { for (const n of Object.values(game.client.session.npc ?? {})) { n.todo = { key: "test-frozen" }; n.busyUntil = 1e12; } })()');
  await jumpTo(T.cruise + 10.5);
  await page.waitFor('game.state.flight.world.service && game.passengers().labels', 3000);
  await json('game.prepAll()'); // (the cart made in the galley: offline-prep-hands does that by hand)
  await page.waitFor('game.state.flight.world.service.prep.meals', 2000);
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 4000);
  const orders = await json('game.state.flight.world.service.orders');
  const o = orders.find((x) => x.drink === 'juice') ?? orders[0];
  const row = Number(o.seat.slice(0, -1));
  page.log(`serving ${o.drink} to ${o.seat}`);

  // ---------------------------------------------------------------- the cart: one hand takes it, two push it
  let cart = await json('game.cart');
  await ev(`game.teleport(${cart.x}, ${cart.z - 0.9}, Math.PI); game.look(Math.PI, -0.4)`);
  await page.wait(200);
  const handleZ = cart.z - 0.4;
  let L = [cart.x - 0.09, 0.99, handleZ], R = [cart.x + 0.09, 0.99, handleZ];
  await take('left', L);
  check((await json('game.hands()')).left === 'cart', 'the left hand takes the push handle');
  check((await json('game.cart')).pushing, 'a hand on the handle: the cart is mine');
  await hand('left', { pos: [L[0], L[1], L[2] + 0.3], grip: true });
  await page.wait(150);
  check(Math.abs((await json('game.cart')).z - cart.z) < 0.02, 'one hand: the cart does not move');
  await hand('left', { pos: L, grip: true });
  await take('right', R);
  check((await json('game.hands()')).right === 'cart' && (await svc()).onCart, 'both hands on the handle');
  // straight up toward the rows first: it stops against the first row (it is not in the aisle yet)
  const push = async (dx, dz, n) => {
    for (let i = 1; i <= n; i++) {
      L = [L[0] + dx / n, L[1], L[2] + dz / n]; R = [R[0] + dx / n, R[1], R[2] + dz / n];
      await hand('left', { pos: L, grip: true });
      await hand('right', { pos: R, grip: true });
      const c = await json('game.cart');
      await ev(`game.teleport(${c.x}, ${c.z - 0.9}, Math.PI)`);
      await page.wait(40);
    }
    await page.wait(120);
    return json('game.cart');
  };
  const stop = rowZ(1) - 0.45 - 0.36; // the cart's middle when its nose touches the first row
  let now = await push(0, stop - cart.z + 0.2, 6); // (the hands go 20 cm further: they push against it)
  check(Math.abs(now.z - stop) < 0.03 && Math.abs(now.x - cart.x) < 0.02, `beside the rows it stops at the first row: ${JSON.stringify(now)} (stop ${stop})`);
  now = await push(0, -0.3, 3); // back off a little
  now = await push(-cart.x, 0, 8);
  check(Math.abs(now.x) < 0.05, `steered into the aisle: ${JSON.stringify(now)}`);
  const goal = rowZ(row) - 0.9; // the cart stops a row ahead of the passenger
  now = await push(0, goal - now.z, Math.max(1, Math.ceil((goal - now.z) / 0.1)));
  check(Math.abs(now.z - goal) < 0.12 && Math.abs(now.x) < 0.05, `two hands pushed it up the aisle: ${JSON.stringify(now)} (to ${goal})`);
  await hide();
  await page.shot('service-1-push');
  await hand('left', { pos: L, grip: false });
  await hand('right', { pos: R, grip: false });
  await page.wait(150);
  check(!(await json('game.cart')).pushing, 'both hands off: parked');
  await hand('left', null); await hand('right', null);
  cart = await json('game.cart');

  // ---------------------------------------------------------------- the brake pedal, pressed down
  const pedal = await json('game.itemNow("cart:brake")');
  await take('right', pedal);
  check((await json('game.hands()')).right === 'cart:brake', 'the hand is on the brake pedal');
  await hand('right', { pos: [pedal[0], pedal[1] - 0.04, pedal[2]], grip: true });
  await page.wait(100);
  check((await svc()).pedal >= 0.03, `the pedal goes down: ${(await svc()).pedal}`);
  await hand('right', { pos: [pedal[0], pedal[1] - 0.04, pedal[2]], grip: false });
  await page.wait(100);
  await hand('right', null);

  // ---------------------------------------------------------------- a cup in one hand, the drink tipped over it
  await ev(`game.teleport(${cart.x}, ${cart.z + 0.75}, 0); game.look(0, -0.5)`);
  await page.wait(200);
  const cupAt = await json('game.itemNow("cart:cup")');
  await take('left', cupAt);
  check((await svc()).cup?.held === 'left', 'the left hand takes the cup');
  const drinkAt = await json(`game.itemNow("cart:${o.drink}")`);
  await take('right', drinkAt);
  check((await json('game.hands()')).right === `cart:${o.drink}`, `the right hand takes the ${o.drink}`);
  const C = [cart.x + 0.05, 1.05, cart.z + 0.45];
  await hand('left', { pos: C, grip: true });
  const P = [C[0], C[1] + 0.3, C[2]];
  await hand('right', { pos: P, grip: true });
  await page.wait(80);
  let q = await json(`game.aimHand("right", [${P[0]}, ${P[1] - 1}, ${P[2]}], [0, 1, 0])`);
  await hand('right', { pos: P, quat: q, grip: true });
  await page.wait(300);
  await hide();
  await page.shot('service-2-pour');
  await page.waitFor(`game.service().cup?.drink === "${o.drink}"`, 2000);
  await hand('right', { pos: P, quat: q, grip: false });
  await page.wait(150);
  await hand('right', null);

  // ---------------------------------------------------------------- the cup to the passenger
  const pax = await json(`game.itemNow("pax:${o.seat}")`);
  check(pax, `the passenger at ${o.seat} is there`);
  await ev(`game.teleport(0, ${rowZ(row) + 0.4}, ${pax[0] < 0 ? 0.9 : -0.9}); game.look(${pax[0] < 0 ? 0.9 : -0.9}, -0.4)`);
  await page.wait(200);
  for (const k of [0.15, 0.4, 0.7, 1]) {
    await hand('left', { pos: [pax[0] * k, 0.95, pax[2]], grip: true });
    await page.wait(120);
  }
  await page.waitFor(`game.state.flight.world.service.orders.find(x => x.seat === "${o.seat}").served`, 2000);
  await page.wait(150);
  check((await json('game.hands()')).left === null, 'they took the cup: my hand is empty');
  check((await svc()).cup?.drink === null, 'and the cup on the cart is empty again');
  check((await ev('game.hold')) === null, 'nothing held');
  await hide();
  await page.shot('service-3-served');
  await hand('left', null);

  // ---------------------------------------------------------------- a call bell: a blanket for 1F (seed 17: at cruise + 63 s)
  await jumpTo(T.cruise + 63.5);
  await page.waitFor('(game.state.flight.world.calls ?? []).some(c => c.seat === "1F" && c.state === "ringing")', 3000);
  const f1 = await json('game.itemNow("pax:1F")');
  await ev(`game.teleport(0, ${rowZ(1) + 0.4}, -0.9); game.look(-0.9, -0.3)`);
  await page.wait(150);
  await ev('game.clickOn("pax:1F")'); // answered: what do they need?
  await page.waitFor('game.state.flight.world.calls.find(c => c.seat === "1F").state === "answered"', 2000);
  const need = await ev('game.state.flight.world.calls.find(c => c.seat === "1F").need');
  check(need === 'blanket', `1F asks for a blanket: ${need}`);
  const blanket = await json('game.itemNow("locker:blanket")');
  await ev(`game.teleport(${blanket[0]}, ${blanket[2] - 0.7}, Math.PI); game.look(Math.PI, -0.4)`);
  await page.wait(150);
  await take('right', blanket);
  check((await json('game.hands()')).right === 'locker:blanket', 'the right hand takes a blanket out of the locker');
  await ev(`game.teleport(0, ${rowZ(1) + 0.4}, -0.9); game.look(-0.9, -0.4)`);
  await page.wait(150);
  for (const k of [0.15, 0.4, 0.7, 1]) {
    await hand('right', { pos: [f1[0] * k, 0.95, f1[2]], grip: true });
    await page.wait(120);
  }
  await page.waitFor('!(game.state.flight.world.calls ?? []).some(c => c.seat === "1F")', 2000); // done: the call is over
  await page.wait(150);
  check((await json('game.hands()')).right === null, 'they took the blanket: my hand is empty');
  check((await ev('game.hold')) === null, 'nothing held');
  await hand('right', null);

  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${errs.join(' | ')}`);
  page.log('OFFLINE SERVICE BY HAND TEST PASSED');
}
