// Things held for real, offline, with a simulated controller (window.game.hand drives the same code as MR):
// the question card read up close, the interphone handset lifted to the ear (the line opens), taken away (it closes),
// let go (it hangs on its cord), hung back on the cradle, pulled out of the hand by the cord; the review card read
// in front of the eyes; and on a PC a click lifts the handset.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/offline-hands.cdp.mjs
// Throws (exit code 1) on any wrong result or page error.
const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  const hand = (h) => json(`game.hand("right", ${h === null ? 'null' : JSON.stringify(h)})`);
  const hide = () => ev('document.querySelectorAll("#card").forEach(e => e.hidden = true)');
  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight" && game.state.flight.phase.id === "briefing"', 5000);
  await page.wait(300);
  await ev('game.clickOn("brief:card:L1")'); // (sign in for duty first)
  await page.waitFor('game.state.flight.world.briefing.signed.L1', 3000);
  await ev('game.clickOn("brief:screen")');
  await page.waitFor('game.state.flight.world.briefing.started', 3000);
  await page.waitFor('game.room().where === "room" && !game.room().fading', 20000); // (settled at my spot before reaching)

  // ---------------------------------------------------------------- the question card: pick it up, read it
  const cardAt = await json('game.itemNow("brief:card:L1")');
  await hand({ pos: cardAt, grip: false });
  await page.wait(100);
  let h = await hand({ pos: cardAt, grip: true });
  await page.waitFor('game.hands().right === "brief:card:L1"', 2000).catch(() => {}); // (a frame or two, on a busy GPU)
  h = await json('game.hands()');
  check(h.right === 'brief:card:L1', `the hand closes on my card: ${JSON.stringify(h)}`);
  check(!h.calls, 'nothing opens until I read it');
  await hand({ head: [0, -0.08, -0.32], grip: true });
  await page.wait(900);
  h = await json('game.hands()');
  check(h.calls?.quiz === 'L1', `holding it up in front of my eyes opens my question: ${JSON.stringify(h)}`);
  await hide();
  await page.shot('hands-1-card');
  const right = await ev('game.client.session.flight.world.quiz.L1.right');
  await ev(`game.call(${right})`);
  await page.waitFor('game.state.flight.world.briefing.questions.L1.kind === "aid"', 3000); // (then the first-aid question, on the same card)
  await page.wait(200);
  check((await json('game.hands()')).calls?.quiz === 'L1', 'still held up: the first-aid question is open');
  const aidRight = await ev('game.client.session.flight.world.aid.L1.right');
  await ev(`game.call(${aidRight})`);
  await page.waitFor('game.state.flight.world.briefing.answered.L1', 3000);
  // let go over the table: it drops onto it and stays there
  const over = [cardAt[0] + 0.35, cardAt[1] + 0.25, cardAt[2]];
  await hand({ pos: over, grip: true });
  await page.wait(100);
  const was = await json('game.itemNow("brief:card:L1")');
  await hand({ pos: over, grip: false });
  await page.wait(700); // (it falls and settles: jiggle.js)
  h = await json('game.hands()');
  const lay = (await json('game.downThings()'))['brief:card:L1'];
  check(!h.right && h.things['brief:card:L1'] === 'down' && lay && Math.hypot(lay[0] - was[0], lay[2] - was[2]) < 0.01 && Math.abs(lay[1] - cardAt[1]) < 0.06,
    `let go over the table: the card lies on the table there: ${JSON.stringify({ h, lay, cardAt })}`);
  // and put back in its place
  await hand({ pos: lay, grip: false }); await page.wait(80);
  await hand({ pos: lay, grip: true }); await page.wait(120);
  check((await json('game.hands()')).right === 'brief:card:L1', 'a card set down is taken again');
  await hand({ pos: cardAt, grip: true }); await page.wait(80);
  await hand({ pos: cardAt, grip: false }); await page.wait(150);
  check(!(await json('game.hands()')).things['brief:card:L1'], 'let go at its place: it is back in its place');
  await hand(null);

  // ---------------------------------------------------------------- on board: the interphone handset
  await json('game.send({ t: "skip" })');
  await page.waitFor('game.state.flight.phase.id === "preflight"', 3000);
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 4000);
  await ev('game.teleport(-0.75, -4.15, 0); game.look(0.35, -0.15)'); // facing the front bulkhead, the cradle ahead and left
  await page.wait(300);
  const home = await json('game.itemNow("L1:handset")');
  await hand({ pos: home, grip: false });
  await page.wait(100);
  await hand({ pos: home, grip: true });
  await page.wait(150);
  h = await json('game.hands()');
  check(h.right === 'L1:handset', `the hand closes on the handset: ${JSON.stringify(h)}`);
  await hand({ head: [0.12, -0.12, -0.35], grip: true }); // held out in front: the line stays shut
  await page.wait(200);
  h = await json('game.hands()');
  check(!h.ear && !h.calls, `held out in front: no line yet: ${JSON.stringify(h)}`);
  await hide();
  await page.shot('hands-2-handset-held');
  await hand({ head: [0.06, -0.02, 0.02], grip: true }); // at my ear
  await page.wait(200);
  h = await json('game.hands()');
  check(h.ear?.station === 'L1' && h.calls?.station === 'L1', `at my ear: the line opens and my calls show: ${JSON.stringify(h)}`);
  await hand({ head: [0.25, -0.35, -0.3], grip: true }); // down again
  await page.wait(200);
  h = await json('game.hands()');
  check(!h.ear && !h.calls, `away from my ear: the line closes: ${JSON.stringify(h)}`);

  // let go in the middle of the galley: it hangs on its cord
  await hand({ head: [0.25, -0.35, -0.3], grip: false });
  await page.wait(250);
  h = await json('game.hands()');
  check(!h.right && h.things['L1:handset'] === 'hanging', `let go away from the cradle: it hangs on its cord: ${JSON.stringify(h)}`);
  const hanging = await json('game.itemNow("L1:handset")');
  check(hanging[1] < 0.8, `it hangs low: ${hanging}`);
  await ev('game.look(0.35, -0.45)');
  await hide();
  await page.wait(300);
  await page.shot('hands-3-hanging');

  // pick it up from where it hangs and hang it back on the cradle
  await hand({ pos: hanging, grip: false });
  await page.wait(100);
  await hand({ pos: hanging, grip: true });
  await page.wait(150);
  check((await json('game.hands()')).right === 'L1:handset', 'picked up from where it hangs');
  await hand({ pos: home, grip: true });
  await page.wait(100);
  await hand({ pos: home, grip: false });
  await page.wait(150);
  h = await json('game.hands()');
  const back = await json('game.itemNow("L1:handset")');
  check(!h.things['L1:handset'] && Math.hypot(back[0] - home[0], back[1] - home[1], back[2] - home[2]) < 0.005, `hung back on the cradle: ${JSON.stringify(h)} ${back}`);

  // the cord is only so long
  await hand({ pos: home, grip: true });
  await page.wait(150);
  await hand({ pos: [home[0] + 1.2, home[1] - 0.1, home[2] + 1.6], grip: true });
  await page.wait(200);
  h = await json('game.hands()');
  check(!h.right && h.things['L1:handset'] === 'hanging', `walked too far: the cord pulls it out of my hand: ${JSON.stringify(h)}`);
  await hand(null);

  // ---------------------------------------------------------------- the silent review card: read it in front of my eyes
  const rc = await json('game.itemNow("L1:card")');
  await hand({ pos: rc, grip: false });
  await page.wait(100);
  await hand({ pos: rc, grip: true });
  await page.wait(150);
  check((await json('game.hands()')).right === 'L1:card', 'the hand closes on the review card');
  const before = await json('game.replies.length');
  await hand({ head: [0, -0.05, -0.3], grip: true });
  await page.wait(600);
  check(!(await json('game.replies')).slice(before).some((r) => r.intent?.id === 'silent_review'), 'a glance is not a review');
  await page.wait(1300);
  const rev = (await json('game.replies')).slice(before).find((r) => r.intent?.id === 'silent_review');
  check(rev, 'reading it for a moment is the silent review (the room decides if it is the moment)');
  await hide();
  await page.shot('hands-4-review-card');
  await hand({ pos: rc, grip: true }); await page.wait(80);
  await hand({ pos: rc, grip: false });
  await page.wait(150);
  await hand(null);
  check(!(await json('game.hands()')).things['L1:card'], 'put back at its clip: it is on its clip');

  // ---------------------------------------------------------------- a PC: a click lifts the handset
  const hs = await json('game.itemNow("L1:handset")');
  await json(`(() => { const it = game.item("L1:handset"); return it; })()`);
  // hang it up first (it is still hanging from the cord test)
  await hand({ pos: hs, grip: false }); await page.wait(100);
  await hand({ pos: hs, grip: true }); await page.wait(150);
  await hand({ pos: home, grip: true }); await page.wait(100);
  await hand({ pos: home, grip: false }); await page.wait(150);
  await hand(null);
  await page.wait(100);
  await ev('game.clickOn("L1:handset")');
  await page.wait(200);
  h = await json('game.hands()');
  check(h.calls?.station === 'L1' && h.things['L1:handset'] === 'lifted', `a click lifts it and opens my calls: ${JSON.stringify(h)}`);
  await ev('game.look(0.35, -0.15)');
  await page.wait(200);
  await page.shot('hands-5-pc-lifted');
  await ev('document.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }))');
  await ev('game.call && document.querySelector("[data-do=closecalls]")?.click()');
  await page.wait(200);
  h = await json('game.hands()');
  check(!h.calls && !h.things['L1:handset'], `closed: back on the cradle: ${JSON.stringify(h)}`);

  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${errs.join(' | ')}`);
  page.log('OFFLINE HANDS TEST PASSED');
}
