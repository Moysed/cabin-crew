import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProcedureRun } from '../src/procedure.js';
import { armDoors, disarmDoors, cabinSecure, batteryFire, seated, equipmentCheck } from '../src/procedures/index.js';

const purser = { id: 'c1', role: 'purser', station: 'L1' };
const r1 = { id: 'c2', role: 'fa', station: 'R1' };
const l2 = { id: 'c3', role: 'fa', station: 'L2' };
const DOORS = ['L1', 'R1'];

const stepOf = (run, key) => run.report().steps.find((s) => s.key === key);

test('arm doors: done in order by the right crew scores full marks', () => {
  const run = new ProcedureRun(armDoors, { ctx: { doors: DOORS } });
  assert.equal(run.steps.length, 1 + 2 + 2 + 2 + 1, 'one arm, cross-check and report per door');
  run.act({ id: 'pa_arm_doors', actor: purser, t: 2 });
  run.act({ id: 'arm_door', target: 'L1', actor: purser, t: 5 });
  run.act({ id: 'arm_door', target: 'R1', actor: r1, t: 6 });
  run.act({ id: 'crosscheck_door', target: 'L1', actor: r1, t: 8 });
  run.act({ id: 'crosscheck_door', target: 'R1', actor: purser, t: 9 });
  run.act({ id: 'report_door', target: 'L1', actor: purser, t: 10 });
  run.act({ id: 'report_door', target: 'R1', actor: r1, t: 11 });
  const last = run.act({ id: 'report_captain_doors', actor: purser, t: 12 });
  assert.equal(last.complete, true);
  const rep = run.report();
  assert.ok(rep.steps.every((s) => s.status === 'ok'));
  assert.equal(rep.scores.safety.got, rep.scores.safety.max);
  assert.equal(rep.scores.teamwork.got, rep.scores.teamwork.max);
  assert.equal(rep.critical, false);
});

test('arming before the call counts, but as early', () => {
  const run = new ProcedureRun(armDoors, { ctx: { doors: DOORS } });
  const r = run.act({ id: 'arm_door', target: 'L1', actor: purser, t: 1 });
  assert.deepEqual(r.flags, ['early']);
  assert.equal(stepOf(run, 'arm:L1').credit, 0.5);
});

test('checking your own door is not a cross-check', () => {
  const run = new ProcedureRun(armDoors, { ctx: { doors: DOORS } });
  run.act({ id: 'pa_arm_doors', actor: purser, t: 1 });
  run.act({ id: 'arm_door', target: 'L1', actor: purser, t: 2 });
  const r = run.act({ id: 'crosscheck_door', target: 'L1', actor: purser, t: 3 });
  assert.deepEqual(r.flags, ['wrong_crew']);
});

test('a door armed by someone who does not own it is flagged', () => {
  const run = new ProcedureRun(armDoors, { ctx: { doors: DOORS } });
  run.act({ id: 'pa_arm_doors', actor: purser, t: 1 });
  assert.deepEqual(run.act({ id: 'arm_door', target: 'R1', actor: purser, t: 2 }).flags, ['wrong_crew']);
});

test('a late call is marked late', () => {
  const run = new ProcedureRun(armDoors, { ctx: { doors: DOORS } });
  assert.deepEqual(run.act({ id: 'pa_arm_doors', actor: purser, t: 30 }).flags, ['late']);
});

test('an action the procedure does not know is ignored, a second try is a repeat', () => {
  const run = new ProcedureRun(armDoors, { ctx: { doors: DOORS } });
  assert.equal(run.act({ id: 'pour_water', actor: purser, t: 1 }).kind, 'none');
  run.act({ id: 'pa_arm_doors', actor: purser, t: 1 });
  assert.equal(run.act({ id: 'pa_arm_doors', actor: purser, t: 2 }).kind, 'repeat');
});

test('reporting cabin secure with a fault left is a critical error', () => {
  const ctx = { faults: ['tray:3A', 'belt:5C'], zones: ['front', 'rear'] };
  const run = new ProcedureRun(cabinSecure, { ctx });
  run.act({ id: 'fix_fault', target: 'tray:3A', actor: r1, t: 3 });
  run.act({ id: 'secure_galley', actor: r1, t: 4 });
  run.act({ id: 'check_lav', actor: l2, t: 5 });
  const r = run.act({ id: 'report_secure', target: 'front', actor: r1, t: 6 });
  assert.equal(r.critical, true);
  assert.equal(run.critical, true);
});

