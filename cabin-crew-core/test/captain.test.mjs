// The Captain's warning: only the Purser is told that turbulence is coming. What the crew get
// ready before it begins counts, and the debrief says whether the warning reached them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Flight, TURBULENCE_WARN } from '../src/flight.js';
import { CrewSession } from '../src/session.js';
import { blankTally, crewReport } from '../src/awards.js';
import { TURBULENCE_WARNING } from '../src/procedures/index.js';

const PURSER = { id: 'L1', role: 'purser', station: 'L1' };
const FA = { id: 'R1', role: 'fa', station: 'R1' };
const CREW = [PURSER, FA, { id: 'L2', role: 'fa', station: 'L2' }, { id: 'R2', role: 'fa', station: 'R2' }];

// A flight with nobody doing anything, moved to a moment in the cruise.
function flightAt(seed, when) {
  const f = new Flight({ seed, crew: CREW });
  f.start(0);
  const turb = f.entries.find((e) => e.key === 'turbulence');
  const at = when(turb);
  for (let t = 1; t <= at; t++) f.tick(t);
  return { f, turb };
}

test('the warning comes before the turbulence, and its steps can be done from then on', () => {
  const { f, turb } = flightAt(12, (e) => e.warnAt + 2);
  assert.equal(turb.opensAt - turb.warnAt, TURBULENCE_WARN);
  assert.equal(turb.state, 'warned');
  const hints = f.hints().filter((h) => h.run === 'turbulence');
  assert.deepEqual(hints.map((h) => h.action).sort(), ['brake_cart', 'fasten_belt', 'fasten_belt', 'fasten_belt', 'pa_seatbelts']);
  assert.ok(hints.every((h) => h.quiet), 'not begun yet: only the Purser has been told');
  assert.ok(f.hints().filter((h) => h.run !== 'turbulence').every((h) => !h.quiet));

  const brake = f.act({ id: 'brake_cart', actor: FA });
  assert.equal(brake.kind, 'step');
  assert.equal(brake.ahead, true);
  assert.deepEqual(brake.flags, []);
  // the rule against hot drinks sleeps until the cabin shakes
  const coffee = f.world.service.orders.find((o) => o.drink === 'coffee');
  if (coffee) {
    for (const id of ['brew_coffee', 'fill_pot']) f.act({ id, actor: FA }); // (made in the galley first)
    assert.equal(f.act({ id: 'serve_coffee', target: coffee.seat, actor: FA }).kind, 'step');
  }

  // it begins: what was done stays done, the rest is on the clock, and the rule is awake
  const out = [];
  for (let t = f.t + 1; t <= turb.opensAt; t++) out.push(...f.tick(t));
  assert.deepEqual(out.filter((e) => e.run === 'turbulence').map((e) => e.type), ['open']);
  assert.equal(turb.state, 'open');
  assert.equal(turb.run.steps.find((s) => s.key === 'brake').status, 'done');
  assert.ok(f.hints().filter((h) => h.run === 'turbulence').every((h) => !h.quiet && h.action !== 'brake_cart'));
  assert.equal(f.act({ id: 'serve_coffee', target: 'nobody', actor: FA }).kind, 'violation');
});

test('a crew that had everything ready: the turbulence still lasts its time, and nothing was late', () => {
  const { f, turb } = flightAt(12, (e) => e.warnAt + 1);
  f.act({ id: 'pa_seatbelts', actor: PURSER });
  f.act({ id: 'brake_cart', actor: FA });
  for (const seat of f.world.turbulence.unbelted) f.act({ id: 'fasten_belt', target: seat, actor: FA });
  assert.equal(turb.run.complete, true);
  assert.equal(turb.state, 'warned', 'done, and it has not even begun');
  for (let t = f.t + 1; t < turb.closesAt; t++) f.tick(t);
  assert.equal(turb.state, 'open', 'the cabin shakes for as long as the turbulence lasts');
  f.tick(turb.closesAt);
  assert.equal(turb.state, 'closed');
  const w = f.warning();
  assert.deepEqual([w.lead, w.total, w.ahead], [TURBULENCE_WARN, 5, 5]);
  assert.deepEqual(w.by, ['L1', 'R1', 'R1', 'R1', 'R1']);
  assert.ok(turb.run.report().steps.every((s) => s.status === 'ok'));
});

test('a warning nobody acted on: everything is still to do when it begins', () => {
  const { f, turb } = flightAt(12, (e) => e.opensAt + 1);
  assert.equal(turb.state, 'open');
  const w = f.warning();
  assert.equal(w.ahead, 0);
  assert.equal(w.row.key, 'turbulence/warning');
  assert.match(w.row.what.en, /30 s ahead/);
  assert.match(w.row.what.th, /30 วินาที/);
  for (const words of [TURBULENCE_WARNING.what, TURBULENCE_WARNING.why]) assert.doesNotMatch(words.th, /,/);
  assert.equal(new Flight({ seed: 11 }).warning(), null, 'no warning before the flight gets there');
});

