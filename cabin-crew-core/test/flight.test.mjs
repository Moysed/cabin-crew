import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Flight, PHASES, makeWorld } from '../src/flight.js';
import { playFlight, doAvailable } from '../src/bot.js';

test('a crew that does everything right passes with three stars', () => {
  const flight = new Flight({ seed: 7 });
  const log = playFlight(flight);
  assert.equal(flight.ended, true);
  assert.deepEqual(log.filter((e) => e.type === 'phase').map((e) => e.id), PHASES.map((p) => p.id));
  const res = flight.result();
  assert.deepEqual(res.criticals, []);
  assert.equal(res.grade, 'pass');
  assert.equal(res.stars, 3);
  assert.equal(res.scores.safety, 1);
  assert.equal(res.scores.teamwork, 1);
  assert.deepEqual(flight.debrief('en'), [], 'nothing to explain after a clean flight');
  const opened = log.filter((e) => e.type === 'open').map((e) => e.run);
  assert.deepEqual([...opened].sort(), [
    'arm_doors', 'battery_fire', 'call_1', 'call_2', 'cart_service', 'crew_briefing', 'disarm_doors', 'equipment_check', 'exit_row',
    'giant_bag', 'safety_demo', 'seat_mixup', 'seated_landing', 'seated_takeoff', 'secure_landing', 'secure_takeoff', 'turbulence',
  ]);
  assert.ok(log.filter((e) => e.type === 'close').every((e) => e.complete));
});

test('many seeds: the perfect crew never fails', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const flight = new Flight({ seed });
    playFlight(flight);
    const res = flight.result();
    assert.equal(res.stars, 3, `seed ${seed}`);
    assert.equal(res.criticals.length, 0, `seed ${seed}`);
  }
});

test('a crew that does nothing fails, and the debrief says why in Thai', () => {
  const flight = new Flight({ seed: 3 });
  playFlight(flight, { perfect: false });
  const res = flight.result();
  assert.equal(res.grade, 'fail');
  assert.equal(res.stars, 0);
  assert.ok(res.criticals.some((c) => c.run === 'seated_takeoff'));
  assert.ok(res.criticals.some((c) => c.run === 'seated_landing'));
  const rows = flight.debrief('th');
  assert.ok(rows.length > 20);
  assert.ok(rows.every((r) => r.what && r.why && r.procedure), 'every row has words');
  assert.ok(rows.some((r) => r.critical));
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i].t >= rows[i - 1].t, 'rows are in time order');
});

test('a good flight ruined at the gate: opening L1 while it is still armed', () => {
  const flight = new Flight({ seed: 5 });
  let fired = false;
  playFlight(flight, {
    each(f) {
      if (fired || !f.hints().some((h) => h.run === 'disarm_doors')) return;
      fired = true;
      const r = f.act({ id: 'open_door', target: 'L1', actor: f.crew[0] });
      assert.equal(r.kind, 'violation');
      assert.equal(r.events.filter((e) => e.type === 'critical').length, 1);
    },
  });
  assert.equal(fired, true);
  const res = flight.result();
  assert.equal(res.grade, 'fail');
  assert.equal(res.criticals.length, 1);
  assert.equal(res.criticals[0].id, 'slide_fired');
  assert.ok(res.scores.safety > 0.9, 'the score alone would still be three stars: the critical error is what fails the flight');
  const row = flight.debrief('en').find((r) => r.critical);
  assert.match(row.what, /slide fired/);
});

test('skipping the cooling step costs stars but is not a critical error', () => {
  const flight = new Flight({ seed: 9 });
  playFlight(flight, { perfect: false, each: (f) => doAvailable(f, { skip: (h) => h.run === 'battery_fire' && h.id !== 'extinguish' }) });
  const res = flight.result();
  assert.equal(res.criticals.length, 0);
  assert.ok(res.scores.safety < 1);
  assert.ok(flight.debrief('en').some((r) => /Cool the device/.test(r.what) && r.status === 'missed'));
});

test('same seed, same flight; another seed, another flight', () => {
  assert.deepEqual(makeWorld(11), makeWorld(11));
  assert.notDeepEqual(makeWorld(11).secureTakeoff.faults, makeWorld(12).secureTakeoff.faults);
  const w = makeWorld(11);
  assert.equal(w.defects.length, 2);
  assert.equal(new Set(w.secureTakeoff.faults.map((f) => f.id)).size, 5);
  assert.ok(w.fire.at >= 60 && w.fire.at < 200);
});

test('the snapshot is plain data', () => {
  const flight = new Flight({ seed: 2 });
  flight.start(0);
  flight.tick(70);
  doAvailable(flight);
  const snap = flight.snapshot();
  assert.deepEqual(JSON.parse(JSON.stringify(snap)), snap);
  assert.equal(snap.phase, 'preflight');
  const check = snap.runs.find((r) => r.key === 'equipment_check'); // (the briefing before it went by untouched)
  assert.ok(check && check.steps.every((s) => s.status === 'done'));
});

test('fewer crew: a flight with two crew still works', () => {
  const crew = [
    { id: 'a', role: 'purser', station: 'L1' },
    { id: 'b', role: 'fa', station: 'R1' },
  ];
  const flight = new Flight({ seed: 4, crew });
  playFlight(flight);
  const res = flight.result();
  assert.equal(res.criticals.length, 0);
  assert.equal(res.scores.safety, 1);
  assert.ok(res.scores.teamwork < 1, 'two people cannot split three fire jobs');
});
