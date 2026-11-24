// The HUD's motion switch (src/motion.js): the URL beats the remembered choice, which beats the OS setting.
import test from 'node:test';
import assert from 'node:assert/strict';
const { motionOn } = await import('../src/motion.js');

test('?motion= beats what is remembered, which beats the OS setting', () => {
  assert.deepEqual(motionOn('', null, false), { on: true });
  assert.deepEqual(motionOn('', null, true), { on: false }, 'reduced motion in the OS: off');
  assert.deepEqual(motionOn('?motion=1', null, true), { on: true, store: '1' }, 'forced on, and remembered');
  assert.deepEqual(motionOn('?motion=0', '1', false), { on: false, store: '0' });
  assert.deepEqual(motionOn('?lang=th', '1', true), { on: true }, 'the remembered choice beats the OS');
  assert.deepEqual(motionOn('?motion=auto', '1', true), { on: false, store: null, forget: true }, 'auto forgets it');
});