test('cabin secure: everything fixed, then reported, is clean', () => {
  const ctx = { faults: ['tray:3A'], zones: ['front', 'rear'] };
  const run = new ProcedureRun(cabinSecure, { ctx });
  for (const a of [
    { id: 'fix_fault', target: 'tray:3A', actor: r1 }, { id: 'secure_galley', actor: r1 }, { id: 'check_lav', actor: l2 },
    { id: 'report_secure', target: 'front', actor: r1 }, { id: 'report_secure', target: 'rear', actor: l2 },
    { id: 'report_captain_secure', actor: purser },
  ]) run.act({ ...a, t: 5 });
  assert.equal(run.complete, true);
  assert.equal(run.critical, false);
});

test('equipment: a defect cannot be reported before the item is checked', () => {
  const ctx = { equipment: ['L1:oxygen'], defects: ['L1:oxygen'], ownerOf: { 'L1:oxygen': 'L1' } };
  const run = new ProcedureRun(equipmentCheck, { ctx });
  assert.equal(run.act({ id: 'report_defect', target: 'L1:oxygen', actor: purser, t: 1 }).kind, 'rejected');
  assert.equal(stepOf(run, 'report_defect:L1:oxygen').status, 'open');
  assert.equal(run.act({ id: 'check_item', target: 'L1:oxygen', actor: purser, t: 2 }).kind, 'step');
  assert.equal(run.act({ id: 'report_defect', target: 'L1:oxygen', actor: purser, t: 3 }).kind, 'step');
  assert.equal(run.report().violations.length, 1, 'the early try is on the record');
});

test('battery fire: one person doing two of the three jobs is flagged', () => {
  const run = new ProcedureRun(batteryFire, { ctx: {} });
  run.act({ id: 'call_for_help', actor: r1, t: 2 });
  run.act({ id: 'extinguish', actor: r1, t: 5 });
  assert.deepEqual(run.act({ id: 'call_flight_deck', actor: r1, t: 8 }).flags, ['same_crew']);
  assert.deepEqual(run.act({ id: 'fetch_backup', actor: l2, t: 9 }).flags, []);
});

test('battery fire: picking the device up hot is a violation, after cooling it is fine', () => {
  const hot = new ProcedureRun(batteryFire, { ctx: {} });
  hot.act({ id: 'extinguish', actor: r1, t: 5 });
  const r = hot.act({ id: 'pickup_device', actor: r1, t: 6 });
  assert.equal(r.kind, 'violation');
  assert.equal(r.critical, false);
  assert.equal(hot.report().scores.safety.penalty, 0.25);

  const cool = new ProcedureRun(batteryFire, { ctx: {} });
  cool.act({ id: 'extinguish', actor: r1, t: 5 });
  cool.act({ id: 'pour_water', actor: r1, t: 8 });
  assert.equal(cool.act({ id: 'pickup_device', actor: r1, t: 9 }).kind, 'none');
});

test('battery fire: ice is always wrong', () => {
  const run = new ProcedureRun(batteryFire, { ctx: {} });
  assert.equal(run.act({ id: 'use_ice', actor: r1, t: 3 }).kind, 'violation');
});

test('opening an armed door at the gate fires the slide', () => {
  const run = new ProcedureRun(disarmDoors, { ctx: { doors: DOORS, exitDoors: ['L1'] } });
  run.act({ id: 'pa_disarm_doors', actor: purser, t: 1 });
  const r = run.act({ id: 'open_door', target: 'L1', actor: purser, t: 2 });
  assert.equal(r.kind, 'violation');
  assert.equal(r.critical, true);
  assert.equal(r.violation.id, 'slide_fired');
});

test('disarm, cross-check, signal, then the door opens cleanly', () => {
  const run = new ProcedureRun(disarmDoors, { ctx: { doors: DOORS, exitDoors: ['L1'] } });
  run.act({ id: 'pa_disarm_doors', actor: purser, t: 1 });
  run.act({ id: 'disarm_door', target: 'L1', actor: purser, t: 2 });
  run.act({ id: 'disarm_door', target: 'R1', actor: r1, t: 2 });
  run.act({ id: 'crosscheck_door', target: 'L1', actor: r1, t: 3 });
  run.act({ id: 'crosscheck_door', target: 'R1', actor: purser, t: 3 });
  run.act({ id: 'ground_signal', actor: { id: 'ground', role: 'ground' }, t: 4 });
  const r = run.act({ id: 'open_door', target: 'L1', actor: purser, t: 5 });
  assert.equal(r.kind, 'step');
  assert.deepEqual(r.flags, []);
  assert.equal(run.complete, true);
  assert.equal(run.critical, false);
});

