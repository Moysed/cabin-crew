// MR on Quest with controllers (no bare-hand design in this pass). UNTESTED ON A HEADSET in this pass.
// - Start from the button's click: startMr is the first await (browsers only allow it inside the click).
// - The cabin stays in the cabin frame; we move the rig (the group holding the camera), never the world.
// - For now the cabin is simply placed around the player's start point: you start at your own door station,
//   facing your door. Venue alignment (RoomSetup marks, shared real-room placement) comes later.
// - Reach: a controller's grip within 0.25 m of a thing; either trigger acts with that hand.
//   Things you hold for real (the handset, the cards: hands.js) are taken with the grip button instead.
//   Boards and the call panel are pointed at with the controller ray and the trigger.
// - Left stick walks (head-relative), right stick snap-turns 30 degrees.
import * as THREE from 'three';
import { startMr, mrSupported } from './sdk/xr/mr.js';
import { rigFrom } from './floor-place.js';
import { toHeadset } from './prox.js';
import { STATION, ROOM_SPOT, offCabin } from './cabin/layout.js';
import { holdToggle } from './stick-toggle.js';
import { t } from './i18n.js';

export { mrSupported };

export async function enterMr({ renderer, scene, rig, camera, features = [] }) {
  return startMr({ renderer, scene, rig, camera, hands: false, anchors: true, features }); // the first await: keep it inside the click (anchors: the saved place, floor-place.js; features: the safety fade's planes, prox-fade.js)
}

