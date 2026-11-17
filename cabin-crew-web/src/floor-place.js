// Place the game on your real floor by hand (Mond 2026-11-17: "ตั้งค่าพื้นห้อง", picked "place it by hand"). In MR, before
// play, two steps:
// 1. The floor's height, Order Up!'s way (hosted-setup.js there; Mond: "ไปดูของ Order up! ... เอาอันนั้นมา"). An orange
//    ring grid round your feet shows where the floor is taken to be. Point the right controller's laser at the real
//    floor (the headset's room scan: WebXR hit-test) and pull the trigger; or rest the controller on the floor and hold
//    it still a second (a ring fills round it); or B (the panel's button too): Quest's own floor. The grid glows green.
// 2. Where the game lies: a ghost outline of its floor plan (walls, bench, doors: the game draws it) on that floor. Point
//    and pull the trigger to put it there; either stick turns it; "Start here" plays. The spot you put down is where the
//    game's `spot` (where you stand at the start, facing its way) lies in your room.
// On a Quest that can keep anchors (SavedRoom, sdk/xr/saved-room.js) the place is saved on the headset (two anchors at
// floor height): next time both steps are done for you, and "Start here" is all it takes. (Same file in Woodshop and
// Cabin Crew: copied, not shared; a fix in one goes to the other by hand.)
//   const fp = createFloorPlace({ scene, camera, ghost, spot, words, saved });
//   fp.start(input)   input: an MrSession ({ ray, stick, btn, headYaw, pulse, controllers, session, renderer }), or for
//                     tests the same with floorHit() -> { p: [x, y, z], up } | null and lowPoint() -> [x, y, z] | null
//   every frame while fp.running: fp.update(dt) (the game freezes its own sticks and hides the world meanwhile; the rig
//                     stays at identity, so world space is the headset's floor space)
//   rig = fp.rigFor({ x, z, yaw })   { x, y, z, yaw }: where the rig goes so that game spot stands on the placed spot
import * as THREE from 'three';
import { Panel } from './sdk/xr/panel.js';

const TURN_SPEED = 1.6; // rad/s at full stick
const AMBER = '#f0b44c', ORANGE = '#ff8a3d', GREEN = '#8dffb0';
/** The floor step (Order Up!'s HOSTED): a laser hit within FAR of Quest's floor and HEAD under the eyes; a controller
 *  resting within NEAR of it, still (STILL m up and down, MOVE m along) for HOLD s, lost for under LOST s it waits. */
export const LEVEL = Object.freeze({ FAR: 1.2, NEAR: 0.6, HEAD: 0.45, HOLD: 1, STILL: 0.02, MOVE: 0.12, LOST: 0.25, BELOW: 0.03, DONE: 1.2 });

/** The rig for a game spot s ({ x, z, yaw } in the game frame, yaw as the rig's) standing on a headset floor point p
 *  ([x, z]) facing headset yaw th, the real floor at height y: game point g and headset point h are g = R(a) h + t,
 *  with a = s.yaw - th (and the game's floor y 0 seen at y). */
export function rigFrom(s, p, th, y = 0) {
  const a = s.yaw - th, c = Math.cos(a), sn = Math.sin(a);
  // R(a) [x, z] = [x c + z sn, -x sn + z c] (three.js rotation.y)
  return { yaw: a, x: s.x - (p[0] * c + p[1] * sn), y: -y || 0, z: s.z - (-p[0] * sn + p[1] * c) };
}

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
  const laser = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3)),
    new THREE.LineBasicMaterial({ color: ORANGE, transparent: true, opacity: 0.85, depthTest: false }));
  laser.renderOrder = 997;
  laser.frustumCulled = false;
  return {
    root, arc, laser,
    paint(hex, dim = false) {
      grid.material.color.set(hex); fill.material.color.set(hex); arc.material.uniforms.color.value.set(hex);
      grid.material.opacity = 0.85 * (dim ? 0.4 : 1); fill.material.opacity = 0.12 * (dim ? 0.4 : 1);
    },
    fade(f) { grid.material.opacity = 0.85 * f; fill.material.opacity = 0.12 * f; },
  };
}

