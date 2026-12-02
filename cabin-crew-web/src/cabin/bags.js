// The passengers' carry-ons (Mond 2026-11-25: "give the bags lots of variety, and have people really carry them and
// really drag them"). Every passenger has their own, from their own number (people.js seedOf): a rolling trolley
// dragged behind them on its two wheels by the handle, a backpack on their back, a bag on a shoulder strap, a duffel,
// a tote or a small case in the hand; each in its own colour and size. The trolley, the duffel and the case go up into
// the bin over the seat; the small ones go under the seat in front, as they do on a real flight.
// The shapes are built here from boxes with vertex colours (white where the bag's own colour goes: the instance
// colour tints it), one instanced mesh per kind (build-models.js createPeopleDraw). The poses are plain numbers, so
// people.js can place a bag without the models.
import * as THREE from 'three';
import { GAITS, gaitOf, dragsTrolley } from './pax-life.js';

const fr1 = (x) => x - Math.floor(x);
const smooth01 = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

/** The colours luggage comes in (the body of a bag; its trim stays dark). */
export const BAG_TINTS = ['#34373d', '#27406b', '#7a2c36', '#2f5d4a', '#b08a5b', '#8b9199', '#c2413a', '#2d7f86', '#d1a03a', '#d58aa0', '#5d4a85', '#c9ced4', '#3f6fb5', '#6b4a32'];
/** The small case (the aisle-bag model, brown leather): tinted lightly, so it keeps its own colours. */
const CASE_TINTS = ['#ffffff', '#b9c4dc', '#e2b9a8', '#bcd6c0', '#8f8f96'];

// where a walker's right hand is, in their own frame (they face +Z, their right is -X): hanging at their side, and
// held a little back with a trolley's handle in it (pax-life.js: the arm poses 5 and 4)
const HAND = [-0.24, 0.77, 0.0], HAND_BACK = [-0.24, 0.78, -0.15];
const TROLLEY_L = 0.9, WHEEL_R = 0.035; // the trolley's axle to its grip, and its wheels
const PARK = [-0.27, 0, 0.24]; // the grip of a trolley stood beside someone waiting (x, z: their frame)
// The oversized check-in case (Mond 2026-11-25: "make a big luggage, realistic"): a big hard shell on four spinner
// wheels, 77 cm from the floor to the top of the shell, 48 x 29 cm, its handle pulling out to 1.10 m. The trolley's
// frame: the origin on the axle of the two wheels on the handle's side (+Z), the body behind. L: the axle to the grip
// with the handle all the way out; extMin: how far it goes back in (to sit on the shell); r: the wheels; c: the grip's z.
export const BIG_CASE = { w: 0.48, d: 0.29, top: 0.74, L: 1.1, extMin: -0.33, r: 0.032, c: -0.005 };
const TROLLEY = { L: TROLLEY_L, extMin: -0.3, r: WHEEL_R, c: -0.03 };
/** The big case's colour, from its owner's seat (the same on every screen). */
export const bigCaseTint = (seat) => ['#2c3e5e', '#6d2a35', '#3a3e45', '#9aa3ad', '#2f5a4c'][(parseInt(seat, 10) || 0) % 5];

/**
 * A passenger's bag, from their own number g (0.05 to 0.95) and their row:
 * { kind, scale, tint (a colour), under (it goes under the seat in front, not up into the bin) }.
 * What they carry fits how they walk (pax-life.js GAITS): eyes on the phone in the right hand: a backpack, hands
 * free; a hand on a strap at the chest: a shoulder bag (or a backpack's strap); a free right arm: a trolley dragged
 * behind (dragsTrolley: the shader holds that arm back, still), or something in the hand.
 */
export function bagOf(g, row = 2) {
  const gait = GAITS[gaitOf(g)], r = fr1(g * 13.7), r2 = fr1(g * 23.1), r3 = fr1(g * 17.3);
  let kind;
  if (gait.head > 0.3) kind = 'backpack';
  else if (gait.one > 0.5) kind = r < 0.6 ? 'shoulder' : 'backpack';
  else if (dragsTrolley(g)) kind = 'trolley';
  else kind = r < 0.7 ? 'duffel' : r < 0.85 ? 'tote' : 'case';
  const small = kind === 'tote' || kind === 'shoulder' || (kind === 'backpack' && r3 < 0.6);
  const tints = kind === 'case' ? CASE_TINTS : BAG_TINTS;
  const size = kind === 'backpack' || kind === 'shoulder' ? 0.93 + 0.13 * r3 : 0.86 + 0.28 * r3; // (what is worn fits the wearer)
  return { kind, scale: size, tint: tints[Math.floor(r2 * tints.length) % tints.length], under: small && row > 1 }; // (row 1: a bulkhead in front, everything goes up)
}

