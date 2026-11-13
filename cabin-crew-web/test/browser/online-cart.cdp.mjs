// The drinks cart is shared: a real browser tab and a second player ("Bo") on a plain WebSocket.
//   node test/tools/cdp.mjs "http://localhost:5175/?room=cart<digits>-s7&lang=en&name=Ann" test/browser/online-cart.cdp.mjs
// Bo takes the cart: the tab draws it in front of Bo and cannot take it. Bo parks it: the tab sees it there.
// The tab takes it: it follows the tab, Bo sees who has it. The tab parks it: Bo gets the spot.
// Needs the dev server with CC_DEV=on. Throws (exit code 1) on any wrong result or page error.
import { WebSocket } from 'ws';

const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const url = new URL(process.argv[2]);
  const room = url.searchParams.get('room');
  const ev = (expr) => page.eval(expr);
  const json = async (expr) => JSON.parse(await ev(`JSON.stringify(${expr})`) ?? 'null');
  const waitFor = async (expr, ms, what) => {
    try { await page.waitFor(expr, ms); } catch (e) {
      page.log(`stuck at "${what}". The tab sees:`, JSON.stringify(await json('({ phase: game.state.phase, cart: game.cart, world: game.state.flight?.world?.cart, others: game.others(), socket: game.client.net.ws.readyState })')));
      throw e;
    }
  };

  // ---------------------------------------------------------------- Bo, on a bare socket
  const bo = new WebSocket(`ws://${url.host}/api/room/${room}?name=Bo&key=bobobobobobobobocart1`);
  const replies = [];
  let boState = null;
  let boId = null;
  let n = 0;
  let boAt = [0, 0, 1];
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
  const pose = setInterval(() => { if (bo.readyState === WebSocket.OPEN) bo.send(JSON.stringify({ t: 's', p: boAt, y: 0, rm: 0 })); }, 150);
  const near = (expr, x, z, tol = 0.2) => `(() => { const c = ${expr}; return Math.abs(c.x - (${x})) < ${tol} && Math.abs(c.z - (${z})) < ${tol}; })()`;

  try {
    await waitFor('window.game?.state?.phase === "lobby" && game.state.players.length === 2', 20000, 'two players in the lobby');
    const tab = await ev('game.state.seats.find(s => s.player === game.client.id)?.station');
    await page.wait(300);
    const boSeat = boState.seats.find((s) => s.player === boId)?.station;
    check([tab, boSeat].sort().join() === 'L1,R1', `seats: tab ${tab}, Bo ${boSeat}`);
    if (boSeat === 'L1') check((await ask({ t: 'start' })).ok, 'Bo starts'); else await ev('game.send({ t: "start" })');
    await waitFor('game.state.phase === "flight" && game.state.flight.world.cart', 5000, 'the flight, with a cart');
    await waitFor('game.others()?.some(o => o.name === "Bo" && o.seen)', 5000, 'the tab draws Bo');

    // ---------------------------------------------------------------- Bo pushes it: the tab draws it in front of Bo
    check((await ask({ t: 'cart', do: 'take' })).ok, 'Bo takes the cart');
    await waitFor(`game.cart.holder === "${boSeat}" && !game.cart.pushing`, 5000, 'the tab knows Bo has the cart');
    await waitFor(near('game.cart', 0, 0.2), 6000, 'the cart is drawn 0.8 m in front of Bo (Bo at z 1 facing the nose)');
    boAt = [0, 0, 2.5];
    await waitFor(near('game.cart', 0, 1.7), 6000, 'the cart moves with Bo');
    await ev('game.teleport(0, 2.4, 0)');
    await ev('game.clickOn("cart")');
    await page.wait(400);
    check(await ev(`game.cart.holder === "${boSeat}"`), 'the tab cannot take a cart someone is pushing');
    check((await ev('game.hudText()')).includes('Someone else has the cart'), 'and it says why');
    await page.shot('c1-cart-with-bo');

    // ---------------------------------------------------------------- Bo parks it: the tab sees the spot
    check((await ask({ t: 'cart', do: 'park', x: 0.02, z: 1.7 })).ok, 'Bo parks');
    await waitFor(`game.cart.holder === null && ${near('game.cart', 0.02, 1.7, 0.05)}`, 5000, 'the tab sees the cart parked where Bo left it');

    // ---------------------------------------------------------------- the tab pushes it: it follows the tab, Bo sees who has it
    await ev('game.clickOn("cart")');
    await waitFor('game.cart.pushing === true', 5000, 'the tab is pushing the cart');
    check(boState.flight.world.cart.holder === tab, `Bo sees the tab has the cart: ${JSON.stringify(boState.flight.world.cart)}`);
    check((await ask({ t: 'cart', do: 'take' })).reason === 'taken', 'Bo cannot take it now');
    await ev('game.teleport(0, -1, 0)');
    await waitFor('Math.hypot(game.cart.x - 0, game.cart.z - (-1)) < 1.1', 5000, 'the cart came along with the tab');
    const mine = await json('game.cart');
    await ev('game.clickOn("cart")');
    await waitFor('game.cart.holder === null && !game.cart.pushing', 5000, 'the tab parked it');
    await page.wait(300);
    const seen = boState.flight.world.cart;
    check(seen.holder === null && Math.abs(seen.x - mine.x) < 0.3 && Math.abs(seen.z - mine.z) < 0.3, `Bo gets the spot: ${JSON.stringify(seen)} vs ${JSON.stringify(mine)}`);
    await page.shot('c2-cart-parked');

    const errs = await json('window.__errors ?? []');
    check(!errs.length, `page errors: ${errs.join(' | ')}`);
    page.log(`cart ok: tab at ${tab}, Bo at ${boSeat}; last parked at`, JSON.stringify(seen));
    page.log('ONLINE CART TEST PASSED');
  } finally {
    clearInterval(pose);
    try { bo.close(); } catch { /* gone */ }
  }
}
