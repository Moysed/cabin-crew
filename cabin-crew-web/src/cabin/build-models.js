// The cabin drawn with the low-poly models (cabin-crew-assets): the same interactables, ids and handles as the
// greybox in build.js, so view.js, people.js and interact.js drive either one. Everything that repeats is instanced
// (seats, walls, bins, bin doors, shades, floor lights, passengers, status tags); everything static that does not move
// is merged into one mesh per material; things you can reach are their own model (with a material of its own, so it
// can glow) or an invisible hit shape around a part that an instance draws (a reclined back, an open bin door).
// Where things are comes from layout.js; this file only turns layout points into model placements.
import { buildRowLabels } from './row-labels.js';
import * as THREE from 'three';
import {
  CABIN, ROWS, SEAT_X, rowZ, STATIONS, STATION, KIT, itemAt, GALLEY, LAV, LAV2, AFT_GALLEY, BINS, DEMO_ORDER, DEMO_ON_CART, DEMO_TOP,
  EXIT_HATCH, EXIT_ROW, HANDOVER, CART, CART_DRINKS, CART_BAY, LOCKER, SIGNS, SOCKET, place, wallYaw, seatAt, sitAt,
  BIN_OPEN, faultAt, SEARCH_SPOTS,
} from './layout.js';
import { PALETTE, canvasPlane, text } from './build.js';
import { MAT, matrixAt, colourBox, hitBox, hitShape } from './models.js';
import { bagGeometries, bigCaseGeometry, BIG_CASE, BIG_CASE_TAG } from './bags.js';
import { packWalk, paxInstance, posePoint, walkerVertex, PAX_U } from './pax-life.js';
import { armPose as seatedArmPose, handAt as seatedHandAt, GIVE_POSE } from './pax-props.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { t } from '../i18n.js';
import { castIndex } from '../../../cabin-crew-core/src/talk.js';

const KIT_MODEL = {
  extinguisher: 'extinguisher-body', oxygen: 'oxygen-bottle', first_aid: 'first-aid-kit', megaphone: 'megaphone',
  smoke_hood: 'smoke-hood', fire_bag: 'fire-bag', aed: 'aed', torch: 'torch', life_vests: 'life-vests',
};
/** What a player carries, drawn with the matching model. */
export const HOLD_MODEL = {
  extinguisher: 'extinguisher', water: 'water-bottle', ice: 'ice-bucket', kit: 'fire-kit', juice: 'juice-carton',
  coffee: 'coffee-pot', blanket: 'blanket', sickbag: 'sick-bag', bag: 'big-bag', crewbag: 'crew-trolley',
};
const DRINK_MODEL = { water: 'water-bottle', juice: 'juice-carton', coffee: 'coffee-pot' };
// the demo props are made life size; DEMO_SCALE shrinks each to a 0.22 x 0.26 m spot, and the cart's top halves that
const DEMO_SCALE = { belt: 0.5, exits: 0.75, mask: 0.6, vest: 0.46, card: 0.8, devices: 1 };
const DEMO_ON_CART_SCALE = 0.5; // (on the cart's top each prop is half its stand size: about 0.11 x 0.13 m)
// the order is the cast of talk.js (who speaks with which voice): keep the two in step
export const PAX_LOOKS = ['passenger-seated-a', 'passenger-seated-b', 'passenger-seated-c', 'passenger-seated-d', 'passenger-seated-e', 'passenger-seated-f'];
const STAND_LOOKS = PAX_LOOKS.map((id) => id.replace('seated', 'standing')); // (each seated look's own standing twin)
// The exit-row child walks on as herself too: her standing model is built at an adult's size (so the walk fits it) and
// drawn at CHILD_K, the size of passenger-child-seated. Her steps are CHILD_K as long, so her walk cycle runs 1 / CHILD_K
// as fast (no sliding feet), and she sits CHILD_LIFT higher: an adult drops to a 0.5 m hip, her seated model's is 0.43.
const CHILD_STAND = 'passenger-child-standing', CHILD_K = 0.72, CHILD_LIFT = 0.43 - 0.5 * CHILD_K;
/** The ground staff who take the oversized bag at door L1 (staff.js): a standing passenger's body, so they walk and hold a handle the same way, in a hi-vis vest over a navy uniform. */
export const STAFF_LOOK = 'ground-staff-walk';
const STAFF_BODY = 'passenger-standing-a';
/** STAFF_BODY's shirt in a hi-vis vest and navy sleeves (Mond 2026-11-25: the ground staff). (Silver bands round it were tried: the torso's faces are too big for them, they came out as two odd marks.) */
function hiVis(g) {
  const col = g.attributes.color, pos = g.attributes.position, arm = g.attributes.paxArm;
  const shirt = [[0.21, 0.33, 0.19], [0.15, 0.25, 0.14]]; // (passenger-standing-a's green shirt, and its shade: what the probe of its colours found)
  const isShirt = (i) => shirt.some(([r, gg, b]) => Math.abs(col.getX(i) - r) < 0.02 && Math.abs(col.getY(i) - gg) < 0.02 && Math.abs(col.getZ(i) - b) < 0.02);
  const vest = new THREE.Color('#cfdc2e'), navy = new THREE.Color('#26324a');
  let n = 0;
  for (let i = 0; i < pos.count; i++) {
    if (!isShirt(i)) continue;
    const c = arm?.getX(i) > 0.5 ? navy : vest;
    col.setXYZ(i, c.r, c.g, c.b); n++;
  }
  col.needsUpdate = true;
  g.userData.hiVis = n; // (how many vertices it took: a check that the shirt was found)
  return g;
}
const SEAT_YAW = Math.PI; // the models face +Z, the seats face the nose (-Z)
const RECLINE = -0.35, TRAY_DOWN = -1.4;
/** A passenger's look, fixed by their seat (or figure key) for the whole flight. */
export const paxLook = (key, { standing = false, child = false } = {}) =>
  standing ? (child ? CHILD_STAND : STAND_LOOKS[castIndex(key) % STAND_LOOKS.length]) : child ? 'passenger-child-seated' : PAX_LOOKS[castIndex(key) % PAX_LOOKS.length];

const v3 = (p) => new THREE.Vector3(p[0], p[1], p[2]);
const T = (p) => new THREE.Matrix4().makeTranslation(p[0], p[1], p[2]);
const RX = (a) => new THREE.Matrix4().makeRotationX(a);
const RY = (a) => new THREE.Matrix4().makeRotationY(a);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

