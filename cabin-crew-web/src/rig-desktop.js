// PC controls for testing: WASD to walk, mouse look (pointer lock), click to trigger what the crosshair is on.
// Eye height 1.6 m. The walls (and the galley and lavatory blocks) keep you in the cabin, the jet bridge and the
// crew room (layout.js canStand: two separate scenes, a fade takes you from one to the other). Seats do not stop you.
import * as THREE from 'three';
import { CABIN, BLOCKS, canStand } from './cabin/layout.js';
import { holdToggle } from './stick-toggle.js';

const R = 0.25; // body radius
const SPEED = 2.2; // m/s
const CROUCH = 1.0; // eye height with C held (to look under a seat in the security search: search-look.js)

export function createDesktopRig({ rig, camera, dom, onTrigger, onKey, onSticks }) {
  camera.position.set(0, CABIN.eye, 0);
  rig.add(camera);
  const keys = new Set();
  let yaw = 0, pitch = 0;
  // walking on or off: hold A + B a second, the headset's A + B on the keyboard (stick-toggle.js). While B is down,
  // A does not strafe, so the combo does not walk you into a seat.
  const api = { enabled: true, locked: false, sticks: true };
  let seat = null; // in a jump seat (take-off, landing): { eye } — no walking, the eye at a seated height
  const sticksHold = holdToggle();

  dom.addEventListener('click', () => {
    if (!api.enabled) return;
    if (document.pointerLockElement === dom) onTrigger();
    else dom.requestPointerLock?.()?.catch?.(() => {});
  });
  document.addEventListener('pointerlockchange', () => { api.locked = document.pointerLockElement === dom; });
  document.addEventListener('mousemove', (e) => {
    if (!api.locked || !api.enabled) return;
    yaw -= e.movementX * 0.0022;
    pitch = Math.max(-1.4, Math.min(1.4, pitch - e.movementY * 0.0022));
  });
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea')) return;
    keys.add(e.code);
    onKey?.(e);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  /** A step from `from` to p: slide along a wall rather than stop dead, and stay put where neither works. */
  function walk(from, p) {
    if (canStand(p, R)) return;
    if (canStand({ x: p.x, z: from.z }, R)) { p.z = from.z; return; }
    if (canStand({ x: from.x, z: p.z }, R)) { p.x = from.x; return; }
    p.x = from.x; p.z = from.z;
  }
  /** Keep a point out of the two solid blocks (and, when it is nowhere it may stand, in the cabin). */
  function collide(p) {
    if (!canStand(p, R)) {
      p.x = Math.max(-CABIN.halfWidth + R, Math.min(CABIN.halfWidth - R, p.x));
      p.z = Math.max(CABIN.front + R, Math.min(CABIN.rear - R, p.z));
    }
    for (const b of BLOCKS) {
      const x0 = b.x0 - R, x1 = b.x1 + R, z0 = b.z0 - R, z1 = b.z1 + R;
      if (p.x <= x0 || p.x >= x1 || p.z <= z0 || p.z >= z1) continue;
      const push = [[p.x - x0, 'x', x0], [x1 - p.x, 'x', x1], [p.z - z0, 'z', z0], [z1 - p.z, 'z', z1]].sort((a, b2) => a[0] - b2[0])[0];
      p[push[1]] = push[2];
    }
  }

  Object.assign(api, {
    update(dt) {
      if (!api.enabled) return;
      if (sticksHold.step(keys.has('KeyA') && keys.has('KeyB'), dt)) { api.sticks = !api.sticks; onSticks?.(api.sticks); }
      const go = api.sticks && !keys.has('KeyB') && !seat;
      const f = !go ? 0 : (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const s = !go ? 0 : (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      if (go && keys.has('KeyQ')) yaw += dt * 1.8;
      if (go && keys.has('KeyE')) yaw -= dt * 1.8;
      if (f || s) {
        const n = Math.hypot(f, s);
        const from = { x: rig.position.x, z: rig.position.z };
        rig.position.x += ((-Math.sin(yaw) * f + Math.cos(yaw) * s) / n) * SPEED * dt;
        rig.position.z += ((-Math.cos(yaw) * f - Math.sin(yaw) * s) / n) * SPEED * dt;
        walk(from, rig.position);
      }
      if (!seat) collide(rig.position); // (a jump seat is against the bulkhead: nowhere one may stand)
      rig.rotation.set(0, yaw, 0);
      camera.rotation.set(pitch, 0, 0);
      const eye = seat ? seat.eye : keys.has('KeyC') ? CROUCH : CABIN.eye; // (eased: getting down takes a moment)
      camera.position.y += (eye - camera.position.y) * Math.min(1, dt * 8);
    },
    teleport(x, z, toYaw = yaw) {
      rig.position.set(x, 0, z);
      yaw = toYaw;
      pitch = 0;
      collide(rig.position);
      api.update(0);
    },
    look(toYaw, toPitch = 0) { yaw = toYaw; pitch = toPitch; api.update(0); },
    /** Sit down in a jump seat: at (x, z) looking along toYaw, eyes at `eye`; no walking until stand(). */
    sit(x, z, toYaw, eye) { seat = { eye }; rig.position.set(x, 0, z); yaw = toYaw; pitch = 0; },
    /** Get up from the seat, onto (x, z). */
    stand(x, z, toYaw = yaw) { seat = null; api.teleport(x, z, toYaw); },
    /** One step as walking does it (walls and doors stop it), for tests. */
    move(dx, dz) {
      const from = { x: rig.position.x, z: rig.position.z };
      rig.position.x += dx;
      rig.position.z += dz;
      walk(from, rig.position);
      collide(rig.position);
      return { x: rig.position.x, z: rig.position.z };
    },
    /** The crosshair ray, world space. */
    ray() {
      camera.updateWorldMatrix(true, false);
      return { origin: camera.getWorldPosition(new THREE.Vector3()), dir: camera.getWorldDirection(new THREE.Vector3()) };
    },
    feet: () => rig.position.clone(),
  });
  Object.defineProperty(api, 'seated', { get: () => !!seat }); // (not in Object.assign: it would copy the value once)
  return api;
}
