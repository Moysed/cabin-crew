// Passengers and their trouble in one offline flight, through the same code paths as a player's clicks.
//   node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en&venue=happitat" test/browser/offline-passengers.cdp.mjs   (the whole cabin: 30 passengers; Mond's room plays 18)
// Boarding: the exit row (a move before asking is refused, ask, see the reason, move them), the seat mix-up
// (read both passes, the wrong one is marked, move them), the oversized bag (tag, carry, hand out at L1).
// Cruise: the drinks cart (take it, the wrong drink is refused, serve the right one), a call bell (answer, bring
// the thing), light turbulence (PA, brake the cart, fasten a belt, a coffee is a mistake).
// The offline room lives in this tab (game.client.session): the test moves its clock to each event, and in the
// cruise it stops the helper crew so that the orders it needs are still waiting.
// Throws (exit code 1) on any wrong result or page error.

const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };
const rowZ = (row) => -2.8 + (row - 1) * 0.8;
const rowOf = (seat) => Number(/^\d+/.exec(seat)[0]);
const WORDS = {
  unfit: { child: 'A child', unwilling: 'Not willing', injured: 'Injured' },
  drink: { water: 'Water', juice: 'Juice', coffee: 'Coffee' },
  need: { water: 'Water please', blanket: 'Blanket please', sickbag: 'Sick bag please' },
  source: { water: 'galley:water', blanket: 'locker:blanket', sickbag: 'locker:sickbag' },
};

