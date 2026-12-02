// The security search by looking (search-look.js, MOY-42), offline on a PC as R1 (rows 1-4):
//   node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=th&venue=happitat" test/browser/offline-search-look.cdp.mjs   (the whole cabin: its seeds are pinned to 8 rows; Mond's room plays 4)
// A seat pocket counts after a held look from the aisle; under a seat only crouched (C held); a glance does not count.
// Throws (exit code 1) on any wrong result or page error.
import { rowZ } from '../../src/cabin/layout.js';

const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  // (a flight needs a Purser: a second player in this tab's room takes L1, I take R1)
  await ev('game.send({ t: "seat", station: "R1" })');
  await ev('game.client.session.join("p2", "Pat"); game.client.session.intent("p2", { t: "seat", station: "L1" }, Date.now())');
  await page.waitFor('game.lookState().station === "R1" && game.state.seats.find((s) => s.station === "L1")?.player === "p2"', 3000);
  await ev('document.querySelector("[data-do=start]").click()');
  await page.waitFor('game.state.phase === "flight"', 5000);
  await ev('game.send({ t: "skip" })');
  await page.waitFor('game.state.flight.phase.id === "preflight"', 5000);
  const opened = () => json('game.state.flight.world.opened["zone:rows1"] ?? []');

  // stand in the aisle by row 2 and aim at a point (cabin frame) from eye height `eye`
  const aim = async (x, y, z, eye = 1.6) => {
    const me = { x: 0, z: rowZ(2) + 0.35 };
    const dx = x - me.x, dz = z - me.z, dy = y - eye;
    await ev(`game.teleport(${me.x}, ${me.z}, 0); game.look(${Math.atan2(-dx, -dz)}, ${Math.atan2(dy, Math.hypot(dx, dz))})`);
  };
  const pocket = [1.05, 0.55, rowZ(2) - 0.5], under = [1.05, 0.12, rowZ(2) - 0.05];
  await aim(0, 1, 0);
  await page.waitFor('game.lookState().where === "cabin" && game.lookState().keys?.length === 16', 8000);

  // a glance (shorter than the dwell) does not count
  await aim(...pocket);
  await page.wait(250);
  check(!(await opened()).includes('pocket:2:1'), 'a glance is not a search');
  await page.wait(150);
  console.log('state', JSON.stringify(await json('game.lookState()')), JSON.stringify(await json('game.where()')));
  await page.shot('look-1-pocket-filling');
  await page.wait(600);
  console.log('replies', JSON.stringify(await json('game.replies.filter((r) => r.intent?.t === "look")')));
  await page.waitFor('(game.state.flight.world.opened["zone:rows1"] ?? []).includes("pocket:2:1")', 3000);

  // under the seat: standing, nothing; crouched (C held), it counts
  await aim(...under);
  await page.wait(1200);
  check(!(await opened()).includes('under:2:1'), 'no looking under a seat standing up');
  await ev('dispatchEvent(new KeyboardEvent("keydown", { code: "KeyC" }))');
  await page.wait(500);
  await aim(under[0], under[1], under[2], await ev('game.camera?.position?.y ?? 1.0'));
  await page.wait(350);
  await page.shot('look-2-under-crouched');
  await page.waitFor('(game.state.flight.world.opened["zone:rows1"] ?? []).includes("under:2:1")', 3000);
  await ev('dispatchEvent(new KeyboardEvent("keyup", { code: "KeyC" }))');
  const o = await opened();
  // (crouched by row 2, the back of row 3's seat is in the line of sight too: a held look there counts, it was seen)
  check(o.includes('pocket:2:1') && o.includes('under:2:1') && !o.some((k) => k.endsWith(':-1')), `the two looked at, nothing across the aisle: ${o}`);
  console.log('opened', o);
}
