// The headset guide's next step (src/guide-steps.js) through a whole flight the bot flies: at every second, for
// every station, my top hint must be a step, and it must point at a thing in the cabin (an arrow with nothing under
// it is the bug this guide exists to fix).
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location ??= { search: '?lang=en' }; // (i18n.js reads the page's ?lang= when it loads)
const { Flight } = await import('../../cabin-crew-core/src/flight.js');
const { playFlight } = await import('../../cabin-crew-core/src/bot.js');
const { STATIONS } = await import('../../cabin-crew-core/src/session.js');
const { nextStep } = await import('../src/guide-steps.js');
const { objectFor } = await import('../src/cabin/layout.js');
const { isMine } = await import('../src/my-hints.js');

test('every station\'s next step points at something, all flight long', () => {
  const flight = new Flight({ seed: 7 });
  const seen = new Set(), unpointed = new Map();
  playFlight(flight, {
    each: (f, t) => {
      const snap = { phase: 'flight', flight: { hints: f.hints() } };
      // every hint, not just the top one: the bot does each the moment it opens, so most never reach the top here
      // (steps no station does, such as the ground staff's signal, are nobody's to point at)
      for (const h of snap.flight.hints) {
        const owner = STATIONS.find((s) => isMine(h, s));
        if (owner && !objectFor(h.action, h.target, owner.station)) unpointed.set(`${h.run}/${h.key}`, h.action);
      }
      for (const { station, role } of STATIONS) {
        const st = nextStep(snap, { station, role }, t);
        if (!st) continue;
        seen.add(st.key);
        assert.ok(st.text, `${station} ${st.key}: words`);
        if (!st.id) unpointed.set(st.key, station);
      }
    },
  });
  assert.ok(seen.size >= 15, `the guide spoke through the flight: ${seen.size} steps`);
  assert.deepEqual([...unpointed], [], 'steps with nothing to point at');
});

test('a step on a clock under 10 s turns warn; outside a flight there is none', () => {
  const hint = { run: 'fire', key: 'extinguish', action: 'extinguish', by: 'any', taken: [], text: 'Put the fire out', deadline: 105 };
  const snap = { phase: 'flight', flight: { hints: [hint] } };
  const seat = { station: 'R2', role: 'crew' };
  assert.deepEqual(nextStep(snap, seat, 80), { key: 'fire/extinguish', text: 'Put the fire out', id: 'fire', tone: 'target' });
  assert.equal(nextStep(snap, seat, 97).tone, 'warn');
  assert.equal(nextStep({ ...snap, phase: 'lobby' }, seat, 0), null);
  assert.equal(nextStep(snap, null, 0), null);
});