// a bag's own offset [x, y, z] in the walker's frame -> the cabin
function place(fig, o, pitch = 0, yaw = 0) {
  const c = Math.cos(fig.yaw), s = Math.sin(fig.yaw);
  return { x: fig.x + o[0] * c + o[2] * s, y: o[1], z: fig.z - o[0] * s + o[2] * c, yaw: fig.yaw + yaw, pitch };
}

/**
 * Where a bag is while its passenger walks on with it: { x, y, z, yaw, pitch } (cabin frame, the bag's own origin).
 * fig: { x, z, yaw }; amt: walking 0 to 1 (a trolley tips over onto its wheels as they set off and stands up again
 * when they stop in the queue); k: the passenger's size (a child: 0.72); g: their number (their stoop); idle: waiting in
 * the queue, 0 to 1 (a trolley is stood beside them on its wheels, a hand on its handle: pax-life.js, Mond 2026-11-25).
 */
export function bagCarry(bag, fig, amt = 1, k = 1, g = 0.5, idle = 0) {
  const s = bag.scale;
  switch (bag.kind) {
    case 'trolley': { // dragged: its grip in the hand behind them, its wheels on the floor further back
      const h = HAND_BACK, L = TROLLEY_L * s, r = WHEEL_R * s;
      const drag = Math.acos(Math.max(-1, Math.min(1, (h[1] * k - r) / L)));
      const tilt = 0.1 + (drag - 0.1) * smooth01(amt);
      const o = [h[0] * k, r, h[2] * k - L * Math.sin(tilt)];
      if (idle <= 0) return place(fig, o, tilt);
      // stood beside them: its wheels by the right foot, upright, its grip where the hand rests (the forearm forward)
      const ki = smooth01(idle), park = [PARK[0] * k, r, PARK[2] * k - L * Math.sin(0.06)];
      return place(fig, [o[0] + (park[0] - o[0]) * ki, r, o[2] + (park[2] - o[2]) * ki], tilt + (0.06 - tilt) * ki);
    }
    case 'backpack': { // on their back: it leans with them
      const stoop = GAITS[gaitOf(g)].stoop;
      return place(fig, [0, 1.385 * k, (-0.125 + stoop * 0.42) * k], stoop);
    }
    case 'shoulder': return place(fig, [-0.2 * k, 1.37 * k, 0.0]); // its strap on the right shoulder, the bag at the hip
    case 'duffel': return place(fig, [(HAND[0] - 0.07) * k, HAND[1] * k, 0.02]);
    case 'tote': return place(fig, [(HAND[0] - 0.03) * k, HAND[1] * k, 0.02]);
    default: return place(fig, [(HAND[0] - 0.04) * k, HAND[1] * k - 0.27 * s, 0.03], 0, Math.PI / 2); // the case: its long side along the way they go
  }
}

