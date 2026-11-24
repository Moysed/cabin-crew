import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CrewSession, STATIONS } from '../src/session.js';
import { createLocalClient } from '../src/local-client.js';
import { SEARCH_ZONES } from '../src/flight.js';

// A human who does every step the rules let their crew member do, the moment it is possible.
function humanActs(session, id, now, { skip = () => false } = {}) {
  const station = session.seatOf(id);
  if (!station || session.phase !== 'flight') return;
  const role = STATIONS.find((s) => s.station === station).role;
  for (let guard = 0; guard < 200; guard++) {
    const mine = session.flight.hints().find((h) => !h.unwise && !skip(h) && !h.quiet && (
      h.cover ? true // (no helper crew: an empty station's job is everyone's)
        : h.by === 'any' ? !h.taken.includes(station)
        : h.by === 'owner' ? h.owner === station
          : h.by === 'self' ? h.target === station
            : typeof h.by === 'object' ? !h.not.includes(station)
              : h.by === role));
    if (!mine) return;
    // the briefing question: the player picks the right choice, the room says it was right
    const q = session.world.briefing.safe[station] ? session.flight.world.aid[station] : session.flight.world.quiz[station]; // (safety first, then first aid)
    const intent = mine.action === 'answer_safety' ? { t: 'act', id: 'answer', target: `${station}:${q.right}` }
      : { t: 'act', id: mine.action, target: mine.target ?? undefined };
    if (mine.action === 'search_zone') { // the search: every compartment in the zone opened, one at a time
      const zone = Object.values(SEARCH_ZONES).find((z) => z.id === mine.target);
      let last = null;
      for (const key of zone.parts) last = session.intent(id, { t: 'part', key, u: 1 }, now);
      if (!last?.searched?.done) return;
      continue;
    }
    const r = session.intent(id, intent, now);
    if (!r.ok) return;
  }
}

// Run a whole session on a fake clock, four ticks a second.
function run(session, each = () => {}) {
  let now = 1000;
  for (let i = 0; i < 40000 && session.phase !== 'debrief'; i++) {
    now += 250;
    session.tick(now);
    each(now);
  }
  return now;
}

test('seats: first in is the Purser, a fifth player has no seat', () => {
  const s = new CrewSession({ seed: 1 });
  assert.equal(s.join('a', 'Ann'), 'L1');
  assert.equal(s.join('b', 'Bo'), 'R1');
  assert.equal(s.join('c', 'Cy'), 'L2');
  assert.equal(s.join('d', 'Di'), 'R2');
  assert.equal(s.join('e', 'Ed'), null);
  assert.deepEqual(s.intent('b', { t: 'seat', station: 'L1' }, 0), { ok: false, reason: 'taken' });
  s.leave('d');
  assert.deepEqual(s.intent('e', { t: 'seat', station: 'R2' }, 0), { ok: true });
  assert.equal(s.seatOf('e'), 'R2');
  assert.equal(s.snapshot(0).seats.find((x) => x.station === 'R2').playerName, 'Ed');
});

test('requests are refused when they make no sense', () => {
  const s = new CrewSession({ seed: 1 });
  s.join('a', 'Ann');
  assert.equal(s.intent('a', { t: 'act', id: 'arm_door', target: 'L1' }, 0).reason, 'not_now', 'no flight yet');
  assert.equal(s.intent('zz', { t: 'start' }, 0).reason, 'unknown', 'not in the room');
  assert.equal(s.intent('a', { t: 'again' }, 0).reason, 'not_now');
  assert.equal(s.intent('a', { t: 'skip' }, 0).reason, 'not_now', 'skip is a dev switch');
  assert.equal(s.intent('a', { t: 'start' }, 1000).ok, true);
  assert.equal(s.intent('a', { t: 'act', id: 'arm_door', target: 'L1' }, 1100).reason, 'not_now', 'doors are not being armed yet');
  assert.equal(s.intent('a', { t: 'act', id: 5 }, 1100).reason, 'bad_action');
  assert.equal(s.intent('a', { t: 'seat', station: 'R1' }, 1100).reason, 'not_now', 'no seat changes in flight');
});

