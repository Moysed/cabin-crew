// Place the game on your real floor by hand (Mond 2026-11-17: "ตั้งค่าพื้นห้อง", picked "place it by hand"). In MR, before
// play, two steps:
// 1. The floor's height, after Order Up!'s (hosted-setup.js there; Mond: "ไปดูของ Order up! ... เอาอันนั้นมา"), by the
//    controller's own position (Mond, on a headset: the room scan's floor was off and far, "เซตได้โดยตำแหน่งจอยเลย"). An
//    orange ring grid round your feet follows the right controller's lowest point: put it on the real floor and pull the
//    trigger, or hold it still there a second (a ring fills round it); B (the panel's button too): Quest's own floor.
//    The grid glows green. No room scan, no limit on how far Quest's floor is off: only HEAD m under the eyes.
// 2. Where the game lies: a ghost outline of its floor plan (walls, bench, doors: the game draws it) on that floor. Point
//    and pull the trigger to put it there; either stick turns it; "Start here" plays. The spot you put down is where the
//    game's `spot` (where you stand at the start, facing its way) lies in your room.
// 3. Online, the red and blue tape marks, Order Up!'s way (Mond: "ทำไมไม่ใช้วิธียิง marker แดง น้ำเงิน", "แม่น"), so
//    everyone in one real room sees the game in the same place. The room keeps one layout (worker/layout.js): the two
//    marks' places in the game frame.
//    - No layout yet: you are the host. After "Start here", shoot the red mark at a real spot on the floor (a bit of
//      tape), then the blue one at another spot a few steps away. The layout goes to the room. ("Only me here" skips it.)
//    - A layout: after the floor, no ghost. Shoot the same red, then the same blue spot: the game lands where the host's
//      is. ("Place it myself" makes you the host instead.)
//    - A new layout later (someone placed it again): your marks are still where you shot them, so the game moves to it.
// At a venue (Mond 2026-11-17: "ทำไมไม่ล็อกให้ใช้ Happitat place ไปเลย"): its tape marks are known (src/venues/), so
//    there is no floor step, no ghost and no host. Touch the RED tape with the right controller and pull the trigger
//    (that is the floor's height too), then touch the BLUE tape or point the laser at it and pull the trigger: the game
//    lands where the venue's plan puts it, the same for everyone.
// On a Quest that can keep anchors (SavedRoom, sdk/xr/saved-room.js) a ghost placed alone is saved on the headset (two
// anchors at floor height): next time the ghost waits where you left it (the floor is still set each time; a saved place
// more than FAR_SAVED m away is dropped). (Same file in Woodshop and Cabin Crew: copied, not shared; a fix in one goes to
// the other by hand.)
//   const fp = createFloorPlace({ scene, camera, ghost, spot, words, saved, onMove });
//   fp.start(input, saved, { layout, share, venue })   layout: the room's (or null); share(layout): send one to the room
//                     (null: offline); venue: { name, layout } its marks in the game frame (then neither of the others)
//                     input: an MrSession ({ ray, stick, btn, headYaw, pulse, controllers }), or for tests the same with
//                     lowPoint() -> [x, y, z] | null (the controller's lowest point)
//   fp.setLayout(layout)   the room's layout changed (after start too: onMove({ p, th, y, shared }) when the game moves)
//   every frame while fp.running: fp.update(dt) (the game freezes its own sticks and hides the world meanwhile; the rig
//                     stays at identity, so world space is the headset's floor space)
//   rig = fp.rigFor({ x, z, yaw })   { x, y, z, yaw }: where the rig goes so that game spot stands on the placed spot
import * as THREE from 'three';
import { Panel } from './sdk/xr/panel.js';

const TURN_SPEED = 1.6; // rad/s at full stick
const AMBER = '#f0b44c', ORANGE = '#ff8a3d', GREEN = '#8dffb0';
/** The floor step: the controller's lowest point HEAD m under the eyes at least; a trigger there sets it, or resting still
 *  (STILL m up and down, MOVE m along) for HOLD s (lost for under LOST s it waits). FAR_SAVED m: a saved place farther is dropped. */
