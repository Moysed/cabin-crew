// Two players in one online room: a real browser tab and a second player ("Bo") on a plain WebSocket.
//   node test/tools/cdp.mjs "http://localhost:5175/?room=x10-duo<digits>-s7&lang=en&name=Ann" test/browser/online-duo.cdp.mjs
// Whoever joined first is the Purser at L1; the test does not care which of them it is.
// They arm their own doors and cross-check each other's, the tab reloads and must find Bo already there,
// then Bo leaves and a helper takes the station.
// Needs the dev server with CC_DEV=on. Throws (exit code 1) on any wrong result or page error.
import { WebSocket } from 'ws';

const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const url = new URL(process.argv[2]);
  const room = url.searchParams.get('room');
  check(/^x10-.*-s\d+$/.test(room ?? ''), `the room in the link must be a dev room like x10-duo123-s7, got ${room}`);
  const ev = (expr) => page.eval(expr);
  const json = async (expr) => JSON.parse(await ev(`JSON.stringify(${expr})`) ?? 'null');
  const tabSees = () => json('({ phase: game.state.phase, flightPhase: game.state.flight?.phase?.id, seats: game.state.seats.map(s => [s.station, s.playerName]), me: game.client.id, socket: game.client.net.ws.readyState, others: game.others() })');
  const waitFor = async (expr, ms, what) => {
    try { await page.waitFor(expr, ms); } catch (e) { page.log(`stuck at "${what}". The tab sees:`, JSON.stringify(await tabSees())); throw e; }
  };

  // ---------------------------------------------------------------- Bo, on a bare socket
  const bo = new WebSocket(`ws://${url.host}/api/room/${room}?name=Bo&key=boboboboboboboboduo1`);
  const replies = [];
  let boState = null;
  let boId = null;
  let n = 0;
  bo.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.t === 'welcome') { boState = m.cc; boId = m.id; }
    if (m.t === 'cc') boState = m.state;
    if (m.t === 'cc-re') replies.push(m);
  });
  await new Promise((res, rej) => { bo.once('open', res); bo.once('error', rej); });
  const ask = async (intent) => {
    n += 1;
    const mine = n;
    bo.send(JSON.stringify({ ...intent, n: mine }));
    for (let i = 0; i < 100; i++) {
      const r = replies.find((x) => x.n === mine);
      if (r) return r;
      await page.wait(50);
    }
    return fail(`no reply to ${JSON.stringify(intent)}`);
  };
  const pose = setInterval(() => { if (bo.readyState === WebSocket.OPEN) bo.send(JSON.stringify({ t: 's', p: [0, 0, 0], y: 0, rm: 0 })); }, 200);

  try {
    // ---------------------------------------------------------------- both in the lobby
    await waitFor('window.game?.state?.phase === "lobby" && game.state.players.length === 2', 20000, 'two players in the lobby');
    const tab = await ev('game.state.seats.find(s => s.player === game.client.id)?.station');
    await page.wait(300);
    const boSeat = boState.seats.find((s) => s.player === boId)?.station;
    check([tab, boSeat].sort().join() === 'L1,R1', `seats: tab ${tab}, Bo ${boSeat}`);
    const purserIsBo = boSeat === 'L1';
    await waitFor('game.others()?.some(o => o.name === "Bo" && o.seen && o.shown)', 5000, 'the tab draws Bo');
    page.log(`lobby ok: tab at ${tab}, Bo at ${boSeat}`);

    // ---------------------------------------------------------------- the tab reloads: Bo was there first now
    await ev('setTimeout(() => location.reload(), 50)'); // (a reload inside the call itself would leave it unanswered)
    await page.wait(400);
    await waitFor('window.game?.state?.phase === "lobby" && game.state.players.length === 2', 20000, 'back in the lobby after a reload');
    check(await ev('game.state.seats.find(s => s.player === game.client.id)?.station') === tab, 'the reload kept my station');
    await waitFor('game.others()?.some(o => o.name === "Bo" && o.seen && o.shown)', 5000, 'after the reload the tab draws Bo, who was already in the room');
    page.log('reload ok: same station, and Bo (already in the room) is drawn');

    // ---------------------------------------------------------------- start and skip to the doors
    const tabAsk = async (intent) => { await ev(`game.send(${JSON.stringify(intent)})`); await page.wait(150); };
    const asPurser = async (intent) => (purserIsBo ? ask(intent) : tabAsk(intent));
    await asPurser({ t: 'start' });
    await waitFor('game.state.phase === "flight"', 5000, 'the flight starts');
    for (let i = 0; i < 3; i++) await asPurser({ t: 'skip' });
    await waitFor('game.state.flight?.phase?.id === "doors"', 5000, 'the doors phase');
    check((await ev('game.hudText()')).includes(tab), 'the screen says which station I am');

    // ---------------------------------------------------------------- arm and cross-check, one door each
    await asPurser({ t: 'act', id: 'pa_arm_doors' });
    check((await ask({ t: 'act', id: 'arm_door', target: boSeat })).kind === 'step', 'Bo arms their door');
    await ev(`game.clickOn("${tab}:lever")`);
    await waitFor(`game.state.flight.world.doors.${tab}.armed && game.state.flight.world.doors.${boSeat}.armed`, 5000, 'both doors armed');
    await ev(`game.clickOn("${boSeat}:window")`);
    const cross = await ask({ t: 'act', id: 'crosscheck_door', target: tab });
    check(cross.kind === 'step' && !cross.flags.length, `Bo cross-checks the door the tab armed, cleanly: ${JSON.stringify(cross)}`);
    await waitFor(`game.state.flight.runs.find(r => r.id === "arm_doors")?.steps.find(s => s.key === "crosscheck:${boSeat}")?.status === "done"`, 5000, 'the tab cross-checks the door Bo armed');
    const steps = await json('game.state.flight.runs.find(r => r.id === "arm_doors").steps.filter(s => /^(arm|crosscheck):(L1|R1)$/.test(s.key))');
    check(steps.length === 4 && steps.every((s) => s.status === 'done' && !s.flags.length), `door steps: ${JSON.stringify(steps)}`);
    const by = Object.fromEntries(steps.map((s) => [s.key, s.by]));
    check(by[`arm:${tab}`] === tab && by[`arm:${boSeat}`] === boSeat && by[`crosscheck:${boSeat}`] === tab && by[`crosscheck:${tab}`] === boSeat, `who did what: ${JSON.stringify(by)}`);
    check(boState.flight.world.doors[tab].armed, 'Bo sees the door the tab armed');
    page.log('doors ok: each armed their own door and cross-checked the other');
    await page.shot('06-online-doors');

    // ---------------------------------------------------------------- Bo leaves: a helper takes the station
    clearInterval(pose);
    bo.close();
    await waitFor(`game.state.seats.find(s => s.station === "${boSeat}").player === null && game.state.players.length === 1`, 8000, 'Bo is gone and a helper has the station');
    await waitFor('game.others().length === 0', 5000, 'Bo is no longer drawn');
    const errs = await json('window.__errors ?? []');
    check(!errs.length, `page errors: ${errs.join(' | ')}`);
    page.log('ONLINE DUO TEST PASSED');
  } finally {
    clearInterval(pose);
    try { bo.close(); } catch { /* gone */ }
  }
}
