// The safety fade's maths (src/prox.js): the nearest real wall or obstacle from the head and hands, and the fade it
// gives (fully virtual from 0.7 m, full passthrough at 0.25 m). Mond's room (venues/mondroom.json: its walls and the
// parked car), through the cabin lined up on its tape (floor-place.js marksPlace / rigFrom) into the headset's space.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROX, fadeFor, easeTo, nearest, distTo, venueObstacles, toHeadset, planeObstacle, meshObstacle, inside } from '../src/prox.js';
import { VENUES, toCabin, venueMarks } from '../src/venue.js';
import { rigFrom, marksPlace } from '../src/floor-place.js';
import { STATION } from '../src/cabin/layout.js';

const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const V = VENUES.mondroom;
// The cabin lined up with no turn and no shift: the headset's space is the cabin frame (rig identity).
const ID = { x: 0, z: 0, yaw: 0 };
const roomAt = (rig = ID) => venueObstacles(V, rig);
/** A venue point [x, z] as the head ([x, y, z]) in a rig's headset space. */
const headAt = (vx, vz, rig = ID, y = 1.6) => { const c = toCabin([vx, 0, vz], V); const h = toHeadset([c[0], c[2]], rig); return [h[0], y, h[1]]; };
const fadeAt = (p, obs, head = true) => fadeFor(nearest([{ id: head ? 'head' : 'right', p, head }], obs).d);

test('the fade curve: 0 from FAR out, 1 at NEAR and in, smooth and falling between', () => {
  assert.equal(PROX.FAR, 0.7); assert.equal(PROX.NEAR, 0.25);
  assert.equal(fadeFor(5), 0); assert.equal(fadeFor(0.7), 0); assert.equal(fadeFor(Infinity), 0);
  assert.equal(fadeFor(0.25), 1); assert.equal(fadeFor(0.1), 1); assert.equal(fadeFor(0), 1);
  assert.ok(near(fadeFor((0.7 + 0.25) / 2), 0.5));
  let last = 1;
  for (let d = 0.25; d <= 0.7; d += 0.01) { const f = fadeFor(d); assert.ok(f <= last + 1e-12); last = f; }
});

test('the ease: toward passthrough in EASE_IN s, back in EASE_OUT s, never past the target', () => {
  let k = 0, t = 0;
  while (k < 1) { k = easeTo(k, 1, 1 / 72); t += 1 / 72; }
  assert.ok(near(t, PROX.EASE_IN, 1 / 72 + 1e-9), `in ${t}`);
  t = 0;
  while (k > 0) { k = easeTo(k, 0, 1 / 72); t += 1 / 72; }
  assert.ok(near(t, PROX.EASE_OUT, 1 / 72 + 1e-9), `out ${t}`);
  assert.equal(easeTo(0.4, 0.5, 1), 0.5);
});

test("Mond's room: the middle of the cabin's aisle, far from every wall and the car: fully virtual", () => {
  const obs = roomAt();
  // the aisle's middle: venue (0, -3.76), 1.95 m from the back wall, 1.75 m from the car's edge
  const n = nearest([{ id: 'head', p: headAt(0, -3.76), head: true }], obs);
  assert.ok(n.d > 1.5, JSON.stringify(n));
  assert.equal(fadeFor(n.d), 0);
  // the open middle of the room
  assert.equal(fadeAt(headAt(2, -1), obs), 0);
});

test("Mond's room: up to a wall: 0.2 m from the back wall is full passthrough, 0.5 m half way, 0.8 m none", () => {
  const obs = roomAt();
  assert.equal(fadeAt(headAt(3, -5.56), obs), 1);
  const half = fadeAt(headAt(3, -5.26), obs);
  assert.ok(half > 0.2 && half < 0.6, `0.5 m: ${half}`);
  assert.equal(fadeAt(headAt(3, -4.96), obs), 0);
  // the right wall (x 6.47 .. 6.49) and the notch by the door (x 3.74 between z 0.58 and 2.51)
  assert.equal(fadeAt(headAt(6.3, -3), obs), 1);
  const n = nearest([{ id: 'head', p: headAt(3.5, 1.5), head: true }], obs);
  assert.equal(n.source, 'venue'); assert.equal(n.name, 'walls'); assert.ok(near(n.d, 0.24, 1e-6), JSON.stringify(n));
});

test("Mond's room: outside the walls is in the wall: full passthrough", () => {
  const obs = roomAt();
  for (const [x, z] of [[0, -7], [8, 0], [-7, 3], [5, 3]]) {
    assert.ok(!inside(...headAt(x, z).filter((_, i) => i !== 1), obs[0].poly), `${x},${z} outside`);
    assert.equal(fadeAt(headAt(x, z), obs), 1, `${x},${z}`);
  }
});

test("Mond's room: the parked car: beside it full, on its far side too, a step away none", () => {
  const obs = roomAt();
  const car = (p) => nearest([{ id: 'head', p, head: true }], obs.filter((o) => o.name?.startsWith('Parked car')));
  assert.ok(near(car(headAt(-3, -2.205)).d, 0.2, 1e-3)); // 0.2 m short of its cabin-side edge (z -2.005)
  assert.equal(fadeAt(headAt(-3, -2.205), obs), 1);
  assert.equal(fadeAt(headAt(-3, -1), obs), 1); // in it
  assert.ok(fadeAt(headAt(-3, -2.505), obs) > 0); // 0.5 m: fading
  assert.equal(fadeAt(headAt(-3, -2.9), obs), 0); // 0.9 m
  const n = nearest([{ id: 'head', p: headAt(-3, -2.3), head: true }], obs);
  assert.equal(n.name, 'Parked car (Vios)');
  // where the crew stand, and a hand on the L1 door: both clear of it. (Until 2026-12-01 the whole cabin put door L1 in
  // the car, so a hand on its lever faded the cabin out; the short cabin, venue.json "plan": "short", stands east of it.)
  const L1 = STATION.L1;
  assert.equal(fadeAt([L1.stand.x, 1.6, L1.stand.z], obs), 0, 'standing at L1');
  assert.equal(fadeAt([L1.door.x, 1.1, L1.door.z], obs, false), 0, 'a hand on the L1 door');
});

