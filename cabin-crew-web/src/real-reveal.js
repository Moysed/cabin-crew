// MR safety, as in Woodshop (Mond 2026-12-01: "ทำให้เหมือน woodshop ถ้าใกล้กำแพงจะ passthrough"): the real room shows
// through the cabin WHERE you are close to it, not the whole view. Each real surface near you is drawn as a "window"
// that takes the picture away to passthrough: nothing past FAR m from your head (across the floor), fully real within
// NEAR m. The floor is never revealed (any face-up surface within FLOOR_BAND of the real floor), so the cabin floor stays.
// The surfaces:
//   a) the headset's own room (Quest Space Setup): WebXR mesh detection (furniture and walls as meshes), else plane
//      detection (flat outlines); the floor and the ceiling are left out;
//   b) the venue's walls and keep-out boxes (src/venues/*.json: the parked car, hedges, motorbikes) through where the
//      cabin was lined up on its tape (prox.js venueObstacles, in the headset's space): a car the room scan never saw
//      still shows through when you walk up to it.
// The window material does not paint, it takes away: out = dst * (1 - k) on colour and alpha (premultiplied: 0 alpha is
// the camera feed). No depth test: a real wall shows through a seat in front of it.
//   const rv = makeRealReveal({ renderer, rig, camera }); every frame: rv.frame(on, venueObstacles)
// The geometry lives in the rig (the reference space IS the rig's inside), so it follows a placed cabin.
import * as THREE from 'three';

export const REVEAL = { near: 0.5, far: 1.2, floorBand: 0.25, wallH: 2.6, boxH: 1.5 }; // (m: Woodshop's distances; a venue wall / a keep-out box with no height of its own stands this tall)
export const REVEAL_ORDER = 10001; // after the world and the scene-change black (main.js fader, 10000)
const SKIP = new Set(['floor', 'ceiling']);

