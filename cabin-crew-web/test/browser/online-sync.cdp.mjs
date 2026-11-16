// What one player moves, the others see: a real browser tab (Ann) and one more player on a bare WebSocket (Bo).
//   node test/tools/cdp.mjs "http://localhost:5175/?room=x10-sync<digits>-s7&lang=en&name=Ann" test/browser/online-sync.cdp.mjs
// Bo leaves a bin door open (a 'part' intent): it swings open on the tab, eased, and stays. Bo holds a window shade
// half down (his pose stream): it follows his hand on the tab, and when he lets go without telling the room it eases
// back. Bo pushes lav E's door, carries the coffee jug (drawn in his hand, not on its shelf as well), runs lav E's
// tap (an 'fx' intent) and puts the meal carrier in oven 1. Then the tab moves a tray by hand: Bo gets it live
// in the tab's pose stream, and the room keeps where it was left.
// Needs the dev server with CC_DEV=on. Throws (exit code 1) on any wrong result or page error.
import { WebSocket } from 'ws';

const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const url = new URL(process.argv[2]);
  const room = url.searchParams.get('room');
  check(/^x10-.*-s\d+$/.test(room ?? ''), `the room in the link must be a dev room like x10-sync123-s7, got ${room}`);
  const ev = (expr) => page.eval(expr);
  const json = async (expr) => JSON.parse(await ev(`JSON.stringify(${expr})`) ?? 'null');
  const waitFor = async (expr, ms, what) => {
    try { await page.waitFor(expr, ms); } catch (e) { page.log(`stuck at "${what}": ${await ev('JSON.stringify(game.state?.flight?.world?.parts ?? null)')}`); throw e; }
  };

  // ---------------------------------------------------------------- Bo, on a bare socket
  const ws = new WebSocket(`ws://${url.host}/api/room/${room}?name=Bo&key=bobobobobobobobosync`);
  const bo = { id: null, state: null, replies: [], n: 0, theirs: [], events: [], e: null };
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.t === 'welcome') { bo.state = m.cc; bo.id = m.id; }
    if (m.t === 'cc') bo.state = m.state;
    if (m.t === 'cc-re') bo.replies.push(m);
    if (m.t === 'cc-ev') bo.events.push(...m.events);
    if (m.t === 's' && m.e) bo.theirs.push(m.e);
  });
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  // Bo's pose, 10 a second, with what his hands move (bo.e) while it is set
  const pose = setInterval(() => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 's', p: [0, 0, 1], y: 0, rm: 0, ...(bo.e ? { e: bo.e } : {}) })); }, 100);
  const ask = async (intent) => {
    bo.n += 1;
    const mine = bo.n;
    ws.send(JSON.stringify({ ...intent, n: mine }));
    for (let i = 0; i < 100; i++) {
      const r = bo.replies.find((x) => x.n === mine);
      if (r) return r;
      await page.wait(50);
    }
    return fail(`Bo: no reply to ${JSON.stringify(intent)}`);
  };

  try {
    await waitFor('window.game?.state?.phase === "lobby"', 20000, 'the tab is in the lobby');
    await waitFor('game.state.players.length === 2', 10000, 'two players');
    check((await ask({ t: 'start' })).ok, 'the flight starts (anyone may say start: a Purser is there)');
    await waitFor('game.state.phase === "flight"', 5000, 'the flight starts');
    for (let i = 0; i < 6 && await ev('game.state.flight.phase.id') !== 'cruise'; i++) { await ask({ t: 'skip' }); await page.wait(250); }
    await waitFor('game.state.flight.phase.id === "cruise" && game.room().where === "cabin"', 8000, 'the cruise, in the cabin');
    await ev('game.teleport(0, -0.6, 0); game.look(0, 0.15)');
    check((await ask({ t: 'part', key: 'nope', u: 1 })).reason === 'bad_target', 'the room turns down a part it does not know');

    // ---------------------------------------------------------------- a bin door Bo leaves open: it swings open here
    check((await ask({ t: 'part', key: 'bin:3:-1', u: 1 })).ok, 'Bo leaves bin 3 left open');
    await waitFor('game.partMoving("bin:3:-1") === "easing"', 2000, 'the bin door swings on the tab');
    const mid = await json('game.part("bin:3:-1")');
    check(mid === 1, `it is on its way to open: ${mid}`);
    await waitFor('game.partMoving("bin:3:-1") === null', 4000, 'and it arrives');
    check(await ev('game.state.flight.world.parts["bin:3:-1"]') === 1, 'the room keeps it open');
    await page.shot('sync-1-bin');

    // ---------------------------------------------------------------- a shade in Bo's hand: it follows him, live
    bo.e = { m: [['shade:4:1', 0.5]] };
    await waitFor('game.partMoving("shade:4:1") === "theirs"', 3000, 'the shade follows Bo\'s hand');
    await page.wait(500);
    check(Math.abs(await json('game.part("shade:4:1")') - 0.5) < 0.01, 'half down, where his hand is');
    bo.e = { m: [['shade:4:1', 0.9]] };
    await waitFor('Math.abs(game.part("shade:4:1") - 0.9) < 0.01', 2000, 'his hand goes on down');
    bo.e = null; // he lets go without telling the room (he dropped out): it goes back to where the room has it
    await waitFor('game.partMoving("shade:4:1") === null && game.part("shade:4:1") === 0', 5000, 'the shade eases back up');

    // ---------------------------------------------------------------- lav E's door pushed by Bo, the jug in his hand
    const jug = await json('game.itemNow("gal:jug")');
    bo.e = { d: { E: 0.2 }, k: [['gal:jug', jug[0], jug[1] + 0.3, jug[2] + 0.4, 0, 0, 0, 1]] };
    await waitFor('game.lavDoorsNow().E > 0.15 && game.ghosts().length === 1', 3000, 'lav E folds, the jug is in Bo\'s hand');
    const g = (await json('game.ghosts()'))[0];
    check(g.hidden && Math.abs(g.at[1] - (jug[1] + 0.3)) < 0.05, `the jug is drawn in his hand, not on its shelf too: ${JSON.stringify(g)}`);
    await page.shot('sync-2-lav-jug');
    bo.e = null;
    await waitFor('game.lavDoorsNow().E === 0 && game.ghosts().length === 0', 4000, 'the door folds shut, the jug is back');
    check(await ev('game.ghosts().length === 0 && !!game.itemNow("gal:jug")'), 'the jug on its shelf again');

    // ---------------------------------------------------------------- a tap Bo runs, the carrier Bo puts in oven 1
    check((await ask({ t: 'fx', id: 'tap:E' })).ok, 'Bo runs lav E\'s tap');
    await waitFor('game.lavs().E.tap === true', 2000, 'the water runs on the tab');
    check((await ask({ t: 'part', key: 'carrier:F', u: 1 })).ok, 'Bo puts the meal carrier in oven 1');
    await waitFor('game.prep()?.box === "oven"', 3000, 'the carrier is in the oven on the tab');

    // ---------------------------------------------------------------- the tab moves a tray by hand: Bo sees it live, the room keeps it
    const key = 'tray:3C';
    const from = await json(`game.part("${key}")`);
    const at = (u) => json(`game.partGrip("${key}", ${u})`);
    await ev(`game.teleport(0, ${-2.8 + 2 * 0.8 + 0.9}, Math.PI)`); // (in the aisle behind row 3)
    await json(`game.hand("right", { pos: ${JSON.stringify(await at(from))}, grip: false })`); await page.wait(100);
    await json(`game.hand("right", { pos: ${JSON.stringify(await at(from))}, grip: true })`); await page.wait(200);
    check((await json('game.hands()')).right === `part:${key}`, `the tab's hand takes the tray: ${(await json('game.hands()')).right}`);
    bo.theirs.length = 0;
    for (let i = 1; i <= 10; i++) { await json(`game.hand("right", { pos: ${JSON.stringify(await at(i / 10))}, grip: true })`); await page.wait(60); }
    await page.wait(300);
    const seen = bo.theirs.flatMap((e) => e.m ?? []).filter((m) => m[0] === key);
    check(seen.length >= 2 && seen.at(-1)[1] > 0.8, `Bo gets the tray live: ${JSON.stringify(seen.slice(-3))}`);
    await json(`game.hand("right", { pos: ${JSON.stringify(await at(1))}, grip: false })`);
    for (let i = 0; i < 40 && bo.state?.flight?.world?.parts?.[key] !== 1; i++) await page.wait(100);
    check(bo.state?.flight?.world?.parts?.[key] === 1, `the room has the tray down for Bo: ${JSON.stringify(bo.state?.flight?.world?.parts)}`);

    // ---------------------------------------------------------------- a click on the PC swings a shade, and Bo hears of it
    const sp = await json('game.partGrip("shade:2:1", 0.6)'); // (aim at the middle of row 2's right window)
    const o = [0, sp[1], sp[2]];
    const shade = await json(`game.partClick(${JSON.stringify(o)}, ${JSON.stringify(sp.map((v, i) => v - o[i]))})`);
    check(shade === 'shade:2:1', `the click hits row 2's shade: ${shade}`);
    {
      check(await ev(`game.partMoving("${shade}")`) === 'easing', 'a click swings it over, not a jump');
      for (let i = 0; i < 40 && bo.state?.flight?.world?.parts?.[shade] !== 1; i++) await page.wait(100);
      check(bo.state?.flight?.world?.parts?.[shade] === 1, `Bo's room has the clicked shade: ${shade}`);
    }

    // ---------------------------------------------------------------- a blanket Bo sets down on the floor: it lies there for the tab
    const floorAt = [0.2, 0.08, -2.8 + 4 * 0.8];
    check((await ask({ t: 'put', id: 'locker:blanket', at: [0, ...floorAt, 0, 0, 0, 1] })).ok, 'Bo sets the blanket down in the aisle');
    await waitFor('!!game.downThings()["locker:blanket"]', 3000, 'the blanket lies in the aisle on the tab');
    const lies = await json('game.downThings()["locker:blanket"]');
    check(Math.hypot(lies[0] - floorAt[0], lies[2] - floorAt[2]) < 0.05, `where Bo put it: ${lies}`);
    await page.shot('sync-3-blanket');
    // the tab picks it up from the floor and sets it down a little further on: Bo's room has the new place
    await ev(`game.teleport(0, ${floorAt[2] - 0.6}, Math.PI)`);
    const b0 = await json('game.itemNow("locker:blanket")');
    await json(`game.hand("right", { pos: ${JSON.stringify(b0)}, grip: false })`); await page.wait(100);
    await json(`game.hand("right", { pos: ${JSON.stringify(b0)}, grip: true })`); await page.wait(200);
    check((await json('game.hands()')).right === 'locker:blanket', `the tab takes the blanket off the floor: ${(await json('game.hands()')).right}`);
    const b1 = [b0[0], b0[1] + 0.3, b0[2] + 0.5];
    for (let i = 1; i <= 6; i++) { await json(`game.hand("right", { pos: ${JSON.stringify(b0.map((v, k) => v + ((b1[k] - v) * i) / 6))}, grip: true })`); await page.wait(60); }
    for (let i = 0; i < 30 && bo.state?.flight?.world?.down?.['locker:blanket']; i++) await page.wait(100);
    check(!bo.state?.flight?.world?.down?.['locker:blanket'], "in the tab's hand: the room has it as picked up");
    await json(`game.hand("right", { pos: ${JSON.stringify(b1)}, grip: false })`);
    for (let i = 0; i < 30 && !bo.state?.flight?.world?.down?.['locker:blanket']; i++) await page.wait(100);
    const there = bo.state?.flight?.world?.down?.['locker:blanket'];
    check(there && Math.abs(there[3] - b1[2]) < 0.1, `set down again: Bo's room has it there: ${JSON.stringify(there)}`);
    // Bo puts it back in the locker, once it has come to rest on the tab (while it still settles the tab tells the
    // room each new spot, and a spot told after Bo's word would lay it down again)
    for (let i = 0, last = null, still = 0; i < 40 && still < 5; i++) {
      const p = JSON.stringify(await json('game.downThings()["locker:blanket"]'));
      still = p === last ? still + 1 : 0;
      last = p;
      await page.wait(100);
    }
    check((await ask({ t: 'put', id: 'locker:blanket', at: null })).ok, 'Bo puts the blanket away');
    await waitFor('!game.downThings()["locker:blanket"]', 3000, 'back in the locker on the tab');

    const errs = await json('window.__errors ?? []');
    check(!errs.length, `page errors: ${errs.join(' | ')}`);
    page.log('ONLINE SYNC TEST PASSED');
  } finally {
    clearInterval(pose);
    ws.close();
  }
}