export const LEVEL = Object.freeze({ HEAD: 0.45, HOLD: 1, STILL: 0.02, MOVE: 0.12, LOST: 0.25, BELOW: 0.03, DONE: 1.2, FAR_SAVED: 10 });

/** The rig for a game spot s ({ x, z, yaw } in the game frame, yaw as the rig's) standing on a headset floor point p
 *  ([x, z]) facing headset yaw th, the real floor at height y: game point g and headset point h are g = R(a) h + t,
 *  with a = s.yaw - th (and the game's floor y 0 seen at y). */
export function rigFrom(s, p, th, y = 0) {
  const a = s.yaw - th, c = Math.cos(a), sn = Math.sin(a);
  // R(a) [x, z] = [x c + z sn, -x sn + z c] (three.js rotation.y)
  return { yaw: a, x: s.x - (p[0] * c + p[1] * sn), y: -y || 0, z: s.z - (-p[0] * sn + p[1] * c) };
}

/** Where the game spot s lies on the headset floor ({ p, th } as rigFrom takes them) when the layout's red and blue (game
 *  frame [x, y, z]) are the headset floor points R and B ([x, z]): the turn takes the blue-from-red heading onto the
 *  layout's, then red onto red. (A heading: atan2(x, z); R(a) adds a to it.) */
export function marksPlace(s, layout, R, B) {
  const dg = [layout.blue[0] - layout.red[0], layout.blue[2] - layout.red[2]], dh = [B[0] - R[0], B[1] - R[1]];
  const a = Math.atan2(dg[0], dg[1]) - Math.atan2(dh[0], dh[1]), c = Math.cos(a), sn = Math.sin(a);
  const tx = layout.red[0] - (R[0] * c + R[1] * sn), tz = layout.red[2] - (-R[0] * sn + R[1] * c); // t = red_g - R(a) R
  const dx = s.x - tx, dz = s.z - tz; // p = R(-a) (s - t)
  return { p: [dx * c - dz * sn, dx * sn + dz * c], th: s.yaw - a };
}
/** m: the two marks this far apart at least (the farther, the truer the turn). */
export const MARK_GAP = 0.5;