export function buildModelCabin(lib) {
  const root = new THREE.Group();
  root.name = 'cabin';
  const items = new Map();
  const shell = [];
  const W = CABIN.halfWidth, H = CABIN.height, F = CABIN.front, R = CABIN.rear;
  const stat = lib.batch(MAT.base); // static models, merged at the end
  const statShell = lib.batch(MAT.shell); // static shell boxes (see-through in MR)

  const interactable = (id, kind, target, mesh, extra = {}) => {
    mesh.updateWorldMatrix(true, false);
    const item = { id, kind, target, mesh, mats: [mesh.material], pos: mesh.getWorldPosition(new THREE.Vector3()), ...extra };
    mesh.userData.item = id;
    if (!mesh.userData.hit) mesh.material.emissive ??= new THREE.Color(0); // (a hit shape glows by its opacity: interact.js)
    items.set(id, item);
    return item;
  };
  const own = (id, o, yaw = 0, opts = {}) => lib.put(lib.mesh(id, { own: true, centred: true, ...opts }), o, yaw);

  // ------------------------------------------------------------------ the shell: floor, ceiling, wall modules, fillers
  statShell.addGeometry(colourBox(W * 2 + 0.12, 0.02, R - F + 0.12, 0, -0.01, (F + R) / 2, '#4d5669')); // cabin carpet (navy grey)
  { // the aisle runner: between the door areas only (under their hard floor it fought it for the top)
    const r0 = rowZ(1) - 0.62, r1 = rowZ(ROWS) + 0.62;
    statShell.addGeometry(colourBox(0.62, 0.006, r1 - r0, 0, 0.003, (r0 + r1) / 2, '#5a6378'));
  }
  for (const [z0, z1] of [[F, rowZ(1) - 0.62], [rowZ(ROWS) + 0.62, R]]) // door areas: hard floor, not carpet
    statShell.addGeometry(colourBox(W * 2, 0.008, z1 - z0, 0, 0.004, (z0 + z1) / 2, '#9a9c9f'));
  statShell.addGeometry(colourBox(W * 2 + 0.12, 0.02, R - F + 0.12, 0, H + 0.01, (F + R) / 2, '#f6f3ec'));
  for (const end of [-1, 1]) statShell.addGeometry(colourBox(W * 2 + 0.12, H, 0.06, 0, H / 2, (end < 0 ? F : R) + end * 0.03, '#e9e4d8'));
  const rows0 = rowZ(1) - 0.4, rows1 = rowZ(ROWS) + 0.4; // the wall modules cover the seat rows
  // the arched ceiling is part of each wall module; where it ends the door areas' flat ceiling takes over
  // (the panel is 3 cm deep, centred on its origin. It stands just outside the rows, 4 mm clear of the arched
  // ceiling's ends and of the lav blocks' backs: a panel cutting into the ceiling or flush with a face flickers)
  for (const [z, s] of [[rows0, -1], [rows1, 1]]) statShell.add('ceiling-end', matrixAt(0, 0, z + s * 0.019));
  for (const side of [-1, 1]) {
    const x = side * (W + 0.03);
    const seg = (z0, z1, y0 = 0, y1 = H) => statShell.addGeometry(colourBox(0.06, y1 - y0, z1 - z0, x, (y0 + y1) / 2, (z0 + z1) / 2, '#e9e4d8'));
    for (const end of [-1, 1]) {
      const dz = STATION[`${side < 0 ? 'L' : 'R'}${end < 0 ? 1 : 2}`].door.z;
      const f0 = dz - 0.62, f1 = dz + 0.62; // the door frame is 1.24 m wide
      if (end < 0) { seg(F, f0); seg(f1, rows0); } else { seg(rows1, f0); seg(f1, R); }
      seg(f0, f1, 2.235, H); // above the frame
      // the frame's own back is open: close the wall around the door opening behind it
    }
  }
  const walls = lib.instanced('wall-module', ROWS * 2, { material: MAT.shell });
  const exitWalls = lib.instanced('wall-module-exit', 2, { material: MAT.shell });
  const shades = lib.instanced('window-shade', ROWS * 2);
  const binBodies = lib.instanced('bin-module', ROWS * 2);
  const binDoors = lib.instanced('bin-door', ROWS * 2);
  const wallM = (row, side) => matrixAt(side * W, 0, rowZ(row), wallYaw(side));
  const wi = (row, side) => (row - 1) * 2 + (side < 0 ? 0 : 1);
  const binM = (row, side) => wallM(row, side).multiply(T(SOCKET.wall.bin));
  // open: true / false or a share of the way (0 shut, 1 open); a shade: 1 all the way down, 0 up out of sight
  const binDoorM = (row, side, open) => binM(row, side).multiply(T(SOCKET.bin.door)).multiply(RX(BIN_OPEN * +open));
  const shadeM = (row, side) => wallM(row, side).multiply(T(SOCKET.wall.shade));
  let shadeH = null;
  const shadeAt = (row, side, u) => shadeM(row, side).multiply(T([0, (shadeH ??= (() => { const b = lib.info('window-shade').bounds; return b.max[1] - b.min[1]; })()) * 0.95 * (1 - u), 0]));
  const binU = new Map(), shadeU = new Map(); // every bin door and shade left part of the way (by hand), by "row:side"
  for (let row = 1; row <= ROWS; row++) for (const side of [-1, 1]) {
    const i = wi(row, side);
    if (row === EXIT_ROW) exitWalls.setMatrixAt(side < 0 ? 0 : 1, wallM(row, side));
    else walls.setMatrixAt(i, wallM(row, side));
    binBodies.setMatrixAt(i, binM(row, side));
    binDoors.setMatrixAt(i, binDoorM(row, side, false));
  }
  root.add(walls, exitWalls, shades, binBodies, binDoors);
  const rowLabels = buildRowLabels((row, side) => binDoorM(row, side, false)); // "3 ABC" on every bin door: one mesh
  root.add(rowLabels);
  shell.push(walls, exitWalls);
  const binsApi = {
    /** A bin's door open or shut (a "bin" fault). own: the door is drawn as a mesh of its own (the instance hides). */
    open(row, side, on, own = false) {
      binU.set(`${row}:${side}`, +on);
      binDoors.setMatrixAt(wi(row, side), own ? ZERO : binDoorM(row, side, on));
      binDoors.instanceMatrix.needsUpdate = true;
      rowLabels.userData.follow(row, side, binDoorM(row, side, on)); // (the label rides on the door)
    },
    /** A window's shade pulled down (a "shade" fault; or a share of the way) or up out of sight. own: drawn by a mesh. */
    shade(row, side, on, own = false) {
      shadeU.set(`${row}:${side}`, +on);
      shades.setMatrixAt(wi(row, side), +on && !own ? shadeAt(row, side, +on) : ZERO);
      shades.instanceMatrix.needsUpdate = true;
    },
  };

  // aisle path lights along both edges of the carpet
  const lightZ = [];
  for (let z = F + 0.8; z <= R - 0.8; z += 0.8) lightZ.push(z);
  const fl = lib.instanced('floor-light', lightZ.length * 2), flg = lib.instanced('floor-light', lightZ.length * 2, { part: 'glow' });
  lightZ.forEach((z, i) => [-1, 1].forEach((side, k) => { const m = matrixAt(side * 0.34, 0, z); fl.setMatrixAt(i * 2 + k, m); flg?.setMatrixAt(i * 2 + k, m); }));
  root.add(fl);
  if (flg) root.add(flg);

  // ------------------------------------------------------------------ seats: base, back, tray (instanced)
  const seatIds = [];
  for (let r = 1; r <= ROWS; r++) for (const l of Object.keys(SEAT_X)) seatIds.push(`${r}${l}`);
  const seatBase = lib.instanced('seat-base', seatIds.length);
  const seatBack = lib.instanced('seat-back', seatIds.length);
  const seatTray = lib.instanced('seat-tray', seatIds.length);
  const seatIndex = new Map();
  const backU = new Map(), trayU = new Map(); // how far each seat back is reclined and each tray is down (0 to 1)
  const ownBack = new Set(), ownTray = new Set(); // drawn as meshes of their own while they are a fault: the instance hides
  const seatM = (id) => matrixAt(SEAT_X[id.slice(-1)], 0, rowZ(Number(id.slice(0, -1))), SEAT_YAW);
  const backM = (id, u = backU.get(id) ?? 0) => seatM(id).multiply(T(SOCKET.seatBase.back)).multiply(RX(RECLINE * u));
  const trayM = (id, u = trayU.get(id) ?? 0) => backM(id).multiply(T(SOCKET.seatBack.tray)).multiply(RX(TRAY_DOWN * u));
  const setSeat = (id) => {
    const i = seatIndex.get(id);
    seatBack.setMatrixAt(i, ownBack.has(id) ? ZERO : backM(id));
    seatTray.setMatrixAt(i, ownTray.has(id) ? ZERO : trayM(id));
    seatBack.instanceMatrix.needsUpdate = seatTray.instanceMatrix.needsUpdate = true;
  };
  seatIds.forEach((id, i) => { seatIndex.set(id, i); seatBase.setMatrixAt(i, seatM(id)); setSeat(id); });
  root.add(seatBase, seatBack, seatTray);
  const seats = {
    /** Recline one seat back (a "seatback" fault) or bring it upright: that instance's matrix only. */
    recline(seat, on) { if (!seatIndex.has(seat)) return; backU.set(seat, +on); setSeat(seat); },
    /** Fold one seat's tray table down (it faces the row behind) or stow it. */
    tray(seat, on) { if (!seatIndex.has(seat)) return; trayU.set(seat, +on); setSeat(seat); },
    /** Draw a seat's back or tray as a mesh of its own (on) or by its instance again. Returns its matrix. */
    own(part, seat, on) {
      const set = part === 'back' ? ownBack : ownTray;
      if (on) set.add(seat); else set.delete(seat);
      if (seatIndex.has(seat)) setSeat(seat);
      return part === 'back' ? backM(seat) : trayM(seat);
    },
  };

  // ------------------------------------------------------------------ doors and their stations
  const doors = {}, jumpseats = {}, racks = {}, crewMarkers = {};
  for (const id of STATIONS) {
    const st = STATION[id], d = st.door, fr = d.frame;
    stat.add('door-frame', matrixAt(fr.x, 0, fr.z, fr.yaw));
    const group = new THREE.Group(); // the leaf, turning about its hinge
    group.position.set(d.leaf.x, 0, d.leaf.z);
    group.rotation.y = d.leaf.yaw;
    root.add(group);
    const leaf = lib.mesh('door-leaf');
    group.add(leaf);
    const lamp = leaf.userData.named['status-lamp'];
    const S = SOCKET.doorLeaf;
    const lever = lib.mesh('door-lever', { own: true });
    lever.position.copy(v3(S.lever));
    group.add(lever);
    const handle = lib.mesh('door-handle', { own: true });
    handle.position.copy(v3(S.handle));
    group.add(handle);
    // the porthole is part of the leaf: a round hit shape just in front of its ring (glass r 0.14, ring out to 0.18)
    const win = hitShape(new THREE.CircleGeometry(0.18, 12));
    win.position.copy(v3(S.window)).add(new THREE.Vector3(0, 0, 0.035));
    group.add(win);
    const slide = lib.mesh('slide');
    const sill = place(fr, fr.yaw, [0, 0, -0.08]);
    slide.position.set(sill.x, 0, sill.z);
    slide.rotation.y = fr.yaw;
    slide.visible = false;
    root.add(slide);
    group.updateWorldMatrix(true, true);
    doors[id] = {
      group, leaf, lamp, leverPivot: lever, lever, win, handle, slide, open: 0, slideT: 0, st,
      leverAxis: 'z', leverArmed: Math.PI, baseYaw: d.leaf.yaw, openBy: 1.35,
      targetOpen: d.leaf.yaw, targetLever: 0,
      inflate(k) { slide.scale.set(0.35 + 0.65 * k, 0.05 + 0.95 * k, 0.05 + 0.95 * k); },
    };
    interactable(`${id}:lever`, 'lever', id, lever);
    interactable(`${id}:window`, 'window', id, win);
    interactable(`${id}:handle`, 'handle', id, handle);

    // jump seat, review card, handset on the bulkhead
    const js = own('jump-seat', st.jumpseat.model, st.jumpseat.model.yaw);
    root.add(js);
    jumpseats[id] = js;
    interactable(`${id}:jumpseat`, 'jumpseat', id, js);
    const card = own('review-card', st.card.model, st.card.model.yaw);
    root.add(card);
    interactable(`${id}:card`, 'card', id, card);
    const c = st.handset.cradle;
    stat.add('handset-cradle', matrixAt(c.x, c.y, c.z, c.yaw));
    const hs = lib.mesh('handset', { own: true });
    hs.position.set(st.handset.x, st.handset.y, st.handset.z);
    hs.rotation.y = c.yaw;
    root.add(hs);
    interactable(`${id}:handset`, 'handset', id, hs);

    // a crew member in the jump seat (shown when world.seated says so)
    // (the figure is modelled for a passenger seat, hips at 0.43: lifted to the jump seat's pad)
    const crew = lib.mesh('crew-seated');
    lib.put(crew, { x: st.jumpseat.model.x, y: st.jumpseat.y - 0.43, z: st.jumpseat.model.z }, st.jumpseat.model.yaw);
    crew.visible = false;
    root.add(crew);
    crewMarkers[id] = crew;

    // the equipment rack on the side wall, and its four items (the two tall ones side by side in the bottom bay)
    stat.add('equipment-rack', matrixAt(st.rack.x, 0, st.rack.z, st.rack.yaw));
    KIT[id].forEach((kind, i) => {
      const p = itemAt(`${id}:${kind}`);
      const m = own(KIT_MODEL[kind] ?? 'first-aid-kit', { x: p.x, y: p.base, z: p.z }, p.yaw);
      root.add(m);
      if (kind === 'extinguisher') { // its safety pin is a part of its own: the other hand pulls it out (hands.js)
        const pin = lib.mesh('ext-pin');
        pin.position.fromArray(lib.sockets('extinguisher-body').pin).sub(m.userData.centre);
        m.add(pin);
        m.userData.pin = pin;
      }
      interactable(`item:${id}:${kind}`, 'item', `${id}:${kind}`, m, { shelf: i });
    });
    racks[id] = null; // (the greybox's painted board: here the status tags on the items say it)
  }

  // ------------------------------------------------------------------ status tags (instanced): checked items, demo props
  const tagMesh = { ok: lib.instanced('status-tag-ok', 32), bad: lib.instanced('status-tag-bad', 32) };
  root.add(tagMesh.ok, tagMesh.bad);
  const tagged = new Map(); // key -> { kind, matrix }
  const tags = {
    /** Hang a tag (kind 'ok' | 'bad') at a matrix, or take it away (kind null). */
    set(key, kind, matrix) {
      const was = tagged.get(key);
      if (!kind) { if (!was) return; tagged.delete(key); } else {
        if (was && was.kind === kind) return;
        tagged.set(key, { kind, matrix });
      }
      const n = { ok: 0, bad: 0 };
      for (const tg of tagged.values()) if (n[tg.kind] < 32) tagMesh[tg.kind].setMatrixAt(n[tg.kind]++, tg.matrix);
      for (const k of ['ok', 'bad']) { tagMesh[k].count = n[k]; tagMesh[k].visible = n[k] > 0; tagMesh[k].instanceMatrix.needsUpdate = true; }
    },
  };
  tags.set('_', null);
  tagMesh.ok.count = tagMesh.bad.count = 0;
  tagMesh.ok.visible = tagMesh.bad.visible = false;
  /** Where an item's tag hangs: from the shelf lip in front of it. */
  const itemTagM = (station, i) => {
    const st = STATION[station], [sx, sy] = SOCKET.rack.slots[i];
    return matrixAt(st.rack.x, 0, st.rack.z, st.rack.yaw).multiply(T([sx, sy + 0.04, 0.13]));
  };
  // a demo prop's tag: on the cart's top beside it, wherever the cart is now
  const demoTagM = (i) => { const [x, z] = DEMO_ON_CART[DEMO_ORDER[i]]; cartGroup.updateWorldMatrix(true, false); return cartGroup.matrixWorld.clone().multiply(T([x + 0.06, DEMO_TOP + 0.01, z])); };

  // ------------------------------------------------------------------ galley, lavatory, rear locker
  const gm = GALLEY.model;
  // Both galleys (front F, aft A): the still shells merge with the cabin; the oven doors, drawers, locker doors and the
  // coffee jug are one merged mesh per galley (2 draws), rebuilt when a hand lets go of one (a held one is its own mesh).
  const ag = AFT_GALLEY.model;
  const GAL = {
    F: { M: matrixAt(gm.x, 0, gm.z).multiply(new THREE.Matrix4().makeScale(gm.mirror ? -1 : 1, 1, 1)), U: matrixAt(GALLEY.upper.x, GALLEY.upper.y, GALLEY.upper.z) },
    A: { M: matrixAt(ag.x, 0, ag.z, ag.yaw), U: matrixAt(ag.x, GALLEY.upper.y, CABIN.rear, ag.yaw) },
  };
  const GS = lib.sockets('galley-shell');
  const OVEN_OPEN = 1.45, DRAWER_OUT = 0.28, LOCKER_OPEN = -1.65;
  const galU = new Map(), galOwn = new Set();
  /** Where a galley part is when it is u of the way open (cabin frame). Keys: "oven:F:1", "drawer:A:3", "locker:F:6". */
  const galM = (kind, k, u) => {
    const [g, n] = k.split(':'), G = GAL[g], i = +n;
    if (kind === 'oven') return G.M.clone().multiply(T(GS[`oven${i}`])).multiply(RX(OVEN_OPEN * u));
    if (kind === 'drawer') return G.M.clone().multiply(T(GS[`drawer${i}`])).multiply(T([0, 0, DRAWER_OUT * u]));
    const col = (i - 1) % 3, row = Math.floor((i - 1) / 3);
    return G.U.clone().multiply(T([-0.53 + col * 0.36, 0.2 + row * 0.4, 0.375])).multiply(RY(LOCKER_OPEN * u));
  };
  const GAL_MODEL = { oven: 'galley-oven-door', drawer: 'galley-drawer', locker: 'galley-locker-door' };
  const galKeys = [];
  for (const g of ['F', 'A']) {
    stat.add('galley-shell', GAL[g].M);
    stat.add('galley-upper-shell', GAL[g].U);
    for (let i = 1; i <= 2; i++) galKeys.push(`oven:${g}:${i}`);
    for (let i = 1; i <= 3; i++) galKeys.push(`drawer:${g}:${i}`);
    for (let i = 1; i <= 6; i++) galKeys.push(`locker:${g}:${i}`);
  }
  const galMeshes = { F: [], A: [] };
  function rebuildGalley(g) {
    for (const m of galMeshes[g]) { m.removeFromParent(); m.geometry.dispose(); }
    const b = lib.batch(MAT.base);
    for (const key of galKeys) {
      const [kind, gg, n] = key.split(':');
      if (gg !== g || galOwn.has(key)) continue;
      b.add(GAL_MODEL[kind], galM(kind, `${gg}:${n}`, galU.get(key) ?? 0));
    }
    if (g !== 'F') b.add('coffee-jug', GAL[g].M.clone().multiply(T(GS.coffee))); // (the front one is its own mesh: a hand takes it)
    galMeshes[g] = b.build();
    for (const m of galMeshes[g]) { m.userData.galley = g; root.add(m); }
  }
  // a fixture (tap, flush, coffee maker) used here is told to the others (onFx); one used by someone else plays here
  const FX = {};
  const fxUse = (id, fn) => { FX[id] = fn; return () => { fn(); fxHooks.onFx?.(id); }; };
  const fxHooks = { onFx: null };
  // the sink tap (water runs a few seconds) and the coffee maker (brew: its light goes amber, the jug fills)
  const galley = {};
  for (const g of ['F', 'A']) {
    const M = GAL[g].M, at = (s) => new THREE.Vector3(...s).applyMatrix4(M);
    const tap = hitBox(0.08, 0.1, 0.1); tap.position.copy(at(GS.tap));
    const knob = hitBox(0.06, 0.05, 0.06); knob.position.copy(at(GS.tapKnob));
    const brew = hitBox(0.1, 0.06, 0.08); brew.position.copy(at(GS.brew));
    const waterMat = new THREE.MeshLambertMaterial({ color: '#9fd3ea', transparent: true, opacity: 0.75 });
    const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.16, 6), waterMat);
    stream.position.copy(at([-0.27, 1.13, -0.1])); stream.visible = false;
    // (the jug is frosted glass: the coffee is a band just outside it, so it reads through)
    const coffee = new THREE.Mesh(new THREE.CylinderGeometry(0.0615, 0.0565, 0.07, 10), new THREE.MeshLambertMaterial({ color: '#4a3426' }));
    coffee.position.copy(at([GS.coffee[0], GS.coffee[1] + 0.037, GS.coffee[2]])); coffee.visible = false;
    let jug = null;
    if (g === 'F') { // the front jug: a hand takes it to the cart and pours it into the coffee pot; the coffee rides in it
      jug = own('coffee-jug', { x: coffee.position.x, y: GS.coffee[1], z: coffee.position.z });
      root.add(jug);
      jug.add(coffee);
      coffee.position.set(0, 0.037 - (jug.userData.centre?.y ?? 0), 0);
    }
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.026, 0.022), new THREE.MeshBasicMaterial({ color: PALETTE.green, toneMapped: false }));
    light.position.copy(at([0.33, 1.285, 0.002]));
    root.add(tap, knob, brew, stream, light);
    if (!jug) root.add(coffee);
    let t1 = 0, t2 = 0;
    galley[g] = {
      tap() { stream.visible = true; clearTimeout(t1); t1 = setTimeout(() => { stream.visible = false; }, 3000); },
      brew() {
        if (galley[g].brewing) return;
        galley[g].brewing = true; light.material.color.set('#e8a33d');
        clearTimeout(t2); t2 = setTimeout(() => { galley[g].brewing = false; galley[g].coffee = 1; coffee.visible = true; light.material.color.set(PALETTE.green); galley.onBrewed?.(g); }, galley.BREW_S * 1000);
      },
      /** The jug poured out (into the cart pot). */
      empty() { galley[g].coffee = 0; coffee.visible = false; },
      brewing: false, coffee: 0, jug,
      get running() { return stream.visible; },
    };
    interactable(`gtap:${g}`, 'fixture', g, tap, { use: fxUse(`gtap:${g}`, galley[g].tap) });
    interactable(`gknob:${g}`, 'fixture', g, knob, { use: fxUse(`gknob:${g}`, galley[g].tap) });
    interactable(`brew:${g}`, 'fixture', g, brew, { use: fxUse(`brew:${g}`, galley[g].brew) });
  }
  galley.BREW_S = 8;
  rebuildGalley('F'); rebuildGalley('A');

  // The service from scratch (front galley): the drinks basket and the meal carrier wait in the overhead lockers
  // (open the door, take them out), the meals heat in an oven with its door shut, the coffee jug is poured into the
  // cart's pot. What the room has been told (world.service.prep) decides what shows; the oven's heating is local.
  const lockerIn = (col) => new THREE.Vector3(-0.36 + col * 0.36, 0.03, 0.19).applyMatrix4(GAL.F.U);
  const packAt = lockerIn(1), boxAt = lockerIn(0);
  const pack = own('drinks-pack', { x: packAt.x, y: packAt.y, z: packAt.z }, Math.PI);
  const mealBox = own('meal-box', { x: boxAt.x, y: boxAt.y, z: boxAt.z }, Math.PI);
  root.add(pack, mealBox);
  const steam = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 8, 1, true), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false }));
  steam.position.y = 0.2 - (mealBox.userData.centre?.y ?? 0); steam.visible = false;
  mealBox.add(steam);
  const HEAT_S = 10;
  const svc = { prep: null, box: 'locker', oven: 0, heatedAt: 0, heat: null, HEAT_S };
  /** The middle of oven i's inside, where the carrier goes (cabin frame). */
  // (its front just in front of the dark inside plate at 0.23, so it shows; lid and latch hide in the shut door)
  const ovenIn = (i) => new THREE.Vector3(0.36, GS[`oven${i}`][1] + 0.005, GS[`oven${i}`][2] - 0.1015).applyMatrix4(GAL.F.M);
  const cartTop = () => cartGroup.localToWorld(new THREE.Vector3(0, 1.03, 0));
  const onCart = (q) => { const c = cartTop(); return Math.hypot(q.x - c.x, q.z - c.z) < 0.4 && q.y > c.y - 0.15 && q.y < c.y + 0.5; };
  const ovenNear = (q) => [1, 2].find((i) => parts.u(`oven:F:${i}`) > 0.6 && ovenIn(i).distanceTo(q) < 0.22) ?? 0;
  const service = {
    svc,
    /** Put the carrier in oven i (a hand let go of it there, or a PC click): it heats once that door is shut. */
    intoOven(i, theirs = false) {
      if (!theirs) parts.onMove?.('carrier:F', i); // (the others see it go in too)
      svc.box = 'oven'; svc.oven = i; svc.heatedAt = 0;
      const p = ovenIn(i);
      mealBox.position.set(p.x, p.y + (mealBox.userData.centre?.y ?? 0), p.z);
      mealBox.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0);
      mealBox.visible = true;
      clearInterval(svc.heat);
      let shutFor = 0;
      svc.heat = setInterval(() => { // heats while its door is shut (a PC click shuts it for you)
        if (svc.box !== 'oven') { clearInterval(svc.heat); return; }
        if (parts.u(`oven:F:${i}`) < 0.05) shutFor += 0.25; else if (!svc.heatedAt) shutFor = 0;
        if (!svc.heatedAt && shutFor >= HEAT_S) { svc.heatedAt = performance.now(); steam.visible = true; service.onHeated?.(); }
      }, 250);
    },
    /** For tests: where the carrier goes in oven i, and the top of the cart (cabin frame). */
    ovenIn: (i) => ovenIn(i).toArray(), cartTop: () => cartTop().toArray(),
    /** From the room: someone else put the carrier in an oven (world.parts['carrier:F'] = the oven). */
    syncCarrier(map) {
      const i = map?.['carrier:F'] ?? 0;
      if ((i === 1 || i === 2) && svc.box === 'locker' && !svc.prep?.meals && !service.held) service.intoOven(i, true);
    },
    /** For tests: how the meals are doing. */
    state: () => ({ box: svc.box, oven: svc.oven, hot: !!svc.heatedAt }),
    /** From the room: what is on the cart, what is still in the galley. */
    apply(s) {
      const p = s?.prep ?? null;
      svc.prep = p;
      const on = (k) => !!p?.[k];
      for (const dr of ['water', 'juice']) cartDrinks[dr].visible = !s || on('drinks'); // (outside the service: as before)
      pack.visible = !on('drinks');
      if (on('meals')) { svc.box = 'cart'; mealBox.visible = false; clearInterval(svc.heat); }
      cartMeal.visible = on('meals') && (s?.meals ?? []).some((m) => !m.served);
      if (on('pot') && galley.F.coffee) galley.F.empty();
      if (!s) { // a new flight: back in the locker
        svc.box = 'locker'; svc.heatedAt = 0; clearInterval(svc.heat); steam.visible = false;
        mealBox.position.set(boxAt.x, boxAt.y + (mealBox.userData.centre?.y ?? 0), boxAt.z); mealBox.visible = true;
      }
    },
    ready: (what) => {
      const p = svc.prep;
      if (!p) return false;
      const open = (key) => parts.u(key) > 0.5; // (nothing comes out through a shut door)
      if (what === 'pack') return !p.drinks && open('locker:F:2');
      if (what === 'meals') return !p.meals && (svc.box === 'locker' ? open('locker:F:1') : svc.box === 'oven' ? open(`oven:F:${svc.oven}`) : false);
      if (what === 'jug') return !p.pot && galley.F.coffee > 0;
      return false;
    },
  };
  // a hand carries them (hands.js "carry"): let go where done() says
  interactable('gal:pack', 'supply', 'pack', pack, { motion: { mode: 'carry', done: onCart }, ready: () => service.ready('pack') });
  interactable('gal:meals', 'supply', 'meals', mealBox, {
    motion: { mode: 'carry', done: (q) => (svc.heatedAt || svc.prep?.heated ? onCart(q) : !!ovenNear(q)) },
    ready: () => service.ready('meals'),
    put: (q) => { const i = ovenNear(q); if (!i || svc.heatedAt || svc.prep?.heated) return false; service.intoOven(i); return true; },
  });
  interactable('gal:jug', 'supply', 'jug', galley.F.jug, { motion: { mode: 'carry', done: () => false }, ready: () => service.ready('jug'), pour: true })
  // the latch: a handle block on the red latch bar, coloured by the room's state (as the greybox latch)
  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.05), new THREE.MeshLambertMaterial({ color: PALETTE.metal }));
  latch.position.set(GALLEY.latch.x, GALLEY.latch.y, GALLEY.latch.z + 0.02);
  root.add(latch);
  interactable('galley', 'galley', null, latch);
  const water = own('water-bottle', { x: GALLEY.water.x, y: GALLEY.water.base, z: GALLEY.water.z });
  root.add(water);
  interactable('galley:water', 'pickup', 'water', water);
  const bagTag = lib.mesh('bag-tag', { own: true }); // a spare tag for an oversized bag: tied on by hand
  bagTag.position.set(GALLEY.tag.x, GALLEY.tag.y, GALLEY.tag.z);
  root.add(bagTag);
  interactable('bag:tag', 'tag', null, bagTag);
  const ice = own('ice-bucket', { x: GALLEY.ice.x, y: GALLEY.ice.base, z: GALLEY.ice.z });
  root.add(ice);
  interactable('galley:ice', 'pickup', 'ice', ice);

  // the lavatory: the shell is still; its bi-fold door folds in at the middle when it is pushed (hands.js)
  const LEAF = 0.275, HINGE_X = 0.0225, FACE = 0.335;
  /** A lavatory at matrix M: the still shell, its bi-fold door (moved by a hand), the tap and the flush button. */
  function lavatory(M, shutBatch = false) {
    stat.add('lavatory-shell', M);
    const group = new THREE.Group();
    M.decompose(group.position, group.quaternion, group.scale);
    root.add(group);
    const leaf1 = lib.mesh('lav-leaf'), leaf2 = lib.mesh('lav-leaf'), mid = lib.mesh('lav-door-centre', { own: true });
    group.add(leaf1, leaf2, mid);
    const door = {
      group, d: 0, max: 0.25,
      /** Fold the door: d = how far its middle is pushed in (metres; 0 shut). Leaf 1 turns on the left post, leaf 2 on the fold, its far edge sliding along the top track. */
      set(d) {
        this.d = Math.max(0, Math.min(this.max, d));
        const a = Math.asin(this.d / LEAF), fx = HINGE_X + LEAF * Math.cos(a), fz = FACE - LEAF * Math.sin(a);
        leaf1.position.set(HINGE_X, 0, FACE); leaf1.rotation.y = a;
        leaf2.position.set(fx, 0, fz); leaf2.rotation.y = -a;
        mid.position.set(fx, 0, fz);
        group.updateMatrixWorld(true);
      },
    };
    door.set(0);
    if (shutBatch) { // shut, the door is one merged mesh (3 draws, not 7); a hand on it swaps in the moving leaves
      const b = lib.batch(MAT.base);
      b.add('lav-leaf', T([HINGE_X, 0, FACE]));
      b.add('lav-leaf', T([HINGE_X + LEAF, 0, FACE]));
      const named = b.add('lav-door-centre', T([HINGE_X + LEAF, 0, FACE]));
      const shut = b.build();
      group.add(...shut);
      const moving = [leaf1, leaf2];
      const show = (open) => { for (const m of shut) m.visible = !open; for (const m of moving) m.visible = open; mid.material.visible = open; for (const c of mid.children) c.visible = open; }; // (mid itself stays: hands find the handle on it)
      const set = door.set.bind(door);
      door.set = (d) => { set(d); show(door.d > 0); };
      door.shutSign = named['lav-sign'] ?? null;
      show(false);
    }
    // inside: a tap on the basin (water runs a few seconds) and a flush button over the toilet (it dips, the bowl swirls)
    // (tap, spout and flush button: one mesh, one draw; a hand finds them by invisible hit shapes)
    const fixtures = new THREE.Mesh(mergeGeometries([
      new THREE.CylinderGeometry(0.012, 0.014, 0.07, 8).toNonIndexed().translate(0.47, 0.92, -0.265),
      new THREE.BoxGeometry(0.018, 0.016, 0.06).toNonIndexed().translate(0.47, 0.95, -0.235),
      new THREE.BoxGeometry(0.07, 0.045, 0.02).toNonIndexed().translate(0.3, 0.78, -0.285),
    ].map((g) => { g.deleteAttribute('uv'); return g; })), new THREE.MeshLambertMaterial({ color: PALETTE.metal }));
    const tap = hitBox(0.05, 0.09, 0.08), flush = hitBox(0.09, 0.07, 0.05);
    tap.position.set(0.47, 0.93, -0.25);
    flush.position.set(0.3, 0.78, -0.28);
    const waterMat = new THREE.MeshLambertMaterial({ color: '#9fd3ea', transparent: true, opacity: 0.75 });
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.06, 6), waterMat);
    water.position.set(0.47, 0.92, -0.205);
    water.visible = false;
    const swirl = new THREE.Mesh(new THREE.CircleGeometry(0.1, 12), waterMat);
    swirl.rotation.x = -Math.PI / 2;
    swirl.position.set(0.3, 0.385, -0.11);
    swirl.visible = false;
    group.add(fixtures, tap, water, flush, swirl);
    const timers = {};
    const later = (k, s, fn) => { clearTimeout(timers[k]); timers[k] = setTimeout(fn, s * 1000); };
    const fx = {
      tap() { water.visible = true; later('tap', 3, () => { water.visible = false; }); },
      flush() { swirl.visible = true; later('flush', 1.8, () => { swirl.visible = false; }); },
      get running() { return water.visible; },
      get flushing() { return swirl.visible; },
    };
    return { door, mid, tap, flush, fx };
  }
  const lm = LAV.model, lavM = matrixAt(lm.x, 0, lm.z, lm.yaw);
  const lavD = lavatory(lavM), lavDoor = lavD.door, lavMid = lavD.mid;
  // lav E, the mirror image of lav D across the aisle (its door is free: only lav D is checked in the cabin secure)
  const l2 = LAV2.model, lav2M = matrixAt(l2.x, 0, l2.z, l2.yaw).multiply(new THREE.Matrix4().makeScale(l2.mirror ? -1 : 1, 1, 1));
  const lavE = lavatory(lav2M, true);
  for (const sg of [lavE.mid.userData.named['lav-sign'], lavE.door.shutSign]) sg?.material.color.set(PALETTE.green);
  // a lav's spot is its middle, the height of the door handle (the model's own origin is on the floor, where no hand
  // reaches to open it: Mond 2026-11-24 sweep)
  const atMiddle = (it) => { new THREE.Box3().setFromObject(it.mesh).getCenter(it.pos); it.spot = it.mesh.worldToLocal(it.pos.clone()); };
  atMiddle(interactable('lav2', 'lav', 'E', lavE.mid, { door: lavE.door }));
  for (const [k, lav] of [['D', lavD], ['E', lavE]]) {
    interactable(`tap:${k}`, 'fixture', k, lav.tap, { use: fxUse(`tap:${k}`, lav.fx.tap) });
    interactable(`flush:${k}`, 'fixture', k, lav.flush, { use: fxUse(`flush:${k}`, lav.fx.flush) });
  }
  const lavSign = lavMid.userData.named['lav-sign'] ?? null;
  const lavHandle = lavMid;
  atMiddle(interactable('lav', 'lav', null, lavMid, { door: lavDoor }));

  const lk = LOCKER.model;
  stat.add('rear-locker', matrixAt(lk.x, lk.y, lk.z, lk.yaw));
  const blanket = own('blanket', { x: LOCKER.blanket.x, y: LOCKER.blanket.base, z: LOCKER.blanket.z }, lk.yaw);
  root.add(blanket);
  interactable('locker:blanket', 'pickup', 'blanket', blanket);
  const sickbag = own('sick-bag', { x: LOCKER.sickbag.x, y: LOCKER.sickbag.base, z: LOCKER.sickbag.z }, lk.yaw);
  root.add(sickbag);
  interactable('locker:sickbag', 'pickup', 'sickbag', sickbag);

  // the exit row: the hatches are in wall-module-exit; the floor label stays (it says which row)
  const exitFloor = canvasPlane(0.58, 0.4, { ppm: 300 });
  exitFloor.draw('exitrow', (ctx, px) => {
    const w = exitFloor.canvas.width;
    ctx.fillStyle = 'rgba(217,83,74,0.85)';
    ctx.beginPath(); ctx.roundRect(0, 0, w, exitFloor.canvas.height, px(0.04)); ctx.fill();
    text(ctx, t('exitRow'), w / 2, px(0.3), { size: px(0.09), color: '#fff6ea', max: px(0.54) });
    ctx.save(); ctx.translate(w / 2, px(0.1)); ctx.rotate(Math.PI);
    text(ctx, t('exitRow'), 0, 0, { size: px(0.09), color: '#fff6ea', max: px(0.54) });
    ctx.restore();
  });
  exitFloor.mesh.rotation.x = -Math.PI / 2;
  exitFloor.mesh.position.set(0, 0.008, EXIT_HATCH.z);
  root.add(exitFloor.mesh);

  // ------------------------------------------------------------------ the drinks cart (moves: view.js places it)
  const cartGroup = new THREE.Group();
  cartGroup.position.set(CART.home.x, 0, CART.home.z);
  root.add(cartGroup);
  const cartBody = own('cart-body', { x: 0, y: 0, z: 0 });
  cartGroup.add(cartBody);
  interactable('cart', 'cart', null, cartBody);
  const cartDrinks = {};
  for (const dr of CART_DRINKS) {
    const s = SOCKET.cart[dr];
    const m = own(DRINK_MODEL[dr], { x: s[0], y: s[1], z: s[2] });
    cartGroup.add(m);
    cartDrinks[dr] = m;
    interactable(`cart:${dr}`, 'pickup', dr, m);
  }
  // the hot meals, once the carrier is on the cart: take one and hand it over (as a drink)
  const cartMeal = own('meal', { x: 0, y: 1.035, z: 0.33 });
  cartMeal.visible = false;
  cartGroup.add(cartMeal);
  interactable('cart:meal', 'pickup', 'meal', cartMeal);
  const cups = lib.batch(MAT.base);
  const cs = SOCKET.cart.cups;
  for (const [dx, dz] of [[0, 0], [0.075, 0.02], [0.02, -0.08]]) cups.add('cup', matrixAt(cs[0] + dx, cs[1] - 0.05, cs[2] + dz));
  for (const m of cups.build()) cartGroup.add(m);
  // one cup a hand can take: a drink is poured into it and it is handed to the passenger (hands.js)
  const cup = own('cup', { x: cs[0], y: cs[1] - 0.05, z: cs[2] + 0.1 });
  const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.026, 0.006, 12), new THREE.MeshBasicMaterial({ color: '#8fc4e6' }));
  liquid.position.y = 0.03;
  liquid.visible = false;
  cup.add(liquid);
  cup.userData.liquid = liquid;
  cartGroup.add(cup);
  interactable('cart:cup', 'cup', null, cup);
  // the brake pedal is part of the cart model: a pedal cap on it, coloured by the room's state (as the greybox pedal)
  const brake = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.07), new THREE.MeshLambertMaterial({ color: '#3a434c' }));
  brake.position.set(SOCKET.cart.brake[0], SOCKET.cart.brake[1] + 0.02, SOCKET.cart.brake[2]);
  cartGroup.add(brake);
  interactable('cart:brake', 'brake', null, brake);
  // the safety-demo props, lying flat on the cart's top (layout.js DEMO_ON_CART), shrunk to fit; in a hand they are
  // life size (hands.js). They ride with the cart.
  const demoParts = [];
  for (const id of DEMO_ORDER) {
    const [x, z] = DEMO_ON_CART[id], k = (DEMO_SCALE[id] ?? 1) * DEMO_ON_CART_SCALE;
    if (id === 'belt') { // two halves: the tongue end (the demo prop) and the buckle end, fastened
      const l = lib.mesh('demo-belt-l', { own: true }), r = lib.mesh('demo-belt-r', { own: true });
      // (upright, as it hung on the old stand: hands.js clicks the tongue into the buckle in that frame)
      for (const [m, dx] of [[l, 0], [r, 0.03 * k]]) { m.position.set(x + dx, DEMO_TOP, z); m.scale.setScalar(k); cartGroup.add(m); }
      interactable('demo:belt', 'demo', 'belt', l);
      interactable('demo:belt:r', 'beltend', 'belt', r);
      demoParts.push('demo:belt', 'demo:belt:r');
      continue;
    }
    const m = lib.mesh(`demo-${id}`, { own: true, centred: true });
    m.position.set(x, DEMO_TOP + 0.012, z);
    m.rotation.x = -Math.PI / 2; // face up
    m.scale.setScalar(k);
    cartGroup.add(m);
    interactable(`demo:${id}`, 'demo', id, m);
    demoParts.push(`demo:${id}`);
  }
  const cart = { group: cartGroup, body: cartBody, brake, parts: ['cart', ...CART_DRINKS.map((d) => `cart:${d}`), 'cart:brake', 'cart:cup', ...demoParts] };
  const bay = hitBox(0.34, 0.86, 0.05); // the drinks cart bay door (with the coral band) in the galley model
  bay.position.set(CART_BAY.x, CART_BAY.y, CART_BAY.z + 0.01);
  root.add(bay);
  interactable('cart:bay', 'bay', null, bay);

  // ------------------------------------------------------------------ the bag hand-over at door L1: the ground staff outside
  const handover = new THREE.Group();
  const staff = lib.mesh('ground-staff');
  lib.put(staff, { x: HANDOVER.staff.x, y: 0, z: HANDOVER.staff.z }, Math.PI / 2); // facing in through the door
  staff.visible = false; // (they walk down the bridge for it now, and off with it: people.js, staff.js; Mond 2026-11-25)
  const spot = hitBox(0.36, 0.3, 0.4);
  spot.position.set(HANDOVER.x, HANDOVER.y, HANDOVER.z);
  handover.add(staff, spot);
  handover.visible = false;
  root.add(handover);
  interactable('bag:door', 'handover', null, spot);

  // ------------------------------------------------------------------ the crew bins: each crew member's bag, by their door
  // (Mond 2026-11-25): the first row's bins for the front crew, the last row's for the back. The spot over the bin door
  // can only be touched while I carry my bag (main.js shows it then), so it never stops a bin being opened for the search.
  const crewBins = {};
  for (const [st, row, side] of [['L1', 1, -1], ['R1', 1, 1], ['L2', ROWS, -1], ['R2', ROWS, 1]]) {
    const dm = binDoorM(row, side, false), at = new THREE.Vector3().setFromMatrixPosition(dm);
    const spot = hitBox(0.7, 0.3, 0.35);
    spot.position.set(at.x - side * 0.12, at.y - 0.05, at.z);
    spot.visible = false;
    root.add(spot);
    interactable(`crewbin:${st}`, 'crewbin', st, spot);
    const bag = lib.mesh('crew-trolley');
    bag.matrixAutoUpdate = false; // lying on its back along the bin, wheels toward the nose, its middle in the bin's middle
    const bb = lib.info('bin-module').bounds, gb = lib.info('crew-trolley').bounds, mid = (b) => b.min.map((v, i) => (v + b.max[i]) / 2);
    const bc = mid(bb), gc = mid(gb);
    bag.matrix.copy(binM(row, side)).multiply(T([bc[0], bb.min[1] + 0.06 + (gb.max[2] - gb.min[2]) * 0.4, bc[2]]))
      .multiply(RX(-Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(0.8, 0.8, 0.8)).multiply(T(gc.map((v) => -v)));
    bag.visible = false;
    root.add(bag);
    crewBins[st] = { spot, bag, row, side };
  }

  // ------------------------------------------------------------------ the security search: one spot per zone
  for (const [zone, z] of Object.entries(SEARCH_SPOTS)) {
    const m = hitBox(z.w, z.h, z.d);
    m.position.set(z.x, z.y, z.z);
    m.raycast = () => {}; // (only a glow that says where: the compartments behind it are opened one at a time, by click or hand)
    root.add(m);
    interactable(`search:${zone}`, 'search', zone, m);
  }

  // ------------------------------------------------------------------ "fasten seatbelt" signs, hanging from the ceiling
  const signGlow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: '#77797c' });
  const signs = SIGNS.map((sg) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, H, sg.z);
    if (sg.facing < 0) pivot.rotation.y = Math.PI;
    pivot.add(lib.mesh('seatbelt-sign', { glowMat: signGlow }));
    root.add(pivot);
    return { pivot, plane: null };
  });

  // ------------------------------------------------------------------ EXIT signs over the aisle: between each door pair
  // and at the overwing exits (lit; on in every phase). The doors keep their own green arrow boards.
  for (const z of [-4.05, STATION.L2.door.z]) stat.add('exit-sign', matrixAt(0, H, z));
  stat.add('exit-sign', matrixAt(0, 2.28, EXIT_HATCH.z - 0.3));

  // ------------------------------------------------------------------ the static models, merged
  for (const m of stat.build()) root.add(m);
  for (const m of statShell.build()) { root.add(m); if (m.material === MAT.shell) shell.push(m); }

  // ------------------------------------------------------------------ light: calm and even, no shadows
  // (the cartoon look wants a stronger key light: it is the one that makes the two steps)
  root.add(new THREE.HemisphereLight('#fffaf0', '#aaa397', MAT.toon ? 1.5 : 2.3));
  const sun = new THREE.DirectionalLight('#fff4e6', MAT.toon ? 2.0 : 0.75);
  sun.position.set(1.2, 4, 2.5);
  root.add(sun);

  const addItem = (id, kind, target, mesh, extra) => { root.add(mesh); return interactable(id, kind, target, mesh, extra); };
  const removeItem = (id) => { const it = items.get(id); if (!it) return; it.mesh.removeFromParent(); items.delete(id); };

  const seeThrough = (on) => {
    for (const m of new Set(shell)) {
      m.material.userData.t0 ??= m.material.transparent;
      m.material.transparent = on || m.material.userData.t0;
      m.material.opacity = on ? 0.3 : 1;
      m.material.depthWrite = !on;
      m.material.needsUpdate = true;
    }
  };

  // ------------------------------------------------------------------ what view.js asks of the model look
  const COL = { red: new THREE.Color(PALETTE.red), green: new THREE.Color(PALETTE.green), amber: new THREE.Color(PALETTE.amber), dim: new THREE.Color('#9aa3ad') };
  const look = {
    /** A door from the world: lamp, lever, leaf, slide. */
    drawDoor(id, dd) {
      const door = doors[id];
      door.lamp?.material.color.copy(dd.armed ? COL.red : COL.green);
      door.targetLever = dd.armed ? door.leverArmed : 0;
      door.targetOpen = door.baseYaw + (dd.open ? door.openBy : 0);
      if (dd.slide && !door.slide.visible) { door.slide.visible = true; door.slideT = 0; door.inflate(0); }
      if (!dd.slide) door.slide.visible = false;
    },
    /** The rack: a green tick or a red cross tag hangs under each checked item. */
    drawRack(station, equipment) {
      KIT[station].forEach((kind, i) => {
        const s = equipment?.[`${station}:${kind}`];
        tags.set(`item:${station}:${kind}`, s?.checked ? (s.defect ? 'bad' : 'ok') : null, itemTagM(station, i));
      });
    },
    /** The demo: a tick beside each prop already shown. */
    drawDemo(done) { DEMO_ORDER.forEach((id, i) => tags.set(`demo:${id}`, done.includes(id) ? 'ok' : null, demoTagM(i))); },
    /** The galley latch and the lavatory sign, from world.secure. */
    setSecure(sec) {
      latch.material.color.set(sec ? (sec.galley ? PALETTE.green : PALETTE.amber) : PALETTE.metal);
      if (!latch.userData.held) latch.rotation.z = sec?.galley ? Math.PI / 2 : 0; // turned a quarter: the carts are locked (a hand turns it: hands.js)
      tags.set('galley', sec?.galley ? 'ok' : null, matrixAt(GALLEY.latch.x + 0.1, GALLEY.latch.y - 0.03, GALLEY.latch.z + 0.04));
      if (lavSign) lavSign.material.color.copy(sec ? (sec.lav ? COL.green : COL.amber) : COL.dim);
    },
    /** The seatbelt signs lit (turbulence) or dark. */
    setSigns(on) { signGlow.color.set(on ? '#ffbf47' : '#77797c'); },

    /**
     * A cabin fault's look, and the mesh you reach (fault.kind decides). p: faultAt(fault).
     * A part an instance draws (a reclined back, a tray down, a shade, an open bin door) becomes a mesh of its own
     * while it is wrong, so it glows with the same wide outline as everything else. (A see-through box around it
     * read as a cube floating in the cabin.)
     */
    faultMesh(f, p) {
      const s = seatAt(f.seat);
      const side = s?.x == null ? -1 : Math.sign(s.x);
      const key = { seatback: `back:${f.seat}`, tray: s && `tray:${p.row}${s.letter}`, shade: s && `shade:${s.row}:${side}`, bin: s && `bin:${s.row}:-1` }[f.kind];
      if (key) { faultParts.set(f.id, key); parts.drop(key); }
      const part = (id, M) => { // that model, where its instance was (centred, so a hand reaches its middle)
        const m = lib.mesh(id, { own: true, centred: true });
        const c = m.userData.centre;
        M.clone().multiply(T([c.x, c.y, c.z])).decompose(m.position, m.quaternion, m.scale);
        return m;
      };
      switch (f.kind) {
        case 'seatback': seats.recline(f.seat, true); return part('seat-back', seats.own('back', f.seat, true));
        case 'tray': { const id = `${p.row}${s.letter}`; seats.tray(id, true); return part('seat-tray', seats.own('tray', id, true)); }
        case 'shade': binsApi.shade(s.row, side, 1, true); return part('window-shade', shadeM(s.row, side)); // (its instance hides while the mesh draws it)
        case 'bin': binsApi.open(s.row, -1, true, true); return part('bin-door', binDoorM(s.row, -1, true));
        case 'belt': return lib.put(lib.mesh('belt-open', { own: true }), p, SEAT_YAW);
        case 'device': return own('laptop', { x: p.x, y: p.y - 0.1, z: p.z }, SEAT_YAW);
        default: return own('aisle-bag', { x: p.x, y: 0, z: p.z }, side < 0 ? Math.PI / 2 : -Math.PI / 2);
      }
    },
    /**
     * How a hand puts a cabin fault right (hands.js), for the mesh faultMesh made:
     *   { mode: 'path', pose(u) } the part moves on its hinge or slide: pose(u) is its matrix in the cabin, u 0 = as the
     *     fault left it, 1 = put right (seat back upright, tray stowed, bin door shut, shade up);
     *   { mode: 'carry', done(p) } take it away: let go where done(p) says (p in the cabin) and it is stowed;
     *   { mode: 'join' } the two belt ends, one in each hand, brought together.
     */
    faultMotion(f) {
      const s = seatAt(f.seat), p = faultAt(f);
      if (!s || !p) return null;
      const side = s.x == null ? -1 : Math.sign(s.x);
      const centred = (id) => { const c = lib.info(id).bounds; return T([(c.min[0] + c.max[0]) / 2, (c.min[1] + c.max[1]) / 2, (c.min[2] + c.max[2]) / 2]); };
      switch (f.kind) {
        case 'seatback': { // push it upright: it turns about its hinge at the seat
          const H = seatM(f.seat).multiply(T(SOCKET.seatBase.back)), C = centred('seat-back');
          return { mode: 'path', pose: (u) => { riders(`back:${f.seat}`, 1 - u); return H.clone().multiply(RX(RECLINE * (1 - u))).multiply(C); } };
        }
        case 'tray': { // fold it up against the seat back ahead, about its hinge
          const id = `${p.row}${s.letter}`, H = backM(id).multiply(T(SOCKET.seatBack.tray)), C = centred('seat-tray');
          return { mode: 'path', pose: (u) => H.clone().multiply(RX(TRAY_DOWN * (1 - u))).multiply(C) };
        }
        case 'bin': { // swing the door down shut
          const H = binM(s.row, -1).multiply(T(SOCKET.bin.door)), C = centred('bin-door');
          return { mode: 'path', pose: (u) => { riders(`bin:${s.row}:-1`, 1 - u); return H.clone().multiply(RX(BIN_OPEN * (1 - u))).multiply(C); } };
        }
        case 'shade': { // slide it up into the wall above the window
          const b = lib.info('window-shade').bounds, h = b.max[1] - b.min[1], C = centred('window-shade');
          return { mode: 'path', pose: (u) => shadeM(s.row, side).multiply(T([0, h * 0.95 * u, 0])).multiply(C) };
        }
        case 'bag': return { mode: 'carry', done: (q) => q.y > BINS.y0 - 0.2 && Math.abs(q.x) > 0.7 }; // up into a bin
        case 'device': return { mode: 'carry', done: (q) => q.y < 0.45 }; // down under the seat ahead
        case 'belt': return { mode: 'join' };
        default: return null;
      }
    },
    /** Put back what a fixed fault changed. */
    faultUndo(f) {
      faultParts.delete(f.id);
      const s = seatAt(f.seat);
      if (!s) return;
      if (f.kind === 'seatback') { seats.own('back', f.seat, false); seats.recline(f.seat, false); }
      if (f.kind === 'tray') { const id = `${s.row > 1 ? s.row - 1 : s.row}${s.letter}`; seats.own('tray', id, false); seats.tray(id, false); }
      if (f.kind === 'shade') binsApi.shade(s.row, Math.sign(s.x), 0);
      if (f.kind === 'bin') binsApi.open(s.row, -1, false);
    },
    /** The battery fire: the device on the lap, its flame, the containment bag, the passenger beside it. */
    fireMeshes(p, neighbour) {
      const device = own('fire-device', { x: p.x, y: p.y - 0.015, z: p.z }, SEAT_YAW);
      const flame = lib.mesh('flame');
      flame.position.y = 0.02;
      const bag = lib.mesh('containment-bag', { centred: true });
      bag.position.y = 0.1;
      device.add(flame, bag);
      const at = sitAt(neighbour) ?? { x: SEAT_X.B, z: p.z };
      const pax = own(paxLook(neighbour ?? 'fire'), { x: at.x, y: 0, z: at.z }, SEAT_YAW);
      return { device, flame, bag, pax };
    },
    /** The device's colour for a fire state (the model keeps its own colours: this tints them). */
    fireTint: (state) => (state === 'out' ? '#b07a62' : state === 'cooled' ? '#a9c6de' : '#ffffff'),

    // ---- people (people.js asks these)
    people: createPeopleDraw(lib, root, (row, side) => { // (the middle of a bin, inside: where a carry-on ends up)
      const b = lib.info('bin-module').bounds, c = b.min.map((v, i) => (v + b.max[i]) / 2);
      return new THREE.Vector3(c[0], b.min[1] + 0.14, c[2]).applyMatrix4(binM(row, side)).toArray();
    }),
  };

  // ------------------------------------------------------------------ cabin parts any time: every seat back, tray table,
  // bin door and window shade moves by hand (hands.js) whether it is a task or not, and stays where it is left.
  // Keys: "back:3C", "tray:3C" (the tray on 3C's back), "bin:3:-1", "shade:3:1" (row:side), "oven:F:1"... Shared: where
  // a part is left goes to the room (onMove -> a 'part' intent, world.parts); one in another player's hand follows it
  // live (follow, from their pose stream); every change on this screen is eased, never a jump (live).
  const faultParts = new Map(); // fault id -> the part it holds (a fault's part moves by the fault's rules)
  const PART = {
    back: { model: 'seat-back', u: (k) => backU.get(k) ?? 0, raw: (k, u) => backM(k, u) },
    tray: { model: 'seat-tray', u: (k) => trayU.get(k) ?? 0, raw: (k, u) => trayM(k, u) },
    bin: { model: 'bin-door', u: (k) => binU.get(k) ?? 0, raw: (k, u) => { const [r, sd] = k.split(':').map(Number); return binDoorM(r, sd, u); } },
    shade: { model: 'window-shade', u: (k) => shadeU.get(k) ?? 0, raw: (k, u) => { const [r, sd] = k.split(':').map(Number); return shadeAt(r, sd, u); } },
    ...Object.fromEntries(Object.entries(GAL_MODEL).map(([kind, model]) => [kind, { model, u: (k) => galU.get(`${kind}:${k}`) ?? 0, raw: (k, u) => galM(kind, k, u) }])),
  };
  const split = (key) => { const i = key.indexOf(':'); return [key.slice(0, i), key.slice(i + 1)]; };
  /**
   * What rides on a part, put where the part is NOW (u of the way), every frame the part moves: the "3 ABC" label on
   * a bin door, the tray table on a seat back. A part that moves is drawn by a mesh of its own while the things on it
   * stay instances, so before this they sat still and jumped when it stopped (Mond 2026-11-24: "it warps when the
   * animation ends, make it realtime").
   */
  const riders = (key, u) => {
    const [kind, k] = split(key);
    if (kind === 'bin') { const [r, sd] = k.split(':').map(Number); rowLabels.userData.follow(r, sd, binDoorM(r, sd, u)); }
    else if (kind === 'back' && seatIndex.has(k) && !ownTray.has(k)) {
      seatTray.setMatrixAt(seatIndex.get(k), backM(k, u).multiply(T(SOCKET.seatBack.tray)).multiply(RX(TRAY_DOWN * (trayU.get(k) ?? 0))));
      seatTray.instanceMatrix.needsUpdate = true;
    }
  };
  const centreOf = (model) => { const b = lib.info(model).bounds; return [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2]; };
  // where a hand takes each part (model frame): the top of a seat back, a tray's middle, a bin door's latch, a shade's pull
  const GRIP = {
    back: () => { const b = lib.info('seat-back').bounds; return [0, b.max[1] - 0.05, (b.min[2] + b.max[2]) / 2]; },
    tray: () => centreOf('seat-tray'),
    bin: () => lib.sockets('bin-door').latch ?? [0, -0.3, 0.045],
    shade: () => lib.sockets('window-shade').pull ?? [0, -0.32, 0.03],
    oven: () => lib.sockets('galley-oven-door').handle,
    drawer: () => lib.sockets('galley-drawer').pull,
    locker: () => lib.sockets('galley-locker-door').latch,
  };
  const gripAt = {};
  const allParts = [];
  for (const id of seatIds) allParts.push(`back:${id}`, `tray:${id}`);
  for (let row = 1; row <= ROWS; row++) for (const side of [-1, 1]) allParts.push(`bin:${row}:${side}`, `shade:${row}:${side}`);
  allParts.push(...galKeys);
  const owned = new Map(); // part key -> the mesh that draws it while a hand has it
  const setPart = (key, u, own) => {
    const [kind, k] = split(key);
    if (kind === 'back') { backU.set(k, u); seats.own('back', k, own); }
    else if (kind === 'tray') { trayU.set(k, u); seats.own('tray', k, own); }
    else if (kind === 'bin') { const [r, sd] = k.split(':').map(Number); binsApi.open(r, sd, u, own); }
    else if (GAL_MODEL[kind]) { galU.set(key, u); if (own) galOwn.add(key); else galOwn.delete(key); rebuildGalley(k.split(':')[0]); }
    else { const [r, sd] = k.split(':').map(Number); binsApi.shade(r, sd, u, own); }
  };
  const busy = (key) => [...faultParts.values()].includes(key);
  // a part moving by itself on this screen: { u, to, mesh, pose, theirs (ms when their hand last moved it) | 0 }
  const live = new Map();
  const pending = new Map(); // key -> { u, at }: left here, the room has not said so yet (do not move it back)
  let roomParts = {}; // the room's last word on where parts are
  /** Draw a part by a mesh of its own (a hand has it, or it is moving), at u. */
  const ownMesh = (key, u0) => {
    const [kind, k] = split(key), P = PART[kind];
    const c = centreOf(P.model);
    const mesh = lib.mesh(P.model, { own: true, centred: true });
    const pose = (u) => { riders(key, u); return P.raw(k, u).multiply(T(c)); };
    pose(u0).decompose(mesh.position, mesh.quaternion, mesh.scale);
    setPart(key, u0, true);
    owned.set(key, mesh);
    return { mesh, pose };
  };
  const stopLive = (key) => {
    const l = live.get(key);
    if (!l) return;
    live.delete(key);
    l.mesh.removeFromParent();
    owned.delete(key);
    setPart(key, l.to, false);
  };
  const startLive = (key, to, theirs) => {
    let l = live.get(key);
    if (!l) {
      if (owned.has(key) || busy(key)) return null; // (in my own hand, or a fault's: not moved from outside)
      const [kind, k] = split(key);
      const u = PART[kind].u(k);
      l = { u, to, theirs: 0, ...ownMesh(key, u) };
      root.add(l.mesh);
      live.set(key, l);
    }
    l.to = to;
    if (theirs) l.theirs = performance.now();
    return l;
  };
  const parts = {
    /** The free part whose grip point is nearest p (world = cabin frame), within reach, or null. */
    near(p, reach = 0.15) {
      let best = null, bd = reach;
      const q = new THREE.Vector3();
      for (const key of allParts) {
        if (owned.has(key) || busy(key)) continue;
        const [kind, k] = split(key), P = PART[kind];
        q.fromArray(gripAt[kind] ??= GRIP[kind]()).applyMatrix4(P.raw(k, P.u(k)));
        if (kind === 'shade' && P.u(k) < 0.05) q.y -= 0.03; // a shade that is up: its pull at the top of the window
        const d = q.distanceTo(p);
        if (d < bd) { bd = d; best = key; }
      }
      return best;
    },
    /** A hand takes a part: it is drawn by a mesh of its own. { mesh, motion: { mode: 'path', pose(u), u0 } } */
    take(key) {
      const [kind, k] = split(key);
      const { mesh, pose } = ownMesh(key, PART[kind].u(k));
      return { mesh, motion: { mode: 'path', pose, u0: PART[kind].u(k), free: true } };
    },
    /** Let go: it stays where the hand left it (near an end: at that end), drawn by its instance again. Told to the room. */
    leave(key, u) {
      if (!owned.has(key)) return;
      owned.delete(key);
      const end = u < 0.06 ? 0 : u > 0.94 ? 1 : u;
      setPart(key, end, false);
      pending.set(key, { u: end, at: performance.now() });
      parts.onMove?.(key, end);
    },
    /** Told by the screen: a 'part' intent to send (key, u). */
    onMove: null,
    /** Another player's hand has this part at u right now (their pose stream). */
    follow(key, u) { if (PART[split(key)[0]] && Number.isFinite(u)) startLive(key, Math.max(0, Math.min(1, u)), true); },
    /** Ease a part to u on this screen (no one's hand on it). */
    drive(key, u) { startLive(key, u, false); },
    /** From the room: where every part was left ({ key: u }, missing = home). */
    sync(map = {}) {
      roomParts = map;
      const now = performance.now();
      for (const key of allParts) {
        const to = map[key] ?? 0;
        const p = pending.get(key);
        if (p) { if (Math.abs(p.u - to) < 0.002 || now - p.at > 3000) pending.delete(key); else continue; } // (wait for the room to agree)
        const l = live.get(key);
        if (l) { if (!l.theirs) l.to = to; continue; }
        if (owned.has(key) || busy(key)) continue;
        if (Math.abs(parts.u(key) - to) > 0.002) startLive(key, to, false);
      }
    },
    /** Every frame: move the parts that move by themselves. */
    tick(dt) {
      const now = performance.now();
      for (const [key, l] of live) {
        if (l.theirs && now - l.theirs > 400) { l.theirs = 0; l.to = roomParts[key] ?? 0; } // their hand let go: it eases to where the room says
        const d = l.to - l.u;
        if (l.theirs) l.u += d * (1 - Math.exp(-16 * dt)); // a hand: follow it closely
        else { // by itself: ease in, at least a little speed so it arrives
          let step = d * (1 - Math.exp(-9 * dt));
          if (Math.abs(step) < dt * 0.35) step = Math.sign(d) * Math.min(Math.abs(d), dt * 0.35);
          l.u += step;
        }
        l.pose(l.u).decompose(l.mesh.position, l.mesh.quaternion, l.mesh.scale);
        if (!l.theirs && Math.abs(l.to - l.u) < 0.002) stopLive(key);
      }
    },
    /** A part let go when a fault or a new flight takes it over: back to its instance. */
    drop(key) { if (live.has(key)) { stopLive(key); return; } const m = owned.get(key); if (m) { m.removeFromParent(); owned.delete(key); } },
    /** Where a hand takes a part when it is u of the way (cabin frame, [x, y, z]), for tests. */
    grip(key, u) {
      const [kind, k] = split(key), P = PART[kind];
      return new THREE.Vector3().fromArray(gripAt[kind] ??= GRIP[kind]()).applyMatrix4(P.raw(k, u ?? P.u(k))).toArray();
    },
    /** Where each part is (0 to 1; a moving one: where it is going). */
    u: (key) => { const l = live.get(key); if (l) return l.to; const [kind, k] = split(key); return PART[kind]?.u(k) ?? null; },
    /** For tests: is it moving by itself (eased, or in someone else's hand)? */
    moving: (key) => (live.has(key) ? (live.get(key).theirs ? 'theirs' : 'easing') : null),
    /** Every part back to normal (a new flight). */
    reset() {
      for (const key of [...live.keys()]) { live.get(key).to = 0; stopLive(key); }
      pending.clear();
      roomParts = {};
      for (const key of allParts) if (!busy(key)) { parts.drop(key); setPart(key, 0, false); }
    },
    /** PC: a click on a seat back, tray, bin door or window (the ray in the cabin frame): flip it. Returns its key. */
    click(ray, far = 2.5) {
      const rc = new THREE.Raycaster(ray.origin, ray.dir, 0, far);
      const moving = [...live.entries()].filter(([, l]) => !l.theirs);
      const hit = rc.intersectObjects([seatBack, seatTray, binDoors, shades, walls, exitWalls, ...galMeshes.F, ...galMeshes.A, ...moving.map(([, l]) => l.mesh)], false)[0];
      if (!hit) return null;
      let key = moving.find(([, l]) => l.mesh === hit.object)?.[0] ?? null; // (one swinging by itself: turn it round)
      if (key) { /* found */ } else if (hit.object.userData.galley) { // the nearest oven door, drawer or locker door of that galley
        let bd = 0.3;
        for (const k2 of galKeys) {
          if (k2.split(':')[1] !== hit.object.userData.galley) continue;
          const d = new THREE.Vector3().fromArray(parts.grip(k2)).distanceTo(hit.point);
          if (d < bd) { bd = d; key = k2; }
        }
        if (!key) return null;
      } else if (hit.instanceId == null) return null;
      else if (hit.object === seatBack) key = `back:${seatIds[hit.instanceId]}`;
      else if (hit.object === seatTray) key = `tray:${seatIds[hit.instanceId]}`;
      else if (hit.object === binDoors) key = `bin:${Math.floor(hit.instanceId / 2) + 1}:${hit.instanceId % 2 ? 1 : -1}`;
      else if (hit.object === shades) key = `shade:${Math.floor(hit.instanceId / 2) + 1}:${hit.instanceId % 2 ? 1 : -1}`;
      else { // a wall: its window (by the window's height, on that row)
        const side = hit.point.x < 0 ? -1 : 1, row = Math.round((hit.point.z + 2.8) / 0.8) + 1;
        if (row < 1 || row > ROWS || Math.abs(hit.point.y - SOCKET.wall.window[1]) > 0.25) return null;
        key = `shade:${row}:${side}`;
      }
      const l = live.get(key);
      if ((owned.has(key) && !(l && !l.theirs)) || busy(key)) return null; // (in a hand, mine or theirs: not now; swinging by itself: turn it round)
      const to = parts.u(key) > 0.5 ? 0 : 1;
      startLive(key, to, false); // (it swings over, as a hand would)
      pending.set(key, { u: to, at: performance.now() });
      parts.onMove?.(key, to);
      return key;
    },
  };

  return {
    parts,
    /** Fixtures: fx(id) plays a tap / flush / brew used by someone else; set fx.onUse to hear mine. */
    fixtures: { play: (id) => FX[id]?.(), set onUse(fn) { fxHooks.onFx = fn; } },
    look: 'model', lib, root, items, shell, seeThrough, doors, jumpseats, racks, crewMarkers, seats, bins: binsApi, tags,
    galley, service, demoBoard: null, latch, lavHandle, lavDoor, lavFx: { D: lavD.fx, E: lavE.fx }, lavDoors: { D: lavDoor, E: lavE.door }, addItem, removeItem, seatIndex, cart, handover, crewBins, signs, models: look,
  };
}