// ---- held by the hand the shader draws (Mond 2026-11-25: "the hands do not really hold the bags, and the bags do not
// move with the passengers"). people.js gets the hand (or the shoulder, or the back) from build-models.js handOf: the
// shader's own sums on the rig, in the cabin. A bag is then put so that its handle is in that hand: placed FROM the
// hand, never beside where a hand might be.
/** Where a hand holds each bag, in the bag's own frame (before its scale): the grip, the top of the case, the pull handle. */
export const HANDLE = { duffel: [0, 0, 0], tote: [0, 0, 0], case: [0, 0.27, 0], trolley: [0, TROLLEY_L, -0.03] };
/** The shoulder bag's strap down the front, its two ends (bag frame: bagGeometries, the strap box turned by 0.11 and -0.05). */
export const STRAP_LINE = [[-0.02, 0.009, 0.108], [-0.05, -0.589, 0.042]];
const _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _v = new THREE.Vector3(), _e = new THREE.Euler(), _m = new THREE.Matrix4();
const _X = new THREE.Vector3(1, 0, 0), _Y = new THREE.Vector3(0, 1, 0), _Z = new THREE.Vector3(0, 0, 1);
/** The turn of a bag: the way they face (yaw), swung about their own X, out to the side about their Z, its own yaw last. */
export function bagTurn(yaw, swing = 0, out = 0, own = 0, q = new THREE.Quaternion()) {
  q.setFromAxisAngle(_Y, yaw);
  if (swing) q.multiply(_r.setFromAxisAngle(_X, swing));
  if (out) q.multiply(_r.setFromAxisAngle(_Z, out));
  if (own) q.multiply(_r.setFromAxisAngle(_Y, own));
  return q;
}
/** A pose { x, y, z, yaw, pitch, roll } turned by q with its own point `local` (bag frame) at `at` (cabin). */
export function bagAnchored(q, local, s, at) {
  _v.fromArray(local).multiplyScalar(s).applyQuaternion(q);
  _e.setFromQuaternion(q, 'YXZ');
  return { x: at[0] - _v.x, y: at[1] - _v.y, z: at[2] - _v.z, yaw: _e.y, pitch: _e.x, roll: _e.z };
}
/** A bag point (bag frame, before scale) of a pose, in the cabin. */
export function bagPointOf(b, local) {
  _e.set(b.pitch ?? 0, b.yaw, b.roll ?? 0, 'YXZ');
  _v.fromArray(local).multiplyScalar(b.scale ?? 1).applyEuler(_e);
  return [b.x + _v.x, b.y + _v.y, b.z + _v.z];
}
// how far forward the arm hangs: the hand's own up (R[1]) against the way they face
const armSwing = (R, yaw) => Math.atan2(R[1][0] * Math.sin(yaw) + R[1][2] * Math.cos(yaw), R[1][1]);

/**
 * In the hand: hand { p (the middle of the hand, cabin), R (its turn) } from build-models.js handOf; yaw: theirs;
 * park: 0 dragging a trolley, 1 a trolley stood beside them while they wait (a hand on top of its handle).
 * A duffel, a tote, a case hang from the hand (swinging with the arm, tipped out past the leg); a trolley's pull handle is
 * in the hand and its wheels on the floor: it leans by what the hand's height asks (the drag), or stands beside them
 * with its handle let down to where the hand rests. Returns a pose (cabin), with ext: how far the handle is let down.
 */
export function bagInHand(bag, hand, yaw, park = 0) {
  const s = bag.scale, H = hand.p;
  if (bag.kind === 'trolley') {
    const { tilt, ext, ki } = rollTilt(TROLLEY, s, H[1], park, 0.08);
    const q = bagTurn(yaw + (Math.PI / 2) * ki, 0, 0, 0, _q).multiply(_r.setFromAxisAngle(_X, tilt)); // (stood beside them: turned side on, its body out past their foot)
    return { ...bagAnchored(q, [0, TROLLEY_L + ext, -0.03], s, H), ext };
  }
  const sw = 0.6 * armSwing(hand.R, yaw); // (it hangs: it swings with the arm, a little behind it)
  const out = bag.kind === 'duffel' ? -0.28 : bag.kind === 'case' ? -0.3 : -0.1; // (out past the leg: its handles tip)
  return bagAnchored(bagTurn(yaw, sw, out, bag.kind === 'case' ? Math.PI / 2 : 0, _q), HANDLE[bag.kind] ?? HANDLE.case, s, H);
}

/**
 * A bag on wheels by its pull handle, the grip in a hand handY above the floor (its scale s): how far it leans back
 * (tilt, rad about its X) and how far the handle is let down (ext). Dragged (park 0) the handle is all the way out and
 * it leans by what the hand's height asks; stood (park 1) it leans `stand` with the handle let down to the hand (it
 * slides in its tubes, spec.extMin to 0).
 */