function revealMaterial(head, floor) {
  return new THREE.ShaderMaterial({
    uniforms: { uHead: { value: head }, uNear: { value: REVEAL.near }, uFar: { value: REVEAL.far }, uFloor: floor, uBand: { value: REVEAL.floorBand } },
    vertexShader: /* glsl */`
      varying vec3 vW;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uHead; uniform float uNear, uFar, uFloor, uBand;
      varying vec3 vW;
      void main() {
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); // (the face's own normal, whatever way the mesh winds)
        if (abs(n.y) > 0.8 && vW.y - uFloor < uBand) discard; // (the real floor: never revealed, the cabin floor stays)
        float k = 1.0 - smoothstep(uNear, uFar, distance(vW.xz, uHead.xz)); // (across the floor: a car bonnet at your knees is close)
        if (k <= 0.002) discard;
        gl_FragColor = vec4(0.0, 0.0, 0.0, k);
      }`,
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
}

/** The venue's obstacles (prox.js venueObstacles: [x, z] in the headset's space) as surfaces: a room outline's walls
 *  as upright quads, a keep-out box as its four sides and its top. One geometry for all of them. */
export function venueGeometry(obs) {
  const pos = [];
  const quad = (a, b, y0, y1) => pos.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y0, a[1], b[0], y1, b[1], a[0], y1, a[1]);
  for (const o of obs ?? []) {
    if (!o.poly?.length) continue;
    const room = o.kind === 'room', y0 = room ? 0 : (o.y0 ?? 0), y1 = room ? REVEAL.wallH : (o.y1 ?? REVEAL.boxH);
    for (let i = 0; i < o.poly.length; i++) quad(o.poly[i], o.poly[(i + 1) % o.poly.length], y0, y1);
    if (!room) { const c = o.poly; for (let i = 1; i + 1 < c.length; i++) pos.push(c[0][0], y1, c[0][1], c[i][0], y1, c[i][1], c[i + 1][0], y1, c[i + 1][1]); } // (its top: a fan, the boxes are convex)
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
}

export function makeRealReveal({ renderer, rig, camera, keep = () => [] }) {
  const head = new THREE.Vector3();
  const floor = { value: 0 }; // (the real floor's world height: the rig's own y)
  const mat = revealMaterial(head, floor);
  const root = new THREE.Group();
  root.name = 'real-reveal';
  rig.add(root);
  const seen = new Map(); // XRMesh | XRPlane -> { mesh, changed }
  const m = new THREE.Matrix4();
  let kinds = { meshes: 0, planes: 0, venue: 0 };
  const venue = { obs: null, mesh: null };
  const lifted = new Map(); // what the game tells me (toasts, my wrist board) stays over the windows

  const add = (geo, name) => { const e = new THREE.Mesh(geo, mat); e.renderOrder = REVEAL_ORDER; e.frustumCulled = false; e.raycast = () => {}; e.name = name; root.add(e); return e; };
  const meshGeo = (xm) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(xm.vertices), 3));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(xm.indices), 1));
    return g;
  };
  const planeGeo = (xp) => new THREE.ShapeGeometry(new THREE.Shape(xp.polygon.map((p) => new THREE.Vector2(p.x, -p.z)))).rotateX(-Math.PI / 2); // (the outline lies in the plane's x-z)

  function track(frame, ref, items, space, geo, label) {
    const live = new Set();
    for (const it of items ?? []) {
      if (SKIP.has(it.semanticLabel) || (label === 'plane' && it.orientation === 'horizontal' && !it.semanticLabel)) continue; // (an unlabelled horizontal plane is most likely floor)
      live.add(it);
      let e = seen.get(it);
      if (!e || e.changed !== it.lastChangedTime) {
        if (e) { e.mesh.geometry.dispose(); e.mesh.geometry = geo(it); }
        else { e = { mesh: add(geo(it), `real-${it.semanticLabel ?? label}`) }; e.mesh.matrixAutoUpdate = false; seen.set(it, e); }
        e.changed = it.lastChangedTime;
      }
      const pose = frame.getPose(it[space], ref);
      e.mesh.visible = !!pose;
      if (pose) { e.mesh.matrix.copy(m.fromArray(pose.transform.matrix)); e.mesh.matrixWorldNeedsUpdate = true; }
    }
    return live;
  }

  function lift(on) {
    if (on) { for (const o of keep()) if (o && !lifted.has(o)) { lifted.set(o, o.renderOrder); o.renderOrder = REVEAL_ORDER + 1 + Math.max(0, o.renderOrder) / 1000; } }
    else if (lifted.size) { for (const [o, r] of lifted) o.renderOrder = r; lifted.clear(); }
  }

  const api = {
    root,
    /** on: MR, the cabin placed. venueObs: the venue's obstacles in the headset's space ([] for none). sim: { head }
     *  for a PC test (no XR frame: the venue's windows only, from that head). */
    frame(on, venueObs = [], sim = null, place = null) { // place (sim only): { x, z, yaw } the headset space in the cabin's (floor-place rigFor), as the MR rig would put it
      const frame = renderer.xr.getFrame?.(), ref = renderer.xr.getReferenceSpace?.();
      root.visible = !!(on && ((frame && ref) || sim));
      lift(root.visible);
      if (!root.visible) return;
      rig.updateMatrixWorld(true);
      if (sim && place) { // (a PC: the desktop rig walks with the player, so the headset space is put in the WORLD where the MR rig would put it)
        root.matrixAutoUpdate = false;
        root.matrix.copy(m.copy(rig.matrixWorld).invert()).multiply(new THREE.Matrix4().makeRotationY(place.yaw).setPosition(place.x, 0, place.z));
        root.updateMatrixWorld(true);
      } else if (!root.matrixAutoUpdate) { root.matrixAutoUpdate = true; root.matrix.identity(); root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); }
      if (sim) head.fromArray(sim.head).applyMatrix4(root.matrixWorld); else camera.getWorldPosition(head);
      floor.value = sim ? 0 : new THREE.Vector3().setFromMatrixPosition(rig.matrixWorld).y;
      if (venue.obs !== venueObs) { // (a new placing: rebuild the venue's surfaces once)
        if (venue.mesh) { root.remove(venue.mesh); venue.mesh.geometry.dispose(); }
        venue.obs = venueObs; venue.mesh = venueObs.length ? add(venueGeometry(venueObs), 'real-venue') : null;
      }
      let live = new Set();
      if (frame && ref && !sim) {
        const meshes = frame.detectedMeshes, planes = frame.detectedPlanes, useMeshes = meshes && meshes.size > 0; // (meshes when the headset gives them, else planes)
        live = useMeshes ? track(frame, ref, meshes, 'meshSpace', meshGeo, 'mesh') : track(frame, ref, planes, 'planeSpace', planeGeo, 'plane');
        kinds = { meshes: useMeshes ? live.size : 0, planes: useMeshes ? 0 : live.size, venue: venueObs.length };
      } else kinds = { meshes: 0, planes: 0, venue: venueObs.length };
      for (const [it, e] of seen) if (!live.has(it)) { root.remove(e.mesh); e.mesh.geometry.dispose(); seen.delete(it); }
    },
    reset() { for (const [, e] of seen) { root.remove(e.mesh); e.mesh.geometry.dispose(); } seen.clear(); if (venue.mesh) { root.remove(venue.mesh); venue.mesh.geometry.dispose(); } venue.obs = venue.mesh = null; root.visible = false; lift(false); },
    dispose() { api.reset(); root.removeFromParent(); },
    /** What it shows (tests, the debug panel). */
    info: () => ({ ...kinds, shown: root.visible, surfaces: root.children.length }),
  };
  return api;
}
