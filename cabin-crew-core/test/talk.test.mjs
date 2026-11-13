import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTalk, CONCERNS, QUESTIONS } from '../src/talk.js';
import { CrewSession } from '../src/session.js';
import { PHASES } from '../src/flight.js';

const PH = PHASES.map((p) => p.id);
const SEATS = ['1A', '1B', '1C', '2A', '2B', '2C', '3D', '3E', '3F', '4A'];

test('talk: the same seed gives the same people; four hidden problems, none for busy seats', () => {
  const a = createTalk(7, SEATS, ['1A', '1B'], PH), b = createTalk(7, SEATS, ['1A', '1B'], PH);
  for (const seat of SEATS) assert.deepEqual(a.ask(seat, 'trip', { phase: 'cruise' }), b.ask(seat, 'trip', { phase: 'cruise' }));
  const r = a.report();
  assert.equal(r.total, 4);
  assert.equal(r.care, 0);
  assert.ok(r.rows.every((row) => !row.key.endsWith('/1A') && !row.key.endsWith('/1B')));
});

test('talk: a problem shows only from its phase, is found by asking, and solved by the right thing', () => {
  const talk = createTalk(3, SEATS, [], PH);
  const rows = talk.report().rows;
  for (const row of rows) {
    const seat = row.key.split('/')[1];
    // find which problem by asking in the cruise (every problem is on by then)
    const before = talk.ask(seat, 'need', { phase: 'preflight' });
    assert.equal(before.found, undefined, 'nothing yet before the problem starts');
    const r = talk.ask(seat, 'need', { phase: 'cruise' });
    assert.ok(r.found in CONCERNS, `found a problem at ${seat}`);
    const fix = CONCERNS[r.found].item;
    const wrong = talk.ask(seat, 'give', { phase: 'cruise', item: fix === 'blanket' ? 'water' : 'blanket' });
    if (fix !== 'reassure') assert.equal(wrong.kind, 'kept', 'the wrong thing stays in your hand');
    const ok = fix === 'reassure' ? talk.ask(seat, 'reassure', { phase: 'cruise' }) : talk.ask(seat, 'give', { phase: 'cruise', item: fix });
    assert.equal(ok.solved, r.found);
    if (fix !== 'reassure') assert.equal(ok.kind, 'given');
  }
  assert.equal(talk.report().care, 1);
  assert.equal(talk.report().rows.length, 0);
  assert.ok(talk.known().every((k) => k.solved));
});

test('talk: every line has English and Thai, and the Thai has no commas', () => {
  const talk = createTalk(11, SEATS, [], PH);
  for (const seat of SEATS) {
    for (const q of QUESTIONS) for (const phase of ['boarding', 'cruise']) {
      const r = talk.ask(seat, q, { phase, item: q === 'give' ? 'water' : null, turbulence: phase === 'boarding' });
      assert.ok(r.line.en && r.line.th, `${seat} ${q}`);
      assert.ok(!/[,،]/.test(r.line.th), `no comma in Thai: ${r.line.th}`);
    }
  }
  for (const row of createTalk(12, SEATS, [], PH).report().rows) assert.ok(!r(row.what.th) && !r(row.why.th));
  function r(s) { return s.includes(','); }
});

test('session: talking needs a seat in the flight, puts a bubble over the passenger, and the care counts at the end', () => {
  const s = new CrewSession({ seed: 5, dev: true });
  s.join('a', 'Ann');
  assert.equal(s.intent('a', { t: 'talk', seat: '1A', q: 'greet' }, 1000).reason, 'not_now');
  s.intent('a', { t: 'start' }, 1000);
  const seat = s.flight.world.passengers[0];
  assert.equal(s.intent('a', { t: 'talk', seat: 'ZZ', q: 'greet' }, 1100).reason, 'bad_target');
  assert.equal(s.intent('a', { t: 'talk', seat, q: 'dance' }, 1100).reason, 'bad_action');
  const r = s.intent('a', { t: 'talk', seat, q: 'trip' }, 1100);
  assert.ok(r.ok && r.line.en);
  const snap = s.snapshot(1100);
  assert.equal(snap.flight.world.talk.bubbles[0].seat, seat);
  // the bubble goes after a few seconds
  s.tick(1100 + 8000);
  assert.equal(s.snapshot(9200).flight.world.talk.bubbles.length, 0);
  // to the end with nobody looked after: the care rows are in the debrief and the passengers score has the care in it
  let now = 10000;
  while (s.phase !== 'debrief') { now += 1000; s.intent('a', { t: 'skip' }, now); }
  assert.equal(s.result.scores.care, 0);
  assert.equal(s.rows.filter((row) => row.key.startsWith('talk/')).length, 4);
});
