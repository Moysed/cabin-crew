// Take-off in the jump seat, offline on a PC as the Purser (L1):
//   node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=th" test/browser/offline-seated.cdp.mjs
// Sitting down drops the view to a seated eye height in the seat, walking stops; when take-off is over I am up again.
// Throws (exit code 1) on any wrong result or page error.
const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  for (let i = 0; i < 6 && (await ev('game.state.flight.phase.id')) !== 'takeoff'; i++) { await ev('game.send({ t: "skip" })'); await page.wait(200); }
  check((await ev('game.state.flight.phase.id')) === 'takeoff', 'skipped to take-off');
  const seat = await json('game.item("L1:jumpseat")');
  await ev(`game.teleport(${seat.pos[0]}, ${seat.pos[2] + 0.8}, 0)`);
  await page.waitFor('game.lookState().where === "cabin"', 5000);
  check(!(await json('game.seatState()')).seated, 'standing before I sit');
  check((await ev('game.clickOn("L1:jumpseat").id')) === 'sit_jumpseat', 'the jump seat: sit down');
  await page.waitFor('game.seatState().seated', 3000);
  await page.wait(900);
  let s = await json('game.seatState()');
  check(Math.abs(s.eye - 1.2) < 0.05, `a seated eye height: ${s.eye}`);
  const at = await json('game.where()');
  check(Math.hypot(at[0] - seat.pos[0], at[1] - seat.pos[2]) < 0.2, `in the seat: ${at} vs ${seat.pos}`);
  // walking does nothing while seated
  await ev('dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW" }))');
  await page.wait(600);
  await ev('dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW" }))');
  const at2 = await json('game.where()');
  check(Math.hypot(at2[0] - at[0], at2[1] - at[1]) < 0.01, `no walking while seated: ${at} -> ${at2}`);
  await ev('game.look(Math.PI, -0.12); document.querySelectorAll("#card").forEach((e) => e.hidden = true)');
  await page.wait(300);
  await page.shot('seated-1-view');
  // take-off over: up again, eyes back at standing height, walking again
  await ev('game.send({ t: "skip" })');
  await page.waitFor('game.state.flight.phase.id === "cruise" && !game.seatState().seated', 3000);
  await page.wait(900);
  s = await json('game.seatState()');
  check(Math.abs(s.eye - 1.6) < 0.05 && !s.lock, `standing again: ${JSON.stringify(s)}`);
  console.log('SEATED TEST PASSED');
}
