// The security search, the part that is LOOKED at rather than opened (core flight.js SEARCH_ZONES, isLookKey): the seat
// pockets and under the seats, per block of three (row:side), and inside each lavatory. Hold your gaze on one from close
// by for a moment and it counts ('look' intent); under a seat you have to crouch, a lavatory has to be open
// (Mond 2026-11-25, MOY-42). Only my own zone counts: a look while walking through someone else's is not a search.
// A small ring fills where I look, so the dwell is never a hidden timer.
import * as THREE from 'three';
import { SEAT_X, rowZ } from './cabin/layout.js';
import { searchZones, isLookKey } from '../../cabin-crew-core/src/flight.js';
import { PLAN } from './cabin/layout.js';
const SEARCH_ZONES = searchZones(PLAN); // (this page's cabin: a short one has half the rows)

export const LOOK = {
  range: 1.9, // metres: further away is not looking into it
  near: 0.15,
  off: 0.24, // how far the gaze may pass from the spot (metres, square to the gaze)
  dwell: 0.6, // seconds on one spot
  crouch: 1.2, // eye height (cabin frame) at or below which I am crouched
  lavOpen: 0.12, // a lavatory door pushed in this far (of 0.25) is open
};

const POCKET_Y = 0.55, UNDER_Y = 0.12;
const BLOCK_X = [Math.abs(SEAT_X.C) - 0.12, Math.abs(SEAT_X.A) + 0.12]; // inner to outer edge of a block of three
export const LAV_INSIDE = [0.3, 0.45, -0.15]; // the toilet, in the lavatory's own frame (build-models.js lavatory())

/**
 * The look spots for some search keys, in the cabin frame: a segment along a block of seats, or a point inside a
 * lavatory (lavPoint(key) -> [x, y, z] cabin frame, from the drawn model).
 */
export function lookSpots(keys, lavPoint = () => null) {
  const out = [];
  for (const key of keys) {
    if (!isLookKey(key)) continue;
    const [kind, a, b] = key.split(':');
    if (kind === 'lav') { const p = lavPoint(a); if (p) out.push({ key, kind, a: p, b: p, lav: a }); continue; }
    const row = Number(a), sd = Number(b);
    // a pocket is on the back of the seat in front (row 1: the bulkhead), knee high; under a seat: under its cushion
    const z = kind === 'pocket' ? rowZ(row) - 0.5 : rowZ(row) - 0.05, y = kind === 'pocket' ? POCKET_Y : UNDER_Y;
    out.push({ key, kind, a: [sd * BLOCK_X[0], y, z], b: [sd * BLOCK_X[1], y, z] });
  }
  return out;
}

const _p = new THREE.Vector3(), _q = new THREE.Vector3();
/** How far the gaze ray (origin o, unit dir d) passes from a spot, and the point on it: { off, at, t } or null. */
export function gazeOff(o, d, spot, range = LOOK.range) {
  let best = null;
  const n = spot.a === spot.b ? 1 : 9;
  for (let i = 0; i < n; i++) {
    const f = n === 1 ? 0 : i / (n - 1);
    _p.set(spot.a[0] + (spot.b[0] - spot.a[0]) * f, spot.a[1] + (spot.b[1] - spot.a[1]) * f, spot.a[2] + (spot.b[2] - spot.a[2]) * f);
    const t = _q.copy(_p).sub(o).dot(d);
    if (t < LOOK.near || t > range) continue;
    const off = _q.copy(o).addScaledVector(d, t).distanceTo(_p);
    if (!best || off < best.off) best = { off, at: _p.toArray(), t };
  }
  return best;
}

/**
 * One frame of looking. ctx: { keys (my zone's look keys not yet seen), eyeY (cabin frame), doorOpen(lav) -> bool }.
 * Returns { key, at, progress } for the spot I am looking at (progress 0..1), or null; done: the key to send.
 */
export function createLooker() {
  let cur = null, held = 0;
  const sent = new Map(); // key -> time sent (not sent again while the room has not answered)
  return {
    step(dt, o, d, spots, ctx, now = performance.now()) {
      let pick = null;
      for (const s of spots) {
        if (sent.has(s.key) && now - sent.get(s.key) < 3000) continue;
        if (s.kind === 'under' && ctx.eyeY > LOOK.crouch) continue; // (look under a seat: get down to it)
        if (s.kind === 'lav' && ctx.doorOpen && !ctx.doorOpen(s.lav)) continue;
        const g = gazeOff(o, d, s);
        if (g && g.off <= LOOK.off && (!pick || g.off < pick.g.off)) pick = { s, g };
      }
      if (!pick) { cur = null; held = 0; return null; }
      if (cur !== pick.s.key) { cur = pick.s.key; held = 0; }
      held += dt;
      const progress = Math.min(1, held / LOOK.dwell);
      let done = null;
      if (progress >= 1) { done = cur; sent.set(cur, now); cur = null; held = 0; }
      return { key: pick.s.key, at: pick.g.at, progress, done };
    },
    reset() { cur = null; held = 0; sent.clear(); },
  };
}

/** My zone's look keys still to see, from the snapshot (null when there is no search of mine running). */
export function myLookKeys(state, station) {
  const f = state?.flight, w = f?.world;
  if (!w || f.phase?.id !== 'preflight' || !(f.runs ?? []).some((r) => r.id === 'equipment_check')) return null;
  const zone = SEARCH_ZONES[station];
  if (!zone || w.searched?.[zone.id]) return null;
  const seen = new Set(w.opened?.[zone.id] ?? []);
  return zone.parts.filter((k) => isLookKey(k) && !seen.has(k));
}

/** The ring that fills where I look (in parent's frame: the cabin's; it turns to face the camera). */
export function createLookRing(parent) {
  const SEG = 40;
  const back = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.058, SEG), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthTest: false }));
  const fill = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.058, SEG, 1, Math.PI / 2, -Math.PI * 2), new THREE.MeshBasicMaterial({ color: '#7fd49a', depthTest: false, side: THREE.DoubleSide }));
  const g = new THREE.Group();
  g.add(back, fill);
  g.renderOrder = 999;
  back.renderOrder = fill.renderOrder = 999;
  g.visible = false;
  parent.add(g);
  return {
    group: g,
    show(at, progress, camera) {
      if (!at) { g.visible = false; return; }
      g.visible = true;
      g.position.fromArray(at);
      g.lookAt(camera.getWorldPosition(_c4));
      fill.geometry.setDrawRange(0, Math.round(progress * SEG) * 6);
    },
  };
}
const _c4 = new THREE.Vector3();
