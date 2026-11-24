// Passengers walk on in boarding: their legs swing from the hip (the knee bends as a foot comes through), the
// opposite arm swings, the body bobs, and the step rate follows how far they really went (the feet do not skate).
// Stopped in the queue or at their row they stand; at the row they sit down before they turn into a seated figure.
//   node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/pax-walk.cdp.mjs
// Samples a walker for ~1.2 s: the leg angle (the shader's own formula, pax-life.js walkPose, fed with the numbers
// in the GPU buffer) must swing both ways, and metres per walk cycle must be the stride. Throws on a wrong result.
const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  const jsonA = async (e) => JSON.parse(await ev(`(async () => JSON.stringify(await (${e})))()`) ?? 'null'); // (an expression that is a promise)
  const jumpTo = (t) => ev(`(() => { const s = game.client.session; s.skipped += Math.max(0, ${t} - s.flight.t); s.tick(Date.now()); return s.flight.t; })()`);
  const skip = async () => {
    const before = await ev('game.state.flight?.phase?.id');
    await json('game.send({ t: "skip" })');
    await page.waitFor(`game.state.phase !== "flight" || game.state.flight.phase.id !== "${before}"`, 3000);
  };
  const view = async (x, z, yaw, pitch, fov = 70) => {
    await ev(`game.teleport(${x}, ${z}, ${yaw}); game.look(${yaw}, ${pitch}); game.zoom(${fov}); document.querySelectorAll("#card, #alarm").forEach(e => e.hidden = true); document.querySelector("#hud") && (document.querySelector("#hud").style.opacity = 0)`);
  };

  await page.waitFor('window.game?.state?.phase === "lobby" && !!document.querySelector("[data-do=start]")', 30000);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  while ((await ev('game.state.flight.phase.id')) !== 'boarding') await skip();
  await page.waitFor('game.room().where === "cabin" && !game.room().fading', 6000);
  const T = await json('game.client.session.flight.phaseStart');
  const arrive = await json('game.state.flight.world.boarding.arrive');
  const order = Object.entries(arrive).sort((a, b) => a[1] - b[1]);
  // a moment with a few people in the aisle: the 6th one has just stepped in
  await jumpTo(T.boarding + order[5][1] - 1.6);
  await page.wait(2500); // (the screen catches up with the room's new clock at its next snapshot)

  // ---- draw calls, one fixed view of the boarding aisle (compare before / after a change)
  await view(0, -1.4, Math.PI, -0.12);
  await page.wait(900);
  const calls = await ev('game.drawCalls()');
  page.log(`boarding view: draw calls ${calls}, triangles ${await ev('game.triangles()')}`);

  // ---- sample the walkers for ~1.2 s
  const sampleExpr = `(async () => {
    const life = await import('/src/cabin/pax-life.js');
    const p = game.passengers();
    // the numbers the GPU gets: every standing instance's paxWalk (u, walking, sitting)
    const gpu = [];
    game.three.cabin.traverse((o) => {
      const a = o.isInstancedMesh && !o.userData.isOutline && o.geometry.attributes.paxWalk;
      if (a) for (let i = 0; i < o.count; i++) gpu.push([a.getX(i), a.getY(i), a.getZ(i)]);
    });
    const walk = {};
    for (const [k, w] of Object.entries(p.walk ?? {})) walk[k] = { ...w, leg: life.walkPose(w.u, w.amt, w.sit, w.seed).hipL };
    return { t: performance.now(), walk, gpu };
  })()`;
  const samples = [];
  for (let i = 0; i < 13; i++) { samples.push(await jsonA(sampleExpr)); await page.wait(90); }
  const keys = Object.keys(samples[0].walk);
  check(keys.length >= 2, `a few passengers walking on: ${keys.join(' ')}`);
  // every walker's numbers are in the GPU buffer (the shader poses what people.js decided)
  for (const s of samples.slice(0, 3)) for (const [k, w] of Object.entries(s.walk)) {
    check(s.gpu.some((g) => (Math.abs(g[0] - w.u) < 1e-3 || Math.abs(g[0] - w.u / 0.72) < 1e-3) && Math.abs(g[1] - w.amt) < 1e-3 && Math.abs(g[2] - w.sit) < 1e-3), `${k}: its walk is in the GPU buffer ${JSON.stringify(w)}`);
  }
  // the one who went furthest in the window, walking all along
  const moved = (k) => {
    const a = samples[0].walk[k], b = samples.at(-1).walk[k];
    return a && b ? Math.hypot(b.x - a.x, b.z - a.z) : 0;
  };
  const k = keys.filter((x) => samples.every((s) => s.walk[x]?.amt > 0.95)).sort((a, b) => moved(b) - moved(a))[0];
  check(k, `someone walking the whole time: ${JSON.stringify(samples.map((s) => Object.fromEntries(Object.entries(s.walk).map(([q, w]) => [q, w.amt.toFixed(2)]))))}`);
  const legs = samples.map((s) => s.walk[k].leg);
  const secs = (samples.at(-1).t - samples[0].t) / 1000;
  let dist = 0;
  for (let i = 1; i < samples.length; i++) dist += Math.hypot(samples[i].walk[k].x - samples[i - 1].walk[k].x, samples[i].walk[k].z - samples[i - 1].walk[k].z);
  const cycles = samples.at(-1).walk[k].u - samples[0].walk[k].u;
  const speed = dist / secs, steps = (2 * cycles) / secs;
  page.log(`walker ${k}: ${dist.toFixed(2)} m in ${secs.toFixed(2)} s (${speed.toFixed(2)} m/s), ${cycles.toFixed(2)} cycles = ${steps.toFixed(2)} steps/s, ${(dist / Math.max(1e-6, 2 * cycles)).toFixed(3)} m a step`);
  page.log(`left hip angle (rad) over time: ${legs.map((a) => a.toFixed(2)).join(' ')}`);
  check(Math.max(...legs) > 0.15 && Math.min(...legs) < -0.15, `the legs swing both ways: ${legs.map((a) => a.toFixed(2)).join(' ')}`);
  let flips = 0;
  for (let i = 1; i < legs.length; i++) if (Math.sign(legs[i]) !== Math.sign(legs[i - 1])) flips++;
  check(flips >= 1, 'the leg swings forward and back again');
  check(dist > 0.5, `they really moved: ${dist.toFixed(2)} m`);
  // one walk cycle (two steps) is as long as two strides (their own: pax-life.js strideOf): the step rate follows the ground speed
  const stride = await jsonA(`import("/src/cabin/pax-life.js").then((m) => m.WALK_STEP * m.strideOf(${samples[0].walk[k].seed}))`);
  check(Math.abs(dist / (2 * cycles) - stride) < stride * 0.1, `a step is ${stride} m: ${(dist / (2 * cycles)).toFixed(3)}`);

  // ---- pictures mid-walk: from beside the aisle behind them, looking forward and across
  const at = samples.at(-1).walk[k];
  for (let i = 1; i <= 3; i++) {
    const now = (await json('game.passengers()')).walk?.[k] ?? at;
    await view(0.62, now.z + 1.55, Math.PI + 0.42, -0.2, 55);
    await page.wait(60 + i * 110);
    await page.shot(`walk-${i}`);
  }

  // ---- they stop: a passenger at their row stands, then sits down, and becomes a seated figure
  let stopped = null;
  for (let i = 0; i < 200 && !stopped; i++) { // (each one sits for 0.8 s of the last of their time at the row: look often)
    const p = await json('game.passengers()');
    stopped = Object.entries(p.walk ?? {}).find(([, w]) => w.sit > 0.02) ?? null;
    if (!stopped) await page.wait(50);
  }
  check(stopped, 'someone sits down at their row');
  page.log(`sitting down: ${stopped[0]} ${JSON.stringify(stopped[1])}`);
  check(stopped[1].amt < 0.2, `sitting, the legs are not walking: ${JSON.stringify(stopped[1])}`);
  await view(0.55, stopped[1].z + 1.3, Math.PI + 0.5, -0.3, 55);
  await page.wait(80);
  await page.shot('walk-4-sitting-down');
  await page.waitFor(`game.passengers().at["${stopped[0]}"] === "${stopped[0]}"`, 4000);

  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${errs.join(' | ')}`);
  page.log('PAX WALK TEST PASSED');
}
