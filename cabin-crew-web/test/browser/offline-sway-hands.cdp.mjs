// Weight in the hand (jiggle.js), offline, with simulated controllers: the interphone handset held still does not
// move; swept sideways it swings about the grip (its bottom lagging), and held still again it comes back to hang
// straight. The same hand rotation throughout: any turn of the handset is the sway.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/offline-sway-hands.cdp.mjs
// Throws (exit code 1) on any wrong result or page error.
const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };
/** Degrees between two quaternions [x, y, z, w]. */
const angle = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180) / Math.PI;

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  const hand = (h) => json(`game.hand("right", ${h === null ? 'null' : JSON.stringify(h)})`);
  const ID = 'L1:handset';

  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  for (let i = 0; i < 6 && (await ev('game.state.flight.phase.id')) !== 'preflight'; i++) { await json('game.send({ t: "skip" })'); await page.wait(200); }
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 6000);
  await ev('game.teleport(-0.75, -4.15, 0); game.look(0.35, -0.15)');
  await page.wait(300);
  const home = await json(`game.itemNow("${ID}")`);
  const quat = [0, 0, 0, 1]; // (one hand rotation throughout)
  await hand({ pos: home, quat, grip: false }); await page.wait(100);
  await hand({ pos: home, quat, grip: true }); await page.wait(150);
  check((await json('game.hands()')).right === ID, 'the hand takes the handset');
  const at = [home[0], home[1] - 0.1, home[2] + 0.2];
  await hand({ pos: at, quat, grip: true });
  await page.wait(1200); // (still: it hangs straight)
  const q0 = await json(`game.itemQuat("${ID}")`);
  await page.wait(300);
  check(angle(q0, await json(`game.itemQuat("${ID}")`)) < 0.3, 'held still it does not move');
  // a quick sweep 0.35 m to the side and back, sampling the handset's turn
  let peak = 0;
  for (const dx of [0.05, 0.12, 0.2, 0.28, 0.35, 0.35, 0.3, 0.2, 0.1, 0.03, 0, 0, 0]) {
    await hand({ pos: [at[0] + dx, at[1], at[2]], quat, grip: true });
    await page.wait(25);
    peak = Math.max(peak, angle(q0, await json(`game.itemQuat("${ID}")`)));
  }
  page.log('peak sway (deg)', peak.toFixed(2));
  check(peak > 2, `swept, it swings: ${peak.toFixed(2)} deg`);
  check(peak < 15, `a small swing, not a spin: ${peak.toFixed(2)} deg`);
  await page.wait(1500);
  const back = angle(q0, await json(`game.itemQuat("${ID}")`));
  check(back < 0.5, `still again, it hangs straight: ${back.toFixed(2)} deg`);
  await hand({ pos: home, quat, grip: true }); await page.wait(80);
  await hand({ pos: home, quat, grip: false }); await page.wait(200);
  page.log('sway: OK');
}
