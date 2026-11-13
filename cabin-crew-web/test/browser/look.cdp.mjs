// Pictures of the model look for the director, and the draw cost of the cabin in both looks.
//   node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/look.cdp.mjs
// One offline flight: the aisle from the front door looking aft, the L1 door station, the front galley with the cart,
// the exit row with a passenger's answer over their head, the slide fired at L1. Then the same first view in ?look=box.
// Logs draw calls and triangles for the first view in both looks. Throws on page errors.

const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };
const rowZ = (row) => -2.8 + (row - 1) * 0.8;

export default async function (page) {
  const ev = (expr) => page.eval(expr);
  const json = async (expr) => JSON.parse(await ev(`JSON.stringify(${expr})`) ?? 'null');
  const errors = async () => { const e = await json('window.__errors'); if (e?.length) fail(`page errors: ${e.join(' | ')}`); };
  const skip = async () => {
    const before = await ev('game.state.flight?.phase?.id');
    check((await json('game.send({ t: "skip" })'))?.ok, 'skip ok');
    await page.waitFor(`game.state.phase !== "flight" || game.state.flight.phase.id !== "${before}"`, 2000);
  };
  const view = async (x, z, yaw, pitch, wait = 900) => {
    await ev(`game.teleport(${x}, ${z}, ${yaw}); game.look(${yaw}, ${pitch}); (document.querySelector("#alarm") || {}).hidden = true`);
    await page.wait(wait);
  };
  const cost = async () => json('({ look: game.cabinLook, calls: game.drawCalls(), tris: game.triangles(), items: game.interactables.length })');
  const start = async () => {
    await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
    await ev('document.querySelector("[data-do=start]").click()');
    await page.waitFor('game.state.phase === "flight"', 5000);
    await skip(); // -> pre-flight checks
  };

  // ---------------------------------------------------------------- the model look
  await start();
  check(await ev('game.cabinLook') === 'model', `the page draws the models: ${await ev('game.cabinLook')}`);
  await view(-1.2, -4.0, Math.PI, -0.1, 1500);
  const model = await cost();
  page.log('MODEL first view (front door looking aft):', JSON.stringify(model));
  await page.shot('look-1-aisle');

  for (const id of await json('Object.keys(game.state.flight.world.equipment).filter(k => k.startsWith("L1:"))')) await ev(`game.clickOn("item:${id}")`);
  await view(-0.45, -2.75, 0.68, -0.25);
  await page.shot('look-2-l1-station');

  await view(0.9, -3.3, 0.45, -0.3);
  await page.shot('look-3-galley-cart');
  await errors();

  // the exit row: ask every exit row passenger; their answers show over their heads
  await skip(); // -> boarding
  const T = await json('game.client.session.flight.phaseStart');
  await ev(`(() => { const s = game.client.session; s.skipped += Math.max(0, ${T.boarding + 5.5} - s.flight.t); s.tick(Date.now()); })()`);
  await page.waitFor('game.state.flight.runs.some(r => r.id === "exit_row")', 3000);
  for (const e of await json('game.state.flight.world.boarding.exitRow')) await ev(`game.clickOn("pax:${e.seat}")`);
  await page.wait(300);
  page.log('exit row:', JSON.stringify(await json('game.state.flight.world.boarding.exitRow.map(e => e.seat + "=" + (e.unfit ?? "ok"))')));
  await view(0, rowZ(5) - 1.5, Math.PI, -0.22);
  await page.shot('look-4-exit-row');
  await errors();

  // the slide: arm L1, skip to landing, open it while still armed
  await skip(); // -> doors
  await ev('game.act("pa_arm_doors")');
  await ev('game.act("arm_door", "L1")');
  check(await ev('game.state.flight.world.doors.L1.armed'), 'L1 armed');
  for (let i = 0; i < 3; i++) await skip(); // -> take-off -> cruise -> landing

  // the landing faults (an extra picture): the first fault's row, seen from the aisle in front of it
  const faults = await json('game.state.flight.world.secure.faults.filter(f => !f.fixed).map(f => ({ id: f.id, kind: f.kind, row: f.row }))');
  page.log('faults:', JSON.stringify(faults));
  const fr = faults.find((x) => ['seatback', 'tray', 'bin', 'shade'].includes(x.kind)) ?? faults[0];
  await view(0, rowZ(fr.row) + 1.6, 0, -0.25);
  await page.shot('look-6-faults');
  await errors();

  await ev('(() => { const s = game.client.session; s.skipped += 96; s.tick(Date.now()); })()');
  await page.wait(300);
  await ev('game.clickOn("L1:handle")');
  await page.waitFor('game.state.flight.world.doors.L1.slide', 3000);
  await view(-0.2, -3.6, 1.24, -0.2, 2000);
  await page.shot('look-5-slide');
  await errors();

  // ---------------------------------------------------------------- the greybox (?look=box), same first view
  await ev('setTimeout(() => { location.href = "/?offline=1&lang=en&look=box"; }, 50)');
  await page.wait(600);
  await start();
  check(await ev('game.cabinLook') === 'box', 'the greybox with ?look=box');
  await view(-1.2, -4.0, Math.PI, -0.1, 1500);
  const box = await cost();
  page.log('BOX first view (front door looking aft):', JSON.stringify(box));
  await page.shot('look-0-box-aisle');
  await errors();
  page.log(`LOOK TEST DONE: model ${model.calls} calls ${model.tris} tris; box ${box.calls} calls ${box.tris} tris`);
}
