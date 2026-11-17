// Your own hands in MR, on the controllers (Mond 2026-11-17: "เอาให้ทั้งสองเกมมีมือด้วย"): Order Up!'s glove
// (assets/hands/glove.fbx, kitchen-mr's Hand.fbx) at each controller, its fingers curling from the trigger (index),
// the grip (the other three) and a thumb resting on A/B or X/Y, the way Order Up! does it (order-in-web
// src/glove-hands.js, XRHandController.cs). Where: the grip (in the palm); which way: the controller's aim, as Order
// Up!'s MrInput. The per-side turn and the right hand's mirror are XrPlayer.prefab's "Hand" nodes.
// Unlit (a matcap: the passthrough room has no light to match), no shadow.
// (Same file in Woodshop and Cabin Crew: copied, not shared.)
//   const gloves = createControllerHands(rig); ... gloves.update(mr, dt) every MR frame; gloves.show(false) to hide
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const URL_GLOVE = 'hands/glove.fbx';
const THUMB_PER_SECOND = 8; // XRHandController.thumbCurlPerSecond
const D2R = Math.PI / 180;
/** The last key of each finger bone's clip (Unity local euler degrees), and the parameter that weights it. */
const CURLED = {
  Index: { index1: [-74.875, 106.624, -4.987], index2: [0, 0, -82.064], index3: [0, 0, -86.148] },
  ThreeFingers: {
    middle1: [-80.399, 18.783, 71.25], middle2: [-1.633, 9.353, -71.762], middle3: [0, 0, -62.592],
    ring1: [-74.857, -25.887, -254.603], ring2: [0, 0, -56.364], ring3: [0, 0, -48.652],
    pinky1: [-15.876, -1.503, 65.51], pinky2: [0, 0, -66.213], pinky3: [0, 0, -54.919],
  },
  Thumb: { thumb1: [6.148, 173.595, 12.568], thumb2: [4.464, 5.195, -40.562], thumb3: [0, 0, -50.026] },
};
/** XrPlayer.prefab: Right Hand / Left Hand > Hand (Hand.fbx): its turn and scale under the hand anchor. */
const MOUNT = {
  right: { q: [0.0113065308, -0.009160905, -0.704108655, 0.709943235], s: [-1, 1, 1] },
  left: { q: [-0.006445556, -0.0130466381, 0.5374212, 0.8431884], s: [1, 1, 1] },
};
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
const _x = new THREE.Quaternion(), _y = new THREE.Quaternion(), _z = new THREE.Quaternion();
/** A Unity local euler (z, then x, then y) as the FBX's own local rotation (Unity read the file mirrored in x). */
function fbxRotation([x, y, z], out = new THREE.Quaternion()) {
  out.copy(_y.setFromAxisAngle(AY, y * D2R)).multiply(_x.setFromAxisAngle(AX, x * D2R)).multiply(_z.setFromAxisAngle(AZ, z * D2R));
  return out.set(out.x, -out.y, -out.z, out.w);
}

/** A soft white cloth lit from above, as a matcap. */
function gloveMatcap() {
  const SIZE = 64, c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d'), r = SIZE / 2;
  const shade = g.createRadialGradient(r, r * 0.8, 0, r, r, r);
  shade.addColorStop(0, '#f6f4ef');
  shade.addColorStop(0.65, '#dcd9d2');
  shade.addColorStop(1, '#8f8c86');
  g.fillStyle = shade;
  g.fillRect(0, 0, SIZE, SIZE);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** @param parent  where the hands live (the scene: they are placed in world space) */
export function createControllerHands(parent) {
  const sides = {}; // side -> { node, bones: [{ bone, rest, curled, param }], Index, ThreeFingers, Thumb }
  let shown = true, ready = false;
  const material = new THREE.MeshMatcapMaterial({ matcap: gloveMatcap() });
  const _q = new THREE.Quaternion();

  function mount(fbx, side) {
    const node = new THREE.Group();
    node.name = `glove-${side}`;
    node.visible = false;
    const turn = new THREE.Group();
    turn.quaternion.fromArray(MOUNT[side].q);
    turn.scale.fromArray(MOUNT[side].s);
    const holder = new THREE.Group(); // the file's axes and centimetres: a half turn about y, at 1/100
    holder.rotation.y = Math.PI;
    holder.scale.setScalar(0.01);
    const glove = cloneSkinned(fbx);
    holder.add(glove);
    turn.add(holder);
    node.add(turn);
    parent.add(node);
    const named = {};
    glove.traverse((o) => {
      if (o.isBone) named[o.name.replace(/^hands:?b_l_/, '')] = o;
      if (o.isMesh) {
        o.material = material;
        o.frustumCulled = false; // (its bounds are the bind pose's, a metre off)
        o.castShadow = o.receiveShadow = false;
      }
    });
    const bones = [];
    for (const [param, set] of Object.entries(CURLED)) {
      for (const [name, euler] of Object.entries(set)) {
        const bone = named[name];
        if (bone) bones.push({ bone, rest: bone.quaternion.clone(), curled: fbxRotation(euler), param });
      }
    }
    sides[side] = { node, bones, Index: 0, ThreeFingers: 0, Thumb: 0 };
  }

  const api = {
    /** Load the glove (once). Fails quietly: no hands, the game plays on. */
    load(base = document.baseURI) {
      api.loading ??= new FBXLoader().loadAsync(new URL(URL_GLOVE, base).href)
        .then((fbx) => { for (const side of ['right', 'left']) mount(fbx, side); ready = true; })
        .catch((e) => console.warn('[hands] the glove failed to load: no hands drawn', e));
      return api.loading;
    },
    get ready() { return ready; },
    /** Show or hide both (hidden: e.g. while the tape is fitted, or out of MR). */
    show(v) { shown = v; if (!v) api.hide(); },
    /** Hide them now (MR ended: update() is not called any more). */
    hide() { for (const s of Object.values(sides)) s.node.visible = false; },
    /** Every MR frame: each glove at its controller, its fingers from its buttons. */
    update(mr, dt) {
      if (!ready) return;
      for (const side of ['right', 'left']) {
        const s = sides[side], c = mr?.controllers?.[side];
        const on = shown && !!c && c.grip.visible && !mr.usingHands;
        s.node.visible = on;
        if (!on) continue;
        c.grip.getWorldPosition(s.node.position);
        if (c.ray.visible) s.node.quaternion.copy(c.ray.getWorldQuaternion(_q));
        else c.grip.getWorldQuaternion(s.node.quaternion);
        const pad = mr.session?.inputSources ? [...mr.session.inputSources].find((x) => x.handedness === side && x.gamepad)?.gamepad : null;
        const b = pad?.buttons ?? [];
        s.Index = b[0]?.value ?? 0;
        s.ThreeFingers = b[1]?.value ?? 0;
        const thumbDown = !!(b[4]?.touched || b[5]?.touched || b[3]?.touched);
        s.Thumb = THREE.MathUtils.clamp(s.Thumb + (thumbDown ? 1 : -1) * THUMB_PER_SECOND * dt, 0, 1);
        for (const k of s.bones) k.bone.quaternion.slerpQuaternions(k.rest, k.curled, s[k.param]);
      }
    },
    /** For tests: { side: { visible, curls: [index, three, thumb], at: [x, y, z] } }. */
    info() {
      const out = {};
      for (const [side, s] of Object.entries(sides)) out[side] = { visible: s.node.visible, curls: [s.Index, s.ThreeFingers, s.Thumb], at: s.node.position.toArray(), bones: s.bones.length };
      return out;
    },
    sides,
  };
  return api;
}
