// Things you hold in your hand, the way a crew member does (MR controllers; a simulated hand drives the same code
// in tests). Close the hand (the grip button) on a thing to take it; it stays in your hand until you open it.
// What it does depends on where you hold it:
//   the interphone handset: lift it to your ear and the line opens (the call list shows by the handset); take it
//     away and the line closes. Hang it back on its cradle; let go anywhere else and it hangs on its cord.
//     The cord is about 1.8 m long when stretched: walk further and it is pulled out of your hand.
//   the silent review card, a briefing question card: hold it up in front of your eyes to read it.
//   a door's arming lever: take its knob and swing it over along its arc; at the end of its travel the door is armed
//     (or, swung back down, disarmed). Let go before the end and it falls back.
//   a door's handle: take it and lift it all the way up: the door opens (and an armed door fires its slide).
//   the cross-check: look at the other door's lever or porthole for a moment when it is yours to check. No button.
//   the galley latch: take it and turn your wrist a quarter turn (70 degrees counts): the carts are locked.
//   the lavatory door: take the handle and push the door in: it folds open (18 cm in counts as checked); let go, it shuts.
//   during the equipment check, an item on my rack: take it off and look at it for a moment, then let go (it goes back).
//   cabin faults (build-models faultMotion): push a reclined seat back upright, fold a tray up, swing an open bin door
//     shut, slide a shade up (each moves on its own hinge or slide as far as the hand takes it; near the end it is put
//     right); carry a bag up into a bin or a laptop down under the seat; a seat belt takes both hands, one on each end,
//     brought together.
// The room only ever hears the same intents as before (interact.trigger / openCalls): this is how you get there.
// On a PC there are no hands: a click does it, and the handset is shown lifted in front of you while the line is open.
import * as THREE from 'three';
import { STATION } from './cabin/layout.js';

const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const deg = (d) => (d * Math.PI) / 180;
const _box = new THREE.Box3();

/** How each kind is held: grab radius, how it sits in the hand, and what holding it near the face does. */
const KINDS = {
  handset: { reach: 0.14 },
  card: { reach: 0.16, read: 1.5 }, // the silent review: read it for a moment
  briefcard: { reach: 0.16, read: 0.5 }, // my question: a look is enough
  lever: { reach: 0.12, pull: true }, // the knob of a door's arming lever
  handle: { reach: 0.15, pull: true }, // a door's lift handle
  galley: { reach: 0.13, pull: true }, // the galley cart latch: a twist
  lav: { reach: 0.16, pull: true, needs: (c) => !!c.lavDoor }, // the lavatory door: a push
  item: { reach: 0.16, read: 1.0, anyFace: true, when: (s) => (s?.flight?.runs ?? []).some((r) => r.id === 'equipment_check') }, // a rack item in the check
  fault: { reach: 0.22, motion: true }, // a cabin fault: how it moves comes from faultMotion
  belt: { reach: 0.22, motion: true }, // a passenger's open seat belt (turbulence)
};
export const GRABBABLE = new Set(Object.keys(KINDS));

const EAR_ON = 0.17, EAR_OFF = 0.3; // the ear piece within this of the head opens the line; past the other it closes
const CORD = 1.8; // the coiled cord stretches about this far from its cradle: further and it slips out of the hand
const HANG_BACK = 0.22; // let go this close to its home and it goes back there (hung up, back on the clip)
const LEVER_END = 0.9; // the share of the lever's travel that counts as all the way over
const LIFT = 0.2; // metres the hand rises to lift a door handle all the way
const LOOK = 1.0; // seconds of looking at the other door that make a cross-check
const PATH_DONE = 0.85; // how far along its way a part must be pushed to count as put right
const JOIN = 0.08; // the two belt ends this close together: buckled
const TWIST = (70 * Math.PI) / 180; // the latch turned this far: locked
const LAV_OPEN = 0.18; // the lavatory door's middle pushed in this far: open enough to see in
const clamp01 = (x) => Math.max(0, Math.min(1, x));