/** WebXR hit-test from the right controller's ray: where it lands on what the headset knows of the room. */
function hitTester(input) {
  const session = input.session;
  if (typeof session?.requestHitTestSource !== 'function') return null;
  let src = null, source = null, on = false;
  const ask = () => {
    const s = [...(session.inputSources ?? [])].find((x) => x.handedness === 'right' && x.targetRaySpace);
    if (!on || !s || s === src) return;
    source?.cancel?.(); source = null; src = s;
    const want = (o) => session.requestHitTestSource(o);
    want({ space: s.targetRaySpace, entityTypes: ['plane', 'mesh'] }).catch(() => want({ space: s.targetRaySpace }))
      .then((h) => { if (on && src === s) source = h; else h.cancel(); }).catch(() => {});
  };
  session.addEventListener?.('inputsourceschange', ask);
  const q = new THREE.Quaternion(), up = new THREE.Vector3();
  return {
    start() { on = true; src = null; ask(); },
    stop() { on = false; source?.cancel?.(); source = null; src = null; },
    hit() {
      if (!on) return null;
      ask();
      const xr = input.renderer?.xr, frame = xr?.getFrame?.(), ref = frame && xr.getReferenceSpace?.();
      const pose = source && ref ? frame.getHitTestResults(source)[0]?.getPose(ref) : null;
      if (!pose) return null;
      const { position: p, orientation: o } = pose.transform;
      up.set(0, 1, 0).applyQuaternion(q.set(o.x, o.y, o.z, o.w));
      return { p: [p.x, p.y, p.z], up: up.y >= 0.9 };
    },
  };
}

