// Draws snapshot.flight.world onto the greybox cabin, every time a snapshot arrives.
// The world in the snapshot is the truth: this file keeps meshes, never its own idea of the game.
import * as THREE from 'three';
import { STATIONS, STATION, KIT, itemAt, faultAt, fireAt, DEMO_ORDER, demoAt, seatAt, SEAT_X, fireNeighbour } from './layout.js';
import { createPeople } from './people.js';
import { PALETTE, text, refreshPositions } from './build.js';
import { t, kitName, demoName, defectName } from '../i18n.js';

const FAULT_LOOK = {
  seatback: { geo: () => new THREE.BoxGeometry(0.48, 0.5, 0.14), color: PALETTE.amber, opacity: 0.45 },
  tray: { geo: () => new THREE.BoxGeometry(0.4, 0.025, 0.28), color: '#cfd5da' },
  belt: { geo: () => new THREE.BoxGeometry(0.06, 0.02, 0.32), color: '#c0c6cc' },
  bag: { geo: () => new THREE.BoxGeometry(0.36, 0.28, 0.24), color: '#8a5a3a' },
  shade: { geo: () => new THREE.BoxGeometry(0.03, 0.36, 0.26), color: '#2b3138' },
  bin: { geo: () => new THREE.BoxGeometry(0.06, 0.4, 0.75), color: '#e4ded2' },
  device: { geo: () => new THREE.BoxGeometry(0.3, 0.02, 0.22), color: '#2a2f35' },
};

function seatTag(str) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 48;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(255,191,71,0.92)';
  ctx.beginPath(); ctx.roundRect(2, 2, 124, 44, 12); ctx.fill();
  text(ctx, str, 64, 25, { size: 28, color: '#2a2210' });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
  s.scale.set(0.16, 0.06, 1);
  return s;
}

