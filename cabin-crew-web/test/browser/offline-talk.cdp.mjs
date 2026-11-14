// Talking to passengers (talk.js), offline:
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/offline-talk.cdp.mjs
// In the cruise: every seated passenger can be talked to; ask around until someone admits a problem, see the label
// over their head, fix it the right way (a calm word, or the blanket / water / sick bag from the galley and locker),
// and see it solved. Pictures: the menu, an answer in its bubble.

const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const ev = (expr) => page.eval(expr);
  const json = async (expr) => JSON.parse(await ev(`JSON.stringify(${expr})`) ?? 'null');
  const errors = async () => { const e = await json('window.__errors'); if (e?.length) fail(`page errors: ${e.join(' | ')}`); };
  const skip = async () => {
    const before = await ev('game.state.flight?.phase?.id');
    check((await json('game.send({ t: "skip" })'))?.ok, 'skip ok');
    await page.waitFor(`game.state.phase !== "flight" || game.state.flight.phase.id !== "${before}"`, 2000);
  };
  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  for (let i = 0; i < 5; i++) await skip(); // -> cruise
  check(await ev('game.state.flight.phase.id') === 'cruise', 'in the cruise');
  await page.wait(400);

  const talkable = await json('game.interactables.filter(id => id.startsWith("talk:"))');
  page.log('talkable passengers:', talkable.length);
  check(talkable.length >= 15, `most passengers can be talked to (${talkable.length})`);

  // the menu
  const first = talkable[0], seat0 = first.slice(5);
  await ev(`game.clickOn("${first}")`);
  check(await ev('!!game.talkOpen'), 'the talk menu opened');
  const menu = await json('game.calls()');
  page.log('menu:', JSON.stringify(menu.map((x) => x.q)));
  check(menu.some((x) => x.q === 'need') && menu.some((x) => x.q === 'trip'), 'questions in the menu');
  const at = await json(`game.item("${first}").pos`);
  await ev(`game.teleport(0, ${at[2] - 1.3}, Math.PI); game.look(Math.PI + (${at[0]} < 0 ? -0.35 : 0.35), -0.2)`);
  await page.wait(600);
  await page.shot('talk-1-menu');
  await ev('game.call({ q: "trip" })');
  await page.waitFor(`game.passengers().bubbles["${seat0}"]`, 2000);
  page.log(`${seat0} says:`, await ev(`game.passengers().bubbles["${seat0}"]`));
  await page.wait(700);
  await page.shot('talk-2-answer');
  // their story has begun: my next question asks them to go on, and they say something new
  const first1 = await ev(`game.passengers().bubbles["${seat0}"]`);
  await ev(`game.clickOn("${first}")`);
  const menu2 = await json('game.calls()');
  check(menu2.find((x) => x.q === 'trip').label !== menu.find((x) => x.q === 'trip').label, 'the trip question changes once they have begun');
  await ev('game.call({ q: "trip" })');
  await page.waitFor(`game.passengers().bubbles["${seat0}"] !== ${JSON.stringify(first1)}`, 2000);
  page.log(`${seat0} goes on:`, await ev(`game.passengers().bubbles["${seat0}"]`));
  await page.wait(500);
  await page.shot('talk-3-goes-on');

  // ask around until someone admits a problem
  let found = null;
  for (const id of talkable) {
    await ev(`game.clickOn("${id}")`);
    await ev('game.call({ q: "need" })');
    await page.wait(60);
    const known = await json('game.state.flight.world.talk.known');
    if (known.length) { found = known[0]; break; }
  }
  check(found, 'someone had a problem to find');
  page.log('found:', JSON.stringify(found));
  await page.wait(300);
  check((await json('game.passengers().labels'))[found.seat], 'their problem shows over their head');

  // fix it the right way
  if (found.item === 'reassure') {
    await ev(`game.clickOn("talk:${found.seat}")`);
    await ev('game.call({ q: "reassure" })');
  } else {
    const pick = await json(`game.interactables.filter(id => { const it = game.item(id); return it.kind === "pickup" && it.target === "${found.item}"; })`);
    check(pick.length, `somewhere to get ${found.item}`);
    await ev(`game.clickOn("${pick[0]}")`);
    check(await ev('game.hold') === found.item, `holding ${found.item}`);
    await ev(`game.clickOn("talk:${found.seat}")`);
    check((await json('game.calls()'))[0].q === 'give', 'handing it over is first in the menu');
    await ev('game.call({ q: "give" })');
    await page.wait(200);
    check(await ev('game.hold') == null, 'the passenger took it');
  }
  await page.wait(200);
  const after = await json(`game.state.flight.world.talk.known.find(k => k.seat === "${found.seat}")`);
  check(after?.solved, 'solved');
  check(!(await json('game.passengers().labels'))[found.seat], 'the label is gone');
  page.log(`${found.seat} says:`, await ev(`game.passengers().bubbles["${found.seat}"]`));
  await errors();
  page.log('OFFLINE TALK TEST PASSED');
}
