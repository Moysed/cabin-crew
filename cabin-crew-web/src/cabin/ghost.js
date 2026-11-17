// The cabin's floor plan as a ghost for floor-place.js: flat strips on the floor in the cabin frame. The cabin walls
// with the four doors, the aisle, the seat blocks row by row, the galley, the lavatories, and where you stand at your
// door (a ring and an arrow, the way you face). The cabin is longer than most rooms: you see which way it runs.
import * as THREE from 'three';
import { CABIN, ROWS, SEAT_X, SEAT, rowZ, STATION, GALLEY, LAV, LAV2, AFT_GALLEY } from './layout.js';

const Y = 0.012;

export function cabinGhost(words = null) {
  const g = new THREE.Group();
  g.name = 'cabin-ghost';
  const mats = {};
  const mat = (color, opacity) => (mats[color + opacity] ??= new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, toneMapped: false }));
  const strip = (a, b, color = '#f4b860', w = 0.04, opacity = 0.95) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
    if (len < 1e-3) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2), mat(color, opacity));
    m.position.set((a[0] + b[0]) / 2, Y, (a[1] + b[1]) / 2);
    m.rotation.y = Math.atan2(dx, dz);
    m.renderOrder = 997;
    g.add(m);
  };
  const rect = (r, color, w, opacity) => {
    strip([r.x0, r.z0], [r.x1, r.z0], color, w, opacity); strip([r.x1, r.z0], [r.x1, r.z1], color, w, opacity);
    strip([r.x1, r.z1], [r.x0, r.z1], color, w, opacity); strip([r.x0, r.z1], [r.x0, r.z0], color, w, opacity);
  };
  const fill = (r, color, opacity) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0).rotateX(-Math.PI / 2), mat(color, opacity));
    m.position.set((r.x0 + r.x1) / 2, Y - 0.002, (r.z0 + r.z1) / 2);
    m.renderOrder = 996;
    g.add(m);
  };
  const tag = (text, x, z, yaw = 0) => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const x2 = c.getContext('2d');
    x2.fillStyle = 'rgba(255,250,240,0.92)'; x2.beginPath(); x2.roundRect(0, 0, 512, 128, 24); x2.fill();
    x2.fillStyle = '#1d2433'; x2.font = '700 64px system-ui, "Leelawadee UI", sans-serif'; x2.textAlign = 'center'; x2.textBaseline = 'middle';
    x2.fillText(text, 256, 68);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false }));
    m.position.set(x, 0.05, z);
    m.rotation.y = yaw;
    m.renderOrder = 999;
    g.add(m);
  };

  // the walls, a gap at each door
  const W = CABIN.halfWidth, doors = Object.values(STATION).map((s) => s.door);
  for (const side of [-1, 1]) {
    const gaps = doors.filter((d) => Math.sign(d.x) === side).map((d) => [d.z - d.width / 2, d.z + d.width / 2]).sort((a, b) => a[0] - b[0]);
    let z = CABIN.front;
    for (const [z0, z1] of gaps) { strip([side * W, z], [side * W, z0], '#ffffff', 0.06); z = z1; }
    strip([side * W, z], [side * W, CABIN.rear], '#ffffff', 0.06);
  }
  strip([-W, CABIN.front], [W, CABIN.front], '#ffffff', 0.06);
  strip([-W, CABIN.rear], [W, CABIN.rear], '#ffffff', 0.06);
  fill({ x0: -W, x1: W, z0: CABIN.front, z1: CABIN.rear }, '#7fb3e6', 0.07);
  // the seats, a block of three each side per row
  const half = SEAT.width / 2;
  for (let row = 1; row <= ROWS; row++) {
    const z = rowZ(row);
    for (const [a, b] of [['A', 'C'], ['D', 'F']]) {
      const r = { x0: Math.min(SEAT_X[a], SEAT_X[b]) - half, x1: Math.max(SEAT_X[a], SEAT_X[b]) + half, z0: z - SEAT.depth / 2, z1: z + SEAT.depth / 2 };
      rect(r, '#7fb3e6', 0.025, 0.8);
    }
  }
  // the galleys and the lavatories
  for (const b of [GALLEY, AFT_GALLEY]) { rect(b, '#f4b860', 0.03); fill(b, '#f4b860', 0.2); }
  for (const b of [LAV, LAV2]) { rect(b, '#f4b860', 0.03); fill(b, '#f4b860', 0.12); }
  // you at your door: a ring and an arrow (the stand faces the door)
  const s = STATION.L1.stand, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 40).rotateX(-Math.PI / 2), mat('#ffffff', 0.95));
  ring.position.set(s.x, Y, s.z);
  ring.renderOrder = 998;
  g.add(ring);
  strip([s.x, s.z], [s.x + fx * 0.55, s.z + fz * 0.55], '#ffffff', 0.05);
  strip([s.x + fx * 0.55, s.z + fz * 0.55], [s.x + fx * 0.4 + fz * 0.1, s.z + fz * 0.4 - fx * 0.1], '#ffffff', 0.05);
  strip([s.x + fx * 0.55, s.z + fz * 0.55], [s.x + fx * 0.4 - fz * 0.1, s.z + fz * 0.4 + fx * 0.1], '#ffffff', 0.05);
  if (words) {
    tag(words.front, 0, CABIN.front + 1.2);
    tag(words.aisle, 0, 0.6, Math.PI / 2);
    tag(words.rear, 0, CABIN.rear - 1.0);
  }
  return g;
}
