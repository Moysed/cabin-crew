// Fortal Game SDK · client/xr/hands.js
// Hand tracking (Quest: put the controllers down): each tracked hand becomes the same button pad a controller gives,
// so a game reads one kind of input:
//   pinch (thumb + index tips)        -> trigger (button 0)
//   fist (fingertips in the palm)     -> grip (button 1)
//   tap the MENU button on the back of the left wrist with the right index fingertip -> Y (button 5) on the left pad,
//     or B (button 5) on the right pad while mr.busy is true (a setup step: skip / cancel)
// Each hand's grip object is driven from the palm, so things held "in the hand" follow it. In scenes without passthrough
// set hands.showJoints = true to see the hands as joint spheres.
import * as THREE from 'three';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';

const PINCH_ON = 0.018, PINCH_OFF = 0.035; // m between thumb and index tips (a gap so it doesn't flicker)
const FIST_ON = 0.075, FIST_OFF = 0.095; // m: mean fingertip distance from the palm centre
const TAP = 0.03, TAP_REARM = 0.07; // m: the wrist button press, and how far away before it presses again
const TIPS = ['index-finger-tip', 'middle-finger-tip', 'ring-finger-tip', 'pinky-finger-tip'];

export class XrHands {
  /** @param mr the MrSession (src/sdk/xr/mr.js) */
  constructor(mr) {
    this.mr = mr;
    this.state = {}; // side -> { tracked, pinch, fist, menuTap }
    this.hands = {}; // side -> three's XRHand group
    this.models = [];
    this.showJoints = false;
    this.button = wristButton();
    mr.scene.add(this.button);
    this.tapArmed = true;
    const factory = new XRHandModelFactory();
    for (let i = 0; i < 2; i++) {
      const hand = mr.renderer.xr.getHand(i);
      mr.rig.add(hand);
      const model = factory.createHandModel(hand, 'spheres');
      hand.add(model);
      this.models.push(model);
      hand.addEventListener('connected', (e) => { if (e.data.hand) this.hands[e.data.handedness] = hand; });
      hand.addEventListener('disconnected', () => {
        for (const [k, h] of Object.entries(this.hands)) if (h === hand) { delete this.hands[k]; delete this.state[k]; }
      });
    }
  }

  /** Is this input source a tracked hand (not a controller)? */
  isHand(src) { return !!src.hand && !!this.hands[src.handedness]; }

  /** Any hand tracked right now? */
  get active() { return Object.values(this.state).some((s) => s.tracked); }

  /** Every frame, before input is read: gestures and grip points from the joints. */
  update() {
    for (const m of this.models) m.visible = this.showJoints;
    const head = this.mr.head();
    this.button.visible = false;
    const w = (o) => o.getWorldPosition(new THREE.Vector3());
    for (const [side, hand] of Object.entries(this.hands)) {
      const j = (name) => hand.joints[name];
      const wrist = j('wrist'), thumb = j('thumb-tip'), index = j('index-finger-tip'), mid = j('middle-finger-phalanx-proximal');
      const indexK = j('index-finger-phalanx-proximal'), pinkyK = j('pinky-finger-phalanx-proximal');
      if (!wrist?.visible || !thumb || !index || !mid) { this.state[side] = { tracked: false }; continue; }
      const s = (this.state[side] ??= {});
      s.tracked = true;
      const pinchD = w(thumb).distanceTo(w(index));
      s.pinch = s.pinch ? pinchD < PINCH_OFF : pinchD < PINCH_ON;
      const palm = w(wrist).lerp(w(mid), 0.55);
      const curl = TIPS.reduce((sum, t) => sum + (j(t) ? w(j(t)).distanceTo(palm) : 0.1), 0) / TIPS.length;
      s.fist = s.fist ? curl < FIST_OFF : curl < FIST_ON;
      const across = w(indexK).sub(w(pinkyK)), along = w(mid).sub(w(wrist));
      this.driveGrip(side, palm, along, across);
      if (side !== 'left') continue;
      const palmOut = along.clone().cross(across).normalize();
      this.button.position.copy(w(wrist)).addScaledVector(palmOut, -0.035).addScaledVector(along.clone().normalize(), -0.02);
      this.button.lookAt(head);
      this.button.visible = true;
    }
    const left = this.state.left, tip = this.hands.right?.joints['index-finger-tip'];
    if (left) left.menuTap = false;
    if (this.button.visible && left?.tracked && tip?.visible) {
      const d = tip.getWorldPosition(new THREE.Vector3()).distanceTo(this.button.position);
      if (d > TAP_REARM) this.tapArmed = true;
      if (d < TAP && this.tapArmed) { this.tapArmed = false; left.menuTap = true; }
    }
  }

  /** A controller-like pad for a tracked hand (null when it's a controller or the hand is lost). */
  pad(side) {
    const s = this.state[side];
    if (!s?.tracked) return null;
    const b = (pressed) => ({ pressed, value: pressed ? 1 : 0 });
    const tap = !!this.state.left?.menuTap, busy = !!this.mr.busy;
    return { hand: true, buttons: [b(s.pinch), b(s.fist), b(false), b(false), b(false), b(side === 'left' ? tap && !busy : tap && busy)], axes: [0, 0, 0, 0] };
  }

  /** The grip object on the palm: -Z through the fist toward the index side, +Y back toward the top of the wrist. */
  driveGrip(side, palm, along, across) {
    const grip = this.mr.controllers[side]?.grip;
    if (!grip) return;
    const z = across.clone().normalize().negate();
    const y = along.clone().negate().projectOnPlane(z).normalize();
    const x = new THREE.Vector3().crossVectors(y, z).normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    const rig = this.mr.rig;
    const local = rig.worldToLocal(palm.clone());
    const rq = rig.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q);
    grip.matrix.compose(local, rq, new THREE.Vector3(1, 1, 1));
    grip.matrixWorldNeedsUpdate = true;
    grip.visible = true;
  }

  dispose() {
    this.button.removeFromParent();
    for (const h of Object.values(this.hands)) h.removeFromParent();
  }
}

function wristButton() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(20,14,16,0.85)';
  ctx.beginPath(); ctx.arc(64, 64, 60, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = 8; ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = '800 34px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('MENU', 64, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
  mesh.renderOrder = 998;
  mesh.visible = false;
  return mesh;
}
