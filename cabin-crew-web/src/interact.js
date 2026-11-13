// What each hand (or the PC crosshair) is on, the "do this now" glow, and what a trigger does.
// A trigger only ever asks the room ({ t:'act', id, target }); the room decides and the next snapshot shows it.
// The handset opens the call panel instead. Holding things (the battery fire) is local in this pass and is
// shown to the others with the SDK 'set' message (data.hold).
import * as THREE from 'three';
import { REACH } from './cabin/layout.js';
import { PALETTE } from './cabin/build.js';
import { mySeat, glowIds, callsFor } from './my-hints.js';

const HOVER = new THREE.Color(PALETTE.hover);
const GLOW = new THREE.Color(PALETTE.amber);
const ray = new THREE.Raycaster();

export function createInteract({ cabin, client, hud, onHold = () => {} }) {
  let snap = null, seat = null, glow = new Set();
  const hovered = new Map(); // source key -> item id
  let hold = null; // 'extinguisher' | 'water' | 'ice' | 'kit' | null
  let calls = null; // { station } while the handset panel is open
  const callListeners = [];

  const world = () => snap?.flight?.world ?? null;
  const openRun = (id) => (snap?.flight?.runs ?? []).some((r) => r.id === id);
  const send = (intent) => { client.send({ t: 'act', ...intent }); return intent; };

  function setHold(h) {
    hold = h;
    onHold(h);
  }

  /** What a trigger on this item means right now: an intent for the room, or something local. */
  function intentFor(item) {
    const w = world();
    switch (item.kind) {
      case 'lever': return { id: w?.doors?.[item.target]?.armed ? 'disarm_door' : 'arm_door', target: item.target };
      case 'window': return { id: 'crosscheck_door', target: item.target };
      case 'handle': return { id: 'open_door', target: item.target };
      case 'jumpseat': case 'card':
        if (item.target !== seat?.station) return { local: 'notYourSeat' };
        return { id: item.kind === 'card' ? 'silent_review' : 'sit_jumpseat', target: item.target };
      case 'handset': return { calls: item.target };
      case 'item': {
        // during the equipment check the rack is for checking; in the cruise R1's kit and any extinguisher can be carried
        if (openRun('equipment_check') || !w?.fire) return { id: 'check_item', target: item.target };
        const kind = item.target.split(':')[1];
        if (kind === 'extinguisher') return { pick: 'extinguisher' };
        if (item.target === 'R1:fire_bag') return { pick: 'kit' };
        return { id: 'check_item', target: item.target };
      }
      case 'pickup': return { pick: item.target };
      case 'fault': return { id: 'fix_fault', target: item.target };
      case 'galley': return { id: 'secure_galley' };
      case 'lav': return { id: 'check_lav' };
      case 'demo': return { id: `demo_${item.target}` };
      case 'passenger': return { id: 'move_passengers' };
      case 'fire': {
        const state = w?.fire?.state;
        if (state === 'bagged') return { id: 'monitor_device' };
        if (hold === 'extinguisher') return { id: 'extinguish' };
        if (hold === 'water') return { id: 'pour_water' };
        if (hold === 'ice') return { id: 'use_ice' };
        if (hold === 'kit') return { id: 'bag_device' };
        return { id: 'pickup_device' }; // a bare hand on the device: allowed, and a lesson
      }
      default: return null;
    }
  }

  const api = {
    get hold() { return hold; },
    get callsOpen() { return calls; },
    get seat() { return seat; },
    glowing: () => glow,

    setSnapshot(s) {
      snap = s;
      seat = mySeat(s, client.id);
      glow = glowIds(s, seat);
      if (s?.phase !== 'flight') { if (hold) setHold(null); if (calls) api.closeCalls(); }
      if (calls) api.renderCalls();
    },

    /** The item a source is on: { key, ray:{origin,dir}, max } (PC look) or { key, pos } (a hand). */
    pick(src) {
      if (src.pos) {
        let best = null, bestD = REACH.hand;
        for (const it of cabin.items.values()) {
          const d = it.pos.distanceTo(src.pos);
          if (d < bestD) { bestD = d; best = it.id; }
        }
        return best;
      }
      ray.set(src.ray.origin, src.ray.dir);
      ray.far = src.max ?? REACH.look;
      const meshes = [...cabin.items.values()].map((it) => it.mesh);
      const hit = ray.intersectObjects(meshes, false)[0];
      return hit?.object.userData.item ?? null;
    },

    /** Every frame: who is on what, and the glow. */
    update(dt, time, sources) {
      hovered.clear();
      for (const s of sources) { const id = api.pick(s); if (id) hovered.set(s.key, id); }
      const on = new Set(hovered.values());
      const pulse = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(time * 4));
      for (const it of cabin.items.values()) {
        const e = it.mesh.material.emissive;
        if (on.has(it.id)) e.copy(HOVER).multiplyScalar(0.55);
        else if (glow.has(it.id)) e.copy(GLOW).multiplyScalar(pulse);
        else e.setRGB(0, 0, 0);
      }
      // carrying the fire kit to the fire is the step itself
      if (hold === 'kit' && world()?.fire && api.nearFire?.() && !api.kitSent) { api.kitSent = true; send({ id: 'fetch_backup' }); }
    },

    hoveredBy: (key) => hovered.get(key) ?? null,

    /** The same path as a real trigger: a hand, a click, or window.game.clickOn. Returns what it did. */
    trigger(itemId) {
      const item = cabin.items.get(itemId);
      if (!item) return { error: 'no_item' };
      const what = intentFor(item);
      if (!what) return { error: 'inert' };
      if (what.local) { hud.toast(what.local, 'info'); return what; }
      if (what.calls) { api.openCalls(what.calls); return what; }
      if (what.pick) { setHold(hold === what.pick ? null : what.pick); api.kitSent = false; return what; }
      if (['extinguish', 'pour_water', 'use_ice', 'bag_device'].includes(what.id)) { send(what); if (what.id !== 'extinguish') setHold(null); return what; }
      return send(what);
    },

    // ------------------------------------------------------------------ the handset panel
    onCalls(fn) { callListeners.push(fn); },
    openCalls(station) { calls = { station }; api.renderCalls(); },
    closeCalls() { calls = null; for (const fn of callListeners) fn(null); },
    renderCalls() { const list = callsFor(snap, seat); for (const fn of callListeners) fn({ station: calls.station, list }); },
    /** Make one call from the open panel (index into the list, or { action, target }). */
    call(which) {
      const list = callsFor(snap, seat);
      const c = typeof which === 'number' ? list[which] : list.find((x) => x.action === which.action && (x.target ?? null) === (which.target ?? null));
      if (!c) return { error: 'no_call' };
      send({ id: c.action, ...(c.target != null ? { target: c.target } : {}) });
      api.closeCalls();
      return c;
    },
  };
  return api;
}