// Two players and two helpers, the clock moved to just after the Captain's call.
function roomAtWarning(seed) {
  const s = new CrewSession({ seed });
  s.join('a', 'Ann');
  s.join('b', 'Bo');
  let now = 1000;
  s.intent('a', { t: 'start' }, now);
  s.flush();
  const events = [];
  while (!s.world.captain && s.phase === 'flight') { now += 250; s.tick(now); events.push(...s.flush().events); }
  return { s, now, events };
}

test('in a room: the Purser gets the call, the helpers wait, and what the crew get ready is kept', () => {
  const r = roomAtWarning(51);
  const { s } = r;
  let { now } = r;
  assert.equal(s.world.captain.id, 'turbulence_soon');
  assert.equal(s.world.captain.until - s.world.captain.at, TURBULENCE_WARN);
  assert.equal(s.world.turbulence.soon, true);
  const snap = s.snapshot(now);
  assert.ok(snap.flight.hints.filter((h) => h.run === 'turbulence').every((h) => h.quiet === true));
  assert.ok(!snap.flight.runs.some((x) => x.key === 'turbulence'), 'it is not an open procedure yet');

  // the Purser tells Bo, and Bo gets on with it
  const seat = s.world.turbulence.unbelted[0].seat;
  assert.deepEqual(s.intent('b', { t: 'act', id: 'fasten_belt', target: seat }, now), { ok: true, kind: 'step', flags: [] });
  assert.equal(s.intent('b', { t: 'act', id: 'brake_cart' }, now).ok, true);
  assert.equal(s.world.turbulence.unbelted[0].fastened, true);
  assert.equal(s.world.turbulence.cartBraked, true);
  // a passenger asked how they are does not talk about a bumpy ride yet
  const pax = s.flight.world.passengers.find((p) => s.talk.has(p));
  const said = s.intent('a', { t: 'talk', seat: pax, q: 'greet' }, now);
  assert.equal(said.ok, true);

  const helped = [];
  while (s.world.turbulence?.soon) { now += 250; s.tick(now); helped.push(...s.flush().events.filter((e) => e.type === 'helper' && /fasten_belt|brake_cart|pa_seatbelts/.test(e.action))); }
  assert.deepEqual(helped, [], 'the helper crew were not told: they do nothing until it begins');
  assert.equal(s.world.turbulence.soon, false);
  assert.equal(s.world.captain, null);
  assert.equal(s.world.turbulence.unbelted[0].fastened, true, 'the belt Bo fastened is still fastened');
  assert.equal(s.world.turbulence.cartBraked, true);

  while (s.phase === 'flight') { now += 250; s.tick(now); }
  assert.deepEqual(s.result.warning, { lead: TURBULENCE_WARN, total: 5, ahead: 2 });
  assert.equal(s.tally.L1.relayed, 2);
  assert.equal(s.tally.L1.kept, 0);
  assert.ok(!s.rows.some((row) => row.key === 'turbulence/warning'));
});

test('in a room: a warning that stays with the Purser is in the debrief, on the Purser\'s card', () => {
  const { s } = roomAtWarning(52);
  let now = 10 ** 6;
  while (s.phase === 'flight') { now += 250; s.tick(now); }
  assert.deepEqual(s.result.warning, { lead: TURBULENCE_WARN, total: 5, ahead: 0 });
  const row = s.rows.find((x) => x.key === 'turbulence/warning');
  assert.ok(row && row.why.th && row.what.en);
  assert.equal(s.result.crew.find((c) => c.station === 'L1').award.id, 'secret');
  assert.notEqual(s.result.crew.find((c) => c.station === 'R1').award.id, 'secret');
});

test('awards: the Purser who passed the warning on, and the one who did not', () => {
  const tally = (station, over) => ({ station, ...blankTally(), player: station, name: station, did: 12, ...over });
  const told = crewReport([tally('L1', { relayed: 3 }), tally('R1', {})]).crew;
  assert.equal(told[0].award.id, 'crier');
  assert.match(told[0].award.line.th, /3 อย่าง/);
  const kept = crewReport([tally('L1', { kept: 1, acts: { extinguish: 1 } }), tally('R1', {})]).crew;
  assert.equal(kept[0].award.id, 'secret');
  assert.deepEqual(kept[0].also.map((x) => x.en), ['Firefighter', 'By the Book']);
});

test('clear-air turbulence: nothing on the forecast, no call to the Purser before, it simply starts', () => {
  const f = new Flight({ seed: 11, crew: CREW });
  f.start(0);
  assert.equal(f.world.turbulence.forecast, false);
  assert.equal(f.world.story.turb, null, 'no window at the briefing');
  assert.match(f.world.story.captain[1].en, /clear-air turbulence comes without warning/);
  const turb = f.entries.find((e) => e.key === 'turbulence');
  assert.equal(turb.warnAt, null, 'the Captain cannot warn of what nobody can see');
});

test('forecast turbulence: the Captain gives a window around when it comes, not the minute', () => {
  for (const seed of [12, 51, 52, 4, 9]) {
    const f = new Flight({ seed, crew: CREW });
    f.start(0);
    const w = f.world.story.turb;
    assert.ok(w && w.to - w.from >= 10, `seed ${seed}: a window, not a minute: ${JSON.stringify(w)}`);
    assert.notEqual(f.entries.find((e) => e.key === 'turbulence').warnAt, null, 'and the call to the Purser before');
  }
});