export default async function (page) {
  const ev = (expr) => page.eval(expr);
  const json = async (expr) => JSON.parse(await ev(`JSON.stringify(${expr})`) ?? 'null');
  const errors = async () => { const e = await json('window.__errors'); if (e?.length) fail(`page errors: ${e.join(' | ')}`); };
  const glowing = () => json('game.glowing()');
  const ids = () => json('game.interactables');
  const pax = () => json('game.passengers()');
  const world = () => json('game.state.flight.world');
  const lastReply = () => json('game.replies.at(-1)');
  const hud = () => ev('game.hudText()');
  const skip = async () => {
    const before = await ev('game.state.flight?.phase?.id');
    const r = await json('game.send({ t: "skip" })');
    check(r?.ok, `skip ok: ${JSON.stringify(r)}`);
    await page.waitFor(`game.state.phase !== "flight" || game.state.flight.phase.id !== "${before}"`, 2000);
  };
  /** Move the room's clock to flight second t (never back). */
  const jumpTo = (t) => ev(`(() => { const s = game.client.session; s.skipped += Math.max(0, ${t} - s.flight.t); s.tick(Date.now()); return s.flight.t; })()`);
  const shot = async (name, x, z, yaw, pitch) => {
    await ev(`game.teleport(${x}, ${z}, ${yaw}); game.look(${yaw}, ${pitch}); document.querySelector("#alarm").hidden = true`);
    await page.wait(900);
    await page.shot(name);
  };

  // ---------------------------------------------------------------- lobby -> boarding
  await page.waitFor('window.game?.state?.phase === "lobby" && !!document.querySelector("[data-do=start]")', 20000);
  await page.wait(600);
  if (process.env.SEED) await ev(`game.client.session.fixedSeed = ${Number(process.env.SEED)}`); // (SEED=n: that flight again)
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  await skip(); await skip(); // -> pre-flight -> boarding
  check(await ev('game.state.flight.phase.id') === 'boarding', 'in boarding');
  // what this flight's seed decided (the offline room is in this tab)
  const fw = await json('(() => { const w = game.client.session.flight.world; return { exitRow: w.exitRow, mixup: w.mixup, bag: w.bag, orders: w.service.orders, calls: w.calls, turbulence: w.turbulence, fire: w.fire }; })()');
  const T = await json('game.client.session.flight.phaseStart');
  page.log('seed world:', await ev('game.state.flight.seed'), JSON.stringify({ unfit: fw.exitRow.unfit, mixup: fw.mixup, bag: fw.bag, calls: fw.calls, turbulence: fw.turbulence, fireAt: fw.fire.at }));

  // ---------------------------------------------------------------- passengers are drawn
  // they walk on one at a time through door L1 (world.boarding.arrive), then sit: at first only a few are in
  // (on a short jet bridge (Mond's room) the first comes out of the dark about 5 s in)
  await page.waitFor('game.passengers().drawn >= 1', 10000);
  const pIn = await pax();
  check(pIn.drawn >= 1 && pIn.drawn < 10 && pIn.standing >= 1, `boarding begins: a few walk on: ${JSON.stringify({ drawn: pIn.drawn, seated: pIn.seated, standing: pIn.standing })}`);
  // the mix-up's second passenger stands in the aisle and holds up everyone behind them (people.js, aisle.js): asked
  // to step aside as they turn up, so the queue gets past (Mond 2026-11-25)
  await jumpTo(T.boarding + fw.mixup.at + 0.2);
  check((await json(`game.send({ t: "aside", target: "stand:${fw.mixup.seat}" })`))?.ok, 'asked to step aside');
  // on until everyone has sat down (a queue held up by someone stowing a bag, or the mix-up's passenger, takes a while).
  // The oversized bag stands in the aisle from its time on and holds up whoever has to get past it: if it does, it is
  // taken out of the way here (and its own part below is skipped). The mix-up is still open: its clock is 90 s.
  let bagEarly = false;
  const tagIfBlocking = async (t) => {
    if (bagEarly || !(await json('game.passengers().aisle.blocking')).bag) return;
    page.log('the oversized bag held up', JSON.stringify((await json('game.passengers().aisle.blocking')).bag), 'at', t, ': tagged to take it out of the aisle');
    await ev('game.act("tag_bag")'); bagEarly = true;
  };
  const waitPast = async (cond, ms) => { // (page.waitFor, taking the bag out of the way if it is in it)
    for (const end = Date.now() + ms; Date.now() < end; await page.wait(200)) { if (await ev(cond)) return; await tagIfBlocking('then'); }
    await page.waitFor(cond, 1);
  };
  // (nobody walks through anybody now, so a full cabin takes up to ~130 s of the 180 s boarding: when the mix-up would
  // run out first, the full count is checked after the boarding parts instead)
  for (let t = fw.mixup.at + 2; t < Math.min(fw.mixup.at + 80, 170) && (await ev('game.passengers().seated')) < 30; t += 2) {
    await jumpTo(T.boarding + t);
    await ev('game.client.session.changed = true; game.send({ t: "noop" })'); // (a fresh snapshot carries the moved clock to the screen)
    await page.wait(60);
    await tagIfBlocking(t);
  }
  const seatedLater = (await ev('game.passengers().seated')) < 30;
  if (seatedLater) page.log(`still boarding as the mix-up runs short: ${await ev('game.passengers().seated')} seated; counted after the bag`);
  else {
    const p0 = await pax();
    // (standing 1: the seat mix-up's second passenger, if they have turned up by now)
    check(p0.seated === 30 && p0.drawn === 30 + p0.standing && p0.standing <= 1, `30 seated passengers drawn: ${JSON.stringify({ drawn: p0.drawn, seated: p0.seated, standing: p0.standing })}`);
    check((await json('game.state.flight.passengers')).every((s) => p0.at[s] === s), 'everyone sits in their own seat');
  }

  // ---------------------------------------------------------------- the exit row
  const X = fw.mixup.seat;
  let p;
  const exitRowPart = async () => {
    await jumpTo(T.boarding + 5.5);
    await page.waitFor('game.state.flight.runs.some(r => r.id === "exit_row")', 3000);
    const unfit = fw.exitRow.unfit[0];
    check((await ids()).includes(`pax:${unfit.seat}`), `exit row passenger ${unfit.seat} is an interactable`);
    check((await glowing()).includes(`pax:${unfit.seat}`), `exit row passenger ${unfit.seat} glows`);
    // a move before asking: the room refuses, the screen says so
    await ev(`game.act("reseat_passenger", "${unfit.seat}")`);
    const rej = await lastReply();
    check(rej?.ok && rej.kind === 'rejected', `a move before asking is rejected: ${JSON.stringify(rej)}`);
    await page.wait(100);
    check((await hud()).includes('Ask them first'), 'toast: ask them first');
    // ask: the reason shows over their head
    await ev(`game.clickOn("pax:${unfit.seat}")`);
    await page.waitFor(`game.state.flight.world.boarding.exitRow.find(e => e.seat === "${unfit.seat}").briefed`, 2000);
    check((await world()).boarding.exitRow.find((e) => e.seat === unfit.seat).unfit === unfit.kind, 'the room says why');
    check((await pax()).labels[unfit.seat] === WORDS.unfit[unfit.kind], `label over ${unfit.seat}: ${(await pax()).labels[unfit.seat]}`);
    // a fit one: "able and willing"
    const fit = fw.exitRow.seats.find((s) => s !== unfit.seat && s !== unfit.with); // (not the child's parent: theirs is 'With a child')
    if (!(await world()).boarding.exitRow.find((e) => e.seat === fit).briefed) await ev(`game.clickOn("pax:${fit}")`);
    await page.waitFor(`game.state.flight.world.boarding.exitRow.find(e => e.seat === "${fit}").briefed`, 2000);
    check((await pax()).labels[fit] === 'Able and willing', `label over ${fit}: ${(await pax()).labels[fit]}`);
    await shot('p1-exit-row', 0, rowZ(5) - 1.5, Math.PI, -0.22);
    // a child sits with a parent: both are asked before either is moved (the family moves together)
    if (unfit.with) {
      if (!(await world()).boarding.exitRow.find((e) => e.seat === unfit.with).briefed) await ev(`game.clickOn("pax:${unfit.with}")`);
      await page.waitFor(`game.state.flight.world.boarding.exitRow.find(e => e.seat === "${unfit.with}").briefed`, 2000);
    }
    // move the unfit one
    await ev(`game.clickOn("pax:${unfit.seat}")`);
    const mv = await lastReply();
    check(mv?.ok && mv.kind === 'step', `move reply: ${JSON.stringify(mv)}`);
    // they get up and walk there (people.js moverAt), then sit: not there at once
    await waitPast(`game.passengers().at["${unfit.seat}"] === "aisle"`, 20000); // (walking there, not there at once; going forward: after anyone still coming down the aisle)
    await waitPast(`game.passengers().at["${unfit.seat}"] === "${unfit.to}"`, 40000); // (they may wait for the aisle: aisle.js)
    check(!(await ids()).includes(`pax:${unfit.seat}`), 'the moved passenger is no longer an exit row interactable');
    page.log(`exit row ok: ${unfit.seat} (${unfit.kind}) moved to ${unfit.to}`);
    // (a child's parent is moved with them and walks a little further: everyone moved is sat down before counting the aisle)
    await waitPast('game.state.flight.world.boarding.exitRow.filter((e) => e.moved).every((e) => game.passengers().at[e.seat] === e.to)', 40000);
  };

  // ---------------------------------------------------------------- the seat mix-up
  const mixupPart = async () => {
    await jumpTo(T.boarding + fw.mixup.at + 0.5);
    // (they board at the back of the queue, so they may still be on their way in: on until they are in the cabin)
    const passUp = `game.state.flight.world.boarding.mixup && game.interactables.includes("pass:stand:${X}")`;
    for (let t = fw.mixup.at + 2; t < fw.mixup.at + 75 && !(await ev(passUp)); t += 2) {
      await jumpTo(T.boarding + t);
      await ev('game.client.session.changed = true; game.send({ t: "noop" })');
      await page.wait(60); await tagIfBlocking(t);
    }
    await page.waitFor(passUp, 3000);
    p = await pax();
    // (still boarding: others are on their feet too)
    check(p.at[`stand:${X}`] === 'aisle' && (seatedLater || (p.standing === 1 && p.drawn === 31)), `a second passenger stands in the aisle at ${X}: ${JSON.stringify(p.at)}`);
    check((await ids()).includes(`pass:sit:${X}`) && (await ids()).includes(`pax:sit:${X}`) && (await ids()).includes(`pax:stand:${X}`), 'both passes and both people are interactables');
    await ev(`game.clickOn("pass:sit:${X}")`);
    await page.waitFor('game.state.flight.world.boarding.mixup.checked.sit', 2000);
    check((await world()).boarding.mixup.wrong === null, 'one pass is not enough to know');
    await ev(`game.clickOn("pass:stand:${X}")`);
    await page.waitFor('game.state.flight.world.boarding.mixup.wrong', 2000);
    const wrong = (await world()).boarding.mixup.wrong;
    check(wrong === fw.mixup.wrong, `wrong one: ${wrong}`);
    const wrongKey = wrong.startsWith('sit:') ? X : `stand:${X}`, rightKey = wrong.startsWith('sit:') ? `stand:${X}` : X;
    p = await pax();
    check(p.labels[wrongKey] === 'Wrong seat' && p.labels[rightKey] === 'Right seat', `mix-up labels: ${JSON.stringify(p.labels)}`);
    check((await glowing()).includes(`pax:${wrong}`), 'the wrong one glows');
    await shot('p2-mixup', 0, rowZ(rowOf(X)) - 1.4, Math.PI, -0.25);
    await ev(`game.clickOn("pax:${wrong}")`);
    await page.waitFor('game.state.flight.world.boarding.mixup.resolved', 2000);
    const to = fw.mixup.to;
    // they walk to their seats (people.js moverAt): the one in the wrong seat gets up first, the other then sits
    const atX = `game.passengers().at["${X}"]`, atS = `game.passengers().at["stand:${X}"]`;
    await waitPast(wrong.startsWith('sit:') ? `${atX} === "${to}" && ${atS} === "${X}"` : `${atS} === "${to}" && ${atX} === "${X}"`, 40000); // (the one in the seat gets out of the way first; the other may walk back from the row they stepped into)
    p = await pax();
    const placed = wrong.startsWith('sit:') ? p.at[X] === to && p.at[`stand:${X}`] === X : p.at[`stand:${X}`] === to && p.at[X] === X;
    check(placed && (seatedLater || p.standing === 0), // (still boarding: others are on their feet)
      `after the move: ${JSON.stringify({ X, to, sit: p.at[X], stand: p.at[`stand:${X}`] })}`);
    page.log(`mix-up ok: ${wrong} was wrong, now in ${to}`);
    await errors();
  };
  // (still boarding: the mix-up first, before its clock runs out; an exit row passenger moved forward waits for the
  // queue coming the other way)
  if (seatedLater) { await mixupPart(); await exitRowPart(); } else { await exitRowPart(); await mixupPart(); }

  // ---------------------------------------------------------------- the oversized bag
  if (!bagEarly) {
    await jumpTo(T.boarding + fw.bag.at + 0.5);
    await page.waitFor('game.state.flight.world.boarding.bag && game.interactables.includes("bag")', 3000);
    check((await glowing()).includes('bag'), 'the bag glows');
    await ev('game.clickOn("bag")');
  }
  {
    await page.waitFor('game.state.flight.world.boarding.bag.state === "tagged"', 2000);
    check((await pax()).bag?.tagged, 'the bag shows its tag');
    check((await glowing()).includes('bag:door'), 'the hand-over spot at L1 glows');
    await ev('game.clickOn("bag")');
    check(await ev('game.hold') === 'bag', 'carrying the bag');
    check((await pax()).bag?.shown === false, 'the carried bag is not in the aisle');
    await shot('p3-bag', -0.7, -3.4, 0.85, -0.12);
    await ev('game.clickOn("bag:door")');
    await page.waitFor('game.state.flight.world.boarding.bag.state === "gone"', 2000);
    check(await ev('game.hold') === null, 'hands empty after the hand-over');
    check(!(await ids()).includes('bag'), 'the bag is gone from the cabin');
    page.log('bag ok');
    await errors();

  }
  if (seatedLater) { // (the count that waited for boarding to finish: moved passengers sit where they were moved to)
    await jumpTo(T.boarding + 170);
    await page.waitFor("game.passengers().seated >= 30 && game.passengers().standing === 0", 5000); // (31 with the mix-up's second passenger in their seat)
    const p1 = await pax(), wb = await world();
    const where = (s) => wb.boarding.exitRow.find((e) => e.seat === s && e.moved)?.to ?? (s === X && fw.mixup.wrong === `sit:${X}` ? fw.mixup.to : s);
    check(p1.seated >= 30 && (await json('game.state.flight.passengers')).every((s) => p1.at[s] === where(s)), `everyone seated by the end of boarding: ${JSON.stringify({ seated: p1.seated, standing: p1.standing })}`);
  }
  // ---------------------------------------------------------------- cruise: the drinks service
  await skip(); await skip(); await skip(); // -> doors -> take-off -> cruise
  check(await ev('game.state.flight.phase.id') === 'cruise', `in the cruise: ${await ev('game.state.flight.phase.id')}`);
  // stop the helper crew: this test needs the orders it serves later to still be waiting
  await ev('(() => { for (const n of Object.values(game.client.session.npc)) { n.todo = { key: "test-frozen" }; n.busyUntil = 1e12; } })()');
  await jumpTo(T.cruise + 10.5);
  await page.waitFor('game.state.flight.world.service && game.passengers().labels', 3000);
  await json('game.prepAll()'); // (the cart made in the galley: offline-prep-hands does that by hand)
  await page.waitFor('game.state.flight.world.service.prep.meals', 2000);
  p = await pax();
  for (const o of fw.orders) check(p.labels[o.seat] === WORDS.drink[o.drink], `order over ${o.seat}: ${p.labels[o.seat]} (wants ${o.drink})`);
  const o = fw.orders.find((x) => x.drink !== 'coffee') ?? fw.orders[0];
  check((await glowing()).includes(`pax:${o.seat}`), 'an order glows');
  await ev('game.clickOn("cart")');
  check((await json('game.cart')).pushing, 'pushing the cart');
  const z0 = rowZ(rowOf(o.seat)) + 0.6;
  await ev(`game.teleport(0, ${z0}, 0)`);
  await page.wait(400);
  const c1 = await json('game.cart');
  check(Math.abs(c1.z - (z0 - 0.8)) < 0.15 && Math.abs(c1.x) < 0.15, `the cart came with me: ${JSON.stringify(c1)}`);
  await ev('game.clickOn("cart")');
  check(!(await json('game.cart')).pushing, 'cart parked');
  // the wrong drink first
  const wd = o.drink === 'water' ? 'juice' : 'water';
  await ev(`game.clickOn("cart:${wd}")`);
  check(await ev('game.hold') === wd, `holding ${wd}`);
  await ev(`game.clickOn("pax:${o.seat}")`);
  const no = await lastReply();
  check(no && !no.ok && no.reason === 'not_now', `wrong drink reply: ${JSON.stringify(no)}`);
  await page.wait(100);
  check((await hud()).includes('That is not what they asked for'), 'toast: wrong drink');
  check(await ev('game.hold') === wd, 'still holding the wrong drink');
  // the right one
  await ev(`game.clickOn("cart:${o.drink}")`);
  await ev(`game.clickOn("pax:${o.seat}")`);
  const yes = await lastReply();
  check(yes?.ok && yes.kind === 'step', `serve reply: ${JSON.stringify(yes)}`);
  await page.waitFor(`game.state.flight.world.service.orders.find(x => x.seat === "${o.seat}").served`, 2000);
  await page.wait(100);
  check(await ev('game.hold') === null, 'the drink was handed over');
  check(!(await pax()).labels[o.seat], 'a served order shows no drink');
  await shot('p4-service', 0, z0 + 1.0, 0, -0.3);
  await page.waitFor('game.doneFx() === 0', 3000); // (the tick for the drink: three draw calls for a second and a half)
  const calls = await ev('game.drawCalls()');
  page.log(`service ok: served ${o.drink} to ${o.seat}; draw calls ${calls}`);
  check(calls < 150, `draw calls under 150: ${calls}`);
  await errors();

  // ---------------------------------------------------------------- a call bell, and light turbulence, in the order they come
  const call = fw.calls[0];
  const todo = [{ kind: 'call', t: call.at }, { kind: 'turb', t: fw.turbulence.at }].sort((a, b) => a.t - b.t);
  for (const job of todo) {
    await jumpTo(T.cruise + job.t + 0.5);
    if (job.kind === 'call') {
      await page.waitFor(`game.state.flight.world.calls.some(c => c.seat === "${call.seat}" && c.state === "ringing") && game.passengers().lights.includes("${call.seat}")`, 3000);
      check((await glowing()).includes(`pax:${call.seat}`), 'the calling passenger glows');
      await ev(`game.clickOn("pax:${call.seat}")`);
      await page.waitFor(`game.state.flight.world.calls.find(c => c.seat === "${call.seat}")?.state === "answered"`, 2000);
      await page.wait(100);
      p = await pax();
      check(p.labels[call.seat] === WORDS.need[call.need] && !p.lights.includes(call.seat), `need over ${call.seat}: ${p.labels[call.seat]} (${call.need})`);
      await ev(`game.clickOn("pax:${call.seat}")`); // bare hands: the screen says what to bring
      await ev(`game.clickOn("${WORDS.source[call.need]}")`);
      check(await ev('game.hold') === call.need, `holding ${call.need}`);
      await ev(`game.clickOn("pax:${call.seat}")`);
      const r = await lastReply();
      check(r?.ok && r.kind === 'step', `bring reply: ${JSON.stringify(r)}`);
      await page.waitFor(`!game.state.flight.world.calls.some(c => c.seat === "${call.seat}" && c.state !== "done")`, 2000);
      await page.wait(100);
      check(await ev('game.hold') === null, 'handed over');
      check((await hud()).includes('Call bell ✓'), 'toast: call bell closed');
      page.log(`call bell ok: ${call.seat} needed ${call.need}`);
    } else {
      await page.waitFor('game.state.flight.world.turbulence && game.interactables.some(i => i.startsWith("belt:"))', 3000);
      check((await glowing()).includes('cart:brake'), 'the cart brake glows');
      // the PA is a Purser call on the handset
      check((await json('game.calls()')).some((c) => c.action === 'pa_seatbelts' && c.ready), 'the handset offers the seatbelt PA');
      await ev('game.clickOn("L1:handset")');
      check(await ev('!!document.querySelector("[data-call=pa_seatbelts]")'), 'the panel shows the seatbelt PA');
      await ev('document.querySelector("[data-call=pa_seatbelts]").click()'); await ev('document.querySelector("[data-do=sendcalls]").click()'); // (tick it, then call)
      await page.waitFor('game.state.flight.runs.find(r => r.key === "turbulence")?.steps.find(s => s.key === "pa")?.status === "done"', 2000);
      await ev('game.clickOn("cart:brake")');
      await page.waitFor('game.state.flight.world.turbulence.cartBraked', 2000);
      const u = fw.turbulence.unbelted[0];
      check((await pax()).labels[u] === 'Belt open', `open belt label over ${u}`);
      await ev(`game.clickOn("belt:${u}")`);
      await page.waitFor(`game.state.flight.world.turbulence.unbelted.find(x => x.seat === "${u}").fastened`, 2000);
      check(!(await ids()).includes(`belt:${u}`), 'a fastened belt is no longer open');
      // a coffee in turbulence: served, and a mistake
      const waiting = (await world()).service.orders.filter((x) => !x.served);
      const target = waiting.find((x) => x.drink === 'coffee') ?? waiting[0];
      check(target, 'an order still waiting');
      await ev('game.clickOn("cart")');
      await ev(`game.teleport(0, ${rowZ(rowOf(target.seat)) + 0.6}, 0)`);
      await page.wait(300);
      await ev('game.clickOn("cart:coffee")');
      await ev(`game.clickOn("pax:${target.seat}")`);
      const hot = await lastReply();
      check(hot?.ok && hot.kind === 'violation', `coffee in turbulence: ${JSON.stringify(hot)}`);
      await page.wait(150);
      check((await hud()).includes('Served a hot drink in turbulence'), 'toast: the hot drink mistake');
      await ev('game.clickOn("cart")'); // park
      await shot('p5-turbulence', 0, 2.6, 0, -0.08);
      page.log(`turbulence ok: braked, ${u} fastened, coffee to ${target.seat} was a violation`);
    }
    await errors();
  }

  // ---------------------------------------------------------------- the rest of the flight still runs
  for (let i = 0; i < 6 && (await ev('game.state.phase')) === 'flight'; i++) await skip();
  await page.waitFor('game.state.phase === "debrief"', 5000);
  check((await json('game.state.debrief')).some((r) => r.status === 'never' && /hot drink/.test(r.what?.en ?? '')), 'the debrief lists the hot drink');
  await errors();
  page.log('OFFLINE PASSENGERS TEST PASSED');
}
