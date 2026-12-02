// The safety fade in the headset (Mond 2026-11-26): near a real wall or a real obstacle the virtual world fades out to
// full passthrough, and back in as you step away. The maths is src/prox.js; this file reads the obstacles and draws it.
// Obstacles, all of them that there are (the nearest wins):
//   a) the headset's own room: WebXR plane detection (Quest's Space Setup: walls, doors, windows, tables, couches) and
//      mesh detection (its furniture boxes; the whole-room scan is skipped), in the headset's space, any room;
//   b) the venue's walls / play area / keep-out boxes (src/venues/*.json), through where the cabin was lined up;
//   c) with neither, the WebXR bounded-floor boundary (Guardian), if the session has one.
// Measured from the head and both controllers, on the floor (hands: in 3D where the obstacle's height is known).
// The fade: ONE full-screen triangle drawn after the world with a blend that scales what is already in the framebuffer,
// colour and alpha alike, by (1 - k): k 1 leaves (0, 0, 0, 0), which the headset shows as the camera feed. No material
// is touched and nothing else is drawn: one draw call while k > 0, none at k 0. Toasts and my wrist / call boards stay
// (keep(): lifted over the erase while it is up): what the game tells me still reads in full passthrough.
//   const pf = createProxFade({ scene, debug });
//   every frame in MR (after the rig moved, before render): pf.update(dt, { active, frame, refSpace, session, head, hands, venue })
//   pf.reset() when MR ends; pf.info() -> { k, target, d, from, source, name, counts }
import * as THREE from 'three';
import { PROX, fadeFor, easeTo, nearest, planeObstacle, meshObstacle } from './prox.js';

const ORDER = 10001; // after everything in the world, the scene-change black (main.js fader, 10000) too: passthrough wins

/** Optional XR features to ask for (startMr's features): unsupported ones are simply not given. */
export const PROX_FEATURES = ['plane-detection', 'mesh-detection'];

