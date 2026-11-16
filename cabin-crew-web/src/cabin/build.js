// The greybox cabin: plain boxes and flat colours from layout.js. Static labels are painted onto the wall,
// door and board textures (one draw call each) instead of one sprite per label.
// Returns the root group, the interactables (id -> item) and handles that view.js moves.
import * as THREE from 'three';
import {
  CABIN, ROWS, SEAT_X, SEAT, rowZ, STATIONS, STATION, KIT, itemAt, GALLEY, LAV, BINS, DEMO_ORDER, DEMO_STAND, demoAt,
  EXIT_HATCH, HANDOVER, CART, CART_DRINKS, CART_BAY, LOCKER, SIGNS, PAX,
} from './layout.js';
import { t, kitName, demoName } from '../i18n.js';

export const PALETTE = {
  bg: '#1b2026', floor: '#55606b', aisle: '#6b7682', wall: '#e8e4da', trim: '#cfc8ba', ceiling: '#f1eee7',
  seat: '#3f5f7d', seatBack: '#4a6d8e', door: '#dcd7cc', lever: '#e2a93b', metal: '#8f99a3', ink: '#24303a',
  galley: '#bdb6a8', lav: '#c9c2b3', rack: '#a9a294', red: '#d9534a', green: '#4fae6e', amber: '#ffbf47', hover: '#6fd0ff',
  slide: '#f2c230', crew: '#2c6e8f',
};

const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const FONT = 'system-ui, "Leelawadee UI", "Noto Sans Thai", sans-serif';

