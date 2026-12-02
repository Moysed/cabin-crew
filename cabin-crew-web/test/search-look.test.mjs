import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { lookSpots, gazeOff, createLooker, myLookKeys, LOOK } from '../src/search-look.js';
import { rowZ, SEAT_X } from '../src/cabin/layout.js';
import { SEARCH_ZONES } from '../../cabin-crew-core/src/flight.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const toward = (from, to) => to.clone().sub(from).normalize();

test('look spots: a pocket and an under-seat spot per block of three; bins are not looked at', () => {
  const s = lookSpots(['bin:1:1', 'pocket:2:-1', 'under:2:-1', 'lav:D'], (l) => (l === 'D' ? [-1.3, 0.45, 3.5] : null));
  assert.deepEqual(s.map((x) => x.key), ['pocket:2:-1', 'under:2:-1', 'lav:D']);
  const pocket = s[0];
  assert.ok(pocket.a[0] < 0 && pocket.b[0] < 0, 'left block: x < 0');
  assert.ok(Math.min(pocket.a[0], pocket.b[0]) < SEAT_X.A && Math.max(pocket.a[0], pocket.b[0]) > SEAT_X.C, 'spans seats A to C');
  assert.ok(pocket.a[2] < rowZ(2) && pocket.a[2] > rowZ(1), 'on the back of the seat in front');
});

test('gaze: looking at the block from the aisle hits it; looking away or from too far does not', () => {
  const [spot] = lookSpots(['pocket:3:1']);
  const eye = V(0, 1.6, rowZ(3) + 0.2), mid = V((spot.a[0] + spot.b[0]) / 2, spot.a[1], spot.a[2]);
  assert.ok(gazeOff(eye, toward(eye, mid), spot).off < 0.01);
  const up = gazeOff(eye, V(0, 1, 0), spot);
  assert.ok(!up || up.off > LOOK.off, 'looking at the ceiling');
  const far = V(0, 1.6, rowZ(3) + 4);
  assert.equal(gazeOff(far, toward(far, mid), spot), null, 'four metres away');
});

test('looker: counts after the dwell, only crouched for under a seat, only into an open lavatory', () => {
  const spots = lookSpots(['under:3:1', 'lav:E'], () => [1.3, 0.45, 3.5]);
  const under = spots[0], mid = V((under.a[0] + under.b[0]) / 2, under.a[1], under.a[2]);
  const standing = V(0, 1.6, rowZ(3) + 0.6), crouched = V(0, 1.0, rowZ(3) + 0.6);
  const lk = createLooker();
  let r = null;
  for (let i = 0; i < 20; i++) r = lk.step(0.05, standing, toward(standing, mid), spots, { eyeY: 1.6 }, 0);
  assert.equal(r, null, 'standing up: no looking under a seat');
  for (let i = 0; i < 20 && !r?.done; i++) r = lk.step(0.05, crouched, toward(crouched, mid), spots, { eyeY: 1.0 }, 0);
  assert.equal(r.done, 'under:3:1');
  const lav = V(1.3, 0.45, 3.5), at = V(0.3, 1.6, 2.6);
  const lk2 = createLooker();
  for (let i = 0; i < 20; i++) r = lk2.step(0.05, at, toward(at, lav), spots, { eyeY: 1.6, doorOpen: () => false }, 0);
  assert.equal(r, null, 'a shut lavatory');
  for (let i = 0; i < 20 && !r?.done; i++) r = lk2.step(0.05, at, toward(at, lav), spots, { eyeY: 1.6, doorOpen: () => true }, 0);
  assert.equal(r.done, 'lav:E');
  // a glance shorter than the dwell does not count
  const lk3 = createLooker();
  r = lk3.step(LOOK.dwell * 0.5, at, toward(at, lav), spots, { eyeY: 1.6 }, 0);
  assert.ok(!r.done && r.progress > 0 && r.progress < 1);
});

test('my look keys: my own zone, in pre-flight while the equipment check is open, minus what I have seen', () => {
  const state = (o = {}) => ({ flight: { phase: { id: 'preflight' }, runs: [{ id: 'equipment_check' }], world: { searched: {}, opened: {} }, ...o } });
  const all = myLookKeys(state(), 'R1');
  assert.equal(all.length, 16);
  assert.ok(all.every((k) => SEARCH_ZONES.R1.parts.includes(k)));
  assert.deepEqual(myLookKeys(state(), 'R2'), ['lav:D', 'lav:E']);
  assert.deepEqual(myLookKeys(state(), 'L1'), [], 'the forward galley: all opened by hand');
  const seen = state(); seen.flight.world.opened['zone:rows1'] = ['pocket:1:-1'];
  assert.equal(myLookKeys(seen, 'R1').length, 15);
  assert.equal(myLookKeys(state({ phase: { id: 'boarding' } }), 'R1'), null);
  assert.equal(myLookKeys(state({ runs: [] }), 'R1'), null);
  const done = state(); done.flight.world.searched['zone:rows1'] = true;
  assert.equal(myLookKeys(done, 'R1'), null);
});
