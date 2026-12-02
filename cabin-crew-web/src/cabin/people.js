// The passengers and their trouble, drawn from snapshot.flight (PROTOCOL.md section 4): everyone in their seat
// (two instanced meshes: bodies and heads), and on top of that whatever a passenger needs right now: their body
// becomes an interactable (pax:<seat>, pax:sit:<seat>, pax:stand:<seat>), a label over their head (the exit row
// answer, the drink they ordered, what the call bell was for), boarding passes, the oversized bag, open belts and
// call lights. Like view.js it keeps meshes, never its own idea of the game.
import * as THREE from 'three';
import { PAX, sitAt, standAt, asideAt, passAt, beltAt, bagAt, BAG, fireNeighbour, BRIDGE, BRIDGE_STUB, bridgeCut } from './layout.js';
import { createAisle, along, legLen, pathLen, SIT_T, DT } from './aisle.js';
import { PALETTE, text } from './build.js';
import { paxLook, STAFF_LOOK } from './build-models.js';
import { staffAt, STAFF_SEED, STAFF_T } from './staff.js';
import { t, L, drinkName } from '../i18n.js';
import { hitBox, matrixAt } from './models.js';
import { WALK_STEP, strideOf, speedOf, GAITS, gaitOf, dragsTrolley, PAX_U } from './pax-life.js';
import { bagOf, bagCarry, bagStow, bagGeometries, bagInHand, bagOnShoulder, bagWorn, bagPointOf, HANDLE, caseInHand, bigCaseTint, BIG_CASE } from './bags.js';
import { stowPlan, stowFrame, GRIP, IN_HAND } from './stow.js';
import { thrown, JOLTS, THROW_S } from './jolts.js';
import { sayAloud } from './pax-voice.js';
import { CAST, castIndex, passLine } from '../../../cabin-crew-core/src/talk.js';
const SEAT_YAW = Math.PI; // (build-models.js: the seated models face the nose)
import { NO_PASSENGERS } from '../../../cabin-crew-core/src/session.js';

const CAP = 40; // 30 passengers, plus room to spare
const SHIRTS = ['#7a8fa6', '#a67a6b', '#6f9a7d', '#b59a5a', '#8a7aa6', '#5f7f8f', '#a6866f', '#6d7d5a', '#9a6f86', '#7f8a96'];
const SKIN = ['#e0b896', '#c99a74', '#8d5f3e', '#f0cfb0', '#a8754f'];
const DRINK_BG = { water: '#7fb6d9', juice: '#f0a030', coffee: '#8a5a3a' };
const GREEN = '#4fae6e', RED = PALETTE.red, AMBER = PALETTE.amber;

/** A stable small number from a string, for a figure's colours. */
const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/**
 * Where everyone is, from the snapshot: figure key -> { x, z, standing, seat }.
 * The key is the passenger's own seat ("3C"), or "stand:3C" for the second passenger of a seat mix-up.
 */
export function figuresOf(flight) {
  const out = new Map();
  if (NO_PASSENGERS.has(flight?.phase?.id)) return out; // (the cabin is empty until boarding)
  for (const seat of flight?.passengers ?? []) { const p = sitAt(seat); if (p) out.set(seat, p); }
  const b = flight?.world?.boarding;
  for (const e of b?.exitRow ?? []) if (e.moved && e.to) out.set(e.seat, sitAt(e.to));
  // the one beside a battery fire, once moved: in the seat they were shown to (session.js #spareSeat)
  const fire = flight?.world?.fire, fn = fire?.movedTo ? fireNeighbour(fire.seat) : null;
  if (fn && out.has(fn)) out.set(fn, sitAt(fire.movedTo));
  const m = b?.mixup;
  if (m) {
    const X = m.seat;
    if (m.resolved) {
      if (m.wrong === `sit:${X}`) { out.set(X, sitAt(m.to)); out.set(`stand:${X}`, sitAt(X)); }
      else out.set(`stand:${X}`, sitAt(m.to));
    } else if (!m.over) out.set(`stand:${X}`, m.aside ? asideAt(m.aside.to) : standAt(X)); // (asked to step aside: in a free row, out of the aisle)
    // (a mix-up nobody sorted out: the passenger in the aisle leaves with the ground staff)
  }
  for (const [k, v] of out) if (!v) out.delete(k);
  return out;
}

// ---------------------------------------------------------------- boarding: one at a time through door L1
// world.boarding.arrive says when each passenger steps in (seconds into boarding, the same on every screen). They
// walk the jet bridge, turn into the aisle and walk aft; at their row they stop to put their bag up, then sit. Nobody
// walks through anybody: a passenger keeps a step behind the one ahead, so a bag being stowed holds up the queue
// behind it, as it does on a real flight; and nobody walks into anyone else on their feet either (aisle.js: the mix-up's
// second passenger standing in the aisle, someone shown to another seat, the oversized bag). Played forward from the
// start of boarding on a fixed step, so a screen that joins late, or a skipped clock, still shows who is where.
const WALK = 0.9; // m/s
// (how long they are at the row, and what they do there: stow.js, one timeline for each way of putting a bag away)
const ROW_IN = 0.15; // m ahead of their seat: where they stand in their row to put a small bag under the seat in front
// They come up the jet bridge (Mond 2026-11-24): out of the gate lounge at its far end (crew-room.js stub), along its middle, in through door L1, round into the aisle.
const BRIDGE_IN = [BRIDGE.x1 - BRIDGE_STUB - 0.5, -4.2]; // (just inside the gate lounge, through its door)
const DOOR_IN = [-2.5, -4.2], AISLE_IN = [0, -3.75]; // in the jet bridge, outside door L1; the aisle by the galley
function walkPath(seat) {
  const a = standAt(seat);
  return a ? [BRIDGE_IN, DOOR_IN, AISLE_IN, [0, a.z]] : null;
}
/** From one spot to another by the aisle: out to the middle, along it, in (legs too short to walk left out). */
const aislePath = (a, b) => [[a.x, a.z], [0, a.z], [0, b.z], [b.x, b.z]].filter((p, i, all) => i === 0 || legLen(all[i - 1], p) > 0.02);
// How they walk (pax-life.js poses it in the shader): the walk cycle is the distance gone in steps, so the feet keep
// pace with the ground whatever the speed, and stop with them when the queue stops. walk.amt eases in and out (a
// passenger held up in the queue stands), walk.sit is them sitting down at their row before they become a seated figure.
const cycleAt = (s, g) => s / (2 * WALK_STEP * strideOf(g)); // (each walker's own stride: pax-life.js strideOf)
// (how fast they go from standing to walking, and SIT_T, aisle.js: sitting down at the end of their time at the row, or getting up out of a seat)
const UNDER_SEAT = 0.6; // m ahead of a seat: the floor under the seat in front, where a small bag goes
const CHILD_K = 0.72; // (build-models.js: the child walks on at this size)
const smooth01 = (k) => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };

