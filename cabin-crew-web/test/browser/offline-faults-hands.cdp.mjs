// The cabin secure faults by hand, offline, with simulated controllers (window.game.hand drives the same code as MR).
// Seed 17 has every kind: before take-off seatback 7B, bag 3E, bin 3, tray 2D, bag 5D (moved off the empty 6E, 2026-12-01: faults only where somebody sits); before landing bag 5D,
// belt 1A, device 2B, shade 5A, tray 7A. Three idle players hold the other stations so no helper fixes anything first.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en&venue=happitat" test/browser/offline-faults-hands.cdp.mjs   (the whole cabin: its seeds are pinned to 8 rows; Mond's room plays 4)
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
  const fixed = (id) => ev(`!!game.state.flight.world.secure?.faults.find(f => f.id === "${id}")?.fixed`);
  const at = (id) => json(`game.itemNow("fault:${id}")`);
  const take = async (side, pos) => { await hand(side, { pos, grip: false }); await page.wait(80); await hand(side, { pos, grip: true }); await page.wait(120); };
  /** Push a part along its own way, from u 0 to u `to`, in steps (a hand following its arc). */
  const push = async (id, to = 1) => {
    const path = await json(`game.faultPath("${id}", 16)`);
    check(path, `${id} moves on a path`);
    await take('right', path[0]);
    check((await json('game.hands()')).right === `fault:${id}`, `the hand takes ${id}`);
    for (let i = 1; i <= Math.round(16 * to); i++) { await hand('right', { pos: path[i], grip: true }); await page.wait(40); }
    return path;
  };
  const letGo = async (side, pos) => { await hand(side, { pos, grip: false }); await page.wait(150); };
  const view = async (x, z, yaw, pitch) => { await ev(`game.teleport(${x}, ${z}, ${yaw}); game.look(${yaw}, ${pitch})`); await hide(); await page.wait(250); };

  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('(() => { const s = game.client.session; s.fixedSeed = 17; s.join("d1", "R1 idle", "R1"); s.join("d2", "L2 idle", "L2"); s.join("d3", "R2 idle", "R2"); })()');
  await page.wait(300);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  await skip(); await skip(); await skip(); // -> doors
  await ev('(() => { const s = game.client.session; s.skipped += 56; s.tick(Date.now()); })()');
  await page.waitFor('game.state.flight.world.secure?.run === "secure_takeoff"', 3000);
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 4000);
  const ids = (await json('game.state.flight.world.secure.faults')).map((f) => f.id).join(' ');
  check(ids === 'seatback:7B bag:3E bin:3 tray:2D bag:5D', `seed 17 take-off faults: ${ids}`);

  // ---------------------------------------------------------------- the seat back: half a push springs back, a full one is upright
  let p = await push('seatback:7B', 0.5);
  await view(-0.25, 3.1, 0.3, -0.5);
  await page.shot('faults-1-seatback-half');
  check(!(await fixed('seatback:7B')), 'halfway is not upright');
  await letGo('right', p[8]);
  await page.wait(500);
  const back = await at('seatback:7B');
  check(Math.hypot(back[0] - p[0][0], back[1] - p[0][1], back[2] - p[0][2]) < 0.02, `let go halfway: it goes back: ${back} vs ${p[0]}`);
  p = await push('seatback:7B');
  await page.waitFor('game.state.flight.world.secure.faults.find(f => f.id === "seatback:7B").fixed', 2000);
  await letGo('right', p[16]);

  // ---------------------------------------------------------------- the tray and the bin door on their hinges
  p = await push('tray:2D', 0.6);
  await view(0.1, -1.3, 0.25, -0.4);
  await page.shot('faults-2-tray-folding');
  for (let i = 10; i <= 16; i++) { await hand('right', { pos: p[i], grip: true }); await page.wait(40); }
  await page.waitFor('game.state.flight.world.secure.faults.find(f => f.id === "tray:2D").fixed', 2000);
  await letGo('right', p[16]);

  p = await push('bin:3', 0.5);
  await view(0.4, -0.9, 0.9, 0.35);
  await page.shot('faults-3-bin-closing');
  for (let i = 9; i <= 16; i++) { await hand('right', { pos: p[i], grip: true }); await page.wait(40); }
  await page.waitFor('game.state.flight.world.secure.faults.find(f => f.id === "bin:3").fixed', 2000);
  await letGo('right', p[16]);

  // ---------------------------------------------------------------- bags: put down in the aisle it comes back; up in a bin it is stowed
  let b = await at('bag:5D');
  await take('right', b);
  await hand('right', { pos: [0, 1.0, b[2] - 0.3], grip: true });
  await page.wait(100);
  await letGo('right', [0, 1.0, b[2] - 0.3]);
  check(!(await fixed('bag:5D')), 'put down in the aisle: not stowed');
  const b2 = await at('bag:5D');
  check(Math.hypot(b2[0] - b[0], b2[2] - b[2]) < 0.02, `and it is back where it was: ${b2} vs ${b}`);
  for (const id of ['bag:5D', 'bag:3E']) {
    b = await at(id);
    const side = b[0] > 0 ? 1 : -1;
    await take('right', b);
    await hand('right', { pos: [side * 0.6, 1.3, b[2]], grip: true }); await page.wait(60);
    await hand('right', { pos: [side * 1.0, 1.8, b[2]], grip: true }); await page.wait(60);
    if (id === 'bag:3E') { await view(-0.2, b[2] + 1.6, side < 0 ? 0.5 : -0.5, 0.25); await page.shot('faults-4-bag-to-bin'); }
    await letGo('right', [side * 1.0, 1.8, b[2]]);
    await page.waitFor(`game.state.flight.world.secure.faults.find(f => f.id === "${id}").fixed`, 2000);
  }

  // ---------------------------------------------------------------- before landing: belt, laptop, shade, bag, tray
  await skip(); await skip(); await skip(); // demo -> take-off -> cruise
  while ((await ev('game.state.flight.phase.id')) !== 'landing') await skip();
  await page.waitFor('game.state.flight.world.secure?.run === "secure_landing"', 3000);
  const ids2 = (await json('game.state.flight.world.secure.faults')).map((f) => f.id).join(' ');
  check(ids2 === 'bag:5D belt:1A device:2B shade:5A tray:7A', `seed 17 landing faults: ${ids2}`);

  // the belt: one end in each hand, brought together
  const belt = await at('belt:1A');
  await take('left', [belt[0] - 0.06, belt[1], belt[2]]);
  check((await json('game.hands()')).left === 'fault:belt:1A', 'the left hand takes one end');
  check(!(await fixed('belt:1A')), 'one end is not a buckled belt');
  await take('right', [belt[0] + 0.06, belt[1], belt[2]]);
  check((await json('game.hands()')).right === 'fault:belt:1A', 'the right hand takes the other end');
  await view(-0.3, -1.6, 0.6, -0.55);
  await page.shot('faults-5-belt-two-hands');
  await hand('left', { pos: [belt[0] - 0.01, belt[1] + 0.02, belt[2]], grip: true });
  await hand('right', { pos: [belt[0] + 0.01, belt[1] + 0.02, belt[2]], grip: true });
  await page.waitFor('game.state.flight.world.secure.faults.find(f => f.id === "belt:1A").fixed', 2000);
  await letGo('left', belt); await letGo('right', belt);
  await hand('left', null);

  // the laptop: taken off the lap, put down low under the seat ahead
  const lap = await at('device:2B');
  await take('right', lap);
  await hand('right', { pos: [lap[0], 0.3, lap[2] - 0.4], grip: true }); await page.wait(80);
  await letGo('right', [lap[0], 0.3, lap[2] - 0.4]);
  await page.waitFor('game.state.flight.world.secure.faults.find(f => f.id === "device:2B").fixed', 2000);

  // the shade: slid up
  p = await push('shade:5A', 0.5);
  await view(0.15, 1.0, 1.25, -0.1);
  await page.shot('faults-6-shade-half');
  for (let i = 9; i <= 16; i++) { await hand('right', { pos: p[i], grip: true }); await page.wait(40); }
  await page.waitFor('game.state.flight.world.secure.faults.find(f => f.id === "shade:5A").fixed', 2000);
  await letGo('right', p[16]);

  // and the last two, quickly
  p = await push('tray:7A');
  await page.waitFor('game.state.flight.world.secure.faults.find(f => f.id === "tray:7A").fixed', 2000);
  await letGo('right', p[16]);
  b = await at('bag:5D');
  await take('right', b);
  await hand('right', { pos: [1.0, 1.8, b[2]], grip: true }); await page.wait(60);
  await letGo('right', [1.0, 1.8, b[2]]);
  await page.waitFor('game.state.flight.world.secure.faults.every(f => f.fixed)', 2000);
  await hand('right', null);

  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${errs.join(' | ')}`);
  page.log('OFFLINE FAULTS BY HAND TEST PASSED');
}