test("solo: one player does every station's jobs and flies a clean flight", () => {
  const s = new CrewSession({ seed: 21 });
  s.join('a', 'Ann');
  s.intent('a', { t: 'start' }, 1000);
  run(s, (now) => humanActs(s, 'a', now));
  assert.equal(s.phase, 'debrief');
  assert.deepEqual(s.result.criticals, []);
  assert.equal(s.result.grade, 'pass');
  assert.equal(s.result.scores.safety, 1);
});

test('four players fly a clean flight with no helpers', () => {
  const s = new CrewSession({ seed: 22 });
  const ids = ['a', 'b', 'c', 'd'];
  ids.forEach((id) => s.join(id, id));
  s.intent('a', { t: 'start' }, 1000);
  const helped = [];
  run(s, (now) => {
    ids.forEach((id) => humanActs(s, id, now));
    helped.push(...s.flush().events.filter((e) => e.type === 'helper'));
  });
  assert.equal(s.result.stars, 3);
  assert.deepEqual(helped, [], 'no helper crew when every station has a player');
});

test('a player who does nothing: nobody does it for them, the flight fails', () => {
  const s = new CrewSession({ seed: 23 });
  s.join('a', 'Ann');
  s.intent('a', { t: 'start' }, 1000);
  let armed = null;
  let seated = null;
  run(s, () => {
    if (s.flight.phase?.id === 'takeoff' && !armed) armed = structuredClone(s.world.doors);
    if (s.flight.phase?.id === 'cruise' && !seated) seated = { ...s.world.seated };
  });
  assert.equal(armed.L1.armed, false, 'the Purser never made the call, so nobody armed on a call');
  assert.deepEqual(seated, {}, 'no helper crew sat down: nobody plays those stations');
  assert.equal(s.result.grade, 'fail');
  assert.ok(s.result.criticals.every((c) => /seat:L1/.test(c.key)), 'only the player was not seated');
});

test('the cabin state follows what the crew do', () => {
  const s = new CrewSession({ seed: 24, dev: true });
  s.join('a', 'Ann');
  s.join('b', 'Bo');
  let now = 1000;
  s.intent('a', { t: 'start' }, now);
  assert.equal(s.world.doors.L1.open, true, 'L1 stands open for boarding');
  while (s.flight.phase.id !== 'doors') { now += 250; s.tick(now); s.intent('a', { t: 'skip' }, now); }
  assert.equal(s.world.doors.L1.open, false, 'shut when boarding ends');
  assert.equal(s.intent('a', { t: 'act', id: 'pa_arm_doors' }, now).ok, true);
  const r = s.intent('b', { t: 'act', id: 'arm_door', target: 'R1' }, now);
  assert.deepEqual(r, { ok: true, kind: 'step', flags: [] });
  assert.equal(s.world.doors.R1.armed, true);
  assert.equal(s.intent('b', { t: 'act', id: 'arm_door', target: 'L1' }, now).flags[0], 'wrong_crew');
  const did = s.flush().events.filter((e) => e.type === 'did');
  assert.equal(did.at(-1).crew, 'R1');
  assert.equal(did.at(-1).player, 'b');
});

test('opening an armed door at the gate fires the slide for everyone to see', () => {
  const s = new CrewSession({ seed: 25 });
  s.join('a', 'Ann');
  s.intent('a', { t: 'start' }, 1000);
  let fired = false;
  run(s, (now) => {
    if (!fired && s.flight.hints().some((h) => h.run === 'disarm_doors')) {
      fired = true;
      assert.equal(s.intent('a', { t: 'act', id: 'open_door', target: 'L1' }, now).kind, 'violation');
      assert.deepEqual(s.world.doors.L1, { armed: true, open: true, slide: true });
    }
    humanActs(s, 'a', now, { skip: (h) => fired && h.run === 'disarm_doors' && h.action === 'open_door' });
  });
  assert.equal(s.result.grade, 'fail');
  assert.equal(s.result.criticals[0].id, 'slide_fired');
  assert.ok(s.rows.find((r) => r.critical).what.th.includes('สไลด์'));
});