export function createProxFade({ scene, keep = () => [] }) {
  // a triangle over the whole view in clip space (both eyes, any projection): no matrices, nothing to cull
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { k: { value: 0 } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform float k; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, k); }',
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    // out = dst * (1 - k), for the colour and the alpha (the headset's layer is premultiplied: 0 alpha is passthrough)
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  const quad = new THREE.Mesh(geo, mat);
  quad.name = 'prox-fade';
  quad.frustumCulled = false;
  quad.renderOrder = ORDER;
  quad.visible = false;
  scene.add(quad);

  let k = 0, target = 0, forced = null, near = { d: Infinity, from: null, source: null, name: null }, refreshIn = 0;
  let room = []; // planes + meshes, re-read every REFRESH s
  let bounds = null, boundsSpace = null, boundsAsked = null; // the bounded-floor boundary: { space, poly in its own space }
  const lifted = new Map(); // mesh -> its own renderOrder (while the erase is up)
  const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), boxes = new WeakMap(); // XRMesh -> { t, b }
  const counts = { planes: 0, meshes: 0, venue: 0, bounds: 0 };

  function readRoom(frame, refSpace) {
    const out = [];
    let planes = 0, meshes = 0;
    for (const plane of frame.detectedPlanes ?? []) {
      const pose = frame.getPose(plane.planeSpace, refSpace);
      if (!pose) continue;
      m4.fromArray(pose.transform.matrix);
      const pts = [...plane.polygon].map((q) => v.set(q.x, q.y, q.z).applyMatrix4(m4).toArray());
      const o = planeObstacle({ orientation: plane.orientation, label: plane.semanticLabel, pts });
      if (o) { out.push(o); planes++; }
    }
    for (const mesh of frame.detectedMeshes ?? []) {
      if (mesh.semanticLabel === 'global mesh') continue; // (the whole room's scan: not one thing; skipped before any work)
      const pose = frame.getPose(mesh.meshSpace, refSpace);
      if (!pose) continue;
      let box = boxes.get(mesh); // (its box in its own space: worked out once per change of the mesh)
      if (!box || box.t !== mesh.lastChangedTime) boxes.set(mesh, box = { t: mesh.lastChangedTime, b: boxOf(mesh.vertices) });
      m4.fromArray(pose.transform.matrix);
      const pts = corners(box.b).map((c) => v.set(...c).applyMatrix4(m4).toArray());
      const o = meshObstacle({ label: mesh.semanticLabel, pts });
      if (o) { out.push(o); meshes++; }
    }
    counts.planes = planes; counts.meshes = meshes;
    return out;
  }

  function readBounds(frame, refSpace, session) {
    if (!boundsAsked && session?.requestReferenceSpace) {
      const asked = boundsAsked = session.requestReferenceSpace('bounded-floor').then((s) => {
        const pts = s.boundsGeometry ?? [];
        if (asked === boundsAsked && pts.length >= 3) { boundsSpace = s; bounds = pts.map((q) => [q.x, q.z]); } // (not a session that has ended since)
      }).catch(() => { /* no boundary in this session */ });
    }
    if (!boundsSpace) return [];
    const pose = frame.getPose(boundsSpace, refSpace);
    if (!pose) return [];
    m4.fromArray(pose.transform.matrix);
    return [{ kind: 'room', poly: bounds.map(([x, z]) => { v.set(x, 0, z).applyMatrix4(m4); return [v.x, v.z]; }), source: 'bounds', name: 'boundary' }];
  }

  function lift(on) {
    if (on) {
      for (const m of keep()) if (m && !lifted.has(m)) { lifted.set(m, m.renderOrder); m.renderOrder = ORDER + 1 + Math.max(0, m.renderOrder) / 1000; }
    } else if (lifted.size) {
      for (const [m, o] of lifted) m.renderOrder = o;
      lifted.clear();
    }
  }

  const api = {
    quad,
    /**
     * Every frame. active: MR, placed, not switched off (else it eases off at once). frame / refSpace / session: the
     * XRFrame, three's reference space (renderer.xr), the session (absent on a PC: planes and the boundary skipped).
     * head: [x, y, z], hands: [[x, y, z] | null, ...], in the headset's floor space. venue: its obstacles there (prox.js
     * venueObstacles) or []. sim: obstacles to use instead of the headset's own (tests).
     */
    update(dt, { active, frame = null, refSpace = null, session = null, head = null, hands = [], venue = [], sim = null }) {
      if (forced != null) return k;
      if (!active) { k = target = 0; quad.visible = false; mat.uniforms.k.value = 0; lift(false); near = { d: Infinity, from: null, source: null, name: null }; return 0; }
      if ((refreshIn -= dt) <= 0 && frame && refSpace) { refreshIn = PROX.REFRESH; room = readRoom(frame, refSpace); }
      const live = sim ?? room;
      const fallback = !live.length && !venue.length && frame && refSpace ? readBounds(frame, refSpace, session) : [];
      counts.venue = venue.length; counts.bounds = fallback.length;
      const points = [{ id: 'head', p: head, head: true }, ...hands.map((p, i) => ({ id: i ? 'left' : 'right', p, head: false }))];
      near = nearest(points, [...live, ...venue, ...fallback]);
      target = fadeFor(near.d);
      k = easeTo(k, target, dt);
      mat.uniforms.k.value = k;
      quad.visible = k > 0.002;
      lift(quad.visible);
      return k;
    },
    reset() { k = target = 0; quad.visible = false; mat.uniforms.k.value = 0; lift(false); room = []; bounds = boundsSpace = boundsAsked = null; },
    /** Hold the fade at f by hand (tests: what k looks like), bypassing the distances; null lets go. */
    force(f) { forced = f; k = target = f ?? 0; mat.uniforms.k.value = k; quad.visible = k > 0.002; lift(quad.visible); },
    get k() { return k; },
    info: () => ({ k: +k.toFixed(3), target: +target.toFixed(3), d: Number.isFinite(near.d) ? +near.d.toFixed(3) : null, from: near.from, source: near.source, name: near.name, counts: { ...counts } }),
  };
  return api;
}

/** A mesh's vertices' box in its own space: [min, max]. */
function boxOf(vs) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < (vs?.length ?? 0); i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], vs[i + a]); hi[a] = Math.max(hi[a], vs[i + a]); }
  return [lo, hi];
}
const corners = ([lo, hi]) => (Number.isFinite(lo[0]) ? [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]]) : []);
