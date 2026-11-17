// Place the game on your real floor by hand (Mond 2026-11-17: "ตั้งค่าพื้นห้อง", picked "place it by hand"). In MR, before
// play: a ghost outline of the game's floor plan (walls, bench, doors: the game draws it) lies on your real floor. Point
// the right controller at the floor and pull its trigger to put it there; either stick turns it; "Start here" plays. The
// spot you put down is where the game's `spot` (where you stand at the start, facing its way) lies in your room.
// On a Quest that can keep anchors (SavedRoom, sdk/xr/saved-room.js) the place is saved on the headset: next time the
// ghost waits where you left it, and "Start here" is all it takes. (Same file in Woodshop and Cabin Crew: copied, not shared;
// a fix in one goes to the other by hand.)
//   const fp = createFloorPlace({ scene, camera, ghost, spot, words, saved });
//   fp.start(input)   input: { ray(side), stick(side), btn(side, name), headYaw(), pulse?(side, k, ms) } (an MrSession is one)
//   every frame while fp.running: fp.update(dt) (the game freezes its own sticks and hides the world meanwhile)
//   rig = fp.rigFor({ x, z, yaw })   where the rig goes so that game spot stands on the placed floor spot
import * as THREE from 'three';
import { Panel } from './sdk/xr/panel.js';

const TURN_SPEED = 1.6; // rad/s at full stick
const AMBER = '#f0b44c';

/** The rig for a game spot s ({ x, z, yaw } in the game frame, yaw as the rig's) standing on a headset floor point p
 *  ([x, z]) facing headset yaw th: game point g and headset point h are g = R(a) h + t, with a = s.yaw - th. */
export function rigFrom(s, p, th) {
  const a = s.yaw - th, c = Math.cos(a), sn = Math.sin(a);
  // R(a) [x, z] = [x c + z sn, -x sn + z c] (three.js rotation.y)
  return { yaw: a, x: s.x - (p[0] * c + p[1] * sn), z: s.z - (-p[0] * sn + p[1] * c) };
}

