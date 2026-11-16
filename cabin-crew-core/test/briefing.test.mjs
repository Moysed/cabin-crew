import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CrewSession, WALK_TO_AIRCRAFT } from '../src/session.js';
import { makeWorld } from '../src/flight.js';
import { SAFETY_QUESTIONS } from '../src/procedures/index.js';

// Advance the room clock in small steps, as the room does.
function until(s, now, ms) {
  for (let t = now + 250; t <= now + ms; t += 250) s.tick(t);
  return now + ms;
}

test('every flight has a story and a different safety question for each crew member', () => {
  for (const seed of [1, 2, 3, 77, 1234]) {
    const w = makeWorld(seed);
    assert.ok(w.story.flight.startsWith('FA ') && w.story.from.th && w.story.to.en && w.story.mins > 0);
    assert.equal(w.story.pax, w.passengers.length);
    const ids = Object.values(w.quiz).map((q) => q.id);
    assert.equal(new Set(ids).size, 4, `seed ${seed}: four different questions`);
    for (const q of Object.values(w.quiz)) {
      const def = SAFETY_QUESTIONS.find((x) => x.id === q.id);
      assert.equal(q.choices.length, 3);
      assert.deepEqual(q.choices[q.right], def.choices[def.right], 'the shuffled right answer is still the right one');
    }
  }
  assert.deepEqual(makeWorld(9).quiz, makeWorld(9).quiz, 'same seed, same questions');
});

test('no comma and no middle dot in the Thai briefing words', () => {
  const th = [];
  for (const q of SAFETY_QUESTIONS) th.push(q.q.th, ...q.choices.map((c) => c.th));
  for (const s of th) {
    assert.ok(!s.includes(','), s);
    assert.ok(!s.includes(String.fromCharCode(0xb7)), s);
  }
});

test('the briefing: the Purser starts it, a wrong answer is a slip, empty stations have no question, and "go" walks the crew over', () => {
  const s = new CrewSession({ seed: 11 });
  s.join('a', 'Ann');
  let now = 1000;
  s.intent('a', { t: 'start' }, now);
  assert.equal(s.flight.phase.id, 'briefing');
  const snap0 = s.snapshot(now);
  assert.equal(snap0.flight.world.story.airline, 'Fortal Airways');
  assert.ok(snap0.flight.world.briefing.questions.L1.q.th);
  assert.ok(!('right' in snap0.flight.world.briefing.questions.L1), 'the screens are never told the answer');

  const right = s.flight.world.quiz.L1.right;
  const wrong = (right + 1) % 3;
  assert.equal(s.intent('a', { t: 'act', id: 'answer_safety', target: 'L1' }, now).reason, 'bad_action', 'only the room says an answer was right');
  assert.equal(s.intent('a', { t: 'act', id: 'answer', target: 'R1:0' }, now).reason, 'bad_target', 'not my question');
  assert.equal(s.intent('a', { t: 'act', id: 'answer', target: `L1:${right}` }, now).kind, 'rejected', 'no answers before the briefing has begun');
  assert.equal(s.intent('a', { t: 'act', id: 'start_briefing' }, now).kind, 'step');
  assert.equal(s.world.briefing.started, true);

  const miss = s.intent('a', { t: 'act', id: 'answer', target: `L1:${wrong}` }, now);
  assert.equal(miss.ok, true);
  assert.equal(miss.right, false);
  assert.equal(miss.kind, 'violation');
  assert.equal(s.world.briefing.wrong.L1, 1);
  assert.equal(s.world.briefing.answered.L1, undefined, 'still to answer');
  const hit = s.intent('a', { t: 'act', id: 'answer', target: `L1:${right}` }, now);
  assert.equal(hit.right, true);
  assert.equal(hit.kind, 'step');

  now = until(s, now, 8000); // nobody plays R1 L2 R2: no helper answers for them, their questions are excused
  assert.deepEqual(Object.keys(s.world.briefing.answered).sort(), ['L1']);
  assert.ok(s.flight.entries.find((e) => e.key === 'crew_briefing').run.report().steps.filter((x) => x.status === 'excused').length === 3);

  const t0 = s.flight.t;
  assert.ok(s.flight.phaseStart.preflight - t0 > WALK_TO_AIRCRAFT + 10, 'there was briefing time left');
  assert.equal(s.intent('a', { t: 'act', id: 'go_to_aircraft' }, now).kind, 'step');
  assert.equal(s.world.briefing.go, true);
  assert.equal(Math.round(s.flight.phaseStart.preflight - s.flight.t), WALK_TO_AIRCRAFT, 'the briefing ends after the walk to the aircraft');
  assert.equal(s.flight.phase.id, 'briefing');
  now = until(s, now, (WALK_TO_AIRCRAFT + 1) * 1000);
  assert.equal(s.flight.phase.id, 'preflight');
  assert.equal(s.world.briefing.questions, null, 'the questions are dropped from the snapshot once they are done with');
  const run = s.flight.entries.find((e) => e.key === 'crew_briefing');
  assert.equal(run.state, 'closed');
  assert.ok(run.run.steps.every((x) => x.status === 'done'));

  // the slip is in the debrief
  assert.ok(s.flight.debrief().some((r) => r.what.en.includes('safety question') && r.status !== 'missed'), 'the wrong answer is explained');
});

test('a Purser who never says "go": the briefing simply runs to its end', () => {
  const s = new CrewSession({ seed: 12 });
  s.join('a', 'Ann');
  let now = 1000;
  s.intent('a', { t: 'start' }, now);
  now = until(s, now, 61000);
  assert.equal(s.flight.phase.id, 'preflight');
  const rows = s.flight.debrief().filter((r) => r.procedure.en === 'Crew briefing');
  assert.ok(rows.some((r) => r.status === 'missed'), 'the briefing that never happened is in the debrief');
  assert.ok(!rows.some((r) => r.what.en.includes('take the crew')), '"go" is optional');
});
