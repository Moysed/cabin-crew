// "Your next steps" one at a time (src/hud.js rowsFor): the Purser in pre-flight has ~16 equipment checks, the
// board shows 4 and a "+N" count. Checking the top one turns it into a green tick, then it leaves and the next
// row takes the free slot; a row that stays up keeps its DOM node (it never flips again).
//   node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en&motion=1" test/browser/offline-todo.cdp.mjs
// (and with motion=0: the same board, no animation)
// Throws (exit code 1) on any wrong result or page error.

const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const ev = (expr) => page.eval(expr);
  const json = async (expr) => JSON.parse(await ev(`JSON.stringify(${expr})`) ?? 'null');
  const errors = async () => { const e = await json('window.__errors'); if (e?.length) fail(`page errors: ${e.join(' | ')}`); };
  const board = () => json(`[...document.querySelectorAll('#flight .todo li')].map(li => ({ key: li.dataset.key, state: li.dataset.state, now: li.classList.contains('now'), text: li.textContent }))`);

  await page.waitFor('window.game?.state?.phase === "lobby"', 20000);
  const motion = await ev('document.documentElement.dataset.motion');
  const want = (await ev('location.search')).includes('motion=0') ? 'off' : 'on';
  check(motion === want, `?motion= decides: ${motion}, wanted ${want}`);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.flight?.phase?.id === "briefing" || game.state.phase === "flight"', 5000);
  check((await json('game.send({ t: "skip" })'))?.ok, 'skip ok');
  await page.waitFor('game.state.flight.phase.id === "preflight"', 3000);
  await page.wait(120);
  let rows = await board();
  check(rows.length > 0 && rows.length <= 4, `at most 4 rows: ${rows.length}`);
  const anim = await ev(`document.querySelector('#flight .todo li')?.getAnimations().length ?? 0`);
  page.log('rows', rows.length, 'animating', anim);
  await page.shot('01-stagger');
  await page.wait(900);

  rows = await board();
  check(rows.length === 4, `4 rows up: ${JSON.stringify(rows)}`);
  check(rows[0].now && rows.filter((r) => r.now).length === 1, `the top row is the one to do now: ${JSON.stringify(rows)}`);
  const more = await ev(`document.querySelector('#flight .more').textContent`);
  check(/^\+\d+ /.test(more), `a +N count for the rest: ${more}`);
  await page.shot('02-four');
  // tag the rows that should stay put
  await ev(`[...document.querySelectorAll('#flight .todo li')].slice(1).forEach(li => li.__keep = 1)`);

  // check the item the top row is about
  const kit = await json('Object.keys(game.state.flight.world.equipment).filter(k => k.startsWith("L1:"))');
  await ev(`game.clickOn("item:${kit[0]}")`);
  await page.wait(150);
  rows = await board();
  const done = rows.find((r) => r.state === 'done');
  check(done, `a green tick for what I checked: ${JSON.stringify(rows)}`);
  await page.shot('03-done');
  await page.wait(1300);
  rows = await board();
  check(!rows.some((r) => r.key === done.key), `the done row left: ${JSON.stringify(rows)}`);
  check(rows.length === 4, `a new row took the free slot: ${rows.length}`);
  const kept = await ev(`[...document.querySelectorAll('#flight .todo li')].filter(li => li.__keep).length`);
  check(kept === 3, `the other rows are the same nodes (no re-flip): ${kept}`);
  check(rows[0].now, 'a new row to do now on top');
  await page.shot('04-next');
  await errors();
}