test('crew not seated in time is a critical error the moment the deadline passes', () => {
  const run = new ProcedureRun(seated(20), { ctx: { crew: ['c1', 'c2'] } });
  run.act({ id: 'sit_jumpseat', target: 'c1', actor: purser, t: 10 });
  assert.deepEqual(run.tick(20), []);
  const late = run.tick(21);
  assert.equal(late.length, 1);
  assert.equal(late[0].critical, true);
  assert.equal(stepOf(run, 'seat:c2').status, 'missed');
  assert.equal(stepOf(run, 'seat:c1').status, 'ok');
});

test('a skipped optional step costs nothing', () => {
  const run = new ProcedureRun(seated(20), { ctx: { crew: ['c1'] } });
  run.act({ id: 'sit_jumpseat', target: 'c1', actor: purser, t: 5 });
  run.close(30);
  const rep = run.report();
  assert.equal(rep.scores.safety.got, rep.scores.safety.max);
  assert.equal(rep.scores.teamwork, undefined);
});

test('a deadline can count from another step', () => {
  const def = { id: 'x', steps: [{ id: 'a' }, { id: 'b', within: { s: 5, from: 'a' } }] };
  const run = new ProcedureRun(def);
  run.act({ id: 'a', t: 100 });
  assert.deepEqual(run.act({ id: 'b', t: 104 }).flags, []);
  const slow = new ProcedureRun(def);
  slow.act({ id: 'a', t: 100 });
  assert.deepEqual(slow.act({ id: 'b', t: 106 }).flags, ['late']);
});

test('available() lists only the steps whose turn has come', () => {
  const run = new ProcedureRun(armDoors, { ctx: { doors: DOORS } });
  assert.deepEqual(run.available().map((h) => h.key), ['announce']);
  run.act({ id: 'pa_arm_doors', actor: purser, t: 1 });
  assert.deepEqual(run.available().map((h) => h.key), ['arm:L1', 'arm:R1']);
  run.act({ id: 'arm_door', target: 'L1', actor: purser, t: 2 });
  const check = run.available().find((h) => h.key === 'crosscheck:L1');
  assert.deepEqual(check.not, ['c1'], 'the hint says who may not do it');
});

test('names and labels fill in the words in both languages', () => {
  const ctx = { doors: ['L1'], names: { L1: { en: 'front left', th: 'หน้าซ้าย' } } };
  const run = new ProcedureRun(armDoors, { ctx });
  const s = stepOf(run, 'arm:L1');
  assert.equal(s.text.en, 'Arm door front left');
  assert.equal(s.text.th, 'Arm ประตู หน้าซ้าย');
});

test('equipment: the cabin is not "ready" until every zone has had its security search, each by its own crew', () => {
  const ctx = { equipment: ['L1:oxygen'], defects: [], zones: ['zone:fwd', 'zone:rows1'], ownerOf: { 'L1:oxygen': 'L1', 'zone:fwd': 'L1', 'zone:rows1': 'R1' } };
  const run = new ProcedureRun(equipmentCheck, { ctx });
  run.act({ id: 'check_item', target: 'L1:oxygen', actor: purser, t: 1 });
  run.act({ id: 'search_zone', target: 'zone:fwd', actor: purser, t: 2 });
  assert.deepEqual(run.act({ id: 'search_zone', target: 'zone:rows1', actor: purser, t: 3 }).flags, ['wrong_crew'], 'rows 1-4 are the R1 zone, not the Purser one');
  const half = new ProcedureRun(equipmentCheck, { ctx });
  half.act({ id: 'check_item', target: 'L1:oxygen', actor: purser, t: 1 });
  half.act({ id: 'search_zone', target: 'zone:fwd', actor: purser, t: 2 });
  assert.equal(half.act({ id: 'report_cabin_ready', actor: purser, t: 4 }).critical, true, 'ready with a zone unsearched is a false report');
  const clean = new ProcedureRun(equipmentCheck, { ctx });
  clean.act({ id: 'check_item', target: 'L1:oxygen', actor: purser, t: 1 });
  clean.act({ id: 'search_zone', target: 'zone:fwd', actor: purser, t: 2 });
  assert.equal(clean.act({ id: 'search_zone', target: 'zone:rows1', actor: r1, t: 3 }).kind, 'step');
  assert.equal(clean.act({ id: 'report_cabin_ready', actor: purser, t: 4 }).kind, 'step');
  assert.equal(clean.complete, true);
});
