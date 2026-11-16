// The galley, the lavatory and the equipment check by hand, offline, with a simulated controller:
// each item on my rack taken off and looked at; the galley latch turned with the wrist (a small turn springs back);
// the lavatory door pushed in until it folds open (and it folds shut when let go).
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/offline-galley-lav-hands.cdp.mjs
// Throws (exit code 1) on any wrong result or page error.
const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  const hand = (h) => json(`game.hand("right", ${h === null ? 'null' : JSON.stringify(h)})`);
  const hide = () => ev('document.querySelectorAll("#card").forEach(e => e.hidden = true)');
  const skip = async () => {
    const before = await ev('game.state.flight?.phase?.id');
    await json('game.send({ t: "skip" })');
    await page.waitFor(`game.state.phase !== "flight" || game.state.flight.phase.id !== "${before}"`, 3000);
  };
  /** Bring a held thing to its place (the hand moved so the thing lands right there) and open the hand. */
  const putBack = async (side, id, home) => {
    await hand({ pos: home, grip: true }); await page.wait(80);
    const now = await json(`game.itemNow("${id}")`);
    const p = home.map((v, i) => 2 * v - now[i]);
    await hand({ pos: p, grip: true }); await page.wait(80);
    await hand({ pos: p, grip: false }); await page.wait(150);
  };
  const take = async (pos, quat) => { await hand({ pos, quat, grip: false }); await page.wait(80); await hand({ pos, quat, grip: true }); await page.wait(120); };
  /** My view's rotation turned by a about the world +Z (the way the galley latch faces), as [x, y, z, w]. */
  const turned = (a) => json(`(() => { const Q = game.three.camera.quaternion.constructor; const q = game.three.camera.getWorldQuaternion(new Q()); return new Q().setFromAxisAngle({ x: 0, y: 0, z: 1 }, ${a}).multiply(q).toArray(); })()`);

  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('(() => { const s = game.client.session; s.join("d1", "R1 idle", "R1"); s.join("d2", "L2 idle", "L2"); s.join("d3", "R2 idle", "R2"); })()');
  await page.wait(300);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  await skip(); // -> pre-flight
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 4000);

  // ---------------------------------------------------------------- the equipment check: take it off the rack, look at it
  const kit = await json('Object.keys(game.state.flight.world.equipment).filter(k => k.startsWith("L1:"))');
  await ev('game.teleport(-0.9, -3.4, Math.PI / 2)');
  await page.wait(200);
  for (const [i, id] of kit.entries()) {
    const home = await json(`game.itemNow("item:${id}")`);
    await take(home);
    check((await json('game.hands()')).right === `item:${id}`, `the hand takes ${id} off the rack`);
    await hand({ head: [0, -0.05, -0.32], grip: true });
    await page.wait(400);
    check(!(await ev(`game.state.flight.world.equipment["${id}"].checked`)), `${id}: a glance is not a check`);
    await page.wait(900);
    check(await ev(`game.state.flight.world.equipment["${id}"].checked`), `${id}: looked at for a moment, it is checked`);
    if (i === 0) { await hand({ head: [0.12, -0.18, -0.55], grip: true }); await page.wait(100); await hide(); await page.shot('galley-1-check-item'); }
    await putBack('right', `item:${id}`, home);
    const back = await json(`game.itemNow("item:${id}")`);
    check(Math.hypot(back[0] - home[0], back[1] - home[1], back[2] - home[2]) < 0.005, `${id} put back on the rack`);
  }
  await hand(null);

  // ---------------------------------------------------------------- before take-off: the galley latch and the lavatory
  await skip(); await skip(); // -> boarding -> doors
  await ev('(() => { const s = game.client.session; s.skipped += 56; s.tick(Date.now()); })()');
  await page.waitFor('game.state.flight.world.secure?.run === "secure_takeoff"', 3000);

  const latch = await json('game.itemNow("galley")');
  await ev(`game.teleport(${latch[0] + 0.05}, ${latch[2] + 0.75}, 0); game.look(0, -0.35)`);
  await page.wait(200);
  await take(latch, await turned(0));
  check((await json('game.hands()')).right === 'galley', 'the hand takes the latch');
  await hand({ pos: latch, quat: await turned(0.6), grip: true }); // a small turn
  await page.wait(150);
  check(Math.abs((await json('game.galleyLav()')).latch - 0.6) < 0.05, `the latch turns with the wrist: ${(await json('game.galleyLav()')).latch}`);
  check(!(await ev('game.state.flight.world.secure.galley')), 'a small turn does not lock it');
  await hand({ pos: latch, quat: await turned(0.6), grip: false });
  await page.wait(150);
  check(Math.abs((await json('game.galleyLav()')).latch) < 0.01, 'let go: it turns back');
  await take(latch, await turned(0));
  for (const a of [0.4, 0.8, 1.2, 1.4]) { await hand({ pos: latch, quat: await turned(a), grip: true }); await page.wait(60); }
  await page.waitFor('game.state.flight.world.secure.galley', 2000);
  await hide();
  await page.shot('galley-2-latch-locked');
  await hand({ pos: latch, quat: await turned(1.4), grip: false });
  await page.wait(200);
  check(Math.abs((await json('game.galleyLav()')).latch) > 1.4, 'locked: it stays turned');

  const lavH = await json('(() => { const it = game.three.cabin.getObjectByName ? null : null; return game.itemNow("lav"); })()');
  const lav = [lavH[0], 1.0, lavH[2] + 0.06]; // the handle, a metre up on the door's fold
  await ev(`game.teleport(${lav[0] - 0.2}, ${lav[2] + 0.9}, 0); game.look(0, -0.15)`); // lav D: behind row 8 on the left, its door faces aft
  await page.wait(200);
  await take(lav);
  check((await json('game.hands()')).right === 'lav', 'the hand takes the lavatory door handle');
  await hand({ pos: [lav[0], lav[1], lav[2] - 0.1], grip: true }); // pushed in a little (the door faces aft: in is -Z)
  await page.wait(150);
  let gl = await json('game.galleyLav()');
  check(gl.lav > 0.08 && !(await ev('game.state.flight.world.secure.lav')), `pushed a little: it folds a little: ${gl.lav}`);
  await hide();
  await page.shot('galley-3-lav-folding');
  await hand({ pos: [lav[0], lav[1], lav[2] - 0.22], grip: true });
  await page.waitFor('game.state.flight.world.secure.lav', 2000);
  await ev(`game.teleport(${lav[0] + 0.5}, ${lav[2] + 0.75}, -0.45); game.look(-0.45, -0.2)`); // from the open side: into the lavatory
  await page.wait(150);
  await hide();
  await page.shot('galley-4-lav-open');
  await hand({ pos: [lav[0], lav[1], lav[2] - 0.22], grip: false });
  await page.wait(700);
  gl = await json('game.galleyLav()');
  check(gl.lav === 0, `let go: the door folds shut: ${gl.lav}`);
  await hand(null);

  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${errs.join(' | ')}`);
  page.log('OFFLINE GALLEY AND LAV BY HAND TEST PASSED');
}
