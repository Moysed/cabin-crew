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
//   the battery fire: take an extinguisher off a rack, pull its safety pin out with the other hand, aim the nozzle at
//     the fire and squeeze the trigger (it sprays while you squeeze; 1.5 s on the fire puts it out). Take the water
//     bottle or the ice bucket from the galley and tip it over the device to pour. Take the fire bag off R1's rack and
//     bring it down over the device to bag it. Let go of any of them and it is back where it came from.
//   the safety demo: take each prop off the drinks cart's top (in the hand it is life size), turn to the passengers and hold it up
//     in front of you, about shoulder height or higher, for 1.5 s. Let go: it is back on its peg. The order is the room's.
//   boarding: take a boarding pass out of the passenger's hand and hold it up to read it (let go: it is back in their
//     hand). The oversized bag, once tagged: it is heavy, so it takes both arms (both hands on it) to lift; carry it
//     to the ground staff at the L1 door and let go there. Put down anywhere else, it is back in the aisle.
//   my crew bag (a trolley, by the crew room door): take it by its handle and it rolls along behind the hand on its
//     wheels, the bag itself (not a copy in the hand). Lift it up into my crew bin by my door and let go: stowed. Let go
//     anywhere else and it stands on its wheels there until I take it again.
//   the service: both hands on a push handle take the cart and move it (let go of both: it is parked). The brake pedal:
//     no feet in MR, so reach down, close your hand on it and press it down. Take the cup off the cart in one hand and
//     a drink in the other, tip the drink over the cup and it fills; bring the cup to the passenger and they take it.
//     A blanket or a sick bag from the locker is handed over the same way.
//   cabin faults (build-models faultMotion): push a reclined seat back upright, fold a tray up, swing an open bin door
//     shut, slide a shade up (each moves on its own hinge or slide as far as the hand takes it; near the end it is put
//     right); carry a bag up into a bin or a laptop down under the seat; a seat belt takes both hands, one on each end,
//     brought together.
// Weight (jiggle.js): a thing in the hand sways about the grip as the hand speeds up and stops, my trolley rocks round
// a turn and rattles on its wheels (lifted, it swings from the hand), and a thing let go falls, lands and wobbles still.
// Put down: let go of a thing you carry and it drops onto what is under it (a worktop, a seat, the cart top, the floor),
// standing upright, and stays there until someone takes it again. Let go close to its own place (22 cm) and it goes
// back there (on its rack, its peg, the cart). The handset still hangs on its cord; a boarding pass goes back to its
// passenger; cabin faults keep their own rules.
// The room only ever hears the same intents as before (interact.trigger / openCalls): this is how you get there.
// On a PC there are no hands: a click does it, and the handset is shown lifted in front of you while the line is open.
import * as THREE from 'three';
import { STATION, CABIN, EXIT_HATCH } from './cabin/layout.js';
import { SWAY, makeSway, handAccel, stepSway, stepRoll, rumble, makeSettle, stepSettle } from './jiggle.js';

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
  lav: { reach: 0.16, pull: true, needs: (c) => !!c.lavDoor }, // a lavatory door: a push (only lav D's counts as checked)
  fixture: { reach: 0.12, press: true }, // a lavatory tap or flush button: grip (or trigger) on it uses it, nothing is held
  item: { reach: 0.16, read: 1.0, anyFace: true, when: (s, it) => checking(s) || !!toolOf(it, s) }, // a rack item in the check; a fire tool
  pickup: { reach: 0.16, when: (s, it) => !!toolOf(it, s) }, // the galley water and ice (fire); cart drinks, blanket, sick bag (service)
  cup: { reach: 0.1, when: (s, it) => !!toolOf(it, s) }, // the cup on the cart
  cart: { reach: 0.12, pull: true, two: true, needs: (c) => !!c.cart }, // the drinks cart: both hands on a push handle
  pass: { reach: 0.14, read: 0.8, anyFace: true }, // a boarding pass in a passenger's hand
  demo: { reach: 0.16, show: 1.5, when: (s, it) => demoOn(s) && it.target !== 'exits' }, // a safety demo prop (the belt: its tongue end; the exits are pointed out)
  beltend: { reach: 0.16, life: true, when: (s) => demoOn(s) }, // the demo belt's buckle end: held the way it was taken
  tag: { reach: 0.14, when: (s) => s?.flight?.world?.boarding?.bag?.state === 'aisle' }, // a spare bag tag (the galley), for the oversized bag
  bag: { reach: 0.3, two: true, when: (s) => s?.flight?.world?.boarding?.bag?.state === 'tagged' }, // the oversized bag, tagged: both arms
  brake: { reach: 0.12, pull: true, needs: (c) => !!c.cart }, // the cart's brake pedal
  fault: { reach: 0.22, motion: true }, // a cabin fault: how it moves comes from faultMotion
  supply: { reach: 0.17, motion: true, when: (s, it) => !!it.ready?.() }, // the service from scratch: drinks basket, meal carrier, coffee jug
  part: { reach: 0.22, motion: true }, // any seat back, tray, bin door or shade, any time (build-models parts): it stays where it is left
  belt: { reach: 0.22, motion: true }, // a passenger's open seat belt (turbulence)
  crewbag: { reach: 0.12, when: (s, it) => s?.phase === 'flight' && !!s.flight?.world?.crewBags && s.flight.world.crewBags[it.target] !== 'stowed' }, // my own trolley: anywhere on it
};
export const GRABBABLE = new Set(Object.keys(KINDS));

const demoOn = (s) => (s?.flight?.runs ?? []).some((r) => r.id === 'safety_demo');
const checking = (s) => (s?.flight?.runs ?? []).some((r) => r.id === 'equipment_check');
const fireNow = (s) => { const f = s?.flight?.world?.fire; return !!f && f.state !== 'bagged'; };
const serving = (s) => { const w = s?.flight?.world; return (!!w?.service && !w.service.over) || (w?.calls ?? []).some((c) => c.state === 'answered'); };
/** What a tool puts in my hands (interact's hold): extinguisher, water, ice, kit (the fire bag); a drink, a blanket. */
const TOOL_HOLD = { extinguisher: 'extinguisher', fire_bag: 'kit', water: 'water', ice: 'ice' };
const holdName = (t) => TOOL_HOLD[t.tool] ?? (t.tool === 'cup' ? t.drink ?? null : t.item.target);
/** The tool a thing is right now (null: not one to take in a hand at this moment). */
function toolOf(it, s) {
  if (it.kind === 'item') return !fireNow(s) || checking(s) ? null : it.target.endsWith(':extinguisher') ? 'extinguisher' : it.target === 'R1:fire_bag' ? 'fire_bag' : null;
  if (it.kind === 'pickup' && it.id.startsWith('galley:') && (it.target === 'water' || it.target === 'ice')) return fireNow(s) ? it.target : null;
  if (it.kind === 'pickup' && it.id.startsWith('cart:')) return serving(s) || fireNow(s) ? 'drink' : null;
  if (it.kind === 'pickup' && it.id.startsWith('locker:')) return serving(s) ? 'give' : null;
  if (it.kind === 'cup') return serving(s) ? 'cup' : null;
  return null;
}
// My crew bag is a trolley: it rolls, it is not held up in the air (Mond 2026-11-25: "really carried and really
// dragged"). Its grip is in my hand and its wheels are on the floor behind the hand, the bag leaning between the two;
// the wheels stay where they are until the hand pulls them along, so it trails round a corner like a real one. Lifted
// higher than its own length, it hangs from the hand. (crew-trolley: the wheels and the handle at its back, -Z)
export const BAG_AXLE = new THREE.Vector3(0, 0.035, -0.09), BAG_L = 0.975;
const _tx = new THREE.Vector3(), _ty = new THREE.Vector3(), _tz = new THREE.Vector3(), _th = new THREE.Vector3(), _tm = new THREE.Matrix4();
/**
 * The trolley's pose (its model origin, world) with its grip at `hand`. drag: { w: wheels (world) or null, dir } is kept
 * from frame to frame; null wheels start behind me along `ahead`. Writes outPos / outQuat.
 */