function rollTilt(spec, s, handY, park, stand) {
  const r = spec.r * s, c = spec.c * s, d = handY - r;
  const tiltFor = (Lg) => { const A = Math.hypot(Lg, c); return Math.acos(Math.max(-1, Math.min(1, d / A))) - Math.atan2(c, Lg); };
  const drag = tiltFor(spec.L * s), ki = smooth01(park), want = drag + (stand - drag) * ki;
  const Lw = (d + c * Math.sin(want)) / Math.cos(want), ext = Math.max(spec.extMin, Math.min(0, Lw / s - spec.L));
  return { tilt: tiltFor((spec.L + ext) * s), ext, ki };
}
/**
 * The big case by its pull handle (staff.js: the ground staff who take it at the door): hand { p } (or [x, y, z]),
 * yaw the way its handle side (+Z) faces; park 0 dragged behind on its two wheels, 1 stood upright on all four with
 * the handle let down to the hand. Returns a pose (cabin) with ext.
 */
export function caseInHand(bag, hand, yaw, park = 0) {
  const s = bag.scale ?? 1, H = hand.p ?? hand;
  const { tilt, ext } = rollTilt(BIG_CASE, s, H[1], park, 0);
  const q = bagTurn(yaw, 0, 0, 0, _q).multiply(_r.setFromAxisAngle(_X, tilt));
  return { ...bagAnchored(q, [0, BIG_CASE.L + ext, BIG_CASE.c], s, H), ext };
}

/**
 * On the shoulder: its strap over the shoulder (sh: the shoulder top, from handOf, cabin) and down the front through the
 * hand that holds it (hand: [x, y, z] cabin). The bag swings on the shoulder until the strap runs through the hand.
 */
export function bagOnShoulder(bag, sh, hand, yaw) {
  const s = bag.scale, a = new THREE.Vector3(), b = new THREE.Vector3(), h = new THREE.Vector3().fromArray(hand), P = new THREE.Vector3().fromArray(sh);
  const miss = (sw, out) => {
    bagTurn(yaw, sw, out, 0, _q);
    a.fromArray(STRAP_LINE[0]).multiplyScalar(s).applyQuaternion(_q).add(P); b.fromArray(STRAP_LINE[1]).multiplyScalar(s).applyQuaternion(_q).add(P);
    const ab = b.clone().sub(a), u = Math.max(0, Math.min(1, h.clone().sub(a).dot(ab) / ab.lengthSq()));
    return a.addScaledVector(ab, u).distanceTo(h);
  };
  let best = [0, 0], low = miss(0, 0);
  for (const step of [0.05, 0.01, 0.002]) { // (a coarse look round, then closer)
    const [s0, o0] = best;
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
      const sw = Math.max(-0.6, Math.min(0.6, s0 + i * step)), out = Math.max(-0.35, Math.min(0.35, o0 + j * step)), m = miss(sw, out);
      if (m < low) { low = m; best = [sw, out]; }
    }
  }
  // what turning cannot reach (the hand high up the strap, by the shoulder): the strap slides on the shoulder, 4 cm at most
  miss(best[0], best[1]);
  const slide = h.clone().sub(a), k = Math.min(1, 0.04 / Math.max(1e-6, slide.length()));
  return bagAnchored(_q, [0, 0, 0], s, [sh[0] + slide.x * k, sh[1] + slide.y * k, sh[2] + slide.z * k]);
}

/** On the back: body { p: the top of the back panel (cabin), R: how the body is turned there } from handOf. */
export function bagWorn(bag, body) {
  const [x, y, z] = body.R.map((c) => new THREE.Vector3().fromArray(c).normalize());
  z.crossVectors(x, y).normalize(); y.crossVectors(z, x); // (square again: the breath stretches the body a little)
  _q.setFromRotationMatrix(_m.makeBasis(x, y, z));
  return bagAnchored(_q, [0, 0, 0], bag.scale, body.p);
}

/**
 * A bag put away: u 0 (in the hand, from) to 1 (in the bin, or under the seat in front).
 * to: [x, y, z] the middle of the bin, or the floor under the seat in front. A trolley's handle is pushed down first.
 */
