// Any seat back, tray table, bin door and window shade by hand at any time (not only as a cabin fault), offline, with a
// simulated controller: each moves on its own hinge or slide as far as the hand takes it and stays where it is left.
// A PC click flips one.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/offline-parts-hands.cdp.mjs
// Throws (exit code 1) on any wrong result or page error.
const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };
const rowZ = (row) => -2.8 + (row - 1) * 0.8;

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  const hand = (side, h) => json(`game.hand("${side}", ${h === null ? 'null' : JSON.stringify(h)})`);
  const part = (key) => json(`game.part("${key}")`);
  const grip = (key, u) => json(`game.partGrip("${key}", ${u})`);
  const view = async (x, z, yaw, pitch) => { await ev(`game.teleport(${x}, ${z}, ${yaw}); game.look(${yaw}, ${pitch}); document.querySelector("#hud").style.opacity = 0`); await page.wait(250); };
  /** Take a part where it is and move the hand along its way to `to`; let go there (or not). */
  const move = async (key, to, letGo = true) => {
    const from = await part(key);
    const p0 = await grip(key, from);
    await hand('right', { pos: p0, grip: false }); await page.wait(80);
    await hand('right', { pos: p0, grip: true }); await page.wait(120);
    check((await json('game.hands()')).right === `part:${key}`, `the hand takes ${key}: ${(await json('game.hands()')).right}`);
    const n = 12;
    for (let i = 1; i <= n; i++) { await hand('right', { pos: await grip(key, from + ((to - from) * i) / n), grip: true }); await page.wait(35); }
    if (letGo) { await hand('right', { pos: await grip(key, to), grip: false }); await page.wait(120); }
  };

  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  for (let i = 0; i < 6 && (await ev('game.state.flight.phase.id')) !== 'cruise'; i++) { await ev('game.send({ t: "skip" })'); await page.wait(300); }
  check((await ev('game.state.flight.phase.id')) === 'cruise', 'in the cruise');
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 4000);

  // ---------------------------------------------------------------- a bin door: open all the way, then half shut: it stays
  await view(-0.3, rowZ(4) - 0.9, Math.PI + 0.7, 0.3);
  check((await part('bin:4:1')) === 0, 'bin 4 right is shut');
  await move('bin:4:1', 1);
  check((await part('bin:4:1')) === 1, `opened all the way: ${await part('bin:4:1')}`);
  check((await json('game.hands()')).right === null, 'let go: the hand is empty');
  await page.shot('parts-1-bin-open');
  await move('bin:4:1', 0.5);
  const half = await part('bin:4:1');
  check(half > 0.4 && half < 0.6, `left half open, it stays half open: ${half}`);
  await move('bin:4:1', 0.02);
  check((await part('bin:4:1')) === 0, `near the end it shuts: ${await part('bin:4:1')}`);

  // ---------------------------------------------------------------- a seat back reclined and a tray down
  await view(-0.15, rowZ(5) + 0.5, 0.45, -0.4);
  await move('back:4D', 1);
  check((await part('back:4D')) === 1, `4D reclined: ${await part('back:4D')}`);
  await move('tray:4E', 1);
  check((await part('tray:4E')) === 1, `the tray on 4E's back is down: ${await part('tray:4E')}`);
  await page.shot('parts-2-recline-tray');
  await move('back:4D', 0);
  check((await part('back:4D')) === 0, 'pushed upright again');

  // ---------------------------------------------------------------- a window shade pulled down
  await view(-0.1, rowZ(2) - 0.7, Math.PI + 0.9, -0.05);
  await move('shade:2:1', 1);
  check((await part('shade:2:1')) === 1, `the shade is down: ${await part('shade:2:1')}`);
  await page.shot('parts-3-shade-down');
  await hand('right', null);

  // ---------------------------------------------------------------- PC: a click flips a bin door
  const k = await json(`game.partClick([0, 1.6, ${rowZ(5)}], [-1, 0.3, 0])`);
  check(k === 'bin:5:-1', `the click is on bin 5 left: ${k}`);
  check((await part('bin:5:-1')) === 1, 'clicked: open');
  await json(`game.partClick([0, 1.6, ${rowZ(5)}], [-1, 0.42, 0])`);
  check((await part('bin:5:-1')) === 0, `clicked again: shut: ${await part('bin:5:-1')}`);

  const e = await json('window.__errors');
  if (e?.length) fail('page errors: ' + e.join(' | '));
  page.log('OFFLINE PARTS BY HAND TEST PASSED');
}