test("a player who leaves mid-flight: the one left does both stations' jobs", () => {
  const s = new CrewSession({ seed: 26 });
  s.join('a', 'Ann');
  s.join('b', 'Bo');
  s.intent('a', { t: 'start' }, 1000);
  let left = false;
  run(s, (now) => {
    if (!left && s.flight.phase?.id === 'doors') { left = true; s.leave('b'); }
    humanActs(s, 'a', now);
    if (!left) humanActs(s, 'b', now);
  });
  assert.equal(s.result.criticals.length, 0);
  assert.equal(s.result.scores.safety, 1);
});

test('the snapshot is plain data, small enough to send often, and "again" goes back to the lobby', () => {
  const s = new CrewSession({ seed: 27 });
  s.join('a', 'Ann');
  s.intent('a', { t: 'start' }, 1000);
  let biggest = 0;
  const now = run(s, (t) => {
    humanActs(s, 'a', t);
    const snap = s.snapshot(t);
    const size = JSON.stringify(snap).length;
    biggest = Math.max(biggest, size);
    assert.deepEqual(JSON.parse(JSON.stringify(snap)), snap);
  });
  assert.ok(biggest < 24000, `largest snapshot ${biggest} bytes`);
  const end = s.snapshot(now);
  assert.equal(end.phase, 'debrief');
  assert.equal(end.result.stars, 3);
  assert.equal(s.intent('a', { t: 'again' }, now).ok, true);
  assert.equal(s.snapshot(now).phase, 'lobby');
  assert.equal(s.snapshot(now).flight, null);
  assert.equal(s.seatOf('a'), 'L1', 'seats are kept for the next flight');
});

test('the in-tab client has the session client shape', async () => {
  let now = 5000;
  const client = createLocalClient({ session: new CrewSession({ seed: 28 }), id: 'me', name: 'Mond', clock: () => now, tickMs: 5 });
  const states = [];
  const events = [];
  client.on('state', (st) => states.push(st)).on('events', (ev) => events.push(...ev));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(states.at(-1).phase, 'lobby');
  assert.equal(states.at(-1).seats[0].player, 'me');
  assert.equal(client.send({ t: 'start' }).ok, true);
  assert.equal(client.state.phase, 'flight');
  now += 65000; // (the briefing is 60 s)
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(events.some((e) => e.type === 'phase' && e.id === 'preflight'), 'the clock moved the flight on');
  assert.ok(client.state.flight.hints.length > 0);
  assert.ok(client.state.flight.hints[0].text.th);
  client.close();
});

test('the security search: opening the compartments one by one searches the zone; a click on "search" alone does not', () => {
  const s = new CrewSession({ seed: 7, dev: true });
  let now = 1000;
  s.join('a', 'Ann');
  s.intent('a', { t: 'start' }, now);
  s.intent('a', { t: 'skip' }, now); // (the briefing: on to pre-flight)
  assert.equal(s.flight.phase.id, 'preflight');
  assert.equal(s.intent('a', { t: 'act', id: 'search_zone', target: 'zone:fwd' }, now).reason, 'bad_action', 'no searching by saying so');
  const zone = SEARCH_ZONES.L1;
  let r = null;
  for (const [i, key] of zone.parts.entries()) {
    r = s.intent('a', { t: 'part', key, u: 1 }, now);
    if (i < zone.parts.length - 1) { assert.equal(r.searched.seen, i + 1); assert.ok(!s.world.searched['zone:fwd'], 'not before the last one'); }
  }
  assert.equal(r.searched.done, true);
  assert.equal(s.world.searched['zone:fwd'], true);
  assert.equal(s.intent('a', { t: 'part', key: zone.parts[0], u: 0 }, now).searched, undefined, 'shutting one is not searching');
});
