// The tape marks, online (floor-place.js marks step, worker/layout.js), on a PC with a pretend right controller.
// The page is the host in a fresh room: floor (the controller on it, the trigger), the ghost, "Start here", then the red
// and the blue mark. A second player on a raw socket must get the layout from the room. Then the page places again:
// with the room's layout it is a joiner (no ghost), shoots the same two spots, and must land exactly where the host did.
// A new layout from the room (the raw socket sends one) moves the game by itself.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?room=marks-<n>&venue=home&lang=en" test/browser/online-marks.cdp.mjs
// (Woodshop has the same test: its own copy.)
const check = (ok, what) => { if (!ok) throw new Error(`FAILED: ${what}`); };
const near = (a, b, e = 0.01) => Math.abs(a - b) < e;

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`(async () => JSON.stringify(await (${e})))()`) ?? 'null');
  const info = () => json('game.floorInfo()');
  const settle = () => page.wait(150);
  await page.waitFor('!!window.game?.floorTest && !!game.client?.id', 30000);
  const url = new URL(await ev('location.href'));
  check((await ev('JSON.stringify(game.client.layout)')) === 'null', 'a fresh room has no layout');

  // a second player, listening
  const ws = new WebSocket(`ws://${url.host}/api/room/${url.searchParams.get('room')}?name=Bee&key=beebeebeebeebeemarkscc`);
  let got = null;
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.t === 'layout') got = d.layout; };
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('socket failed')); setTimeout(() => j(new Error('socket timeout')), 10000); });
  try {
    // ---- the host: floor, ghost, start here
    await ev('game.floorTest()');
    await settle();
    await ev('__fp.low = [0, 0.02, -0.4]; __fp.trig = true');
    await settle();
    await ev('__fp.low = null');
    let f = await info();
    check(f.step === 'place' && near(f.y, 0.02), `floor set, the ghost next: ${JSON.stringify(f)}`);
    await ev('__fp.ray = { o: [0, 1.4, 0], d: [0.5, -1.38, -1.5] }; __fp.trig = true');
    await settle();
    await ev('game.floorButton("fp:ok")');
    await settle();
    f = await info();
    check(f.running && f.step === 'red' && f.role === 'host', `online: the marks next, as the host: ${JSON.stringify(f)}`);
    const host = { p: f.p, th: f.th };
    // red 1 m ahead, blue 2 m to the right of it
    await ev('__fp.ray = { o: [0, 1.4, 0], d: [0, -1.38, -1] }; __fp.trig = true');
    await settle();
    f = await info();
    check(f.step === 'blue' && f.red && near(f.red[0], 0) && near(f.red[1], -1), `red where the ray met the floor: ${JSON.stringify(f.red)}`);
    await ev('__fp.ray = { o: [0, 1.4, 0], d: [0.2, -1.38, -1] }; __fp.trig = true'); // (20 cm off red: too close)
    await settle();
    f = await info();
    check(f.step === 'blue' && f.tooClose, 'a blue too close to red is refused');
    await ev('__fp.ray = { o: [0, 1.4, 0], d: [2, -1.38, -1] }; __fp.trig = true');
    await settle();
    f = await info();
    check(!f.running && f.layoutId, `both marks: placed, a layout sent: ${JSON.stringify(f)}`);
    await page.waitFor('!!game.client.layout', 4000);
    for (let i = 0; i < 40 && !got; i++) await page.wait(100);
    check(got && got.id === f.layoutId && got.gap > 1.9 && got.by, `the other player got the layout: ${JSON.stringify(got)}`);
    page.log(`layout ${got.id}: red ${got.red} blue ${got.blue} by ${got.by}`);

    // ---- placing again with the room's layout: a joiner, the same two spots, the same place
    await ev('game.floorTest()');
    await settle();
    await ev('__fp.low = [0.3, 0.02, -0.4]; __fp.trig = true');
    await settle();
    await ev('__fp.low = null');
    f = await info();
    check(f.step === 'red' && f.role === 'join', `with a layout, the marks straight after the floor: ${JSON.stringify(f)}`);
    await ev('__fp.ray = { o: [0, 1.4, 0], d: [0, -1.38, -1] }; __fp.trig = true');
    await settle();
    await ev('__fp.ray = { o: [0, 1.4, 0], d: [2, -1.38, -1] }; __fp.trig = true');
    await settle();
    f = await info();
    check(!f.running && near(f.p[0], host.p[0]) && near(f.p[1], host.p[1]) && near(f.th, host.th, 0.002), `the joiner lands where the host did: ${JSON.stringify({ joiner: [f.p, f.th], host })}`);

    // ---- a new layout from the room (someone placed it again, 1 m to the side): the game moves by itself
    const moved = { id: 'moved1', red: [got.red[0] + 1, 0, got.red[2]], blue: [got.blue[0] + 1, 0, got.blue[2]] };
    ws.send(JSON.stringify({ t: 'layout', layout: moved }));
    await page.waitFor('game.floorInfo().layoutId === "moved1"', 4000);
    const f2 = await info();
    check(Math.abs(Math.hypot(f2.p[0] - f.p[0], f2.p[1] - f.p[1]) - 1) < 0.01, `moved 1 m: ${JSON.stringify([f.p, f2.p])}`);
    ws.send(JSON.stringify({ t: 'layoutClear' }));
    await page.waitFor('game.client.layout === null', 4000);
  } finally {
    ws.close();
  }
  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${JSON.stringify(errs)}`);
  page.log('marks ok');
}
