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
import { STATION, ROOM_SPOT, offCabin } from './cabin/layout.js';
import { holdToggle } from './stick-toggle.js';
import { t } from './i18n.js';

export { mrSupported };

export async function enterMr({ renderer, scene, rig, camera }) {
  return startMr({ renderer, scene, rig, camera, hands: false, anchors: true }); // the first await: keep it inside the click (anchors: the saved place, floor-place.js)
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

  const api = {
    mr,
    /** Put the player at their station, facing their door. */
    /** Where the cabin lies on my real floor (floor-place.js: { p, th, y, shared }: where door L1's spot is), or null:
     *  around where I stood at the start. Alone, each station's spot lands there (you need little room); lined up on the
     *  room's tape marks (shared) the cabin stays put for everyone and you walk to your door (no sticks either). */
    floor: null,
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
      const at = f ? rigFrom(from, f.p, f.th, f.y) : spot;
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
        let button = null;
        for (const p of r ? mrHud.panels : []) {
          const hit = p.pickHit(r);
          if (hit?.id && hit.distance < 3) { button = hit.id; lit.set(p, hit.id); break; }
        }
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

    dispose() { for (const d of Object.values(dots)) d.removeFromParent(); },
  };
  return api;
}
