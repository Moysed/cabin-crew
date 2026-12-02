// Before the flight: the crew room at the gate and the jet bridge to the aircraft (layout.js CREW_ROOM, BRIDGE).
// A scene of its own: the page shows either this or the cabin, with a fade between them (main.js). The jet bridge ends
// at the aircraft's door; walking into it takes you on board (BRIDGE_END).
// The walls, floor and ceiling are plain boxes like the cabin shell; the things in it are models (cabin-crew-assets
// tools/models/briefing.mjs), or boxes in the greybox look. The briefing screen shows the flight of the day from the
// snapshot (world.story, world.briefing); each crew member's question card sits on the table in front of them.
// Interactables: brief:screen (the Purser starts the briefing, then takes the crew to the aircraft) and
// brief:card:<station> (my own safety question). Helpers stand at their spots until the crew leave for the aircraft.
import * as THREE from 'three';
import { BRIDGE, CREW_ROOM, ROOM_SPOT, ROOM_CARD, STATIONS, BRIDGE_STUB as STUB, bridgeCut, BRIDGE_DARK } from './layout.js';
import { PALETTE, canvasPlane, text } from './build.js';
import { HEAD_ON_NECK } from '../crew-avatar.js';
import { crewLook, dressCrew } from '../crew-look.js';
import { MAT, matrixAt, colourBox } from './models.js';
import { t, L, lang } from '../i18n.js';
import { C, BOARD, SANS, drawIcon, drawMark, fontsReady } from '../brand.js';

const WALL = '#e4dfd3', FLOOR = '#5d6670', CARPET = '#46505c', CEIL = '#f3f0e8', NAVY = '#2f5586', CORAL = '#e8674a';
const SCREEN = { w: 1.6, h: 0.9 };

