// The seat mix-up as it would really go (Mond 2026-12-02: "the passenger really holds it out to show you, and reacts";
// "like a simulation of the real thing"): walk up to one of them and that one (not both) turns to you and holds their
// boarding pass out in their hand, saying so; take it, hold it up and read it: the seat on it is printed and they say
// it; let go and it is back in their hand. Then the one in the seat; once both are read the one who got it wrong owns up
// and the other says so. Offline, simulated controllers (game.hand, the same code as MR).
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=th" test/browser/offline-pass-offer.cdp.mjs [outDir]
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };
const outDir = resolve(process.argv[4] || '.tmp/pass-offer');

export default async function (page) {
  mkdirSync(outDir, { recursive: true });
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  const hand = (side, h) => json(`game.hand("${side}", ${h === null ? 'null' : JSON.stringify(h)})`);
  const shot = async (name) => { await ev('document.querySelectorAll("#card, #alarm").forEach(e => e.hidden = true)'); await page.shot(name); };
  const jumpTo = (t) => ev(`(() => { const s = game.client.session; s.skipped += Math.max(0, ${t} - s.flight.t); s.tick(Date.now()); return s.flight.t; })()`);
  const skip = async () => {
    const before = await ev('game.state.flight?.phase?.id');
    await json('game.send({ t: "skip" })');
    await page.waitFor(`game.state.phase !== "flight" || game.state.flight.phase.id !== "${before}"`, 3000);
  };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const said = () => json('Object.fromEntries((game.state.flight.world.talk?.bubbles ?? []).map((b) => [b.seat, b.line.th]))');

  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('(() => { const s = game.client.session; s.fixedSeed = 17; s.join("d1", "R1 idle", "R1"); s.join("d2", "L2 idle", "L2"); s.join("d3", "R2 idle", "R2"); })()');
  await page.wait(300);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  const T = await json('game.client.session.flight.phaseStart');
  const fw = await json('(() => { const w = game.client.session.flight.world; return { mixup: w.mixup }; })()');
  while ((await ev('game.state.flight.phase.id')) !== 'boarding') await skip();
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 6000);

  const X = fw.mixup.seat;
  await jumpTo(T.boarding + fw.mixup.at + 0.5);
  const passUp = `game.state.flight.world.boarding.mixup && game.interactables.includes("pass:stand:${X}")`;
  for (let t = fw.mixup.at + 2; t < fw.mixup.at + 75 && !(await ev(passUp)); t += 2) {
    await jumpTo(T.boarding + t);
    await ev('game.client.session.changed = true; game.send({ t: "noop" })');
    await page.wait(60);
  }
  await page.waitFor(passUp, 3000);
  const seatAt = await json(`game.itemNow("pax:sit:${X}")`), standAt = await json(`game.itemNow("pax:stand:${X}")`);
  page.log('seat', X, 'sit', JSON.stringify(seatAt), 'stand', JSON.stringify(standAt), 'wrong', fw.mixup.wrong, 'to', fw.mixup.to);

  // far off: nobody holds anything out
  await ev(`game.teleport(0, ${standAt[2] - 3.2}, Math.PI); game.look(Math.PI, -0.15)`);
  await page.wait(900);
  const restStand = await json(`game.itemNow("pass:stand:${X}")`), restSit = await json(`game.itemNow("pass:sit:${X}")`);
  await shot('0-far');

  // ---- up to the one standing in the aisle (ahead of them, facing them): only they hold their pass out
  await ev(`game.teleport(0, ${standAt[2] - 1.0}, Math.PI); game.look(Math.PI, -0.25)`);
  await page.wait(1500);
  const outStand = await json(`game.itemNow("pass:stand:${X}")`), stillSit = await json(`game.itemNow("pass:sit:${X}")`);
  const eye = await json('game.eyes ? game.eyes() : null');
  page.log('stand pass rest', JSON.stringify(restStand), 'out', JSON.stringify(outStand), 'moved', dist(restStand, outStand).toFixed(3));
  check(dist(restStand, outStand) > 0.12, `the one standing holds their pass out to me (moved ${dist(restStand, outStand).toFixed(3)} m)`);
  check(dist(restSit, stillSit) < 0.05, `the one sitting waits their turn (moved ${dist(restSit, stillSit).toFixed(3)} m)`);
  const b0 = await ev(`(() => { const s = game.view?.bubbles?.() ?? null; return s; })()`);
  await shot('1-stand-offers');
  await ev(`game.look(Math.PI, 0.12)`); await page.wait(150); await shot('1b-stand-says'); await ev(`game.look(Math.PI, -0.25)`); await page.wait(150);
  void eye; void b0;

  // take it, read it: the seat on it, and they say it
  await hand('right', { pos: outStand, grip: false }); await page.wait(80);
  await hand('right', { pos: outStand, grip: true }); await page.wait(200);
  check((await json('game.hands()')).right === `pass:stand:${X}`, 'I take the pass out of their hand');
  await hand('right', { head: [0, -0.04, -0.3], grip: true });
  await page.waitFor(`game.state.flight.world.boarding.mixup.checked.stand`, 2500);
  await page.wait(400);
  const s1 = await said();
  page.log('said', JSON.stringify(s1));
  check(Object.values(s1).some((l) => l.includes(fw.mixup.wrong === `stand:${X}` ? fw.mixup.to : X)), 'they say the seat on their pass');
  await shot('2-stand-read');
  await hand('right', { head: [0, -0.04, -0.3], grip: false }); await page.wait(400);
  await hand('right', null); await page.wait(600);
  const back = await json(`game.itemNow("pass:stand:${X}")`);
  check((await json('game.hands()')).right === null, 'let go: it is not in my hand');
  check(dist(back, restStand) < 0.25, `let go: back in their hand (${dist(back, restStand).toFixed(3)} m from where they hold it)`);

  // ---- the one in the seat: from the aisle beside their row
  const sx = Math.sign(seatAt[0]) * 0.1;
  await ev(`game.teleport(${sx}, ${seatAt[2] - 0.7}, Math.PI); game.look(Math.PI + Math.sign(${seatAt[0]}) * 0.9, -0.2)`);
  await page.wait(1500);
  const outSit = await json(`game.itemNow("pass:sit:${X}")`);
  page.log('sit pass rest', JSON.stringify(restSit), 'out', JSON.stringify(outSit), 'moved', dist(restSit, outSit).toFixed(3));
  check(dist(restSit, outSit) > 0.08, `the one sitting holds their pass out to me (moved ${dist(restSit, outSit).toFixed(3)} m)`);
  await shot('3-sit-offers');
  await hand('right', { pos: outSit, grip: false }); await page.wait(80);
  await hand('right', { pos: outSit, grip: true }); await page.wait(200);
  check((await json('game.hands()')).right === `pass:sit:${X}`, 'I take the seated one\'s pass');
  await hand('right', { head: [0, -0.04, -0.3], grip: true });
  await page.waitFor(`game.state.flight.world.boarding.mixup.checked.sit`, 2500);
  await page.wait(500);
  const s2 = await said();
  page.log('said', JSON.stringify(s2));
  check(Object.keys(s2).length >= 2, 'both read: the wrong one owns up and the other answers');
  await shot('4-both-read');
  await hand('right', null); await page.wait(400);
  check((await json('game.state.flight.world.boarding.mixup.wrong')) === fw.mixup.wrong, 'the room knows who is wrong');
  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${JSON.stringify(errs).slice(0, 300)}`);
  page.log('pass offer ok');
}