/** A flat plane with a canvas texture you can redraw. size in metres, px per metre. */
export function canvasPlane(w, h, { ppm = 256, lit = false, transparent = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * ppm);
  canvas.height = Math.round(h * ppm);
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const m = lit ? new THREE.MeshLambertMaterial({ map: tex, transparent }) : new THREE.MeshBasicMaterial({ map: tex, transparent, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  let sig; // nothing drawn yet
  return {
    mesh, ctx, canvas, ppm,
    /** Redraw with draw(ctx, px) unless key is the same as last time. px(m) turns metres into pixels. */
    draw(key, fn) {
      if (key != null && key === sig) return;
      sig = key;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      fn(ctx, (m2) => m2 * ppm);
      tex.needsUpdate = true;
    },
  };
}

/** Text helper: centred at (x, y) px. */
export function text(ctx, str, x, y, { size = 28, color = PALETTE.ink, weight = 700, align = 'center', max, font = FONT } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y, max);
}

/** Put a wall-facing plane at a point; normal points along +X, -X, +Z or -Z. */
function face(mesh, normal) {
  mesh.rotation.y = { '+x': Math.PI / 2, '-x': -Math.PI / 2, '+z': 0, '-z': Math.PI }[normal];
  return mesh;
}

export function buildCabin() {
  const root = new THREE.Group();
  root.name = 'cabin';
  const items = new Map();
  const shell = []; // walls, ceiling and floor: see-through in MR so the real room stays visible
  const W = CABIN.halfWidth, H = CABIN.height, F = CABIN.front, R = CABIN.rear;

  /** Register something you can reach and trigger. */
  const interactable = (id, kind, target, mesh, extra = {}) => {
    mesh.updateWorldMatrix(true, false);
    const item = { id, kind, target, mesh, mats: [mesh.material], pos: mesh.getWorldPosition(new THREE.Vector3()), ...extra };
    mesh.userData.item = id;
    mesh.material.emissive ??= new THREE.Color(0);
    items.set(id, item);
    return item;
  };

  // ------------------------------------------------------------------ floor, ceiling, walls
  const floor = canvasPlane(W * 2, R - F, { ppm: 64, lit: true, transparent: false });
  floor.draw('floor', (ctx, px) => {
    ctx.fillStyle = PALETTE.floor; ctx.fillRect(0, 0, floor.canvas.width, floor.canvas.height);
    ctx.fillStyle = PALETTE.aisle; ctx.fillRect(px(W - 0.3), 0, px(0.6), floor.canvas.height);
    ctx.fillStyle = '#9fe0b8'; // floor path lights along the aisle
    for (let z = 0.2; z < R - F; z += 0.5) { ctx.fillRect(px(W - 0.33), px(z), 4, px(0.12)); ctx.fillRect(px(W + 0.31), px(z), 4, px(0.12)); }
  });
  floor.mesh.rotation.x = -Math.PI / 2;
  floor.mesh.position.z = (F + R) / 2;
  shell.push(floor.mesh);
  root.add(floor.mesh);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, R - F), mat(PALETTE.ceiling, { emissive: '#8a867e' }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, H, (F + R) / 2);
  shell.push(ceiling);
  root.add(ceiling);

  // side walls: solid segments around the door openings (doors are 0.9 m wide, 1.9 m tall, centred at z -4.2 and +4.55)
  const wallMat = mat(PALETTE.wall);
  const seg = (side, z0, z1, y0 = 0, y1 = H) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, y1 - y0, z1 - z0), wallMat);
    m.position.set(side * (W + 0.03), (y0 + y1) / 2, (z0 + z1) / 2);
    root.add(m);
    shell.push(m);
  };
  for (const side of [-1, 1]) {
    seg(side, F, -4.65); seg(side, -3.75, 3.75); seg(side, 4.65, R);
    seg(side, -4.65, -3.75, 1.9, H); seg(side, 3.75, 4.65, 1.9, H);
    // the long middle stretch gets a painted face: windows at every row
    const p = canvasPlane(7.5, H, { ppm: 64, lit: true, transparent: false });
    p.draw('w', (ctx, px) => {
      ctx.fillStyle = PALETTE.wall; ctx.fillRect(0, 0, p.canvas.width, p.canvas.height);
      ctx.fillStyle = PALETTE.trim; ctx.fillRect(0, px(H - 0.5), p.canvas.width, 3);
      for (let r = 1; r <= ROWS; r++) {
        const u = px(side * (rowZ(r) - 0) + 3.75);
        ctx.fillStyle = '#9fb3c4';
        ctx.beginPath(); ctx.ellipse(u, px(H - 1.3), px(0.12), px(0.17), 0, 0, Math.PI * 2); ctx.fill();
      }
    });
    face(p.mesh, side < 0 ? '+x' : '-x');
    p.mesh.position.set(side * (W - 0.001), H / 2, 0);
    root.add(p.mesh);
    shell.push(p.mesh);
  }

  // end walls (bulkheads), painted with the labels of what stands in front of them
  for (const end of [-1, 1]) {
    const p = canvasPlane(W * 2, H, { ppm: 400, lit: true, transparent: false });
    const sts = STATIONS.filter((s) => STATION[s].end === end);
    p.draw('end', (ctx, px) => {
      ctx.fillStyle = PALETTE.wall; ctx.fillRect(0, 0, p.canvas.width, p.canvas.height);
      const at = (x) => px((end < 0 ? x : -x) + W); // wall-local x (the rear wall faces -Z)
      for (const s of sts) {
        const st = STATION[s];
        text(ctx, `${t('jumpseat')} ${s}`, at(st.jumpseat.x), px(H - 0.75), { size: px(0.06) });
        text(ctx, t('card'), at(st.card.x), px(H - 1.17), { size: px(0.045), color: '#5a6670' });
        text(ctx, t('handset'), at(st.handset.x), px(H - 1.5), { size: px(0.045), color: '#5a6670' });
      }
      text(ctx, end < 0 ? t('galley') : t('lav'), at(0), px(H - (end < 0 ? 1.2 : 2.2)), { size: px(0.07) });
      if (end > 0) text(ctx, t('locker'), at(LOCKER.x), px(H - 1.12), { size: px(0.045), color: '#5a6670' });
    });
    face(p.mesh, end < 0 ? '+z' : '-z');
    p.mesh.position.set(0, H / 2, end < 0 ? F : R);
    root.add(p.mesh);
    shell.push(p.mesh);
  }

  // ------------------------------------------------------------------ passenger seats (2 instanced meshes)
  const seatIds = [];
  for (let r = 1; r <= ROWS; r++) for (const l of Object.keys(SEAT_X)) seatIds.push(`${r}${l}`);
  const cushions = new THREE.InstancedMesh(new THREE.BoxGeometry(SEAT.width, 0.14, SEAT.depth), mat(PALETTE.seat), seatIds.length);
  const backGeo = new THREE.BoxGeometry(SEAT.width, 0.66, 0.09);
  backGeo.translate(0, 0.33, 0); // pivot at the bottom edge, so a reclined back tilts about it
  const backs = new THREE.InstancedMesh(backGeo, mat(PALETTE.seatBack), seatIds.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const seatIndex = new Map();
  seatIds.forEach((id, i) => {
    const r = Number(id.slice(0, -1)), x = SEAT_X[id.slice(-1)], z = rowZ(r);
    seatIndex.set(id, i);
    cushions.setMatrixAt(i, m4.compose(new THREE.Vector3(x, SEAT.cushionY, z), q.identity(), one));
    backs.setMatrixAt(i, m4.compose(new THREE.Vector3(x, SEAT.cushionY + 0.06, z + 0.2), q.identity(), one));
  });
  root.add(cushions, backs);
  const seats = {
    /** Recline one seat back (a "seatback" fault) or bring it upright. */
    recline(seat, on) {
      const i = seatIndex.get(seat);
      if (i == null) return;
      const r = Number(seat.slice(0, -1)), x = SEAT_X[seat.slice(-1)], z = rowZ(r);
      q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), on ? 0.45 : 0);
      backs.setMatrixAt(i, m4.compose(new THREE.Vector3(x, SEAT.cushionY + 0.06, z + 0.2), q, one));
      backs.instanceMatrix.needsUpdate = true;
    },
  };

  // overhead bins, with row numbers on their aisle face
  for (const side of [-1, 1]) {
    const len = 6.6;
    const bin = new THREE.Mesh(new THREE.BoxGeometry(W - BINS.inner, BINS.y1 - BINS.y0, len), mat(PALETTE.trim));
    bin.position.set(side * (BINS.inner + W) / 2, (BINS.y0 + BINS.y1) / 2, 0);
    root.add(bin);
    const p = canvasPlane(len, BINS.y1 - BINS.y0, { ppm: 300, lit: true, transparent: false });
    p.draw('bin', (ctx, px) => {
      ctx.fillStyle = '#ddd7ca'; ctx.fillRect(0, 0, p.canvas.width, p.canvas.height);
      for (let r = 1; r <= ROWS; r++) {
        const u = px((side < 0 ? -1 : 1) * rowZ(r) + len / 2);
        ctx.fillStyle = '#c4bdaf'; ctx.fillRect(u + px(0.39), 0, 3, p.canvas.height);
        text(ctx, `${r} ${side < 0 ? 'ABC' : 'DEF'}`, u, px(0.2), { size: px(0.12), color: '#58626b' });
      }
    });
    face(p.mesh, side < 0 ? '+x' : '-x');
    p.mesh.position.set(side * (BINS.inner - 0.001), (BINS.y0 + BINS.y1) / 2, 0);
    root.add(p.mesh);
  }

  // ------------------------------------------------------------------ doors and their stations
  const doors = {};
  const jumpseats = {};
  const racks = {};
  const crewMarkers = {};
  for (const id of STATIONS) {
    const st = STATION[id], d = st.door, side = st.side;
    const hinge = new THREE.Vector3(side * (W + 0.02), 0, d.z - d.width / 2);
    const group = new THREE.Group();
    group.position.copy(hinge);
    root.add(group);
    const local = (p) => new THREE.Vector3(p.x - hinge.x, p.y, p.z - hinge.z);

    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.07, d.height, d.width), mat(PALETTE.door));
    panel.position.set(0, d.height / 2 + 0.02, d.width / 2);
    group.add(panel);
    // the inside face, painted with the door name, its state and what each part is
    const decal = canvasPlane(d.width, d.height, { ppm: 420 });
    face(decal.mesh, side < 0 ? '+x' : '-x');
    decal.mesh.position.set(-side * 0.04, d.height / 2 + 0.02, d.width / 2);
    group.add(decal.mesh);

    const leverPivot = new THREE.Group();
    leverPivot.position.copy(local(st.lever));
    group.add(leverPivot);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.05), mat(PALETTE.lever));
    lever.position.y = 0.1;
    leverPivot.add(lever);

    const win = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 20), mat('#7c8a96'));
    win.rotation.z = Math.PI / 2;
    win.position.copy(local(st.window));
    group.add(win);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.36), mat(PALETTE.metal));
    handle.position.copy(local(st.handle));
    group.add(handle);

    const slide = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 0.95), mat(PALETTE.slide));
    slide.position.set(side * (W + 1.35), 0.05, d.z);
    slide.rotation.z = side * -0.12;
    slide.visible = false;
    root.add(slide);

    group.updateWorldMatrix(true, true);
    doors[id] = { group, panel, decal, leverPivot, lever, win, handle, slide, open: 0, slideT: 0, st };
    interactable(`${id}:lever`, 'lever', id, lever);
    interactable(`${id}:window`, 'window', id, win);
    interactable(`${id}:handle`, 'handle', id, handle);

    // jump seat, review card, handset on the bulkhead
    const js = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.36), mat('#5d6f7e'));
    js.position.set(st.jumpseat.x, st.jumpseat.y, st.jumpseat.z);
    root.add(js);
    jumpseats[id] = js;
    interactable(`${id}:jumpseat`, 'jumpseat', id, js);

    const card = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.02), mat('#f4efe2'));
    card.position.set(st.card.x, st.card.y, st.card.z);
    root.add(card);
    interactable(`${id}:card`, 'card', id, card);

    const hs = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.07), mat('#3a434c'));
    hs.position.set(st.handset.x, st.handset.y, st.handset.z);
    root.add(hs);
    interactable(`${id}:handset`, 'handset', id, hs);

    // a crew member in the jump seat (shown when world.seated says so)
    const crew = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.55, 3, 10), mat(PALETTE.crew));
    crew.position.set(st.jumpseat.x, st.jumpseat.y + 0.45, st.jumpseat.z + st.end * -0.02);
    crew.visible = false;
    root.add(crew);
    crewMarkers[id] = crew;

    // equipment rack on the side wall: a back board, four items, and a status board beside it
    KIT[id].forEach((kind, i) => {
      const p = itemAt(`${id}:${kind}`);
      const shape = kind === 'extinguisher' || kind === 'oxygen'
        ? new THREE.CylinderGeometry(0.06, 0.06, 0.22, 12)
        : new THREE.BoxGeometry(0.14, 0.16, 0.24);
      const color = { extinguisher: PALETTE.red, oxygen: '#3f8f5a', smoke_hood: '#d58a2c', fire_bag: '#8a4a2a', first_aid: '#e8e8e8', aed: '#2f9b6b', torch: '#e3c84a', megaphone: '#d9d9d9', life_vests: '#f2b632' }[kind] ?? '#999';
      const m = new THREE.Mesh(shape, mat(color));
      m.position.set(p.x, p.y, p.z);
      root.add(m);
      interactable(`item:${id}:${kind}`, 'item', `${id}:${kind}`, m, { shelf: i });
    });
    const board = canvasPlane(st.rack.width, 1.3, { ppm: 700, lit: true, transparent: false });
    face(board.mesh, side < 0 ? '+x' : '-x');
    board.mesh.position.set(st.rack.x - side * 0.03, 1.05, st.rack.z);
    root.add(board.mesh);
    racks[id] = board;
  }

  // ------------------------------------------------------------------ galley, lavatory, demo stand
  const galley = new THREE.Mesh(new THREE.BoxGeometry(GALLEY.x1 - GALLEY.x0, GALLEY.height, GALLEY.z1 - GALLEY.z0), mat(PALETTE.galley));
  galley.position.set((GALLEY.x0 + GALLEY.x1) / 2, GALLEY.height / 2, (GALLEY.z0 + GALLEY.z1) / 2);
  root.add(galley);
  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.06), mat(PALETTE.metal));
  latch.position.set(GALLEY.latch.x, GALLEY.latch.y, GALLEY.latch.z);
  root.add(latch);
  interactable('galley', 'galley', null, latch);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 10), mat('#7fb6d9'));
  water.position.set(GALLEY.water.x, GALLEY.water.y, GALLEY.water.z);
  root.add(water);
  interactable('galley:water', 'pickup', 'water', water);
  const ice = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.16, 12), mat('#c9dde8'));
  ice.position.set(GALLEY.ice.x, GALLEY.ice.y, GALLEY.ice.z);
  root.add(ice);
  interactable('galley:ice', 'pickup', 'ice', ice);

  const lav = new THREE.Mesh(new THREE.BoxGeometry(LAV.x1 - LAV.x0, LAV.height, LAV.z1 - LAV.z0), mat(PALETTE.lav));
  lav.position.set((LAV.x0 + LAV.x1) / 2, LAV.height / 2, (LAV.z0 + LAV.z1) / 2);
  root.add(lav);
  const lavHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.05), mat(PALETTE.metal));
  lavHandle.position.set(LAV.handle.x, LAV.handle.y, LAV.handle.z);
  root.add(lavHandle);
  interactable('lav', 'lav', null, lavHandle);

  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.05), mat(PALETTE.metal));
  pole.position.set(DEMO_STAND.x, 0.62, DEMO_STAND.z - 0.04);
  root.add(pole);
  const demoBoard = canvasPlane(0.62, 1.15, { ppm: 640, lit: true, transparent: false });
  demoBoard.mesh.position.set(DEMO_STAND.x, 1.2, DEMO_STAND.z - 0.06);
  root.add(demoBoard.mesh);
  const demoShapes = {
    belt: new THREE.BoxGeometry(0.2, 0.03, 0.04), exits: new THREE.ConeGeometry(0.05, 0.12, 4),
    mask: new THREE.CylinderGeometry(0.035, 0.05, 0.06, 12), vest: new THREE.BoxGeometry(0.16, 0.12, 0.04),
    card: new THREE.BoxGeometry(0.14, 0.1, 0.01), devices: new THREE.BoxGeometry(0.06, 0.11, 0.01),
  };
  const demoColors = { belt: '#7d8791', exits: '#4fae6e', mask: '#f0d040', vest: '#f2a531', card: '#f4efe2', devices: '#30373e' };
  for (const id of DEMO_ORDER) {
    const p = demoAt(id);
    const m = new THREE.Mesh(demoShapes[id], mat(demoColors[id]));
    m.position.set(p.x, p.y, p.z + 0.03);
    if (id === 'exits') m.rotation.z = -Math.PI / 2;
    root.add(m);
    interactable(`demo:${id}`, 'demo', id, m);
  }

  // ------------------------------------------------------------------ the exit row (row 5): hatch outlines and a floor label
  for (const side of [-1, 1]) {
    const p = canvasPlane(EXIT_HATCH.w, EXIT_HATCH.h, { ppm: 256 });
    p.draw('hatch', (ctx, px) => {
      const w = p.canvas.width, h = p.canvas.height;
      ctx.strokeStyle = PALETTE.red; ctx.lineWidth = px(0.025);
      ctx.beginPath(); ctx.roundRect(px(0.02), px(0.02), w - px(0.04), h - px(0.04), px(0.06)); ctx.stroke();
      ctx.fillStyle = PALETTE.red; ctx.fillRect(px(0.2), px(0.62), px(0.22), px(0.05)); // the pull handle
      text(ctx, t('exit'), w / 2, px(0.12), { size: px(0.09), color: PALETTE.red });
    });
    face(p.mesh, side < 0 ? '+x' : '-x');
    p.mesh.position.set(side * (W - 0.004), EXIT_HATCH.y, EXIT_HATCH.z);
    root.add(p.mesh);
  }
  const exitFloor = canvasPlane(0.58, 0.4, { ppm: 300 });
  exitFloor.draw('exitrow', (ctx, px) => {
    const w = exitFloor.canvas.width;
    ctx.fillStyle = 'rgba(217,83,74,0.85)';
    ctx.beginPath(); ctx.roundRect(0, 0, w, exitFloor.canvas.height, px(0.04)); ctx.fill();
    // one line for whoever faces the nose (the near, aft half) and one turned round for whoever faces the tail
    text(ctx, t('exitRow'), w / 2, px(0.3), { size: px(0.09), color: '#fff6ea', max: px(0.54) });
    ctx.save(); ctx.translate(w / 2, px(0.1)); ctx.rotate(Math.PI);
    text(ctx, t('exitRow'), 0, 0, { size: px(0.09), color: '#fff6ea', max: px(0.54) });
    ctx.restore();
  });
  exitFloor.mesh.rotation.x = -Math.PI / 2;
  exitFloor.mesh.position.set(0, 0.004, EXIT_HATCH.z);
  root.add(exitFloor.mesh);

  // ------------------------------------------------------------------ the drinks cart (moves: view.js places it), its bay
  const cartGroup = new THREE.Group();
  cartGroup.position.set(CART.home.x, 0, CART.home.z);
  root.add(cartGroup);
  const cartBody = new THREE.Mesh(new THREE.BoxGeometry(CART.w, CART.h, CART.l), mat('#9aa6b2'));
  cartBody.position.y = CART.h / 2 + 0.03;
  cartGroup.add(cartBody);
  interactable('cart', 'cart', null, cartBody);
  const drinkColor = { water: '#7fb6d9', juice: '#f0a030', coffee: '#6b4423' };
  CART_DRINKS.forEach((d, i) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.14, 10), mat(drinkColor[d]));
    m.position.set(0, CART.h + 0.03 + 0.07, -0.22 + i * 0.22);
    cartGroup.add(m);
    interactable(`cart:${d}`, 'pickup', d, m);
  });
  const brake = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.1), mat('#3a434c'));
  brake.position.set(0, 0.1, CART.l / 2 + 0.05); // the pedal at the aft end
  cartGroup.add(brake);
  interactable('cart:brake', 'brake', null, brake);
  const cart = { group: cartGroup, body: cartBody, brake, parts: ['cart', ...CART_DRINKS.map((d) => `cart:${d}`), 'cart:brake'] };

  const bay = canvasPlane(0.24, 0.16, { ppm: 500, lit: true, transparent: false });
  bay.draw('bay', (ctx, px) => {
    ctx.fillStyle = '#9fbfa8'; ctx.fillRect(0, 0, bay.canvas.width, bay.canvas.height);
    text(ctx, t('cartBay'), bay.canvas.width / 2, px(0.06), { size: px(0.032), max: px(0.22) });
    text(ctx, '→', bay.canvas.width / 2, px(0.115), { size: px(0.05) });
  });
  bay.mesh.position.set(CART_BAY.x, CART_BAY.y, CART_BAY.z);
  root.add(bay.mesh);
  interactable('cart:bay', 'bay', null, bay.mesh);

  // ------------------------------------------------------------------ the rear locker: blankets and sick bags
  const locker = new THREE.Mesh(new THREE.BoxGeometry(LOCKER.w, LOCKER.h, LOCKER.d), mat(PALETTE.galley));
  locker.position.set(LOCKER.x, LOCKER.y, LOCKER.z);
  root.add(locker);
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.06, 0.2), mat('#5b7fc0'));
  blanket.position.set(LOCKER.blanket.x, LOCKER.blanket.y, LOCKER.blanket.z);
  root.add(blanket);
  interactable('locker:blanket', 'pickup', 'blanket', blanket);
  const sickbag = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.04), mat('#f4f4f4'));
  sickbag.position.set(LOCKER.sickbag.x, LOCKER.sickbag.y, LOCKER.sickbag.z);
  root.add(sickbag);
  interactable('locker:sickbag', 'pickup', 'sickbag', sickbag);

  // ------------------------------------------------------------------ the bag hand-over at door L1 (shown while a tagged bag waits)
  const handover = new THREE.Group();
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.34), mat('#f08a24'));
  tray.position.set(HANDOVER.x, HANDOVER.y, HANDOVER.z);
  handover.add(tray);
  const staffBody = new THREE.Mesh(new THREE.BoxGeometry(PAX.w, 1.4, PAX.d), mat('#f08a24'));
  staffBody.position.set(HANDOVER.staff.x, 0.7, HANDOVER.staff.z);
  const staffHead = new THREE.Mesh(new THREE.SphereGeometry(PAX.headR, 12, 8), mat('#c99a74'));
  staffHead.position.set(HANDOVER.staff.x, 1.52, HANDOVER.staff.z);
  handover.add(staffBody, staffHead);
  handover.visible = false;
  root.add(handover);
  interactable('bag:door', 'handover', null, tray);

  // ------------------------------------------------------------------ "fasten seatbelt" signs, hanging from the ceiling
  const signs = SIGNS.map((sg) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, H, sg.z);
    if (sg.facing < 0) pivot.rotation.y = Math.PI;
    const p = canvasPlane(0.62, 0.16, { ppm: 400 });
    p.mesh.position.y = -0.2;
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.02), mat(PALETTE.metal));
    rod.position.y = -0.06;
    pivot.add(p.mesh, rod);
    root.add(pivot);
    return { pivot, plane: p };
  });

  // ------------------------------------------------------------------ light
  root.add(new THREE.HemisphereLight('#fffaf0', '#5a6068', 2.2));
  const sun = new THREE.DirectionalLight('#ffffff', 1.1);
  sun.position.set(1.5, 4, 2);
  root.add(sun);

  /** Add an interactable made later (cabin faults, the fire). */
  const addItem = (id, kind, target, mesh, extra) => { root.add(mesh); return interactable(id, kind, target, mesh, extra); };
  const removeItem = (id) => { const it = items.get(id); if (!it) return; it.mesh.removeFromParent(); items.delete(id); };

  /** MR: see the real room through the cabin shell (and walk safely); PC: solid. */
  const seeThrough = (on) => {
    for (const m of new Set(shell)) {
      m.material.userData.t0 ??= m.material.transparent;
      m.material.transparent = on || m.material.userData.t0;
      m.material.opacity = on ? 0.3 : 1;
      m.material.depthWrite = !on;
      m.material.needsUpdate = true;
    }
  };

  return {
    root, items, shell, seeThrough, doors, jumpseats, racks, crewMarkers, seats, demoBoard, latch, lavHandle, addItem, removeItem, seatIndex,
    cart, handover, signs,
  };
}

/** Re-read world positions after a door swung (its parts move with it). */
export function refreshPositions(items) {
  for (const it of items.values()) it.mesh.getWorldPosition(it.pos);
}

export { kitName, demoName };
