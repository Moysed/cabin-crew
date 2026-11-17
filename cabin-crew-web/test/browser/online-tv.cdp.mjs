// The TV cast (?tv=1): this page is the TV in a fresh room; a crew member joins over a raw socket (Node), walks about,
// takes L1 and starts the flight. The TV must stay out of the crew, show the crew member at their door, the crew room
// while they gather, the phase and its clock once the flight runs, flash the new phase, and cut by itself after a while.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?tv=1&room=tv-<n>&lang=en" test/browser/online-tv.cdp.mjs
const check = (ok, what) => { if (!ok) throw new Error(`FAILED: ${what}`); };

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`(async () => JSON.stringify(await (${e})))()`) ?? 'null');
  await page.waitFor('window.game?.state?.phase === "lobby" && !!game.tv()', 20000);
  const url = new URL(await ev('location.href'));
  check(await ev('document.body.classList.contains("tv") && getComputedStyle(document.getElementById("hud")).display === "none"'), 'the TV hides the player HUD');
  await page.wait(600);
  check((await json('game.state.players')).length === 0, `the TV is not crew: ${JSON.stringify(await json('game.state.players'))}`);
  check(/Waiting/.test((await json('game.tv()')).crew), 'nobody yet');
  check((await json('game.tv()')).shot === 'room', 'the crew room before the flight');

  const ws = new WebSocket(`ws://${url.host}/api/room/${url.searchParams.get('room')}?name=Ann&key=annannannannanntv01`);
  const replies = new Map();
  let n = 0;
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.n != null && replies.has(d.n)) replies.get(d.n)(d); };
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('socket failed')); setTimeout(() => j(new Error('socket timeout')), 10000); });
  const say = (msg) => new Promise((r) => { n += 1; replies.set(n, r); ws.send(JSON.stringify({ ...msg, n })); setTimeout(() => r(null), 4000); });
  const pose = setInterval(() => ws.send(JSON.stringify({ t: 's', p: [-10.95, 0, -4.95], y: Math.PI / 2, rm: 0 })), 60);
  try {
    await page.waitFor('game.others()?.some((o) => o.name === "Ann" && o.seen)', 6000);
    await say({ t: 'seat', station: 'L1' });
    await page.waitFor('/L1\\s*Ann/.test(game.tv().crew)', 4000);
    await page.shot('tv-cabin-1-lobby');
    await say({ t: 'start' });
    await page.waitFor('game.state.phase === "flight"', 6000);
    await page.waitFor('/\\d:\\d\\d/.test(game.tv().phase)', 4000);
    const tv = await json('game.tv()');
    page.log(`flight: shot ${tv.shot}, phase "${tv.phase}", flash "${tv.flash}"`);
    check(tv.shot === 'room' || tv.shot === 'follow', `the briefing is in the crew room: ${tv.shot}`);
    await page.wait(800);
    await page.shot('tv-cabin-2-briefing');
    await page.waitFor('game.tv().shot === "follow"', 16000);
    await page.shot('tv-cabin-3-follow');
  } finally {
    clearInterval(pose);
    ws.close();
  }
  page.log('tv ok');
}
