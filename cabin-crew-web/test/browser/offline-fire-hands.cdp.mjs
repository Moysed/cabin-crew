// The battery fire by hand, offline, with simulated controllers (window.game.hand drives the same code as MR):
// an extinguisher taken off the rack, a squeeze with the pin in does nothing, the pin pulled out with the other hand,
// a spray aimed away does nothing, a spray on the fire puts it out; the water bottle tipped over the device cools it;
// the fire bag brought down over it bags it. Each thing let go goes back where it came from.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/offline-fire-hands.cdp.mjs
// Throws (exit code 1) on any wrong result or page error.
const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  const hand = (side, h) => json(`game.hand("${side}", ${h === null ? 'null' : JSON.stringify(h)})`);
  const hide = () => ev('document.querySelectorAll("#card").forEach(e => e.hidden = true)');
  const skip = async () => {
    const before = await ev('game.state.flight?.phase?.id');
    await json('game.send({ t: "skip" })');
    await page.waitFor(`game.state.phase !== "flight" || game.state.flight.phase.id !== "${before}"`, 3000);
  };
  const take = async (side, pos) => { await hand(side, { pos, grip: false }); await page.wait(80); await hand(side, { pos, grip: true }); await page.wait(150); };
  const tool = async (id) => (await json('game.fireHands()'))[id] ?? null;
  const fireState = () => ev('game.state.flight.world.fire?.state');
  /** Bring a held thing to its place (the hand moved so the thing lands right there) and open the hand. */
  const putBack = async (side, id, home) => {
    await hand(side, { pos: home, grip: true }); await page.wait(80);
    const now = await json(`game.itemNow("${id}")`);
    const p = home.map((v, i) => 2 * v - now[i]);
    await hand(side, { pos: p, grip: true }); await page.wait(80);
    await hand(side, { pos: p, grip: false }); await page.wait(150);
  };
  const near = (a, b, d = 0.01) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < d;

  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('(() => { const s = game.client.session; s.fixedSeed = 17; s.join("d1", "R1 idle", "R1"); s.join("d2", "L2 idle", "L2"); s.join("d3", "R2 idle", "R2"); })()');
  await page.wait(300);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  while ((await ev('game.state.flight.phase.id')) !== 'cruise') await skip();
  await ev('(() => { const s = game.client.session; s.skipped += s.flight.world.fire.at + 1; s.tick(Date.now()); })()');
  await page.waitFor('game.state.flight.world.fire?.state === "burning" && game.interactables.includes("fire")', 3000);
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 4000);
  const fire = await json('game.itemNow("fire")');

  // ---------------------------------------------------------------- the extinguisher: off the rack, pin out, aim, squeeze
  const EXT = 'item:L1:extinguisher';
  const extHome = await json(`game.itemNow("${EXT}")`);
  await ev('game.teleport(-0.9, -3.4, Math.PI / 2)');
  await page.wait(200);
  await take('right', extHome);
  check((await json('game.hands()')).right === EXT, 'the right hand takes the extinguisher off the rack');
  check((await ev('game.hold')) === 'extinguisher', `I hold the extinguisher: ${await ev('game.hold')}`);
  const up = [extHome[0] + 0.25, 1.0, extHome[2]];
  await hand('right', { pos: up, grip: true });
  await page.wait(100);
  await hand('right', { pos: up, grip: true, trigger: true });
  await page.wait(200);
  check(!(await tool(EXT)).spraying, 'pin in: the trigger does nothing');
  await hand('right', { pos: up, grip: true });
  const pin = (await tool(EXT)).pinAt;
  check(pin, 'the pin is in its place');
  await take('left', pin);
  check((await json('game.hands()')).left === 'pin', 'the left hand takes the pin');
  check(!(await tool(EXT)).pinOut, 'just holding the pin does not pull it');
  await hand('left', { pos: [pin[0] + 0.04, pin[1], pin[2] + 0.1], grip: true });
  await page.wait(100);
  check((await tool(EXT)).pinOut, 'the left hand pulled the pin out');
  await hand('left', { pos: [pin[0] + 0.04, pin[1], pin[2] + 0.1], grip: false });
  await page.wait(100);
  await hand('left', null);

  // to the fire: stand in the aisle beside its row, aim away first, then at it
  await ev(`game.teleport(0.1, ${fire[2] + 0.9}, 0); game.look(${fire[0] < 0 ? 0.6 : -0.6}, -0.45)`);
  const at = [0.25, 1.05, fire[2] + 0.45];
  await hand('right', { pos: at, grip: true });
  await page.wait(80);
  let q = await json(`game.aimHand("right", [${at[0]}, ${at[1]}, ${at[2] - 2}])`); // straight up the aisle
  await hand('right', { pos: at, quat: q, grip: true, trigger: true });
  await page.wait(700);
  let x = await tool(EXT);
  check(x.spraying && !x.aimed && x.sprayed === 0, `spraying up the aisle: not on the fire: ${JSON.stringify(x)}`);
  q = await json(`game.aimHand("right", ${JSON.stringify(fire)})`);
  await hand('right', { pos: at, quat: q, grip: true, trigger: true });
  await page.wait(600);
  x = await tool(EXT);
  check(x.spraying && x.aimed && x.sprayed > 0, `spraying at the fire: ${JSON.stringify(x)}`);
  check((await fireState()) === 'burning', 'a short spray: still burning');
  const back = fire[0] < 0 ? Math.PI - 0.7 : Math.PI + 0.7;
  await ev(`game.teleport(0.15, ${fire[2] - 0.8}, ${back}); game.look(${back}, -0.45)`); // from the aisle a row ahead, looking back at it
  await hide();
  await page.shot('fire-1-spray');
  await page.waitFor('game.state.flight.world.fire.state === "out"', 3000);
  await hand('right', { pos: at, quat: q, grip: true });
  const was = await json(`game.itemNow("${EXT}")`);
  await hand('right', { pos: at, quat: q, grip: false });
  await page.wait(700); // (it falls and settles: jiggle.js)
  const laid = (await json('game.downThings()'))[EXT];
  check(laid && Math.hypot(laid[0] - was[0], laid[2] - was[2]) < 0.01 && laid[1] < 0.4, `let go in the aisle: the extinguisher stands on the floor there: ${laid}`);
  check((await ev('game.hold')) === null, 'and my hands are empty');
  await ev(`game.teleport(${laid[0]}, ${laid[2] + 1.1}, 0); game.look(0, -0.6)`);
  await hide(); await page.wait(150);
  await page.shot('fire-1b-set-down');
  // picked up again and put back on its rack
  await take('right', laid);
  check((await json('game.hands()')).right === EXT, 'it is taken again from the floor');
  await ev('game.teleport(-0.9, -3.4, Math.PI / 2)');
  await putBack('right', EXT, extHome);
  const backAt = await json(`game.itemNow("${EXT}")`);
  check(near(backAt, extHome), `put back on its rack: ${backAt} vs ${extHome}`);
  await hand('right', null);

  // ---------------------------------------------------------------- the water bottle, tipped over the device
  const water = await json('game.itemNow("galley:water")');
  await ev(`game.teleport(${water[0]}, ${water[2] + 0.6}, 0)`);
  await take('right', water);
  check((await json('game.hands()')).right === 'galley:water' && (await ev('game.hold')) === 'water', 'the right hand takes the water bottle');
  await ev(`game.teleport(0.1, ${fire[2] + 0.9}, 0); game.look(${fire[0] < 0 ? 0.6 : -0.6}, -0.5)`);
  const over = [fire[0] + (fire[0] < 0 ? 0.05 : -0.05), fire[1] + 0.45, fire[2]];
  await hand('right', { pos: over, grip: true });
  await page.wait(80);
  q = await json(`game.aimHand("right", [${over[0]}, ${over[1] - 1}, ${over[2]}], [0, 1, 0])`); // its top pointing down
  await hand('right', { pos: over, quat: q, grip: true });
  await page.wait(300);
  x = await tool('galley:water');
  check(x.pouring && x.poured > 0, `tipped over the device: pouring: ${JSON.stringify(x)}`);
  await hide();
  await page.shot('fire-2-pour');
  await page.waitFor('game.state.flight.world.fire.state === "cooled"', 3000);
  await hand('right', { pos: over, quat: q, grip: false });
  await page.wait(150);
  check((await json('game.downThings()'))['galley:water'], 'let go over the seat: the bottle is set down there');
  await hand('right', null);

  // ---------------------------------------------------------------- the fire bag over the device
  const bag = await json('game.itemNow("item:R1:fire_bag")');
  await ev(`game.teleport(${bag[0] - 0.6}, ${bag[2]}, -Math.PI / 2)`);
  await take('right', bag);
  check((await json('game.hands()')).right === 'item:R1:fire_bag' && (await ev('game.hold')) === 'kit', 'the right hand takes the fire bag');
  await ev(`game.teleport(0.1, ${fire[2] + 0.9}, 0); game.look(${fire[0] < 0 ? 0.6 : -0.6}, -0.5)`);
  await hand('right', { pos: [fire[0], fire[1] + 0.5, fire[2]], grip: true });
  await page.wait(100);
  check((await fireState()) === 'cooled', 'the bag above the device: not yet');
  await hand('right', { pos: [fire[0], fire[1] + 0.1, fire[2]], grip: true });
  await page.waitFor('game.state.flight.world.fire.state === "bagged"', 3000);
  await page.wait(200);
  check((await json('game.hands()')).right === null, 'bagged: the bag stays on the device, my hand is empty');
  await hide();
  await page.shot('fire-3-bagged');
  await hand('right', null);

  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${errs.join(' | ')}`);
  page.log('OFFLINE FIRE BY HAND TEST PASSED');
}
