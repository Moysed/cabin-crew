// Four players in one online room: a real browser tab and three more players on plain WebSockets.
//   node test/tools/cdp.mjs "http://localhost:5175/?room=x10-team<digits>-s7&lang=th&name=Ann" test/browser/online-team.cdp.mjs
// With four real players the cruise piles up: the fire, turbulence and call bells are open at once.
// The three socket players split the fire jobs, then the debrief must show a card and an award for each
// of the four, with the tab's own card marked.
// Needs the dev server with CC_DEV=on. Throws (exit code 1) on any wrong result or page error.
import { WebSocket } from 'ws';

const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const url = new URL(process.argv[2]);
  const room = url.searchParams.get('room');
  check(/^x10-.*-s\d+$/.test(room ?? ''), `the room in the link must be a dev room like x10-team123-s7, got ${room}`);
  const ev = (expr) => page.eval(expr);
  const json = async (expr) => JSON.parse(await ev(`JSON.stringify(${expr})`) ?? 'null');
  const waitFor = async (expr, ms, what) => {
    try { await page.waitFor(expr, ms); } catch (e) { page.log(`stuck at "${what}". phase: ${await ev('game.state?.phase')} / ${await ev('game.state?.flight?.phase?.id')}`); throw e; }
  };

  // ---------------------------------------------------------------- three more players, on bare sockets
  const others = [];
  const join = async (name) => {
    const ws = new WebSocket(`ws://${url.host}/api/room/${room}?name=${name}&key=${name.toLowerCase().repeat(8).slice(0, 16)}team`);
    const me = { name, ws, id: null, state: null, replies: [], n: 0 };
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.t === 'welcome') { me.state = m.cc; me.id = m.id; }
      if (m.t === 'cc') me.state = m.state;
      if (m.t === 'cc-re') me.replies.push(m);
    });
    await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
    me.pose = setInterval(() => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 's', p: [0, 0, 0], y: 0, rm: 0 })); }, 200);
    me.ask = async (intent) => {
      me.n += 1;
      const mine = me.n;
      ws.send(JSON.stringify({ ...intent, n: mine }));
      for (let i = 0; i < 100; i++) {
        const r = me.replies.find((x) => x.n === mine);
        if (r) return r;
        await page.wait(50);
      }
      return fail(`${name}: no reply to ${JSON.stringify(intent)}`);
    };
    others.push(me);
    return me;
  };

  try {
    await waitFor('window.game?.state?.phase === "lobby"', 20000, 'the tab is in the lobby');
    const bo = await join('Bo');
    const cy = await join('Cy');
    const di = await join('Di');
    await waitFor('game.state.players.length === 4 && game.state.seats.every(s => s.player)', 10000, 'four players, four stations');
    const tabSeat = await ev('game.state.seats.find(s => s.player === game.client.id).station');
    const purser = async (intent) => {
      const who = others.find((o) => o.state?.seats.find((s) => s.station === 'L1')?.player === o.id);
      if (who) return who.ask(intent);
      await ev(`game.send(${JSON.stringify(intent)})`);
      return page.wait(150);
    };
    page.log(`lobby ok: four players, the tab at ${tabSeat}`);

    // ---------------------------------------------------------------- start, and skip to the cruise
    await purser({ t: 'start' });
    await waitFor('game.state.phase === "flight"', 5000, 'the flight starts');
    check(await ev('game.state.flight.load') === 4, 'the room counted four real players');
    for (let i = 0; i < 5 && await ev('game.state.flight.phase.id') !== 'cruise'; i++) { await purser({ t: 'skip' }); await page.wait(200); }
    await waitFor('game.state.flight.phase.id === "cruise"', 5000, 'the cruise');

    // ---------------------------------------------------------------- the pile-up: fire, turbulence and call bells at once
    await waitFor('game.state.flight.world.fire?.state === "burning" && game.state.flight.world.turbulence && game.state.flight.world.calls.length >= 2', 40000, 'the fire, the turbulence and two call bells at the same moment');
    const open = await json('game.state.flight.runs.map(r => r.key)');
    page.log(`pile-up ok: open at once: ${open.join(' ')}`);
    await page.shot('team-1-pileup');

    // three people, three fire jobs
    check((await bo.ask({ t: 'act', id: 'call_for_help' })).ok, 'Bo calls for help');
    const out = await bo.ask({ t: 'act', id: 'extinguish' });
    check(out.kind === 'step', `Bo fights the fire: ${JSON.stringify(out)}`);
    const notify = await cy.ask({ t: 'act', id: 'call_flight_deck' });
    check(notify.kind === 'step' && !notify.flags.includes('same_crew'), `Cy calls the flight deck: ${JSON.stringify(notify)}`);
    const fetch = await di.ask({ t: 'act', id: 'fetch_backup' });
    check(fetch.kind === 'step' && !fetch.flags.includes('same_crew'), `Di fetches the backup: ${JSON.stringify(fetch)}`);
    // Bo tries to do Di's job too: flagged
    await waitFor('game.state.flight.world.fire.state === "out"', 5000, 'the tab sees the fire out');
    // Cy answers a call bell while the others are at the fire
    const bell = await json('game.state.flight.world.calls.find(c => c.state === "ringing")');
    if (bell) check((await cy.ask({ t: 'act', id: 'answer_call', target: bell.seat })).ok, 'Cy answers a call bell');
    page.log('fire jobs ok: three players, three jobs');

    // ---------------------------------------------------------------- the debrief: a card and an award each
    for (let i = 0; i < 4 && await ev('game.state.phase') !== 'debrief'; i++) { await purser({ t: 'skip' }); await page.wait(300); }
    await waitFor('game.state.phase === "debrief" && game.state.result?.crew', 8000, 'the debrief');
    const r = await json('game.state.result');
    check(r.load === 4 && r.helpers === 0, `four players, no helpers: ${r.load} / ${r.helpers}`);
    check(r.crew.length === 4 && new Set(r.crew.map((c) => c.award.id)).size === 4, `four cards, four different awards: ${r.crew.map((c) => `${c.name}=${c.award.id}`).join(' ')}`);
    const award = Object.fromEntries(r.crew.map((c) => [c.name, c.award.id]));
    check(award.Bo === 'firefighter', `Bo is the firefighter: ${award.Bo}`);
    check(award.Di === 'runner', `Di ran for the backup: ${award.Di}`);
    check(award.Ann === 'sightseer', `the tab did nothing all flight: ${award.Ann}`);
    check(r.peak && r.peak.runs.length >= 4 && r.peak.ok < r.peak.total, `the pile-up is in the result, and it was not all done: ${JSON.stringify(r.peak && [r.peak.ok, r.peak.total])}`);
    const dom = await json('({ cards: document.querySelectorAll("#debrief .crew li").length, me: [...document.querySelectorAll("#debrief .crew li.me .who b")].map(b => b.textContent), peak: !!document.querySelector("#debrief .peak"), awards: [...document.querySelectorAll("#debrief .crew li")].map(li => li.dataset.award) })');
    check(dom.cards === 4 && dom.peak, `the screen shows four cards and the pile-up: ${JSON.stringify(dom)}`);
    check(dom.me.length === 1 && dom.me[0] === tabSeat, `my own card is marked: ${JSON.stringify(dom.me)}`);
    check(others.every((o) => o.state.result?.crew?.length === 4), 'every player got the same debrief');
    page.log(`debrief ok: ${r.crew.map((c) => `${c.name}=${c.award.id}`).join(' ')}`);
    await page.shot('team-2-debrief');

    const errs = await json('window.__errors ?? []');
    check(!errs.length, `page errors: ${errs.join(' | ')}`);
    page.log('ONLINE TEAM TEST PASSED');
  } finally {
    for (const o of others) { clearInterval(o.pose); try { o.ws.close(); } catch { /* gone */ } }
  }
}