export function trolleyPose(drag, hand, floorY, ahead, outPos, outQuat) {
  const h = hand.y - floorY - BAG_AXLE.y, r = h < BAG_L ? Math.sqrt(Math.max(0, BAG_L * BAG_L - Math.max(0, h) ** 2)) : 0;
  if (!drag.w) { drag.dir.copy(ahead).setY(0).normalize(); drag.w = new THREE.Vector3(hand.x, 0, hand.z).addScaledVector(drag.dir, -r); }
  _th.set(hand.x - drag.w.x, 0, hand.z - drag.w.z);
  if (_th.lengthSq() > 1e-6) drag.dir.copy(_th).normalize(); // (the hand straight over the wheels: it keeps facing as it was)
  drag.w.set(hand.x, 0, hand.z).addScaledVector(drag.dir, -r); // a rigid handle: the wheels follow at its length
  drag.w.y = floorY + BAG_AXLE.y + Math.max(0, h - BAG_L); // (lifted: off the floor)
  _ty.copy(hand).sub(drag.w).normalize(); // the bag's up: from its wheels to its grip
  _tz.copy(drag.dir).negate().addScaledVector(_ty, _ty.dot(drag.dir)).normalize(); // its front: away from the hand, up off the floor
  _tx.crossVectors(_ty, _tz);
  outQuat.setFromRotationMatrix(_tm.makeBasis(_tx, _ty, _tz));
  outPos.copy(drag.w).sub(_th.copy(BAG_AXLE).applyQuaternion(outQuat));
}
const BIN_NEAR = 0.45; // the bag let go this close to my crew bin's opening: it goes in

