// Walking on / off on a PC (src/rig-desktop.js, src/stick-toggle.js): hold A + B a second and WASD stops walking,
// a short press does nothing, the same hold turns it back on.
//   node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=en" test/browser/offline-sticks.cdp.mjs
// Throws (exit code 1) on any wrong result or page error.

const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const ev = (expr) => page.eval(expr);
  const json = async (expr) => JSON.parse(await ev(`JSON.stringify(${expr})`) ?? 'null');
  const key = (type, code) => ev(`dispatchEvent(new KeyboardEvent('${type}', { code: '${code}' }))`);
  // walk forward a moment and say how far I went
  const walkW = async (ms = 500) => {
    const [x0, z0] = await json('game.where()');
    await key('keydown', 'KeyW'); await page.wait(ms); await key('keyup', 'KeyW');
    const [x1, z1] = await json('game.where()');
    return Math.hypot(x1 - x0, z1 - z0);
  };
  const errors = async () => { const e = await json('window.__errors'); if (e?.length) fail(`page errors: ${e.join(' | ')}`); };

  await page.waitFor('window.game?.state?.phase === "lobby"', 20000);
  check(await json('game.sticks()') === true, 'walking is on at the start');
  const on0 = await walkW();
  check(on0 > 0.05, `W walks while it is on (the control): ${on0.toFixed(2)} m`);
  await key('keydown', 'KeyS'); await page.wait(500); await key('keyup', 'KeyS');

  // a short A + B: nothing
  await key('keydown', 'KeyA'); await key('keydown', 'KeyB'); await page.wait(400);
  await key('keyup', 'KeyB'); await key('keyup', 'KeyA');
  check(await json('game.sticks()') === true, 'a short press does not switch');

  // a full second: off, and a message says so
  await key('keydown', 'KeyA'); await key('keydown', 'KeyB'); await page.wait(1300);
  check(await json('game.sticks()') === false, 'held a second: walking off');
  await page.wait(1000);
  check(await json('game.sticks()') === false, 'held on: it does not switch back');
  await key('keyup', 'KeyB'); await key('keyup', 'KeyA');
  const msg = await ev(`[...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | ')`);
  check(/Walking off/.test(msg), `a message says walking is off: ${msg}`);
  const off = await walkW();
  check(off < 0.01, `W does not walk while it is off: ${off.toFixed(3)} m`);
  await page.shot('01-off');

  page.log('off:', msg);
  await key('keydown', 'KeyA'); await key('keydown', 'KeyB'); await page.wait(1300);
  await key('keyup', 'KeyB'); await key('keyup', 'KeyA');
  check(await json('game.sticks()') === true, 'the same hold: walking back on');
  const on1 = await walkW();
  check(on1 > 0.05, `W walks again: ${on1.toFixed(2)} m`);
  page.log(`walked ${on0.toFixed(2)} m on, ${off.toFixed(3)} m off, ${on1.toFixed(2)} m on again`);
  await errors();
}
