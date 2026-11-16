// The doors by hand, offline, with a simulated controller (window.game.hand drives the same code as MR):
// the PA on the handset at my ear, the arming lever swung over along its arc (half a swing falls back), the
// cross-check by looking at the other door, and at landing the lever swung back down and the handle lifted.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/offline-doors-hands.cdp.mjs
// Throws (exit code 1) on any wrong result or page error.
const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  const hand = (h) => json(`game.hand("right", ${h === null ? 'null' : JSON.stringify(h)})`);
  const hide = () => ev('document.querySelectorAll("#card").forEach(e => e.hidden = true)');
  const step = (run, key) => json(`game.state.flight.runs.find(r => r.id === "${run}")?.steps.find(s => s.key === "${key}") ?? null`);
  const skip = async () => {
    const before = await ev('game.state.flight?.phase?.id');
    await json('game.send({ t: "skip" })');
    await page.waitFor(`game.state.phase !== "flight" || game.state.flight.phase.id !== "${before}"`, 3000);
  };
  /** Grip a thing where it is now: an open hand there, then close it. */
  const take = async (pos) => { await hand({ pos, grip: false }); await page.wait(80); await hand({ pos, grip: true }); await page.wait(120); };
  /** Swing the held lever from angle a to b in small steps, as a hand following the knob round. */
  const swing = async (a, b, n = 14) => {
    for (let i = 1; i <= n; i++) { await hand({ pos: await json(`game.knobAt("L1", ${a + ((b - a) * i) / n})`), grip: true }); await page.wait(50); }
  };
  /** Face a point (the PC look on the sim rig): yaw 0 looks down -Z. */
  const face = async (p) => {
    const me = await json('(() => { const c = game.three.camera.getWorldPosition(new game.three.camera.position.constructor()); return [c.x, c.y, c.z]; })()');
    const dx = p[0] - me[0], dy = p[1] - me[1], dz = p[2] - me[2];
    await ev(`game.look(${Math.atan2(-dx, -dz)}, ${Math.atan2(dy, Math.hypot(dx, dz))})`);
  };

  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  await skip(); await skip(); await skip(); // briefing -> pre-flight -> boarding -> doors
  check(await ev('game.state.flight.phase.id') === 'doors', `in the doors phase: ${await ev('game.state.flight.phase.id')}`);
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 4000);
  await ev('game.teleport(-0.8, -3.95, Math.PI / 2)');
  await page.wait(200);

  // ---------------------------------------------------------------- the PA on the handset at my ear
  const hsHome = await json('game.itemNow("L1:handset")');
  await take(hsHome);
  await hand({ head: [0.06, -0.02, 0.02], grip: true });
  await page.wait(200);
  const pa = (await json('game.calls()')).findIndex((c) => c.action === 'pa_arm_doors');
  check(pa >= 0, 'the PA is on my handset');
  await ev(`game.call(${pa})`);
  check((await step('arm_doors', 'announce'))?.status === 'done', 'PA announce is done');
  await hand({ pos: hsHome, grip: true }); await page.wait(80); // the handset back to its cradle, then let go
  await hand({ pos: hsHome, grip: false }); await page.wait(120);
  check(!(await json('game.hands()')).things['L1:handset'], 'hung up');

  // ---------------------------------------------------------------- the lever: half a swing falls back
  const A = (await json('game.door("L1")')).armedAt ?? Math.PI * 0.8;
  await take(await json('game.knobAt("L1", 0)'));
  check((await json('game.hands()')).right === 'L1:lever', 'the hand closes on the lever knob');
  await swing(0, A * 0.5);
  let d = await json('game.door("L1")');
  check(Math.abs(d.lever - A * 0.5) < 0.15, `the lever follows the hand: ${d.lever} vs ${A * 0.5}`);
  check(!(await ev('game.state.flight.world.doors.L1.armed')), 'halfway is not armed');
  await ev('game.look(Math.PI / 2 + 0.25, -0.35)');
  await hide();
  await page.shot('doors-1-lever-half');
  await hand({ pos: await json(`game.knobAt("L1", ${A * 0.5})`), grip: false });
  await page.wait(900);
  d = await json('game.door("L1")');
  check(Math.abs(d.lever) < 0.1, `let go halfway: it falls back down: ${d.lever}`);

  // all the way over: armed
  await take(await json('game.knobAt("L1", 0)'));
  await swing(0, A);
  await page.waitFor('game.state.flight.world.doors.L1.armed', 2000);
  check((await step('arm_doors', 'arm:L1'))?.status === 'done', 'arm L1 is done');
  await hand({ pos: await json(`game.knobAt("L1", ${A})`), grip: false });
  await page.wait(600);
  d = await json('game.door("L1")');
  check(Math.abs(d.lever - A) < 0.1, `armed: the lever stays over: ${d.lever}`);
  await hide();
  await page.shot('doors-2-armed');

  // ---------------------------------------------------------------- the cross-check: look at R1 for a moment
  // no helper crew: empty R1 is mine to arm too (by click here: the lever by hand is shown above at L1)
  await ev('game.clickOn("R1:lever")');
  await page.waitFor('game.state.flight.world.doors.R1.armed && game.glowing().includes("R1:window")', 5000);
  await hand({ head: [0.2, -0.4, -0.2], grip: false }); // (a hand in view: the MR way of checking)
  const r1 = await json('game.item("R1:window").pos');
  await face(r1);
  await page.wait(500);
  check((await step('arm_doors', 'crosscheck:R1'))?.status !== 'done', 'a glance is not a cross-check');
  await page.wait(900);
  const cc = await step('arm_doors', 'crosscheck:R1');
  check(cc?.status === 'done' && cc.by === 'L1', `looking at R1 for a moment cross-checks it: ${JSON.stringify(cc)}`);
  await hide();
  await page.shot('doors-3-crosscheck');

  // ---------------------------------------------------------------- at landing: disarm with the lever, lift the handle
  await skip(); await skip(); await skip(); // demo, take-off, cruise -> ...
  while ((await ev('game.state.flight.phase.id')) !== 'landing') await skip();
  await ev('(() => { const s = game.client.session; s.skipped += 96; s.tick(Date.now()); })()');
  await page.waitFor('game.state.flight.runs.some(r => r.id === "disarm_doors")', 3000);
  await ev('game.teleport(-0.8, -3.95, Math.PI / 2)');
  await page.wait(200);
  await take(await json(`game.knobAt("L1", ${A})`));
  check((await json('game.hands()')).right === 'L1:lever', 'the armed lever in my hand');
  await swing(A, 0);
  await page.waitFor('!game.state.flight.world.doors.L1.armed', 2000);
  check((await json('game.replies')).some((r) => r.intent?.id === 'disarm_door'), 'swung back down: the room heard disarm');
  await hand({ pos: await json('game.knobAt("L1", 0)'), grip: false });
  await page.wait(200);

  const hp = await json('game.itemNow("L1:handle")');
  await take(hp);
  check((await json('game.hands()')).right === 'L1:handle', 'the hand closes on the door handle');
  const before = await json('game.replies.length');
  await hand({ pos: [hp[0], hp[1] + 0.1, hp[2]], grip: true });
  await page.wait(150);
  d = await json('game.door("L1")');
  check(d.handle > 0.3 && !(await json('game.replies')).slice(before).some((r) => r.intent?.id === 'open_door'), `half lifted: it moves, nothing sent: ${d.handle}`);
  await ev('game.look(Math.PI / 2, -0.1)');
  await hide();
  await page.shot('doors-4-handle-half');
  await hand({ pos: [hp[0], hp[1] + 0.22, hp[2]], grip: true });
  await page.wait(250);
  check((await json('game.replies')).slice(before).some((r) => r.intent?.id === 'open_door'), 'lifted all the way: the room heard open door');
  await hand({ pos: [hp[0], hp[1] + 0.22, hp[2]], grip: false });
  await page.wait(500);
  check(Math.abs((await json('game.door("L1")')).handle) < 0.05, 'let go: the handle drops back');
  await hand(null);

  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${errs.join(' | ')}`);
  page.log('OFFLINE DOORS BY HAND TEST PASSED');
}