export function bagStow(bag, from, to, u) {
  const s = bag.scale, yu = smooth01(Math.min(1, u / 0.6)), xu = smooth01((u - 0.35) / 0.65);
  const c = Math.cos(from.yaw - (bag.kind === 'case' ? Math.PI / 2 : 0)), sn = Math.sin(from.yaw - (bag.kind === 'case' ? Math.PI / 2 : 0)); // (the way they face: toward the seat)
  // where the bag's origin ends up so that its middle is at `to`, and how it lies there
  let o = [0, 0, 0], pitch = from.pitch ?? 0;
  if (bag.under) {
    if (bag.kind === 'backpack') { o = [0, 0.16 * s, -0.2 * s]; pitch = Math.PI / 2; } // on its back, top first
    else if (bag.kind === 'shoulder') o = [0.07 * s, 0.75 * s, 0];
    else o = [0, 0.4 * s, 0]; // the tote, standing
    const k1 = smooth01(u / 0.55), k2 = smooth01((u - 0.3) / 0.7); // (down first, then in under the seat)
    const tx = to[0] + o[0] * c + o[2] * sn, tz = to[2] - o[0] * sn + o[2] * c;
    return { x: from.x + (tx - from.x) * k2, y: from.y + (to[1] + o[1] - from.y) * k1, z: from.z + (tz - from.z) * k2, yaw: from.yaw, pitch: (from.pitch ?? 0) + (pitch - (from.pitch ?? 0)) * k1 };
  }
  if (bag.kind === 'trolley') { o = [0, 0.04 * s, -0.27 * s]; pitch = Math.PI / 2; } // (its body lies above that point, on the bin floor, not through it) // lying on its back, its top in first
  else if (bag.kind === 'backpack') o = [0, 0.2 * s, 0.08 * s];
  else if (bag.kind === 'duffel') o = [0, 0.26 * s, 0];
  else if (bag.kind === 'tote') o = [0, 0.27 * s, 0];
  else if (bag.kind === 'shoulder') o = [0.07 * s, 0.6 * s, 0];
  else o = [0, -0.11 * s, 0]; // (the case: its base on the bin floor, not through it)
  const tx = to[0] + o[0] * c + o[2] * sn, tz = to[2] - o[0] * sn + o[2] * c;
  return { x: from.x + (tx - from.x) * xu, y: from.y + (to[1] + o[1] - from.y) * yu, z: from.z + (tz - from.z) * xu, yaw: from.yaw, pitch: (from.pitch ?? 0) + (pitch - (from.pitch ?? 0)) * yu };
}

// ------------------------------------------------------------------ the shapes
const WHITE = '#ffffff', TRIM = '#1c1d20', SOFT = '#d6d6d6', METAL = '#9aa0a8', STRAP = '#6a6a6a'; // (STRAP: the bag's colour, darker)
/** Any geometry -> non-indexed, no uv, one flat vertex colour (so it merges with the rest and takes the toon look). */
function flat(g, color) {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  const c = new THREE.Color(color), n = out.getAttribute('position').count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
/** A box w h d with its middle at (x y z), turned by rx about X (about its own middle) first. */
const bx = (w, h, d, x, y, z, color, rx = 0, rz = 0) => { const g = flat(new THREE.BoxGeometry(w, h, d), color); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); g.translate(x, y, z); return g; };
function merge(list) {
  let n = 0;
  for (const g of list) n += g.getAttribute('position').count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) {
    pos.set(g.getAttribute('position').array, o); nor.set(g.getAttribute('normal').array, o); col.set(g.getAttribute('color').array, o);
    o += g.getAttribute('position').count * 3;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}

/**
 * The bags' geometry, each in its own frame (+Y up, +Z the way its passenger faces):
 * trolley: the origin on its axle (the wheels at the bottom edge nearest the walker, the handle's side), the body behind;
 * handle: the trolley's pull-out handle, in the trolley's frame (drawn only while it is out);
 * backpack: the origin at the top of the panel on the wearer's back; shoulder: where the strap sits on the shoulder;
 * duffel, tote: the origin at the grip, in the hand.
 */
