// Before the flight: the crew room at the gate and the jet bridge to the aircraft (layout.js CREW_ROOM, BRIDGE).
// A scene of its own: the page shows either this or the cabin, with a fade between them (main.js). The jet bridge ends
// at the aircraft's door; walking into it takes you on board (BRIDGE_END).
// The walls, floor and ceiling are plain boxes like the cabin shell; the things in it are models (cabin-crew-assets
// tools/models/briefing.mjs), or boxes in the greybox look. The briefing screen shows the flight of the day from the
// snapshot (world.story, world.briefing); each crew member's question card sits on the table in front of them.
// Interactables: brief:screen (the Purser starts the briefing, then takes the crew to the aircraft) and
// brief:card:<station> (my own safety question). Helpers stand at their spots until the crew leave for the aircraft.
import * as THREE from 'three';
import { BRIDGE, CREW_ROOM, ROOM_SPOT, ROOM_CARD, STATIONS } from './layout.js';
import { PALETTE, canvasPlane, text } from './build.js';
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
  add(rw, H, T, cx, H / 2, R.z0 - T / 2, WALL);
  add(rw, H, T, cx, H / 2, R.z1 + T / 2, WALL);
  const d0 = dz - R.door.width / 2, d1 = dz + R.door.width / 2; // the doorway into the jet bridge (+X wall)
  add(T, H, d0 - R.z0, R.x1 + T / 2, H / 2, (R.z0 + d0) / 2, WALL);
  add(T, H, R.z1 - d1, R.x1 + T / 2, H / 2, (d1 + R.z1) / 2, WALL);
  add(T, H - R.door.height, R.door.width, R.x1 + T / 2, (H + R.door.height) / 2, dz, WALL);
  // the airline's colours round the room, and light panels in the ceiling
  for (const [w, d, x, z] of [[0.02, rd, R.x0 + 0.01, cz], [rw, 0.02, cx, R.z0 + 0.01], [rw, 0.02, cx, R.z1 - 0.01]]) {
    add(w, 0.12, d, x, 1.0, z, NAVY);
    add(w, 0.03, d, x, 0.925, z, CORAL);
  }
  for (const x of [cx - 1.3, cx + 1.3]) for (const z of [cz - 1.2, cz + 1.2]) add(1.0, 0.02, 0.5, x, H - 0.005, z, '#ffffff');
  // a long window on the +Z wall, onto a sky-blue apron
  add(2.6, 0.9, 0.03, cx + 0.2, 1.55, R.z1 - 0.02, '#a9d3ee');
  add(2.7, 0.06, 0.05, cx + 0.2, 1.08, R.z1 - 0.03, '#b9b2a2');
  add(2.7, 0.06, 0.05, cx + 0.2, 2.03, R.z1 - 0.03, '#b9b2a2');
  // a sign over the doorway (a green arrow toward the aircraft) and a door frame
  add(0.04, 0.05, R.door.width + 0.12, R.x1 - 0.02, R.door.height + 0.025, dz, '#b9b2a2');
  for (const s of [-1, 1]) add(0.06, R.door.height, 0.05, R.x1 - 0.02, R.door.height / 2, dz + s * (R.door.width / 2 + 0.025), '#b9b2a2');

  // ------------------------------------------------------------------ the jet bridge
  // (it starts behind the crew room wall, not on its face: two faces in one plane flicker)
  const BX0 = B.x0 + T, bx = (BX0 + B.x1) / 2, bl = B.x1 - BX0, bh = B.height, bw = B.z1 - B.z0;
  add(bl, 0.02, bw + 2 * T, bx, -0.01, dz, '#4f555d');
  add(bl, 0.006, 0.9, bx, 0.003, dz, '#3c424a');
  add(bl, 0.02, bw + 2 * T, bx, bh + 0.01, dz, '#dcd8cf');
  for (const s of [-1, 1]) {
    const z = s < 0 ? B.z0 - T / 2 : B.z1 + T / 2;
    add(bl, 0.95, T, bx, 0.475, z, '#d3cfc5'); // lower panel
    add(bl, 0.45, T, bx, bh - 0.225, z, '#d3cfc5'); // upper panel
    add(bl, bh - 1.4, 0.02, bx, 0.95 + (bh - 1.4) / 2, z - s * 0.02, '#9fc8e6'); // the glass band
    for (let x = B.x0 + 0.7; x < B.x1; x += 1.4) add(0.06, bh - 1.4, T + 0.01, x, 0.95 + (bh - 1.4) / 2, z, '#8d939b'); // mullions
    add(bl, 0.04, 0.04, bx, 0.95, z - s * 0.06, '#8d939b'); // the hand rail
  }
  add(bl - 0.4, 0.02, 0.18, bx, bh - 0.005, dz, '#ffffff'); // the light strip
  // where it meets the aircraft: a rubber canopy, then the side of the aircraft in the airline's colours with the
  // door open, and the warm light of the cabin in it
  // (the canopy stands 1 cm proud of the bridge's walls and ceiling, not flush with them)
  for (const s of [-1, 1]) add(0.3, bh, 0.13, B.x1 - 0.15, bh / 2, s < 0 ? B.z0 - 0.055 : B.z1 + 0.055, '#2a2e36');
  add(0.3, 0.13, bw + 0.24, B.x1 - 0.15, bh + 0.055, dz, '#2a2e36');
  add(0.5, 0.012, bw, B.x1 - 0.25, 0.006, dz, '#f0b23a'); // the yellow edge at the aircraft
  const skin = B.x1 + 0.03, dw = 0.9, dh = 1.9;
  add(0.06, bh + 0.2, (bw - dw) / 2, skin, (bh + 0.2) / 2, B.z0 + (bw - dw) / 4, '#ece6d6');
  add(0.06, bh + 0.2, (bw - dw) / 2, skin, (bh + 0.2) / 2, B.z1 - (bw - dw) / 4, '#ece6d6');
  add(0.06, bh + 0.2 - dh, dw, skin, dh + (bh + 0.2 - dh) / 2, dz, '#ece6d6');
  add(0.07, 0.16, bw, skin - 0.005, 0.75, dz, NAVY); // the cheat line
  add(0.07, 0.04, bw, skin - 0.005, 0.64, dz, CORAL);
  for (const s of [-1, 1]) add(0.11, dh, 0.06, skin - 0.025, dh / 2, dz + s * (dw / 2 + 0.03), '#b9b2a2'); // the door frame (1 cm proud of the cheat line)
  add(0.11, 0.06, dw + 0.12, skin - 0.025, dh + 0.03, dz, '#b9b2a2');
  const glowDoor = new THREE.Mesh(new THREE.PlaneGeometry(dw, dh), new THREE.MeshBasicMaterial({ color: '#fff3dc', toneMapped: false }));
  glowDoor.position.set(skin + 0.04, dh / 2, dz);
  glowDoor.rotation.y = -Math.PI / 2;
  root.add(glowDoor);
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
  // outside door L1 (part of the cabin scene), fading into the bright terminal end, so the open door is not a hole
  const stub = lib ? lib.batch(MAT.shell) : null;
  const stubBoxes = [];
  const sadd = (w, h, d, x, y, z, color) => {
    if (stub) stub.addGeometry(colourBox(w, h, d, x, y, z, color));
    else stubBoxes.push(colourBox(w, h, d, x, y, z, color));
  };
  const SX0 = B.x1 - 2.6, SX1 = B.x1 + 0.02, sx = (SX0 + SX1) / 2, sl = SX1 - SX0;
  sadd(sl, 0.02, bw + 2 * T, sx, -0.012, dz, '#4f555d'); // (2 mm under the cabin floor where they overlap at the sill)
  sadd(sl, 0.006, 0.9, sx, 0.003, dz, '#3c424a');
  sadd(sl, 0.02, bw + 2 * T, sx, bh + 0.012, dz, '#dcd8cf');
  sadd(0.3, 0.13, bw + 0.24, B.x1 - 0.15, bh + 0.055, dz, '#2a2e36');
  for (const s2 of [-1, 1]) {
    const z = s2 < 0 ? B.z0 - T / 2 : B.z1 + T / 2;
    sadd(sl, 0.95, T, sx, 0.475, z, '#d3cfc5');
    sadd(sl, 0.45, T, sx, bh - 0.225, z, '#d3cfc5');
    sadd(sl, bh - 1.4, 0.02, sx, 0.95 + (bh - 1.4) / 2, z, '#9fc8e6');
    sadd(0.3, bh, 0.13, B.x1 - 0.15, bh / 2, s2 < 0 ? B.z0 - 0.055 : B.z1 + 0.055, '#2a2e36');
  }
  sadd(sl - 0.3, 0.02, 0.18, sx, bh - 0.005, dz, '#ffffff');
  sadd(0.5, 0.012, bw, B.x1 - 0.25, 0.006, dz, '#f0b23a');
  const outside = new THREE.Group();
  outside.name = 'jet-bridge-stub';
  if (stub) for (const m of stub.build()) { outside.add(m); cabin.shell?.push(m); }
  else for (const g of stubBoxes) outside.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })));
  const far = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({ color: '#fff3dc', toneMapped: false }));
  far.position.set(SX0, bh / 2, dz);
  far.rotation.y = Math.PI / 2;
  outside.add(far);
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
    [[-8.25, -5.9, 0.3], [-8.6, -6.1, -0.2], [-8.3, -2.5, 2.8], [-8.7, -2.3, 3.4]].forEach(([x, z, yaw]) => still('crew-trolley', { x, z }, yaw));
    for (const m of stat.build()) root.add(m);
  } else {
    const top = box(1.8, 0.05, 0.8, '#cdbfa6');
    top.position.set(tb.x, tb.top - 0.025, tb.z);
    root.add(top);
  }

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
      const body = lib.mesh('crew-body');
      const head = lib.mesh('crew-head');
      head.position.y = 1.6;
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

  // ------------------------------------------------------------------ drawing from the snapshot
  const th = lang === 'th';
  let fontsIn = false;
  fontsReady.then(() => { fontsIn = true; });
  // the crew room screen: Fortal Airways' departure board for today's flight, the crew, and what happens now
  function drawScreen(s, myId) {
    const w = s?.flight?.world, st = w?.story, b = w?.briefing;
    const seats = s?.seats ?? [];
    const answered = b?.answered ?? {};
    const mode = !s || s.phase === 'lobby' ? 'lobby' : !b?.started ? 'wait' : b.go ? 'go' : STATIONS.every((x) => answered[x]) ? 'ready' : 'quiz';
    const sig = JSON.stringify([mode, st?.flight, seats.map((x) => [x.station, x.playerName]), answered, s?.phase, lang, fontsIn]);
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
      text(ctx, `${dur}    ${t('roomPax').replace('{n}', st?.pax ?? 0)}`, px(0.05), px(0.285), { ...S, size: px(0.04), color: C.dim, align: 'left' });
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
      text(ctx, t('roomCaptainNote'), px(0.99), px(0.445), { ...S, size: px(0.035), color: C.ink, align: 'left', max: px(0.56) });
      text(ctx, t('roomCaptainNote2'), px(0.99), px(0.51), { ...S, size: px(0.035), color: C.ink, align: 'left', max: px(0.56) });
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
    const state = !b?.started ? 'wait' : b.answered[st] ? 'done' : 'ask';
    c.words.draw(`${st}|${state}|${lang}|${fontsIn}`, (ctx, px) => {
      const W = c.words.canvas.width;
      // a Fortal Airways briefing card: the station code, a pictogram for its state, one line
      text(ctx, st, W / 2, px(0.03), { font: SANS, weight: 700, size: px(0.032), color: C.board });
      const icon = state === 'done' ? 'check' : state === 'ask' ? 'clip' : 'clock';
      drawIcon(ctx, icon, W / 2 - px(0.025), px(0.048), px(0.05), state === 'done' ? '#2f8f52' : state === 'ask' ? C.board : '#5d6a7c'); // (printed card: darker green for contrast on cream)
      text(ctx, t(`card_${state}`), W / 2, px(0.108), { font: SANS, weight: 600, size: px(0.016), color: '#26303d', max: W - px(0.01) });
    });
  }

  return {
    root,
    arrows,
    /** The snapshot: the screen, the cards, who stands where. */
    apply(s, myId) {
      drawScreen(s, myId);
      for (const st of STATIONS) drawCard(st, s);
      const b = s?.flight?.world?.briefing;
      const phase = s?.phase === 'lobby' ? 'lobby' : s?.flight?.phase?.id ?? null;
      for (const x of s?.seats ?? []) helpers[x.station].visible = false; // (no helper crew: an empty spot stays empty)
      arrows.visible = phase === 'briefing' && !!b?.go;
    },
    info: () => ({
      helpers: STATIONS.filter((st) => helpers[st].visible),
      arrows: arrows.visible,
    }),
  };
}