/** Passengers: one instanced mesh per look, and single meshes for the ones you can reach. */
function createPeopleDraw(lib, root, binPoint) {
  // the passengers' carry-on bags while they walk on and put them away (Mond 2026-11-25: "lots of variety"): one
  // instanced mesh per kind of bag (bags.js: built in code; the small case is the aisle-bag model), each instance in
  // its own colour and size
  const BAG_CAP = 40; // (of one kind at once: the queue down the aisle, and every bag already put away)
  const carry = new Map([['case', lib.instanced('aisle-bag', BAG_CAP)]]);
  for (const [kind, g] of Object.entries(bagGeometries())) carry.set(kind, lib.instancedGeometry(g, BAG_CAP, `bag-${kind}`));
  for (const im of carry.values()) { im.count = 0; im.visible = false; im.setColorAt(0, new THREE.Color(1, 1, 1)); root.add(im); }
  const cm = new THREE.Matrix4(), cc = new THREE.Color();
  const CAP = { 'passenger-child-seated': 4, [CHILD_STAND]: 4, ...Object.fromEntries(STAND_LOOKS.map((id) => [id, 8])) }; // (boarding: a queue in the aisle)
  const looks = [...PAX_LOOKS, 'passenger-child-seated', ...STAND_LOOKS, CHILD_STAND];
  const ims = new Map(looks.map((id) => [id, lib.instanced(id, CAP[id] ?? 40)]));
  const staffIm = lib.instanced(STAFF_BODY, 1); // the ground staff (staff.js): one of them
  if (staffIm) { staffIm.geometry = hiVis(staffIm.geometry.clone()); ims.set(STAFF_LOOK, staffIm); }
  for (const im of ims.values()) { im.count = 0; im.visible = false; root.add(im); }
  // the standing ones walk on: each instance has its walk (pax-life.js paxWalk: cycle, walking, sitting down, their own number)
  for (const id of [...STAND_LOOKS, CHILD_STAND, STAFF_LOOK]) {
    const im = ims.get(id);
    if (!im) continue;
    const g = im.geometry.clone();
    g.setAttribute('paxWalk', new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count * 4), 4));
    // ...and putting their bag away (stow.js: the arms, the lean, the squat; all zero: the walk's own arms)
    g.setAttribute('paxStow', new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count * 4), 4));
    g.setAttribute('paxStow2', new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count * 4), 4));
    im.geometry = g;
    if (im.userData.outline) im.userData.outline.geometry = g;
  }
  // ...and the seated ones settle in after they sit down (pax-life.js: paxWalk x when they sat, on the shader's clock; y 1)
  const SEATED = new Set([...PAX_LOOKS, 'passenger-child-seated']);
  for (const id of SEATED) {
    const im = ims.get(id);
    if (!im) continue;
    const g = im.geometry.clone();
    g.setAttribute('paxWalk', new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count * 4), 4));
    im.geometry = g;
    if (im.userData.outline) im.userData.outline.geometry = g;
  }
  let n = new Map();
  const m4 = new THREE.Matrix4(), hm = new THREE.Matrix4(), hv = new THREE.Vector3(), hq = new THREE.Quaternion(), he = new THREE.Euler();
  // one standing still (not walking on): a number from where they stand, which does not change while they stand there
  const standSeed = (x, z) => { const s = Math.sin(Math.round(x * 10) * 12.9898 + Math.round(z * 10) * 78.233) * 43758.5453; return 0.05 + 0.9 * (s - Math.floor(s)); };
  return {
    binPoint,
    /** The carry-ons drawn now: [{ kind, x, y, z, yaw, pitch, scale, tint, handle }] (cabin frame, the bag's own origin: bags.js). */
    bags(list) {
      const count = new Map();
      const put = (kind, b, tint) => {
        const im = carry.get(kind), i = count.get(kind) ?? 0;
        if (!im || i >= BAG_CAP) return;
        im.setMatrixAt(i, matrixAt(b.x, b.y, b.z, b.yaw, b.pitch ?? 0, b.scale ?? 1, cm, b.roll ?? 0));
        im.setColorAt(i, cc.set(tint));
        count.set(kind, i + 1);
      };
      for (const b of list) {
        put(b.kind, b, b.tint ?? '#ffffff');
        if (b.kind === 'trolley' && b.handle !== false) { // (pushed down before it goes up into the bin)
          if (!b.ext) put('handle', b, '#ffffff');
          else { const u = hv.set(0, b.ext * (b.scale ?? 1), 0).applyEuler(he.set(b.pitch ?? 0, b.yaw, b.roll ?? 0, 'YXZ')); put('handle', { ...b, x: b.x + u.x, y: b.y + u.y, z: b.z + u.z }, '#ffffff'); } // (let down in its tubes to the hand: bags.js bagInHand)
        }
      }
      for (const [kind, im] of carry) {
        im.count = count.get(kind) ?? 0; im.visible = im.count > 0; im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }
    },
    bagInfo: () => Object.fromEntries([...carry].map(([k, im]) => [k, im.visible ? im.count : 0])),
    begin() { n = new Map(); },
    add(look, fig) {
      const im = ims.get(look), i = n.get(look) ?? 0;
      if (!im || i >= im.instanceMatrix.count) return;
      const kid = look === CHILD_STAND, k = kid ? CHILD_K : 1, w = fig.walk;
      im.setMatrixAt(i, matrixAt(fig.x, (fig.y ?? 0) + (kid ? CHILD_LIFT * (w?.sit ?? 0) : 0), fig.z, fig.yaw ?? SEAT_YAW, fig.pitch ?? 0, k, m4, fig.roll ?? 0)); // (a passenger walking on: their own way)
      if (SEATED.has(look)) im.geometry.attributes.paxWalk.setXYZW(i, fig.satAge != null ? PAX_U.paxTime.value - fig.satAge : 0, fig.satAge != null ? 1 : 0, 0, 0); // (sat down satAge s ago: settling in)
      else im.geometry.attributes.paxWalk?.setXYZW(i, packWalk((w?.u ?? 0) / k, w?.t), // (the cycle, and the clock their pose runs on: pax-life.js)
         w?.amt ?? 0, w?.sit ?? 0, w ? (w.bag ? -w.seed : w.seed) : 1 + standSeed(fig.x, fig.z)); // (standing still: 1 + their number, the pass held up; below zero: a bag in the right hand)
      const st = fig.stow, A = im.geometry.attributes;
      if (A.paxStow) {
        if (st?.ka > 0) { A.paxStow.setXYZW(i, st.arms[0], st.arms[1], st.arms[2], st.arms[3]); A.paxStow2.setXYZW(i, st.ka, st.lean, st.squat, st.inward); }
        else { A.paxStow.setXYZW(i, w?.idle ?? 0, 0, 0, 0); A.paxStow2.setXYZW(i, 0, 0, 0, 0); } // (not stowing: x is how much they are waiting in the queue)
      }
      n.set(look, i + 1);
      return { look, i };
    },
    /**
     * Where a standing passenger's hand is drawn (Mond 2026-11-25: "the hands do not really hold the bags"): the shader's
     * own sums (pax-life.js posePoint) on their rig, then their instance's matrix, as add() makes it. side: -1 right,
     * +1 left, 0 a point of the body (at: where, at rest: a shoulder bag's strap, the top of a backpack); at: a point of
     * that hand at rest (default the middle of the hand). Returns { p: [x, y, z] (cabin), R: the turn there (columns, in
     * the cabin), k } or null (no rig).
     */
    handOf(look, fig, side = -1, at = null) {
      const im = ims.get(look), rig = im?.geometry.userData.paxJoints;
      if (!rig?.hips || (side !== 0 && !rig[side])) return null;
      const kid = look === CHILD_STAND, k = kid ? CHILD_K : 1, w = fig.walk;
      const inst = paxInstance(w, fig.stow, k, standSeed(fig.x, fig.z));
      const { p, R } = posePoint(rig, inst, side === 0 ? { body: at } : { arm: side, at: at ?? rig[side].C }, { turb: PAX_U.paxTurb.value, jolt: PAX_U.paxJolt.value });
      matrixAt(fig.x, (fig.y ?? 0) + (kid ? CHILD_LIFT * (w?.sit ?? 0) : 0), fig.z, fig.yaw ?? SEAT_YAW, fig.pitch ?? 0, k, hm, fig.roll ?? 0);
      const out = hv.fromArray(p).applyMatrix4(hm);
      hq.setFromRotationMatrix(hm);
      return { p: [out.x, out.y, out.z], R: R.map((c) => hv.fromArray(c).applyQuaternion(hq).toArray()), k };
    },
    /**
     * A check, not a placement: the middle of a drawn passenger's hand from what was sent to the GPU (their instance's
     * buffers and matrix, the hand's own vertices through the shader's sums, pax-life.js walkerVertex). [x, y, z] or null.
     */
    handDrawn(look, i, side = -1) {
      const im = ims.get(look), A = im?.geometry.attributes, rig = im?.geometry.userData.paxJoints;
      if (!rig?.[side] || i >= im.count) return null;
      const at = (a) => [a.getX(i), a.getY(i), a.getZ(i), a.getW(i)];
      const inst = { w: at(A.paxWalk), s: at(A.paxStow), s2: at(A.paxStow2) }, U = { turb: PAX_U.paxTurb.value, jolt: PAX_U.paxJolt.value };
      const sum = [0, 0, 0];
      let n = 0;
      for (const vi of rig[side].hand) { const q = walkerVertex(A, vi, inst, U); if (!q) continue; sum[0] += q[0]; sum[1] += q[1]; sum[2] += q[2]; n++; }
      if (!n) return null;
      im.getMatrixAt(i, hm);
      const p = hv.set(sum[0] / n, sum[1] / n, sum[2] / n).applyMatrix4(hm);
      return [p.x, p.y, p.z];
    },
    /** A point of a drawn bag (its own frame, before its scale) in the cabin: as bags() draws it. */
    bagPoint(b, local) {
      matrixAt(b.x, b.y, b.z, b.yaw, b.pitch ?? 0, b.scale ?? 1, hm, b.roll ?? 0);
      const p = hv.fromArray(local).applyMatrix4(hm);
      return [p.x, p.y, p.z];
    },
    /** A standing look's arms at rest: { 1: { S, E, G }, [-1]: ... } (pax-life.js), for stow.js to put a bag in the hands. */
    joints: (look) => ims.get(look)?.geometry.userData.paxJoints ?? null,
    /** A look's instanced mesh (debug/gpugrip.js reads its hands back from the GPU). */
    mesh: (look) => ims.get(look) ?? null,
    end() {
      for (const [id, im] of ims) {
        im.count = n.get(id) ?? 0; im.visible = im.count > 0; im.instanceMatrix.needsUpdate = true;
        if (im.geometry.attributes.paxWalk) im.geometry.attributes.paxWalk.needsUpdate = true;
        if (im.geometry.attributes.paxStow) { im.geometry.attributes.paxStow.needsUpdate = true; im.geometry.attributes.paxStow2.needsUpdate = true; }
      }
    },
    /** A passenger you can reach: their own mesh (it glows on its own). */
    bodyMesh(look, fig) {
      const m = lib.put(lib.mesh(look, { own: true, centred: true }), { x: fig.x, y: 0, z: fig.z }, SEAT_YAW);
      if (look === CHILD_STAND) m.scale.multiplyScalar(CHILD_K);
      if (!SEATED.has(look)) { // standing still: an arm pose of their own (paxStow: handing over the boarding pass, people.js offer)
        const g = m.geometry.clone(), n = g.attributes.position.count;
        const wk = new Float32Array(n * 4); for (let i = 0; i < n; i++) wk[i * 4 + 3] = 1; // (as with no attribute: standing still, g = 1)
        g.setAttribute('paxWalk', new THREE.BufferAttribute(wk, 4));
        g.setAttribute('paxStow', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
        g.setAttribute('paxStow2', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
        m.geometry = g;
        if (m.userData.outline) m.userData.outline.geometry = g;
      }
      if (SEATED.has(look)) { // settling in as the instanced ones do (one paxWalk per vertex: it is not instanced), or they would jump to their routine as they glow
        const g = m.geometry.clone();
        g.setAttribute('paxWalk', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
        m.geometry = g;
        if (m.userData.outline) m.userData.outline.geometry = g;
      }
      return m;
    },
    /** A seated passenger drawn as their own mesh (bodyMesh): sat down satAge s ago (null: long ago), as add() does it. */
    settleBody(m, satAge) {
      const a = m?.geometry.attributes.paxWalk;
      if (!a || m.isInstancedMesh) return;
      const x = satAge != null ? PAX_U.paxTime.value - satAge : 0, y = satAge != null ? 1 : 0;
      if (Math.abs(a.array[0] - x) < 0.05 && a.array[1] === y) return; // (the two clocks run together: a rewrite only when they part)
      for (let i = 0; i < a.count; i++) a.setXY(i, x, y);
      a.needsUpdate = true;
    },
    /**
     * The boarding pass a passenger holds (read: paler green). Its seat is printed on both faces once it has been read
     * (m.userData.print(seat): the room knows it from then on, session.js onPass).
     */
    passMesh(p, fig, read) {
      const m = lib.mesh('boarding-pass', { own: true });
      m.position.set(p.x, p.y, p.z);
      m.rotation.y = fig.standing ? SEAT_YAW : (fig.x < 0 ? Math.PI / 2 : -Math.PI / 2);
      m.userData.paper = m.material.color.clone(); // (its own colour: people.js greens it once read)
      if (read) m.material.color.set('#bfe3c8');
      // printed all over, both sides (Mond 2026-12-02: "the boarding pass must be readable"): who, the flight, from and
      // to, the gate and boarding time, and the seat, big, in the body and on the stub. Held up 30 cm from the eyes in a
      // headset the seat reads at a glance and the rest when you look (3,000 px a metre: 450 x 270 for the card).
      const W = 0.15, H = 0.09;
      const faces = [1, -1].map((side) => {
        const c = canvasPlane(W, H, { ppm: 3000, lit: true, transparent: false });
        c.mesh.position.set(0, 0, side * 0.0066); // (just off the paper, over the model's own band and stub)
        if (side < 0) c.mesh.rotation.y = Math.PI;
        c.mesh.raycast = () => {};
        m.add(c.mesh);
        return c;
      });
      m.userData.print = (p) => {
        if (!p) { for (const c of faces) c.mesh.visible = false; return; }
        const key = JSON.stringify(p);
        for (const c of faces) {
          c.mesh.visible = true;
          c.draw(key, (ctx, px) => {
            const ink = '#1d232a', dim = '#5d6570', navy = '#2f5586', coral = '#e8674a', paper = '#f6f3ea';
            const L = { size: px(0.0052), color: dim, weight: 700, align: 'left' }, V = (size) => ({ size: px(size), color: ink, weight: 800, align: 'left' });
            const stub = 0.116;
            ctx.fillStyle = paper; ctx.fillRect(0, 0, px(W), px(H));
            ctx.fillStyle = navy; ctx.fillRect(0, 0, px(stub), px(0.019));
            ctx.fillStyle = coral; ctx.fillRect(px(stub), 0, px(W - stub), px(H));
            ctx.strokeStyle = 'rgba(29,35,42,0.35)'; ctx.setLineDash([px(0.002), px(0.0015)]); ctx.lineWidth = px(0.0006);
            ctx.beginPath(); ctx.moveTo(px(stub), 0); ctx.lineTo(px(stub), px(H)); ctx.stroke(); ctx.setLineDash([]);
            text(ctx, 'FORTAL AIRWAYS', px(0.006), px(0.0098), { size: px(0.0058), color: '#ffffff', weight: 800, align: 'left' });
            text(ctx, 'BOARDING PASS', px(stub - 0.005), px(0.0098), { size: px(0.0042), color: '#dfe6f2', weight: 700, align: 'right' });
            text(ctx, 'NAME', px(0.006), px(0.026), L);
            text(ctx, p.name, px(0.006), px(0.0335), V(0.0068));
            text(ctx, 'FROM', px(0.006), px(0.043), L); text(ctx, 'TO', px(0.046), px(0.043), L);
            text(ctx, p.from, px(0.006), px(0.054), V(0.0125)); text(ctx, '>', px(0.036), px(0.054), { ...V(0.009), color: dim });
            text(ctx, p.to, px(0.046), px(0.054), V(0.0125));
            text(ctx, 'SEAT', px(0.081), px(0.043), L);
            text(ctx, p.seat, px(0.081), px(0.056), V(0.0185));
            text(ctx, 'FLIGHT', px(0.006), px(0.069), L); text(ctx, 'GATE', px(0.04), px(0.069), L); text(ctx, 'BOARDING', px(0.066), px(0.069), L);
            text(ctx, p.flight, px(0.006), px(0.0785), V(0.0068)); text(ctx, p.gate, px(0.04), px(0.0785), V(0.0068)); text(ctx, p.time, px(0.066), px(0.0785), V(0.0068));
            const sx = stub + (W - stub) / 2;
            text(ctx, 'SEAT', px(sx), px(0.026), { size: px(0.0055), color: '#fff2ec', weight: 700 });
            text(ctx, p.seat, px(sx), px(0.044), { size: px(0.0165), color: '#ffffff', weight: 800 });
            text(ctx, p.flight, px(sx), px(0.062), { size: px(0.0055), color: '#fff2ec', weight: 700 });
            text(ctx, `${p.from} > ${p.to}`, px(sx), px(0.072), { size: px(0.0055), color: '#fff2ec', weight: 700 });
          });
        }
      };
      m.userData.print(null);
      return m;
    },
    /** A standing passenger's own body (bodyMesh) turned to face yaw, and its arms posed (stow, as stow.js gives them; null: their own). */
    poseStanding(m, look, fig, yaw, stow) {
      lib.put(m, { x: fig.x, y: 0, z: fig.z }, yaw, look === CHILD_STAND ? CHILD_K : 1);
      const inst = paxInstance(null, stow, 1, 0);
      for (const [name, v] of [['paxStow', inst.s], ['paxStow2', inst.s2]]) {
        const a = m.geometry.attributes[name];
        if (!a) return null;
        for (let i = 0; i < a.count; i++) a.setXYZW(i, v[0], v[1], v[2], v[3]);
        a.needsUpdate = true;
      }
      // the left hand (+1, the one that holds the pass), in the cabin: the shader's own sums on their rig
      const rig = ims.get(look)?.geometry.userData.paxJoints;
      if (!rig?.[1]) return null;
      const { p } = posePoint(rig, { ...inst, w: [inst.w[0], inst.w[1], inst.w[2], 1] }, { arm: 1, at: rig[1].C }, { turb: PAX_U.paxTurb.value, jolt: PAX_U.paxJolt.value });
      m.updateMatrixWorld();
      const c = m.userData.centre ?? new THREE.Vector3();
      return m.localToWorld(new THREE.Vector3(p[0] - c.x, p[1] - c.y, p[2] - c.z));
    },
    /** A seated passenger's own body (bodyMesh): the hand of arm s with that arm held out by amt (GIVE_POSE), in the world. */
    seatedGiveHand(m, look, s, amt) {
      const so = lib.sockets(look);
      if (!so?.shoulderL) return null;
      const arm = { shoulder: so.shoulderL, elbow: so.elbowL, wrist: so.wristL };
      const pose = { sp: GIVE_POSE.sp * amt, sy: GIVE_POSE.sy * amt, eb: GIVE_POSE.eb * amt };
      const h = seatedHandAt(arm, s).applyMatrix4(seatedArmPose(arm, s, pose));
      m.updateMatrixWorld();
      const c = m.userData.centre ?? new THREE.Vector3();
      return m.localToWorld(h.sub(c));
    },
    /** An open belt on a lap. */
    beltMesh(p) { return lib.put(lib.mesh('belt-open', { own: true }), p, SEAT_YAW); },
    /** The call light over a ringing seat. */
    callLight(fig) {
      const m = lib.mesh('call-light');
      const c = m.userData.named['call-light'];
      if (c) c.material.color.set(PALETTE.amber);
      m.position.set(fig.x, BINS.y0, fig.z);
      return m;
    },
    /**
     * The big case (bags.js BIG_CASE, Mond 2026-11-25: "make a big luggage, realistic") in its own frame: its own
     * material (tint: its colour; it glows on its own), the pull handle a child (handle.position.y: how far it is let
     * down, ext) and the gate-check tag on its side handle. The ground staff drag it (people.js); I roll it (main.js).
     */
    caseMesh(tint = '#2c3e5e') {
      const g = bigCaseGeometry();
      const mesh = lib.built(g.body, { own: true, name: 'big-case' });
      mesh.material.color.set(tint);
      const handle = lib.built(g.handle, { name: 'big-case:handle' });
      handle.position.y = BIG_CASE.extMin;
      const tag = lib.mesh('bag-tag');
      tag.position.fromArray(BIG_CASE_TAG.at); tag.rotation.y = BIG_CASE_TAG.yaw;
      mesh.add(handle, tag);
      return { mesh, handle, tag };
    },
    /**
     * The oversized bag standing in the aisle (centred: placed by its middle; half: its middle's height off the floor)
     * and its tag: the big case upright on its wheels, its handle in, side on to the aisle (its narrow side across it).
     */
    bagMesh(tint) {
      const g = bigCaseGeometry(), M = new THREE.Matrix4().makeRotationY(Math.PI / 2);
      const body = g.body.applyMatrix4(M), handle = g.handle.translate(0, BIG_CASE.extMin, 0).applyMatrix4(M);
      body.computeBoundingBox(); handle.computeBoundingBox();
      const box = body.boundingBox.clone().union(handle.boundingBox), c = box.getCenter(new THREE.Vector3());
      body.translate(-c.x, -c.y, -c.z); handle.translate(-c.x, -c.y, -c.z);
      const mesh = lib.built(body, { own: true, name: 'big-case' });
      if (tint) mesh.material.color.set(tint);
      const tag = lib.mesh('bag-tag');
      tag.position.fromArray(BIG_CASE_TAG.at).applyMatrix4(M).sub(c); tag.rotation.y = BIG_CASE_TAG.yaw + Math.PI / 2;
      mesh.add(lib.built(handle, { name: 'big-case:handle' }), tag);
      return { mesh, tag, half: c.y - box.min.y };
    },
  };
}
