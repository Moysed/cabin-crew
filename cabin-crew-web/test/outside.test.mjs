// The aircraft's attitude through the flight (cabin/outside.js): level and parked at the gate, the nose up about 10
// degrees at rotation (Mond 2026-11-24: "at take-off the aircraft pitches up a little"), the signs on for take-off and
// landing, level again at cruise.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attitude } from '../src/cabin/outside.js';

const deg = (r) => (r * 180) / Math.PI;

test('parked at the gate: level, still, on the ground, signs off', () => {
  const a = attitude('doors', 5);
  assert.equal(a.v, 0); assert.equal(a.pitch, 0); assert.ok(a.h < 5); assert.equal(a.belts, false);
});

test('take-off: still while the crew sit, then the roll, then the nose comes up about 10 degrees', () => {
  assert.equal(attitude('takeoff', 19).v, 0); // (the crew have 20 s to sit: seated(20))
  assert.ok(attitude('takeoff', 24).v > 30);
  assert.equal(attitude('takeoff', 24).pitch, 0); // on the runway: level
  const up = deg(attitude('takeoff', 29.5).pitch);
  assert.ok(up > 8 && up < 12, `pitch at rotation ${up}`);
  assert.ok(attitude('takeoff', 29.5).h > attitude('takeoff', 26).h); // and off the ground
  for (const u of [0, 15, 25, 29]) assert.equal(attitude('takeoff', u).belts, true);
  assert.ok(attitude('takeoff', 24).shake > 0.3); // the runway rumble
});

test('climb then cruise: the nose comes down, it levels off high, the signs go off', () => {
  assert.ok(deg(attitude('cruise', 2).pitch) > 8);
  const c = attitude('cruise', 120);
  assert.ok(Math.abs(c.pitch) < 1e-6); assert.ok(c.h > 10000); assert.equal(c.belts, false);
  assert.equal(attitude('cruise', 120, { turb: true }).belts, true); // turbulence: back on
});

test('landing: down to the ground by touchdown, slowing to a stop at the gate', () => {
  assert.ok(attitude('landing', 40).h > 1000);
  assert.ok(attitude('landing', 90).h < 5);
  assert.ok(attitude('landing', 88).shake > 0.3);
  assert.ok(attitude('landing', 120).v < 0.5);
  for (const u of [0, 20, 200]) { const a = attitude('landing', u); for (const k of ['h', 'pitch', 'z', 'v']) assert.ok(Number.isFinite(a[k]), `${k} at ${u}`); }
});