/** The floor grid round the feet (rings and spokes), its fill, and the hold's arc. */
function floorGuide() {
  const pts = [], RINGS = [0.3, 0.6, 0.9, 1.2], n = 64;
  for (const r of RINGS) for (let i = 0; i < n; i++) {
    const a0 = i / n * 2 * Math.PI, a1 = (i + 1) / n * 2 * Math.PI;
    pts.push(Math.cos(a0) * r, 0, Math.sin(a0) * r, Math.cos(a1) * r, 0, Math.sin(a1) * r);
  }
  for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * Math.PI; pts.push(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3, Math.cos(a) * 1.2, 0, Math.sin(a) * 1.2); }
  const root = new THREE.Group();
  root.name = 'floor-guide';
  const grid = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)),
    new THREE.LineBasicMaterial({ color: ORANGE, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false }));
  const fill = new THREE.Mesh(new THREE.CircleGeometry(1.2, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: 0.12, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  root.add(fill, grid);
  const arc = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.21, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { k: { value: 0 }, color: { value: new THREE.Color(ORANGE) } },
    vertexShader: 'varying vec2 vXZ; void main() { vXZ = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float k; uniform vec3 color; varying vec2 vXZ;
      void main() { if (fract(atan(vXZ.x, -vXZ.y) / 6.2831853 + 1.0) > k) discard; gl_FragColor = vec4(color, 0.95);
      #include <colorspace_fragment>
      }`,
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  }));
  for (const o of [grid, fill, arc]) { o.renderOrder = 997; o.frustumCulled = false; }
  return {
    root, arc,
    paint(hex, dim = false) {
      grid.material.color.set(hex); fill.material.color.set(hex); arc.material.uniforms.color.value.set(hex);
      grid.material.opacity = 0.85 * (dim ? 0.4 : 1); fill.material.opacity = 0.12 * (dim ? 0.4 : 1);
    },
    fade(f) { grid.material.opacity = 0.85 * f; fill.material.opacity = 0.12 * f; },
  };
}

export function createFloorPlace({ scene, camera, ghost, spot, words, saved = null, key = 'game.floorPlace', onMove = null }) {
  let input = null, p = [0, 0], th = 0, placed = null, running = false, resolve = null, pointing = false;
  // the marks: role 'host' (placed the ghost, sends the layout) or 'join' (lands on the room's); red / blue: headset [x, z]
  let roomLayout = null, share = null, venue = null, role = null, red = null, blue = null, tooClose = false, usedLayout = null, tape = null;
  let fromSaved = false, step = 'place', y = 0, lastY = null, floorFrom = null, hold = null, doneLeft = 0, aimOk = false, holding = false;
  // the ghost: the game's floor plan, drawn in the game frame, held in a group that maps it onto the headset floor
  const root = new THREE.Group();
  root.name = 'floor-place';
  root.visible = false;
  root.add(ghost);
  scene.add(root);
  const guide = floorGuide();
  guide.root.visible = guide.arc.visible = false;
  scene.add(guide.root, guide.arc);
  // where the right ray meets the floor: a ring
  const cursor = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.14, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthTest: false }));
  cursor.renderOrder = 998;
  cursor.visible = false;
  scene.add(cursor);
  const panel = new Panel(scene, { width: 0.62, height: 0.4, px: 768 });
  // the two marks as shot: a red and a blue disc on the floor
  const disc = (color) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.09, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthTest: false }));
    m.renderOrder = 998; m.visible = false; scene.add(m);
    return m;
  };
  const redDisc = disc('#ff3b30'), blueDisc = disc('#2f7bff');
  const v = new THREE.Vector3();

  function layout() {
    const r = rigFrom(spot(), p, th, y);
    // ghost = inverse rig: headset h = R(-a) (g - t)
    const inv = new THREE.Matrix4().makeTranslation(r.x, r.y, r.z).multiply(new THREE.Matrix4().makeRotationY(r.yaw)).invert();
    root.matrixAutoUpdate = false;
    root.matrix.copy(inv);
    root.matrixWorldNeedsUpdate = true;
  }
  function draw() {
    const lines = [];
    if (step === 'level') {
      lines.push({ text: words.levelTitle, size: 40, color: AMBER }, { text: holding ? words.levelHold : words.levelAim, size: 26 });
      if (lastY != null) lines.push({ text: words.levelKeep, button: 'fp:keep', size: 28, color: AMBER });
      lines.push({ text: words.levelQuest, button: 'fp:quest', size: 26, color: AMBER });
    } else if (step === 'red' || step === 'blue') {
      lines.push({ text: words.marksTitle, size: 40, color: AMBER });
      lines.push({ text: step === 'red' ? words.markRed : words.markBlue, size: 28, color: step === 'red' ? '#ff7a70' : '#7fb0ff' });
      if (role === 'venue') {
        lines[0] = { text: `${words.venueTitle} ${venue.name ?? ''}`.trim(), size: 40, color: AMBER };
        lines[1] = { text: step === 'red' ? words.venueRed : words.venueBlue, size: 28, color: step === 'red' ? '#ff7a70' : '#7fb0ff' };
      } else lines.push({ text: role === 'host' ? words.marksHost : words.marksJoin, size: 22 });
      if (tooClose) lines.push({ text: words.marksClose, size: 22, color: '#ff9a8a' });
      if (step === 'blue') lines.push({ text: words.marksRedo, button: 'fp:redo', size: 24, color: AMBER });
      if (role === 'host') lines.push({ text: words.marksSolo, button: 'fp:solo', size: 24, color: AMBER });
      if (role === 'join') lines.push({ text: words.marksBeHost, button: 'fp:host', size: 24, color: AMBER });
      if (role !== 'venue') lines.push({ text: words.levelAgain, button: 'fp:level', size: 22, color: '#c9c0b4' });
    } else {
      lines.push({ text: words.title, size: 40, color: AMBER }, { text: placed ? words.turn : words.aim, size: 28 });
      if (fromSaved) lines.push({ text: words.saved, size: 24, color: '#9fd49a' });
      if (placed) lines.push({ text: words.ok, button: 'fp:ok', size: 36, color: AMBER });
      lines.push({ text: words.here, button: 'fp:here', size: 26, color: AMBER });
      lines.push({ text: words.levelAgain, button: 'fp:level', size: 22, color: '#c9c0b4' });
    }
    panel.lines(lines);
  }
  const feet = () => camera.getWorldPosition(new THREE.Vector3());
  /** The right controller's lowest point (its shell under the grip / pointer), or null. */
  function lowPoint() {
    if (input.lowPoint) { const l = input.lowPoint('right'); return l && new THREE.Vector3(...l); }
    const c = input.controllers?.right;
    if (!c) return null;
    const g = c.grip.getWorldPosition(new THREE.Vector3()), r = c.ray.getWorldPosition(new THREE.Vector3());
    const low = g.y < r.y ? g : r;
    return low.setY(low.y - LEVEL.BELOW);
  }
  function startLevel() {
    step = 'level';
    hold = null;
    aimOk = holding = false;
    root.visible = false;
    cursor.visible = false;
    guide.paint(ORANGE, true);
    guide.root.visible = true;
    doneLeft = 0;
    draw();
  }
  /** The real floor is at height h (Quest's floor is 0): the grid glows green there, then the ghost step. */
  function level(h, from) {
    y = h; lastY = h; floorFrom = from;
    guide.paint(GREEN);
    guide.root.position.y = h + 0.002;
    guide.arc.visible = false;
    doneLeft = LEVEL.DONE;
    input.pulse?.('right', 0.4, 40);
    if (share && roomLayout) return startMarks('join');
    step = 'place';
    root.visible = true;
    layout();
    draw();
  }
  function startMarks(as) {
    role = as;
    step = 'red';
    red = blue = null;
    tooClose = false;
    redDisc.visible = blueDisc.visible = false;
    root.visible = as === 'host'; // (the host sees the game where they put it; a joiner sees it once the marks are in)
    draw();
  }
  /** Both marks shot: the host sends the layout, a joiner lands on the room's. */
  function marksDone() {
    tape = { red: [...red], blue: [...blue], y };
    if (role === 'host') {
      const r = rigFrom(spot(), p, th, y), c = Math.cos(r.yaw), sn = Math.sin(r.yaw);
      const g = (h) => [+(h[0] * c + h[1] * sn + r.x).toFixed(4), 0, +(-h[0] * sn + h[1] * c + r.z).toFixed(4)];
      const l = { id: Math.random().toString(36).slice(2, 12), red: g(red), blue: g(blue) };
      usedLayout = l;
      roomLayout = { ...l };
      share?.(l);
    } else {
      usedLayout = role === 'venue' ? venue.layout : roomLayout;
      ({ p, th } = marksPlace(spot(), usedLayout, red, blue));
    }
    finish(role);
  }
  function updateMarks(trig, ray) {
    cursor.visible = false;
    pointing = false;
    if (role === 'venue') {
      const lp = lowPoint(), touch = !!lp && feet().y - lp.y >= LEVEL.HEAD && (step === 'red' || Math.abs(lp.y - y) < 0.15);
      if (touch) {
        cursor.position.set(lp.x, lp.y + 0.01, lp.z);
        cursor.material.color.set(step === 'red' ? '#ff3b30' : '#2f7bff');
        cursor.visible = true;
        if (!trig) return;
        if (step === 'red') { y = lp.y; lastY = y; floorFrom = 'venue'; }
        return shoot([lp.x, lp.z]);
      }
      if (step === 'red') return; // (the red is touched: it gives the floor's height)
    }
    if (!ray || ray.dir.y > -0.05) return;
    const k = (y - ray.origin.y) / ray.dir.y;
    if (!(k > 0 && k < 30)) return;
    pointing = true;
    const at = [ray.origin.x + ray.dir.x * k, ray.origin.z + ray.dir.z * k];
    cursor.position.set(at[0], y + 0.01, at[1]);
    cursor.material.color.set(step === 'red' ? '#ff3b30' : '#2f7bff');
    cursor.visible = true;
    if (!trig) return;
    shoot(at);
  }
  function shoot(at) {
    if (step === 'red') {
      red = at; redDisc.position.set(at[0], y + 0.005, at[1]); redDisc.visible = true;
      step = 'blue'; tooClose = false;
      input.pulse?.('right', 0.5, 40);
      return draw();
    }
    if (Math.hypot(at[0] - red[0], at[1] - red[1]) < MARK_GAP) { tooClose = true; input.pulse?.('right', 0.2, 120); return draw(); }
    blue = at; blueDisc.position.set(at[0], y + 0.005, at[1]); blueDisc.visible = true;
    input.pulse?.('right', 0.5, 40);
    marksDone();
  }
  /** Placing is over: { p, th, y, shared } to the game. */
  function finish(shared) {
    const out = { p: [...p], th, y, shared };
    api.stop();
    cursor.material.color.set('#ffffff');
    resolve?.(out);
    resolve = null;
  }
  function updateLevel(dt, trig) {
    const at = feet(), eyes = at.y;
    // the controller's lowest point: the floor goes there on a trigger, or after resting still there
    const lp = lowPoint();
    const ok = !!lp && eyes - lp.y >= LEVEL.HEAD;
    if (ok && trig) return level(lp.y, 'controller');
    if (!ok) {
      if (hold && !lp && (hold.lost += dt) < LEVEL.LOST) { /* (tracking dropped a frame: the hold waits) */ } else hold = null;
    } else if (hold && Math.abs(lp.y - hold.at.y) < LEVEL.STILL && Math.hypot(lp.x - hold.at.x, lp.z - hold.at.z) < LEVEL.MOVE) {
      hold.held += dt; hold.sum += lp.y; hold.n++; hold.lost = 0; hold.p = lp;
    } else hold = { at: lp.clone(), p: lp, held: 0, sum: lp.y, n: 1, lost: 0 };
    const k = hold ? Math.min(1, hold.held / LEVEL.HOLD) : 0;
    // the grid at the controller's height (where the floor would go), dim at Quest's floor while it is too high
    guide.paint(ORANGE, !ok);
    guide.root.position.set(at.x, (hold ? hold.sum / hold.n : ok ? lp.y : 0) + 0.002, at.z);
    guide.arc.visible = !!hold && k > 0.05;
    if (hold) guide.arc.position.set(hold.p.x, hold.p.y + 0.003, hold.p.z);
    guide.arc.material.uniforms.k.value = k;
    if (!!hold !== holding || ok !== aimOk) { holding = !!hold; aimOk = ok; draw(); }
    if (hold && hold.held >= LEVEL.HOLD) level(hold.sum / hold.n, 'rest');
  }

  const api = {
    get running() { return running; },
    get place() { return { p: [...p], th, y }; },
    /** Start placing; resolves { p, th, y } on "Start here". */
    start(inp, sv = saved, { layout: l = roomLayout, share: sh = null, venue: vn = null } = {}) {
      input = inp;
      saved = vn ? null : sv;
      roomLayout = l;
      share = vn ? null : sh;
      venue = vn;
      role = null;
      running = true;
      placed = null;
      fromSaved = false;
      let kept = null;
      try { kept = JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { kept = null; }
      // first guess: where I stand, facing where I look (the saved place, once its anchors show up)
      camera.getWorldPosition(v);
      p = [v.x, v.z];
      th = input.headYaw();
      y = 0;
      if (kept && saved?.stored()) saved.start();
      if (venue) { startMarks('venue'); guide.root.visible = false; return new Promise((r) => { resolve = r; }); }
      startLevel();
      layout();
      return new Promise((r) => { resolve = r; });
    },
    stop() {
      running = false; root.visible = false; cursor.visible = false; panel.mesh.visible = false; saved?.hide?.();
      redDisc.visible = blueDisc.visible = false;
      guide.root.visible = guide.arc.visible = false; doneLeft = 0;
    },
    /** Every frame while running (and a moment after, for the floor's green glow to fade). */
    update(dt) {
      if (doneLeft) {
        doneLeft = Math.max(0, doneLeft - dt);
        guide.fade(doneLeft / LEVEL.DONE);
        if (!doneLeft) guide.root.visible = false;
      }
      if (!running) return;
      saved?.update?.(dt);
      if (saved && saved.state === 'found' && !placed && !fromSaved) { // the saved place: from its two anchors (red = the spot, blue = 1 m ahead): where the ghost goes
        const a = saved.pos.red, b = saved.pos.blue, me = feet();
        fromSaved = true; // (looked at once: a far one is not taken again)
        if (Math.hypot(a.x - me.x, a.z - me.z) <= LEVEL.FAR_SAVED) {
          p = [a.x, a.z];
          th = Math.atan2(-(b.x - a.x), -(b.z - a.z));
          placed = true;
          layout();
          if (step === 'place') draw();
        } else fromSaved = false, saved.hide?.();
      }
      panel.follow(camera, dt, { dist: 1.1, below: 0.35 });
      // the panel's buttons first (the ray on the panel)
      const ray = input.ray('right');
      let hit = null;
      if (ray) hit = panel.pickHit(ray);
      panel.hover(hit?.id ?? null);
      const trig = input.btn('right', 'trigger').pressed;
      if (hit?.id && trig) { input.pulse?.('right', 0.3, 30); api.button(hit.id); return; }
      if (step === 'level') {
        if (input.btn('right', 'b').pressed) return level(0, 'quest');
        return updateLevel(dt, trig && !hit);
      }
      if (step === 'red' || step === 'blue') return updateMarks(trig && !hit, hit ? null : ray);
      cursor.visible = false;
      pointing = false;
      if (ray && !hit && ray.dir.y < -0.05) {
        const k = (y - ray.origin.y) / ray.dir.y;
        if (k > 0 && k < 12) {
          pointing = true;
          cursor.position.set(ray.origin.x + ray.dir.x * k, y + 0.01, ray.origin.z + ray.dir.z * k);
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
      if (id === 'fp:quest') return level(0, 'quest');
      if (id === 'fp:keep' && lastY != null) return level(lastY, 'kept');
      if (id === 'fp:level') return startLevel();
      if (id === 'fp:redo' && step === 'blue') { red = null; redDisc.visible = false; step = 'red'; tooClose = false; return draw(); }
      if (id === 'fp:solo' && role === 'host') return finish(null);
      if (id === 'fp:host' && role === 'join') { role = null; step = 'place'; root.visible = true; layout(); return draw(); }
      if (step !== 'place') return;
      if (id === 'fp:here') { camera.getWorldPosition(v); p = [v.x, v.z]; th = input.headYaw(); placed = true; fromSaved = false; layout(); draw(); return; }
      if (id !== 'fp:ok' || !placed) return;
      const out = { p: [...p], th, y };
      try { localStorage.setItem(key, JSON.stringify({ ...out, at: Date.now() })); } catch { /* private window */ }
      // keep it on the headset: two anchors at the floor's height, the spot and 1 m ahead of it (only inside an XR frame; a panel press is one)
      if (saved?.can) saved.saveMarks({ set: 'floor', red: new THREE.Vector3(p[0], y, p[1]), blue: new THREE.Vector3(p[0] - Math.sin(th), y, p[1] - Math.cos(th)) });
      if (share) return startMarks('host'); // online: the tape marks next, for everyone else
      finish(null);
    },
    /** The room's layout (from its welcome, then each change). Not placing and lined up by marks: the game moves to a new one. */
    setLayout(l) {
      roomLayout = l ?? null;
      if (running || !l || !tape || l.id === usedLayout?.id) return;
      usedLayout = l;
      ({ p, th } = marksPlace(spot(), l, tape.red, tape.blue));
      y = tape.y;
      onMove?.({ p: [...p], th, y, shared: 'join' });
    },
    get layout() { return roomLayout; },
    rigFor: (s, at = { p, th, y }) => rigFrom(s, at.p, at.th, at.y ?? 0),
    /** Tests: the step, what the ray points at, the floor as set. */
    info: () => ({ running, step, y: +y.toFixed(3), floorFrom, holdK: hold ? +Math.min(1, hold.held / LEVEL.HOLD).toFixed(2) : 0, placed: !!placed, p: p.map((n) => +n.toFixed(3)), th: +th.toFixed(3), pointing, cursor: cursor.visible ? [+cursor.position.x.toFixed(3), +cursor.position.z.toFixed(3)] : null, fromSaved, role, red, blue, tooClose, layoutId: usedLayout?.id ?? null }),
    panels: () => [panel],
    /** What it adds to the scene (the game leaves these shown while it hides the world). */
    objects: () => [root, cursor, panel.mesh, guide.root, guide.arc, redDisc, blueDisc],
  };
  return api;
}