export function bagGeometries() {
  const wheel = (x) => { const g = flat(new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.04, 10), TRIM); g.rotateZ(Math.PI / 2); g.translate(x, 0, 0); return g; };
  const trolley = merge([
    bx(0.34, 0.5, 0.2, 0, 0.275, -0.115, WHITE), // the shell
    bx(0.345, 0.012, 0.205, 0, 0.275, -0.115, SOFT), bx(0.345, 0.5, 0.014, 0, 0.275, -0.115, SOFT), // its seam and zip
    bx(0.25, 0.27, 0.024, 0, 0.235, -0.226, SOFT), // the front pocket
    bx(0.2, 0.012, 0.028, 0, 0.375, -0.228, TRIM), // ...its zip
    bx(0.13, 0.022, 0.035, 0, 0.537, -0.115, TRIM), // the carry handle on top
    bx(0.19, 0.03, 0.05, 0, 0.51, -0.03, TRIM), // where the pull handle goes in
    wheel(-0.135), wheel(0.135),
    bx(0.05, 0.06, 0.07, -0.135, 0.03, -0.02, TRIM), bx(0.05, 0.06, 0.07, 0.135, 0.03, -0.02, TRIM), // the wheel housings
    bx(0.04, 0.03, 0.04, -0.12, 0.012, -0.19, TRIM), bx(0.04, 0.03, 0.04, 0.12, 0.012, -0.19, TRIM), // the feet it stands on
  ]);
  const handle = merge([
    bx(0.016, 0.4, 0.016, -0.075, 0.715, -0.03, METAL), bx(0.016, 0.4, 0.016, 0.075, 0.715, -0.03, METAL), // the two tubes
    bx(0.2, 0.032, 0.034, 0, TROLLEY_L, -0.03, TRIM), // the grip
  ]);
  const backpack = merge([
    bx(0.3, 0.42, 0.15, 0, -0.21, -0.075, WHITE),
    bx(0.26, 0.05, 0.13, 0, 0.015, -0.075, WHITE), // the rounded top
    bx(0.22, 0.19, 0.04, 0, -0.3, -0.17, SOFT), // the front pocket
    bx(0.18, 0.012, 0.045, 0, -0.2, -0.172, TRIM), // ...its zip
    bx(0.305, 0.014, 0.155, 0, -0.08, -0.075, TRIM), // the main zip
    bx(0.06, 0.03, 0.022, 0, 0.05, -0.02, TRIM), // the loop on top
    bx(0.05, 0.16, 0.05, -0.17, -0.31, -0.075, SOFT), // a bottle pocket
    // the straps: over the shoulders and down the chest
    ...[-1, 1].flatMap((x) => [bx(0.04, 0.016, 0.25, x * 0.1, 0.028, 0.11, STRAP), bx(0.04, 0.28, 0.016, x * 0.1, -0.11, 0.232, STRAP, 0.06)]),
  ]);
  const shoulder = merge([
    bx(0.012, 0.6, 0.03, -0.035, -0.29, 0.075, STRAP, 0.11, -0.05), bx(0.012, 0.6, 0.03, -0.035, -0.29, -0.075, STRAP, -0.11, -0.05), // the strap, both ways down
    bx(0.06, 0.014, 0.1, 0.0, 0.004, 0, STRAP), // ...over the shoulder
    bx(0.11, 0.25, 0.36, -0.07, -0.7, 0, WHITE), // the bag at the hip
    bx(0.03, 0.15, 0.365, -0.127, -0.64, 0, SOFT), // its flap
    bx(0.012, 0.04, 0.05, -0.146, -0.7, 0, METAL), // the clasp
  ]);
  const duffel = merge([
    bx(0.24, 0.2, 0.5, 0, -0.27, 0, WHITE), bx(0.19, 0.25, 0.5, 0, -0.27, 0, WHITE), // a barrel, eight-sided from two boxes
    bx(0.2, 0.2, 0.52, 0, -0.27, 0, SOFT), // the ends
    bx(0.245, 0.255, 0.045, 0, -0.27, 0.13, TRIM), bx(0.245, 0.255, 0.045, 0, -0.27, -0.13, TRIM), // the webbing round it
    bx(0.03, 0.012, 0.4, 0, -0.142, 0, TRIM), // the zip along the top
    bx(0.022, 0.15, 0.022, 0, -0.075, 0.1, TRIM, 0.35), bx(0.022, 0.15, 0.022, 0, -0.075, -0.1, TRIM, -0.35), // the handles up to the hand
    bx(0.04, 0.03, 0.12, 0, -0.005, 0, TRIM), // ...the grip
  ]);
  const tote = merge([
    bx(0.1, 0.25, 0.33, 0, -0.275, 0, WHITE),
    bx(0.105, 0.035, 0.335, 0, -0.165, 0, SOFT), // the top hem
    bx(0.108, 0.05, 0.06, 0, -0.22, 0, '#d8b24c'), // the clasp
    bx(0.014, 0.16, 0.016, 0, -0.08, 0.085, SOFT, 0.2), bx(0.014, 0.16, 0.016, 0, -0.08, -0.085, SOFT, -0.2), // the handles
    bx(0.03, 0.02, 0.15, 0, -0.005, 0, SOFT),
  ]);
  return { trolley, handle, backpack, shoulder, duffel, tote };
}

