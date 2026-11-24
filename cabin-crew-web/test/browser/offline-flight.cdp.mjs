// One offline flight in a browser tab, through the same code paths as a player's clicks.
//   node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/offline-flight.cdp.mjs
// Lobby -> start -> skip to the doors -> PA on the handset, arm my door with the lever, cross-check the
// opposite door through its window, report it on the handset -> a wrong touch -> skip to the debrief.
// Throws (exit code 1) on any wrong result or page error.

const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const ev = (expr) => page.eval(expr);
  const json = async (expr) => JSON.parse(await ev(`JSON.stringify(${expr})`) ?? 'null');
  const errors = async () => { const e = await json('window.__errors'); if (e?.length) fail(`page errors: ${e.join(' | ')}`); };
  const step = async (run, key) => json(`game.state.flight.runs.find(r => r.id === '${run}')?.steps.find(s => s.key === '${key}')`);

  // ---------------------------------------------------------------- lobby
  await page.waitFor('window.game?.state?.phase === "lobby"', 20000);
  await page.wait(600);
  const lobby = await ev('document.querySelector("#lobby").innerText');
  for (const st of ['L1', 'R1', 'L2', 'R2']) check(lobby.includes(st), `lobby lists ${st}`);
  check(lobby.split('\n').filter((l) => l.trim() === 'empty').length === 3, `lobby shows 3 empty stations: ${lobby}`);
  check(await ev('game.state.seats.find(s => s.player === game.client.id)?.station') === 'L1', 'I sit at L1');
  check(await ev('!document.querySelector("[data-do=start]").disabled'), 'start is enabled with a Purser');
  page.log('lobby ok; interactables:', await ev('game.interactables.length'), 'draw calls:', await ev('game.drawCalls()'));
  await page.shot('01-lobby');

  // ---------------------------------------------------------------- start and skip to the doors
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  // skip, then wait for the phase to change: the core's skip can land a hair before the next phase start
  // (floating point), and the room's next tick (250 ms) finishes the move
  const skip = async () => {
    const before = await ev('game.state.flight?.phase?.id');
    const r = await json('game.send({ t: "skip" })');
    check(r?.ok, `skip ok: ${JSON.stringify(r)}`);
    await page.waitFor(`game.state.phase !== "flight" || game.state.flight.phase.id !== "${before}"`, 2000);
  };
  await skip(); // -> pre-flight checks

  // ---------------------------------------------------------------- equipment check on my rack (tier 2)
  check(await ev('game.state.flight.phase.id') === 'preflight', 'in pre-flight');
  const kit = await json('Object.keys(game.state.flight.world.equipment).filter(k => k.startsWith("L1:"))');
  check(kit.length === 4, `L1 has 4 items: ${kit}`);
  for (const id of kit) {
    check((await json('game.glowing()')).includes(`item:${id}`), `${id} glows`);
    await ev(`game.clickOn("item:${id}")`);
  }
  check(await ev('Object.entries(game.state.flight.world.equipment).filter(([k]) => k.startsWith("L1:")).every(([, v]) => v.checked)'), 'all L1 items checked');
  page.log('L1 defects:', await json('Object.entries(game.state.flight.world.equipment).filter(([, v]) => v.defect).map(([k, v]) => k + "=" + v.defect)'));
  await skip(); await skip(); // -> boarding -> doors
  check(await ev('game.state.flight.phase.id') === 'doors', `in the doors phase: ${await ev('game.state.flight.phase.id')}`);
  check(await ev('game.state.flight.world.doors.L1.open') === false, 'the gate agent shut L1');

  // ---------------------------------------------------------------- PA on the handset
  check((await json('game.glowing()')).includes('L1:handset'), 'my handset glows for the PA');
  await ev('game.clickOn("L1:handset")');
  check(await ev('!document.querySelector("#calls").hidden'), 'the call panel is open');
  check(await ev('!!document.querySelector("[data-call=pa_arm_doors]")'), 'the panel offers the PA');
  const calls = await ev('document.querySelector("#calls").innerText');
  check(calls.includes('PA: arm doors'), `panel text: ${calls}`);
  await page.shot('03-handset-panel');
  await ev('document.querySelector("[data-call=pa_arm_doors]").click()'); await ev('document.querySelector("[data-do=sendcalls]").click()'); // (tick it, then call)
  check((await step('arm_doors', 'announce'))?.status === 'done', 'PA announce is done');
  check(await ev('document.querySelector("#calls").hidden'), 'the panel closed after the call');

  // ---------------------------------------------------------------- arm my door with the lever
  check((await json('game.glowing()')).includes('L1:lever'), 'my lever glows');
  await ev('game.clickOn("L1:lever")');
  const armReply = await json('game.replies.at(-1)');
  check(armReply?.ok && armReply.kind === 'step', `arm reply: ${JSON.stringify(armReply)}`);
  check(await ev('game.state.flight.world.doors.L1.armed') === true, 'L1 is armed in the world');
  // no helper crew: the empty stations' doors are mine to arm too
  for (const d of ['R1', 'L2', 'R2']) {
    check((await json('game.glowing()')).includes(`${d}:lever`), `the empty ${d} lever glows for me`);
    await ev(`game.clickOn("${d}:lever")`);
  }
  check(await ev('["R1","L2","R2"].every(d => game.state.flight.world.doors[d].armed)'), 'I armed R1 L2 R2');
  page.log('armed the empty stations R1 L2 R2');

  // ---------------------------------------------------------------- cross-check R1 through its window
  check((await json('game.glowing()')).includes('R1:window'), `R1 window glows: ${await json('game.glowing()')}`);
  await ev('game.teleport(1.0, -3.9, -Math.PI / 2)'); // walk to R1 (the room does not check reach yet)
  await ev('game.clickOn("R1:window")');
  const cc = await step('arm_doors', 'crosscheck:R1');
  check(cc?.status === 'done' && cc.by === 'L1', `cross-check R1 done by me: ${JSON.stringify(cc)}`);

  // report it on the handset
  await ev('game.clickOn("R1:handset")');
  check(await ev('!!document.querySelector(\'[data-call="report_door:R1"]\')'), 'the panel offers the R1 report');
  await ev('document.querySelector(\'[data-call="report_door:R1"]\').click()'); await ev('document.querySelector("[data-do=sendcalls]").click()'); // (tick it, then call)
  check((await step('arm_doors', 'report:R1'))?.status === 'done', 'R1 report is done');

  // a wrong touch: the door handle is inert now (not_now), and the HUD says so
  await ev('game.clickOn("L1:handle")');
  const nn = await json('game.replies.at(-1)');
  check(nn && !nn.ok && nn.reason === 'not_now', `handle reply: ${JSON.stringify(nn)}`);
  await page.wait(150);
  const hud = await ev('game.hudText()');
  check(hud.includes('Doors and demo'), 'HUD shows the phase');
  check(hud.includes('You are L1'), 'HUD shows my station');
  check(hud.includes('Nothing to do with that right now'), 'HUD toast for not_now');
  check(/✓/.test(hud), 'HUD shows a done toast');
  page.log('doors HUD:\n' + hud.split('\n').slice(0, 14).join('\n'));

  // a view of the front: both front doors, the demo stand and the galley
  await ev('game.teleport(0, -2.2, 0); game.look(0, -0.15)');
  await page.wait(1200);
  page.log('draw calls in the cabin:', await ev('game.drawCalls()'));
  await page.shot('02-cabin-doors');
  await errors();

  // ---------------------------------------------------------------- cruise: the battery fire (tier 3)
  await skip(); await skip(); // -> take-off -> cruise
  check(await ev('game.state.flight.phase.id') === 'cruise', `in the cruise: ${await ev('game.state.flight.phase.id')}`);
  // jump the room's clock to the fire (dev only: the local room's session is in this tab)
  await ev('(() => { const s = game.client.session; s.skipped += s.flight.world.fire.at + 1; s.tick(Date.now()); })()');
  // (the local room's snapshot shares the live world object, so wait for the screen's own fire, not just the state)
  await page.waitFor('game.state.flight.world.fire?.state === "burning" && game.interactables.includes("fire")', 3000);
  await ev('game.clickOn("item:R1:extinguisher")');
  check(await ev('game.hold') === 'extinguisher', 'holding the extinguisher');
  await ev('game.clickOn("fire")');
  await page.waitFor('game.state.flight.world.fire.state === "out"', 2000);
  await ev('game.clickOn("galley:water")');
  check(await ev('game.hold') === 'water', 'holding water');
  await ev('game.clickOn("fire")');
  await page.waitFor('game.state.flight.world.fire.state === "cooled"', 2000);
  page.log('fire: out and cooled');

  // ---------------------------------------------------------------- landing: cabin secure faults (tier 2)
  await skip(); // -> landing (secure_landing opens at once)
  const faults = await json('game.state.flight.world.secure?.faults ?? []');
  check(faults.length === 5, `5 landing faults: ${JSON.stringify(faults)}`);
  const ids = await json('game.interactables');
  check(faults.every((x) => ids.includes(`fault:${x.id}`)), 'every fault is an interactable');
  await ev(`game.clickOn("fault:${faults[0].id}")`);
  check(await ev(`game.state.flight.world.secure.faults.find(x => x.id === "${faults[0].id}").fixed`), 'fault fixed in the world');
  check(!(await json('game.interactables')).includes(`fault:${faults[0].id}`), 'a fixed fault is gone from the cabin');
  await ev('game.clickOn("galley")');
  check(await ev('game.state.flight.world.secure.galley'), 'galley secured');
  check((await json('game.calls()')).some((c) => c.action === 'report_secure' && !c.ready), 'a too-early "cabin secure" is still offered');

  // ---------------------------------------------------------------- the slide accident (tier 1)
  // landing + 95 s: disarm doors opens; opening L1 while it is still armed fires the slide
  await ev('(() => { const s = game.client.session; s.skipped += 96; s.tick(Date.now()); })()');
  await page.waitFor('game.state.flight.runs.some(r => r.id === "disarm_doors") && game.state.flight.hints.some(h => h.action === "pa_disarm_doors")', 3000);
  check(await ev('game.state.flight.world.doors.L1.armed'), 'L1 still armed');
  await ev('game.clickOn("L1:handle")');
  check(await ev('game.state.flight.world.doors.L1.slide && game.state.flight.world.doors.L1.open'), 'the slide fired and the door is open');
  await page.waitFor('!document.querySelector("#alarm").hidden && document.querySelector("#alarm").innerText.includes("slide")', 2000);
  await ev('game.teleport(-0.6, -2.9, Math.PI / 2 - 0.35); game.look(Math.PI / 2 - 0.35, -0.1)');
  await page.wait(1500);
  await page.shot('05-slide');
  await errors();

  // ---------------------------------------------------------------- on to the debrief
  for (let i = 0; i < 6 && (await ev('game.state.phase')) === 'flight'; i++) await skip();
  await page.waitFor('game.state.phase === "debrief"', 5000);
  await page.wait(300);
  check(await ev('!document.querySelector("#debrief").hidden'), 'debrief is shown');
  const starsText = await ev('document.querySelector("#debrief .stars").dataset.stars');
  check(/^[★☆]{3}$/.test(starsText), `three star marks: ${starsText}`);
  const result = await json('game.state.result');
  check(['safety', 'teamwork', 'passengers'].every((k) => typeof result.scores[k] === 'number'), 'three scores');
  const rows = await ev('document.querySelectorAll("#debrief .rows li").length');
  // the screen groups rows with the same reason and writes a repeat once with "xN": count them back
  const items = await ev('[...document.querySelectorAll("#debrief .rows .item")].reduce((n, e) => n + Number(/ x(\\d+)$/.exec(e.textContent)?.[1] ?? 1), 0)');
  check(rows > 0 && items === (await ev('game.state.debrief.length')), `debrief: ${rows} entries, ${items} of the room's rows on screen`);
  check(await ev('[...document.querySelectorAll("#debrief .rows .why")].every(e => e.textContent.trim().length > 5)'), 'every row says why');
  const dtext = await ev('document.querySelector("#debrief").innerText');
  check(dtext.includes('Safety') && dtext.includes('Teamwork') && dtext.includes('Passengers'), 'score names shown');
  page.log(`debrief: ${result.stars} stars, grade ${result.grade}, ${rows} rows`);
  await page.shot('04-debrief');
  await errors();

  // ---------------------------------------------------------------- the same screen in Thai (the default)
  await ev('setTimeout(() => { location.href = "/?offline=1"; }, 50)'); // (navigating inside the call itself would leave it unanswered)
  await page.wait(500);
  await page.waitFor('window.game?.state?.phase === "lobby"', 20000);
  await ev('document.querySelector("[data-do=start]").click()');
  for (let i = 0; i < 3; i++) await skip();
  await ev('game.clickOn("L1:handset")');
  await page.wait(300);
  const th = await ev('game.hudText()');
  check(/[\u0E00-\u0E7F]/.test(th), 'Thai words on screen');
  check(!th.includes('\u00B7'), 'no middle dot anywhere');
  const commas = th.split('\n').filter((l) => l.includes(',') && /[\u0E00-\u0E7F]/.test(l));
  if (commas.length) page.log('Thai lines with commas:', commas);
  await page.shot('06-thai-handset');
  await errors();
  page.log('OFFLINE FLIGHT TEST PASSED');
}