export function createView(cabin) {
  const faults = new Map(); // fault id -> { item, seat, kind }
  const tags = new Map(); // equipment id -> red defect tag mesh
  let fire = null; // { group, flame, device, bag }
  let world = null;
  const people = createPeople(cabin);
  const cartAt = { x: null, z: null };

  function drawDoor(id, d) {
    if (cabin.models) return cabin.models.drawDoor(id, d);
    const door = cabin.doors[id], st = STATION[id], dd = st.door;
    door.decal.draw(`${d.armed}|${d.open}|${d.slide}`, (ctx, px) => {
      const u = (z) => px(st.side * (z - dd.z) + dd.width / 2);
      const v = (y) => px(dd.height + 0.02 - y);
      text(ctx, id, u(dd.z - 0.1), v(1.83), { size: px(0.12), color: PALETTE.ink });
      const state = d.slide ? [t('slide'), PALETTE.red] : d.armed ? [t('armed'), PALETTE.red] : [t('disarmed'), '#3f7a56'];
      text(ctx, state[0], u(dd.z - 0.1), v(1.72), { size: px(0.065), color: state[1], max: px(0.6) });
      text(ctx, t('window'), u(st.window.z), v(st.window.y + 0.13), { size: px(0.05), color: '#4b5761' });
      text(ctx, t('handle'), u(st.handle.z), v(st.handle.y - 0.1), { size: px(0.05), color: '#4b5761' });
      text(ctx, t('lever'), u(st.lever.z), v(0.55), { size: px(0.05), color: '#4b5761' });
    });
    door.win.material.color.set(d.armed ? PALETTE.red : '#6f9f7f');
    door.targetLever = d.armed ? Math.PI * 0.8 * (st.side < 0 ? 1 : -1) : 0;
    door.targetOpen = d.open ? st.side * 1.35 : 0;
    if (d.slide && !door.slide.visible) { door.slide.visible = true; door.slideT = 0; }
    if (!d.slide) door.slide.visible = false;
  }

  function drawRack(station, equipment) {
    if (cabin.models) return cabin.models.drawRack(station, equipment);
    const board = cabin.racks[station], st = STATION[station], W = st.rack.width;
    const kit = KIT[station].map((k) => [k, equipment?.[`${station}:${k}`] ?? null]);
    board.draw(JSON.stringify(kit), (ctx, px) => {
      ctx.fillStyle = '#b3ac9e'; ctx.fillRect(0, 0, board.canvas.width, board.canvas.height);
      const v = (y) => px(1.7 - y);
      const tu = px(W / 2 - st.side * st.end * 0.11);
      text(ctx, `${station} ${t('rack')}`, px(W / 2), v(1.68), { size: px(0.032) });
      for (const [i, [kind, s]] of kit.entries()) {
        const y = st.rack.shelves[i];
        ctx.fillStyle = '#8e8779'; ctx.fillRect(0, v(y), board.canvas.width, px(0.015));
        text(ctx, kitName(kind), tu, v(y + 0.15), { size: px(0.034), max: px(0.36) });
        const [word, color] = !s?.checked ? ['?', '#6b665c'] : s.defect ? [`✗ ${defectName(s.defect)}`, PALETTE.red] : [`✓ ${t('checked')}`, '#2f7d4b'];
        text(ctx, word, tu, v(y + 0.075), { size: px(0.034), color, max: px(0.36) });
      }
    });
    for (const kind of KIT[station]) {
      const id = `${station}:${kind}`, s = equipment?.[id];
      const want = !!(s?.checked && s.defect);
      if (want && !tags.has(id)) {
        const p = itemAt(id);
        const tag = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.08, 0.05), new THREE.MeshLambertMaterial({ color: PALETTE.red }));
        tag.position.set(p.x - st.side * 0.08, p.y - 0.02, p.z);
        cabin.root.add(tag);
        tags.set(id, tag);
      } else if (!want && tags.has(id)) { tags.get(id).removeFromParent(); tags.delete(id); }
    }
  }

  function drawDemo(done) {
    if (cabin.models) return cabin.models.drawDemo(done);
    const b = cabin.demoBoard;
    if (!b) return; // (the greybox has no stand to write on any more)
    b.draw(done.join(','), (ctx, px) => {
      ctx.fillStyle = '#d8d2c4'; ctx.fillRect(0, 0, b.canvas.width, b.canvas.height);
      const u = (x) => px(x + 0.31), v = (y) => px(1.775 - y);
      text(ctx, t('demo'), u(0), v(1.71), { size: px(0.045) });
      DEMO_ORDER.forEach((id, i) => {
        const p = demoAt(id);
        const ok = done.includes(id);
        text(ctx, `${i + 1} ${demoName(id)}${ok ? ' ✓' : ''}`, u(p.x), v(p.y - 0.125), { size: px(0.032), color: ok ? '#2f7d4b' : PALETTE.ink, max: px(0.29) });
      });
    });
  }

  function syncFaults(secure) {
    const live = new Map((secure?.faults ?? []).filter((f) => !f.fixed).map((f) => [f.id, f]));
    for (const [id, f] of faults) {
      if (live.has(id)) continue;
      cabin.removeItem(`fault:${id}`);
      if (cabin.models) cabin.models.faultUndo(f);
      else if (f.kind === 'seatback') cabin.seats.recline(f.seat, false);
      faults.delete(id);
    }
    for (const [id, f] of live) {
      if (faults.has(id)) continue;
      const p = faultAt(f);
      if (!p) continue;
      let m;
      if (cabin.models) m = cabin.models.faultMesh(f, p); // the model look: the moved part itself, or a hit shape on it
      else {
        const look = FAULT_LOOK[f.kind] ?? FAULT_LOOK.bag;
        m = new THREE.Mesh(look.geo(), new THREE.MeshLambertMaterial({ color: look.color, transparent: !!look.opacity, opacity: look.opacity ?? 1 }));
        m.position.set(p.x, p.y, p.z);
        if (f.kind === 'bin') m.rotation.z = -0.9; // the open lid swings down toward the aisle
        if (f.kind === 'seatback') { cabin.seats.recline(f.seat, true); m.rotation.x = 0.45; }
      }
      const tag = seatTag(f.seat);
      // straight above the thing, whichever way the part itself is turned (an open bin door, a reclined back)
      m.updateMatrixWorld(true);
      tag.position.copy(m.worldToLocal(m.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, f.kind === 'bag' ? 0.3 : 0.2, 0))));
      m.add(tag);
      cabin.addItem(`fault:${id}`, 'fault', id, m);
      faults.set(id, { seat: f.seat, kind: f.kind });
    }
  }

  function syncFire(f, moved) {
    if (!f) { if (fire) { cabin.removeItem('fire'); cabin.removeItem('fire:passenger'); fire = null; } return; }
    if (!fire) {
      const p = fireAt(f);
      if (!p) return;
      if (cabin.models) {
        fire = cabin.models.fireMeshes(p, fireNeighbour(f.seat));
        cabin.addItem('fire', 'fire', null, fire.device);
        cabin.addItem('fire:passenger', 'passenger', null, fire.pax);
      }
    }
    if (!fire) {
      const p = fireAt(f);
      const device = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.16), new THREE.MeshLambertMaterial({ color: '#2a2f35' }));
      device.position.set(p.x, p.y, p.z);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 10), new THREE.MeshBasicMaterial({ color: '#ff7a2a', transparent: true, opacity: 0.85 }));
      flame.position.y = 0.17;
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.24), new THREE.MeshLambertMaterial({ color: '#c8662f' }));
      bag.position.y = 0.06;
      device.add(flame, bag);
      cabin.addItem('fire', 'fire', null, device);
      // the passenger next to the fire (move_passengers), in the neighbouring seat of the same block
      const s = seatAt(f.seat), next = seatAt(fireNeighbour(f.seat));
      const pax = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.4, 3, 10), new THREE.MeshLambertMaterial({ color: '#9c7bb5' }));
      pax.position.set(next?.x ?? SEAT_X.B, 0.78, s.z);
      cabin.addItem('fire:passenger', 'passenger', null, pax);
      fire = { device, flame, bag, pax };
    }
    if (moved && fire.pax.parent) cabin.removeItem('fire:passenger');
    fire.state = f.state;
    fire.flame.visible = f.state === 'burning' || f.state === 'left';
    fire.bag.visible = f.state === 'bagged';
    fire.device.material.color.set(cabin.models ? cabin.models.fireTint(f.state) : f.state === 'out' ? '#7a3a22' : f.state === 'cooled' ? '#4f6f86' : '#2a2f35');
  }

  return {
    /** A new snapshot. */
    apply(snap) {
      world = snap?.flight?.world ?? null;
      for (const id of STATIONS) {
        drawDoor(id, world?.doors?.[id] ?? { armed: false, open: false, slide: false });
        drawRack(id, world?.equipment);
        cabin.crewMarkers[id].visible = !!world?.seated?.[id];
      }
      drawDemo(world?.demo ?? []);
      syncFaults(world?.secure);
      const sec = world?.secure;
      if (cabin.models) {
        cabin.models.setSecure(sec);
        cabin.service?.apply(world?.service ?? null);
        if (world) { cabin.parts?.sync(world.parts ?? {}); cabin.service?.syncCarrier(world.parts ?? {}); } // (what the others moved)
      }
      else {
        cabin.latch.material.color.set(sec ? (sec.galley ? PALETTE.green : PALETTE.amber) : PALETTE.metal);
        cabin.lavHandle.material.color.set(sec ? (sec.lav ? PALETTE.green : PALETTE.amber) : PALETTE.metal);
      }
      const fireRun = snap?.flight?.runs?.find((r) => r.id === 'battery_fire');
      const fireMoved = fireRun?.steps.find((x) => x.key === 'move')?.status === 'done';
      syncFire(world?.fire ?? null, fireMoved);
      // passengers (the one beside the fire is drawn by syncFire until they are moved)
      people.apply(snap, { hideSeat: world?.fire && cabin.items.has('fire:passenger') ? fireNeighbour(world.fire.seat) : null });
      // turbulence: the signs, the cart brake
      // (soon: the Captain has warned the Purser and nothing shakes yet. The signs stay dark and the brake pedal
      // gives nothing away, but a brake someone already put on shows.)
      const now = world?.turbulence ?? null, turb = now && !now.soon ? now : null;
      if (cabin.models) cabin.models.setSigns(!!turb);
      else for (const sg of cabin.signs) {
        sg.plane.draw(turb ? 'on' : 'off', (ctx, px) => {
          ctx.fillStyle = turb ? PALETTE.amber : '#59616a';
          ctx.beginPath(); ctx.roundRect(0, 0, sg.plane.canvas.width, sg.plane.canvas.height, px(0.03)); ctx.fill();
          text(ctx, t('seatbelt'), sg.plane.canvas.width / 2, sg.plane.canvas.height / 2, { size: px(0.065), color: turb ? '#241c0b' : '#9aa1a8', max: px(0.58) });
        });
      }
      cabin.cart.brake.material.color.set(now?.cartBraked ? PALETTE.red : turb ? PALETTE.amber : '#3a434c');
    },

    /** Put the cart where interact.js says it is (local: the one I push). */
    placeCart(c) {
      if (c.x === cartAt.x && c.z === cartAt.z) return;
      cartAt.x = c.x; cartAt.z = c.z;
      cabin.cart.group.position.set(c.x, 0, c.z);
      cabin.cart.group.updateMatrixWorld(true);
      for (const id of cabin.cart.parts) { const it = cabin.items.get(id); if (it) it.mesh.getWorldPosition(it.pos); }
    },

    /** What I carry (local), for things drawn differently while I carry them (the bag). */
    setHold(h) { people.setHold(h); },
    /** The flight clock (seconds): passengers walk on by it while boarding. */
    setClock(fn) { people.setClock(fn); },
    markUpset(target) { people.markUpset(target); },
    people: () => people.info(),
    grips: () => people.grips(),
    paxMesh: (look) => people.paxMesh(look),
    speakers: () => people.speakers(),
    /** The boarding pass held out to me (people.js offer). */
    offer: (eyes, dt, busy) => people.offer(eyes, dt, busy),
    get turbulence() { return !!world?.turbulence && !world.turbulence.soon; },

    /** Every frame: ease the moving parts toward what the world says. */
    update(dt, time) {
      const k = 1 - Math.exp(-6 * dt);
      let moved = false;
      for (const id of STATIONS) {
        const d = cabin.doors[id];
        const lever = d.leverPivot.rotation, ax = d.leverAxis ?? 'x'; // (the model's lever turns about its own Z)
        if (d.leverHand != null) { if (lever[ax] !== d.leverHand) { lever[ax] = d.leverHand; moved = true; } } // a hand has it (hands.js)
        else if (Math.abs((d.targetLever ?? 0) - lever[ax]) > 1e-3) { lever[ax] += ((d.targetLever ?? 0) - lever[ax]) * k; moved = true; }
        const g = d.group.rotation;
        if (Math.abs((d.targetOpen ?? 0) - g.y) > 1e-3) { g.y += ((d.targetOpen ?? 0) - g.y) * k * 0.6; moved = true; }
        if (d.slide.visible && d.slideT < 1) {
          d.slideT = Math.min(1, d.slideT + dt * 1.6);
          if (d.inflate) d.inflate(d.slideT);
          else d.slide.scale.set(0.1 + 0.9 * d.slideT, 0.3 + 0.7 * d.slideT, 1);
        }
      }
      if (moved) { cabin.root.updateMatrixWorld(true); refreshPositions(cabin.items); }
      people.update(dt, time);
      if (world?.turbulence && !world.turbulence.soon) { // a gentle sway of the hanging signs (MR never moves the camera: these do it)
        for (const [i, sg] of cabin.signs.entries()) sg.pivot.rotation.x = Math.sin(time * 1.9 + i) * 0.12 + Math.sin(time * 4.7) * 0.04;
      } else for (const sg of cabin.signs) sg.pivot.rotation.x = 0;
      if (fire?.flame.visible) {
        const s = 1 + Math.sin(time * 17) * 0.12 + Math.sin(time * 7.3) * 0.08;
        fire.flame.scale.set(1, s, 1);
      }
    },
  };
}
