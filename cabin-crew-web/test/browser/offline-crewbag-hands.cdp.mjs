// My crew bag by hand, offline, with simulated controllers (window.game.hand drives the same code as MR): leaving the
// briefing nothing is put in my hand; the trolley by the crew room door is taken by the hand and is the bag itself
// (no copy in the hand, the one by the door moves), it rolls on its wheels, let go it stands where it is; let go a step
// short of my crew bin it is not stowed; lifted into the bin and let go there, it is stowed.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/offline-crewbag-hands.cdp.mjs
// Throws (exit code 1) on any wrong result or page error.
const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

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
  const BAG = 'crewbag:L1';
  const stowed = () => ev('game.state.flight.world.crewBags.L1 === "stowed"');
  const copy = async () => (await json('game.heldNow()')).visible;

  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('(() => { const s = game.client.session; s.fixedSeed = 17; s.join("d1", "R1 idle", "R1"); s.join("d2", "L2 idle", "L2"); s.join("d3", "R2 idle", "R2"); })()');
  await hand('right', null); // (the hands are on: as in MR)
  await page.wait(300);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  for (let i = 0; i < 6 && (await ev('game.state.flight.phase.id')) !== 'briefing'; i++) await skip();
  await page.waitFor('game.room().where === "room" && !game.room().fading', 8000);
  // the Purser says go (offline-briefing does the briefing itself; here straight in the room's state)
  await ev('(() => { const s = game.client.session; s.world.briefing.go = true; s.changed = true; game.send({ t: "noop" }); })()');
  await page.waitFor('game.state.flight.world.briefing.go', 3000);
  await page.wait(500);
  check(!(await copy()), 'leaving the briefing nothing is put in my hand');
  check(!(await stowed()), 'my bag is not stowed yet');

  // ---------------------------------------------------------------- the bag by the crew room door: the hand takes it
  const home = await json(`game.itemNow("${BAG}")`);
  check(!!home, 'my bag is by the crew room door');
  await ev(`game.teleport(${home[0] - 0.7}, ${home[2]}, -Math.PI / 2); game.look(-Math.PI / 2, -0.5)`); // (it stands against the +X wall)
  await page.wait(300);
  const mid = await json(`game.itemMid("${BAG}")`);
  const top = [mid[0], mid[1] + 0.3, mid[2]];
  await hand('right', { pos: top, grip: false }); await page.wait(80);
  await hand('right', { pos: top, grip: true }); await page.wait(150);
  check((await json('game.hands()')).right === BAG, `the hand takes my bag: ${JSON.stringify(await json('game.hands()'))}`);
  check(!(await copy()), 'no copy of the bag in the hand');
  // pull it along: the bag by the door is the one that moves, its wheels on the floor
  const to = [home[0] - 0.6, 0.85, home[2] + 0.4];
  for (let k = 1; k <= 6; k++) { await hand('right', { pos: [top[0] + (to[0] - top[0]) * k / 6, top[1] + (to[1] - top[1]) * k / 6, top[2] + (to[2] - top[2]) * k / 6], grip: true }); await page.wait(60); }
  const pulled = await json(`game.itemNow("${BAG}")`);
  check(dist(pulled, home) > 0.3, `the bag itself moved with the hand: ${pulled} vs ${home}`);
  check(pulled[1] < home[1] + 0.15, `rolled, not lifted: its foot at ${pulled[1]} (home ${home[1]})`);
  await hide(); await page.shot('crewbag-1-pulled');
  // let go: it stands where it is
  await hand('right', { pos: to, grip: false }); await page.wait(200);
  check((await json('game.hands()')).things[BAG] === 'down', `let go, it stands there: ${JSON.stringify((await json('game.hands()')).things)}`);
  const down = await json(`game.itemNow("${BAG}")`);
  check(dist(down, home) > 0.3 && Math.abs(down[1] - home[1]) < 0.05, `standing on its wheels where I left it: ${down}`);
  check(!(await stowed()), 'left in the crew room: not stowed');

  // ---------------------------------------------------------------- into my crew bin by L1
  const m2 = await json(`game.itemMid("${BAG}")`);
  const g2 = [m2[0], m2[1] + 0.3, m2[2]];
  await hand('right', { pos: g2, grip: false }); await page.wait(80);
  await hand('right', { pos: g2, grip: true }); await page.wait(150);
  check((await json('game.hands()')).right === BAG, 'taken again');
  // along the jet bridge and through the aircraft door, the bag in my hand (the hand comes along: put it by me)
  await ev('game.walkTo(-8.6, -4.2)');
  await ev('game.walkTo(-2.3, -4.2)');
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 8000);
  const spot = await json('game.itemNow("crewbin:L1")');
  check(!!spot, 'the crew bin by L1');
  await ev(`game.teleport(0, ${spot[2]}, -Math.PI / 2); game.look(-Math.PI / 2, 0.4)`); // (in the aisle, under it)
  await page.wait(300);
  await hand('right', { head: [0.2, -0.7, -0.3], grip: true }); await page.wait(200);
  check((await json('game.hands()')).right === BAG, 'still in my hand aboard');
  const aboard = await json(`game.itemNow("${BAG}")`);
  check(!(await json('game.room()')).offCabin && Math.abs(aboard[0]) < 1.5, `the bag came aboard with me: ${aboard}`);
  await hide(); await page.shot('crewbag-2-aboard');
  await skip(); // (the checks begin: the bag goes in its bin now)
  check((await ev('game.state.flight.phase.id')) === 'preflight', 'preflight');
  const near = [spot[0] + 0.15, spot[1] - 0.9, spot[2]];
  for (let k = 1; k <= 8; k++) { await hand('right', { pos: [near[0], near[1], near[2]], grip: true }); await page.wait(40); }
  await hand('right', { pos: near, grip: false }); await page.wait(200);
  check(!(await stowed()), 'let go under the bin, not in it: not stowed');
  check((await json('game.hands()')).things[BAG] === 'down', 'it stands in the aisle');
  // take it up into the bin
  const m3 = await json(`game.itemMid("${BAG}")`);
  const g3 = [m3[0], m3[1] + 0.3, m3[2]];
  await hand('right', { pos: g3, grip: false }); await page.wait(80);
  await hand('right', { pos: g3, grip: true }); await page.wait(150);
  check((await json('game.hands()')).right === BAG, 'taken again in the aisle');
  for (let k = 1; k <= 8; k++) { await hand('right', { pos: [g3[0] + (spot[0] - g3[0]) * k / 8, g3[1] + (spot[1] - g3[1]) * k / 8, g3[2] + (spot[2] - g3[2]) * k / 8], grip: true }); await page.wait(50); }
  const lifted = await json(`game.itemNow("${BAG}")`);
  check(lifted[1] > 0.5, `lifted up to the bin: its foot at ${lifted[1]}`);
  await hide(); await page.shot('crewbag-3-lifted');
  await hand('right', { pos: spot, grip: false }); await page.wait(400);
  check(await stowed(), 'let go in my crew bin: stowed');
  check((await json('game.hands()')).right === null, 'the hand is empty');
  check(!(await copy()), 'no copy left in the hand');
  await hide(); await page.shot('crewbag-4-stowed');
  page.log('crew bag by hand: OK');
}
