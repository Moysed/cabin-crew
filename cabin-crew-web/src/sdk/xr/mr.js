// Fortal Game SDK · client/xr/mr.js
// A Quest mixed-reality session (WebXR immersive-ar: passthrough) around your three.js scene:
//   const mr = await startMr({ renderer, scene, rig, camera });  // from a click, before any other await
//   in your frame loop: mr.update(dt); then read mr.btn('right', 'trigger').pressed, mr.stick('left') ...
// rig: a Group holding the camera; it's "where the room is" in your world (move / turn it to move the player).
// Controllers and tracked hands give the same input (src/sdk/xr/hands.js). Buttons by name per side:
//   trigger, grip, stick (click), a / x (lower face button), b / y (upper face button).
import * as THREE from 'three';
import { XrHands } from './hands.js';

const BUTTONS = { trigger: 0, grip: 1, stick: 3, a: 4, x: 4, b: 5, y: 5 };
const DEADZONE = 0.15;

/** Can this browser run a passthrough MR session? */
export async function mrSupported() {
  try { return !!(await navigator.xr?.isSessionSupported('immersive-ar')); } catch { return false; }
}

/** Start MR. Call it straight from a click (browsers need the user's gesture), before any other await. */
export async function startMr({ renderer, scene, rig, camera, hands = true, anchors = false, features = [] }) {
  const session = await navigator.xr.requestSession('immersive-ar', {
    requiredFeatures: ['local-floor'],
    optionalFeatures: ['bounded-floor', ...features, ...(anchors ? ['anchors'] : []), ...(hands ? ['hand-tracking'] : [])], // (anchors: a saved booth, client/xr/saved-room.js; asked only when used: Quest may ask about spatial data)
  });
  const mr = new MrSession({ renderer, scene, rig, camera, session });
  await mr.begin();
  return mr;
}

export class MrSession {
  constructor({ renderer, scene, rig, camera, session }) {
    Object.assign(this, { renderer, scene, rig, camera, session });
    this.controllers = {}; // side -> { ray, grip }  (ray: the pointing ray, -Z forward; grip: where the hand holds)
    this.busy = false; // a setup step is running (the wrist tap means B, not Y)
    this.state = {}; // 'side:button' -> held last frame
    this.now = {}; // 'side:button' -> { held, pressed, released } this frame
    this.onEnd = null; // called once when the session ends
    this.onReset = null; // the headset's view was reset (the room moved): re-align then
  }

  async begin() {
    const r = this.renderer;
    r.xr.enabled = true;
    r.xr.setReferenceSpaceType('local-floor');
    await r.xr.setSession(this.session);
    r.xr.getReferenceSpace()?.addEventListener('reset', () => this.onReset?.());
    this.saved = { autoClear: r.autoClear, clear: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha(), background: this.scene.background };
    r.setClearColor(0x000000, 0); // transparent: passthrough shows through
    this.scene.background = null;
    this.camera.position.set(0, 0, 0);
    this.camera.rotation.set(0, 0, 0);
    for (let i = 0; i < 2; i++) {
      const ray = r.xr.getController(i), grip = r.xr.getControllerGrip(i);
      this.rig.add(ray, grip);
      ray.addEventListener('connected', (e) => { this.controllers[e.data.handedness] = { ray, grip }; });
      ray.addEventListener('disconnected', () => { for (const [k, c] of Object.entries(this.controllers)) if (c.ray === ray) delete this.controllers[k]; });
    }
    this.hands = new XrHands(this);
    this.session.addEventListener('end', () => this.cleanup());
  }

  /** Every frame, first: hands, then this frame's buttons (pressed / released are edges, held is the state). */
  update() {
    this.hands.update();
    this.pads = {};
    for (const src of this.session.inputSources) {
      const pad = this.hands.isHand(src) ? this.hands.pad(src.handedness) : src.gamepad;
      if (pad) this.pads[src.handedness] = pad;
    }
    this.now = {};
    for (const side of ['left', 'right']) {
      for (const [name, i] of Object.entries(BUTTONS)) {
        const key = `${side}:${name}`, held = !!this.pads[side]?.buttons[i]?.pressed, was = !!this.state[`${side}:${i}`];
        this.now[key] = { held, pressed: held && !was, released: !held && was };
      }
      for (const i of new Set(Object.values(BUTTONS))) this.state[`${side}:${i}`] = !!this.pads[side]?.buttons[i]?.pressed;
    }
  }

  /** A button this frame: { held, pressed, released }. */
  btn(side, name) { return this.now[`${side}:${name}`] ?? { held: false, pressed: false, released: false }; }

  /** A thumbstick: [x, y] (0 inside the dead zone; hands have none). */
  stick(side) {
    const a = this.pads?.[side]?.axes;
    if (!a) return [0, 0];
    const [x, y] = a.length >= 4 ? [a[2], a[3]] : [a[0] ?? 0, a[1] ?? 0];
    return Math.hypot(x, y) < DEADZONE ? [0, 0] : [x, y];
  }

  /** Are tracked hands standing in for the controllers? */
  get usingHands() { return this.hands?.active ?? false; }

  /** A buzz in that hand's controller. */
  pulse(side, intensity = 0.5, ms = 50) {
    for (const src of this.session.inputSources) {
      if (src.handedness !== side) continue;
      try { src.gamepad?.hapticActuators?.[0]?.pulse?.(intensity, ms); } catch { /* none */ }
    }
  }

  /** The head (the camera) in world space. */
  head() { return this.camera.getWorldPosition(new THREE.Vector3()); }

  /** The way the head faces, as a yaw (0 = looking down -Z). */
  headYaw() { const d = this.camera.getWorldDirection(new THREE.Vector3()); return Math.atan2(-d.x, -d.z); }

  /** Turn the room about your head (snap turn: you don't swing through the world). */
  turn(angle) {
    const before = this.head();
    this.rig.rotation.y += angle;
    this.rig.updateMatrixWorld(true);
    const after = this.head();
    this.rig.position.x += before.x - after.x;
    this.rig.position.z += before.z - after.z;
  }

  /** The pointing ray of a hand: { origin, dir } in world space, or null. */
  ray(side = 'right') {
    const c = this.controllers[side];
    if (!c) return null;
    c.ray.updateWorldMatrix(true, false);
    return { origin: c.ray.getWorldPosition(new THREE.Vector3()), dir: new THREE.Vector3(0, 0, -1).transformDirection(c.ray.matrixWorld) };
  }

  /** Leave MR. */
  end() { this.session.end().catch(() => {}); }

  cleanup() {
    if (this.ended) return;
    this.ended = true;
    const r = this.renderer;
    r.setClearColor(this.saved.clear, this.saved.alpha);
    r.autoClear = this.saved.autoClear;
    this.scene.background = this.saved.background;
    this.hands.dispose();
    for (const c of Object.values(this.controllers)) { c.ray.removeFromParent(); c.grip.removeFromParent(); }
    this.rig.position.set(0, 0, 0);
    this.rig.rotation.set(0, 0, 0);
    this.rig.scale.setScalar(1);
    this.onEnd?.();
  }
}