test('low things count for the hands, not for the head; a table counts for both; the floor never', () => {
  const box = (y1) => ({ kind: 'solid', poly: [[0, 0], [1, 0], [1, 1], [0, 1]], y0: 0, y1, source: 'planes', name: 'x' });
  const by = [1.2, 1.6, 0.5]; // 0.2 m off the box's +x side
  assert.equal(distTo(box(0.3), by, true), Infinity); // a low step: not for the head
  assert.ok(near(distTo(box(0.75), by, true), 0.2)); // a table: counts
  assert.ok(near(distTo(box(0.3), [1.2, 0.25, 0.5], false), 0.2)); // a hand down by the low step
  assert.ok(near(distTo(box(0.75), [0.5, 1.15, 0.5], false), 0.4)); // a hand 0.4 m over the table
  assert.equal(distTo(box(0.05), by, false), Infinity); // (the floor)
});

test('detected planes: a wall is a segment at its foot, a table a solid, the floor and ceiling nothing; the whole-room mesh is skipped', () => {
  const wall = planeObstacle({ orientation: 'vertical', label: 'wall', pts: [[0, 0, 2], [4, 0, 2], [4, 2.5, 2], [0, 2.5, 2]] });
  assert.equal(wall.kind, 'seg'); assert.ok(near(distTo(wall, [2, 1.6, 1.7]), 0.3));
  assert.equal(planeObstacle({ orientation: 'horizontal', label: 'floor', pts: [[0, 0, 0], [1, 0, 0], [1, 0, 1]] }), null);
  assert.equal(planeObstacle({ orientation: 'horizontal', label: '', pts: [[0, 2.6, 0], [1, 2.6, 0], [1, 2.6, 1]] }), null);
  const table = planeObstacle({ orientation: 'horizontal', label: 'table', pts: [[0, 0.74, 0], [1, 0.74, 0], [1, 0.74, 0.6], [0, 0.74, 0.6]] });
  assert.equal(table.kind, 'solid'); assert.ok(near(table.y1, 0.74));
  assert.equal(fadeAt([0.5, 1.6, 0.8], [table]), 1); // 0.2 m off its edge
  assert.equal(meshObstacle({ label: 'global mesh', pts: [[0, 0, 0], [9, 3, 9]] }), null);
  const couch = meshObstacle({ label: 'couch', pts: [[0, 0, 0], [2, 0, 0], [2, 0, 0.9], [0, 0, 0.9], [0, 0.8, 0], [2, 0.8, 0], [2, 0.8, 0.9], [0, 0.8, 0.9]] });
  assert.equal(couch.kind, 'solid'); assert.ok(near(distTo(couch, [1, 1.6, 1.5]), 0.6));
});

test('the frames: venue -> cabin -> headset through a known placing on the tape', () => {
  // the tape as Quest sees it: red at (1.3, -0.4), blue 10 m on at a slant, the floor 0.02 m up
  const marks = venueMarks('mondroom'), gap = Math.hypot(marks.blue[0] - marks.red[0], marks.blue[1] - marks.red[1]);
  const R = [1.3, -0.4], B = [1.3 + gap * Math.cos(0.7), -0.4 + gap * Math.sin(0.7)];
  const layout = { red: [marks.red[0], 0, marks.red[1]], blue: [marks.blue[0], 0, marks.blue[1]] };
  const { p, th } = marksPlace(STATION.L1.stand, layout, R, B);
  const rig = rigFrom(STATION.L1.stand, p, th, 0.02);
  // the venue's own tape points land on the real tape
  for (const [set, H] of [['red', R], ['blue', B]]) {
    const v = V.sets[0][set], h = headAt(v[0], v[2], rig);
    assert.ok(near(h[0], H[0], 1e-6) && near(h[2], H[1], 1e-6), `${set}: ${h} vs ${H}`);
  }
  // so does every obstacle: the red tape is 0.265 m right of the middle hedge's end (x -0.615 vs -0.35), along the same slant
  const obs = venueObstacles(V, rig);
  const n = nearest([{ id: 'head', p: [R[0], 1.6, R[1]], head: true }], obs);
  assert.equal(n.name, 'Hedge middle'); assert.ok(near(n.d, 0.265, 1e-6), JSON.stringify(n));
  // and toHeadset undoes rigFrom: the cabin's L1 spot is where the rig puts it
  const s = STATION.L1.stand, h = toHeadset([s.x, s.z], rig);
  assert.ok(near(h[0], p[0], 1e-9) && near(h[1], p[1], 1e-9));
});

test('Happitat: its play area counts as walls, its keep-out boxes as things', () => {
  const obs = venueObstacles(VENUES.happitat, ID);
  assert.deepEqual(obs.map((o) => o.kind), ['room', 'solid', 'solid']);
  const at = (vx, vz) => { const c = toCabin([vx, 0, vz], VENUES.happitat); return [c[0], 1.6, c[2]]; };
  assert.equal(fadeAt(at(0, 0), obs), 0);
  assert.equal(fadeAt(at(3.4, 0), obs), 1); // 0.1 m from the court's side
  assert.equal(fadeAt(at(2.3, 8.5), obs), 1); // beside the admin desk
});