const DRINK_COLOUR = { water: '#8fc4e6', juice: '#f0a030', coffee: '#6b4423' };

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
const PIN_PULL = 0.06; // the pin hand this far from the pin's place: it is out
const SPRAY = 1.5; // seconds of spray on the fire that put it out
const POUR = 0.8; // seconds of pouring over the device
const BAG_NEAR = 0.25; // the bag this close to the device: it goes in
const FILL = 0.6; // seconds of pouring into the cup
const GIVE_NEAR = 0.2; // a cup or a blanket this close to the passenger: they take it
const PEDAL = 0.03; // the brake pedal pressed down this far: braked
const HANDLE = { y: 0.99, z: 0.4, x: 0.13 }; // the cart's push handles (cart-body model): a bar at each end
const BELT_CLICK = 0.05; // the demo belt's tongue tip this close to the buckle's slot: it clicks in
const BELT_PULL = 0.1; // then the hands this much further apart: pulled tight
const BELT_LIFT = 0.07; // then the buckle hand this much higher: the flap lifted, open again
const POINT_HOLD = 0.4; // seconds of pointing at one group of exits that count
const POINT_COS = Math.cos((25 * Math.PI) / 180); // the hand's pointing line within this angle of an exit
const POINT_OUT = 0.3; // the arm out: the hand this far from my head (across the floor)
const EXIT_GROUPS = ['front', 'wings', 'rear', 'floor'];
const TAG_NEAR = 0.12; // the tag held this close to the bag's handle...
const TAG_TIE = 0.6; // ...this long: tied on
const HANDOVER_NEAR = 0.5; // the bag let go this close to the ground staff's spot: handed over
const _one = new THREE.Vector3(1, 1, 1); // (a demo prop is shrunk on the cart; in the hand it is life size)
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
    const g = id && item.kind !== 'pass' && lib?.info(id)?.grip; // (a boarding pass is held up like a card, its face to me, to be read: Mond 2026-12-02)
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
    if (item.kind === 'part' || item.kind === 'supply') return item.motion ?? null;
    if (item.kind !== 'fault') return null;
    const f = state()?.flight?.world?.secure?.faults?.find((x) => x.id === item.target);
    return (f && cabin.models?.faultMotion?.(f)) ?? null;
  }

  /** Can this kind be taken in a hand right now (some only in this cabin, some only at one moment)? */
  const usable = (it) => GRABBABLE.has(it.kind) && (it.kind !== 'crewbag' || it.target === interact.seat?.station) && (!KINDS[it.kind].needs || KINDS[it.kind].needs(cabin)) && (!KINDS[it.kind].when || KINDS[it.kind].when(state(), it) || things.get(it.id)?.state === 'down');

  function thing(id, force = false) {
    let t = things.get(id);
    const item = cabin.items.get(id);
    if (t && t.item === item) return t;
    if (!item || !GRABBABLE.has(item.kind) || (!force && !usable(item))) return null;
    const motion = KINDS[item.kind].motion ? motionOf(item) : null;
    if (KINDS[item.kind].motion && !motion) return null;
    const m = item.mesh;
    t = {
      id, item, hand: null, motion, join: motion?.mode === 'join', hands: new Set(),
      hold: KINDS[item.kind].pull || motion ? null : holdMatrix(item), state: 'home',
      home: { pos: m.position.clone(), quat: m.quaternion.clone(), scale: m.scale.clone(), rot: m.rotation.clone() },
      pin: m.userData.pin ?? null, pinHome: m.userData.pin?.position.clone() ?? null, homeParent: m.parent,
      drink: null,
    };
    things.set(id, t);
    return t;
  }

  const shown = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
  /** The grabbable thing nearest to a hand, within its reach. Where it is now counts (a hanging handset too). */
  function nearest(pos) {
    _handPos.copy(pos);
    let best = null, bestD = Infinity;
    for (const it of cabin.items.values()) {
      if (!usable(it) || !shown(it.mesh)) continue;
      const t = things.get(it.id);
      if (t?.hand && !((t.join || KINDS[it.kind].two) && t.hands.size < 2)) continue; // (a belt, the cart: the other hand takes the other end)
      // (a part to push or carry is taken anywhere on it: the distance to its box; the rest by their grab point)
      const d = KINDS[it.kind].motion ? _box.setFromObject(it.mesh).distanceToPoint(pos) * 2.2 : it.kind === 'bag' || it.kind === 'crewbag' ? _box.setFromObject(it.mesh).distanceToPoint(pos) : grabPoint(it, _v).distanceTo(pos);
      if (d < KINDS[it.kind].reach && d < bestD) { bestD = d; best = it.id; }
    }
    return best;
  }

  const _handPos = new THREE.Vector3();
  /** The point on the cart's push handles nearest to a world point (in the world). */
  function handleNear(p) {
    const g = cabin.cart.group, l = g.worldToLocal(p);
    l.set(Math.max(-HANDLE.x, Math.min(HANDLE.x, l.x)), HANDLE.y, l.z < 0 ? -HANDLE.z : HANDLE.z);
    return g.localToWorld(l);
  }

  /** Where a hand takes hold of a thing: the lever by its knob, everything else by its middle. */
  function grabPoint(it, out) {
    if (it.kind === 'lever' && cabin.look === 'model') return it.mesh.localToWorld(out.set(...(lib?.sockets('door-lever')?.knob ?? [0, -0.16, 0.07])));
    if (it.kind === 'cart') return handleNear(out.copy(_handPos));
    if (it.target === 'belt' && (it.kind === 'demo' || it.kind === 'beltend')) return _box.setFromObject(it.mesh).getCenter(out); // (two halves side by side)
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
    const u0 = t.motion.u0 ?? 0;
    const P0 = t.motion.pose(u0), L = toParent(t.item.mesh, pos).clone().applyMatrix4(P0.clone().invert());
    t.path = [];
    for (let i = 0; i <= 16; i++) t.path.push(L.clone().applyMatrix4(t.motion.pose(i / 16)));
    // (pose() also moves what rides on the part, like a bin door's row label: sampling the way left it at the far
    // end, floating off a door still shut. Put it back where the part is.)
    t.motion.pose(u0);
    t.u = u0;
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
    if (t.motion.free) { if ((u < 0.02 || u > 0.98) && !t.endPulse) { t.endPulse = true; pulse(inp.side, 0.25, 25); } else if (u > 0.05 && u < 0.95) t.endPulse = false; return true; }
    if (u >= PATH_DONE && !t.sent) { t.sent = 'fix'; interact.trigger(t.id); pulse(inp.side, 0.6, 50); }
    return true;
  }

  // ------------------------------------------------------------------ the coffee jug: tipped over the cart's coffee pot
  const POUR_POT = 1.0;
  function pourJug(t, inp, dt) {
    const pot = cabin.items.get('cart:coffee')?.mesh;
    const m = t.item.mesh, s = streamOf(t);
    const up = _v.set(0, 1, 0).applyQuaternion(m.getWorldQuaternion(_q)), tipped = up.y < 0.2;
    const mouth = m.localToWorld(_v2.set(0, 0.12 - (m.userData.centre?.y ?? 0), 0.05));
    const p = pot?.getWorldPosition(new THREE.Vector3());
    const over = tipped && p && Math.hypot(mouth.x - p.x, mouth.z - p.z) < 0.14 && mouth.y > p.y && mouth.y < p.y + 0.45;
    s.visible = tipped && cabin.galley.F.coffee > 0;
    if (s.visible) { s.position.copy(s.parent.worldToLocal(mouth.clone())); s.scale.set(1, Math.max(0.05, mouth.y - (over ? p.y + 0.12 : 0.02)), 1); }
    if (!over) { t.filling = 0; return; }
    t.filling = (t.filling ?? 0) + dt;
    if (t.filling >= POUR_POT && !t.sent) { t.sent = 'pot'; interact.trigger(t.id); pulse(inp.side, 0.5, 50); }
  }

  // ------------------------------------------------------------------ any seat back, tray, bin door, shade (build-models parts)
  /** A free cabin part at the hand: made a thing for this grab (it goes back to its instance when let go). */
  function takePart(pos) {
    const P = cabin.parts;
    const key = P?.near(pos, KINDS.part.reach * 0.7);
    if (!key) return null;
    const { mesh, motion } = P.take(key);
    const id = `part:${key}`;
    cabin.addItem(id, 'part', key, mesh, { motion });
    things.delete(id);
    return id;
  }
  function leavePart(t) {
    cabin.parts.leave(t.item.target, t.u ?? 0);
    cabin.removeItem(t.id);
    things.delete(t.id);
    t.state = 'home';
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
    const door = t.item.door ?? cabin.lavDoor, local = door.group.worldToLocal(_v2.copy(inp.pos));
    if (Math.abs(local.x - 0.3) > 0.45 || Math.abs(local.y - 1.0) > 0.5) return false; // the hand slipped off
    door.set(t.d0 + (t.z0 - local.z));
    if (door.d >= LAV_OPEN && !t.sent) { t.sent = 'open'; if (t.item.target !== 'E') interact.trigger(t.id); pulse(inp.side, 0.5, 40); }
    return true;
  }

  // ------------------------------------------------------------------ the fire: extinguisher (pin, aim, squeeze), pour, bag
  const fireState = () => state()?.flight?.world?.fire?.state ?? null;
  const fireAtNow = (out) => { const f = cabin.items.get('fire'); return f ? f.mesh.getWorldPosition(out) : null; };
  /** Make sure interact knows what I hold (the room checks it when I use it). */
  function wantHold(t) { const h = holdName(t); if (h) interact.takeHold(h); }

  // ------------------------------------------------------------------ the service: the cart, the brake, a cup, handing over
  function pushCart(t, inp) {
    if (handleNear(_v.copy(inp.pos)).distanceTo(inp.pos) > 0.35) return false; // the hand slipped off
    if (inp.side !== t.hand) return true; // (the cart moves once a frame, from the first hand)
    const both = [...t.hands].map((s) => inputsBySide.get(s)?.pos).filter(Boolean);
    if (both.length < 2 || !interact.cart.pushing) { t.off = null; return true; }
    const mid = _v2.copy(both[0]).add(both[1]).multiplyScalar(0.5);
    if (!t.off) t.off = { x: interact.cart.x - mid.x, z: interact.cart.z - mid.z };
    interact.moveCart(mid.x + t.off.x, mid.z + t.off.z);
    return true;
  }
  /** A demo prop held up for the passengers: in front of me, high, while I face the cabin (they sit toward the rear, +Z). */
  /** Can the passengers see this (world point)? In front of me, high, while I face the cabin. */
  function inView(at) {
    const to = _v.copy(at).sub(headPos);
    return to.dot(headDir) > 0.15 && Math.hypot(to.x, to.z) < 0.9 && at.y > headPos.y - 0.45 && headDir.z > 0.5;
  }
  function showProp(t, inp, dt) {
    if (t.item.target === 'belt') return; // (the belt is shown by doing it: fasten, pull tight, open)
    const ok = inView(t.item.mesh.getWorldPosition(_v2));
    t.showing = ok;
    if (!ok) { t.shownT = 0; return; }
    t.shownT = (t.shownT ?? 0) + dt;
    if (t.shownT >= KINDS[t.item.kind].show && !t.sent) { t.sent = 'show'; interact.trigger(t.id); pulse(inp.side, 0.4, 40); }
  }

  // ------------------------------------------------------------------ the demo belt: fasten, pull tight, open, where they see it
  // The tongue end is the demo prop, the buckle end its own thing; one in each hand. The tongue's tip in the buckle's slot
  // clicks it in (the buckle then rides on the tongue end); the hands pulled apart tighten it; the buckle hand lifted
  // opens the flap and the halves come apart. Each step only counts where the passengers can see it.
  const BELT_TIP = new THREE.Vector3(-0.01, 0, 0), BELT_SLOT = new THREE.Vector3(-0.055, 0, 0), BELT_JOIN = new THREE.Matrix4().makeTranslation(0.03, 0, 0);
  const belt = { step: 'open', done: [] }; // open -> in -> tight -> (opened: shown)
  function beltStep(step, sides) {
    belt.step = step;
    if (!belt.done.includes(step)) belt.done.push(step);
    for (const s of sides) pulse(s, 0.6, 50);
    beep(step === 'in' ? 1300 : step === 'tight' ? 700 : 1000, 40, 0.03);
  }
  function beltUpdate() {
    const L = things.get('demo:belt'), R = things.get('demo:belt:r');
    if (!L?.hand || !R?.hand) {
      if (belt.step !== 'open' && R?.hand) { // the tongue end let go: the buckle comes off it, still in its hand
        const inp = inputsBySide.get(R.hand);
        if (inp) R.hold = _m.compose(inp.pos, inp.quat, _s.set(1, 1, 1)).invert().multiply(R.item.mesh.matrixWorld).clone();
      }
      belt.step = 'open'; belt.apart = false;
      return;
    }
    const hl = inputsBySide.get(L.hand)?.pos, hr = inputsBySide.get(R.hand)?.pos;
    if (!hl || !hr) return;
    const l = L.item.mesh, r = R.item.mesh;
    if (belt.step === 'open') {
      const tip = l.localToWorld(BELT_TIP.clone()), slot = r.localToWorld(BELT_SLOT.clone());
      if (belt.apart) { if (tip.distanceTo(slot) > BELT_CLICK * 2) belt.apart = false; return; } // (just opened: pulled apart first)
      if (tip.distanceTo(slot) < BELT_CLICK && inView(tip)) { beltStep('in', [L.hand, R.hand]); belt.d0 = hl.distanceTo(hr); }
      else return;
    }
    // clicked in: the buckle sits on the tongue end, wherever the buckle hand is
    l.updateWorldMatrix(true, false);
    setWorld(r, _m.copy(l.matrixWorld).multiply(BELT_JOIN), _one);
    r.updateMatrixWorld(true);
    const mid = r.getWorldPosition(new THREE.Vector3());
    if (belt.step === 'in' && hl.distanceTo(hr) >= belt.d0 + BELT_PULL && inView(mid)) { beltStep('tight', [L.hand, R.hand]); belt.y0 = hr.y; }
    else if (belt.step === 'tight' && hr.y >= belt.y0 + BELT_LIFT && inView(mid)) {
      beltStep('opened', [L.hand, R.hand]);
      belt.step = 'open'; belt.apart = true;
      const inp = inputsBySide.get(R.hand); // the buckle comes off: it stays in its hand the way it is now
      R.hold = _m.compose(inp.pos, inp.quat, _s.set(1, 1, 1)).invert().multiply(r.matrixWorld).clone();
      if (!L.sent) { L.sent = 'show'; interact.trigger(L.id); }
    }
  }

  // ------------------------------------------------------------------ the demo exits: pointed out, arm out, empty hand
  // Facing the passengers, an empty hand held out and pointing (the controller's forward) at the doors behind me, the
  // exits over the wings, the doors at the back, and down at the floor lights in the aisle; a moment on each. All four
  // shown: the room hears the same intent as a click on the exits card.
  const exitsDemo = { group: null, t: 0, done: new Set() };
  function exitTargets() {
    const P = (x, y, z) => cabin.root.localToWorld(new THREE.Vector3(x, y, z));
    const d = (id) => STATION[id].door, H = CABIN.halfWidth;
    const fz = cabin.root.worldToLocal(headPos.clone()).z;
    return {
      front: [P(d('L1').x, 1.0, d('L1').z), P(d('R1').x, 1.0, d('R1').z)],
      wings: [P(-H, EXIT_HATCH.y, EXIT_HATCH.z), P(H, EXIT_HATCH.y, EXIT_HATCH.z)],
      rear: [P(d('L2').x, 1.0, d('L2').z), P(d('R2').x, 1.0, d('R2').z)],
      floor: [P(0, 0, fz + 1.5), P(0, 0, fz + 2.5), P(0, 0, fz + 3.5)],
    };
  }
  function pointExits(dt) {
    const s = state(), shown = s?.flight?.world?.demo ?? [];
    if (!demoOn(s) || !shown.includes('belt') || shown.includes('exits')) {
      exitsDemo.group = null; exitsDemo.t = 0;
      if (!demoOn(s)) exitsDemo.done.clear();
      return;
    }
    let hit = null, by = null;
    if (headDir.z > 0.3) { // facing the passengers
      const T = exitTargets();
      for (const inp of inputsBySide.values()) {
        const h = hands.get(inp.side);
        if (h?.held || h?.pin) continue;
        const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(inp.quat);
        const out = Math.hypot(inp.pos.x - headPos.x, inp.pos.z - headPos.z);
        for (const g of EXIT_GROUPS) {
          if (exitsDemo.done.has(g)) continue;
          if (g === 'floor' ? inp.pos.y > headPos.y - 0.35 : out < POINT_OUT) continue;
          if (T[g].some((p) => _v2.copy(p).sub(inp.pos).normalize().dot(dir) > POINT_COS)) { hit = g; by = inp.side; break; }
        }
        if (hit) break;
      }
    }
    if (hit !== exitsDemo.group) { exitsDemo.group = hit; exitsDemo.t = 0; }
    if (!hit) return;
    exitsDemo.t += dt;
    if (exitsDemo.t < POINT_HOLD) return;
    exitsDemo.done.add(hit);
    exitsDemo.group = null; exitsDemo.t = 0;
    pulse(by, 0.5, 40);
    beep(1100, 40, 0.03);
    if (exitsDemo.done.size === EXIT_GROUPS.length) interact.trigger('demo:exits');
  }

  /** Where the tag goes on the oversized bag: its handle (where the bag's own tag hangs), in the world. */
  function bagHandle(out) {
    const m = cabin.items.get('bag')?.mesh;
    if (!m) return null;
    const own = m.children.find((c) => c.userData.model === 'bag-tag') ?? m.children[0];
    if (own) return own.getWorldPosition(out);
    _box.setFromObject(m).getCenter(out);
    out.y = _box.max.y;
    return out;
  }
  /** A tag held at the bag's handle for a moment: tied on (the room hears the same as a click on the bag). */
  function tieTag(t, inp, dt) {
    const at = bagHandle(_v2);
    const near = at && t.item.mesh.getWorldPosition(_v).distanceTo(at) < TAG_NEAR;
    t.tie = near ? (t.tie ?? 0) + dt : 0;
    if (t.tie >= TAG_TIE && !t.sent) {
      t.sent = 'tag';
      t.tie = 0;
      interact.trigger('bag');
      pulse(inp.side, 0.6, 50);
      t.forceHome = true; // (the bag now has it; my hand is empty)
      release(inp.side);
    }
  }

  /** The oversized bag in both arms: it rides between my hands. */
  function carryBag(t, inp) {
    if (inp.side !== t.hand) return;
    const both = [...t.hands].map((s) => inputsBySide.get(s)?.pos).filter(Boolean);
    if (both.length < 2) { t.off3 = null; return; }
    const mid = _v2.copy(both[0]).add(both[1]).multiplyScalar(0.5);
    const m = t.item.mesh;
    if (!t.off3) t.off3 = m.getWorldPosition(new THREE.Vector3()).sub(mid);
    m.position.copy(m.parent.worldToLocal(mid.add(t.off3)));
    t.lifted = true;
  }
  /** Let go of the bag: at the ground staff it is handed over; anywhere else it goes back to the aisle. */
  function setDownBag(t) {
    const m = t.item.mesh;
    const spot = cabin.items.get('bag:door')?.mesh;
    const near = t.lifted && spot && m.getWorldPosition(_v).distanceTo(spot.getWorldPosition(_v2)) < HANDOVER_NEAR;
    for (const s of t.hands) { const h = hands.get(s); if (h?.held === t.id) h.held = null; }
    t.hands.clear(); t.hand = null; t.off3 = null; t.lifted = false;
    letGo(t, near);
    if (near) { interact.takeHold('bag'); interact.trigger('bag:door'); } // (the room says yes: the bag is gone)
  }
  // ------------------------------------------------------------------ my crew bag: the trolley itself, rolled and lifted
  const floorY = () => (camera.parent ? camera.parent.getWorldPosition(_v2).y : 0);
  const _tp = new THREE.Vector3(), _tq = new THREE.Quaternion(), _ahead = new THREE.Vector3();
  function dragTrolley(t, inp, dt = 1 / 72) {
    if (!t.drag.w) { // (it starts where it stands: the wheels under it, the handle toward the hand)
      const m = t.item.mesh;
      t.drag.w = m.localToWorld(BAG_AXLE.clone()).setY(0);
      t.drag.dir.set(inp.pos.x - t.drag.w.x, 0, inp.pos.z - t.drag.w.z);
      if (t.drag.dir.lengthSq() < 1e-6) t.drag.dir.set(0, 0, 1);
      t.drag.dir.normalize();
    }
    const fy = floorY(), w0x = t.drag.w.x, w0z = t.drag.w.z;
    trolleyPose(t.drag, inp.pos, fy, _ahead.set(0, 0, 1), _tp, _tq);
    _m.compose(_tp, _tq, _s.set(1, 1, 1));
    // weight: lifted off the floor it swings from the hand; on its wheels it rocks round a turn and rattles along
    const sw = t.sway ??= makeSway(), a = handAccel(sw, inp.pos, dt);
    if (inp.pos.y - fy - BAG_AXLE.y > BAG_L) { const tl = stepSway(sw, a, dt, SWAY.hang); tiltAbout(_m, inp.pos, tl.x, tl.z); }
    else {
      const dir = t.drag.dir, roll = stepRoll(sw, a, [-dir.z, dir.x], dt);
      const moved = Math.hypot(t.drag.w.x - w0x, t.drag.w.z - w0z);
      if (roll) { // about the line it is pulled along, through its wheels
        _j1.makeRotationAxis(_jv.set(dir.x, 0, dir.z), roll);
        _j2.makeTranslation(t.drag.w.x, t.drag.w.y, t.drag.w.z).multiply(_j1).multiply(_j1.makeTranslation(-t.drag.w.x, -t.drag.w.y, -t.drag.w.z));
        _m.premultiply(_j2);
      }
      _m.elements[13] += rumble(sw, moved, moved / Math.max(dt, 1e-3));
    }
    setWorld(t.item.mesh, _m, t.home.scale);
    t.item.mesh.updateMatrixWorld(true);
    t.state = 'held';
  }
  /** Let go of my bag: in my crew bin's opening it is stowed; anywhere else it stands up on its wheels there. */
  function leaveTrolley(t, side) {
    const st = t.item.target, bin = cabin.crewBins?.[st];
    const grip = inputsBySide.get(side)?.pos ?? t.item.mesh.getWorldPosition(_v);
    const spot = bin?.spot.getWorldPosition(_v2);
    if (spot && grip.distanceTo(spot) < BIN_NEAR) {
      t.state = 'home';
      goHome(t); // (stowed: the room hides it here and shows it in the bin)
      interact.takeHold('crewbag');
      interact.trigger(`crewbin:${st}`);
      pulse(side, 0.6, 50);
      return;
    }
    const home = (t.homeParent ?? t.item.mesh.parent).localToWorld(t.home.pos.clone());
    if (t.item.mesh.getWorldPosition(_v).setY(home.y).distanceTo(home) < HANG_BACK) { goHome(t); return; }
    // stood up where it is: the wheels stay, the bag upright over them, facing the way it was pulled (it rocks still)
    t.item.mesh.updateWorldMatrix(true, false);
    const fromWorld = t.item.mesh.matrixWorld.clone();
    const fy = floorY(), w = t.drag?.w ?? t.item.mesh.getWorldPosition(new THREE.Vector3());
    const up = _ahead.set(w.x, fy + BAG_AXLE.y + BAG_L, w.z);
    const drag = { w: new THREE.Vector3(w.x, 0, w.z), dir: (t.drag?.dir ?? new THREE.Vector3(0, 0, 1)).clone() };
    trolleyPose(drag, up, fy, drag.dir, _tp, _tq);
    setWorld(t.item.mesh, _m.compose(_tp, _tq, _s.set(1, 1, 1)), t.home.scale);
    (cabin.root.visible ? cabin.root : t.homeParent ?? t.item.mesh.parent).attach(t.item.mesh); // (it stays in the space it was left in)
    t.state = 'down';
    t.drag = null;
    startSettle(t, fromWorld, 0.25);
  }
  function pressBrake(t, inp) {
    const m = t.item.mesh;
    if (m.getWorldPosition(_v).distanceTo(inp.pos) > 0.3) return false;
    t.press = Math.max(0, Math.min(0.04, t.y0 - inp.pos.y));
    m.position.y = t.home.pos.y - t.press;
    if (t.press >= PEDAL && !t.sent) { t.sent = 'brake'; interact.trigger(t.id); pulse(inp.side, 0.6, 50); }
    return true;
  }
  /** The cup held in the other hand (for pouring into it), or null. */
  function cupInHand(side) {
    for (const t of things.values()) if (t.tool === 'cup' && t.hand && t.hand !== side) return t;
    return null;
  }
  function fill(cup, drink) {
    cup.drink = drink;
    const l = cup.item.mesh.userData.liquid;
    if (l) { l.visible = !!drink; if (drink) l.material.color.set(DRINK_COLOUR[drink] ?? '#cccccc'); }
  }
  /** A filled cup, a blanket or a sick bag near a passenger: they take it (the room says yes or no). */
  function handOver(t, inp, time) {
    if (t.gave) {
      if (interact.hold === null) { fill(t, null); t.gave = null; t.forceHome = true; release(inp.side); return; } // taken: my hand is empty (a cup goes back on the cart)
      if (time - t.gave > 1.5) t.gave = null; // not now (the screen said why); t.sent keeps it from asking again
      return;
    }
    const at = t.item.mesh.getWorldPosition(_v);
    let pax = null, best = Infinity;
    for (const it of cabin.items.values()) {
      if (it.kind !== 'pax' || !shown(it.mesh)) continue;
      const d = _box.setFromObject(it.mesh).distanceToPoint(at);
      if (d < best) { best = d; pax = it; }
    }
    if (t.sent && (!pax || pax.id !== t.sent || best > GIVE_NEAR * 2.5)) t.sent = null; // moved on: try again
    if (!pax || best > GIVE_NEAR || t.sent) return;
    t.sent = pax.id;
    if (t.tool === 'cup' && !t.drink) { hud.toast('cupEmpty', 'info'); return; }
    wantHold(t);
    const what = interact.trigger(pax.id);
    if (what?.give) { t.gave = time; pulse(inp.side, 0.4, 40); }
  }
  /** A drink tipped: into the cup in my other hand (or on the fire, for water). */
  function pourDrink(t, inp, dt, mouth, tipped) {
    const cup = tipped ? cupInHand(inp.side) : null;
    if (!cup) { t.filling = 0; return false; }
    const c = cup.item.mesh.getWorldPosition(_v);
    const over = Math.hypot(mouth.x - c.x, mouth.z - c.z) < 0.1 && mouth.y > c.y && mouth.y < c.y + 0.35;
    if (!over) { t.filling = 0; return false; }
    t.filling = (t.filling ?? 0) + dt;
    if (t.filling >= FILL && cup.drink !== t.item.target) { fill(cup, t.item.target); pulse(inp.side, 0.3, 30); pulse(cup.hand, 0.3, 30); }
    return c.y;
  }
  const sprayMat = new THREE.MeshBasicMaterial({ color: '#f4f6f8', transparent: true, opacity: 0.45, depthWrite: false });
  const streamMat = new THREE.MeshBasicMaterial({ color: '#8fc4e6', transparent: true, opacity: 0.7, depthWrite: false });
  /** The spray cone at the nozzle (it widens away along the nozzle, +Z). */
  function sprayOf(t) {
    if (t.spray) return t.spray;
    const g = new THREE.ConeGeometry(0.28, 1.3, 12, 1, true).translate(0, -0.65, 0).rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, sprayMat);
    m.position.fromArray(lib?.sockets('extinguisher-body')?.nozzle ?? [0, 0.35, 0.095]).sub(t.item.mesh.userData.centre ?? _v.set(0, 0, 0));
    m.visible = false;
    m.renderOrder = 2;
    t.item.mesh.add(m);
    t.spray = m;
    return m;
  }
  /** The stream poured from a bottle or a bucket: from its mouth straight down to y. */
  function streamOf(t) {
    if (t.stream) return t.stream;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 1, 6, 1, true).translate(0, -0.5, 0), streamMat);
    m.visible = false;
    t.item.mesh.parent.add(m);
    t.stream = m;
    return m;
  }
  function mouthOf(t) {
    if (!t.mouth) { const g = t.item.mesh.geometry; g.computeBoundingBox(); t.mouth = new THREE.Vector3(0, g.boundingBox.max.y, 0); }
    return t.item.mesh.localToWorld(_v2.copy(t.mouth));
  }
  function toolUpdate(t, inp, dt) {
    const fire = fireAtNow(new THREE.Vector3()), st = fireState();
    const m = t.item.mesh, q = m.getWorldQuaternion(new THREE.Quaternion());
    if (t.tool === 'extinguisher') {
      const squeeze = !!inp.trigger?.held;
      if (squeeze && !t.pinOut && !t.dry) { t.dry = true; pulse(inp.side, 0.2, 20); hud.toast('pinFirst', 'info'); }
      if (!squeeze) { t.dry = false; t.sent = null; }
      const on = squeeze && t.pinOut;
      sprayOf(t).visible = on;
      t.spraying = on;
      if (!on || !fire) return;
      pulse(inp.side, 0.12, 20);
      const n = m.localToWorld(sprayOf(t).position.clone()), d = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const to = fire.clone().sub(n), along = to.dot(d), off = to.sub(d.multiplyScalar(along)).length();
      t.aimed = along > 0.15 && along < 3 && off < 0.2 + along * 0.15;
      if (t.aimed && (st === 'burning' || st === 'left')) {
        t.sprayed += dt;
        if (t.sprayed >= SPRAY && !t.sent) { t.sent = 'out'; wantHold(t); interact.trigger('fire'); pulse(inp.side, 0.8, 80); }
      }
      return;
    }
    if (t.tool === 'water' || t.tool === 'ice' || t.tool === 'drink') {
      const up = _v.set(0, 1, 0).applyQuaternion(q), tipped = up.y < -0.1;
      const mouth = mouthOf(t).clone();
      const wet = t.tool !== 'drink' || t.item.target === 'water'; // (juice and coffee are not for the fire here)
      const near = wet && fire && Math.hypot(mouth.x - fire.x, mouth.z - fire.z) < 0.3 && mouth.y > fire.y && mouth.y < fire.y + 1.0;
      const s = streamOf(t);
      s.visible = tipped;
      t.pouring = tipped;
      if (!tipped) { t.sent = null; t.filling = 0; return; }
      const intoCup = t.tool === 'drink' ? pourDrink(t, inp, dt, mouth, tipped) : false;
      const bottom = near ? fire.y : intoCup !== false ? intoCup + 0.03 : 0.02;
      s.position.copy(s.parent.worldToLocal(mouth.clone()));
      s.scale.set(1, Math.max(0.05, mouth.y - bottom), 1);
      if (!near) return;
      t.poured += dt;
      if (t.poured >= POUR && !t.sent) { t.sent = 'pour'; wantHold(t); interact.trigger('fire'); pulse(inp.side, 0.5, 50); }
      return;
    }
    if (t.tool === 'cup' || t.tool === 'give') { handOver(t, inp, performance.now() / 1000); return; }
    if (t.tool === 'fire_bag') {
      if (t.sent === 'bag' && st === 'bagged') { t.forceHome = true; release(inp.side); return; } // it went over the device: the bag stays there
      const at = m.getWorldPosition(_v);
      const dist = fire ? at.distanceTo(fire) : Infinity;
      if (dist > BAG_NEAR * 1.8) t.sent = null;
      if (dist < BAG_NEAR && !t.sent) { t.sent = 'bag'; wantHold(t); interact.trigger('fire'); pulse(inp.side, 0.6, 60); }
    }
  }
  /** The other hand closes on the pin of an extinguisher that a hand holds. */
  function pinNear(pos, side) {
    for (const t of things.values()) {
      if (t.tool !== 'extinguisher' || !t.hand || t.hand === side || t.pinOut || !t.pin || t.pinHand) continue;
      if (t.pin.getWorldPosition(_v).distanceTo(pos) < 0.08) return t;
    }
    return null;
  }
  function movePin(t, inp) {
    if (!t.pinOut) {
      const home = t.item.mesh.localToWorld(_v.copy(t.pinHome));
      if (home.distanceTo(inp.pos) < PIN_PULL) return;
      t.pinOut = true; // out: it comes away in the hand
      t.item.mesh.parent.attach(t.pin);
      pulse(inp.side, 0.6, 50); pulse(t.hand, 0.4, 40);
    }
    t.pin.position.copy(t.pin.parent.worldToLocal(_v.copy(inp.pos)));
  }
  function dropPin(side) {
    const h = hands.get(side), t = things.get(h.pin);
    h.pin = null;
    if (!t) return;
    t.pinHand = null;
    if (t.pinOut) t.pin.visible = false; // dropped (on the floor: gone)
  }
  function restorePin(t) {
    if (!t.pin) return;
    if (t.pinHand) { const h = hands.get(t.pinHand); if (h) h.pin = null; t.pinHand = null; }
    t.item.mesh.add(t.pin);
    t.pin.position.copy(t.pinHome); t.pin.quaternion.identity(); t.pin.visible = true;
    t.pinOut = false;
  }
  function putToolBack(t, home = false) {
    if (t.spray) t.spray.visible = false;
    if (t.stream) t.stream.visible = false;
    t.spraying = t.pouring = false;
    if (interact.hold && interact.hold === holdName(t)) interact.dropHold();
    t.gave = null;
    t.tool = null;
    if (letGo(t, home || t.forceHome)) { // back in its place: ready for the next time (an empty cup, the pin back in)
      if (t.item.kind === 'cup') fill(t, null);
      restorePin(t);
    }
    t.forceHome = false;
  }

  // ------------------------------------------------------------------ putting a thing down where it is
  const _ray = new THREE.Raycaster();
  const partOf = (o, of) => { for (let x = o; x; x = x.parent) if (x === of) return true; return false; };
  const topOf = (o) => { while (o.parent) o = o.parent; return o; };
  /** Something a thing can stand on: drawn, solid (not an outline, a hit box or a see-through glow). */
  function solid(o) {
    if (!o.isMesh || !shown(o) || o.userData.hit) return false;
    const m = o.material;
    if (!m || Array.isArray(m)) return !!m;
    return m.visible !== false && m.side !== THREE.BackSide && !(m.transparent && m.opacity < 0.1);
  }
  /** Let go away from its place: it drops onto what is under it, upright, keeping which way it faces. */
  // ------------------------------------------------------------------ weight: sway in the hand, settle when let go
  const _j1 = new THREE.Matrix4(), _j2 = new THREE.Matrix4(), _jq = new THREE.Quaternion(), _je = new THREE.Euler(), _jv = new THREE.Vector3();
  /** How a thing sways in the hand: heavy, light, or steady enough to aim. */
  const swayOf = (t) => (t.tool === 'extinguisher' ? SWAY.tool
    : t.tool === 'fire_bag' || t.item.target === 'ice' || (t.item.kind === 'item' && !t.tool) ? SWAY.heavy
      : ['card', 'briefcard', 'pass', 'tag'].includes(t.item.kind) ? SWAY.light : SWAY.normal);
  /** A world matrix turned by (x, z) radians about the world X and Z axes through a pivot (world). */
  function tiltAbout(mat, pivot, x, z) {
    if (!x && !z) return mat;
    _j1.makeRotationFromQuaternion(_jq.setFromEuler(_je.set(x, 0, z, 'XYZ')));
    _j2.makeTranslation(pivot.x, pivot.y, pivot.z).multiply(_j1).multiply(_j1.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    return mat.premultiply(_j2);
  }
  /** Let go: from its pose in the hand (fromWorld) to its rest (where the mesh is now): a fall, a wobble. */
  function startSettle(t, fromWorld, minFall = 0.08) {
    const m = t.item.mesh, par = m.parent;
    par.updateWorldMatrix(true, false);
    const local = _j1.copy(par.matrixWorld).invert().multiply(fromWorld);
    const from = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
    local.decompose(from.pos, from.quat, _jv);
    const drop = fromWorld.elements[13] - m.getWorldPosition(_jv).y;
    t.settle = { ...makeSettle(drop, minFall), from, rest: { pos: m.position.clone(), quat: m.quaternion.clone() } };
    tickSettle(t, 0);
  }
  function tickSettle(t, dt) {
    const S = t.settle, m = t.item.mesh, r = stepSettle(S, dt);
    m.position.lerpVectors(S.from.pos, S.rest.pos, r.k);
    m.position.y += r.lift;
    m.quaternion.slerpQuaternions(S.from.quat, S.rest.quat, r.k);
    if (r.tilt) m.quaternion.multiply(_jq.setFromAxisAngle(_jv.set(1, 0, 0), r.tilt)); // (rocking on its foot)
    if (r.done) { m.position.copy(S.rest.pos); m.quaternion.copy(S.rest.quat); t.settle = null; }
  }
  /** Stop a settle where it would end (taken again, or sent home). */
  function endSettle(t) {
    if (!t.settle) return;
    t.item.mesh.position.copy(t.settle.rest.pos); t.item.mesh.quaternion.copy(t.settle.rest.quat);
    t.settle = null;
  }

  function setDown(t) {
    const m = t.item.mesh;
    m.updateWorldMatrix(true, true);
    const fromWorld = m.matrixWorld.clone();
    const at = m.getWorldPosition(new THREE.Vector3());
    const q = m.getWorldQuaternion(new THREE.Quaternion()), ws = m.getWorldScale(new THREE.Vector3());
    let f = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    if (Math.hypot(f.x, f.z) < 0.3) f = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const up = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(f.x, f.z));
    const g = m.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const below = -g.boundingBox.min.y * ws.y; // its origin above its bottom
    _ray.set(_v.set(at.x, at.y + 0.05, at.z), _v2.set(0, -1, 0));
    _ray.far = at.y + 10;
    _ray.camera = camera; // (labels are sprites: the raycaster needs the camera to test them)
    const held = [...things.values()].filter((x) => x.hand && x !== t).map((x) => x.item.mesh);
    const hit = _ray.intersectObject(topOf(m), true).find((h) => solid(h.object) && !partOf(h.object, m) && !held.some((hm) => partOf(h.object, hm)));
    const y = hit ? hit.point.y : 0;
    const onCart = hit && cabin.cart && partOf(hit.object, cabin.cart.group);
    const carrier = onCart ? cabin.cart.group : t.homeParent === cabin.cart?.group ? cabin.root : t.homeParent ?? m.parent;
    carrier.attach(m);
    setWorld(m, _m.compose(_v.set(at.x, y + below, at.z), up, _s.set(1, 1, 1)), ws.divide(carrier.getWorldScale(new THREE.Vector3())));
    m.updateMatrixWorld(true);
    t.state = 'down';
    startSettle(t, fromWorld);
  }
  /** Let go of a thing: back to its place if it is near it (or must go back), else set down where it is. */
  function letGo(t, home = false) {
    const m = t.item.mesh;
    const homeWorld = (t.homeParent ?? m.parent).localToWorld(t.home.pos.clone());
    if (home || m.getWorldPosition(_v).distanceTo(homeWorld) < HANG_BACK) { goHome(t); return true; }
    setDown(t);
    return false;
  }

  /** Put a mesh at a world pose, keeping its own scale. */
  function setWorld(mesh, world, scale) {
    mesh.parent.updateWorldMatrix(true, false);
    _m2.copy(mesh.parent.matrixWorld).invert().multiply(world);
    _m2.decompose(mesh.position, mesh.quaternion, _s);
    mesh.scale.copy(scale);
  }

  function goHome(t) {
    t.settle = null;
    const m = t.item.mesh;
    if (t.homeParent && m.parent !== t.homeParent) t.homeParent.add(m);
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
    endSettle(t);
    t.sway = makeSway();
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
    if (t.item.kind === 'lav') { const door = t.item.door ?? cabin.lavDoor; t.z0 = door.group.worldToLocal(inp.pos.clone()).z; t.d0 = door.d; }
    if (KINDS[t.item.kind].two) { // the cart: one hand on a handle takes it; both move it
      t.hands.add(side);
      t.hand ??= side;
      t.state = 'held';
      t.off = null;
      if (t.item.kind === 'bag') { if (t.hands.size === 1) hud.toast('bagTwoHands', 'info'); pulse(side, 0.4, 40); return true; }
      if (t.hands.size === 1 && !interact.cart.pushing) interact.trigger(t.id);
      if (t.hands.size === 1) hud.toast('cartTwoHands', 'info');
      return true;
    }
    if (t.item.kind === 'brake') { t.y0 = inp.pos.y; t.press = 0; }
    if (t.item.kind === 'crewbag') { // (in my hand it is in the scene itself: the crew room and the cabin are shown one at a time)
      let top = camera; while (top.parent) top = top.parent;
      top.attach(t.item.mesh);
      t.drag = { w: null, dir: new THREE.Vector3() };
      pulse(side, 0.4, 40);
      return true;
    }
    if (KINDS[t.item.kind].life && !t.join) { // held the way it was taken, life size
      const m = t.item.mesh;
      m.scale.copy(_one).divide(m.parent.getWorldScale(_v2));
      m.updateWorldMatrix(true, false);
      t.hold = _m.compose(inp.pos, inp.quat, _s.set(1, 1, 1)).invert().multiply(m.matrixWorld).clone();
    }
    t.tool = toolOf(t.item, state());
    t.gave = null;
    if (t.tool) { t.sprayed = 0; t.poured = 0; if (t.tool !== 'cup') wantHold(t); }
    pulse(side, 0.4, 40);
    return true;
  }

  function release(side, why = 'open') {
    const h = hands.get(side);
    const t = h?.held && things.get(h.held);
    if (!t) return;
    h.held = null;
    if (t.join || KINDS[t.item.kind].two) { // one end let go: the other hand may still hold the other
      t.hands.delete(side);
      t.hand = [...t.hands][0] ?? null;
      t.off = null;
      if (t.item.kind === 'bag') { setDownBag(t); return; } // one arm off: it is too heavy, it goes down
      if (!t.hand) {
        t.state = 'home';
        if (KINDS[t.item.kind].two && interact.cart.pushing) interact.trigger(t.id); // both hands off: parked
      }
      return;
    }
    t.hand = null;
    if (t.item.kind === 'part') { leavePart(t); return; }
    if (t.item.kind === 'crewbag') { leaveTrolley(t, side); return; }
    if (t.motion?.mode === 'path') { t.state = 'returning-path'; return; } // (put right: the room swaps it back soon)
    if (t.motion?.mode === 'carry') {
      const at = toParent(t.item.mesh, t.item.mesh.getWorldPosition(_v));
      if (t.motion.done(at)) { // stowed: it goes out of sight; if the room says no, it is back where it was
        if (t.item.put?.(t.item.mesh.getWorldPosition(new THREE.Vector3()))) { // (the meal carrier into an oven: it stays there, its new home)
          things.delete(t.id);
          pulse(side, 0.5, 40);
          return;
        }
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
    if (t.item.kind === 'brake') { t.press = 0; goHome(t); return; } // the pedal comes back up (the room keeps the brake on)
    if (t.tool) { putToolBack(t); return; }
    if (ear?.id === t.id) closeLine();
    if (reading?.id === t.id) reading = null;
    const homeWorld = t.item.mesh.parent.localToWorld(t.home.pos.clone());
    const dHome = t.item.mesh.getWorldPosition(_v).distanceTo(homeWorld);
    if (t.item.kind === 'handset' && dHome > HANG_BACK) { t.hungAt = performance.now() / 1000; hang(t, t.hungAt); cord(t); if (why === 'cord') hud.toast('cordPulled', 'info'); }
    else if (t.item.kind === 'handset' || t.item.kind === 'pass') { goHome(t); if (t.item.kind === 'handset') beep(900, 40, 0.03); }
    else { letGo(t, t.forceHome); t.forceHome = false; }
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

  const fromRoom = new Set(); // things lying where the room says (someone set them down)
  const _inv = new THREE.Matrix4(), _pm = new THREE.Matrix4(), _pp = new THREE.Vector3(), _pq = new THREE.Quaternion(), _ps = new THREE.Vector3();
  const r3 = (n) => Math.round(n * 1000) / 1000;
  const api = {
    /**
     * What my hands are moving, for the others to see live (it goes out in my pose stream, 'e'):
     * { m: [[part key, u]], d: { D|E: lav door push }, k: [[item id, x, y, z, qx, qy, qz, qw]] (cabin frame) }, or null.
     */
    shared() {
      const out = { m: [], d: {}, k: [] };
      cabin.root.updateWorldMatrix(true, false);
      _inv.copy(cabin.root.matrixWorld).invert();
      for (const t of things.values()) {
        if (t.state !== 'held') continue;
        if (t.item.kind === 'part') { out.m.push([t.item.target, r3(t.u ?? 0)]); continue; }
        if (t.item.kind === 'lav') { const door = t.item.door ?? cabin.lavDoor; out.d[door === cabin.lavDoors?.E ? 'E' : 'D'] = r3(door.d); continue; }
        if (!t.hold) continue; // (pushed, pulled, swung: not carried)
        t.item.mesh.updateWorldMatrix(true, false);
        _pm.multiplyMatrices(_inv, t.item.mesh.matrixWorld).decompose(_pp, _pq, _ps);
        out.k.push([t.id, ..._pp.toArray().map(r3), ..._pq.toArray().map(r3)]);
      }
      return out.m.length || out.k.length || Object.keys(out.d).length ? out : null;
    },
    /** Things set down on this screen (not home, not in a hand): { id: [frame 0 cabin | 1 cart, x, y, z, qx, qy, qz, qw] }. */
    placed() {
      const out = {};
      cabin.root.updateWorldMatrix(true, false);
      _inv.copy(cabin.root.matrixWorld).invert();
      const r2 = (n) => Math.round(n * 100) / 100;
      for (const t of things.values()) {
        if (t.state !== 'down' || t.hand) continue;
        const m = t.item.mesh, onCart = !!cabin.cart && m.parent === cabin.cart.group;
        if (onCart) { _pp.copy(m.position); _pq.copy(m.quaternion); } else { m.updateWorldMatrix(true, false); _pm.multiplyMatrices(_inv, m.matrixWorld).decompose(_pp, _pq, _ps); }
        out[t.id] = [onCart ? 1 : 0, ..._pp.toArray().map(r2), ..._pq.toArray().map(r2)];
      }
      return out;
    },
    /**
     * From the room: where things are set down (world.down). Each one lies there on this screen too, and can be taken
     * from there; one the room no longer lists (picked up, or back on its shelf) goes home. skip(id): mine, not heard yet.
     */
    placeFrom(map = {}, skip = () => false) {
      const mine = api.placed();
      for (const [id, at] of Object.entries(map)) {
        if (skip(id) || !Array.isArray(at) || at.length !== 8) continue;
        fromRoom.add(id);
        const now = mine[id];
        if (now && now.every((v, i) => Math.abs(v - at[i]) < 0.015)) continue; // (already there)
        const t = thing(id, true);
        if (!t || t.hand) continue; // (in my hand: mine to put down)
        const m = t.item.mesh;
        if (at[0] === 1 && cabin.cart) {
          cabin.cart.group.add(m);
          m.position.fromArray(at, 1); m.quaternion.fromArray(at, 4); m.scale.copy(t.home.scale);
        } else {
          (t.homeParent === cabin.cart?.group ? cabin.root : t.homeParent ?? m.parent).add(m);
          cabin.root.updateWorldMatrix(true, false);
          setWorld(m, _m.compose(_v.fromArray(at, 1), _q.fromArray(at, 4), _s.set(1, 1, 1)).premultiply(cabin.root.matrixWorld), t.home.scale);
        }
        m.updateMatrixWorld(true);
        t.state = 'down';
        cord(t);
      }
      for (const id of new Set([...fromRoom, ...Object.keys(mine)])) { // (mine too: once the room has heard me, it decides)
        if (id in map || skip(id)) continue;
        fromRoom.delete(id);
        const t = things.get(id);
        if (t && t.state === 'down' && !t.hand) goHome(t);
      }
    },
    /** The thing a hand holds (item id) or null. */
    holding: (side) => hands.get(side)?.held ?? (hands.get(side)?.pin ? 'pin' : null),
    /** Is this hold (interact's) the real thing in one of my hands? (then the floating copy is not drawn) */
    carries: (hold) => !!hold && [...things.values()].some((t) => t.hand && t.tool && holdName(t) === hold),
    /** Are hands on the cart's push handle? */
    onCart: () => [...things.values()].some((t) => t.item.kind === 'cart' && t.hands.size > 0),
    /** The cup off the cart: { drink, held } or null if it was never taken. */
    cup: () => { const t = things.get('cart:cup'); return t ? { drink: t.drink, held: t.hand } : null; },
    /** How far the brake pedal is pressed (metres). */
    pedal: () => things.get('cart:brake')?.press ?? 0,
    /** The oversized bag: { hands, lifted } or null. */
    bag: () => { const t = things.get('bag'); return t ? { hands: t.hands.size, lifted: !!t.lifted } : null; },
    /** The oversized bag's handle, where its tag goes (world), or null. */
    bagHandle: () => bagHandle(new THREE.Vector3())?.toArray() ?? null,
    /** The demo exits pointed out: { done: groups, group: the one pointed at now, t }. */
    exits: () => ({ done: [...exitsDemo.done], group: exitsDemo.group, t: +exitsDemo.t.toFixed(2) }),
    /** Say what to do with the hands (a key of i18n). */
    hint: (key) => hud.toast(key, 'info'),
    /** Is this a thing done by hand in MR (its trigger does nothing; a hint says what to do)? */
    byHand: (id) => {
      const it = cabin.items.get(id);
      if (!it) return false;
      if (it.kind === 'demo' && it.target === 'exits' && demoOn(state())) return 'pointExits';
      if (it.kind === 'bag' && cabin.items.has('bag:tag') && state()?.flight?.world?.boarding?.bag?.state === 'aisle') return 'tagByHand';
      return api.grabbable(id);
    },
    /** The demo belt: { step: open|in|tight, done: steps seen so far }. */
    belt: () => {
      const L = things.get('demo:belt'), R = things.get('demo:belt:r');
      const at = (t, p) => (t ? t.item.mesh.localToWorld(p.clone()).toArray() : null);
      return { step: belt.step, done: [...belt.done], tip: at(L, BELT_TIP), slot: at(R, BELT_SLOT) };
    },
    /** Things set down somewhere: { id: [x, y, z] (world) }. */
    down: () => Object.fromEntries([...things.values()].filter((t) => t.state === 'down').map((t) => [t.id, t.item.mesh.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(3))])),
    /** Demo props in hand: { id: { shown (s), showing } }. */
    demo: () => Object.fromEntries([...things.values()].filter((t) => t.hand && KINDS[t.item.kind].show).map((t) => [t.id, { shown: +(t.shownT ?? 0).toFixed(2), showing: !!t.showing }])),
    /** The fire tools in hand, for tests: { id: { tool, pinOut, sprayed, poured, spraying, pouring, aimed } }. */
    tools: () => Object.fromEntries([...things.values()].filter((t) => t.hand && t.tool).map((t) => [t.id, { tool: t.tool, pinOut: !!t.pinOut, sprayed: +(t.sprayed ?? 0).toFixed(2), poured: +(t.poured ?? 0).toFixed(2), spraying: !!t.spraying, pouring: !!t.pouring, aimed: !!t.aimed, pinAt: t.pin && !t.pinOut ? t.pin.getWorldPosition(new THREE.Vector3()).toArray() : null }])),
    /** How the thing in a hand sits in it (mesh space -> grip space), or null. */
    holdOf: (side) => things.get(hands.get(side)?.held)?.hold ?? null,
    /** Is this a thing you take in your hand (so a trigger on it does nothing)? */
    grabbable: (id) => { const it = cabin.items.get(id); return !!it && usable(it) && (!KINDS[it.kind].motion || !!motionOf(it)); },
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
      // the spare bag tag is out on the galley only while a bag waits for one (or it is in a hand, or set down)
      const tagIt = cabin.items.get('bag:tag');
      if (tagIt) { const tt = things.get('bag:tag'); tagIt.mesh.visible = KINDS.tag.when(state()) || !!tt?.hand || tt?.state === 'down'; }
      inputsBySide.clear();
      for (const inp of inputs) inputsBySide.set(inp.side, inp);
      for (const inp of inputs) {
        seen.add(inp.side);
        if (!hands.has(inp.side)) hands.set(inp.side, { held: null });
        const h = hands.get(inp.side);
        if (h.pin) { // this hand holds an extinguisher's pin
          const pt = things.get(h.pin);
          if (!inp.grip.held || !pt) dropPin(inp.side);
          else movePin(pt, inp);
          continue;
        }
        const pinT = !h.held && inp.grip.pressed ? pinNear(inp.pos, inp.side) : null;
        if (pinT) { h.pin = pinT.id; pinT.pinHand = inp.side; pulse(inp.side, 0.3, 30); continue; }
        if (!h.held && inp.grip.pressed) {
          const onHandle = cabin.parts?.near(inp.pos, 0.06); // a hand right on a handle takes that, not what is behind it
          const id = (onHandle ? null : nearest(inp.pos)) ?? takePart(inp.pos);
          if (id && KINDS[cabin.items.get(id)?.kind]?.press) { interact.trigger(id); pulse(inp.side, 0.4, 30); } // a tap, a flush button
          else if (id) grab(inp.side, id);
        }
        else if (h.held && !inp.grip.held) { release(inp.side); continue; }
        const t = h.held && things.get(h.held);
        if (!t) continue;
        if (KINDS[t.item.kind].pull) { // these stay where they are fixed: they move as far as the hand takes them
          const ok = { lever: pullLever, handle: liftHandle, galley: twistLatch, lav: pushLav, cart: pushCart, brake: pressBrake }[t.item.kind](t, inp);
          if (!ok) release(inp.side);
          continue;
        }
        if (t.motion?.mode === 'path') { if (!pushPath(t, inp)) release(inp.side); continue; }
        if (t.item.kind === 'bag') { carryBag(t, inp); continue; }
        if (t.item.kind === 'crewbag') { dragTrolley(t, inp, dt); continue; }
        if (t.join) {
          if (t.hands.size === 2 && !t.sent) {
            const [a, b] = [...t.hands].map((s) => inputsBySide.get(s)?.pos);
            if (a && b && a.distanceTo(b) < JOIN) { t.sent = 'buckle'; interact.trigger(t.id); for (const s of t.hands) pulse(s, 0.7, 60); }
          }
          continue;
        }
        // the thing follows the hand
        _m.compose(inp.pos, inp.quat, _s.set(1, 1, 1)).multiply(t.hold);
        { const sw = t.sway ??= makeSway(), tl = stepSway(sw, handAccel(sw, inp.pos, dt), dt, swayOf(t)); tiltAbout(_m, inp.pos, tl.x, tl.z); }
        setWorld(t.item.mesh, _m, KINDS[t.item.kind].show || KINDS[t.item.kind].life ? _one : t.home.scale);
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
          if (t.item.pour) pourJug(t, inp, dt); // (carried: it only follows the hand; letting go decides)
        } else if (t.tool) {
          toolUpdate(t, inp, dt);
        } else if (t.item.kind === 'tag') {
          tieTag(t, inp, dt);
        } else if (KINDS[t.item.kind].show) {
          showProp(t, inp, dt);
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
      beltUpdate();
      if (inputs.length) pointExits(dt);
      // a hanging handset swings a little; a handle let go drops back down
      for (const t of things.values()) {
        if (t.settle) tickSettle(t, dt);
        if (t.state === 'hanging') { hang(t, time); cord(t); }
        if (t.state === 'returning') {
          t.lift = Math.max(0, t.lift - dt * 4);
          setHandle(t, t.lift);
          if (!t.lift) t.state = 'home';
        }
        if (t.state === 'closing') { // the lavatory door folds shut by itself
          const door = t.item.door ?? cabin.lavDoor;
          door.set(door.d - dt * 0.6);
          if (!door.d) t.state = 'home';
        }
        if (t.state === 'returning-path') { // let go before it was put right: it goes back the way it came
          t.u = Math.max(0, t.u - dt * 3);
          setPath(t, t.u);
          if (!t.u) t.state = 'home';
        }
        if (t.state === 'stowed' && performance.now() - t.stowedAt > 800) { // the room said no (a supply: or yes, it is gone)
          if (t.item.kind === 'supply' && !t.item.ready()) { things.delete(t.id); continue; }
          t.item.mesh.visible = true; goHome(t);
        }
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
      for (const [, h] of hands) { h.held = null; h.pin = null; }
      for (const t of things.values()) {
        if (t.tool) { putToolBack(t, true); t.hand = null; continue; }
        t.hand = null;
        if (t.item.kind === 'lever') { doorOf(t.item).leverHand = null; t.state = 'home'; }
        else if (t.item.kind === 'handle') { setHandle(t, 0); t.state = 'home'; }
        else if (t.item.kind === 'galley') { t.item.mesh.userData.held = false; t.state = 'home'; }
        else if (t.item.kind === 'lav') { (t.item.door ?? cabin.lavDoor).set(0); t.state = 'home'; }
        else if (t.item.kind === 'part') { cabin.parts.drop(t.item.target); cabin.removeItem(t.id); things.delete(t.id); }
        else if (t.motion?.mode === 'path') { setPath(t, 0); t.state = 'home'; }
        else if (t.join) { t.hands.clear(); t.state = 'home'; }
        else { t.item.mesh.visible = true; goHome(t); if (t.item.kind === 'cup') fill(t, null); restorePin(t); }
      }
      ear = null; reading = null; pcLift = null;
      belt.step = 'open'; belt.done = [];
      exitsDemo.done.clear(); exitsDemo.group = null;
    },
  };
  return api;
}