export function createCrewRoom(cabin, lib, parent) {
  const root = new THREE.Group();
  root.name = 'crew-room';
  parent.add(root);
  // its own light (the cabin's is hidden with the cabin): the same calm, even light
  root.add(new THREE.HemisphereLight('#fffaf0', '#aaa397', MAT.toon ? 1.5 : 2.3));
  const sun = new THREE.DirectionalLight('#fff4e6', MAT.toon ? 2.0 : 0.75);
  sun.position.set(-9, 4, -2);
  sun.target.position.set(-10, 0, -4);
  root.add(sun, sun.target);
  const R = CREW_ROOM, B = BRIDGE, dz = R.door.z;
  const shell = lib ? lib.batch(MAT.shell) : null;
  const boxes = []; // greybox: the same boxes as plain meshes
  const add = (w, h, d, x, y, z, color) => {
    if (shell) shell.addGeometry(colourBox(w, h, d, x, y, z, color));
    else boxes.push(colourBox(w, h, d, x, y, z, color));
  };
  const T = 0.08; // wall thickness

  // ------------------------------------------------------------------ the crew room
  const cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2, rw = R.x1 - R.x0, rd = R.z1 - R.z0, H = R.height;
  add(rw + 2 * T, 0.02, rd + 2 * T, cx, -0.01, cz, FLOOR);
  add(rw - 0.6, 0.006, rd - 0.6, cx, 0.003, cz, CARPET);
  add(rw + 2 * T, 0.02, rd + 2 * T, cx, H + 0.01, cz, CEIL);
  add(T, H, rd + 2 * T, R.x0 - T / 2, H / 2, cz, WALL); // the screen wall
  // the -Z wall, with the door out to the terminal (the glass fixed link) between the lockers and the bridge's corner
  const TD = { x: -8.7, w: 1.0, h: 2.1 }, t0 = TD.x - TD.w / 2, t1 = TD.x + TD.w / 2;
  add(t0 - R.x0, H, T, (R.x0 + t0) / 2, H / 2, R.z0 - T / 2, WALL);
  add(R.x1 - t1, H, T, (t1 + R.x1) / 2, H / 2, R.z0 - T / 2, WALL);
  add(TD.w, H - TD.h, T, TD.x, (H + TD.h) / 2, R.z0 - T / 2, WALL);
  add(rw, H, T, cx, H / 2, R.z1 + T / 2, WALL);
  const d0 = dz - R.door.width / 2, d1 = dz + R.door.width / 2; // the doorway into the jet bridge (+X wall)
  add(T, H, d0 - R.z0, R.x1 + T / 2, H / 2, (R.z0 + d0) / 2, WALL);
  add(T, H, R.z1 - d1, R.x1 + T / 2, H / 2, (d1 + R.z1) / 2, WALL);
  add(T, H - R.door.height, R.door.width, R.x1 + T / 2, (H + R.door.height) / 2, dz, WALL);
  // the airline's colours round the room, and light panels in the ceiling
  for (const [w, d, x, z] of [[0.02, rd, R.x0 + 0.01, cz], [t0 - R.x0, 0.02, (R.x0 + t0) / 2, R.z0 + 0.01], [R.x1 - t1, 0.02, (t1 + R.x1) / 2, R.z0 + 0.01], [rw, 0.02, cx, R.z1 - 0.01]]) {
    add(w, 0.12, d, x, 1.0, z, NAVY);
    add(w, 0.03, d, x, 0.925, z, CORAL);
  }
  for (const x of [cx - 1.3, cx + 1.3]) for (const z of [cz - 1.2, cz + 1.2]) add(1.0, 0.02, 0.5, x, H - 0.005, z, '#ffffff');
  // a long window on the +Z wall, onto a sky-blue apron
  add(2.6, 0.9, 0.03, cx + 0.2, 1.55, R.z1 - 0.02, '#a9d3ee');
  add(2.7, 0.06, 0.05, cx + 0.2, 1.08, R.z1 - 0.03, '#b9b2a2');
  add(2.7, 0.06, 0.05, cx + 0.2, 2.03, R.z1 - 0.03, '#b9b2a2');
  // the terminal door: frame, a sign over it; its leaf hangs on the west jamb and swings out into the link (tdLeaf,
  // below). On the link side, a badge reader by the latch jamb and the door's operator over it: it opens for the Captain
  // coming in from the terminal and closes behind him.
  add(TD.w + 0.12, 0.05, 0.06, TD.x, TD.h + 0.025, R.z0 + 0.02, '#b9b2a2');
  for (const s of [-1, 1]) add(0.05, TD.h, 0.06, TD.x + s * (TD.w / 2 + 0.025), TD.h / 2, R.z0 + 0.02, '#b9b2a2');
  add(0.6, 0.11, 0.12, t0 + 0.38, TD.h + 0.1, R.z0 - T - 0.06, '#9aa0a7'); // the operator
  add(0.08, 0.13, 0.03, t1 + 0.16, 1.15, R.z0 - T - 0.015, '#2b2f36'); // the badge reader
  add(0.03, 0.012, 0.006, t1 + 0.16, 1.19, R.z0 - T - 0.032, '#3fbf6a'); // ...its light
  {
    const p = canvasPlane(0.9, 0.2, { ppm: 300 });
    p.mesh.position.set(TD.x, TD.h + 0.2, R.z0 + 0.012);
    root.add(p.mesh);
    const draw = () => p.draw(lang, (ctx, px) => {
      ctx.fillStyle = NAVY; ctx.fillRect(0, 0, px(0.9), px(0.2));
      ctx.fillStyle = '#ffffff'; ctx.font = `600 ${px(0.075)}px ${SANS}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      ctx.fillText(lang === 'th' ? 'อาคารผู้โดยสาร' : 'Terminal', px(0.45), px(0.1));
    });
    draw();
    fontsReady.then(() => { p.draw(null, () => {}); draw(); });
  }
  // a sign over the doorway (a green arrow toward the aircraft) and a door frame
  add(0.04, 0.05, R.door.width + 0.12, R.x1 - 0.02, R.door.height + 0.025, dz, '#b9b2a2');
  for (const s of [-1, 1]) add(0.06, R.door.height, 0.05, R.x1 - 0.02, R.door.height / 2, dz + s * (R.door.width / 2 + 0.025), '#b9b2a2');

  // ------------------------------------------------------------------ the jet bridge
  // Like a real apron-drive bridge (Mond 2026-11-24: "make it more real"): a narrower tunnel out of the terminal that
  // telescopes into a wider one, then the cab with its rubber bellows against the aircraft. Glass sides you can see out
  // of: the apron 3.4 m below, the terminal it comes out of, the aircraft itself (fuselage, nose, wing, engine, tail).
  // The floor stays flat at y 0 and the walking room is BRIDGE's (the wider parts only stand further out).
  // (it starts behind the crew room wall, not on its face: two faces in one plane flicker)
  const BX0 = B.x0 + T, bh = B.height, bw = B.z1 - B.z0;
  const addGeo = (g) => { if (shell) shell.addGeometry(g); else boxes.push(g); };
  const tinted = (geo, color) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g.getAttribute('uv')) g.deleteAttribute('uv');
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const c = new THREE.Color(color), n = g.getAttribute('position').count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  const XJ = -4.6, XC = B.x1 - 0.9; // where the inner tunnel meets the outer one, where the cab starts
  const SECTIONS = [
    { x0: BX0, x1: XJ, hw: bw / 2, h: bh }, // tunnel A, out of the terminal
    { x0: XJ, x1: XC, hw: bw / 2 + 0.1, h: bh + 0.15 }, // tunnel B, round A
    { x0: XC, x1: B.x1, hw: bw / 2 + 0.15, h: bh + 0.2 }, // the cab
  ];
  const STEEL = '#8d939b', PANEL = '#d3cfc5', RUBBER = '#3a3f47', FRAME = '#62676f', SEAL = '#22252b';
  const quad = (arr, x0, x1, y0, y1, z) => arr.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z);
  const GLASS0 = 0.95; // the glass from the hand rail up to the top panel
  const cab = SECTIONS[2];
  /** The inside of the bridge from x `from` to the aircraft: put(w, h, d, x, y, z, colour) for each box, and the glass
   *  and ceiling light rectangles into glassPos and lightPos. The crew room scene builds all of it; the cabin scene the
   *  last few metres, seen through door L1 (passengers walk up it). */
  const insideBridge = (put, glassPos, lightPos, from) => {
    for (const S0 of SECTIONS) {
      if (S0.x1 <= from) continue;
      const S = { ...S0, x0: Math.max(S0.x0, from) };
      const len = S.x1 - S.x0, cx = (S.x0 + S.x1) / 2, w = 2 * S.hw, top = S.h - 0.4;
      put(len, 0.02, w + 2 * T, cx, -0.01, dz, '#4f555d');
      put(len, 0.006, w - 0.12, cx, 0.003, dz, RUBBER); // the rubber floor, ribbed across
      for (let x = S.x0 + 0.12; x < S.x1 - 0.05; x += 0.22) put(0.03, 0.004, w - 0.16, x, 0.008, dz, '#30353c');
      put(len, 0.02, w + 2 * T, cx, S.h + 0.01, dz, '#dcd8cf');
      for (const s of [-1, 1]) {
        const z = dz + s * (S.hw + T / 2);
        put(len, 0.16, T + 0.006, cx, 0.08, z, STEEL); // the kick plate
        put(len, GLASS0 - 0.16, T, cx, 0.16 + (GLASS0 - 0.16) / 2, z, PANEL); // the lower panel
        put(len, S.h - top, T, cx, top + (S.h - top) / 2, z, PANEL); // the upper panel
        put(len, 0.05, 0.05, cx, GLASS0 - 0.02, z - s * 0.06, STEEL); // the hand rail
        put(len, 0.012, 0.02, cx, GLASS0 + 0.006, z - s * 0.03, '#6f757d'); // the glazing bead
        put(len, 0.012, 0.02, cx, top - 0.006, z - s * 0.03, '#6f757d');
        quad(glassPos, S.x0, S.x1, GLASS0, top, z);
      }
      // the frames that carry it: a rib round the inside every metre or so, mullion, ceiling rib and all
      const ribs = Math.max(1, Math.round(len / 1.05));
      for (let i = 0; i <= ribs; i++) {
        const x = S.x0 + (len * i) / ribs;
        if (i === 0 && S.x0 === from) continue; // (the crew room wall is there, or the stub's bright end)
        for (const s of [-1, 1]) put(0.07, S.h, 0.05, x, S.h / 2, dz + s * (S.hw - 0.02), STEEL);
        put(0.07, 0.07, w, x, S.h - 0.035, dz, '#c4c0b6');
      }
      // light fittings between the ribs, and a duct grille down the middle
      for (let i = 0; i < ribs; i++) {
        const x = S.x0 + (len * (i + 0.5)) / ribs;
        for (const s of [-1, 1]) quad(lightPos, x - 0.32, x + 0.32, dz + s * 0.34 - 0.07, dz + s * 0.34 + 0.07, S.h - 0.004);
      }
      put(len - 0.2, 0.01, 0.16, cx, S.h - 0.006, dz, '#b9b5ab');
    }
    // where one part telescopes into the next: a frame with a rubber seal, and a tread plate over the gap
    for (let i = 1; i < SECTIONS.length; i++) {
      const a = SECTIONS[i - 1], b = SECTIONS[i], x = b.x0;
      if (x <= from) continue;
      for (const s of [-1, 1]) {
        put(0.1, b.h + 0.02, b.hw - a.hw + T + 0.02, x, (b.h + 0.02) / 2, dz + s * ((a.hw + b.hw + T) / 2), FRAME);
        put(0.03, b.h, 0.03, x - 0.05, b.h / 2, dz + s * (a.hw - 0.01), SEAL);
      }
      put(0.1, b.h - a.h + 0.03, 2 * b.hw + T, x, (a.h + b.h) / 2, dz, FRAME);
      put(0.03, 0.03, 2 * a.hw, x - 0.05, a.h - 0.01, dz, SEAL);
      put(0.34, 0.012, 2 * a.hw - 0.04, x, 0.008, dz, '#a7adb5'); // the tread plate
      for (let k = -3; k <= 3; k++) put(0.3, 0.004, 0.04, x, 0.016, dz + k * 0.2, '#959ba3');
      for (const e of [-1, 1]) put(0.03, 0.013, 2 * a.hw - 0.04, x + e * 0.17, 0.009, dz, '#f0b23a');
    }
    // the rubber bellows (the canopy) closing round the aircraft's side
    for (let i = 0; i < 5; i++) {
      const x = B.x1 - 0.32 + i * 0.065, out = 0.04 + (i % 2) * 0.03, col = i % 2 ? SEAL : '#2c3038';
      for (const s of [-1, 1]) put(0.06, cab.h + out, 0.1, x, (cab.h + out) / 2, dz + s * (cab.hw + out), col);
      put(0.06, 0.1, 2 * (cab.hw + out), x, cab.h + out, dz, col);
    }
    // the edge at the aircraft: a striped bumper
    for (let k = 0; k < 10; k++) {
      const z = dz - cab.hw + 0.1 + (k + 0.5) * ((2 * cab.hw - 0.2) / 10);
      put(0.22, 0.014, (2 * cab.hw - 0.2) / 10, B.x1 - 0.14, 0.008, z, k % 2 ? '#22252b' : '#f0b23a');
    }
  };
  const glassPos = [], lightPos = [];
  insideBridge(add, glassPos, lightPos, BX0);
  // a hanging gate sign as you leave the terminal
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 1.1), new THREE.MeshLambertMaterial({ color: NAVY }));
  sign.position.set(BX0 + 0.55, bh - 0.3, dz);
  root.add(sign);
  for (const s of [-1, 1]) add(0.015, 0.17, 0.015, BX0 + 0.55, bh - 0.085, dz + s * 0.45, STEEL);
  for (const face of [-1, 1]) {
    const p = canvasPlane(1.06, 0.22, { ppm: 300 });
    p.mesh.position.set(BX0 + 0.55 + face * 0.022, bh - 0.3, dz);
    p.mesh.rotation.y = face * Math.PI / 2;
    root.add(p.mesh);
    const draw = () => p.draw(lang, (ctx, px) => {
      ctx.fillStyle = '#ffd34d'; ctx.font = `700 ${px(0.12)}px ${SANS}`; ctx.textBaseline = 'middle';
      ctx.fillText('12', px(0.05), px(0.115));
      ctx.fillStyle = '#ffffff'; ctx.font = `600 ${px(0.07)}px ${SANS}`;
      // (the face toward the terminal is the one read on the way out to the aircraft)
      ctx.fillText(face < 0 ? (lang === 'th' ? 'ประตู 12 ไปเครื่องบิน' : 'Gate 12 to aircraft') : (lang === 'th' ? 'ไปอาคารผู้โดยสาร' : 'To terminal'), px(0.24), px(0.115));
    });
    draw();
    fontsReady.then(() => { p.draw(null, () => {}); draw(); });
  }
  // the aircraft's side in the opening: its skin round the door, the cheat line, the door frame
  const skin = B.x1 + 0.03, dw = 0.9, dh = 1.9, ow = 2 * cab.hw + 0.2, oh = cab.h + 0.15;
  add(0.06, oh, (ow - dw) / 2, skin, oh / 2, dz - dw / 2 - (ow - dw) / 4, '#ece6d6');
  add(0.06, oh, (ow - dw) / 2, skin, oh / 2, dz + dw / 2 + (ow - dw) / 4, '#ece6d6');
  add(0.06, oh - dh, dw, skin, dh + (oh - dh) / 2, dz, '#ece6d6');
  for (const k of [-1, 1]) { // the cheat line, either side of the doorway (across it, it barred the way like a shut door)
    const w = (ow - dw) / 2 - 0.06, z = dz + k * (dw / 2 + 0.06 + w / 2);
    add(0.07, 0.16, w, skin - 0.005, 0.75, z, NAVY);
    add(0.07, 0.04, w, skin - 0.005, 0.64, z, CORAL);
  }
  for (const s of [-1, 1]) add(0.11, dh, 0.06, skin - 0.025, dh / 2, dz + s * (dw / 2 + 0.03), '#b9b2a2'); // the door frame (1 cm proud of the cheat line)
  add(0.11, 0.06, dw + 0.12, skin - 0.025, dh + 0.03, dz, '#b9b2a2');
  /** The glass (see-through) and the ceiling lights (lit) of a bridge built by insideBridge. */
  const glassAndLights = (glassPos, lightPos, parent) => {
    const glass = new THREE.BufferGeometry();
    glass.setAttribute('position', new THREE.Float32BufferAttribute(glassPos, 3));
    const glassMesh = new THREE.Mesh(glass, new THREE.MeshBasicMaterial({ color: '#cfe6f2', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
    glassMesh.renderOrder = 2;
    parent.add(glassMesh);
    const lights = new THREE.BufferGeometry();
    lights.setAttribute('position', new THREE.Float32BufferAttribute(lightPos, 3));
    // (quad() lays its rectangle in x-y at a z; a ceiling light lies in x-z at a y: swap y and z)
    const lp = lights.getAttribute('position');
    for (let i = 0; i < lp.count; i++) { const y = lp.getY(i), z = lp.getZ(i); lp.setY(i, z); lp.setZ(i, y); }
    const lightMesh = new THREE.Mesh(lights, new THREE.MeshBasicMaterial({ color: '#fffaf0', side: THREE.DoubleSide, toneMapped: false }));
    parent.add(lightMesh);
  };
  glassAndLights(glassPos, lightPos, root);

  // ------------------------------------------------------------------ outside: the apron, the terminal, the aircraft
  const GROUND = -3.4; // the door sill of an A320 stands about 3.4 m off the apron
  add(100, 0.1, 100, -6, GROUND - 0.05, dz, '#8f949a'); // (inside the camera's 60 m: main.js)
  add(0.16, 0.012, 70, 0, GROUND + 0.006, 5, '#f0c419'); // the lead-in line the aircraft parked on
  add(1.6, 0.012, 0.2, 0, GROUND + 0.006, -9.5, '#f0c419'); // its stop bar
  for (const x of [-17, 17]) add(0.14, 0.012, 34, x, GROUND + 0.006, 4, '#e9e9e4'); // the stand's edges
  add(40, 0.012, 0.14, -6, GROUND + 0.006, -13, '#d9473a'); // the red line nothing parks past, along the terminal
  // Like a real gate (Mond 2026-11-24: "the bridge should come out of the building, like real life"): the aircraft
  // parks nose-in, the terminal's glass front stands across the stand ahead of its nose (z -16, the same as the
  // window view's outside-kit.js), a glass fixed link runs out of it on columns to the gate pod (the crew room's own
  // outside, at the bridge's rotunda end), and the telescoping tunnel swings from the pod to door L1.
  const k = 0.14, px0 = R.x0 - T - k, px1 = R.x1 + T + k, pz0 = R.z0 - T - k, pz1 = R.z1 + T + k, pH = R.height + 0.45, PANEL2 = '#d9d6ce';
  const pcx = (px0 + px1) / 2, pcz = (pz0 + pz1) / 2, pw = px1 - px0, pd = pz1 - pz0;
  const lw = bw + 0.5, lh = bh + 0.3, lx = TD.x; // the fixed link, out of the crew room's terminal door
  const FZ = -16, FX0 = -40, FX1 = 22, FTOP = 7.2, op0 = lx - lw / 2 - 0.05, op1 = lx + lw / 2 + 0.05, opTop = lh + 0.1;
  const facade = (y0, y1, x0, x1) => add(x1 - x0, y1 - y0, 0.1, (x0 + x1) / 2, (y0 + y1) / 2, FZ, '#5b7488');
  facade(GROUND, -0.38, FX0, FX1);
  facade(opTop, FTOP, FX0, FX1);
  facade(-0.38, opTop, FX0, op0);
  facade(-0.38, opTop, op1, FX1);
  for (let x = FX0; x <= FX1 + 0.01; x += 1.5) if (x < op0 - 0.05 || x > op1 + 0.05) add(0.06, FTOP - GROUND, 0.14, x, (GROUND + FTOP) / 2, FZ + 0.03, '#cfd2d4');
  for (const y of [-0.6, 3.4]) add(FX1 - FX0, 0.45, 0.14, (FX0 + FX1) / 2, y, FZ + 0.03, '#dad6cc'); // floor slabs
  add(FX1 - FX0 + 1.2, 0.7, 1.2, (FX0 + FX1) / 2, FTOP + 0.35, FZ - 0.5, '#e6e2da'); // the roof edge
  add(FX1 - FX0, 0.3, 14, (FX0 + FX1) / 2, FTOP + 0.55, FZ - 7, '#cfcbc2'); // its roof
  for (const x of [FX0, FX1]) add(0.1, FTOP - GROUND + 0.7, 14, x, (GROUND + FTOP + 0.7) / 2, FZ - 7, '#5b7488'); // its ends
  add(4.4, 0.9, 0.12, lx, opTop + 0.75, FZ + 0.09, '#1f3b63'); add(0.5, 0.5, 0.13, lx - 1.7, opTop + 0.75, FZ + 0.1, '#ffd34d'); // the gate sign over the link
  // the gate pod: the crew room's outside, raised on its columns
  add(pw, 0.4, pd, pcx, -0.22, pcz, '#b9b6ad'); // its floor slab
  add(pw + 0.1, 0.3, pd + 0.1, pcx, pH, pcz, '#e3e0d8'); // its roof
  add(pw, pH, 0.06, pcx, pH / 2 - 0.02, pz1, PANEL2);
  add(pw - 0.6, 0.9, 0.07, pcx, 1.55, pz1, '#6f8ea6'); // a band of windows
  add(0.06, pH, pd, px0, pH / 2 - 0.02, pcz, PANEL2);
  add(0.06, pH - 1.2, pd - 1.2, px0 - 0.01, pH / 2 + 0.2, pcz, '#6f8ea6');
  // the nose side, open where the fixed link joins it
  add(lx - lw / 2 - px0, pH, 0.06, (px0 + lx - lw / 2) / 2, pH / 2 - 0.02, pz0, PANEL2);
  add(px1 - lx - lw / 2, pH, 0.06, (lx + lw / 2 + px1) / 2, pH / 2 - 0.02, pz0, PANEL2);
  add(lw, pH - lh, 0.06, lx, (pH + lh) / 2, pz0, PANEL2);
  // the bridge side, open where the tunnel leaves it
  const o0 = dz - bw / 2 - T - 0.05, o1 = dz + bw / 2 + T + 0.05;
  add(0.06, pH, o0 - pz0, px1, pH / 2 - 0.02, (pz0 + o0) / 2, PANEL2);
  add(0.06, pH, pz1 - o1, px1, pH / 2 - 0.02, (o1 + pz1) / 2, PANEL2);
  add(0.06, pH - bh - 0.02, o1 - o0, px1, (pH + bh + 0.02) / 2, dz, PANEL2);
  for (const z of [o0, o1]) add(0.2, bh + 0.25, 0.1, px1 + 0.08, (bh + 0.25) / 2 - 0.1, z, '#7d838b'); // the seal frame
  // the rotunda column under the tunnel's pivot, and the pod's legs
  addGeo(tinted(new THREE.CylinderGeometry(0.42, 0.5, -GROUND - 0.4, 20).translate(px1 - 0.8, GROUND + (-GROUND - 0.4) / 2, dz), '#c9c6bd'));
  addGeo(tinted(new THREE.CylinderGeometry(0.95, 0.95, 0.25, 24).translate(px1 - 0.8, -0.45, dz), '#9a978f'));
  for (const [x, z] of [[px0 + 0.6, pz0 + 0.6], [px0 + 0.6, pz1 - 0.6], [px1 - 2, pz1 - 0.6]]) add(0.32, -GROUND - 0.4, 0.32, x, GROUND + (-GROUND - 0.4) / 2, z, '#c9c6bd');
  // the fixed link: a glass corridor on columns from the terminal to the pod
  {
    const lz0 = FZ, lz1 = pz0, lcz = (lz0 + lz1) / 2, ll = lz1 - lz0;
    add(lw, 0.35, ll, lx, -0.2, lcz, '#b9b6ad');
    add(lw + 0.1, 0.25, ll, lx, lh, lcz, '#e3e0d8');
    for (const sd of [-1, 1]) {
      const x = lx + sd * lw / 2;
      add(0.06, 0.5, ll, x, 0.22, lcz, PANEL2); // its kick panel
      add(0.04, lh - 0.5, ll, x, 0.47 + (lh - 0.5) / 2, lcz, '#7f9fb5'); // its glazing
      for (let z = lz0 + 1.2; z < lz1 - 0.2; z += 1.2) add(0.08, lh, 0.08, x, lh / 2, z, '#cfd2d4');
    }
    add(lw - 0.1, lh - 0.05, 0.06, lx, lh / 2, lz0 + 0.1, '#8fb3cc'); // the terminal's glass doors
    add(0.05, lh - 0.05, 0.08, lx, lh / 2, lz0 + 0.12, '#7d838b');
    for (let z = lz1 - 2.2; z > lz0 + 1; z -= 3.6) for (const sd of [-1, 1]) add(0.3, -GROUND - 0.4, 0.3, lx + sd * (lw / 2 - 0.2), GROUND + (-GROUND - 0.4) / 2, z, '#c9c6bd');
  }
  // the bridge's drive column and wheels under the outer tunnel
  const colX = XJ + 0.9;
  for (const s of [-1, 1]) add(0.24, -GROUND - 0.4, 0.24, colX, GROUND + (-GROUND - 0.4) / 2 + 0.35, dz + s * 0.55, '#c9c6bd');
  add(0.4, 0.3, 1.6, colX, -0.25, dz, '#b5b2a9'); // the yoke under the floor
  add(0.5, 0.35, 1.5, colX, GROUND + 0.5, dz, '#5d6168'); // the bogie
  for (const s of [-1, 1]) addGeo(tinted(new THREE.CylinderGeometry(0.33, 0.33, 0.28, 16).rotateX(Math.PI / 2).translate(colX, GROUND + 0.33, dz + s * 0.62), '#25282d'));
  add(0.5, 0.25, 2.0, -6.2, -0.13, dz, '#d8d4ca'); // the tunnel's underside where it leaves the building
  // the aircraft: fuselage along Z through the cabin (centre x 0), the nose ahead, the tail behind, the left wing
  const AY = 0.8, AR = 1.94, NOSE = -8.0, TAIL = 29.5;
  const radius = (z) => {
    if (z < -3.6) { const u = (z - NOSE) / (-3.6 - NOSE); return AR * Math.sqrt(Math.max(0, 1 - (1 - u) ** 2)); }
    if (z > 16) { const u = (z - 16) / (TAIL - 16); return AR - (AR - 0.32) * u ** 1.4; }
    return AR;
  };
  const prof = [];
  for (let i = 0; i <= 48; i++) { const z = NOSE + ((TAIL - NOSE) * i) / 48; prof.push(new THREE.Vector2(Math.max(0.001, radius(z)), z)); }
  // The hull, with a hole where door L1 is: a closed tube ran across the open doorway and read as a shut door (Mond
  // 2026-11-25). Faces whose middle lies in the doorway's patch go; the skin panels round the door (above) sit 4 cm
  // proud of the hull and wider than the cut, so its ragged edge never shows.
  {
    const hull = new THREE.LatheGeometry(prof, 40).rotateX(Math.PI / 2).translate(0, AY, 0).toNonIndexed();
    const pos = hull.getAttribute('position'), keep = [];
    for (let i = 0; i < pos.count; i += 3) {
      const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
      if (cx < -1 && cy > -0.1 && cy < 2.05 && Math.abs(cz - dz) < 0.85) continue; // (the doorway's patch, left side)
      for (let k = 0; k < 3; k++) keep.push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k));
    }
    const cut = new THREE.BufferGeometry();
    cut.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
    cut.computeVertexNormals();
    addGeo(tinted(cut, '#f3f1eb'));
  }
  const side = (y, z) => -Math.sqrt(Math.max(0, radius(z) ** 2 - (y - AY) ** 2)); // the skin's x on the left at a height
  // the cheat line and the windows, on the side we see (clear of the door opening and the canopy)
  // (forward of the door, then aft of it: the forward run used to read [-3.5, dz - 1.15], backwards, which drew it
  // straight across the doorway)
  for (const [z0, z1] of [[-6.2, dz - 1.15], [dz + 1.15, 16]]) {
    add(0.02, 0.16, z1 - z0, side(0.75, 0) - 0.008, 0.75, (z0 + z1) / 2, NAVY);
    add(0.02, 0.04, z1 - z0, side(0.64, 0) - 0.008, 0.64, (z0 + z1) / 2, CORAL);
  }
  for (let z = -2.6; z < 15.6; z += 0.76) if (Math.abs(z - dz) > 1.2) add(0.03, 0.24, 0.17, side(1.25, z) - 0.01, 1.25, z, '#2b3440');
  for (const [z, w] of [[-6.85, 0.22], [-6.45, 0.26]]) add(0.04, 0.2, w, side(1.55, z) - 0.01, 1.55, z, '#1f2730'); // the flight deck
  add(0.03, 1.8, 0.85, side(0.95, 14.6) - 0.01, 0.95, 14.6, '#d9d6cf'); // the rear door
  // the tail fin and the tailplane
  const finShape = new THREE.Shape([new THREE.Vector2(20.5, 2.4), new THREE.Vector2(27.8, 1.3), new THREE.Vector2(29.3, 7.9), new THREE.Vector2(26.4, 7.9)]);
  addGeo(tinted(new THREE.ExtrudeGeometry(finShape, { depth: 0.28, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.14, 0, 0), NAVY));
  for (const s of [-1, 1]) {
    const tp = new THREE.Shape([new THREE.Vector2(0, 24.6), new THREE.Vector2(s * 6.2, 27.9), new THREE.Vector2(s * 6.2, 28.9), new THREE.Vector2(0, 28.4)]);
    addGeo(tinted(new THREE.ExtrudeGeometry(tp, { depth: 0.16, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, 1.25, 0), '#e4e2dc'));
  }
  // the left wing, low and swept, with its engine under it
  const wing = new THREE.Shape([new THREE.Vector2(-1.6, 4.0), new THREE.Vector2(-17.2, 11.4), new THREE.Vector2(-17.2, 12.7), new THREE.Vector2(-1.6, 9.8)]);
  addGeo(tinted(new THREE.ExtrudeGeometry(wing, { depth: 0.28, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, -0.72, 0), '#dcdee1'));
  addGeo(tinted(new THREE.CylinderGeometry(0.85, 0.75, 3.3, 24, 1, false).rotateX(Math.PI / 2).translate(-5.6, -1.75, 4.6), '#ecebe6'));
  addGeo(tinted(new THREE.CircleGeometry(0.72, 24).rotateY(Math.PI).translate(-5.6, -1.75, 2.94), '#30343a'));
  add(0.22, 0.75, 2.4, -5.6, -1.05, 5.6, '#d4d6d9'); // its pylon
  // the landing gear: nose and left main
  const leg = (x, z, top, wheels) => {
    add(0.16, top - GROUND - 0.4, 0.16, x, GROUND + 0.4 + (top - GROUND - 0.4) / 2, z, '#b9bcc0');
    for (const o of wheels) addGeo(tinted(new THREE.CylinderGeometry(0.4, 0.4, 0.26, 18).rotateZ(Math.PI / 2).translate(x + o, GROUND + 0.4, z), '#202328'));
  };
  leg(0, -5.9, AY - radius(-5.9) + 0.1, [-0.2, 0.2]);
  leg(-3.0, 9.0, -0.75, [-0.25, 0.25]);
  // life on the apron: a tug with its baggage carts, cones round the aircraft
  add(1.6, 0.9, 2.6, -6.5, GROUND + 0.45, 16.5, '#e0a92b');
  for (let i = 0; i < 2; i++) {
    add(1.4, 0.15, 2.2, -6.5, GROUND + 0.45, 19.2 + i * 2.6, '#6e737a');
    add(1.4, 1.1, 0.06, -6.5, GROUND + 1.05, 18.1 + i * 2.6, '#8a8f96');
    add(1.3, 0.6, 1.5, -6.5, GROUND + 0.85, 19.3 + i * 2.6, i ? '#3b5c7a' : '#8a5a3a');
  }
  for (const [x, z] of [[-1.5, -9.0], [1.5, -9.0], [-17.6, 12.0], [-2.2, 26]]) addGeo(tinted(new THREE.ConeGeometry(0.16, 0.5, 10).translate(x, GROUND + 0.25, z), '#ff6a2a'));
  // the sky: a dome round all of it
  const SKY_R = 54; // (the camera sees 60 m: the dome must sit inside that from anywhere in the bridge)
  const sky = new THREE.SphereGeometry(SKY_R, 24, 12);
  const sp = sky.getAttribute("position"), skyCol = new Float32Array(sp.count * 3), lo = new THREE.Color('#dfe8ee'), hi = new THREE.Color('#7fb1dc'), haze = new THREE.Color('#c9cfd3');
  for (let i = 0; i < sp.count; i++) {
    const u = sp.getY(i) / SKY_R, c = u < 0 ? haze : lo.clone().lerp(hi, Math.min(1, u * 2.2) ** 0.8);
    skyCol[i * 3] = c.r; skyCol[i * 3 + 1] = c.g; skyCol[i * 3 + 2] = c.b;
  }
  sky.setAttribute("color", new THREE.BufferAttribute(skyCol, 3));
  const skyMesh = new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, toneMapped: false }));
  skyMesh.position.set(-6, 0, dz);
  skyMesh.renderOrder = -1;
  root.add(skyMesh);
  // Through door L1: the first metres of the cabin, so the door reads OPEN (Mond 2026-11-25: "the door does not open
  // when the Captain walks to the aircraft": a flat bright panel here looked like a shut door). A slice of the forward
  // galley area: carpet, the far side wall with door R1 in it, the ceiling with its light strip, the bulkheads either
  // side. All of it sits behind the fuselage skin, so only the doorway shows it.
  {
    const IN = skin + 0.03, D = 2 * cab.hw - 0.1, H = 2.15, W = 2.2; // (depth across the cabin, height, length along it)
    const put = (w, h, d, x, y, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); m.position.set(x, y, z); root.add(m); return m; };
    put(D, 0.02, W, IN + D / 2, 0.0, dz, '#5d6573'); // the floor (carpet in the aisle)
    put(D, 0.02, 0.9, IN + D / 2, 0.012, dz, '#6c7482'); // ...a lighter runner across, door to door
    put(D, 0.02, W, IN + D / 2, H, dz, '#f6f1e6'); // the ceiling
    put(0.5, 0.012, 0.16, IN + D / 2, H - 0.012, dz, '#fffbef'); // its light strip
    put(0.04, H, W, IN + D, H / 2, dz, '#efe9dc'); // the far side wall
    put(0.03, 1.9, 0.9, IN + D - 0.03, 0.95, dz, '#dcd7cc'); // door R1, shut, in it
    put(0.035, 0.08, 0.14, IN + D - 0.05, 1.05, dz + 0.25, '#8f99a3'); // ...its handle
    put(0.03, 0.14, 0.14, IN + D - 0.05, 1.45, dz, '#b8c9d4'); // ...its window
    put(0.03, 0.1, 0.34, IN + D - 0.05, 2.0, dz, '#2f8f52'); // ...the exit sign over it
    for (const k of [-1, 1]) {
      put(D, H, 0.04, IN + D / 2, H / 2, dz + k * W / 2, '#e8e1d2'); // a bulkhead: the cockpit side, the galley side
      put(0.6, 0.9, 0.42, IN + 0.6, 0.45, dz + k * (W / 2 - 0.25), k < 0 ? '#c9c3b6' : '#d4cec1'); // a cabinet against it
      put(0.6, 0.02, 0.42, IN + 0.6, 0.91, dz + k * (W / 2 - 0.25), '#a8b0b8'); // ...its worktop
    }
  }
  const exitSign = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.4), new THREE.MeshBasicMaterial({ color: '#2f8f52', toneMapped: false }));
  exitSign.position.set(skin - 0.06, dh + 0.18, dz);
  root.add(exitSign);
  // the way to the aircraft, once the Purser says go: green chevrons on the floor
  const arrows = new THREE.Group();
  const arrowMat = new THREE.MeshBasicMaterial({ color: '#4fb86a', toneMapped: false });
  for (let x = R.x1 - 1.6; x < B.x1 - 0.6; x += 1.1) {
    for (const s of [-1, 1]) {
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.008, 0.07), arrowMat);
      a.position.set(x + 0.12, 0.012, dz + s * 0.11);
      a.rotation.y = s * 0.6;
      arrows.add(a);
    }
  }
  arrows.visible = false;
  root.add(arrows);

  if (shell) for (const m of shell.build()) { root.add(m); cabin.shell?.push(m); }
  else for (const g of boxes) root.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })));

  // ------------------------------------------------------------------ seen from the cabin: the first metres of the jet bridge
  // outside door L1 (part of the cabin scene), fading into the bright terminal end, so the open door is not a hole.
  // Boarding passengers come up it (Mond 2026-11-24: they used to appear at the door)
  const stub = lib ? lib.batch(MAT.shell) : null;
  const stubBoxes = [];
  const sadd = (w, h, d, x, y, z, color) => {
    if (stub) stub.addGeometry(colourBox(w, h, d, x, y, z, color));
    else stubBoxes.push(colourBox(w, h, d, x, y, z, color));
  };
  // A venue with no room for it out there (venue.json bridge, Mond 2026-11-26: Mond's room has a parked car and a hedge
  // outside door L1) has only its first metre or so, going into the dark: no gate lounge at the end of it.
  const CUT = bridgeCut(cabin.bridge);
  const SX0 = CUT ?? B.x1 - STUB; // (passengers start their walk on board just in front of its bright end: people.js BRIDGE_IN)
  const sGlass = [], sLights = [];
  insideBridge(sadd, sGlass, sLights, SX0);
  // its terminal end: the gate's door, and a little of the gate lounge behind it, where the passengers come from
  // (Mond 2026-11-24: it ended in a bright white wall)
  if (CUT == null) {
    const ew = bw + 2 * T, dw = 1.1, dh = 2.1, lx1 = SX0 - 0.1, lx0 = lx1 - 3.2, lz = 2.6, lh = 2.9;
    sadd(0.1, bh, (ew - dw) / 2, SX0 - 0.05, bh / 2, dz - dw / 2 - (ew - dw) / 4, '#d9d4c8');
    sadd(0.1, bh, (ew - dw) / 2, SX0 - 0.05, bh / 2, dz + dw / 2 + (ew - dw) / 4, '#d9d4c8');
    sadd(0.1, bh - dh, dw, SX0 - 0.05, dh + (bh - dh) / 2, dz, '#d9d4c8');
    for (const k of [-1, 1]) sadd(0.14, dh, 0.06, SX0 + 0.01, dh / 2, dz + k * (dw / 2 + 0.03), '#8d939b'); // the door frame
    sadd(0.14, 0.06, dw + 0.12, SX0 + 0.01, dh + 0.03, dz, '#8d939b');
    sadd(0.03, 0.2, 0.7, SX0 + 0.02, dh + 0.2, dz, NAVY); // the gate number over it
    sadd(0.035, 0.12, 0.12, SX0 + 0.025, dh + 0.2, dz - 0.22, '#ffd34d');
    sadd(0.04, dh - 0.1, 0.5, SX0 - 0.12, (dh - 0.1) / 2, dz + dw / 2 + 0.2, '#b9c3c9'); // the door, opened back
    // the lounge
    const lcx = (lx0 + lx1) / 2, ll = lx1 - lx0;
    sadd(ll, 0.02, 2 * lz, lcx, -0.012, dz, '#5b6573'); // carpet
    sadd(ll, 0.02, 2 * lz, lcx, lh, dz, '#ecebe6');
    for (const k of [-1, 1]) sadd(ll, lh, 0.08, lcx, lh / 2, dz + k * lz, '#e4dfd3');
    sadd(0.08, lh, 2 * lz, lx0, lh / 2, dz, '#e4dfd3');
    sadd(0.03, 1.5, 2 * lz - 0.6, lx0 + 0.05, 1.45, dz, '#a9cbe6'); // the apron window
    for (const z of [dz - 1.2, dz, dz + 1.2]) sadd(0.06, 1.5, 0.06, lx0 + 0.07, 1.45, z, '#8d939b');
    for (const z of [dz - 0.6, dz + 0.6]) sadd(0.6, 0.012, 0.3, lcx, lh - 0.01, z, '#ffffff'); // ceiling lights
    // a row of seats each side of the walkway, facing it
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) {
      const x = lx0 + 0.55 + i * 0.6, z = dz + k * 1.75;
      sadd(0.5, 0.08, 0.5, x, 0.45, z, '#2f5586');
      sadd(0.5, 0.5, 0.08, x, 0.72, z + k * 0.22, '#2f5586');
      sadd(0.06, 0.42, 0.06, x, 0.21, z, '#6f757d');
    }
    sadd(0.5, 0.8, 0.4, lx0 + 0.3, 0.4, dz - 2.2, '#b5b2a9'); // the gate desk
  }
  const outside = new THREE.Group();
  outside.name = 'jet-bridge-stub';
  if (stub) for (const m of stub.build()) { outside.add(m); cabin.shell?.push(m); }
  else for (const g of stubBoxes) outside.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })));
  glassAndLights(sGlass, sLights, outside);
  // The cut end (Mond 2026-11-26): no wall, the tunnel going on into the dark. Black veils across it, each darker than
  // the last over BRIDGE_DARK, then solid black at the cut: the walls, the floor and anyone walking up fade into it, and
  // whoever is still further back is behind the black (people.js does not draw them there).
  if (CUT != null) {
    const N = 10, hw = cab.hw + T + 0.08, h = cab.h + 0.3, veil = new THREE.PlaneGeometry(2 * hw, h + 0.05);
    for (let k = 1; k <= N; k++) {
      const left = 1 - k / N, before = 1 - (k - 1) / N; // (light left after this veil, and before it: an even ramp down to none)
      const m = new THREE.Mesh(veil, new THREE.MeshBasicMaterial({ color: '#000000', transparent: k < N, opacity: k < N ? 1 - left / before : 1, depthWrite: k === N, side: THREE.DoubleSide, toneMapped: false }));
      m.position.set(CUT + BRIDGE_DARK * left, h / 2 - 0.03, dz);
      m.rotation.y = Math.PI / 2;
      m.renderOrder = 3; // (after the glass)
      m.name = k === N ? 'jet-bridge-cut' : 'jet-bridge-dark';
      outside.add(m);
    }
  }
  // what the stub's glass looks out on (the cabin scene has nothing out there): a wall of sky over the apron's haze,
  // a little way off each side
  {
    const pos = [], col = [], sky = new THREE.Color('#a9cbe6'), haze = new THREE.Color('#dfe6ea'), apron = new THREE.Color('#9da3a9');
    const x0 = SX0 - 3, x1 = B.x1 - 0.6, // (x1 stops short of the fuselage: past B.x1 it stood inside the cabin, Mond 2026-11-24)
      ys = [-2.5, 0.6, 1.4, 4.5], cs = [apron, apron, haze, sky];
    for (const side of [-1, 1]) {
      const z = dz + side * 2.6;
      for (let k = 0; k < 3; k++) {
        const [y0, y1, c0, c1] = [ys[k], ys[k + 1], cs[k], cs[k + 1]];
        pos.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z);
        for (const c of [c0, c0, c1, c0, c1, c1]) col.push(c.r, c.g, c.b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    outside.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false })));
  }
  cabin.root.add(outside);

  // ------------------------------------------------------------------ the things in it
  const items = cabin.items;
  const interactable = (id, kind, target, mesh) => {
    mesh.updateWorldMatrix(true, false);
    mesh.userData.item = id;
    mesh.material.emissive ??= new THREE.Color(0);
    items.set(id, { id, kind, target, mesh, mats: [mesh.material], pos: mesh.getWorldPosition(new THREE.Vector3()) });
  };
  const box = (w, h, d, color) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
  // The terminal door's leaf (Mond 2026-11-25: "captain should coming from the door"): hung on the west jamb at the
  // wall's link face, it swings out into the fixed link (the push bar on the room side: out is the way to the terminal).
  // Shut but for the Captain's way in: it opens as he comes up the link and shuts once his trolley is in (doorFrame,
  // from the flight clock like his walk, so every screen shows it the same).
  const tdLeaf = new THREE.Group();
  tdLeaf.position.set(t0, 0, R.z0 - T + 0.045); // (the hinge; local +X along the leaf to the latch, -Z its thickness)
  root.add(tdLeaf);
  {
    const lp = (w, h, d, x, y, z, c) => { const m = box(w, h, d, c); m.position.set(x, y, z); tdLeaf.add(m); };
    const lw2 = TD.w - 0.01;
    lp(lw2, TD.h - 0.01, 0.045, lw2 / 2, TD.h / 2, -0.0225, '#c7cbcf');
    lp(0.3, 0.75, 0.05, TD.w / 2 + 0.12, 1.45, -0.0225, '#8fb3cc'); // the vision panel
    lp(0.62, 0.045, 0.045, TD.w / 2 + 0.05, 1.02, 0.03, '#7d838b'); // the push bar, room side
    for (const x of [TD.w / 2 - 0.24, TD.w / 2 + 0.34]) lp(0.04, 0.07, 0.03, x, 1.02, 0.012, '#6b7179'); // ...its mounts
    lp(0.03, 0.36, 0.03, TD.w - 0.1, 1.05, -0.075, '#7d838b'); // the pull handle, link side
    for (const y of [0.3, 1.05, 1.8]) lp(0.03, 0.1, 0.05, 0.008, y, -0.0225, '#6b7179'); // the hinges
  }
  const model = (id, o, yaw = 0, own = false) => {
    if (!lib) return null;
    const m = lib.mesh(id, { own });
    lib.put(m, o, yaw);
    root.add(m);
    return m;
  };
  const stat = lib ? lib.batch(MAT.base) : null;
  const still = (id, o, yaw = 0) => stat?.add(id, matrixAt(o.x, o.y ?? 0, o.z, yaw));

  // the table, the lockers, the clock, the crew's bags by the door
  const tb = R.table;
  if (stat) {
    still('briefing-table', { x: tb.x, z: tb.z }, 0); // long side along X
    still('crew-lockers', { x: R.lockers.x, z: R.lockers.z + 0.25 }, 0);
    still('wall-clock', { x: R.clock.x - 0.005, y: R.clock.y, z: R.clock.z }, -Math.PI / 2);
    for (const m of stat.build()) root.add(m);
  } else {
    const top = box(1.8, 0.05, 0.8, '#cdbfa6');
    top.position.set(tb.x, tb.top - 0.025, tb.z);
    root.add(top);
  }

  // the crew's bags by the door, one each (Mond 2026-11-25: "everyone brings their bag and stows it"): mine I take
  // with me to the aircraft, into the crew bin by my door; a bag that is stowed is gone from here on every screen
  // (L1's and R1's against the +X wall in the corner, not in front of the terminal door: the Captain comes in by it)
  const crewBags = {};
  [['L1', -7.9, -6.0, Math.PI / 2 + 0.12], ['R1', -7.9, -6.5, Math.PI / 2 - 0.1], ['L2', -8.3, -2.5, 2.8], ['R2', -8.7, -2.3, 3.4]].forEach(([st, x, z, yaw]) => {
    const m = model('crew-trolley', { x, z }, yaw, true);
    if (!m) return;
    m.traverse((o) => { if (o.isMesh && !m.material) m.material = o.material; });
    interactable(`crewbag:${st}`, 'crewbag', st, m);
    crewBags[st] = m;
  });

  // the briefing screen on the far wall: the model, and the flight drawn on its face
  const sc = R.screen;
  const screen = model('briefing-screen', { x: sc.x + 0.005, y: sc.y, z: sc.z }, Math.PI / 2, true) ?? (() => {
    const b = box(0.05, 1.0, 1.7, '#2a2e36');
    b.position.set(sc.x + 0.03, sc.y, sc.z);
    root.add(b);
    return b;
  })();
  interactable('brief:screen', 'briefscreen', null, screen);
  const face = canvasPlane(SCREEN.w, SCREEN.h, { ppm: 420, transparent: false });
  face.mesh.position.set(sc.x + 0.095, sc.y, sc.z);
  face.mesh.rotation.y = Math.PI / 2;
  root.add(face.mesh);

  // a question card in front of each spot
  const cards = {};
  for (const st of STATIONS) {
    const c = ROOM_CARD[st];
    const mesh = model('question-card', c, c.yaw, true) ?? (() => {
      const b = box(0.22, 0.14, 0.02, '#f4f1e8');
      b.position.set(c.x, c.y + 0.1, c.z);
      b.rotation.y = c.yaw;
      root.add(b);
      return b;
    })();
    interactable(`brief:card:${st}`, 'briefcard', st, mesh);
    const words = canvasPlane(0.2, 0.12, { ppm: 640, transparent: true });
    // on the card's face: the card leans back 8 degrees; its face is 4 mm in front of its middle
    // (a child of the card, so they go with it when it is picked up)
    const f = new THREE.Group();
    f.position.set(0, lib ? 0.115 : 0.015, lib ? 0 : 0.011);
    words.mesh.position.set(0, 0, 0.006);
    words.mesh.rotation.x = -8 * Math.PI / 180;
    f.add(words.mesh);
    mesh.add(f);
    cards[st] = { mesh, words };
  }

  // the helper crew, standing at their spots until the crew leave for the aircraft
  const helpers = {};
  for (const st of STATIONS) {
    const g = new THREE.Group();
    const p = ROOM_SPOT[st];
    if (lib) {
      const look = crewLook(`helper:${st}`); // (each their own hair, eyes, skin and face)
      const body = dressCrew(lib.mesh('crew-f-body'), look);
      const head = dressCrew(lib.mesh('crew-f-head'), look, { head: true });
      head.position.set(0, 1.6, HEAD_ON_NECK); // (its origin is the eyes: forward onto the neck)
      g.add(body, head);
    } else {
      const b = box(0.4, 1.5, 0.25, NAVY);
      b.position.y = 0.75;
      g.add(b);
    }
    g.position.set(p.x, 0, p.z);
    g.rotation.y = p.yaw + Math.PI; // the models face +Z; a spot's yaw is the PC rig's (looking toward -Z)
    g.visible = false;
    root.add(g);
    helpers[st] = g;
  }

  // ------------------------------------------------------------------ the Captain
  // The pilots join the cabin crew's briefing for their part (researched 2026-11-24: flight time, turbulence, how to
  // come to the flight deck, the evacuation commands). He stands at the screen end of the table, facing the crew,
  // from the moment the Purser starts the briefing until the crew leave for the aircraft; his lines over his head.
  const CAPT = { x: CREW_ROOM.table.x - 1.75, z: dz + 0.95 };
  const captain = new THREE.Group();
  const captainLegs = [], captainArms = [], capEyes = [];
  let capLowLip = null, capMouthIn = null; // his mouth: the lower lip drops and the dark inside shows while he speaks
  const capHead = new THREE.Group(); // his head and cap, turned on the neck to look at the crew he talks to
  const NECK_Y = 1.6;
  let headFrom = 0;
  {
    // a pilot, not cabin crew: white shirt, dark trousers and tie, built in the crew models' blocky style.
    // Mond 2026-11-25 asked for a rugged look: an original Captain with that energy (not any existing character): tall
    // and broad, a V of a torso in a fitted shirt, heavy forearms, short black hair falling messily from under the cap,
    // a hard square jaw, half-lidded eyes and a one-sided smile. Calm, sure of himself, a little amused.
    const part = (w, h, d, x, y, z, c) => { const m = box(w, h, d, c); m.position.set(x, y, z); captain.add(m); return m; };
    const SHIRT = '#f4f4f0', SHIRT_SH = '#e3e3dc', DARK = '#1b2638', SKIN = '#cf9a72', SKIN_SH = '#c38d66', GOLD = '#d8b24c';
    for (const s of [-1, 1]) {
      // a leg hung from the hip, the shin and shoe from the knee: the hip swings, the knee bends (Mond 2026-11-25:
      // "the Captain walks very stiffly")
      const hip = new THREE.Group();
      hip.position.set(s * 0.095, 0.9, 0);
      const thigh = box(0.16, 0.45, 0.17, DARK); thigh.position.set(0, -0.225, 0);
      const knee = new THREE.Group(); knee.position.set(0, -0.44, 0);
      const shin = box(0.145, 0.43, 0.155, DARK); shin.position.set(0, -0.21, 0);
      const shoe = box(0.155, 0.08, 0.27, '#0f1117'); shoe.position.set(0, -0.42, 0.04);
      knee.add(shin, shoe);
      hip.add(thigh, knee);
      hip.userData.knee = knee;
      captain.add(hip);
      captainLegs.push(hip);
      const shoulder = new THREE.Group(); // the arm from the shoulder (it swings against the legs), the forearm from the elbow
      shoulder.position.set(s * 0.29, 1.41, 0);
      const upper = box(0.125, 0.31, 0.14, SHIRT); upper.position.set(0, -0.135, 0); // (short sleeves, filled out)
      const cuff = box(0.13, 0.025, 0.145, SHIRT_SH); cuff.position.set(0, -0.28, 0); // (the sleeve's hem)
      const elbow = new THREE.Group(); elbow.position.set(0, -0.29, 0);
      const fore = box(0.108, 0.3, 0.122, SKIN); fore.position.set(0, -0.15, 0); // (a heavy bare forearm)
      const hand = box(0.095, 0.11, 0.105, SKIN); hand.position.set(0, -0.34, 0.01);
      elbow.add(fore, hand);
      if (s > 0) { const watch = box(0.114, 0.03, 0.128, '#2b2f36'); watch.position.set(0, -0.27, 0); elbow.add(watch); } // (a pilot's watch, left wrist)
      shoulder.add(upper, cuff, elbow);
      shoulder.userData.elbow = elbow;
      captain.add(shoulder);
      captainArms.push(shoulder);
      part(0.15, 0.02, 0.17, s * 0.19, 1.452, 0, '#151c29'); // an epaulette
      part(0.11, 0.012, 0.006, s * 0.115, 1.335, 0.127, SHIRT_SH); // a chest pocket's flap
    }
    part(0.5, 0.31, 0.25, 0, 1.3, 0, SHIRT); // the chest: broad
    part(0.4, 0.06, 0.23, 0, 1.17, 0, SHIRT); // ...narrowing
    part(0.37, 0.24, 0.21, 0, 1.03, 0, SHIRT); // ...to the waist: a V
    part(0.38, 0.07, 0.215, 0, 0.885, 0, DARK); // the belt
    part(0.05, 0.035, 0.008, 0, 0.885, 0.11, GOLD); // ...its buckle
    part(0.3, 0.05, 0.19, 0, 1.465, 0, SHIRT); // the shoulders' slope up to the collar
    part(0.055, 0.4, 0.012, 0, 1.23, 0.128, DARK); // the tie
    part(0.1, 0.016, 0.005, 0.115, 1.385, 0.128, GOLD); // the wings over the left pocket
    part(0.008, 0.05, 0.008, 0.145, 1.345, 0.13, DARK); // a pen in the pocket
    headFrom = captain.children.length;
    {
      const HAIR = '#141416', LIP = '#9a634f', EYE = '#2b2622';
      part(0.2, 0.14, 0.2, 0, 1.715, 0.01, SKIN); // the face and skull, brow to cheekbones
      part(0.192, 0.065, 0.19, 0, 1.615, 0.012, SKIN_SH); // the jaw: square and heavy, face-wide
      for (const x of [-1, 1]) part(0.03, 0.05, 0.07, x * 0.088, 1.632, 0.03, SKIN_SH); // ...its corners, hard
      part(0.15, 0.045, 0.012, 0, 1.623, 0.106, SKIN); // ...its front: the cheeks run down
      part(0.09, 0.032, 0.03, 0, 1.595, 0.1, SKIN_SH); // the chin, strong
      part(0.13, 0.17, 0.12, 0, 1.53, 0.0, SKIN); // the neck: thick, one piece from the collar up into the jaw
      part(0.17, 0.06, 0.15, 0, 1.49, 0.0, SHIRT); // the shirt collar, up round the neck
      for (const x of [-1, 1]) { const pt = part(0.055, 0.05, 0.01, x * 0.035, 1.49, 0.078, SHIRT); pt.rotation.z = x * 0.6; } // its points
      part(0.035, 0.03, 0.014, 0, 1.475, 0.08, DARK); // the tie's knot
      for (const x of [-1, 1]) {
        part(0.018, 0.045, 0.04, x * 0.108, 1.7, 0.0, SKIN); // an ear
        const brow = part(0.056, 0.015, 0.012, x * 0.047, 1.751, 0.112, HAIR); // a brow: thick, low, nearly straight
        brow.rotation.z = x * -0.06;
        capEyes.push(part(0.038, 0.012, 0.006, x * 0.045, 1.729, 0.111, '#f2eee6')); // the white of an eye: narrow
        capEyes.push(part(0.016, 0.012, 0.006, x * 0.042, 1.729, 0.114, EYE)); // the iris, dark
        part(0.044, 0.009, 0.008, x * 0.045, 1.737, 0.114, '#2a1d17'); // a heavy upper lid, low: half-lidded, unbothered
        part(0.03, 0.004, 0.004, x * 0.046, 1.719, 0.112, SKIN_SH); // the line under the eye
      }
      part(0.028, 0.046, 0.028, 0, 1.7, 0.118, SKIN); // the nose, straight and strong
      part(0.032, 0.01, 0.02, 0, 1.681, 0.122, SKIN_SH); // ...its tip and nostrils, in shadow
      // the mouth, in two lips (Mond 2026-11-25: "make the Captain's mouth move"): the upper one still, the lower one
      // drops in syllables while his line is up, the dark inside between them (shut: lips together, inside gone)
      part(0.05, 0.006, 0.006, 0, 1.6565, 0.113, LIP);
      capLowLip = part(0.044, 0.006, 0.006, 0, 1.6515, 0.113, LIP);
      capMouthIn = part(0.04, 0.016, 0.004, 0, 1.652, 0.112, '#4a1c1c');
      capMouthIn.scale.y = 0.05;
      part(0.012, 0.006, 0.006, 0.029, 1.6595, 0.113, LIP); // ...one corner up: a one-sided smile
      part(0.01, 0.006, 0.006, -0.028, 1.656, 0.113, LIP); // ...the other level
      // black hair, short and messy, showing round the cap: strands over the forehead, ragged at the ears and the nape
      part(0.212, 0.035, 0.212, 0, 1.79, 0.0, HAIR); // on top (under the cap)
      part(0.21, 0.085, 0.035, 0, 1.74, -0.096, HAIR); // at the back
      // (short strands under the cap's peak, stopping above the brows: longer ones read as sunglasses at this scale)
      for (const [x, len, rz] of [[-0.07, 0.024, 0.3], [-0.035, 0.016, -0.15], [0.0, 0.026, 0.2], [0.036, 0.018, -0.3], [0.068, 0.022, -0.2]]) {
        const st = part(0.026, len, 0.012, x, 1.792 - len / 2, 0.113, HAIR); st.rotation.z = rz; // a strand falling forward (its front 8 mm proud of the face: flush, the two z-fight and the fringe flickers)
      }
      for (const x of [-1, 1]) {
        part(0.02, 0.05, 0.13, x * 0.105, 1.775, -0.025, HAIR); // over the ear
        for (const [z, len] of [[0.03, 0.035], [-0.02, 0.05], [-0.07, 0.04]]) { const t = part(0.016, len, 0.03, x * 0.106, 1.755 - len / 2, z, HAIR); t.rotation.x = 0.2; } // ragged ends
      }
      for (const [x, len] of [[-0.07, 0.03], [-0.02, 0.045], [0.03, 0.025], [0.075, 0.04]]) part(0.045, len, 0.03, x, 1.7 - len / 2, -0.098, HAIR); // the nape, uneven
    }
    // the pilot's cap, worn straight, and four gold bars on each shoulder
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.085, 24), new THREE.MeshLambertMaterial({ color: '#1b2638' }));
    cap.position.set(0, 1.835, 0);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.122, 0.022, 24), new THREE.MeshLambertMaterial({ color: '#c9a646' }));
    band.position.set(0, 1.805, 0);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.144, 0.13, 0.03, 24), new THREE.MeshLambertMaterial({ color: '#f2f2ee' }));
    crown.position.set(0, 1.89, 0); // (the white top of an airline captain's cap)
    const peak = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.08), new THREE.MeshLambertMaterial({ color: '#0d131b' }));
    peak.position.set(0, 1.795, 0.14);
    peak.rotation.x = 0.18;
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.006), new THREE.MeshLambertMaterial({ color: GOLD }));
    badge.position.set(0, 1.84, 0.127);
    captain.add(cap, band, crown, peak, badge);
    // everything from the jaw up turns on the neck (the neck, the collar and the knot stay with the body)
    for (const m of captain.children.slice(headFrom)) if (m.position.y >= 1.585) { m.position.y -= NECK_Y; capHead.add(m); }
    capHead.position.set(0, NECK_Y, 0);
    captain.add(capHead);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.006, 0.012), new THREE.MeshLambertMaterial({ color: GOLD }));
      bar.position.set(s * 0.19, 1.464, -0.045 + i * 0.03);
      captain.add(bar);
    }
  }
  captain.position.set(CAPT.x, 0, CAPT.z);
  captain.rotation.y = Math.PI / 2 - 0.5; // (models face +Z: toward +X, the crew, and a little toward the table's middle)
  captain.visible = false;
  root.add(captain);
  // His own trolley (Mond 2026-11-25: "really carried and really dragged"): it stands at his right while he talks;
  // when he leaves he takes its handle and drags it behind him on its wheels, that arm held back instead of swinging.
  // (crew-trolley: its wheels and handle at its back, -Z: dragged, its back is down and toward him)
  const capBag = lib ? lib.mesh('crew-trolley') : null;
  const CAP_ARM = 0.33, CAP_HAND = [-0.29, 1.41 - 0.63 * Math.cos(CAP_ARM), -0.63 * Math.sin(CAP_ARM)]; // the right arm back, and its hand (his frame)
  const BAG_AXLE = new THREE.Vector3(0, 0.035, -0.09), BAG_L = 0.975, BAG_TILT = Math.acos((CAP_HAND[1] - BAG_AXLE.y) / BAG_L);
  const bagStand = new THREE.Matrix4(), bagDrag = new THREE.Matrix4(), _cm = new THREE.Matrix4();
  const _p0 = new THREE.Vector3(), _p1 = new THREE.Vector3(), _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _s1 = new THREE.Vector3(1, 1, 1), _cq = new THREE.Quaternion(), _cy = new THREE.Vector3(0, 1, 0);
  if (capBag) {
    capBag.matrixAutoUpdate = false;
    capBag.visible = false;
    root.add(capBag);
    const up = new THREE.Vector3(0, Math.cos(BAG_TILT), Math.sin(BAG_TILT)), front = new THREE.Vector3(0, Math.sin(BAG_TILT), -Math.cos(BAG_TILT));
    bagDrag.makeBasis(new THREE.Vector3().crossVectors(up, front), up, front);
    const axle = new THREE.Vector3(CAP_HAND[0], BAG_AXLE.y, CAP_HAND[2] - BAG_L * Math.sin(BAG_TILT)); // the wheels: behind the hand, on the floor
    bagDrag.setPosition(axle.sub(BAG_AXLE.clone().applyMatrix4(bagDrag)));
    bagStand.makeTranslation(-0.52, 0, -0.05);
  }
  /** His bag this frame: standing by him (where he stood to talk), or behind him as he walks (k 0 to 1: taking it up). */
  function capBagFrame(k) {
    if (!capBag) return;
    capBag.visible = captain.visible;
    _cm.compose(_p0.set(CAPT.x, 0, CAPT.z), _cq.setFromAxisAngle(_cy, CAPT_YAW), _s1).multiply(bagStand).decompose(_p0, _q0, _s1);
    if (k > 0) {
      _cm.compose(_p1.set(captain.position.x, 0, captain.position.z), _cq.setFromAxisAngle(_cy, captain.rotation.y), _s1).multiply(bagDrag).decompose(_p1, _q1, _s1); // (the wheels stay on the floor: not his bob)
      _p0.lerp(_p1, k); _q0.slerp(_q1, k);
    }
    capBag.matrix.compose(_p0, _q0, _s1);
  }
  const says = canvasPlane(1.3, 0.42, { ppm: 360, transparent: true });
  says.mesh.position.set(CAPT.x + 0.05, 2.2, CAPT.z);
  says.mesh.rotation.y = Math.PI / 2;
  says.mesh.visible = false;
  root.add(says.mesh);
  let saidSince = null, lastSnap = null, walkFrom = null, gone = false;
  // When he has said his part (or the Purser takes the crew before he is done), he walks to the aircraft ahead of the
  // crew, as the pilots do (Mond 2026-11-24): round behind the crew at the table, out of the door, down the jet bridge.
  const CAPT_SPEED = 1.3, CAPT_BRIDGE = BRIDGE.x1 - 0.8;
  // (behind the crew's spots along the wall, then between the R2 spot and the crew's bags by the door: clear of both)
  const capPath = [[CAPT.x, CAPT.z], [CAPT.x, R.z1 - 0.8], [-9.4, R.z1 - 0.8], [-8.9, -3.1], [R.x1 + 0.3, dz], [CAPT_BRIDGE, dz]];
  const capLegs = capPath.slice(1).map((p, i) => Math.hypot(p[0] - capPath[i][0], p[1] - capPath[i][1]));
  // At the start he walks in (Mond 2026-11-25: "the Captain walks in from the door and stands at the front", then
  // "captain should coming from the door"): from the terminal, along the glass fixed link, in at the crew room's own
  // door (it opens for him and shuts behind him: doorFrame), behind the L side of the table to the screen, his trolley in
  // tow; there he parks it at his side and turns to the crew. Timed from the flight's clock, so every screen (one
  // joining late too) shows him at the same point, or already standing.
  // (straight through the door a little east of its middle, so he and the trolley at his right both clear the jambs;
  // between the lockers and the L spots, then up the screen end: .tmp/capdoor_sim.py checks it against all of them)
  const inPath = [[TD.x + 0.08, R.z0 - 3.4], [TD.x + 0.08, R.z0 + 0.9], [-9.3, R.z0 + 1.2], [-11.55, R.z0 + 1.2], [CAPT.x, R.z0 + 2.1], [CAPT.x, CAPT.z]];
  const inLegs = inPath.slice(1).map((p, i) => Math.hypot(p[0] - inPath[i][0], p[1] - inPath[i][1]));
  const IN_LEN = inLegs.reduce((a, b) => a + b, 0);
  // how far along it he passes the wall's link face; the door opens over the 1.4 m before he is 1.2 m from it (the leaf
  // out of his way before he reaches its swing) and shuts over the 1.4 m after he is 1.6 m in (his trolley all in by 1.3)
  const IN_DOOR = (() => {
    const zw = R.z0 - T;
    for (let i = 0, acc = 0; i < inLegs.length; acc += inLegs[i++]) {
      const z0 = inPath[i][1], z1 = inPath[i + 1][1];
      if (z0 < zw && z1 >= zw) return acc + (inLegs[i] * (zw - z0)) / (z1 - z0);
    }
    return 0;
  })();
  const DOOR_OPEN = (100 * Math.PI) / 180;
  /** The terminal door, for the Captain d metres along his way in (null: nobody coming, shut). */
  function doorFrame(d) {
    tdLeaf.rotation.y = d == null ? 0 : DOOR_OPEN * _sm(IN_DOOR - 2.6, IN_DOOR - 1.2, d) * (1 - _sm(IN_DOOR + 1.6, IN_DOOR + 3.0, d));
  }
  const IN_AT = 1.0, IN_TURN = 1.6; // seconds into the briefing phase when he sets off (the crew are at their spots); his turn to the crew
  const IN_WALK = IN_LEN / CAPT_SPEED + 0.7; // (a ramp up to speed and one back down: RAMP)
  let clock = null, clockSnap = null, inFrom = 0, inState = null; // inState: null (no briefing), 'out', 'walk', 'turn', 'here'
  /** Flight seconds now, from the last snapshot's clock (re-set only when it is off by more than a moment: no jitter). */
  const flightT = (now) => clock.t + ((now - clock.at) / 1000) * clock.speed;
  function setClock(s) {
    if (s === clockSnap || s?.now == null) return;
    clockSnap = s;
    const f = s.flight, t = ((s.now - f.startedAt) / 1000) * f.speed + f.skipped, at = performance.now();
    if (!clock || Math.abs(flightT(at) - t) > 0.3) clock = { t, at, speed: f.speed || 1 };
  }
  // He looks at the crew while he talks, the way a good speaker does (Mond 2026-11-25: "calm but warm, like a good
  // Captain, looking from one to another; not following you all the time"): he rests his eyes on one crew member for a
  // few seconds, then another, in no fixed order; now and then a glance at the screen he is talking about, or at the
  // table as a whole. Where he looks is fixed when he looks there: he does not track you as you move. Turns are slow.
  // Walking out, he looks where he goes.
  let meId = null, lastGaze = 0, gaze = null; // gaze: { until (ms), at: [x, y, z] root frame }
  const _gw = new THREE.Vector3();
  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }; // (same on every screen)
  function nextGaze(now, viewer) {
    const crew = (lastSnap?.seats ?? []).filter((x) => x.player);
    const n = (gaze?.n ?? 0) + 1, r = hash(n), r2 = hash(n + 0.5);
    let at, hold = 2200 + r2 * 1800; // (2.2-4 s on someone: long enough to be meant, short enough not to stare)
    if (r < 0.14) { at = [face.mesh.position.x, face.mesh.position.y, face.mesh.position.z]; hold = 1100 + r2 * 600; } // the screen
    else if (r < 0.26 || !crew.length) { at = [CREW_ROOM.table.x, 1.25, CREW_ROOM.table.z]; hold = 1200 + r2 * 900; } // the table, all of them
    else {
      let i = Math.floor(hash(n + 0.25) * crew.length);
      if (crew.length > 1 && crew[i].station === gaze?.who) i = (i + 1) % crew.length; // (someone else than just now)
      const who = crew[i];
      if (who.player === meId && viewer) { root.worldToLocal(_gw.copy(viewer)); at = _gw.toArray(); } // (my eyes, as they are now)
      else { const sp = ROOM_SPOT[who.station]; at = [sp.x, 1.6, sp.z]; }
      gaze = { n, until: now + hold, at, who: who.station };
      return;
    }
    gaze = { n, until: now + hold, at, who: null };
  }
  const CAPT_YAW = Math.PI / 2 - 0.5; // (where he faces at the screen: drawCaptain)
  function gazeFrame(now, viewer) {
    let yaw = 0, pitch = 0, body = CAPT_YAW;
    const standing = walkFrom == null && inState === 'here'; // (waiting for the briefing too: his eyes on the crew coming in)
    if (!standing) gaze = null;
    else {
      if (!gaze || now >= gaze.until) nextGaze(now, viewer);
      const [gx, gy, gz] = gaze.at;
      const dx = gx - captain.position.x, dz = gz - captain.position.z, dy = gy - (NECK_Y + 0.12);
      let turn = Math.atan2(dx, dz) - CAPT_YAW; // (from where he stands facing, root frame)
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      // the head turns up to 0.8 rad; past that his shoulders come round too (someone beside him, not in front)
      const shoulders = Math.max(-0.9, Math.min(0.9, turn - Math.max(-0.8, Math.min(0.8, turn))));
      body = CAPT_YAW + shoulders;
      yaw = Math.max(-1.1, Math.min(1.1, turn - shoulders));
      pitch = Math.max(-0.4, Math.min(0.4, -Math.atan2(dy, Math.hypot(dx, dz))));
      if (talkingNow) pitch += 0.035 * Math.max(0, Math.sin(now / 1000 * 2.7)); // (small nods on the words he leans on)
    }
    const dt = lastGaze ? Math.min(0.1, (now - lastGaze) / 1000) : 0.1;
    lastGaze = now;
    const k = Math.min(1, dt * 2.6); // (an unhurried turn of the head: calm, not a snap)
    capHead.rotation.y += (yaw - capHead.rotation.y) * k;
    capHead.rotation.x += (pitch - capHead.rotation.x) * k;
    if (standing) captain.rotation.y += (body - captain.rotation.y) * k * 0.5; // (the shoulders follow, slower still)
  }
  // Standing at the screen he is alive, not a statue (Mond 2026-11-25: "realistic, small motions"): he breathes, shifts
  // his weight from one leg to the other now and then, and talks with his hands, a hand coming up with his words on
  // some lines (one hand or the other, never both flailing) and going back down when he pauses.
  const _sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let idleK = 0;
  function idleFrame(now) {
    const t = now / 1000;
    idleK = Math.min(1, idleK + 0.02); // (eases in after a walk or a reset)
    const breath = Math.sin(t * 1.6); // (about 15 breaths a minute)
    capHead.position.y = NECK_Y + breath * 0.0025;
    // weight on one leg, then the other, every few seconds; the free knee bends a touch, the hips slide over
    const shift = Math.sin(t * 0.55) * 0.6 + Math.sin(t * 0.21) * 0.4;
    const side = shift * 0.012 * idleK, yaw = captain.rotation.y;
    captain.position.x = CAPT.x + Math.cos(yaw) * side;
    captain.position.z = CAPT.z - Math.sin(yaw) * side;
    captain.position.y = 0;
    captainLegs.forEach((h, j) => {
      const free = Math.max(0, (j ? 1 : -1) * shift); // (the leg not carrying him)
      h.rotation.x = -0.04 * free * idleK;
      h.userData.knee.rotation.x = (0.03 + 0.1 * free) * idleK;
    });
    // the hands: which one (if any) talks on this line, and how high, from where he is in it
    let gest = [0, 0];
    if (talkingNow && saidSince != null) {
      const tt = (now - saidSince) / 1000, line = Math.floor(tt / 6.5), inLine = tt % 6.5;
      const which = line % 3 === 2 ? -1 : line % 2; // (every third line: hands down)
      if (which >= 0) gest[which] = _sm(0.5, 1.2, inLine) * (1 - _sm(3.6, 4.6, inLine));
    }
    captainArms.forEach((sh, j) => {
      const g = (sh.userData.g ??= 0) + (gest[j] - (sh.userData.g ?? 0)) * 0.08; // (eased: no snapping up)
      sh.userData.g = g;
      const beat = Math.sin(t * 3.1 + j) * 0.09 * g; // (the hand moves with the words)
      sh.rotation.x = (-0.18 * g + Math.sin(t * 1.6 + j) * 0.01) * idleK;
      sh.rotation.z = ((j ? 1 : -1) * (0.04 + 0.12 * g) + breath * 0.008 * (j ? 1 : -1)) * idleK;
      sh.userData.elbow.rotation.x = (-0.12 - 1.15 * g + beat) * idleK;
      sh.userData.elbow.rotation.y = (j ? -1 : 1) * 0.35 * g * idleK; // (the palm turns in a little toward the crew)
    });
  }
  // He blinks every few seconds, now and then twice (the same eyes on every screen is fine: nobody compares)
  let blinkAt = 0;
  function blinkFrame(now) {
    if (!blinkAt) blinkAt = now + 2000;
    const d = now - blinkAt;
    const shut = d >= 0 && d < 130 ? 1 - Math.abs(d - 65) / 65 : 0;
    for (const e of capEyes) e.scale.y = 1 - 0.9 * shut;
    if (d >= 130) blinkAt = now + (Math.random() < 0.15 ? 180 : 2600 + Math.random() * 2600);
  }
  /** His mouth moves with the line in his bubble: syllables, a pause between phrases, shut once it is said. */
  let lipY = null, inY = null, talkingNow = false;
  function mouthFrame(now) {
    let open = 0;
    if (says.mesh.visible && saidSince != null) {
      const tt = (now - saidSince) / 1000, inLine = tt % 6.5; // (a line every 6.5 s: drawCaptain)
      const talking = inLine < 5.2 && Math.sin(tt * 1.7) > -0.75; // (he finishes before the next line, and breathes)
      if (talking) open = Math.max(0, 0.15 + 0.85 * (0.5 + 0.5 * Math.sin(tt * 13) * Math.sin(tt * 4.1 + 1)));
      talkingNow = talking;
    } else talkingNow = false;
    // (from where each piece was built: they live in the head's frame now, which turns on the neck)
    lipY ??= capLowLip.position.y; inY ??= capMouthIn.position.y + 0.0015;
    capLowLip.position.y = lipY - open * 0.02; // (2 cm at most: it has to read from across the table)
    capMouthIn.scale.y = Math.max(0.05, open * 1.6);
    capMouthIn.position.y = inY - open * 0.01;
  }
  // A walk, not a slide: he speeds up over his first steps, his stride follows the ground he covers (no feet skating),
  // the knee bends as the leg swings through, the arms swing against the legs, the body is lowest with the feet apart
  // and sways a little over the standing foot, and he turns into each corner rather than snapping round it.
  const STRIDE = 1.3, RAMP = 0.7; // metres per two steps; seconds to get up to speed
  let walkT = 0, walkYaw = null;
  function walkCaptain(now) {
    const t = (now - walkFrom) / 1000;
    const d = t < RAMP ? (CAPT_SPEED * t * t) / (2 * RAMP) : CAPT_SPEED * (t - RAMP / 2);
    const swing = Math.min(1, t / RAMP); // (small steps while he gets going)
    if (!walkAlong(capPath, capLegs, d, swing, swing, now)) return false; // (at the aircraft: on board ahead of the crew)
    capBagFrame(_sm(0, RAMP, t));
    return true;
  }
  /** One frame of his walk, d metres along a path (in or out): swing 0-1 how big his steps are, hold 0-1 how far back
   *  the trolley's handle has his right arm. False once he is past its end. */
  function walkAlong(path, legs, d, swing, hold, now) {
    idleK = 0;
    const dt = walkT ? Math.min(0.1, (now - walkT) / 1000) : 0;
    walkT = now;
    const phase = (d / STRIDE) * Math.PI * 2;
    for (let i = 0; i < legs.length; i++) {
      if (d > legs[i]) { d -= legs[i]; continue; }
      const [x0, z0] = path[i], [x1, z1] = path[i + 1], u = d / legs[i];
      // look ahead: in the last half metre of a leg he is already turning into the next one
      const ahead = path[i + 2] && legs[i] - d < 0.5 ? (0.5 - (legs[i] - d)) / 0.5 : 0;
      let want = Math.atan2(x1 - x0, z1 - z0); // (he faces +Z: toward where he goes)
      if (ahead) { const [x2, z2] = path[i + 2]; const next = Math.atan2(x2 - x1, z2 - z1); want += Math.atan2(Math.sin(next - want), Math.cos(next - want)) * ahead * 0.5; }
      walkYaw ??= captain.rotation.y;
      walkYaw += Math.atan2(Math.sin(want - walkYaw), Math.cos(want - walkYaw)) * Math.min(1, dt * 7);
      captain.rotation.y = walkYaw;
      const sp = Math.sin(phase), cp = Math.cos(phase);
      captainLegs.forEach((h, j) => {
        const sg = j ? -1 : 1, a = sg * sp * 0.36 * swing; // (+: the leg back)
        h.rotation.x = a;
        h.userData.knee.rotation.x = 0.75 * swing * Math.max(0, -sg * cp) ** 1.4 + 0.05; // (bent on the way through)
      });
      captainArms.forEach((sh, j) => {
        const a = -(j ? -1 : 1) * sp * 0.3 * swing; sh.rotation.z = (j ? 1 : -1) * 0.04;
        if (!j && capBag) { sh.rotation.x = CAP_ARM * hold; sh.userData.elbow.rotation.x = -0.04; return; } // (the right hand has the trolley's handle: back, and still)
        sh.rotation.x = a; sh.userData.elbow.rotation.x = -0.18 - Math.max(0, -a) * 0.5;
      });
      const side = Math.sin(phase) * 0.018 * swing; // (over the standing foot)
      captain.position.set(x0 + (x1 - x0) * u + Math.cos(walkYaw) * side, -0.022 * Math.abs(sp) * swing + 0.022 * swing * 0.5, z0 + (z1 - z0) * u - Math.sin(walkYaw) * side);
      capHead.rotation.z = -side * 1.2; // (the head stays level: it rides against the sway)
      return true;
    }
    return false;
  }
  // Walking in, the trolley trails his hand on its wheels (it follows where the hand has been: round a corner it cuts
  // in, it does not swing out through the door's jamb); at the screen it comes round beside him as he turns.
  const BAG_ELL = BAG_L * Math.sin(BAG_TILT); // (the hand to the wheels, along the floor)
  const bagDragH = new THREE.Matrix4().makeTranslation(-CAP_HAND[0], 0, -CAP_HAND[2]).multiply(bagDrag); // (bagDrag, from his hand)
  const trail = { x: null, z: null }, _inv = new THREE.Matrix4(), _bl = { p: new THREE.Vector3(), q: new THREE.Quaternion(), m: new THREE.Matrix4() };
  let turnFrom = null; // { yaw, p, q }: where he and the trolley (in his frame) were when he stopped
  function trailBag() {
    if (!capBag) return;
    const yaw = captain.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
    const hx = captain.position.x + CAP_HAND[0] * c + CAP_HAND[2] * s, hz = captain.position.z - CAP_HAND[0] * s + CAP_HAND[2] * c;
    if (trail.x == null) { trail.x = hx - s * BAG_ELL; trail.z = hz - c * BAG_ELL; } // (straight behind him)
    const vx = hx - trail.x, vz = hz - trail.z, n = Math.hypot(vx, vz) || 1;
    trail.x = hx - (vx / n) * BAG_ELL; trail.z = hz - (vz / n) * BAG_ELL;
    capBag.matrix.compose(_p1.set(hx, 0, hz), _cq.setFromAxisAngle(_cy, Math.atan2(vx, vz)), _s1.set(1, 1, 1)).multiply(bagDragH);
    capBag.visible = captain.visible;
  }
  /** His way in, from the flight clock: off the aircraft and along inPath, then the turn to the crew; 'here' after. */
  function walkIn(now) {
    const t = (flightT(now) - inFrom) / (clock.speed || 1); // (seconds he has been walking: real ones)
    if (t < 0) { captain.visible = false; if (capBag) capBag.visible = false; inState = 'out'; doorFrame(null); return; } // (still in the terminal)
    captain.visible = !gone;
    if (t < IN_WALK) {
      // up to speed over his first steps, and back down into his last ones (he stops, he does not skid to a halt)
      const d = Math.min(IN_LEN - 1e-6, t < RAMP ? (CAPT_SPEED * t * t) / (2 * RAMP) : t > IN_WALK - RAMP ? IN_LEN - (CAPT_SPEED * (IN_WALK - t) ** 2) / (2 * RAMP) : CAPT_SPEED * (t - RAMP / 2));
      if (inState !== 'walk') { // (setting off, or joining while he is on his way: facing the way he goes, the trolley behind)
        let k = 0, dd = d; while (k < inLegs.length - 1 && dd > inLegs[k]) dd -= inLegs[k++];
        walkYaw = Math.atan2(inPath[k + 1][0] - inPath[k][0], inPath[k + 1][1] - inPath[k][1]); walkT = 0; trail.x = null; inState = 'walk';
      }
      walkAlong(inPath, inLegs, d, Math.min(1, t / RAMP, (IN_WALK - t) / RAMP), 1, now);
      trailBag();
      doorFrame(d);
      return;
    }
    // at the screen: he lets go of the handle and turns to the crew, two small steps round on the spot, and the
    // trolley comes round with him to stand at his side (in his frame: from behind him to where it stands)
    if (inState !== 'turn') {
      doorFrame(null); // (shut behind him)
      walkYaw ??= Math.atan2(CAPT.x - inPath.at(-2)[0], CAPT.z - inPath.at(-2)[1]); // (joining now: as he would have come up the last leg)
      captain.position.set(CAPT.x, 0, CAPT.z); captain.rotation.y = walkYaw; capHead.rotation.z = 0;
      if (inState !== 'walk') { trail.x = null; trailBag(); } // (the trolley as it would be: straight behind him)
      if (capBag) {
        _cm.compose(_p0.set(CAPT.x, 0, CAPT.z), _cq.setFromAxisAngle(_cy, walkYaw), _s1.set(1, 1, 1));
        _inv.copy(_cm).invert().multiply(capBag.matrix).decompose(_bl.p, _bl.q, _s1);
      }
      turnFrom = { yaw: walkYaw, p: _bl.p.clone(), q: _bl.q.clone() };
      inState = 'turn';
    }
    const u = Math.min(1, (t - IN_WALK) / IN_TURN), s = _sm(0, 1, u);
    const yaw = turnFrom.yaw + Math.atan2(Math.sin(CAPT_YAW - turnFrom.yaw), Math.cos(CAPT_YAW - turnFrom.yaw)) * s;
    captain.position.set(CAPT.x, 0, CAPT.z);
    captain.rotation.y = yaw;
    captainLegs.forEach((h, j) => { // (a foot lifts and comes round, then the other)
      const lift = Math.max(0, Math.sin(Math.min(1, u * 1.15) * Math.PI * 2 + j * Math.PI)) * (1 - _sm(0.75, 1, u));
      h.rotation.x = -0.12 * lift; h.userData.knee.rotation.x = 0.05 * (1 - u) + 0.3 * lift;
    });
    const letGo = _sm(0.3, 0.85, u); // (from the walk's last pose: the right arm back on the handle, the left one hanging)
    captainArms.forEach((sh, j) => {
      sh.rotation.z = (j ? 1 : -1) * 0.04 * (1 - letGo);
      sh.rotation.x = !j && capBag ? CAP_ARM * (1 - letGo) : 0;
      sh.userData.elbow.rotation.x = (!j && capBag ? -0.04 : -0.18) * (1 - letGo);
    });
    if (capBag) {
      const k = _sm(0, 0.9, u);
      bagStand.decompose(_p1, _q1, _s1);
      _p1.lerpVectors(turnFrom.p, _p1, k); _q0.copy(turnFrom.q).slerp(_q1, k);
      _bl.m.compose(_p1, _q0, _s1.set(1, 1, 1));
      capBag.matrix.compose(_p0.set(CAPT.x, 0, CAPT.z), _cq.setFromAxisAngle(_cy, yaw), _s1).multiply(_bl.m);
      capBag.visible = captain.visible;
    }
    if (u < 1) return;
    // standing with the crew: his idle life eases in from here (idleK), his eyes on them
    inState = 'here'; walkYaw = null; walkT = 0; turnFrom = null; idleK = 0;
    captain.rotation.y = CAPT_YAW; // (the same way round, wound back: the gaze eases from here, not the long way round)
    captainArms.forEach((a) => a.rotation.set(0, 0, 0));
    capBagFrame(0);
  }
  setInterval(() => { if (captain.visible) drawCaptain(lastSnap); }, 500);
  function drawCaptain(s) {
    lastSnap = s;
    const b = s?.flight?.world?.briefing, lines = s?.flight?.world?.story?.captain;
    const here = s?.flight?.phase?.id === 'briefing' && !!lines; // (from the phase's start: he walks in before it starts)
    if (!here) { // (a new flight: back at the screen, waiting for the next briefing)
      captain.visible = says.mesh.visible = false; saidSince = walkFrom = null; gone = false;
      if (capBag) capBag.visible = false;
      captain.position.set(CAPT.x, 0, CAPT.z); captain.rotation.y = Math.PI / 2 - 0.5;
      captainLegs.forEach((h) => { h.rotation.x = 0; h.userData.knee.rotation.x = 0; }); captainArms.forEach((a) => { a.rotation.set(0, 0, 0); a.userData.elbow.rotation.set(0, 0, 0); a.userData.g = 0; });
      capHead.rotation.z = 0; walkT = 0; walkYaw = null;
      inState = null; clock = clockSnap = null; turnFrom = null; trail.x = null;
      doorFrame(null);
      return;
    }
    setClock(s);
    if (inState == null) { inFrom = s.flight.phase.startsAt + IN_AT; walkIn(performance.now()); } // (where he is on his way in, now)
    if (inState !== 'here') { says.mesh.visible = false; return; } // (on his way in: tick() walks him; his lines wait for him)
    captain.visible = !gone;
    if (!b?.started) { says.mesh.visible = false; if (walkFrom == null) capBagFrame(0); return; } // (standing with the crew until it starts)
    if (walkFrom == null) capBagFrame(0);
    saidSince ??= performance.now();
    const k = Math.floor((performance.now() - saidSince) / 6500); // (a line every 6.5 s, then he has said his part)
    if ((k >= lines.length || b.go) && walkFrom == null) walkFrom = performance.now();
    says.mesh.visible = k < lines.length && walkFrom == null;
    if (!says.mesh.visible) return;
    const line = L(lines[k]);
    says.draw(`${k}|${lang}|${fontsIn}`, (ctx, px) => {
      const W = says.canvas.width, Hh = says.canvas.height;
      ctx.fillStyle = 'rgba(255, 253, 247, 0.96)';
      ctx.beginPath(); ctx.roundRect(2, 2, W - 4, Hh - px(0.05), px(0.03)); ctx.fill();
      ctx.beginPath(); ctx.moveTo(W / 2 - px(0.03), Hh - px(0.052)); ctx.lineTo(W / 2, Hh - 2); ctx.lineTo(W / 2 + px(0.03), Hh - px(0.052)); ctx.fill();
      text(ctx, th ? 'กัปตัน' : 'Captain', px(0.05), px(0.06), { font: SANS, weight: 700, size: px(0.05), color: C.coral, align: 'left' });
      wrap(ctx, line, px(0.05), px(0.15), W - px(0.1), px(0.075), { font: SANS, weight: 600, size: px(0.058), color: '#1f2733' });
    });
  }
  function wrap(ctx, str, x, y, maxW, lh, o) {
    ctx.font = `${o.weight} ${o.size}px ${o.font}`;
    const words = th && typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter('th', { granularity: 'word' }).segment(str)].map((x) => x.segment) : th ? [...str] : str.split(' '); // (Thai breaks between words, not letters)
    let lineS = '', yy = y;
    for (const wd of words) {
      const next = th ? lineS + wd : (lineS ? `${lineS} ${wd}` : wd);
      if (ctx.measureText(next).width > maxW && lineS) { text(ctx, lineS, x, yy, { ...o, align: 'left' }); lineS = th ? wd : wd; yy += lh; }
      else lineS = next;
    }
    if (lineS) text(ctx, lineS, x, yy, { ...o, align: 'left' });
  }

  // ------------------------------------------------------------------ drawing from the snapshot
  const th = lang === 'th';
  let fontsIn = false;
  fontsReady.then(() => { fontsIn = true; });
  // the crew room screen: Fortal Airways' departure board for today's flight, the crew, and what happens now
  function drawScreen(s, myId) {
    const w = s?.flight?.world, st = w?.story, b = w?.briefing;
    const seats = s?.seats ?? [];
    const answered = b?.answered ?? {};
    const signing = (s?.seats ?? []).some((x) => x.player && !b?.signed?.[x.station]); // (the crew sign in before it starts)
    const mode = !s || s.phase === 'lobby' ? 'lobby' : !b?.started && signing ? 'sign' : !b?.started ? 'wait' : b.go ? 'go' : STATIONS.every((x) => answered[x]) ? 'ready' : 'quiz';
    const sig = JSON.stringify([mode, st?.flight, st?.turb, seats.map((x) => [x.station, x.playerName]), answered, s?.phase, lang, fontsIn]);
    face.draw(sig, (ctx, px) => {
      const W = face.canvas.width, Hh = face.canvas.height;
      const B = { font: BOARD, weight: 800 }, S = { font: SANS, weight: 600 };
      ctx.fillStyle = C.board;
      ctx.fillRect(0, 0, W, Hh);
      ctx.fillStyle = C.coral;
      ctx.fillRect(0, 0, W, px(0.014));
      // the header strip: mark, airline, flight number
      drawMark(ctx, px(0.05), px(0.03), px(0.07));
      ctx.letterSpacing = `${Math.round(px(0.006))}px`;
      text(ctx, 'FORTAL AIRWAYS', px(0.135), px(0.066), { ...B, size: px(0.05), color: C.ink, align: 'left' });
      text(ctx, st?.flight ?? '', W - px(0.05), px(0.066), { font: SANS, weight: 700, size: px(0.04), color: C.dim, align: 'right' });
      ctx.letterSpacing = '0px';
      ctx.fillStyle = C.rule;
      ctx.fillRect(0, px(0.115), W, 2);
      if (mode === 'lobby') {
        text(ctx, t('roomTitle'), W / 2, px(0.38), { ...B, size: px(0.09), color: C.ink });
        text(ctx, t('roomLobby'), W / 2, px(0.5), { ...S, size: px(0.042), color: C.dim, max: W - px(0.1) });
        return;
      }
      // the flight: route big, like a departures line
      const route = st ? `${L(st.from)}  →  ${L(st.to)}` : '';
      text(ctx, route, px(0.05), px(0.2), { ...B, size: px(0.085), color: C.ink, align: 'left', max: W - px(0.1) });
      const h = Math.floor((st?.mins ?? 0) / 60), m = (st?.mins ?? 0) % 60;
      const dur = th ? `ประมาณ ${h} ชม. ${m} นาที` : `about ${h} h ${m} min`;
      text(ctx, `${st?.aircraft ?? ''}    ${dur}    ${t('roomPax').replace('{n}', st?.pax ?? 0)}`, px(0.05), px(0.285), { ...S, size: px(0.04), color: C.dim, align: 'left' });
      // two columns: the crew of the day (who has answered), the Captain's note
      const cap = (s, x, y) => {
        ctx.letterSpacing = th ? '0px' : `${Math.round(px(0.004))}px`; // (Thai is never tracked)
        text(ctx, s.toUpperCase(), x, y, { font: SANS, weight: 700, size: px(0.034), color: C.dim, align: 'left' });
        ctx.letterSpacing = '0px';
      };
      cap(t('roomCrew'), px(0.05), px(0.37));
      ctx.fillStyle = C.rule;
      ctx.fillRect(px(0.05), px(0.395), px(0.8), 2);
      seats.forEach((x, i) => {
        const y = px(0.44 + i * 0.07);
        const who = x.playerName ?? t('helper');
        const mine = x.player && x.player === myId;
        const tag = mine && who.toLowerCase() !== t('you').toLowerCase() ? ` (${t('you')})` : '';
        if (mine) { ctx.fillStyle = C.row; ctx.fillRect(px(0.04), y - px(0.032), px(0.82), px(0.064)); }
        text(ctx, x.station, px(0.06), y, { font: SANS, weight: 700, size: px(0.04), color: C.ink, align: 'left' });
        text(ctx, `${L(x.name)}  ${who}${tag}`, px(0.16), y, { ...S, size: px(0.038), color: x.player ? C.ink : C.dim, align: 'left', max: px(0.56) });
        const ok = answered[x.station];
        if (ok) drawIcon(ctx, 'check', px(0.78), y - px(0.024), px(0.048), C.green);
        else if (b?.started) {
          ctx.fillStyle = C.amber;
          ctx.fillRect(px(0.775), y - px(0.026), px(0.06), px(0.052));
          text(ctx, '?', px(0.805), y + 1, { ...B, size: px(0.042), color: C.amberInk });
        }
      });
      cap(t('roomCaptain'), px(0.92), px(0.37));
      ctx.fillStyle = C.rule;
      ctx.fillRect(px(0.92), px(0.395), px(0.63), 2);
      drawIcon(ctx, 'plane', px(0.92), px(0.42), px(0.05), C.dim);
      const turb = st?.turb ? t('roomCaptainTurb').replace('{a}', st.turb.from).replace('{b}', st.turb.to) : t('roomCaptainTurbNone');
      const notes = [turb, t('roomCaptainDeck'), t('roomCaptainEvac')];
      notes.forEach((n, i) => text(ctx, n, px(0.99), px(0.445 + i * 0.065), { ...S, size: px(0.034), color: C.ink, align: 'left', max: px(0.56) }));
      // what happens now: a gate-sign strip (amber while we wait, green when it is time to walk to the aircraft)
      const go = mode === 'go' || mode === 'ready';
      ctx.fillStyle = go ? C.green : C.amber;
      ctx.fillRect(0, Hh - px(0.12), W, px(0.12));
      drawIcon(ctx, go ? 'plane' : 'clock', px(0.05), Hh - px(0.087), px(0.055), C.amberInk);
      text(ctx, t(`room_${mode}`), px(0.13), Hh - px(0.06), { ...S, weight: 700, size: px(0.045), color: C.amberInk, align: 'left', max: W - px(0.18) });
    });
  }

  function drawCard(st, s) {
    const b = s?.flight?.world?.briefing;
    const c = cards[st];
    const state = !b?.signed?.[st] && !b?.started ? 'sign' : !b?.started ? 'wait' : b.answered[st] ? 'done' : 'ask';
    c.words.draw(`${st}|${state}|${lang}|${fontsIn}`, (ctx, px) => {
      const W = c.words.canvas.width;
      // a Fortal Airways briefing card: the station code, a pictogram for its state, one line
      text(ctx, st, W / 2, px(0.03), { font: SANS, weight: 700, size: px(0.032), color: C.board });
      const icon = state === 'done' ? 'check' : state === 'ask' || state === 'sign' ? 'clip' : 'clock';
      drawIcon(ctx, icon, W / 2 - px(0.025), px(0.048), px(0.05), state === 'done' ? '#2f8f52' : state === 'ask' || state === 'sign' ? C.board : '#5d6a7c'); // (printed card: darker green for contrast on cream)
      text(ctx, t(`card_${state}`), W / 2, px(0.108), { font: SANS, weight: 600, size: px(0.016), color: '#26303d', max: W - px(0.01) });
    });
  }

  let stowedBags = {}, carried = null;
  const showBags = () => { for (const [st, m] of Object.entries(crewBags)) m.visible = stowedBags[st] !== 'stowed' && carried !== st; };
  return {
    root,
    arrows,
    /** The snapshot: the screen, the cards, who stands where. */
    apply(s, myId) {
      meId = myId;
      drawScreen(s, myId);
      drawCaptain(s);
      for (const st of STATIONS) drawCard(st, s);
      const b = s?.flight?.world?.briefing;
      const phase = s?.phase === 'lobby' ? 'lobby' : s?.flight?.phase?.id ?? null;
      for (const x of s?.seats ?? []) helpers[x.station].visible = false; // (no helper crew: an empty spot stays empty)
      arrows.visible = phase === 'briefing' && !!b?.go;
      stowedBags = s?.flight?.world?.crewBags ?? {};
      showBags();
    },
    /** The bag I carry is not by the door any more (only my screen knows I took it). */
    carrying(st) { carried = st; showBags(); },
    /** Every frame: the Captain speaking (his mouth, his eyes on the crew: viewer = my eyes, world) and walking out. */
    tick(viewer) {
      if (inState && inState !== 'here' && clock) walkIn(performance.now()); // (on his way in, every frame)
      if (captain.visible) { mouthFrame(performance.now()); gazeFrame(performance.now(), viewer); if (walkFrom == null && inState === 'here') idleFrame(performance.now()); blinkFrame(performance.now()); }
      if (!captain.visible || walkFrom == null) return;
      if (!walkCaptain(performance.now())) { gone = true; captain.visible = false; if (capBag) capBag.visible = false; }
    },
    info: () => ({
      helpers: STATIONS.filter((st) => helpers[st].visible),
      captain: captain.visible,
      captainWalking: captain.visible && walkFrom != null,
      captainIn: inState && { state: inState, t: clock ? +((flightT(performance.now()) - inFrom) / clock.speed).toFixed(2) : null, walk: +IN_WALK.toFixed(2), turn: IN_TURN },
      terminalDoor: +tdLeaf.rotation.y.toFixed(3), // (radians open: 0 shut)
      captainBag: capBag ? { shown: capBag.visible, at: new THREE.Vector3().setFromMatrixPosition(capBag.matrix).toArray().map((v) => +v.toFixed(2)) } : null,
      captainAt: [captain.position.x, captain.position.z],
      captainMouth: capMouthIn.scale.y,
      captainLips: [capLowLip.position.y, capMouthIn.position.y, capLowLip.parent === capHead],
      captainHead: [capHead.rotation.y, capHead.rotation.x, captain.rotation.y],
      captainGaze: gaze && { who: gaze.who, at: gaze.at.map((v) => +v.toFixed(2)), left: Math.round(gaze.until - performance.now()) },
      arrows: arrows.visible,
    }),
  };
}
