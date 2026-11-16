// The service from scratch by hand, offline, with simulated controllers: nothing is on the cart until the crew make it
// in the front galley. Serving before the cart is loaded is turned down. The coffee maker brews, the jug is tipped over
// the cart's coffee pot; a locker door opened and the drinks basket put on the cart; the meal carrier out of its locker,
// into an oven, the door shut until it is hot, then onto the cart; a hot meal handed to a passenger.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/offline-prep-hands.cdp.mjs
// Throws (exit code 1) on any wrong result or page error.
const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };
const rowZ = (row) => -2.8 + (row - 1) * 0.8;

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  const hand = (side, h) => json(`game.hand("${side}", ${h === null ? 'null' : JSON.stringify(h)})`);
  const hide = () => ev('document.querySelectorAll("#card, #alarm").forEach(e => e.hidden = true); document.querySelector("#hud").style.opacity = 0');
  const take = async (side, pos) => { await hand(side, { pos, grip: false }); await page.wait(80); await hand(side, { pos, grip: true }); await page.wait(150); };
  const prep = async () => (await json('game.prep()')).prep;
  const held = async (side = 'right') => (await json('game.hands()'))[side];
  const skip = async () => {
    const before = await ev('game.state.flight?.phase?.id');
    await json('game.send({ t: "skip" })');
    await page.waitFor(`game.state.phase !== "flight" || game.state.flight.phase.id !== "${before}"`, 3000);
  };
  const jumpTo = (t) => ev(`(() => { const s = game.client.session; s.skipped += Math.max(0, ${t} - s.flight.t); s.tick(Date.now()); return s.flight.t; })()`);
  /** Move a hand along a straight line in steps (carrying what it holds), then let go or not. */
  const carry = async (side, from, to, letGo = true, n = 8) => {
    for (let i = 1; i <= n; i++) { await hand(side, { pos: from.map((v, k) => v + ((to[k] - v) * i) / n), grip: true }); await page.wait(40); }
    if (letGo) { await hand(side, { pos: to, grip: false }); await page.wait(200); }
  };
  /** A galley part (oven door, locker door) opened or shut by hand along its own way. */
  const move = async (key, to) => {
    const from = await json(`game.part("${key}")`);
    const p0 = await json(`game.partGrip("${key}", ${from})`);
    await take('left', p0);
    check((await held('left')) === `part:${key}`, `the hand takes ${key}: ${await held('left')}`);
    for (let i = 1; i <= 12; i++) { await hand('left', { pos: await json(`game.partGrip("${key}", ${from + ((to - from) * i) / 12})`), grip: true }); await page.wait(35); }
    await hand('left', { pos: await json(`game.partGrip("${key}", ${to})`), grip: false }); await page.wait(120);
  };

  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('(() => { const s = game.client.session; s.fixedSeed = 17; s.join("d1", "R1 idle", "R1"); s.join("d2", "L2 idle", "L2"); s.join("d3", "R2 idle", "R2"); })()');
  await page.wait(300);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  const T = await json('game.client.session.flight.phaseStart');
  while ((await ev('game.state.flight.phase.id')) !== 'cruise') await skip();
  await ev('(() => { for (const n of Object.values(game.client.session.npc ?? {})) { n.todo = { key: "test-frozen" }; n.busyUntil = 1e12; } })()');
  await jumpTo(T.cruise + 10.5);
  await page.waitFor('game.state.flight.world.service?.prep', 3000);
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 4000);
  check(JSON.stringify(await prep()) === JSON.stringify({ brewed: false, pot: false, drinks: false, heated: false, meals: false }), 'the cart starts empty');
  const cart = await json('game.cart');
  await ev(`game.teleport(${cart.x - 0.6}, ${cart.z + 0.75}, 0.6); game.look(0.6, -0.45)`);
  await hide();
  await page.wait(250);

  const svc = await json('game.state.flight.world.service');
  check(svc.meals.length === 3, `three hot meals: ${JSON.stringify(svc.meals)}`);

  // ---------------------------------------------------------------- coffee: brew, then the jug tipped over the cart's pot
  await take('right', await json('game.itemNow("brew:F")'));
  check((await json('game.galleys()')).F.brewing, 'the coffee maker brews');
  await hand('right', null);
  await page.waitFor('game.state.flight.world.service.prep.brewed', 10000);
  const jug = await json('game.itemNow("gal:jug")');
  await take('right', jug);
  check((await held()) === 'gal:jug', `the hand takes the full jug: ${await held()}`);
  const pot = await json('game.itemNow("cart:coffee")');
  const over = [pot[0], pot[1] + 0.28, pot[2] - 0.04];
  await carry('right', jug, over, false);
  const a = 2.3, tip = [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];
  for (let i = 0; i < 16; i++) { await hand('right', { pos: over, quat: tip, grip: true }); await page.wait(100); }
  await page.waitFor('game.state.flight.world.service.prep.pot', 3000).catch(() => {});
  check((await prep()).pot, 'poured into the cart pot');
  await hand('right', { pos: over, grip: false }); await page.wait(200);
  await page.shot('prep-1-coffee');

  // ---------------------------------------------------------------- the drinks basket: locker door open, out, onto the cart
  await move('locker:F:2', 1);
  const pack = await json('game.itemNow("gal:pack")');
  await take('right', pack);
  check((await held()) === 'gal:pack', `the hand takes the drinks basket: ${await held()}`);
  const top = await json('game.cartTop()');
  await carry('right', pack, [top[0], top[1] + 0.12, top[2]]);
  await page.waitFor('game.state.flight.world.service.prep.drinks', 2000);
  check((await held()) === null, 'let go on the cart: the basket is loaded');

  // ---------------------------------------------------------------- the meals: oven open, carrier in, door shut, hot, onto the cart
  await move('oven:F:1', 1);
  await move('locker:F:1', 1);
  const box = await json('game.itemNow("gal:meals")');
  await take('right', box);
  check((await held()) === 'gal:meals', `the hand takes the meal carrier: ${await held()}`);
  const inOven = await json('game.ovenIn(1)');
  await carry('right', box, inOven);
  check((await json('game.prep()')).box === 'oven', `let go in the open oven: it stays in: ${JSON.stringify(await json('game.prep()'))}`);
  await page.shot('prep-2-in-oven');
  await page.wait(2500);
  check(!(await json('game.prep()')).hot, 'the door is open: it does not heat');
  await move('oven:F:1', 0);
  await page.waitFor('game.state.flight.world.service.prep.heated', 13000);
  await move('oven:F:1', 1);
  const hot = await json('game.itemNow("gal:meals")');
  await take('right', hot);
  check((await held()) === 'gal:meals', `the hand takes the hot carrier out: ${await held()}`);
  await carry('right', hot, [top[0], top[1] + 0.12, top[2]]);
  await page.waitFor('game.state.flight.world.service.prep.meals', 2000);
  await page.shot('prep-3-cart-loaded');

  // ---------------------------------------------------------------- a hot meal handed over (by click: the hand-over is the drinks' one)
  const seat = svc.meals[0].seat, row = Number(seat.slice(0, -1));
  await json('game.send({ t: "cart", do: "take" })');
  await json(`game.send({ t: "cart", do: "park", x: 0, z: ${rowZ(row) - 0.9} })`);
  await page.wait(200);
  await ev(`game.teleport(0, ${rowZ(row) - 0.3}, Math.PI)`);
  await page.wait(200);
  await json('game.clickOn("cart:meal")');
  check((await json('game.hold')) === 'meal', `holding a hot meal: ${await json('game.hold')}`);
  await json(`game.clickOn("pax:${seat}")`);
  await page.waitFor(`game.state.flight.world.service.meals.find(m => m.seat === "${seat}").served`, 2000);

  const e = await json('window.__errors');
  if (e?.length) fail('page errors: ' + e.join(' | '));
  page.log('OFFLINE PREP BY HAND TEST PASSED');
}