/**
 * The big case (BIG_CASE), in its own frame: { body, handle }. The shell is pale grey (its material's colour tints it:
 * bigCaseTint), the moulded ribs a little lighter; the zip round its middle (it opens in two halves), the corner guards,
 * the four double spinner wheels, the handles and the lock stay what they are. handle: the pull handle all the way out
 * (moved down its tubes by ext).
 */
export function bigCaseGeometry() {
  const C = BIG_CASE, zc = C.c - C.d / 2 + 0.03, h = C.top - 0.06, yc = 0.06 + h / 2, SHELL = '#d9d9d9', RIB = '#ffffff';
  const wheels = (x, z) => [-1, 1].map((o) => { const g = flat(new THREE.CylinderGeometry(C.r, C.r, 0.016, 12), TRIM); g.rotateZ(Math.PI / 2); g.translate(x + o * 0.011, 0, z); return g; });
  const corners = (y) => [-1, 1].flatMap((x) => [-1, 1].map((z) => bx(0.045, 0.045, 0.045, x * (C.w / 2 - 0.018), y, zc + z * (C.d / 2 - 0.018), TRIM)));
  const body = merge([
    bx(C.w, h, C.d - 0.03, 0, yc, zc, SHELL), bx(C.w - 0.03, h, C.d, 0, yc, zc, SHELL), bx(C.w - 0.03, h + 0.016, C.d - 0.03, 0, yc, zc, SHELL), // the shell, its edges rounded off
    bx(C.w + 0.006, h + 0.006, 0.012, 0, yc, zc, TRIM), // the zip round its middle
    ...[-0.135, 0, 0.135].flatMap((x) => [1, -1].map((z) => bx(0.045, h - 0.12, 0.008, x, yc, zc + z * (C.d / 2 + 0.002), RIB))), // the ribs moulded into both faces
    ...corners(0.088), ...corners(C.top - 0.022), // the corner guards
    ...[0, -0.24].flatMap((z) => [-1, 1].flatMap((x) => [bx(0.05, 0.05, 0.05, x * 0.19, 0.036, z, TRIM), ...wheels(x * 0.19, z)])), // the spinners in their housings
    bx(0.23, 0.026, 0.05, 0, C.top + 0.012, C.c, TRIM), // where the pull handle goes in
    bx(0.14, 0.02, 0.028, 0, C.top + 0.04, zc - 0.03, TRIM), bx(0.022, 0.035, 0.03, -0.062, C.top + 0.02, zc - 0.03, TRIM), bx(0.022, 0.035, 0.03, 0.062, C.top + 0.02, zc - 0.03, TRIM), // the carry handle on top
    bx(0.022, 0.02, 0.14, C.w / 2 + 0.03, yc + 0.03, zc, TRIM), bx(0.032, 0.022, 0.022, C.w / 2 + 0.014, yc + 0.03, zc - 0.06, TRIM), bx(0.032, 0.022, 0.022, C.w / 2 + 0.014, yc + 0.03, zc + 0.06, TRIM), // ...and on its side
    bx(0.055, 0.02, 0.034, 0.15, C.top + 0.01, zc, METAL), // the lock on the zip
  ]);
  const handle = merge([
    bx(0.018, 0.44, 0.018, -0.09, C.L - 0.22, C.c, METAL), bx(0.018, 0.44, 0.018, 0.09, C.L - 0.22, C.c, METAL), // the two tubes
    bx(0.22, 0.034, 0.04, 0, C.L, C.c, TRIM), // the grip
  ]);
  return { body, handle };
}
/** Where the gate-check tag hangs on the big case: from its side handle (its own frame), turned to lie on that side. */
export const BIG_CASE_TAG = { at: [BIG_CASE.w / 2 + 0.038, 0.06 + (BIG_CASE.top - 0.06) / 2 + 0.02, BIG_CASE.c - BIG_CASE.d / 2 + 0.03 + 0.03], yaw: Math.PI / 2 };