export function createFloorPlace({ scene, camera, ghost, spot, words, saved = null, key = 'game.floorPlace' }) {
  let input = null, p = [0, 0], th = 0, placed = null, running = false, resolve = null, pointing = false;
  let fromSaved = false;
  // the ghost: the game's floor plan, drawn in the game frame, held in a group that maps it onto the headset floor
  const root = new THREE.Group();
  root.name = 'floor-place';
  root.visible = false;
  root.add(ghost);
  scene.add(root);
  // where the right ray meets the floor: a ring and an arrow (which way you will face)
  const cursor = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.14, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthTest: false }));
  cursor.renderOrder = 998;
  cursor.visible = false;
  scene.add(cursor);
  const panel = new Panel(scene, { width: 0.62, height: 0.4, px: 768 });
  const v = new THREE.Vector3();

  function layout() {
    const r = rigFrom(spot(), p, th);
    // ghost = inverse rig: headset h = R(-a) (g - t)
    const inv = new THREE.Matrix4().makeTranslation(r.x, 0, r.z).multiply(new THREE.Matrix4().makeRotationY(r.yaw)).invert();
    root.matrixAutoUpdate = false;
    root.matrix.copy(inv);
    root.matrixWorldNeedsUpdate = true;
  }
  function draw() {
    const lines = [{ text: words.title, size: 40, color: AMBER }, { text: placed ? words.turn : words.aim, size: 28 }];
    if (fromSaved) lines.push({ text: words.saved, size: 24, color: '#9fd49a' });
    if (placed) lines.push({ text: words.ok, button: 'fp:ok', size: 36, color: AMBER });
    lines.push({ text: words.here, button: 'fp:here', size: 26, color: AMBER });
    panel.lines(lines);
  }

  const api = {
    get running() { return running; },
    get place() { return { p: [...p], th }; },
    /** Start placing; resolves { p, th } on "Start here". */
    start(inp, sv = saved) {
      input = inp;
      saved = sv;
      running = true;
      placed = null;
      fromSaved = false;
      let kept = null;
      try { kept = JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { kept = null; }
      // first guess: where I stand, facing where I look (the saved place, once its anchors show up)
      camera.getWorldPosition(v);
      p = [v.x, v.z];
      th = input.headYaw();
      if (kept && saved?.stored()) saved.start();
      root.visible = true;
      layout();
      draw();
      return new Promise((r) => { resolve = r; });
    },
    stop() { running = false; root.visible = false; cursor.visible = false; panel.mesh.visible = false; saved?.hide?.(); },
    /** Every frame while running. */
    update(dt) {
      if (!running) return;
      saved?.update?.(dt);
      if (saved && saved.state === 'found' && !placed && !fromSaved) { // the saved place: from its two anchors (red = the spot, blue = 1 m ahead)
        const a = saved.pos.red, b = saved.pos.blue;
        p = [a.x, a.z];
        th = Math.atan2(-(b.x - a.x), -(b.z - a.z));
        placed = true; fromSaved = true;
        layout(); draw();
      }
      panel.follow(camera, dt, { dist: 1.1, below: 0.35 });
      // the panel's buttons first (the ray on the panel), else the floor
      const ray = input.ray('right');
      let hit = null;
      if (ray) hit = panel.pickHit(ray);
      panel.hover(hit?.id ?? null);
      const trig = input.btn('right', 'trigger').pressed;
      if (hit?.id && trig) { input.pulse?.('right', 0.3, 30); api.button(hit.id); return; }
      cursor.visible = false;
      pointing = false;
      if (ray && !hit && ray.dir.y < -0.05) {
        const k = -ray.origin.y / ray.dir.y;
        if (k > 0 && k < 12) {
          pointing = true;
          cursor.position.set(ray.origin.x + ray.dir.x * k, 0.01, ray.origin.z + ray.dir.z * k);
          cursor.visible = true;
          if (trig) {
            p = [cursor.position.x, cursor.position.z];
            if (!placed) { placed = true; draw(); }
            fromSaved = false;
            input.pulse?.('right', 0.5, 40);
            layout();
          }
        }
      }
      const sx = input.stick('right')[0] || input.stick('left')[0];
      if (Math.abs(sx) > 0.2) { th -= sx * TURN_SPEED * dt; layout(); }
    },
    /** A panel button (also for tests). */
    button(id) {
      if (id === 'fp:here') { camera.getWorldPosition(v); p = [v.x, v.z]; th = input.headYaw(); placed = true; fromSaved = false; layout(); draw(); return; }
      if (id !== 'fp:ok' || !placed) return;
      const out = { p: [...p], th };
      try { localStorage.setItem(key, JSON.stringify({ ...out, at: Date.now() })); } catch { /* private window */ }
      // keep it on the headset: two anchors, the spot and 1 m ahead of it (only inside an XR frame; a panel press is one)
      if (saved?.can) saved.saveMarks({ set: 'floor', red: new THREE.Vector3(p[0], 0, p[1]), blue: new THREE.Vector3(p[0] - Math.sin(th), 0, p[1] - Math.cos(th)) });
      api.stop();
      resolve?.(out);
      resolve = null;
    },
    rigFor: (s, at = { p, th }) => rigFrom(s, at.p, at.th),
    /** Tests: what the ray points at and the panel's words. */
    info: () => ({ running, placed: !!placed, p: p.map((n) => +n.toFixed(3)), th: +th.toFixed(3), pointing, cursor: cursor.visible ? [+cursor.position.x.toFixed(3), +cursor.position.z.toFixed(3)] : null, fromSaved }),
    panels: () => [panel],
    /** What it adds to the scene (the game leaves these shown while it hides the world). */
    objects: () => [root, cursor, panel.mesh],
  };
  return api;
}
