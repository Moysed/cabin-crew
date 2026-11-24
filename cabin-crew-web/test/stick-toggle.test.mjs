// Hold A + B a second to switch the sticks off / on (src/stick-toggle.js): once per hold, never on a short press.
import test from 'node:test';
import assert from 'node:assert/strict';
const { holdToggle } = await import('../src/stick-toggle.js');

const run = (h, frames) => frames.map(([both, dt]) => h.step(both, dt)).filter(Boolean).length;

test('a full second of A + B fires once; a short press or one button does not', () => {
  assert.equal(run(holdToggle(), Array(59).fill([true, 1 / 60])), 0, 'just under a second: nothing');
  assert.equal(run(holdToggle(), Array(61).fill([true, 1 / 60])), 1, 'a second: once');
  assert.equal(run(holdToggle(), Array(300).fill([true, 1 / 60])), 1, 'held on for 5 s: still once');
  assert.equal(run(holdToggle(), [...Array(40).fill([true, 1 / 60]), [false, 1 / 60], ...Array(40).fill([true, 1 / 60])]), 0, 'let go half way: starts over');
  assert.equal(run(holdToggle(), [...Array(61).fill([true, 1 / 60]), [false, 1 / 60], ...Array(61).fill([true, 1 / 60])]), 2, 'two holds: twice');
});

test('progress grows while held and drops after it fires', () => {
  const h = holdToggle();
  h.step(true, 0.5);
  assert.equal(h.progress(), 0.5);
  h.step(true, 0.6);
  assert.equal(h.progress(), 0);
});
