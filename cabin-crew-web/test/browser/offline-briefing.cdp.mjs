// Before the flight, offline: the crew room, the briefing, the walk along the jet bridge, and the fade into the cabin.
//   node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=th" test/browser/offline-briefing.cdp.mjs
// The player is the Purser (L1), alone: no helper crew stand at the table, the empty stations' questions are excused.
// Throws (exit code 1) on any wrong result or page error.
const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  const hide = () => ev('document.querySelectorAll("#card").forEach(e => e.hidden = true)');
  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);

  // ---------------------------------------------------------------- the lobby is the crew room
  let room = await json('game.room()');
  check(room.offCabin, `I start in the crew room, not the cabin: ${JSON.stringify(room.me)}`);
  check(room.helpers.length === 0, `no helper crew stand at the table: ${room.helpers}`);
  check(/Fortal Air/.test(await ev('document.querySelector("#lobby .story")?.textContent ?? ""')), 'the lobby tells the story');
  await ev('game.look(Math.PI / 2, -0.05)');
  await page.wait(500);
  await page.shot('brief-0-lobby');
  await ev('game.teleport(-8.1, -2.0, 0); game.look(Math.atan2(4.8, 2.6), -0.1); document.querySelector("#lobby").style.visibility = "hidden"');
  await page.wait(400);
  await page.shot('brief-0b-room');
  await ev('document.querySelector("#lobby").style.visibility = ""');

  // ---------------------------------------------------------------- the flight begins at the briefing table
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight" && game.state.flight.phase.id === "briefing"', 5000);
  room = await json('game.room()');
  check(room.offCabin && Math.abs(room.me.x - (-10.95)) < 0.05, `at my spot at the table: ${JSON.stringify(room.me)}`);
  check((await json('game.passengers()')).drawn === 0, 'nobody in the cabin yet');
  const story = await ev('document.querySelector("#flight .story")?.textContent ?? ""');
  check(/FA \d+/.test(story) && /ผู้โดยสาร \d+ คน/.test(story), `the HUD tells the flight of the day: ${story}`);
  check((await json('game.glowing()')).includes('brief:card:L1'), 'first my card glows: sign in for duty');
  check((await ev('game.clickOn("brief:screen").local')) === 'notAllSigned', 'no briefing before the crew here have signed in');
  check((await ev('game.clickOn("brief:card:L1").id')) === 'sign_in', 'my card first signs me in for duty');
  await page.waitFor('game.state.flight.world.briefing.signed.L1', 3000);
  await page.wait(200);
  check((await json('game.glowing()')).includes('brief:screen'), 'signed in: now the screen glows for the Purser');
  check((await ev('game.clickOn("brief:card:L1").local')) === 'waitBriefing', 'no question before the briefing starts');
  await hide();
  await page.shot('brief-1-table');

  check((await ev('game.clickOn("brief:screen").id')) === 'start_briefing', 'the Purser starts the briefing');
  await page.waitFor('game.state.flight.world.briefing.started', 3000);
  check((await ev('game.clickOn("brief:card:R1").local')) === 'notYourCard', 'another crew member\'s card is not mine');

  // ---------------------------------------------------------------- my question: wrong, then right
  const right = await ev('game.client.session.flight.world.quiz.L1.right');
  check((await ev('game.clickOn("brief:card:L1").quiz')) === 'L1', 'my card opens my question');
  const panel = await json('({ title: document.querySelector("#calls h2")?.textContent, n: document.querySelectorAll("#calls [data-do^=call]").length })');
  check(panel.n === 3 && /คำถามความปลอดภัย/.test(panel.title), `three answers to pick from: ${JSON.stringify(panel)}`);
  await ev('game.zoom(50)');
  await page.shot('brief-2-question');
  await ev('game.zoom()');
  await ev(`game.call(${(right + 1) % 3})`);
  await page.wait(300);
  const after = await json('game.state.flight.world.briefing');
  check(after.wrong.L1 === 1 && !after.answered.L1, `a wrong answer counts, and the question stays open: ${JSON.stringify(after)}`);
  await ev('game.clickOn("brief:card:L1")');
  await ev(`game.call(${right})`);
  // right: the first-aid question comes next on the same card (every crew member answers one of each)
  await page.waitFor('game.state.flight.world.briefing.questions.L1.kind === "aid"', 3000);
  check(!(await ev('game.state.flight.world.briefing.answered.L1')), 'not done after the safety question alone');
  await page.waitFor('game.room().captain', 12000).catch(() => {}); // (he walks in from the aircraft at the start of the briefing: Mond 2026-11-25)
  check(await ev('game.room().captain'), 'the Captain has joined the briefing');
  const aidRight = await ev('game.client.session.flight.world.aid.L1.right');
  await ev('game.clickOn("brief:card:L1")');
  const panel2 = await json('({ title: document.querySelector("#calls h2")?.textContent })');
  check(/ปฐมพยาบาล/.test(panel2.title ?? ''), `the first-aid question: ${JSON.stringify(panel2)}`);
  await ev(`game.call(${aidRight})`);
  await page.waitFor('game.state.flight.world.briefing.answered.L1', 3000);
  check(await ev('["R1","L2","R2"].every(s => !game.state.flight.world.briefing.answered[s])'), 'nobody answers for the empty stations');

  // ---------------------------------------------------------------- not on board before the briefing is over
  await ev('game.walkTo(-8.6, -4.2)');
  await ev('game.walkTo(-2.3, -4.2)');
  await page.wait(400);
  room = await json('game.room()');
  check(room.where === 'room' && !room.fading && room.me.x < -2.5, `the aircraft door sends me back until the Purser says go: ${JSON.stringify(room)}`);

  // ---------------------------------------------------------------- the screen, close up
  await ev('game.teleport(-11.3, -4.2, Math.PI / 2); game.look(Math.PI / 2, 0.03)');
  await hide();
  await page.wait(500);
  await page.shot('brief-3-screen');

  // ---------------------------------------------------------------- go: along the jet bridge, through the aircraft door
  check((await ev('game.clickOn("brief:screen").id')) === 'go_to_aircraft', 'the Purser takes the crew to the aircraft');
  await page.waitFor('game.state.flight.world.briefing.go', 3000);
  await page.wait(300);
  room = await json('game.room()');
  check(room.arrows && room.helpers.length === 0 && room.where === 'room', `the way is marked: ${JSON.stringify(room)}`);
  const left = await json('(game.state.flight.phase.endsAt - game.state.flight.t)');
  check(left <= 15.5, `the briefing now ends after the walk: ${left} s left`);
  await ev('game.walkTo(-8.6, -4.2)');
  let at = await json('game.walkTo(-6.0, -4.2)');
  check(at.x > -6.1, `through the crew room door into the jet bridge: ${JSON.stringify(at)}`);
  await ev('game.look(-Math.PI / 2, -0.05)');
  await hide();
  await page.wait(400);
  await page.shot('brief-4-bridge');
  await ev('game.walkTo(-3.4, -4.2)');
  await hide();
  await page.wait(300);
  await page.shot('brief-4b-aircraft-door');
  await ev('game.walkTo(-2.3, -4.2)');
  await page.wait(300);
  check((await json('game.room()')).fading, 'walking into the aircraft door fades the screen');
  await page.shot('brief-5-fade');
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 4000);
  room = await json('game.room()');
  check(!room.offCabin && Math.hypot(room.me.x - (-0.8), room.me.z - (-3.95)) < 0.1, `on board, at my station L1: ${JSON.stringify(room.me)}`);
  // a wall is a wall: no walking out through door L1 or the side of the cabin (the jet bridge is another scene)
  const wall = await json('game.walkTo(-3.5, -4.2)');
  check(wall.x > -1.95, `the side wall stops me: ${JSON.stringify(wall)}`);
  await ev('game.teleport(-0.8, -3.95, Math.PI / 2)');
  await hide();
  await page.wait(400);
  await page.shot('brief-6-onboard');

  // ---------------------------------------------------------------- pre-flight: an empty cabin; the briefing went clean
  await page.waitFor('game.state.flight.phase.id === "preflight"', 20000);
  check((await json('game.passengers()')).drawn === 0, 'still nobody in the seats during the checks');
  const run = await json('game.client.session.flight.entries.find(e => e.key === "crew_briefing").run.steps.map(s => s.status)');
  check(run.every((s) => s === 'done'), `every briefing step done: ${run}`);

  // ---------------------------------------------------------------- passengers come at boarding
  await json('game.send({ t: "skip" })');
  await page.waitFor('game.state.flight.phase.id === "boarding"', 3000);
  await page.wait(400);
  await page.waitFor('game.passengers().standing >= 1', 10000); // (they walk on one at a time through door L1; on a
  // short jet bridge (Mond's room) the first comes out of the dark about 5 s in)
  check((await json('game.passengers()')).drawn >= 1, 'the passengers come on board at boarding');

  // ---------------------------------------------------------------- a crew member who stays behind is taken to their station
  for (let i = 0; i < 8 && await ev('game.state.phase') !== 'debrief'; i++) { await json('game.send({ t: "skip" })'); await page.wait(150); }
  await page.waitFor('game.state.phase === "debrief"', 5000);
  await ev('document.querySelector("[data-do=again]").click()');
  await page.waitFor('game.state.phase === "lobby"', 3000);
  await page.waitFor('game.room().where === "room" && !game.room().fading', 4000);
  check((await json('game.room()')).offCabin, 'back in the crew room after the debrief');
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.flight?.phase?.id === "briefing"', 3000);
  await json('game.send({ t: "skip" })');
  await page.waitFor('game.state.flight.phase.id === "preflight"', 3000);
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 4000);
  room = await json('game.room()');
  check(!room.offCabin, `left behind in the crew room: taken to the station: ${JSON.stringify(room.me)}`);

  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${errs.join(' | ')}`);
  page.log('OFFLINE BRIEFING TEST PASSED');
}
