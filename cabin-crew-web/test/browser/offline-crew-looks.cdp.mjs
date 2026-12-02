// Every crew member their own look (Mond 2026-12-02: "make them different: change the hair colour, change the
// face"): the helper crew in the crew room (normally hidden), shown side by side, each painted by crew-look.js.
// Checks the looks differ and the head sits on the body; shots for the eye.
//   CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=th" test/browser/offline-crew-looks.cdp.mjs [outDir]
const fail = (msg) => { throw new Error(msg); };
const check = (ok, msg) => { if (!ok) fail(msg); };

export default async function (page) {
  const ev = (e) => page.eval(e);
  const json = async (e) => JSON.parse(await ev(`JSON.stringify(${e})`) ?? 'null');
  await page.waitFor('window.game?.state?.phase === "lobby"', 30000);
  await ev('document.querySelector("#lobby").style.visibility = "hidden"; document.querySelectorAll("#card, #alarm, #hud").forEach(e => e.hidden = true)');
  await ev('document.querySelector("#app").style.filter = "none"'); // (the lobby dims the room behind its menu: the faces are judged in full light)
  // the helpers: groups holding a crew-f body, lined up in a row in the room, facing the camera
  const info = await json(`(() => {
    const out = [];
    game.scene.traverse((o) => { if (o.name === 'crew-f-body' && o.parent && !o.parent.isScene) out.push(o.parent); });
    const seen = [...new Set(out)];
    seen.forEach((g, i) => { g.visible = true; g.position.set(-11.6 + i * 0.75, 0, -4.6); g.rotation.set(0, 0, 0); g.updateMatrixWorld(true); });
    return seen.map((g) => {
      const head = g.children.find((c) => c.name === 'crew-f-head');
      const col = (m) => { const c = m.geometry.attributes.color; return [c.getX(0), c.getY(0), c.getZ(0)].map((v) => +v.toFixed(3)).join(','); };
      const hairOf = (m) => { const c = m.geometry.attributes.color, seen = new Map(); for (let i = 0; i < c.count; i++) { const k = [c.getX(i), c.getY(i), c.getZ(i)].map((v) => v.toFixed(3)).join(','); seen.set(k, (seen.get(k) ?? 0) + 1); } return [...seen].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k).join('|'); };
      return { look: head?.userData.look ? [head.userData.look.hair, head.userData.look.eyes, head.userData.look.skin, head.userData.look.face.a, head.userData.look.face.b, head.userData.look.face.lean].join(' ') : null, n: g.children.length, head: head ? [head.position.y, head.position.z, head.scale.x, head.scale.y].map((v) => +v.toFixed(3)) : null, top: head ? hairOf(head) : null, first: col(g.children[0]) };
    });
  })()`);
  page.log(JSON.stringify(info, null, 1));
  check(info.length >= 4, `the helper crew are there: ${info.length}`);
  check(new Set(info.map((x) => x.top)).size >= 3, 'their heads are painted differently');
  check(new Set(info.map((x) => x.look?.split(' ')[3])).size >= 2, 'their faces are not all the same one');
  check(info.every((x) => x.head[2] === 1 && x.head[3] === 1), 'no head is stretched (the faces are designed shapes, not a scale)');
  await ev('game.teleport(-10.1, -2.7, 0); game.look(0, -0.12)');
  await page.wait(700);
  await page.shot('crew-row');
  await ev('game.teleport(-10.1, -3.55, 0); game.look(0, 0.05)');
  await page.wait(500);
  await page.shot('crew-faces');
  for (let i = 0; i < info.length; i++) { // each face close up
    await ev(`game.teleport(${-11.6 + i * 0.75}, -4.12, 0); game.look(0, 0.02)`);
    await page.wait(350);
    await page.shot(`face-${i}`);
  }
  // every designed face on the same person (the first helper, in the sculpt's own colours), then her own look back
  const redress = (f) => ev(`import('/src/crew-look.js').then(({ dressCrew }) => {
    let g = null; game.scene.traverse((o) => { if (!g && o.name === 'crew-f-body' && o.parent && !o.parent.isScene) g = o.parent; });
    const head = g.children.find((c) => c.name === 'crew-f-head');
    window.__ownLook ??= head.userData.look;
    dressCrew(head, ${f ? `{ hair: 'crimson', eyes: 'blue', skin: 'light', lips: 'rose', hairLen: 1, face: { a: '${f}', b: 'classic', lean: 0 } }` : 'window.__ownLook'}, { head: true });
    const p = head.geometry.attributes.position, q = head.userData.crewSculpt.attributes.position; let n = 0;
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - q.getX(i)) + Math.abs(p.getY(i) - q.getY(i)) + Math.abs(p.getZ(i) - q.getZ(i)) > 1e-5) n++;
    return n;
  })`);
  const faces = JSON.parse(await ev(`import('/src/crew-look.js').then((m) => JSON.stringify(m.FACES))`));
  await ev('game.teleport(-11.6, -4.22, 0); game.look(0, 0.02)');
  for (const f of faces) {
    const n = await redress(f);
    check(f === 'classic' ? n === 0 : n > 300, `the ${f} face reshapes the head (corners moved: ${n})`);
    await page.wait(250);
    await page.shot(`variant-${f}`);
    await ev('game.teleport(-11.32, -4.28, 0.7); game.look(0.7, 0.02)'); // (and from the side: a face must hold up off the front too)
    await page.wait(250);
    await page.shot(`variant-${f}-side`);
    await ev('game.teleport(-11.6, -4.22, 0); game.look(0, 0.02)');
  }
  await redress(null);
  await ev('game.teleport(-10.1, -6.2, Math.PI); game.look(Math.PI, -0.1)');
  await page.wait(500);
  await page.shot('crew-backs');
  const errs = await json('window.__errors ?? []');
  check(!errs.length, `page errors: ${JSON.stringify(errs).slice(0, 300)}`);
  page.log('crew looks ok');
}
