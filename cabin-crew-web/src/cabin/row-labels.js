// Row numbers on the overhead bin doors ("3 ABC", "3 DEF"): the crew find a seat by them.
// All sixteen labels are one mesh with one texture, so they cost a single draw call.
import * as THREE from 'three';
import { ROWS } from './layout.js';

const COLS = 4;
const CELL_W = 256;
const CELL_H = 64;

/**
 * doorMatrix(row, side): where that row's bin door is (its own frame: hinge at the top edge, +Y up,
 * +Z toward the aisle, the door hanging down to y = -0.36). The label sits just proud of the door's face.
 */
export function buildRowLabels(doorMatrix) {
  const cells = ROWS * 2;
  const lines = Math.ceil(cells / COLS);
  const canvas = document.createElement('canvas');
  canvas.width = COLS * CELL_W;
  canvas.height = lines * CELL_H;
  const ctx = canvas.getContext('2d');
  ctx.font = '700 46px system-ui, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#3d4852';

  const pos = [];
  const uv = [];
  const index = [];
  const W = 0.36; // metres
  const Y1 = -0.11;
  const Y0 = -0.2;
  const Z = 0.052; // the door's face is at 0.045
  const v = new THREE.Vector3();
  let n = 0;
  for (let row = 1; row <= ROWS; row++) {
    for (const side of [-1, 1]) {
      const cx = n % COLS;
      const cy = Math.floor(n / COLS);
      ctx.fillText(`${row} ${side < 0 ? 'ABC' : 'DEF'}`, (cx + 0.5) * CELL_W, (cy + 0.5) * CELL_H + 2);
      const m = doorMatrix(row, side);
      // seen from the aisle, the door's +X is to the right
      for (const [x, y] of [[-W / 2, Y0], [W / 2, Y0], [W / 2, Y1], [-W / 2, Y1]]) {
        v.set(x, y, Z).applyMatrix4(m);
        pos.push(v.x, v.y, v.z);
      }
      const u0 = cx / COLS;
      const u1 = (cx + 1) / COLS;
      const vt = 1 - cy / lines;
      const vb = 1 - (cy + 1) / lines;
      uv.push(u0, vb, u1, vb, u1, vt, u0, vt);
      const base = n * 4;
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      n += 1;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, toneMapped: false }));
  mesh.name = 'row-labels';
  /** Put one row's label on its door again, after the door moved (an open bin swings it up with the door). */
  mesh.userData.follow = (row, side, m) => {
    const at = geo.getAttribute('position'), base = ((row - 1) * 2 + (side < 0 ? 0 : 1)) * 4;
    [[-W / 2, Y0], [W / 2, Y0], [W / 2, Y1], [-W / 2, Y1]].forEach(([x, y], k) => {
      v.set(x, y, Z).applyMatrix4(m);
      at.setXYZ(base + k, v.x, v.y, v.z);
    });
    at.needsUpdate = true;
    geo.computeBoundingSphere();
  };
  return mesh;
}
