// The way to my next job (Mond 2026-11-24: "a green arrow that shows the way, running, with an effect"): green
// chevrons on the floor from my feet, down the aisle, to the job, flowing toward it; there a green arrow bobs over
// the thing and rings ripple out on the floor under it. Close by (an arm's reach) only the arrow and the rings stay.
// Lives in the cabin's frame (cabin.root), so it sits on the real floor wherever the cabin was placed (MR).
// Three draw calls in all, however long the way is: the chevrons (one instanced mesh), the arrow, the rings (instanced).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CABIN, CREW_ROOM } from './layout.js';

const GREEN = 0x34c46a, GLOW = 0x9ff5bd;
const GAP = 0.32; // metres between chevrons
const SPEED = 0.9; // metres a second, toward the job
const MAX = 96;
const FLOOR = 0.012; // just over the carpet
const NEAR = 0.9; // closer than this (flat distance): no trail
const ORDER = 980;

function chevronGeometry() {
  // a flat "V" pointing +Z, 0.22 wide, lying on the floor (XZ)
  const s = new THREE.Shape();
  const w = 0.11, d = 0.09, t = 0.045;
  s.moveTo(-w, -d / 2); s.lineTo(0, d / 2); s.lineTo(w, -d / 2);
  s.lineTo(w, -d / 2 + t); s.lineTo(0, d / 2 + t); s.lineTo(-w, -d / 2 + t);
  s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(Math.PI / 2); // (shape +Y, the tip -> floor +Z: +Z of the instance is "forward")
  return g;
}

function ringTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = '#ffffff'; g.lineWidth = 9;
  g.beginPath(); g.arc(64, 64, 54, 0, Math.PI * 2); g.stroke();
  return new THREE.CanvasTexture(c);
}

/**
 * Drawn in `scene`, in the frame of `root` (the cabin's root: positions here are in its frame). Not a child of it: the
 * cabin is hidden while I am in the crew room, and the way out of the room must still show.
 * update(dt, from, to): from {x,z}, to {x,y,z} or null.
 */
export function createPathGuide(scene, root) {
  const mat = new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const chevrons = new THREE.InstancedMesh(chevronGeometry(), mat, MAX);
  chevrons.frustumCulled = false;
  chevrons.renderOrder = ORDER;
  chevrons.count = 0;

  // the target: an arrow (cone) pointing down over it, bobbing, and rings on the floor rippling out
  const headGeo = new THREE.ConeGeometry(0.085, 0.17, 4).rotateX(Math.PI); // point down
  const stemGeo = new THREE.BoxGeometry(0.045, 0.12, 0.045).translate(0, 0.14, 0);
  const arrow = new THREE.Mesh(mergeGeometries([headGeo.toNonIndexed(), stemGeo.toNonIndexed()]), new THREE.MeshBasicMaterial({ color: GREEN, depthTest: false, transparent: true, toneMapped: false }));
  arrow.renderOrder = ORDER + 2;
  // the rings: one plane drawn three times; each fades by its colour (added light: darker = fainter)
  const RINGS = 3;
  const rings = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), RINGS);
  rings.frustumCulled = false;
  rings.renderOrder = ORDER + 1;
  const glow = new THREE.Color(GLOW), dim = new THREE.Color();
  for (let i = 0; i < RINGS; i++) rings.setColorAt(i, glow);
  const group = new THREE.Group();
  group.name = 'path-guide';
  group.add(chevrons, arrow, rings);
  group.matrixAutoUpdate = false;
  scene.add(group);

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  let time = 0, flow = 0;

  /** The way along the floor: off to the aisle, down it, out to the job (the aisle is x = 0). */
  function route(from, to) {
    const pts = [[from.x, from.z]];
    const inCabin = (p) => Math.abs(p.x) <= CABIN.halfWidth + 0.05 && p.z >= CABIN.front && p.z <= CABIN.rear;
    if (!inCabin(from) || !inCabin(to)) {
      // the crew room and the jet bridge: through the doorway between them, square to it (not through the wall)
      const D = CREW_ROOM.x1, dz = CREW_ROOM.door.z, inRoom = (p) => p.x < D;
      if (inRoom(from) !== inRoom(to)) { const s = inRoom(from) ? 1 : -1; pts.push([D - s * 0.45, dz], [D + s * 0.45, dz]); }
      pts.push([to.x, to.z]);
      return pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.05);
    }
    const inAisle = (x) => Math.abs(x) < 0.3;
    if (!inAisle(from.x) && Math.abs(from.z - to.z) > 0.6) pts.push([0, from.z]);
    if (Math.abs(from.z - to.z) > 0.6 || !inAisle(to.x)) pts.push([0, to.z]);
    pts.push([to.x, to.z]);
    // drop repeats
    return pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.05);
  }

  const api = {
    group,
    update(dt, from, to) {
      time += dt;
      flow = (flow + dt * SPEED) % GAP;
      group.visible = !!to;
      if (!to) return;
      group.matrix.copy(root.matrixWorld); // (the cabin's frame: in MR wherever it was placed)
      group.matrixWorldNeedsUpdate = true;
      // the arrow and the rings
      const bob = 0.05 * Math.sin(time * 4);
      arrow.position.set(to.x, to.y + 0.2 + bob, to.z);
      arrow.rotation.y = time * 1.8;
      arrow.visible = Math.hypot(to.x - from.x, to.z - from.z) > 0.7; // (right at it: not a big arrow in my face)
      for (let i = 0; i < RINGS; i++) {
        const ph = (time * 0.8 + i / RINGS) % 1;
        const s = 0.12 + 0.5 * ph;
        P.set(to.x, FLOOR + 0.002 * i, to.z);
        rings.setMatrixAt(i, M.compose(P, Q.identity(), S.set(s, 1, s)));
        rings.setColorAt(i, dim.copy(glow).multiplyScalar(0.85 * (1 - ph)));
      }
      rings.instanceMatrix.needsUpdate = true;
      rings.instanceColor.needsUpdate = true;
      // the trail
      const dist = Math.hypot(to.x - from.x, to.z - from.z);
      if (dist < NEAR) { chevrons.count = 0; return; }
      const pts = route(from, to);
      const lens = [];
      let total = 0;
      for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); lens.push(l); total += l; }
      const start = 0.45, end = total - 0.35; // (not under my feet, not on top of the job)
      let n = 0;
      for (let d = start + flow; d < end && n < MAX; d += GAP) {
        let seg = 0, at = d;
        while (seg < lens.length - 1 && at > lens[seg]) { at -= lens[seg]; seg++; }
        const [ax, az] = pts[seg], [bx, bz] = pts[seg + 1], u = at / lens[seg];
        const dx = bx - ax, dz = bz - az;
        P.set(ax + dx * u, FLOOR, az + dz * u);
        Q.setFromAxisAngle(UP, Math.atan2(dx, dz));
        // grow in at the start, shrink away at the end, and a brighter wave running along
        const edge = Math.min(1, (d - start) / 0.5, (end - d) / 0.5);
        const k = Math.max(0, edge) * (0.85 + 0.25 * Math.max(0, Math.sin((d - time * 2.4) * 2.2)));
        S.set(k, 1, k);
        chevrons.setMatrixAt(n++, M.compose(P, Q, S));
      }
      chevrons.count = n;
      chevrons.instanceMatrix.needsUpdate = true;
    },
    /** For tests: { on, chevrons }. */
    info: () => ({ on: group.visible, chevrons: chevrons.count, arrow: arrow.position.toArray().map((v) => +v.toFixed(2)) }),
  };
  return api;
}