export function createPeople(cabin) {
  // the model look draws people with the passenger models (build-models.js); the greybox with a box and a ball
  const draw = cabin.models?.people ?? null;
  const bodyGeo = new THREE.BoxGeometry(PAX.w, 1, PAX.d); // unit height, scaled per figure
  const headGeo = new THREE.SphereGeometry(PAX.headR, 12, 8);
  const bodies = new THREE.InstancedMesh(bodyGeo, new THREE.MeshLambertMaterial(), CAP);
  const heads = new THREE.InstancedMesh(headGeo, new THREE.MeshLambertMaterial(), CAP);
  const white = new THREE.Color(1, 1, 1);
  for (let i = 0; i < CAP; i++) { bodies.setColorAt(i, white); heads.setColorAt(i, white); }
  bodies.frustumCulled = heads.frustumCulled = false;
  bodies.count = heads.count = 0;
  if (!draw) cabin.root.add(bodies, heads);
  let children = new Set(); // exit row passengers known to be children (model look: the child figure)
  const lookOf = (key, fig) => paxLook(key, { standing: fig.standing, child: children.has(key) });

  const lightMat = new THREE.MeshBasicMaterial({ color: AMBER, toneMapped: false });
  const lightGeo = new THREE.SphereGeometry(0.05, 10, 8);
  const tagMat = new THREE.MeshLambertMaterial({ color: '#f2d64b' });
  const labelMats = new Map(); // "words|bg|ink" -> SpriteMaterial (shared by every label with those words)

  const specials = new Map(); // item id -> { key, mesh }
  const talks = new Map(); // talk:<seat> -> { mesh, sig }: every other seated passenger, to talk to (talk.js)
  const bubbles = new Map(); // seat -> { sprite, sig, since }: a passenger's answer over their head
  const labels = new Map(); // figure key -> { sprite, words }
  const lights = new Map(); // seat -> mesh
  const extras = new Map(); // item id (pass:, belt:, bag) -> { mesh, sig }
  let bag = null; // { mesh, tag, interactive }
  let localHold = null;
  let upsetTarget = null; // who was moved by mistake in the mix-up (the room's state only says that someone was)
  let figures = new Map();
  let info = { drawn: 0, seated: 0, standing: 0 };
  let clock = () => 0; // flight seconds now (main.js: the room's clock)
  let board = null; // { sig, sim (aisle.js), target } while boarding plays
  let moving = false; // someone shown to another seat is still walking there (withBoarding)
  let blockers = new Map(); // who stands in the aisle with people held up behind them: key ('bag': the oversized bag) -> [their keys]
  let held = false; // the queue held at the door while someone walks back up the aisle against it (aisle.js)
  let boardSig = ''; // who is on board and who has sat: a change redraws everything (labels, specials, talk)
  const satAt = new Map(); // key -> flight second they sat down this boarding (aisle.js): they settle in from then (pax-life.js, Mond 2026-11-25)
  let satT0 = null;
  let lastOpts = {};

  /** Play boarding forward to the flight clock (null: not boarding, everyone sits as the snapshot says). */
  function boardStep(f) {
    const b = f?.world?.boarding;
    if (!b?.arrive || f.phase?.id !== 'boarding' || f.phase.startsAt == null) { board = null; return null; }
    const T0 = f.phase.startsAt, target = Math.max(0, clock() - T0), m = b.mixup, bag = b.bag;
    // what the queue depends on: a change (someone moved, asked aside, the bag taken) plays it again from the start
    if (satT0 !== T0) { satAt.clear(); satT0 = T0; } // (a new boarding: nobody has sat yet)
    const sig = JSON.stringify([T0, m && [m.seat, m.since, m.aside, m.overAt, m.resolved && [m.movedAt, m.wrong, m.to]],
      (b.exitRow ?? []).filter((e) => e.moved).map((e) => [e.seat, e.movedAt, e.to]), bag && [bag.seat, bag.since, bag.takenAt]]);
    if (!board || board.sig !== sig || target < board.sim.t - DT - 0.5) board = { sig, sim: buildAisle(f) };
    board.sim.to(target);
    board.target = target;
    return board;
  }
  /** Everyone who will be on their feet in the aisle this boarding, for aisle.js, from the room's state. */
  function buildAisle(f) {
    const b = f.world.boarding, T0 = f.phase.startsAt, m = b.mixup, bigBag = b.bag?.seat ?? null;
    const vOf = (key) => WALK * speedOf(seedOf(key)); // (their own pace: pax-life.js GAITS)
    const walkers = Object.entries(b.arrive).map(([seat, at]) => {
      const path = walkPath(seat);
      if (!path) return null;
      const w = { key: seat, seat, at, path, v: vOf(seat) };
      w.stow = stowPlan(seat === bigBag ? null : bagFor(w)).T; // (seconds at their row: stow.js)
      return w;
    }).filter(Boolean);
    const X = m?.seat, lateKey = m ? `stand:${X}` : null;
    // the mix-up's second passenger walks on late, to the aisle beside their row, and stands there: in everyone's way
    const a = m && m.since != null ? standAt(X) : null, latePath = a ? walkPath(X) : null;
    const gone = m && m.over && !m.resolved && m.overAt != null ? m.overAt - T0 : null; // (nobody sorted it out: they left with the ground staff)
    if (latePath) walkers.push({ key: lateKey, seat: X, at: m.since - T0, path: [...latePath, [a.x, a.z]], v: vOf(lateKey), stow: 0, hold: true, until: gone });
    walkers.sort((p, q) => p.at - q.at);
    const late = walkers.find((w) => w.key === lateKey) ?? null;
    const movers = [];
    const seatMove = (id, key, from, to, at, more = {}) => {
      const s0 = standAt(from), s1 = standAt(to);
      if (s0 && s1) movers.push({ id, key, at, path: aislePath(s0, s1), v: vOf(key), up: true, sit: true, fromSeat: from, toSeat: to, prev: walkers.find((w) => w.key === key) ?? null, ...more });
    };
    for (const e of b.exitRow ?? []) if (e.moved && e.to && e.movedAt != null) seatMove(`exit:${e.seat}`, e.seat, e.seat, e.to, e.movedAt - T0);
    if (late) {
      let prev = late, from = a;
      if (m.aside) { // asked to step aside (or making way for the mix-up's move): into the free row, and stay standing there
        const to = asideAt(m.aside.to);
        if (to) { movers.push({ id: 'aside', key: lateKey, at: m.aside.at - T0, path: aislePath(a, to), v: vOf(lateKey), up: false, sit: false, prev: late, until: gone }); prev = 'aside'; from = to; }
      }
      if (m.resolved && m.movedAt != null && m.to) {
        const at = m.movedAt - T0;
        if (m.wrong === `stand:${X}`) movers.push({ id: 'mix', key: lateKey, at, path: aislePath(from, standAt(m.to)), v: vOf(lateKey), up: false, sit: true, toSeat: m.to, prev });
        else { // the one in the wrong seat gets up and goes, then the other one sits down in it
          seatMove('mixSit', X, X, m.to, at, { ignore: prev === late ? lateKey : null });
          movers.push({ id: 'mixStand', key: lateKey, at, path: aislePath(from, a), v: vOf(lateKey), up: false, sit: true, toSeat: X, prev, after: 'mixSit' });
        }
      }
    }
    // the oversized bag, from when it stands in the aisle until a crew member has it (an older room's bag, with no times, holds nobody up)
    const bp = b.bag?.since != null ? bagAt(b.bag.seat) : null;
    // (r: a bag is shallower than a person: its owner's row stays reachable, the rows past it do not)
    const obstacles = bp ? [{ x: bp.x, z: bp.z, r: 0.35, from: b.bag.since - T0, until: b.bag.takenAt != null ? b.bag.takenAt - T0 : Infinity }] : [];
    return createAisle({ walkers, movers, obstacles, sDoor: legLen(BRIDGE_IN, DOOR_IN) });
  }
  /** A passenger's own number (0.05 to 0.95) from their seat: the same all the way down the aisle (pax-life.js h). */
  const seedOf = (k) => {
    let x = 0x811c9dc5;
    for (const ch of String(k)) x = Math.imul(x ^ ch.charCodeAt(0), 0x01000193); // (FNV-1a, then mixed: "3C" and "3D" land far apart)
    x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12;
    return 0.05 + 0.9 * ((x >>> 0) / 4294967296);
  };
  /**
   * Someone shown to another seat, u seconds after the room moved them: up out of their seat (from.sit) or from where
   * they stand in the aisle (from.stand), along the aisle, and down into seat `to`. Null when they are done (seated).
   */
  function moverAt(key, from, to, u) {
    if (u < 0) return null;
    const seed = seedOf(key), v = WALK * speedOf(seed);
    const fromSeat = from.sit ?? from.stand, s0 = standAt(fromSeat), s1 = standAt(to), seatFrom = sitAt(fromSeat), seatTo = sitAt(to);
    if (!s0 || !s1 || !seatTo) return null;
    const up = from.sit && seatFrom ? SIT_T : 0;
    const path = [[s0.x, s0.z], [0, s0.z], [0, s1.z], [s1.x, s1.z]].filter((p, i, a) => i === 0 || legLen(a[i - 1], p) > 0.02);
    const len = pathLen(path), walkT = len / v;
    const side = (seat) => Math.atan2(Math.sign(seat?.x ?? 1), 0); // (facing the seat, from the aisle)
    const seatYaw = (seat) => { const y0 = side(seat); return y0 + ((y0 > 0 ? Math.PI : -Math.PI) - y0); };
    if (u < up) { // getting up: sitting down played backwards
      const k = 1 - u / SIT_T, go = smooth01(k / 0.7), y0 = side(seatFrom);
      return { x: s0.x + (seatFrom.x - s0.x) * go, z: s0.z + (seatFrom.z - s0.z) * go, yaw: y0 + (seatYaw(seatFrom) - y0) * go, y: 0,
        walk: { u: 0, amt: 0, sit: smooth01((k - 0.25) / 0.75), seed }, standing: true, walking: true, seat: null };
    }
    const s = (u - up) * v;
    if (len > 0.02 && s < len) {
      const at = along(path, s);
      return { x: at.x, z: at.z, yaw: at.yaw, y: 0, walk: { u: cycleAt(s, seed), amt: smooth01(Math.min(s, len - s) / 0.3), sit: 0, seed }, standing: true, walking: true, seat: null };
    }
    const k = (u - up - walkT) / SIT_T;
    if (k >= 1) return null;
    const go = smooth01(k / 0.7), y0 = side(seatTo);
    return { x: s1.x + (seatTo.x - s1.x) * go, z: s1.z + (seatTo.z - s1.z) * go, yaw: y0 + (seatYaw(seatTo) - y0) * go, y: 0,
      walk: { u: cycleAt(len, seed), amt: 0, sit: smooth01((k - 0.25) / 0.75), seed }, standing: true, walking: true, seat: null };
  }
  // Carry-ons (Mond 2026-11-25: "everyone brings a bag and puts it up", then "lots of variety, really carried and
  // really dragged"): each passenger has their own bag (bags.js bagOf, from their own number): a trolley dragged behind
  // on its wheels by the handle, a backpack, a shoulder bag, a duffel, a tote, a small case. At the row the bin over
  // their seat opens (on this screen only: a bin someone has left open stays open), the bag goes up and in, the bin
  // shuts, then they sit; a small bag goes under the seat in front instead, and the bin stays shut. The giant-bag
  // passenger has their own bag (the oversized one) instead.
  let carried = [];
  const drawnAt = new Map(); // key -> { look, i }: where each passenger was drawn this frame (the grip check reads it back)
  const binsDriven = new Map(); // seat -> 'open' | 'shut' (what this screen did to that passenger's bin)
  const sizeOf = (seat) => (children.has(seat) ? CHILD_K : 1);
  const bagFor = (w) => { const b = (w.bag ??= bagOf(seedOf(w.seat), parseInt(w.seat, 10))); return children.has(w.seat) ? { ...b, scale: b.scale * 0.8 } : b; }; // (a child's is smaller)
  const drawn = (bag, pose, handle = true) => ({ ...pose, kind: bag.kind, scale: bag.scale, tint: bag.tint, handle });
  /**
   * Where a bag is held (Mond 2026-11-25: "the hands do not really hold the bags, and the bags do not move with the
   * passengers"): from the hand as the shader draws it for this figure (build-models.js handOf), its handle in that
   * hand; a shoulder bag from the shoulder with the strap through the hand; a backpack on the back as it moves.
   * park: a trolley stood beside them (0 dragged). null: no rig (the plain look), the caller places it the old way.
   */
  function heldBag(key, bag, fig, park = 0) {
    if (!draw?.handOf) return null;
    const look = lookOf(key, fig);
    if (bag.kind === 'backpack') { const b = draw.handOf(look, fig, 0, [0, 1.385, -0.125]); return b && bagWorn(bag, b); }
    if (bag.kind === 'shoulder') { const sh = draw.handOf(look, fig, 0, [-0.2, 1.37, 0]), h = draw.handOf(look, fig, -1); return sh && h && bagOnShoulder(bag, sh.p, h.p, fig.yaw); }
    const h = draw.handOf(look, fig, -1);
    return h && bagInHand(bag, h, fig.yaw, park);
  }
  /** Walking on: the bag in the hand, on the back, on the shoulder, or rolling behind (fig: the figure as it is drawn). */
  function carryBag(w, fig, amt = w.amt, idle = 0) {
    const bag = bagFor(w), k = sizeOf(w.seat);
    return drawn(bag, heldBag(w.seat, bag, fig, idle) ?? bagCarry(bag, fig, amt, k, seedOf(w.seat), idle));
  }
  const mixA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k; // (an angle, the short way round)
  /**
   * At the row, t seconds in (Mond 2026-11-25: "the arms do not lift with the bag: make the stowing look real"): what
   * they do with their body (stow.js: the turn, the arms, the lean, the squat, the step into the row, sitting down)
   * and where the bag is: in their hands all the way (placed from the same arm angles the shader draws), then shoved
   * into the bin or under the seat in front. Returns { at: { x, z, yaw }, st (stow.js stowFrame), bag (to draw, or null) }.
   */
  function stowBody(w, end, t, hasBag) {
    const seat = sitAt(w.seat), row = parseInt(w.seat, 10), side = Math.sign(seat?.x ?? 1), seed = seedOf(w.seat);
    const bag = hasBag ? bagFor(w) : null, k = sizeOf(w.seat);
    const joints = draw?.joints?.(lookOf(w.seat, { standing: true })) ?? null;
    const gait = GAITS[gaitOf(seed)];
    const arm0 = gait.head > 0.3 ? [-0.3, -1.8] : gait.one > 0.5 ? [0.12, -2.45] : !hasBag ? [0, -0.12] : dragsTrolley(seed) ? [0.26, -0.05] : [0, -0.08]; // (the right arm as they walked: pax-life.js poses)
    const st = stowFrame(bag, joints, t, { k, stoop: gait.stoop + 0.03 * ((seed * 6.7) % 1), arm0 });
    // where they stand: in the aisle facing the seat side; with a small bag, a step into their row, facing the nose; then down into the seat
    const yaw0 = Math.atan2(side, 0), yawEnd = yaw0 > 0 ? Math.PI : -Math.PI;
    let yaw = st.yawK <= 1 ? mixA(end.yaw, yaw0, st.yawK) : yaw0 + (yawEnd - yaw0) * (st.yawK - 1);
    let x = end.x, z = end.z;
    if (seat) {
      x += (seat.x - end.x) * st.stepK; z += (seat.z - ROW_IN - end.z) * st.stepK;
      const go = smooth01(st.sitK / 0.7);
      x += (seat.x - x) * go; z += (seat.z - z) * go; yaw += (yawEnd - yaw) * go;
    }
    return { at: { x, z, yaw }, st, bag, k, seed, joints, seat, row, side };
  }
  function stowAt(w, end, t, hasBag) {
    const { at, st, bag, k, seed, joints, seat, row, side } = stowBody(w, end, t, hasBag), { x, z, yaw } = at;
    if (!bag) return { at, st, bag: null };
    // the bin's door: the left hand is up at it when it opens, and again when it shuts
    const key = `bin:${row}:${side}`, parts = cabin.parts, bin = draw?.binPoint?.(row, side), was = binsDriven.get(w.seat);
    if (st.mode !== 'under') {
      if (parts && st.binOpen && !st.binShut && !was && parts.u(key) < 0.05) { parts.drive(key, 1); binsDriven.set(w.seat, 'open'); }
      if (parts && st.binShut && was === 'open') { parts.drive(key, 0); binsDriven.set(w.seat, 'shut'); }
    }
    const to = st.mode === 'under' ? (seat ? [seat.x, 0.03, seat.z - UNDER_SEAT] : null) : bin;
    if (!st.bag || !to) return { at, st, bag: null }; // (in the bin, the door shut on it)
    // the bag is placed once the figure is (fig: as it is drawn), from the hands the shader draws for it
    return { at, st, bag: (fig) => {
      const carry = stowCarry(w, bag, fig, t, end) ?? bagCarry(bag, at, 0, k, seed);
      if (st.bag.free) { // (no arms to hold it: the plain look: it goes up by itself)
        const u = Math.max(0, Math.min(1, (t - 0.5) / 1.9));
        return u >= 1 && st.mode !== 'under' ? null : drawn(bag, bagStow(bag, carry, to, u), st.bag.handle);
      }
      // in the hands: from their own frame to the cabin; taken up from where it was carried, shoved to where it ends up
      const c = Math.cos(yaw), s = Math.sin(yaw), o = st.bag.o, toCabin = (v) => [x + v[0] * c + v[2] * s, v[1], z - v[0] * s + v[2] * c];
      let p = { ...toCabin(o).reduce((a, v, i) => ({ ...a, ['xyz'[i]]: v }), {}), yaw: yaw + st.bag.yaw, pitch: st.bag.pitch };
      const blend = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u, yaw: mixA(a.yaw, b.yaw, u), pitch: (a.pitch ?? 0) + ((b.pitch ?? 0) - (a.pitch ?? 0)) * u, roll: (a.roll ?? 0) + ((b.roll ?? 0) - (a.roll ?? 0)) * u, ext: a.ext });
      if (st.hold < 1) p = blend(carry, p, st.hold);
      // (stow.js worked the hands out with its own sums; the hands drawn are the shader's, pax-life.js: the bag is moved
      // onto them: the right hand on the point it holds now, sliding from the handle to the bag's side as both take it)
      const look = lookOf(w.seat, fig), hR = draw?.handOf?.(look, fig, -1);
      if (hR && st.hold > 0) {
        const s0 = bag.scale, g = GRIP[bag.kind] ?? GRIP.case, two = st.mode === 'two', x0 = g.half + 0.03 / s0;
        const sideAt = (sx) => (g.yaw ? [0, g.mid[1], sx * x0] : [sx * x0, g.mid[1], g.mid[2]]);
        const from = HANDLE[bag.kind] ?? IN_HAND[bag.kind] ?? [0, 0, 0], fin = two ? sideAt(-1) : IN_HAND[bag.kind] ?? from;
        const gR = from.map((v, i) => v + (fin[i] - v) * st.hold), at0 = bagPointOf({ ...p, scale: s0 }, gR);
        let res = [hR.p[0] - at0[0], hR.p[1] - at0[1], hR.p[2] - at0[2]];
        const hL = two ? draw.handOf(look, fig, 1) : null;
        if (hL) { // (both hands on it: halfway between where each is off)
          const aL = bagPointOf({ ...p, scale: s0 }, sideAt(1)), rL = [hL.p[0] - aL[0], hL.p[1] - aL[1], hL.p[2] - aL[2]];
          const both = smooth01((st.hold - 0.9) / 0.1); // (stow.js: the left hand reaches the bag last)
          res = res.map((v, i) => v + ((v + rL[i]) / 2 - v) * both);
        }
        const wgt = bag.kind === 'trolley' || bag.kind === 'backpack' || bag.kind === 'shoulder' ? st.hold : 1; // (those were not in the hand before: the hands reach them)
        p = { ...p, x: p.x + res[0] * wgt, y: p.y + res[1] * wgt, z: p.z + res[2] * wgt };
      }
      if (st.shove > 0) {
        const fin = bagStow(bag, { ...p, yaw: yaw + (bag.kind === 'case' ? Math.PI / 2 : 0) }, to, 1);
        p = blend(p, { ...fin, yaw: p.yaw, roll: 0 }, st.shove);
      }
      const out = drawn(bag, p, st.bag.handle);
      out.stHold = st.hold;
      return out;
    } };
  }
  /**
   * The bag at the row before the hands take it (stow.js hold): still in the hand it was carried in (the arm moving as
   * stow.js moves it), on the shoulder, on the back; a trolley: by its handle as they turn to the bin, then let go,
   * its handle pushed down, standing up on its own wheels until both hands take it.
   */
  function stowCarry(w, bag, fig, t, end) {
    if (bag.kind !== 'trolley') return heldBag(w.seat, bag, fig, 1);
    const T = 0.35; // (stow.js TWO.handle: the handle down, the hand off it)
    if (t < T) return heldBag(w.seat, bag, fig, smooth01(t / T)); // (turned to stand beside them as they turn)
    const b0 = stowBody(w, end, T, true), p0 = heldBag(w.seat, bag, { ...fig, x: b0.at.x, z: b0.at.z, yaw: b0.at.yaw, stow: b0.st }, 1);
    if (!p0) return null;
    const u = smooth01((t - T) / 0.25); // (let go: up straight on its wheels, about its axle)
    return { ...p0, pitch: p0.pitch * (1 - u), roll: (p0.roll ?? 0) * (1 - u), ext: undefined };
  }
  /**
   * A bag put away stays put (Mond 2026-11-25: "why does the bag vanish once it is stowed?"): for the rest of the flight
   * it lies in the bin over its owner's seat (seen when the bin is opened) or on the floor under the seat in front. The
   * three of a row's side share one bin, side by side along it.
   */
  function restingBag(seat) {
    const s0 = sitAt(seat), row = parseInt(seat, 10), side = Math.sign(s0?.x ?? 1);
    if (!s0 || !Number.isFinite(row)) return null;
    const bag = bagFor({ seat });
    if (bag.under) {
      const to = [s0.x, 0.03, s0.z - UNDER_SEAT];
      return settle(drawn(bag, bagStow(bag, { x: to[0], y: to[1], z: to[2], yaw: Math.PI, pitch: 0 }, to, 1), false), 0.005);
    }
    const mid = draw?.binPoint?.(row, side);
    if (!mid) return null;
    const i = 'ABCDEF'.indexOf(String(seat).slice(-1)) % 3; // (window, middle, aisle: back to front along the bin)
    const to = [mid[0] + side * 0.16, mid[1] + 0.03, mid[2] + (i - 1) * 0.22]; // (pushed in off the lip, toward the back of the bin)
    const yaw = Math.atan2(side, 0) + (bag.kind === 'case' ? Math.PI / 2 : 0);
    return settle(drawn(bag, bagStow(bag, { x: to[0], y: to[1], z: to[2], yaw, pitch: 0 }, to, 1), false), mid[1] - 0.14 + 0.04); // (binPoint is 0.14 over the bin's base; its floor panel on top of that)
  }
  // each kind's own box (its geometry, in its own frame; the case is the aisle-bag model), to set a bag down ON a floor
  let bagBoxes = null;
  const boxOf = (kind) => (bagBoxes ??= {
    ...Object.fromEntries(Object.entries(bagGeometries()).map(([k, g]) => { g.computeBoundingBox(); return [k, g.boundingBox]; })),
    case: new THREE.Box3(new THREE.Vector3(-0.181, 0, -0.101), new THREE.Vector3(0.181, 0.28, 0.115)),
  })[kind];
  const _bm = new THREE.Matrix4();
  /** The same bag, moved up or down so its lowest point is on floorY (a bin's floor, the cabin floor). */
  function settle(b, floorY) {
    const box = boxOf(b.kind);
    if (!box) return b;
    const low = box.clone().applyMatrix4(matrixAt(b.x, b.y, b.z, b.yaw, b.pitch ?? 0, b.scale ?? 1, _bm)).min.y;
    return { ...b, y: b.y + floorY - low };
  }
  /** Every bag already put away: the seated passengers' (not the oversized one: the crew deal with that). */
  function restingBags(figs, bigBag) {
    const out = [];
    for (const [key, fig] of figs) {
      if (fig.standing || key === bigBag || !/^\d+[A-F]$/.test(key)) continue; // (seated passengers only, by their own seat)
      const b = restingBag(key);
      if (b) out.push(b);
    }
    return out;
  }
  /** The snapshot's figures, with boarding on top: not in yet (gone), walking on (standing, their own way). */
  function withBoarding(f, figs) {
    const b = boardStep(f);
    carried = [];
    blockers = new Map();
    if (!b) binsDriven.clear();
    const bigBag = f?.world?.boarding?.bag?.seat ?? null;
    const now = clock();
    moving = false;
    if (b) {
      const sim = b.sim, td = b.target, k = sim.alpha(td), lerp = (p, q) => p + (q - p) * k;
      // each person is drawn by the last of their walks to have begun (walking on, then stepping aside, then to a seat)
      const chain = new Map();
      for (const a of [...sim.walkers, ...sim.movers]) { if (!chain.has(a.key)) chain.set(a.key, []); chain.get(a.key).push(a); }
      for (const [key, list] of chain) {
        if (!figs.has(key)) continue;
        const begun = list.filter((a) => (a.type === 'walk' ? a.tIn != null && td >= a.tIn - DT : a.tUp != null && td >= a.tUp - 1e-9)); // (in through the gate lounge door: one step early, at the far end of the bridge)
        const a = begun.at(-1);
        const firstMove = list.find((x) => x.type === 'move');
        if (!a) { // nobody of theirs on the move yet: not in yet, or still in the seat they will be shown out of
          if (list[0].type === 'walk') figs.delete(key);
          else if (firstMove?.fromSeat) figs.set(key, sitAt(firstMove.fromSeat));
          continue;
        }
        if (a.type === 'walk') {
          if (a.seated && a.tSeated != null) satAt.set(key, f.phase.startsAt + a.tSeated);
          if (a.seated) { const next = list.find((x) => x.type === 'move' && !begun.includes(x)); if (next?.fromSeat) figs.set(key, sitAt(next.fromSeat)); continue; }
          drawWalker(a, figs, lerp, bigBag, td);
          continue;
        }
        if (a.sit && a.tSit != null) satAt.set(key, f.phase.startsAt + a.tSit + SIT_T); // (shown to another seat: settles in there)
        const fig = moverPose(a, td, lerp);
        if (fig) { figs.set(key, fig); moving = true; }
      }
      // who is in the way: the mix-up's second passenger standing in the aisle, with people behind them who need to get past
      const lt = f.world.boarding.mixup, late = lt ? sim.byKey.get(`stand:${lt.seat}`) : null;
      if (late && !late.done && late.s >= late.len - 1e-6) { const behind = sim.behind(late.path.at(-1)[1]); if (behind.length) blockers.set(late.key, behind); }
      const bag = f.world.boarding.bag, bp = bag?.since != null && bag.takenAt == null && bag.state === 'aisle' ? bagAt(bag.seat) : null;
      if (bp) { const behind = sim.behind(bp.z); if (behind.length) blockers.set('bag', behind); }
      held = sim.held;
      return figs;
    }
    held = false;
    // shown to another seat (the mix-up, the exit row) outside boarding: they get up, walk the aisle and sit down there,
    // from when the room says they were moved (Mond 2026-11-24: they used to vanish and appear in the new seat)
    const m = f?.world?.boarding?.mixup;
    const key = m ? `stand:${m.seat}` : null;
    const mover = (key, from, to, t0) => {
      const fig = moverAt(key, from, to, now - t0);
      if (fig) { figs.set(key, fig); moving = true; } // (update() draws every frame while anyone is on their way)
    };
    if (key && m.resolved && m.movedAt != null && m.to) {
      const X = m.seat;
      if (m.wrong === `stand:${X}`) mover(key, { stand: X }, m.to, m.movedAt);
      else {
        mover(X, { sit: X }, m.to, m.movedAt); // the one in the wrong seat gets up and goes...
        mover(key, { stand: X }, X, m.movedAt + SIT_T + 1.2); // ...then the other one, waiting in the aisle, sits down
        if (now - m.movedAt < SIT_T + 1.2) { const a = standAt(X); if (a) figs.set(key, { x: a.x, z: a.z, yaw: Math.atan2(Math.sign(sitAt(X)?.x ?? 1), 0), y: 0, walk: { u: 0, amt: 0, sit: 0, seed: seedOf(key) }, standing: true, walking: true, seat: null }); }
      }
    }
    for (const e of f?.world?.boarding?.exitRow ?? []) if (e.moved && e.to && e.movedAt != null) mover(e.seat, { sit: e.seat }, e.to, e.movedAt);
    const fire = f?.world?.fire, fn = fire?.movedTo && fire.movedAt != null ? fireNeighbour(fire.seat) : null;
    if (fn && figs.has(fn)) mover(fn, { sit: fn }, fire.movedTo, fire.movedAt); // (away from the fire, Mond 2026-11-24)
    return figs;
  }
  /** Someone walking on (aisle.js walker), between the last two steps: on their way, at their row with their bag, or standing where they stopped. */
  function drawWalker(w, figs, lerp, bigBag, td) {
    const s = lerp(w.sPrev, w.s), amt = lerp(w.amtPrev, w.amt), c = lerp(w.cPrev, w.c), idle = lerp(w.idlePrev, w.idle);
    const moving = s < w.len - 1e-6;
    // (the cycle runs on aisle.js's distance at the length of step they take: a short step setting off, no sliding feet;
    // t: the flight clock their pose runs on; idle: waiting in the queue, pax-life.js)
    const seed = seedOf(w.key), walk = { u: cycleAt(c, seed), amt, sit: 0, seed, t: td, idle };
    if (w.hold) { // the mix-up's second passenger: no bag of their own drawn; standing where they found their seat taken
      if (moving || amt > 0.02) { const at = along(w.path, s); figs.set(w.key, { x: at.x, z: at.z, yaw: at.yaw, y: 0, walk, standing: true, walking: true, seat: null }); }
      return; // (stopped: as the snapshot has them, standing in the aisle)
    }
    walk.bag = w.seat !== bigBag && moving; // (in their hand: pax-life.js holds that arm)
    let at, stow = null, bag = null, r = null;
    if (moving) at = along(w.path, s);
    else { // at their row: the bag put away (stow.js), then down into the seat
      const ts = w.stow - lerp(w.leftPrev, w.left);
      r = stowAt(w, along(w.path, w.len), ts, w.seat !== bigBag);
      at = r.at; stow = r.st;
      walk.bag = w.seat !== bigBag && r.st.mode !== 'none' && ts < 1; // (the arms still the walk's for a moment as stow.js takes them over: the bag's hand stays its own)
      walk.sit = smooth01((r.st.sitK - 0.25) / 0.75);
      const step = Math.sin(Math.PI * Math.min(1, r.st.stepK)); // (the step into the row: the legs walk it)
      if (step > 0) { walk.amt = Math.max(walk.amt, 0.7 * step); walk.u = cycleAt(c + 0.5 * r.st.stepK, seed); }
    }
    const fig = { x: at.x, z: at.z, yaw: at.yaw, y: 0, walk, stow, standing: true, walking: true, seat: null };
    figs.set(w.key, fig);
    // the bag from the figure as it is drawn: its hands (Mond 2026-11-25)
    if (moving) { if (w.seat !== bigBag) bag = carryBag(w, fig, amt, idle); }
    else bag = typeof r.bag === 'function' ? r.bag(fig) : r.bag;
    if (bag) { bag.owner = w.key; bag.ph = stow ? 'stow' : idle > 0.5 || amt < 0.05 ? 'wait' : bag.kind === 'trolley' ? 'drag' : 'walk'; bag.st = stow; carried.push(bag); } // (owner, ph: for the grip check)
    else if (!moving && w.seat !== bigBag) { const r = restingBag(w.seat); if (r) carried.push(r); } // (put away, they are still sitting down)
  }
  /** Someone shown elsewhere (aisle.js mover) at boarding second td: getting up, on their way, sitting down, or standing where they went. */
  function moverPose(m, td, lerp) {
    const seed = seedOf(m.key);
    const side = (seat) => Math.atan2(Math.sign(seat?.x ?? 1), 0); // (facing the seat, from the aisle)
    const seatYaw = (seat) => { const y0 = side(seat); return y0 + ((y0 > 0 ? Math.PI : -Math.PI) - y0); };
    const end = m.path.at(-1);
    if (m.tSit != null && td >= m.tSit) {
      if (!m.sit) return { x: end[0], z: end[1], yaw: Math.PI, y: 0, standing: true, seat: null }; // (stepped aside: standing in that row, facing the nose)
      const seatTo = sitAt(m.toSeat), k = (td - m.tSit) / SIT_T;
      if (k >= 1 || !seatTo) return null;
      const go = smooth01(k / 0.7), y0 = side(seatTo);
      return { x: end[0] + (seatTo.x - end[0]) * go, z: end[1] + (seatTo.z - end[1]) * go, yaw: y0 + (seatYaw(seatTo) - y0) * go, y: 0,
        walk: { u: cycleAt(m.len, seed), amt: 0, sit: smooth01((k - 0.25) / 0.75), seed }, standing: true, walking: true, seat: null };
    }
    if (m.tWalk != null && td >= m.tWalk - 1e-9) {
      const s = Math.min(m.len, lerp(m.sPrev, m.s)), at = along(m.path, s);
      return { x: at.x, z: at.z, yaw: at.yaw, y: 0, walk: { u: cycleAt(s, seed), amt: Math.min(lerp(m.amtPrev, m.amt), smooth01(Math.min(s, m.len - s) / 0.3) + 0.15), sit: 0, seed }, standing: true, walking: true, seat: null };
    }
    const seatFrom = sitAt(m.fromSeat), s0 = { x: m.path[0][0], z: m.path[0][1] };
    if (!seatFrom) return null;
    const u = Math.min(SIT_T - 1e-3, td - m.tUp), kk = 1 - u / SIT_T, go = smooth01(kk / 0.7), y0 = side(seatFrom); // (getting up: sitting down played backwards)
    return { x: s0.x + (seatFrom.x - s0.x) * go, z: s0.z + (seatFrom.z - s0.z) * go, yaw: y0 + (seatYaw(seatFrom) - y0) * go, y: 0,
      walk: { u: 0, amt: 0, sit: smooth01((kk - 0.25) / 0.75), seed }, standing: true, walking: true, seat: null };
  }
  const sigOfBoard = () => [...figures].map(([k, f]) => `${k}${f.walking ? 'w' : f.standing ? 's' : ''}`).join(',') + `|${[...blockers.keys()]}`;

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();

  function labelMaterial(words, bg, ink = '#1d232a') {
    const key = `${words}|${bg}|${ink}`;
    if (labelMats.has(key)) return labelMats.get(key);
    const cv = document.createElement('canvas');
    cv.width = 320; cv.height = 72;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.roundRect(3, 3, 314, 66, 18); ctx.fill();
    text(ctx, words, 160, 37, { size: 34, color: ink, max: 296 });
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, depthWrite: false, toneMapped: false });
    labelMats.set(key, mat);
    return mat;
  }

  /** A speech bubble with the words wrapped, as a sprite (its own texture: answers are all different). */
  function bubbleSprite(words) {
    const cv = document.createElement('canvas');
    const W = 512, pad = 26, size = 30, lh = 38;
    cv.width = W;
    const ctx = cv.getContext('2d');
    ctx.font = `600 ${size}px system-ui, "Segoe UI", sans-serif`;
    const lines = [];
    let line = '';
    // Break at the spaces first: in Thai a space ends a phrase, so a line then holds whole phrases.
    // A phrase too long for a line is broken between its words (Thai has no spaces there: the browser knows where they end).
    const fits = (s) => ctx.measureText(s).width <= W - pad * 2;
    const seg = /[\u0e00-\u0e7f]/.test(words) && typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
    const put = (p) => {
      if (fits(line + p) || !line.trim()) { line += p; return; }
      lines.push(line.trim());
      line = p.trimStart();
    };
    for (const phrase of words.split(/(?=\s)/)) {
      if (fits(line + phrase) || (fits(phrase.trim()) && line.trim())) { put(phrase); continue; }
      for (const word of seg ? [...seg.segment(phrase)].map((x) => x.segment) : [phrase]) put(word);
    }
    if (line.trim()) lines.push(line.trim());
    cv.height = pad * 2 + lines.length * lh + 22;
    ctx.font = `600 ${size}px system-ui, "Segoe UI", sans-serif`;
    const h = cv.height - 22;
    ctx.fillStyle = '#fffdf7';
    ctx.strokeStyle = '#15131c';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(3, 3, W - 6, h - 3, 26); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W / 2 - 18, h - 2); ctx.lineTo(W / 2, cv.height - 3); ctx.lineTo(W / 2 + 18, h - 2); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W / 2 - 18, h); ctx.lineTo(W / 2, cv.height - 3); ctx.lineTo(W / 2 + 18, h); ctx.stroke();
    ctx.fillStyle = '#1d232a';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lines.forEach((l, i) => ctx.fillText(l, W / 2, pad + lh * (i + 0.5)));
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    // drawn over everything: a long answer is tall, and by the window it would go up behind the overhead bin
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, depthTest: false, toneMapped: false }));
    const wm = 0.62;
    sprite.scale.set(wm, (wm * cv.height) / W, 1);
    sprite.renderOrder = 20;
    return sprite;
  }

  function syncBubbles(list) { // [{ seat, line }]
    const want = new Map(list.map((b) => [b.seat, L(b.line)]));
    for (const [seat, b] of bubbles) {
      if (want.get(seat) === b.sig && figures.has(seat)) continue;
      if (b.local && !want.has(seat) && performance.now() - b.since < b.ms + 800) continue; // (mine, still being said)
      b.sprite.removeFromParent(); b.sprite.material.map.dispose(); b.sprite.material.dispose();
      bubbles.delete(seat);
    }
    for (const [seat, words] of want) {
      if (bubbles.has(seat)) continue;
      const fig = figures.get(seat);
      if (!fig) continue;
      const sprite = bubbleSprite(words);
      sprite.position.set(fig.x, (fig.standing ? PAX.stand : PAX.sit).labelY + 0.12 + sprite.scale.y / 2, fig.z);
      cabin.root.add(sprite);
      sayAloud(children.has(seat) ? 'kid' : CAST[castIndex(seat)].voice, words, cabin.root,
        new THREE.Vector3(fig.x, (fig.standing ? PAX.stand : PAX.sit).headY, fig.z)); // (heard from their head)
      // a short answer is said quickly, a long one takes a while (the mouth moves that long)
      bubbles.set(seat, { sprite, sig: words, since: performance.now(), fig, ms: Math.min(4200, Math.max(900, 500 + [...words].length * 75)) });
    }
  }

  /** Words a passenger says on this screen only (handing me their pass), as a bubble and out loud. */
  function sayLocal(seat, line) {
    const fig = figures.get(seat);
    if (!line || !fig) return;
    const old = bubbles.get(seat);
    if (old) { old.sprite.removeFromParent(); old.sprite.material.map.dispose(); old.sprite.material.dispose(); bubbles.delete(seat); }
    const words = L(line), sprite = bubbleSprite(words);
    sprite.position.set(fig.x, (fig.standing ? PAX.stand : PAX.sit).labelY + 0.12 + sprite.scale.y / 2, fig.z);
    cabin.root.add(sprite);
    sayAloud(children.has(seat) ? 'kid' : CAST[castIndex(seat)].voice, words, cabin.root, new THREE.Vector3(fig.x, (fig.standing ? PAX.stand : PAX.sit).headY, fig.z));
    bubbles.set(seat, { sprite, sig: words, since: performance.now(), fig, ms: Math.min(4200, Math.max(900, 500 + [...words].length * 75)), local: true });
  }

  // ---- handing over the boarding pass (Mond 2026-12-02: "the passenger really holds it out to show you, and reacts";
  // "like a simulation of the real thing"). One at a time, like people do: the one I come up to (the nearest, an arm
  // or two away) turns to me if they stand, holds their pass out to me in their hand and says so. I take it out of
  // their hand (hands.js: then their arm goes down, it is in mine), hold it up and read it: the seat on it shows and
  // they say it (session.js); I let go and it is back in their hand. A PC click reads it as before (their arm still out).
  let passes = []; // the mix-up's passes now: [{ id, body, side, key, fig, read, seat, rest }]
  const offerAmt = new Map(), offered = new Set();
  const OFFER = { near: 2.0, rate: 3, arms: [0.05, -0.12, -1.2, -0.42], turn: 1.3 }; // arms: stow.js order (right shoulder, elbow, left shoulder, elbow)
  const _e = new THREE.Vector3(), _h = new THREE.Vector3(), _w = new THREE.Vector3();
  function offerFrame(eyesW, dt, busy) {
    const eyes = cabin.root.worldToLocal(_e.copy(eyesW));
    let pick = null, best = OFFER.near;
    for (const p of passes) p.fig = figures.get(p.key) ?? p.fig; // (where they are now: they walk off to their seat)
    for (const p of passes) {
      if (p.read || p.fig.walking) continue;
      const d = Math.hypot(eyes.x - p.fig.x, eyes.z - p.fig.z);
      if (d < best) { best = d; pick = p; }
    }
    let give = null;
    for (const p of passes) {
      const ex = extras.get(p.id), body = specials.get(p.body), held = busy.has(p.id);
      const want = p === pick && !held ? 1 : 0, a0 = offerAmt.get(p.id) ?? 0;
      const a = Math.abs(want - a0) < 0.002 ? want : a0 + (want - a0) * Math.min(1, dt * OFFER.rate);
      offerAmt.set(p.id, a);
      if (want && !offered.has(p.id)) { offered.add(p.id); sayLocal(p.key, passLine(p.key, 'offer')); }
      if (!ex) continue;
      const paper = ex.mesh;
      paper.material.color.copy(p.read ? _GREEN : paper.userData.paper ?? paper.material.color);
      paper.userData.print?.(p.seat ? { ...printed, seat: p.seat, name: paxName(p.key) } : null);
      if (!body || !draw || p.fig.walking || (a < 0.001 && a0 < 0.001)) continue; // (nothing held out: their body is where the room put it)
      const k = a * a * (3 - 2 * a);
      let hand = null;
      if (p.fig.standing) {
        let d = Math.atan2(eyes.x - p.fig.x, eyes.z - p.fig.z) - SEAT_YAW;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        const yaw = SEAT_YAW + Math.max(-OFFER.turn, Math.min(OFFER.turn, d)) * k; // (they turn to me)
        hand = draw.poseStanding(body.mesh, lookOf(p.key, p.fig), p.fig, yaw, k > 0.001 ? { ka: k, lean: 0, squat: 0, inward: 0, arms: OFFER.arms } : null);
        if (hand) hand = cabin.root.worldToLocal(hand);
      } else {
        const s = Math.sign(p.fig.x) || 1; // (the arm on the aisle side: the seated models face the nose, their left is -X)
        if (k > 0.001) { body.mesh.getWorldPosition(_w); give = [_w.x, _w.z, s, k]; }
        const h = draw.seatedGiveHand(body.mesh, lookOf(p.key, p.fig), s, k);
        hand = h && cabin.root.worldToLocal(h).lerp(_h.set(p.rest.x, p.rest.y, p.rest.z), 1 - k); // (at rest: where it was always held up)
      }
      if (!hand || held) continue;
      paper.position.set(hand.x, hand.y + 0.03, hand.z);
      if (k > 0.001) paper.rotation.set(-0.35 * k, Math.atan2(eyes.x - hand.x, eyes.z - hand.z), 0); // (its face to me, tipped back a little)
      paper.updateMatrixWorld();
    }
    if (give) PAX_U.paxGive.value.set(...give); else PAX_U.paxGive.value.w = 0;
  }
  const _GREEN = new THREE.Color('#bfe3c8');
  // what is printed on a pass: the flight of the day (world.story), and a name for whoever holds it (by who they are)
  const IATA = { Bangkok: 'BKK', 'Chiang Mai': 'CNX', Phuket: 'HKT', Krabi: 'KBV', 'Udon Thani': 'UTH' };
  const NAMES = { m: ['MR KITTIPONG S', 'MR ANAN T', 'MR THANAKORN B'], f: ['MS NARIN P', 'MS KANYA S', 'MS PIMCHANOK R', 'MS SUDARAT K'], elder: ['MR PRASERT W', 'MR SOMBAT K'], kid: ['MSTR TONKLA S'] };
  const paxName = (key) => { // (a name that fits who they are: the voice they speak in, talk.js CAST)
    const list = NAMES[children.has(key) ? 'kid' : CAST[castIndex(key)].voice] ?? NAMES.m;
    return list[[...String(key)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % list.length];
  };
  let printed = { flight: 'FA 765', from: 'BKK', to: 'CNX', gate: '4', time: '09:40' };

  const figColor = (key) => SHIRTS[hash(key) % SHIRTS.length];

  function bodyMesh(key, fig) {
    if (draw) return draw.bodyMesh(lookOf(key, fig), fig);
    const h = fig.standing ? PAX.stand : PAX.sit;
    const m = new THREE.Mesh(bodyGeo, new THREE.MeshLambertMaterial({ color: figColor(key) }));
    m.position.set(fig.x, h.bodyY, fig.z);
    m.scale.set(1, h.bodyH, 1);
    return m;
  }

  /** Make the set of live interactables (or plain meshes) under ids match `want`: id -> { make(), sig }. */
  function syncSet(have, want, kind) {
    for (const [id, x] of have) {
      if (want.has(id) && want.get(id).sig === x.sig) continue;
      cabin.removeItem(id);
      x.mesh.material.dispose?.();
      have.delete(id);
    }
    for (const [id, w] of want) {
      if (have.has(id)) continue;
      const mesh = w.make();
      cabin.addItem(id, w.kind ?? kind, w.target, mesh);
      have.set(id, { mesh, sig: w.sig, key: w.key });
    }
  }

  function syncLabels(want) { // figure key -> [words, bg, ink?]
    const sigOf = (key, w) => { const f = figures.get(key); return f ? `${w.join('|')}@${f.x},${f.z},${f.standing}` : null; };
    for (const [key, l] of labels) {
      const w = want.get(key);
      if (w && sigOf(key, w) === l.sig) continue;
      l.sprite.removeFromParent();
      labels.delete(key);
    }
    for (const [key, w] of want) {
      if (labels.has(key)) continue;
      const fig = figures.get(key);
      if (!fig) continue;
      const sprite = new THREE.Sprite(labelMaterial(...w));
      sprite.scale.set(0.34, 0.077, 1);
      sprite.position.set(fig.x, (fig.standing ? PAX.stand : PAX.sit).labelY, fig.z);
      sprite.renderOrder = 2;
      cabin.root.add(sprite);
      labels.set(key, { sprite, sig: sigOf(key, w), words: w[0] });
    }
  }

  function syncLights(seats) {
    for (const [seat, m] of lights) if (!seats.has(seat)) { m.removeFromParent(); lights.delete(seat); }
    for (const seat of seats) {
      if (lights.has(seat)) continue;
      const fig = [...figures.values()].find((f) => f.seat === seat) ?? sitAt(seat);
      let m;
      if (draw) m = draw.callLight(fig); // a call light under the bin line, over their seat
      else {
        m = new THREE.Mesh(lightGeo, lightMat);
        m.position.set(fig.x, PAX.sit.headY + 0.22, fig.z);
      }
      cabin.root.add(m);
      lights.set(seat, m);
    }
  }

  function syncBag(b) {
    const want = b && b.state !== 'gone' ? b : null;
    if (!want) { if (bag) { cabin.removeItem('bag'); bag.mesh.removeFromParent(); bag = null; } return; }
    if (!bag) {
      const p = bagAt(want.seat);
      if (!p) return;
      if (draw) {
        const made = draw.bagMesh(bigCaseTint(want.seat)); // the big case, its tag on its side handle (Mond 2026-11-25)
        made.mesh.position.set(p.x, made.half ?? p.y, p.z);
        bag = { mesh: made.mesh, tag: made.tag, interactive: false };
      } else {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(BAG.w, BAG.h, BAG.d), new THREE.MeshLambertMaterial({ color: '#7a4f2e' }));
        mesh.position.set(p.x, p.y, p.z);
        const tag = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.02), tagMat);
        tag.position.set(0, BAG.h / 2 + 0.04, BAG.d / 2 - 0.02);
        mesh.add(tag);
        bag = { mesh, tag, interactive: false };
      }
      cabin.root.add(bag.mesh);
    }
    const interactive = want.state === 'aisle' || want.state === 'tagged';
    if (interactive && !bag.interactive) cabin.addItem('bag', 'bag', null, bag.mesh);
    if (!interactive && bag.interactive) { cabin.items.delete('bag'); bag.mesh.material.emissive.setRGB(0, 0, 0); }
    bag.interactive = interactive;
    bag.tag.visible = want.state === 'tagged';
    bag.mesh.visible = !(want.state === 'tagged' && localHold === 'bag'); // I am carrying it
  }

  // turbulence: the passengers whose belts are still open, and how far into it we are (cabin/jolts.js)
  const flyE = new THREE.Euler(), flyQ = new THREE.Quaternion(), HIP = new THREE.Vector3(0, 0.5, 0), flyV = new THREE.Vector3();
  function openBelts() {
    const tw = lastSnap?.flight?.world?.turbulence;
    if (!tw || tw.soon || tw.began == null) return null;
    const seats = new Set(tw.unbelted.filter((u) => !u.fastened).map((u) => u.seat));
    return seats.size ? { seats, e: clock() - tw.began } : null;
  }
  /** A thrown passenger: their figure lifted and tipped about the hips (the seat stays where it is). */
  function flung(key, fig, e) {
    const th = thrown(e, (hash(key) % 997) / 997 + 0.13, Math.sign(fig.x) || 1);
    if (th.lift <= 0 && Math.abs(th.pitch) + Math.abs(th.roll) < 1e-3) return fig;
    const yaw = (fig.yaw ?? SEAT_YAW) + th.yaw;
    flyQ.setFromEuler(flyE.set(th.pitch, yaw, th.roll, 'YXZ'));
    flyV.copy(HIP).applyQuaternion(flyQ).sub(HIP); // (about the hips, not the feet)
    return { ...fig, x: fig.x + th.dx - flyV.x, y: (fig.y ?? 0) + th.lift - flyV.y, z: fig.z - flyV.z, yaw, pitch: th.pitch, roll: th.roll };
  }

  // the ground staff who take the oversized bag at door L1 (staff.js, Mond 2026-11-25: "gimme the employee of receiving
  // luggage and walk away"), and the big case: down at the door, then in their hand, placed from where the shader draws
  // that hand (build-models.js handOf), as every carry-on is
  const BIG = { scale: 1 };
  // A venue's jet bridge cut short (layout.js bridgeCut, Mond 2026-11-26): everyone still walks all of it, the same on
  // every screen, but whoever is wholly behind its black end is not drawn (they come out of the dark into the light).
  const cut = () => bridgeCut(cabin.bridge);
  const UNSEEN = 0.45; // m behind the cut: all of a body, and a bag at arm's length, behind the black
  const unseen = (p) => { const c = cut(); return c != null && p.x < c - UNSEEN; };
  let staffCase = null; // { mesh, handle, tag }
  let staffNow = null, staffGrip = null, staffLive = false; // (staffGrip: { ph, pose } while their hand is on it, for grips())
  const staffFig = (s, now) => ({ x: s.fig.x, z: s.fig.z, yaw: s.fig.yaw, y: 0, stow: s.fig.stow, standing: true,
    walk: { u: cycleAt(s.fig.walk.s, STAFF_SEED), amt: s.fig.walk.amt, sit: 0, seed: STAFF_SEED, t: now, idle: s.fig.walk.idle, bag: s.fig.walk.bag } });
  function drawStaff() {
    const b = lastSnap?.flight?.world?.boarding?.bag ?? null, now = clock();
    const s = staffAt(b, now, cut());
    staffNow = s; staffGrip = null;
    let pose = null;
    if (s?.fig) {
      const fig = staffFig(s, now);
      if (unseen(fig)) drawnAt.delete('staff'); else drawnAt.set('staff', draw.add(STAFF_LOOK, fig));
      if (s.held) { const h = draw.handOf(STAFF_LOOK, fig, -1); pose = h && caseInHand(BIG, h, s.caseYaw, s.park); }
    } else drawnAt.delete('staff');
    if (!pose && s?.drop && Number.isFinite(s.t0)) { // down at the door, no hand on it yet: where it is when the hand gets there (it does not jump)
      const tg = s.t0 + STAFF_T.grip, g = staffAt(b, tg, cut()), h = g?.fig && draw.handOf(STAFF_LOOK, staffFig(g, tg), -1);
      pose = h && caseInHand(BIG, h, g.caseYaw, 1);
    }
    if (!pose) { if (staffCase) staffCase.mesh.visible = false; return; }
    if (!staffCase) { staffCase = draw.caseMesh(); cabin.root.add(staffCase.mesh); }
    staffCase.mesh.material.color.set(bigCaseTint(b.seat));
    staffCase.mesh.position.set(pose.x, pose.y, pose.z);
    staffCase.mesh.rotation.set(pose.pitch ?? 0, pose.yaw, pose.roll ?? 0, 'YXZ');
    staffCase.handle.position.y = pose.ext;
    staffCase.mesh.visible = true;
    if (s.held && s.fig) staffGrip = { ph: s.ph, pose };
  }

  /** Everyone not drawn as their own mesh: the instanced bodies (again each frame while people walk on). */
  function drawFigures(hideSeat) {
    const special = new Set([...specials.values()].map((x) => x.key));
    if (draw?.settleBody) for (const x of specials.values()) { const fig = figures.get(x.key), sat = fig && !fig.standing ? satAt.get(x.key) : null; draw.settleBody(x.mesh, sat != null ? Math.max(0, clock() - sat) : null); } // (their own mesh: settling in too)
    const open = openBelts();
    let i = 0, seated = 0, standing = 0;
    drawnAt.clear();
    draw?.begin();
    for (const [key, fig] of figures) {
      if (hideSeat && fig.seat === hideSeat) continue;
      if (fig.standing && unseen(fig)) continue; // (still up the jet bridge, in the dark)
      const h = fig.standing ? PAX.stand : PAX.sit;
      if (fig.standing) standing++; else seated++;
      const hh = hash(key);
      if (i >= CAP) break;
      if (draw) { // a special body is its own mesh
        if (!special.has(key)) {
          const sat = fig.standing ? null : satAt.get(key), f1 = sat != null ? { ...fig, satAge: Math.max(0, clock() - sat) } : fig; // (sat down this boarding: settling in)
          drawnAt.set(key, draw.add(lookOf(key, fig), open?.seats.has(fig.seat) && !fig.standing ? flung(key, f1, open.e) : f1));
        }
        i++; continue;
      }
      // a special body is its own mesh: the instance shrinks to nothing (its head stays)
      sc.set(1, special.has(key) ? 1e-4 : h.bodyH, special.has(key) ? 1e-4 : 1);
      bodies.setMatrixAt(i, m4.compose(v.set(fig.x, h.bodyY, fig.z), q.identity(), sc));
      bodies.setColorAt(i, c.set(SHIRTS[hh % SHIRTS.length]));
      heads.setMatrixAt(i, m4.compose(v.set(fig.x, h.headY, fig.z), q.identity(), sc.set(1, 1, 1)));
      heads.setColorAt(i, c.set(SKIN[hh % SKIN.length]));
      i++;
    }
    if (draw?.caseMesh) drawStaff();
    draw?.end();
    draw?.bags?.([...carried.filter((b) => !unseen(b)), ...restingBags(figures, lastSnap?.flight?.world?.boarding?.bag?.seat ?? null)]);
    bodies.count = heads.count = draw ? 0 : i;
    bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
    info = { drawn: i, seated, standing };
  }

  let lastSnap = null, flying = false;

  const api = {
    /** A new snapshot. hideSeat: a seat whose passenger is drawn by someone else (the fire). */
    apply(snap, { hideSeat = null } = {}) {
      lastSnap = snap;
      const f = snap?.flight ?? null;
      const w = f?.world ?? null;
      lastOpts = { hideSeat };
      figures = withBoarding(f, figuresOf(f));
      boardSig = sigOfBoard();
      children = new Set((w?.boarding?.exitRow ?? []).filter((e) => e.child || e.unfit === 'child').map((e) => e.seat)); // (a child from the door on)
      const runs = new Set((f?.runs ?? []).map((r) => r.id));
      const wantPax = new Map(); // pax:... -> { key, target }
      const wantLabels = new Map();
      const wantExtras = new Map();
      const ring = new Set();
      const b = w?.boarding;

      // the exit row: ask, then the answer over their head; the unfit (or anyone, a mistake) can be moved
      if (runs.has('exit_row')) {
        for (const e of b?.exitRow ?? []) {
          if (e.moved || figures.get(e.seat)?.walking) continue; // (still walking on with their bag: a body of their own would stand still where it was made while the bag went on alone)
          wantPax.set(`pax:${e.seat}`, { key: e.seat, target: e.seat });
          if (e.briefed) wantLabels.set(e.seat, e.unfit ? [t(`unfit_${e.unfit}`), RED, '#fff6ea'] : [t('exitOk'), GREEN, '#fff6ea']);
        }
      }
      // the seat mix-up: two people, two passes
      const m = b?.mixup;
      passes = [];
      const sto = w?.story;
      if (sto) printed = { ...printed, flight: sto.flight ?? printed.flight, from: IATA[sto.from?.en] ?? printed.from, to: IATA[sto.to?.en] ?? printed.to };
      if (m && !m.over && !m.resolved) {
        const X = m.seat;
        const keyOf = (side) => (side === 'sit' ? X : `stand:${X}`);
        for (const side of ['sit', 'stand']) {
          const key = keyOf(side), fig = figures.get(key);
          if (!fig || fig.walking) continue; // (on their way: a body of their own would stand still where it was made)
          wantPax.set(`pax:${side}:${X}`, { key, target: `${side}:${X}` });
          const read = !!m.checked?.[side];
          const p = passAt(fig);
          passes.push({ id: `pass:${side}:${X}`, body: `pax:${side}:${X}`, side, key, fig, read, seat: m.onPass?.[side] ?? null, rest: p });
          wantExtras.set(`pass:${side}:${X}`, {
            kind: 'pass', target: `${side}:${X}`, sig: `${fig.x},${fig.z}`, // (not remade when it is read: it may be in my hand then; offer() greens it)
            make: () => {
              if (draw) return draw.passMesh(p, fig, read);
              const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.012), new THREE.MeshLambertMaterial({ color: read ? '#bfe3c8' : '#f6f2e6' }));
              mesh.position.set(p.x, p.y, p.z);
              return mesh;
            },
          });
        }
        if (m.wrong) {
          const wrongKey = keyOf(m.wrong.split(':')[0]);
          for (const side of ['sit', 'stand']) {
            const key = keyOf(side);
            wantLabels.set(key, key === wrongKey ? [t('wrongSeat'), RED, '#fff6ea'] : [t('rightSeat'), GREEN, '#fff6ea']);
          }
        }
        // the room names who was moved by mistake (older snapshots only said true: then the remembered target is used)
        const upsetWho = typeof m.upset === 'string' ? m.upset : m.upset ? upsetTarget : null;
        if (upsetWho) wantLabels.set(keyOf(upsetWho.split(':')[0]), [t('upset'), AMBER]);
        // standing in the aisle with the queue held up behind them (Mond 2026-11-25): it says so over their head, and
        // that label is where a crew member asks them to step aside (session.js 'aside')
        const sk = keyOf('stand'), sf = figures.get(sk);
        if (blockers.has(sk) && !m.aside && sf && !sf.walking && !wantLabels.has(sk)) { // (their seat sorted out already: the move itself makes way)
          wantLabels.set(sk, [t('blocking'), AMBER]);
          wantExtras.set(`aside:${sk}`, {
            kind: 'aside', target: sk, sig: `${sf.x},${sf.z}`,
            make: () => { const mesh = hitBox(0.4, 0.16, 0.12); mesh.position.set(sf.x, PAX.stand.labelY, sf.z); mesh.userData.faint = true; return mesh; },
          });
        }
      }
      if (!m || m.over || m.resolved) upsetTarget = null;
      syncBag(b?.bag ?? null);
      cabin.handover.visible = b?.bag?.state === 'tagged';

      // drinks: the order over the head of everyone still waiting
      const sv = w?.service;
      if (sv && !sv.over) {
        for (const o of sv.orders) {
          if (o.served) continue;
          wantPax.set(`pax:${o.seat}`, { key: o.seat, target: o.seat });
          wantLabels.set(o.seat, [drinkName(o.drink), DRINK_BG[o.drink] ?? AMBER, o.drink === 'coffee' ? '#fff6ea' : '#1d232a']);
        }
      }
      // call bells: a light while it rings, then what they need
      for (const call of w?.calls ?? []) {
        if (call.state === 'done') continue;
        wantPax.set(`pax:${call.seat}`, { key: call.seat, target: call.seat });
        if (call.state === 'ringing') ring.add(call.seat);
        if (call.state === 'answered' && call.need) wantLabels.set(call.seat, [t(`need_${call.need}`), AMBER]);
      }
      // turbulence: open belts
      for (const u of w?.turbulence?.unbelted ?? []) {
        if (u.fastened) continue;
        const p = beltAt(u.seat);
        if (!p) continue;
        wantExtras.set(`belt:${u.seat}`, {
          kind: 'belt', target: u.seat, sig: 'open',
          make: () => {
            if (draw) return draw.beltMesh(p);
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.3), new THREE.MeshLambertMaterial({ color: AMBER }));
            mesh.position.set(p.x, p.y, p.z);
            mesh.rotation.x = 0.9; // hanging down off the front of the seat
            return mesh;
          },
        });
        if (!wantLabels.has(u.seat)) wantLabels.set(u.seat, [t('beltOpen'), AMBER]);
      }

      // problems a crew member found by talking (talk.js), until they are solved
      for (const k of w?.talk?.known ?? []) if (!k.solved && !wantLabels.has(k.seat)) wantLabels.set(k.seat, [L(k.label), AMBER]);

      // special bodies: interactables in place of the instanced body
      const wantBodies = new Map();
      for (const [id, s] of wantPax) {
        const fig = figures.get(s.key);
        if (!fig) continue;
        wantBodies.set(id, { kind: 'pax', target: s.target, key: s.key, sig: `${fig.x},${fig.z},${fig.standing},${draw ? lookOf(s.key, fig) : ""}`, make: () => bodyMesh(s.key, fig) });
      }
      syncSet(specials, wantBodies, 'pax');
      syncSet(extras, wantExtras, 'extra');
      syncLabels(wantLabels);
      syncLights(ring);
      syncBubbles(w?.talk?.bubbles ?? []);
      // everyone else seated can be talked to: an invisible box round them (it shows as a soft shell when aimed at)
      const specialKeys = new Set([...wantBodies.values()].map((x) => x.key));
      const wantTalk = new Map();
      if (f && snap.phase === 'flight') {
        for (const [key, fig] of figures) {
          if (key.includes(':') || fig.standing || specialKeys.has(key) || (hideSeat && fig.seat === hideSeat)) continue;
          wantTalk.set(`talk:${key}`, {
            kind: 'talk', target: key, sig: `${fig.x},${fig.z}`,
            make: () => { const m = hitBox(0.42, 0.78, 0.46); m.position.set(fig.x, 0.86, fig.z + 0.02); m.userData.faint = true; return m; }, // (faint: a box of colour over a face hides it)
          });
        }
      }
      syncSet(talks, wantTalk, 'talk');

      // everyone else: instanced
      drawFigures(hideSeat);
    },

    /** What I carry (local): a bag I carry is not in the aisle. */
    setHold(h) {
      localHold = h;
      if (lastSnap) syncBag(lastSnap.flight?.world?.boarding?.bag ?? null);
    },

    /** A mix-up move that the room called a mistake (the snapshot says "upset" but not who). */
    markUpset(target) { upsetTarget = target; if (lastSnap) api.apply(lastSnap); },

    /** The flight clock (seconds), for passengers walking on. */
    setClock(fn) { clock = fn; },

    update(dt, time) {
      // boarding: move the ones walking on; when someone comes in or sits, everything is drawn again
      if (lastSnap?.flight?.phase?.id === 'boarding' || board || moving) {
        const f = lastSnap?.flight ?? null;
        figures = withBoarding(f, figuresOf(f));
        if (sigOfBoard() !== boardSig) api.apply(lastSnap, lastOpts);
        else drawFigures(lastOpts.hideSeat);
      } else {
        // turbulence: while an open belt can be thrown (around each jolt, and the slump after it) draw again every frame
        const open = openBelts();
        const busy = open && JOLTS.some(([at]) => open.e >= at - 0.1 && open.e < at + THROW_S + 8);
        const staff = !!staffAt(lastSnap?.flight?.world?.boarding?.bag, clock(), cut()); // (still walking off with the bag as the boarding ends)
        if (busy || flying || staff || staffLive) drawFigures(lastOpts.hideSeat);
        flying = !!busy; staffLive = staff;
      }
      const s = 1 + 0.35 * (0.5 + 0.5 * Math.sin(time * 6));
      for (const l of lights.values()) l.scale.setScalar(s);
    },

    /** Every frame after the hands: the one I come up to holds their boarding pass out to me (eyes: world; busy: ids in a hand). */
    offer(eyes, dt, busy = new Set()) { offerFrame(eyes, dt, busy); },

    /** Passengers answering a crew member right now (their mouths move, they look at you): [{ x, z }]. */
    speakers() {
      const now = performance.now(), out = [];
      for (const b of bubbles.values()) if (now - b.since < b.ms) out.push(b.fig);
      return out;
    },

    /**
     * The grip check (Mond 2026-11-25: "the hands do not really hold the bags"): for each bag carried now, how far the
     * hand the GPU draws (build-models.js handDrawn: the instance's own buffers through the shader's sums) is from the
     * handle on the bag as it is drawn. [{ key, kind, ph: walk | wait | drag | stow, d (metres), what }]; a bag no hand
     * holds at this moment (worn on the back, on its own between the handle going down and the hands taking it, shoved
     * into the bin) is left out.
     */
    paxMesh: (look) => draw?.mesh?.(look) ?? null, // (debug/gpugrip.js)
    grips() {
      const out = [];
      if (!draw?.handDrawn) return out;
      const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      const onSeg = (p, a, b) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]; const u = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2))); return [a[0] + ab[0] * u, a[1] + ab[1] * u, a[2] + ab[2] * u]; };
      for (const b of carried) {
        const at = b.owner ? drawnAt.get(b.owner) : null;
        if (!at) continue;
        if (b.kind === 'backpack') { out.push({ key: b.owner, kind: b.kind, ph: b.ph, d: null, what: 'worn, no hand on it', look: at.look, i: at.i }); continue; }
        const hR = draw.handDrawn(at.look, at.i, -1);
        if (!hR) continue;
        const pull = [0, 0.9 + (b.ext ?? 0), -0.03], s = b.scale, st = b.st;
        const strap = () => onSeg(hR, draw.bagPoint(b, [-0.02, 0.009, 0.108]), draw.bagPoint(b, [-0.05, -0.589, 0.042]));
        let tgt = null, d2 = 0, what = 'right hand on the handle';
        if (b.ph !== 'stow') {
          if (b.kind === 'trolley') tgt = draw.bagPoint(b, pull);
          else if (b.kind === 'shoulder') { tgt = strap(); what = 'right hand on the strap'; }
          else tgt = draw.bagPoint(b, IN_HAND[b.kind]);
        } else {
          if (st.shove > 0.02) continue; // (out of the hands, into the bin)
          const reach = b.kind === 'trolley' || b.kind === 'backpack' || b.kind === 'shoulder';
          if (st.hold <= 0) { // (still as they carried it)
            if (b.kind === 'trolley' && !b.handle) continue; // (the trolley let go, standing on its own)
            if (b.kind === 'shoulder') { tgt = strap(); what = 'right hand on the strap'; }
            else tgt = draw.bagPoint(b, b.kind === 'trolley' ? pull : IN_HAND[b.kind]);
            what += ', before the lift';
          } else if (st.hold < 0.98) { // (the hands taking it: the right one slides from the handle to the bag's side)
            if (reach) continue; // (the hands on their way to it)
            const g = GRIP[b.kind] ?? GRIP.case, x = g.half + 0.03 / s, fin = st.mode === 'two' ? (g.yaw ? [0, g.mid[1], -x] : [-x, g.mid[1], g.mid[2]]) : IN_HAND[b.kind], from = IN_HAND[b.kind];
            tgt = draw.bagPoint(b, from.map((v, i) => v + (fin[i] - v) * st.hold));
            what = 'right hand, taking it';
          } else if (st.mode === 'two') {
            const g = GRIP[b.kind] ?? GRIP.case, hL = draw.handDrawn(at.look, at.i, 1), x = g.half + 0.03 / s;
            // (stow.js: the bag is turned by its yaw in the hands; its sides are along its own x after that)
            const side = (sx) => draw.bagPoint(b, g.yaw ? [0, g.mid[1], sx * x] : [sx * x, g.mid[1], g.mid[2]]);
            const sg = g.yaw && dist(hR, side(1)) < dist(hR, side(-1)) ? 1 : -1;
            tgt = side(sg); d2 = hL ? dist(hL, side(-sg)) : 0;
            what = 'both hands on its sides';
          } else tgt = draw.bagPoint(b, IN_HAND[b.kind]);
        }
        const d = Math.max(dist(hR, tgt), d2);
        out.push({ key: b.owner, kind: b.kind, ph: b.ph, d: +d.toFixed(4), what, mode: st?.mode, hold: st ? +st.hold.toFixed(2) : undefined, look: at.look, i: at.i, hand: hR, tgt, dL: d2 || undefined });
      }
      // the ground staff's hand on the big case's pull handle (staff.js)
      const sa = staffGrip && drawnAt.get('staff'), sh = sa && draw.handDrawn(sa.look, sa.i, -1);
      if (sh) { const tgt = bagPointOf(staffGrip.pose, [0, BIG_CASE.L + staffGrip.pose.ext, BIG_CASE.c]); out.push({ key: 'staff', kind: 'big-case', ph: staffGrip.ph, d: +dist(sh, tgt).toFixed(4), what: 'ground staff: right hand on the pull handle', look: sa.look, i: sa.i, hand: sh, tgt }); }
      return out;
    },
    /** For tests and the debug handle. */
    info() {
      return {
        ...info,
        at: Object.fromEntries([...figures].map(([k, f]) => [k, f.standing ? 'aisle' : f.seat])),
        /** The aisle (aisle.js): who stands in the way with people held up behind them, and the queue held at the door. */
        aisle: { blocking: Object.fromEntries(blockers), held, t: board?.sim.t ?? null,
          movers: (board?.sim.movers ?? []).map((m) => ({ id: m.id, key: m.key, state: m.state, at: m.at, s: +m.s.toFixed(2), len: +m.len.toFixed(2) })) },
        /** Every figure where it stands or sits now: key -> [x, z, standing 0|1] (the overlap probes). */
        figs: Object.fromEntries([...figures].map(([k, f]) => [k, [+f.x.toFixed(3), +f.z.toFixed(3), f.standing ? 1 : 0, +(f.yaw ?? 0).toFixed(3)]])),
        /** Who sat down this boarding, and when (flight s): they settle in from then (pax-life.js). */
        sat: Object.fromEntries(satAt),
        /** Where each was drawn this frame: key -> { look, i } (the instanced meshes; debug read-backs). */
        drawnAt: Object.fromEntries([...drawnAt].filter(([, d]) => d)), // (not drawn: that is how many)
        /** Each figure's look (build-models.js), and the ones drawn as their own mesh (a scene of their own: no settling in). */
        looks: Object.fromEntries([...figures].map(([k, f]) => [k, lookOf(k, f)])), specials: [...specials.values()].map((x) => x.key),
        /** Everyone walking on: walk cycle u, walking 0 to 1, sitting down 0 to 1 (what the shader gets), and where. */
        walk: Object.fromEntries([...figures].filter(([, f]) => f.walk).map(([k, f]) => [k, { ...f.walk, x: f.x, z: f.z }])),
        labels: Object.fromEntries([...labels].map(([k, l]) => [k, l.words])),
        lights: [...lights.keys()],
        bubbles: Object.fromEntries([...bubbles].map(([k, b]) => [k, b.sig])),
        talkable: talks.size,
        bag: bag ? { shown: bag.mesh.visible, tagged: bag.tag.visible, interactive: bag.interactive } : null,
        /** The ground staff for the oversized bag (staff.js): what they are doing, where, and the case. */
        staff: staffNow ? { ph: staffNow.ph, at: staffNow.fig ? [+staffNow.fig.x.toFixed(3), +staffNow.fig.z.toFixed(3), +staffNow.fig.yaw.toFixed(3)] : null, drop: staffNow.drop, held: staffNow.held,
          case: staffCase?.mesh.visible ? { at: staffCase.mesh.position.toArray().map((v) => +v.toFixed(3)), pitch: +staffCase.mesh.rotation.x.toFixed(3), ext: +staffCase.handle.position.y.toFixed(3) } : null } : null,
        /** The carry-ons in sight now (walking on, being put away), and everyone's own bag while boarding plays. */
        carried: carried.map((b) => ({ kind: b.kind, tint: b.tint, y: +b.y.toFixed(2), pitch: +(b.pitch ?? 0).toFixed(2), handle: b.handle })),
        resting: restingBags(figures, lastSnap?.flight?.world?.boarding?.bag?.seat ?? null).map((b) => ({ kind: b.kind, x: +b.x.toFixed(2), y: +b.y.toFixed(2), z: +b.z.toFixed(2), pitch: +(b.pitch ?? 0).toFixed(2), scale: +b.scale.toFixed(2) })),
        bags: Object.fromEntries((board?.walkers ?? []).map((w) => [w.seat, bagFor(w)])),
        /** Everyone putting a bag away now (stow.js stowFrame, and t seconds into it), and the standing look's arm joints. */
        stow: Object.fromEntries((board?.walkers ?? []).filter((w) => figures.get(w.seat)?.stow).map((w) => [w.seat, { t: +(w.stowT - w.stow).toFixed(2), ...figures.get(w.seat).stow }])),
        joints: draw?.joints?.('passenger-standing-a') ?? null,
      };
    },
  };
  return api;
}