export function createHands({ cabin, interact, camera, lib, hud, state = () => null, pulse = () => {} }) {
  const things = new Map(); // item id -> { item, home:{pos,quat,scale}, hand: side|null, hold: Matrix4, state }
  const hands = new Map(); // side -> { held: id|null, near: id|null }
  let ear = null; // { id, station } while a handset is at my ear
  let reading = null; // { id, t }
  let pcLift = null; // the handset lifted on a PC
  let audio = null;
  let look = { id: null, t: 0, done: false }; // the door I am looking at, for the cross-check

  /** Where a thing sits in the hand (mesh space -> grip space). The model's grip if it has one, else a card hold. */
  function holdMatrix(item) {
    const id = item.mesh.userData.model;
    const g = id && lib?.info(id)?.grip;
    const c = item.mesh.userData.centre;
    if (g) {
      const gripM = new THREE.Matrix4().compose(new THREE.Vector3(...g.position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...g.rotation.map(deg))), new THREE.Vector3(1, 1, 1));
      const m = new THREE.Matrix4().makeRotationY(Math.PI).multiply(gripM.invert());
      if (c) m.multiply(new THREE.Matrix4().makeTranslation(c.x, c.y, c.z));
      return m;
    }
    // a card: held at its lower edge between thumb and fingers, standing up above the fist, its face toward me (+Z)
    const up = c ? 0.09 : item.kind === 'briefcard' ? 0.0 : 0.02;
    return new THREE.Matrix4().compose(new THREE.Vector3(0, up + 0.04, -0.03), new THREE.Quaternion().setFromEuler(new THREE.Euler(deg(-15), 0, 0)), new THREE.Vector3(1, 1, 1));
  }

  /** How a fault or a belt is put right by hand, or null (the greybox, or a fault the world no longer has). */
  function motionOf(item) {
    if (item.kind === 'belt') return { mode: 'join' };
    if (item.kind !== 'fault') return null;
    const f = state()?.flight?.world?.secure?.faults?.find((x) => x.id === item.target);
    return (f && cabin.models?.faultMotion?.(f)) ?? null;
  }

  /** Can this kind be taken in a hand right now (some only in this cabin, some only at one moment)? */
  const usable = (kind) => GRABBABLE.has(kind) && (!KINDS[kind].needs || KINDS[kind].needs(cabin)) && (!KINDS[kind].when || KINDS[kind].when(state()));

  function thing(id) {
    let t = things.get(id);
    const item = cabin.items.get(id);
    if (t && t.item === item) return t;
    if (!item || !usable(item.kind)) return null;
    const motion = KINDS[item.kind].motion ? motionOf(item) : null;
    if (KINDS[item.kind].motion && !motion) return null;
    const m = item.mesh;
    t = {
      id, item, hand: null, motion, join: motion?.mode === 'join', hands: new Set(),
      hold: KINDS[item.kind].pull || motion ? null : holdMatrix(item), state: 'home',
      home: { pos: m.position.clone(), quat: m.quaternion.clone(), scale: m.scale.clone(), rot: m.rotation.clone() },
    };
    things.set(id, t);
    return t;
  }

  const shown = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
  /** The grabbable thing nearest to a hand, within its reach. Where it is now counts (a hanging handset too). */
  function nearest(pos) {
    let best = null, bestD = Infinity;
    for (const it of cabin.items.values()) {
      if (!usable(it.kind) || !shown(it.mesh)) continue;
      const t = things.get(it.id);
      if (t?.hand && !(t.join && t.hands.size < 2)) continue; // (a belt: the other hand takes the other end)
      // (a part to push or carry is taken anywhere on it: the distance to its box; the rest by their grab point)
      const d = KINDS[it.kind].motion ? _box.setFromObject(it.mesh).distanceToPoint(pos) * 2.2 : grabPoint(it, _v).distanceTo(pos);
      if (d < KINDS[it.kind].reach && d < bestD) { bestD = d; best = it.id; }
    }
    return best;
  }

  /** Where a hand takes hold of a thing: the lever by its knob, everything else by its middle. */
  function grabPoint(it, out) {
    if (it.kind === 'lever' && cabin.look === 'model') return it.mesh.localToWorld(out.set(...(lib?.sockets('door-lever')?.knob ?? [0, -0.16, 0.07])));
    if (it.kind === 'lav' && cabin.lavDoor) return it.mesh.localToWorld(out.set(...(lib?.sockets('lav-door-centre')?.handle ?? [0, 1.0, 0.065])));
    return it.mesh.getWorldPosition(out);
  }

  // ------------------------------------------------------------------ door levers and handles: they move with the hand
  const doorOf = (item) => cabin.doors?.[item.target];
  const isArmed = (door) => !!state()?.flight?.world?.doors?.[door]?.armed;
  /** The lever's angle at full travel (armed): the model turns 180 degrees about its Z; the greybox 0.8 of that about X. */
  const armedAngle = (d, id) => d.leverArmed ?? Math.PI * 0.8 * (STATION[id].side < 0 ? 1 : -1);
  /** The lever angle that points its knob at the hand (the knob hangs straight down at 0). */
  function leverTheta(d, pos) {
    const p = d.leverPivot.parent.worldToLocal(_v2.copy(pos)).sub(d.leverPivot.position);
    return (d.leverAxis ?? 'x') === 'z' ? Math.atan2(p.x, -p.y) : Math.atan2(-p.z, -p.y);
  }
  function pullLever(t, inp) {
    const d = doorOf(t.item), A = armedAngle(d, t.item.target);
    if (d.leverPivot.getWorldPosition(_v).distanceTo(inp.pos) > 0.5) return false; // the hand slipped off
    let th = leverTheta(d, inp.pos);
    while (th - t.angle > Math.PI) th -= 2 * Math.PI;
    while (th - t.angle < -Math.PI) th += 2 * Math.PI;
    const u = clamp01(th / A);
    t.angle = u * A;
    d.leverHand = t.angle;
    const armed = isArmed(t.item.target);
    if (u >= LEVER_END && !armed && t.sent !== 'arm') { t.sent = 'arm'; interact.trigger(t.id); pulse(inp.side, 0.7, 60); }
    else if (u <= 1 - LEVER_END && armed && t.sent !== 'disarm') { t.sent = 'disarm'; interact.trigger(t.id); pulse(inp.side, 0.7, 60); }
    else if (u > 0.3 && u < 0.7) t.sent = null;
    return true;
  }
  /**
   * A handle swings up about one end (the bar's long axis is X on the model, Z on the greybox box): lift 0 = at rest,
   * 1 = all the way up (70 degrees).
   */
  function setHandle(t, lift) {
    const m = t.item.mesh;
    if (!t.pivot) {
      m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox, alongX = b.max.x - b.min.x >= b.max.z - b.min.z;
      t.pivot = alongX ? new THREE.Vector3(b.min.x, 0, 0) : new THREE.Vector3(0, 0, b.min.z);
      t.axis = alongX ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(-1, 0, 0); // (so a + angle raises the free end)
    }
    const r = new THREE.Quaternion().setFromAxisAngle(t.axis, lift * 1.2);
    m.quaternion.copy(t.home.quat).multiply(r);
    m.position.copy(t.home.pos).add(_v.copy(t.pivot).sub(_v2.copy(t.pivot).applyQuaternion(r)).applyQuaternion(t.home.quat));
  }
  function liftHandle(t, inp) {
    const m = t.item.mesh;
    m.parent.localToWorld(_v.copy(t.home.pos));
    if (Math.hypot(_v.x - inp.pos.x, _v.z - inp.pos.z) > 0.45) return false; // the hand slipped off
    t.lift = clamp01((inp.pos.y - t.startY) / LIFT);
    setHandle(t, t.lift);
    if (t.lift >= 1 && !t.sent) { t.sent = 'open'; interact.trigger(t.id); pulse(inp.side, 0.8, 80); }
    else if (t.lift < 0.5) t.sent = null;
    return true;
  }

  // ------------------------------------------------------------------ cabin faults: on a path, carried, or two belt ends
  const toParent = (mesh, p) => mesh.parent.worldToLocal(_v2.copy(p));
  function startPath(t, pos) {
    const P0 = t.motion.pose(0), L = toParent(t.item.mesh, pos).clone().applyMatrix4(P0.clone().invert());
    t.path = [];
    for (let i = 0; i <= 16; i++) t.path.push(L.clone().applyMatrix4(t.motion.pose(i / 16)));
    t.u = 0;
  }
  function setPath(t, u) { t.motion.pose(u).decompose(t.item.mesh.position, t.item.mesh.quaternion, _s); t.item.mesh.scale.copy(t.home.scale); }
  /** The hand on the part's way: how far along (0 to 1), and how far off the way the hand is. */
  function alongPath(t, pos) {
    const h = toParent(t.item.mesh, pos), seg = new THREE.Line3(), q = new THREE.Vector3();
    let best = { u: t.u, d: Infinity };
    for (let i = 0; i < t.path.length - 1; i++) {
      seg.set(t.path[i], t.path[i + 1]);
      const k = seg.closestPointToPointParameter(h, true);
      const d = seg.at(k, q).distanceTo(h);
      if (d < best.d) best = { u: (i + k) / (t.path.length - 1), d };
    }
    return best;
  }
  function pushPath(t, inp) {
    const { u, d } = alongPath(t, inp.pos);
    if (d > 0.3) return false; // the hand slipped off
    t.u = u;
    setPath(t, u);
    if (u >= PATH_DONE && !t.sent) { t.sent = 'fix'; interact.trigger(t.id); pulse(inp.side, 0.6, 50); }
    return true;
  }

  // ------------------------------------------------------------------ the galley latch (a twist) and the lavatory door (a push)
  function twistLatch(t, inp) {
    const m = t.item.mesh;
    if (m.getWorldPosition(_v).distanceTo(inp.pos) > 0.3) return false;
    const dq = _q.copy(inp.quat).multiply(t.q0.clone().invert());
    const n = _v2.set(0, 0, 1).applyQuaternion(m.parent.getWorldQuaternion(new THREE.Quaternion())); // the latch faces out of the galley
    let tw = 2 * Math.atan2(dq.x * n.x + dq.y * n.y + dq.z * n.z, dq.w);
    if (tw > Math.PI) tw -= 2 * Math.PI;
    if (tw < -Math.PI) tw += 2 * Math.PI;
    m.rotation.z = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, t.base + tw));
    if (Math.abs(m.rotation.z) >= TWIST && !t.sent) { t.sent = 'lock'; interact.trigger(t.id); pulse(inp.side, 0.7, 60); }
    return true;
  }
  function pushLav(t, inp) {
    const door = cabin.lavDoor, local = door.group.worldToLocal(_v2.copy(inp.pos));
    if (Math.abs(local.x - 0.3) > 0.45 || Math.abs(local.y - 1.0) > 0.5) return false; // the hand slipped off
    door.set(t.d0 + (t.z0 - local.z));
    if (door.d >= LAV_OPEN && !t.sent) { t.sent = 'open'; interact.trigger(t.id); pulse(inp.side, 0.5, 40); }
    return true;
  }

  /** Put a mesh at a world pose, keeping its own scale. */
  function setWorld(mesh, world, scale) {
    mesh.parent.updateWorldMatrix(true, false);
    _m2.copy(mesh.parent.matrixWorld).invert().multiply(world);
    _m2.decompose(mesh.position, mesh.quaternion, _s);
    mesh.scale.copy(scale);
  }

  function goHome(t) {
    const m = t.item.mesh;
    m.position.copy(t.home.pos); m.quaternion.copy(t.home.quat); m.scale.copy(t.home.scale);
    t.state = 'home';
    cord(t);
  }

  /** A handset let go away from its cradle hangs on its cord, ear piece down, swinging a little. */
  function hang(t, time = 0) {
    const st = STATION[t.item.target];
    const c = st.handset.cradle, s = Math.sin(time * 1.8) * 0.06 * Math.max(0, 1 - (time - (t.hungAt ?? 0)) / 6);
    _q.setFromEuler(new THREE.Euler(Math.PI + s, c.yaw, 0, 'YXZ'));
    _v.set(st.handset.x + Math.sin(c.yaw) * 0.06, 0.62, st.handset.z + Math.cos(c.yaw) * 0.06);
    t.item.mesh.parent.updateWorldMatrix(true, false);
    setWorld(t.item.mesh, _m.compose(_v, _q, _s.set(1, 1, 1)), t.home.scale);
    t.state = 'hanging';
  }

  // ------------------------------------------------------------------ the handset cord: a thin tube, cradle to mouth piece
  const cordMat = new THREE.MeshLambertMaterial({ color: '#1d1f24' });
  const cords = new Map(); // item id -> mesh
  function cord(t) {
    if (t.item.kind !== 'handset') return;
    let mesh = cords.get(t.id);
    if (t.state === 'home') { if (mesh) mesh.visible = false; return; }
    const st = STATION[t.item.target], c = st.handset.cradle;
    const a = new THREE.Vector3(c.x + Math.sin(c.yaw) * 0.01, c.y + 0.03, c.z + Math.cos(c.yaw) * 0.01); // the cord leaves the plate low down
    const b = t.item.mesh.localToWorld(new THREE.Vector3(0, -0.105, 0)); // the bottom of the mouth piece
    const len = a.distanceTo(b);
    const sag = Math.max(0.05, 0.6 - len * 0.45);
    const mid = a.clone().lerp(b, 0.5); mid.y = Math.min(a.y, b.y) - sag;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const parent = t.item.mesh.parent;
    const geo = new THREE.TubeGeometry(curve, 16, 0.005, 4, false);
    geo.applyMatrix4(_m.copy(parent.matrixWorld).invert());
    if (!mesh) { mesh = new THREE.Mesh(geo, cordMat); mesh.frustumCulled = false; parent.add(mesh); cords.set(t.id, mesh); }
    else { mesh.geometry.dispose(); mesh.geometry = geo; }
    mesh.visible = true;
  }

  // ------------------------------------------------------------------ a little sound: the line opening, the hang-up click
  function beep(freq = 440, ms = 120, vol = 0.05) {
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = freq; g.gain.value = vol;
      o.connect(g).connect(audio.destination);
      o.start(); o.stop(audio.currentTime + ms / 1000);
    } catch { /* no sound: fine */ }
  }

  function grab(side, id) {
    const t = thing(id);
    if (!t) return false;
    const inp = inputsBySide.get(side);
    if (t.join) { // a belt end in each hand
      t.hands.add(side);
      t.hand ??= side;
      t.state = 'held';
      hands.get(side).held = id;
      if (t.hands.size === 1) t.sent = null;
      pulse(side, 0.4, 40);
      return true;
    }
    t.hand = side;
    t.state = 'held';
    t.sent = null;
    hands.get(side).held = id;
    if (t.motion?.mode === 'path') startPath(t, inp.pos);
    if (t.motion?.mode === 'carry') { // it stays in the hand the way it was taken
      t.item.mesh.updateWorldMatrix(true, false);
      t.hold = _m.compose(inp.pos, inp.quat, _s.set(1, 1, 1)).invert().multiply(t.item.mesh.matrixWorld).clone();
    }
    if (t.item.kind === 'lever') { const d = doorOf(t.item); t.angle = d.leverPivot.rotation[d.leverAxis ?? 'x']; }
    if (t.item.kind === 'handle') { t.startY = inputsBySide.get(side)?.pos.y ?? 0; t.lift = 0; }
    if (t.item.kind === 'galley') { t.q0 = inp.quat.clone(); t.base = t.item.mesh.rotation.z; t.item.mesh.userData.held = true; }
    if (t.item.kind === 'lav') { t.z0 = cabin.lavDoor.group.worldToLocal(inp.pos.clone()).z; t.d0 = cabin.lavDoor.d; }
    pulse(side, 0.4, 40);
    return true;
  }

  function release(side, why = 'open') {
    const h = hands.get(side);
    const t = h?.held && things.get(h.held);
    if (!t) return;
    h.held = null;
    if (t.join) { // one end let go: the other hand may still hold the other
      t.hands.delete(side);
      t.hand = [...t.hands][0] ?? null;
      if (!t.hand) t.state = 'home';
      return;
    }
    t.hand = null;
    if (t.motion?.mode === 'path') { t.state = 'returning-path'; return; } // (put right: the room swaps it back soon)
    if (t.motion?.mode === 'carry') {
      const at = toParent(t.item.mesh, t.item.mesh.getWorldPosition(_v));
      if (t.motion.done(at)) { // stowed: it goes out of sight; if the room says no, it is back where it was
        t.item.mesh.visible = false;
        t.state = 'stowed';
        t.stowedAt = performance.now();
        interact.trigger(t.id);
        pulse(side, 0.5, 40);
      } else goHome(t);
      return;
    }
    if (t.item.kind === 'lever') { doorOf(t.item).leverHand = null; t.state = 'home'; return; } // it goes where the world says
    if (t.item.kind === 'handle') { t.state = 'returning'; return; }
    if (t.item.kind === 'galley') { // locked stays turned; not far enough and it turns back
      t.item.mesh.userData.held = false;
      t.item.mesh.rotation.z = state()?.flight?.world?.secure?.galley ? Math.PI / 2 : 0;
      t.state = 'home';
      return;
    }
    if (t.item.kind === 'lav') { t.state = 'closing'; return; }
    if (ear?.id === t.id) closeLine();
    if (reading?.id === t.id) reading = null;
    const homeWorld = t.item.mesh.parent.localToWorld(t.home.pos.clone());
    const dHome = t.item.mesh.getWorldPosition(_v).distanceTo(homeWorld);
    if (t.item.kind === 'handset' && dHome > HANG_BACK) { t.hungAt = performance.now() / 1000; hang(t, t.hungAt); cord(t); if (why === 'cord') hud.toast('cordPulled', 'info'); }
    else { goHome(t); if (t.item.kind === 'handset') beep(900, 40, 0.03); }
  }

  function openLine(t) {
    ear = { id: t.id, station: t.item.target };
    beep(425, 350, 0.035); // the line: a short tone
    interact.openCalls(t.item.target);
    pulse(t.hand, 0.3, 30);
  }
  function closeLine() {
    if (!ear) return;
    ear = null;
    if (interact.callsOpen?.station) interact.closeCalls();
  }

  const headPos = new THREE.Vector3(), headDir = new THREE.Vector3();
  const inputsBySide = new Map();

  const api = {
    /** The thing a hand holds (item id) or null. */
    holding: (side) => hands.get(side)?.held ?? null,
    /** Is this a thing you take in your hand (so a trigger on it does nothing)? */
    grabbable: (id) => { const it = cabin.items.get(id); return !!it && usable(it.kind) && (!KINDS[it.kind].motion || !!motionOf(it)); },
    get ear() { return ear; },
    get reading() { return reading && { ...reading }; },
    get looking() { return look.id && { ...look }; },
    /** Where each grabbable thing is: home, held (by which hand) or hanging. */
    state: () => Object.fromEntries([...things.values()].filter((t) => t.state !== 'home').map((t) => [t.id, t.hand ? `held:${t.hand}` : t.state])),

    /**
     * Every frame. inputs: [{ side, pos: Vector3, quat: Quaternion, grip: { held, pressed, released } }] (world space).
     * Hands that are gone let go of what they held.
     */
    update(dt, time, inputs) {
      camera.getWorldPosition(headPos);
      camera.getWorldDirection(headDir);
      const seen = new Set();
      // a thing the room has put away (a fault put right, a belt done): let go of it
      for (const [id, t] of things) {
        if (cabin.items.get(id) === t.item) continue;
        for (const h of hands.values()) if (h.held === id) h.held = null;
        things.delete(id);
      }
      inputsBySide.clear();
      for (const inp of inputs) inputsBySide.set(inp.side, inp);
      for (const inp of inputs) {
        seen.add(inp.side);
        if (!hands.has(inp.side)) hands.set(inp.side, { held: null });
        const h = hands.get(inp.side);
        if (!h.held && inp.grip.pressed) { const id = nearest(inp.pos); if (id) grab(inp.side, id); }
        else if (h.held && !inp.grip.held) { release(inp.side); continue; }
        const t = h.held && things.get(h.held);
        if (!t) continue;
        if (KINDS[t.item.kind].pull) { // these stay where they are fixed: they move as far as the hand takes them
          const ok = { lever: pullLever, handle: liftHandle, galley: twistLatch, lav: pushLav }[t.item.kind](t, inp);
          if (!ok) release(inp.side);
          continue;
        }
        if (t.motion?.mode === 'path') { if (!pushPath(t, inp)) release(inp.side); continue; }
        if (t.join) {
          if (t.hands.size === 2 && !t.sent) {
            const [a, b] = [...t.hands].map((s) => inputsBySide.get(s)?.pos);
            if (a && b && a.distanceTo(b) < JOIN) { t.sent = 'buckle'; interact.trigger(t.id); for (const s of t.hands) pulse(s, 0.7, 60); }
          }
          continue;
        }
        // the thing follows the hand
        _m.compose(inp.pos, inp.quat, _s.set(1, 1, 1)).multiply(t.hold);
        setWorld(t.item.mesh, _m, t.home.scale);
        t.item.mesh.updateMatrixWorld(true);
        if (t.item.kind === 'handset') {
          const st = STATION[t.item.target];
          if (Math.hypot(inp.pos.x - st.handset.x, inp.pos.y - st.handset.y, inp.pos.z - st.handset.z) > CORD) { release(inp.side, 'cord'); continue; }
          const earAt = t.item.mesh.localToWorld(_v.set(0, 0.083, 0.03));
          const d = earAt.distanceTo(headPos);
          if (!ear && d < EAR_ON) openLine(t);
          else if (ear?.id === t.id && d > EAR_OFF) closeLine();
          cord(t);
        } else if (t.motion?.mode === 'carry') {
          // (carried: it only follows the hand; letting go decides)
        } else {
          // reading: the card in front of my eyes, close, its face toward me
          const at = t.item.mesh.getWorldPosition(_v2), to = _v.copy(at).sub(headPos);
          const dist = to.length(), facing = to.normalize().dot(headDir);
          const face = _v.set(0, 0, 1).applyQuaternion(t.item.mesh.getWorldQuaternion(_q)), towardMe = -face.dot(headDir);
          const ok = dist > 0.12 && dist < 0.55 && facing > 0.85 && (KINDS[t.item.kind].anyFace || towardMe > 0.5);
          if (ok) {
            if (reading?.id !== t.id) reading = { id: t.id, t: 0, done: false };
            reading.t += dt;
            if (!reading.done && reading.t >= KINDS[t.item.kind].read) {
              reading.done = true;
              pulse(inp.side, 0.3, 30);
              interact.trigger(t.id); // the same path as a click: the room decides (my card only, the right moment)
            }
          } else if (reading?.id === t.id) reading = null;
        }
      }
      for (const [side, h] of hands) if (!seen.has(side) && h.held) release(side, 'gone');
      // a hanging handset swings a little; a handle let go drops back down
      for (const t of things.values()) {
        if (t.state === 'hanging') { hang(t, time); cord(t); }
        if (t.state === 'returning') {
          t.lift = Math.max(0, t.lift - dt * 4);
          setHandle(t, t.lift);
          if (!t.lift) t.state = 'home';
        }
        if (t.state === 'closing') { // the lavatory door folds shut by itself
          cabin.lavDoor.set(cabin.lavDoor.d - dt * 0.6);
          if (!cabin.lavDoor.d) t.state = 'home';
        }
        if (t.state === 'returning-path') { // let go before it was put right: it goes back the way it came
          t.u = Math.max(0, t.u - dt * 3);
          setPath(t, t.u);
          if (!t.u) t.state = 'home';
        }
        if (t.state === 'stowed' && performance.now() - t.stowedAt > 800) { t.item.mesh.visible = true; goHome(t); } // the room said no
      }

      // the cross-check: with hands (MR), look at the other door's lever or porthole for a moment when it is mine to check
      if (inputs.length) {
        const id = interact.pick({ ray: { origin: headPos, dir: headDir }, max: 4.5 });
        const it = id && cabin.items.get(id);
        const win = it && (it.kind === 'window' || it.kind === 'lever') ? `${it.target}:window` : null;
        if (win && interact.glowing().has(win)) {
          if (look.id !== win) look = { id: win, t: 0, done: false };
          look.t += dt;
          if (!look.done && look.t >= LOOK) {
            look.done = true;
            interact.trigger(win);
            for (const s of inputsBySide.keys()) pulse(s, 0.3, 30);
          }
        } else look = { id: null, t: 0, done: false };
      }

      // a PC: the handset is shown lifted while its line is open (a click opened it)
      const pcStation = !inputs.length && interact.callsOpen?.station;
      const pcId = pcStation ? `${pcStation}:handset` : null;
      if (pcLift && pcLift !== pcId) { const t = things.get(pcLift); if (t && !t.hand) goHome(t); pcLift = null; }
      if (pcId && !things.get(pcId)?.hand) {
        const t = thing(pcId);
        if (t) {
          pcLift = pcId;
          t.state = 'lifted';
          _m.compose(camera.localToWorld(_v.set(0.2, -0.2, -0.42)), camera.getWorldQuaternion(_q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25, -0.5, 0.35))), _s.set(1, 1, 1));
          setWorld(t.item.mesh, _m, t.home.scale);
          t.item.mesh.updateMatrixWorld(true);
          cord(t);
        }
      }
    },

    /** Everything back where it belongs (a new flight, leaving MR). */
    reset() {
      for (const [, h] of hands) h.held = null;
      for (const t of things.values()) {
        t.hand = null;
        if (t.item.kind === 'lever') { doorOf(t.item).leverHand = null; t.state = 'home'; }
        else if (t.item.kind === 'handle') { setHandle(t, 0); t.state = 'home'; }
        else if (t.item.kind === 'galley') { t.item.mesh.userData.held = false; t.state = 'home'; }
        else if (t.item.kind === 'lav') { cabin.lavDoor.set(0); t.state = 'home'; }
        else if (t.motion?.mode === 'path') { setPath(t, 0); t.state = 'home'; }
        else if (t.join) { t.hands.clear(); t.state = 'home'; }
        else { t.item.mesh.visible = true; goHome(t); }
      }
      ear = null; reading = null; pcLift = null;
    },
  };
  return api;
}