export function createFloorPlace({ scene, camera, ghost, spot, words, saved = null, key = 'game.floorPlace' }) {
  let input = null, p = [0, 0], th = 0, placed = null, running = false, resolve = null, pointing = false;
  let fromSaved = false, step = 'place', y = 0, lastY = null, floorFrom = null, hold = null, doneLeft = 0, aimOk = false, holding = false;
  let hits = null;
  // the ghost: the game's floor plan, drawn in the game frame, held in a group that maps it onto the headset floor
  const root = new THREE.Group();
  root.name = 'floor-place';
  root.visible = false;
  root.add(ghost);
  scene.add(root);
  const guide = floorGuide();
  guide.root.visible = guide.arc.visible = guide.laser.visible = false;
  scene.add(guide.root, guide.arc, guide.laser);
  // where the right ray meets the floor: a ring
  const cursor = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.14, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthTest: false }));
  cursor.renderOrder = 998;
  cursor.visible = false;
  scene.add(cursor);
  const panel = new Panel(scene, { width: 0.62, height: 0.4, px: 768 });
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
    hits ??= hitTester(input);
    hits?.start();
    draw();
  }
  /** The real floor is at height h (Quest's floor is 0): the grid glows green there, then the ghost step. */
  function level(h, from) {
    y = h; lastY = h; floorFrom = from;
    hits?.stop();
    guide.paint(GREEN);
    guide.root.position.y = h + 0.002;
    guide.arc.visible = guide.laser.visible = false;
    doneLeft = LEVEL.DONE;
    input.pulse?.('right', 0.4, 40);
    step = 'place';
    root.visible = true;
    layout();
    draw();
  }
  function updateLevel(dt, trig) {
    const eyes = feet().y;
    const at = feet();
    // the laser on the floor (hit-test), bright where it counts
    const hit = input.floorHit ? input.floorHit() : hits?.hit();
    const hp = hit ? new THREE.Vector3(...hit.p) : null;
    const ok = !!hp && hit.up && Math.abs(hp.y) <= LEVEL.FAR && eyes - hp.y >= LEVEL.HEAD;
    const ray = input.ray('right');
    guide.laser.visible = !!ray && !!hits;
    if (ray && hits) {
      const end = hp ?? ray.origin.clone().addScaledVector(ray.dir, 3);
      const a = guide.laser.geometry.attributes.position;
      a.setXYZ(0, ray.origin.x, ray.origin.y, ray.origin.z); a.setXYZ(1, end.x, end.y, end.z); a.needsUpdate = true;
      guide.laser.material.color.set(ok ? ORANGE : '#9c8b7a');
      guide.laser.material.opacity = ok ? 0.85 : 0.4;
    }
    if (ok && trig) return level(hp.y, 'laser');
    // the controller resting on the floor, held still
    const lp = lowPoint();
    const rest = !!lp && Math.abs(lp.y) <= LEVEL.NEAR && eyes - lp.y >= LEVEL.HEAD;
    if (!rest) {
      if (hold && !lp && (hold.lost += dt) < LEVEL.LOST) { /* (tracking dropped a frame: the hold waits) */ } else hold = null;
    } else if (hold && Math.abs(lp.y - hold.at.y) < LEVEL.STILL && Math.hypot(lp.x - hold.at.x, lp.z - hold.at.z) < LEVEL.MOVE) {
      hold.held += dt; hold.sum += lp.y; hold.n++; hold.lost = 0; hold.p = lp;
    } else hold = { at: lp.clone(), p: lp, held: 0, sum: lp.y, n: 1, lost: 0 };
    const k = hold ? Math.min(1, hold.held / LEVEL.HOLD) : 0;
    const touch = hold?.p ?? (ok ? hp : null);
    guide.paint(ORANGE, !touch);
    guide.root.position.set(at.x, (hold ? hold.sum / hold.n : ok ? hp.y : 0) + 0.002, at.z);
    guide.arc.visible = !!hold && k > 0;
    if (hold) guide.arc.position.set(hold.p.x, hold.p.y + 0.003, hold.p.z);
    guide.arc.material.uniforms.k.value = k;
    if (!!hold !== holding || ok !== aimOk) { holding = !!hold; aimOk = ok; draw(); }
    if (hold && hold.held >= LEVEL.HOLD) level(hold.sum / hold.n, 'rest');
  }

  const api = {
    get running() { return running; },
    get place() { return { p: [...p], th, y }; },
    /** Start placing; resolves { p, th, y } on "Start here". */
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
      y = 0;
      if (kept && saved?.stored()) saved.start();
      startLevel();
      layout();
      return new Promise((r) => { resolve = r; });
    },
    stop() {
      running = false; root.visible = false; cursor.visible = false; panel.mesh.visible = false; saved?.hide?.();
      hits?.stop(); guide.root.visible = guide.arc.visible = guide.laser.visible = false; doneLeft = 0;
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
      if (saved && saved.state === 'found' && !placed && !fromSaved) { // the saved place: from its two anchors (red = the spot, blue = 1 m ahead), at the floor's height
        const a = saved.pos.red, b = saved.pos.blue;
        p = [a.x, a.z];
        th = Math.atan2(-(b.x - a.x), -(b.z - a.z));
        if (step === 'level') level(a.y, 'saved');
        y = a.y;
        placed = true; fromSaved = true;
        layout(); draw();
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
      if (step !== 'place') return;
      if (id === 'fp:here') { camera.getWorldPosition(v); p = [v.x, v.z]; th = input.headYaw(); placed = true; fromSaved = false; layout(); draw(); return; }
      if (id !== 'fp:ok' || !placed) return;
      const out = { p: [...p], th, y };
      try { localStorage.setItem(key, JSON.stringify({ ...out, at: Date.now() })); } catch { /* private window */ }
      // keep it on the headset: two anchors at the floor's height, the spot and 1 m ahead of it (only inside an XR frame; a panel press is one)
      if (saved?.can) saved.saveMarks({ set: 'floor', red: new THREE.Vector3(p[0], y, p[1]), blue: new THREE.Vector3(p[0] - Math.sin(th), y, p[1] - Math.cos(th)) });
      api.stop();
      resolve?.(out);
      resolve = null;
    },
    rigFor: (s, at = { p, th, y }) => rigFrom(s, at.p, at.th, at.y ?? 0),
    /** Tests: the step, what the ray points at, the floor as set. */
    info: () => ({ running, step, y: +y.toFixed(3), floorFrom, holdK: hold ? +Math.min(1, hold.held / LEVEL.HOLD).toFixed(2) : 0, placed: !!placed, p: p.map((n) => +n.toFixed(3)), th: +th.toFixed(3), pointing, cursor: cursor.visible ? [+cursor.position.x.toFixed(3), +cursor.position.z.toFixed(3)] : null, fromSaved }),
    panels: () => [panel],
    /** What it adds to the scene (the game leaves these shown while it hides the world). */
    objects: () => [root, cursor, panel.mesh, guide.root, guide.arc, guide.laser],
  };
  return api;
}
