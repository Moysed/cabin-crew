// The small physics of things in the hand (src/jiggle.js): the sway lags the right way, settles back, stays bounded on
// a jump; the settle falls, wobbles, ends exactly at rest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SWAY, makeSway, handAccel, stepSway, stepRoll, rumble, makeSettle, stepSettle } from '../src/jiggle.js';

const P = (x, y, z) => ({ x, y, z });
const dt = 1 / 72;

/** Move a hand along x with a given velocity profile; returns the tilts seen. */
function run(cfg, vel, frames) {
  const s = makeSway(), out = [];
  let x = 0;
  for (let i = 0; i < frames; i++) {
    x += vel(i) * dt;
    const a = handAccel(s, P(x, 1, 0), dt);
    out.push(stepSway(s, a, dt, cfg));
  }
  return out;
}

test('a hand that speeds up +X: the bottom swings back (-X: a positive... negative tilt about Z), then comes back', () => {
  const tilts = run(SWAY.normal, (i) => (i < 20 ? i * 0.1 : 2), 200);
  const minZ = Math.min(...tilts.map((t) => t.z));
  assert.ok(minZ < -0.02, `it swung: ${minZ}`);
  assert.ok(tilts.every((t) => Math.abs(t.z) <= SWAY.normal.max + 1e-9), 'bounded');
  assert.ok(Math.abs(tilts.at(-1).z) < 0.003, `at a steady speed it hangs straight again: ${tilts.at(-1).z}`);
  // (the control: a still hand never tilts)
  assert.ok(run(SWAY.normal, () => 0, 100).every((t) => t.x === 0 && t.z === 0));
});

test('along Z the tilt is about X, the same way round', () => {
  const s = makeSway();
  let z = 0, seen = 0;
  for (let i = 0; i < 40; i++) { z += (i < 20 ? i * 0.1 : 2) * dt; seen = Math.max(seen, stepSway(s, handAccel(s, P(0, 1, z), dt), dt).x); }
  assert.ok(seen > 0.02, `${seen}`);
});

test('heavy things swing deeper and slower than light ones', () => {
  const peak = (cfg) => Math.max(...run(cfg, (i) => (i < 15 ? i * 0.12 : 1.8), 150).map((t) => Math.abs(t.z)));
  assert.ok(peak(SWAY.heavy) > peak(SWAY.normal) && peak(SWAY.normal) > peak(SWAY.light), `${peak(SWAY.heavy)} > ${peak(SWAY.normal)} > ${peak(SWAY.light)}`);
});

test('a jump (a teleport, a test hand) or a slow frame is not a swing', () => {
  const s = makeSway();
  handAccel(s, P(0, 1, 0), dt); handAccel(s, P(0, 1, 0), dt);
  assert.deepEqual(handAccel(s, P(3, 1, 0), dt), [0, 0, 0]); // 3 m in a frame
  assert.deepEqual(handAccel(s, P(3.01, 1, 0), 0.5), [0, 0, 0]); // a half-second frame
  const a = handAccel(s, P(3.4, 1, 0), dt); // fast but real: clamped
  assert.ok(Math.hypot(...a) <= 30 + 1e-9);
  const t = stepSway(s, [30, 0, 30], 0.09, SWAY.hang); // (a big step is substepped: no blow-up)
  assert.ok(Number.isFinite(t.x) && Math.abs(t.x) <= SWAY.hang.max && Math.abs(t.z) <= SWAY.hang.max);
});

test('the trolley rocks against a sideways pull, and the rattle grows with speed', () => {
  const s = makeSway();
  let r = 0;
  for (let i = 0; i < 20; i++) r = stepRoll(s, [5, 0, 0], [1, 0], dt);
  assert.ok(r < -0.01 && r >= -SWAY.roll.max, `${r}`);
  const slow = makeSway(), fast = makeSway();
  let a = 0, b = 0;
  for (let i = 0; i < 200; i++) { a = Math.max(a, Math.abs(rumble(slow, 0.002, 0.15))); b = Math.max(b, Math.abs(rumble(fast, 0.015, 1.1))); }
  assert.ok(b > a && b <= 0.0025 + 1e-9, `${a} < ${b}`);
});

test('settle: falls (speeding up), wobbles, ends exactly at rest; no drop: only a small wobble', () => {
  const s = makeSettle(0.5);
  assert.ok(Math.abs(s.fall - Math.sqrt(1 / 9.8)) < 1e-9);
  let last = 0, steps = 0, r;
  do { r = stepSettle(s, dt); if (!r.done && r.k < 1) { assert.ok(r.k >= last); last = r.k; } steps++; } while (!r.done && steps < 500);
  assert.ok(r.done && r.k === 1 && r.lift === 0 && r.tilt === 0, JSON.stringify(r));
  assert.ok(steps * dt < s.fall + 0.6);
  const z = makeSettle(0);
  assert.equal(z.fall, 0);
  const first = stepSettle(z, dt);
  assert.ok(first.k === 1 && Math.abs(first.tilt) > 0 && Math.abs(first.tilt) < 0.06, JSON.stringify(first));
});