export function createMrRig({ mr, rig, camera, scene, interact, hands, mrHud, onPanelButton }) {
  const SIDES = ['left', 'right'];
  const dots = Object.fromEntries(SIDES.map((side) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 8), new THREE.MeshBasicMaterial({ color: '#6fd0ff' }));
    m.visible = false;
    scene.add(m);
    return [side, m];
  }));
  let turnArmed = true;
  const sticksHold = holdToggle(); // hold A + B a second: the sticks off / on (stick-toggle.js)
  let buzzT = 0;

  // A pointer beam from each hand while it points at a board (within reach of the trigger): to where it meets the
  // board, gold on a button. A thin bar rather than a GL line (1 px in a headset). (Mond 2026-12-01: "ray ไม่มียิงออกมา
  // จากมือ".) Hidden otherwise, so it never gets in the way of the hands.
  const BEAM_IDLE = new THREE.Color('#6fd0ff'), BEAM_ON = new THREE.Color('#ffd166');
  const beams = {};
  function aim(side, hit) {
    const c = mr.controllers[side];
    let b = beams[side];
    if (!c) { if (b) b.bar.visible = b.tip.visible = false; return; }
    if (!b || b.bar.parent !== c.ray) {
      b?.bar.removeFromParent(); b?.tip.removeFromParent();
      const mat = new THREE.MeshBasicMaterial({ color: BEAM_IDLE, transparent: true, opacity: 0.75, depthTest: false, depthWrite: false });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.0035, 0.0035, 1).translate(0, 0, -0.5), mat);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 8), mat);
      for (const m of [bar, tip]) { m.renderOrder = 1000; m.frustumCulled = false; c.ray.add(m); }
      b = beams[side] = { bar, tip, mat };
    }
    b.bar.visible = b.tip.visible = !!hit;
    if (!hit) return;
    b.bar.scale.z = hit.distance;
    b.tip.position.set(0, 0, -hit.distance);
    b.mat.color.copy(hit.id ? BEAM_ON : BEAM_IDLE);
  }

  const api = {
    mr,
    /** The beam per hand ({ visible, length, on }), for tests. */
    beams() { return Object.fromEntries(Object.entries(beams).map(([s, b]) => [s, { visible: b.bar.visible, length: b.bar.scale.z, on: b.mat.color.equals(BEAM_ON) }])); },
    /** Put the player at their station, facing their door. */
    /** Where the cabin lies on my real floor (floor-place.js: { p, th, y, shared }: where door L1's spot is), or null:
     *  around where I stood at the start. Alone, each station's spot lands there (you need little room); lined up on the
     *  room's tape marks (shared) the cabin stays put for everyone and you walk to your door (no sticks either). */
    floor: null,
    /** Where the venue puts the crew room (venue.js roomInCabin: ROOM_SPOT.L1 as a cabin-frame spot), or null: beside door L1. */
    room: null,
    get locked() { return !!api.floor?.shared; },
    /** The sticks walk and turn; hold A + B a second to switch them off or on. */
    sticks: true,
    place(station) {
      const st = STATION[station ?? 'L1'];
      const f = api.floor, from = f?.shared ? STATION.L1.stand : st.stand;
      const at = f ? rigFrom(from, f.p, f.th, f.y) : st.stand;
      rig.position.set(at.x, at.y ?? 0, at.z);
      rig.rotation.set(0, at.yaw, 0);
      rig.updateMatrixWorld(true);
    },

    /** Put the player at a spot ({ x, z, yaw } in the cabin frame, yaw as the PC rig's): the crew room before the flight. */
    placeAt(spot) {
      // (lined up: the crew room for everyone where door L1's spot is, at L1's place at the table)
      const f = api.floor, from = f?.shared ? (offCabin(spot) ? ROOM_SPOT.L1 : STATION.L1.stand) : spot;
      let at = f ? rigFrom(from, f.p, f.th, f.y) : spot;
      if (f?.shared && api.room && offCabin(spot)) { // the venue's own place for the room: L1's table spot where it says
        const rc = rigFrom(STATION.L1.stand, f.p, f.th, f.y), q = api.room;
        at = rigFrom(ROOM_SPOT.L1, toHeadset([q.x, q.z], rc), q.yaw - rc.yaw, f.y);
      }
      rig.position.set(at.x, at.y ?? 0, at.z);
      rig.rotation.set(0, at.yaw, 0);
      rig.updateMatrixWorld(true);
    },

    /** Both controllers for hands.js: [{ side, pos, quat, grip }] in the world. */
    inputs() {
      const out = [];
      for (const side of SIDES) {
        const c = mr.controllers[side];
        if (!c) continue;
        out.push({ side, pos: c.grip.getWorldPosition(new THREE.Vector3()), quat: c.grip.getWorldQuaternion(new THREE.Quaternion()), grip: mr.btn(side, 'grip'), trigger: mr.btn(side, 'trigger') });
      }
      return out;
    },

    /** Hands this frame, for interact.update: [{ key, pos }]. */
    sources() {
      const out = [];
      for (const side of SIDES) {
        const c = mr.controllers[side];
        if (!c) { dots[side].visible = false; continue; }
        const pos = c.grip.getWorldPosition(new THREE.Vector3());
        dots[side].position.copy(pos);
        dots[side].visible = true;
        out.push({ key: side, pos });
      }
      return out;
    },

    update(dt) {
      mr.update(dt);
      // A + B held: a light buzz that grows while you hold, then a strong one and a toast when it switches
      const both = mr.btn('right', 'a').held && mr.btn('right', 'b').held;
      if (sticksHold.step(both, dt)) {
        api.sticks = !api.sticks;
        mr.pulse('right', 0.9, 120);
        mrHud.toast(t(api.sticks ? 'sticksOn' : 'sticksOff'), api.sticks ? 'good' : 'info');
      } else if (both && sticksHold.progress() > 0 && (buzzT -= dt) <= 0) { mr.pulse('right', 0.1 + 0.3 * sticksHold.progress(), 20); buzzT = 0.15; }
      // walk with the left stick, head-relative; snap turn with the right
      const [sx, sy] = api.sticks ? mr.stick('left') : [0, 0]; // (lined up on the tape marks too: Mond 2026-11-17 "เอาจอยเดินได้ออกด้วย")
      if (sx || sy) {
        const yaw = mr.headYaw();
        rig.position.x += (Math.cos(yaw) * sx + -Math.sin(yaw) * -sy) * 1.6 * dt;
        rig.position.z += (-Math.sin(yaw) * sx + -Math.cos(yaw) * -sy) * 1.6 * dt;
      }
      const [tx] = api.locked || !api.sticks ? [0] : mr.stick('right'); // (lined up: no snap turn, the cabin stays the right way round)
      if (Math.abs(tx) > 0.7 && turnArmed) { mr.turn(tx > 0 ? -Math.PI / 6 : Math.PI / 6); turnArmed = false; }
      if (Math.abs(tx) < 0.3) turnArmed = true;

      // triggers: a panel button under that hand's ray first, else the thing in reach
      const lit = new Map(); // panel -> the button a ray is on
      for (const side of SIDES) {
        const r = mr.ray(side);
        let button = null, on = null, near = null; // (on: where the ray meets that button; near: the closest board it meets)
        for (const p of r ? mrHud.panels : []) {
          const hit = p.pickHit(r);
          if (!hit || hit.distance >= 3) continue;
          if (!near || hit.distance < near.distance) near = hit;
          if (hit.id && !button) { button = hit.id; on = hit; lit.set(p, hit.id); }
        }
        aim(side, on ?? near);
        if (side === 'right') for (const p of mrHud.panels) p.hover(lit.get(p) ?? null);
        if (!mr.btn(side, 'trigger').pressed) continue;
        if (button) { onPanelButton(button); mr.pulse(side, 0.3, 30); continue; }
        if (hands.holding(side)) continue; // the hand that holds something: its trigger is not for the things around
        const id = interact.hoveredBy(side);
        const how = id && hands.byHand(id);
        if (how) { if (typeof how === 'string') hands.hint(how); continue; } // done by hand: grip it, point at it
        if (id) { interact.trigger(id); mr.pulse(side, 0.6, 50); }
      }
    },

    dispose() { for (const d of Object.values(dots)) d.removeFromParent(); for (const b of Object.values(beams)) { b.bar.removeFromParent(); b.tip.removeFromParent(); } },
  };
  return api;
}
