import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CrewSession, STATIONS } from '../src/session.js';
import { createLocalClient } from '../src/local-client.js';
import { SEARCH_ZONES, isLookKey } from '../src/flight.js';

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
      for (const key of zone.parts) last = session.intent(id, isLookKey(key) ? { t: 'look', key } : { t: 'part', key, u: 1 }, now);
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

test('the security search covers seat pockets, under the seats and the lavatories, looked at one by one', () => {
  const s = new CrewSession({ seed: 7, dev: true });
  const now = 1000;
  s.join('a', 'Ann');
  s.intent('a', { t: 'start' }, now);
  s.intent('a', { t: 'skip' }, now);
  assert.ok(SEARCH_ZONES.R1.parts.includes('pocket:1:-1') && SEARCH_ZONES.R1.parts.includes('under:4:1'), 'rows 1-4: pockets and under the seats');
  assert.ok(SEARCH_ZONES.L2.parts.includes('pocket:8:1') && !SEARCH_ZONES.L2.parts.includes('pocket:4:1'));
  assert.ok(SEARCH_ZONES.R2.parts.includes('lav:D') && SEARCH_ZONES.R2.parts.includes('lav:E'), 'aft: both lavatories');
  assert.equal(s.intent('a', { t: 'look', key: 'bin:1:1' }, now).reason, 'bad_target', 'a bin is opened, not looked at');
  assert.equal(s.intent('a', { t: 'look', key: 'lav:Z' }, now).reason, 'bad_target');
  assert.equal(s.intent('a', { t: 'part', key: 'pocket:1:1', u: 1 }, now).reason, 'bad_target', 'a pocket is not a cabin part');
  const zone = SEARCH_ZONES.R1;
  const looks = zone.parts.filter(isLookKey);
  assert.equal(looks.length, 16);
  s.flush();
  s.intent('a', { t: 'look', key: looks[0] }, now);
  assert.equal(s.flush().changed, true, 'a look changes the snapshot');
  assert.deepEqual(s.snapshot(now).flight.world.opened['zone:rows1'], [looks[0]]);
  let r = null;
  for (const key of zone.parts) r = s.intent('a', isLookKey(key) ? { t: 'look', key } : { t: 'part', key, u: 1 }, now);
  assert.equal(r.searched.done, true);
  assert.equal(s.world.searched['zone:rows1'], true);
  assert.equal(s.intent('a', { t: 'look', key: looks[0] }, now).ok, false, 'a searched zone counts no more');
  // the bins alone do not search rows 1-4 any more
  const s2 = new CrewSession({ seed: 7, dev: true });
  s2.join('a', 'Ann'); s2.intent('a', { t: 'start' }, now); s2.intent('a', { t: 'skip' }, now);
  for (const key of zone.parts.filter((k) => !isLookKey(k))) r = s2.intent('a', { t: 'part', key, u: 1 }, now);
  assert.ok(!r.searched.done && !s2.world.searched['zone:rows1'], 'bins only: not searched');
});

// ------------------------------------------------------------------ someone in the way in the aisle (Mond 2026-11-25)
/** A dev room in boarding, its clock moved to boarding second t. */
function boardingAt(seed, t) {
  const s = new CrewSession({ seed, dev: true });
  s.join('a', 'Ann');
  s.join('b', 'Bo');
  let now = 1000;
  s.intent('a', { t: 'start' }, now);
  while (s.flight.phase.id !== 'boarding') s.intent('a', { t: 'skip' }, now);
  now += (t - (s.flight.t - s.flight.phaseStart.boarding)) * 1000;
  s.tick(now);
  return { s, now };
}

test('aside: the mix-up passenger standing in the aisle steps into a free row when asked', () => {
  const { s, now } = boardingAt(1729, 5);
  assert.equal(s.intent('a', { t: 'aside', target: 'stand:1A' }, now).reason, 'not_now', 'no mix-up yet');
  const fw = s.flight.world, X = fw.mixup.seat;
  const later = now + (fw.mixup.at + 10 - 5) * 1000;
  s.tick(later);
  const m = s.world.boarding.mixup;
  assert.ok(m && !m.aside);
  assert.equal(s.intent('a', { t: 'aside', target: X }, later).reason, 'bad_target', 'the one in the seat is not in the way');
  assert.equal(s.intent('a', { t: 'aside', target: 'stand:9Z' }, later).reason, 'bad_target');
  assert.equal(s.intent('z', { t: 'aside', target: `stand:${X}` }, later).ok, false, 'not a player');
  s.flush();
  const r = s.intent('b', { t: 'aside', target: `stand:${X}` }, later);
  assert.equal(r.ok, true);
  assert.equal(r.kind, 'aside');
  // a free aisle seat: nobody sits there or is shown there; across the aisle in their own row first, else a row behind
  const used = new Set([...fw.passengers, ...fw.exitRow.unfit.map((u) => u.to), fw.mixup.to]);
  assert.ok(/^\d+[CD]$/.test(r.to) && !used.has(r.to), `a free aisle seat: ${r.to}`);
  assert.ok(parseInt(r.to, 10) >= parseInt(X, 10), 'their own row or one behind: never back through the queue');
  const block = (s) => (s.endsWith('C') ? 'ABC' : 'DEF').split('').map((l) => `${parseInt(s, 10)}${l}`);
  assert.ok(block(r.to).every((x) => !used.has(x)), `nobody has to get past them there: ${r.to}`);
  // a flight with no free aisle seat at or behind the row: the legroom across the aisle in their own row
  for (let seed = 1; seed < 400; seed++) {
    const { s: s2, now: n2 } = boardingAt(seed, 5);
    const f2 = s2.flight.world, X2 = f2.mixup.seat, row2 = parseInt(X2, 10);
    const used2 = new Set([...f2.passengers, ...f2.exitRow.unfit.map((u) => u.to), f2.mixup.to]);
    const free2 = [...Array(8).keys()].map((i) => i + 1).filter((r2) => r2 >= row2).flatMap((r2) => [`${r2}C`, `${r2}D`]).filter((x) => !used2.has(x) && x !== `${row2}${'ABC'.includes(X2.slice(-1)) ? 'C' : 'D'}`);
    if (free2.length) continue;
    const t2 = n2 + (f2.mixup.at + 3 - 5) * 1000;
    s2.tick(t2);
    const r2 = s2.intent('a', { t: 'aside', target: `stand:${X2}` }, t2);
    assert.equal(r2.to, `${row2}${'ABC'.includes(X2.slice(-1)) ? 'D' : 'C'}`, `seed ${seed}: across the aisle in row ${row2}`);
    break;
  }
  assert.deepEqual(s.world.boarding.mixup.aside, { at: s.flight.t, to: r.to, crew: 'R1' });
  const ev = s.flush();
  assert.ok(ev.changed && ev.events.some((e) => e.type === 'aside' && e.target === `stand:${X}` && e.to === r.to && e.crew === 'R1'), 'every screen hears of it');
  assert.equal(s.snapshot(later).flight.world.boarding.mixup.aside.to, r.to, 'in the snapshot');
  assert.equal(s.intent('a', { t: 'aside', target: `stand:${X}` }, later).kind, 'repeat', 'asked once is enough');
  // their seat is still sorted out the usual way, from where they stand
  s.intent('a', { t: 'act', id: 'check_boarding_pass', target: `sit:${X}` }, later);
  s.intent('a', { t: 'act', id: 'check_boarding_pass', target: `stand:${X}` }, later);
  assert.equal(s.intent('a', { t: 'act', id: 'reseat_passenger', target: fw.mixup.wrong }, later).kind, 'step');
  assert.equal(s.world.boarding.mixup.resolved, true);
  assert.equal(s.world.boarding.mixup.aside.to, r.to, 'the row they stepped into is kept');
  assert.equal(s.intent('a', { t: 'aside', target: `stand:${X}` }, later).reason, 'not_now', 'sorted out: nothing to ask');
});

test('aside: sorting out the mix-up makes the one in the aisle make way, and it is only for boarding', () => {
  const { s, now } = boardingAt(1729, 5);
  const fw = s.flight.world, X = fw.mixup.seat;
  const later = now + (fw.mixup.at + 10 - 5) * 1000;
  s.tick(later);
  s.intent('a', { t: 'act', id: 'check_boarding_pass', target: `sit:${X}` }, later);
  s.intent('a', { t: 'act', id: 'check_boarding_pass', target: `stand:${X}` }, later);
  s.intent('a', { t: 'act', id: 'reseat_passenger', target: fw.mixup.wrong }, later);
  const m = s.world.boarding.mixup;
  assert.ok(m.resolved && m.aside && m.aside.crew === null && m.aside.at === m.movedAt, `made way on their own: ${JSON.stringify(m.aside)}`);
  const d = boardingAt(1729, 5);
  while (d.s.flight.phase.id === 'boarding') d.s.intent('a', { t: 'skip' }, d.now);
  assert.equal(d.s.intent('a', { t: 'aside', target: `stand:${X}` }, d.now).reason, 'not_now', 'after boarding');
});

test('the oversized bag says when it stood in the aisle and when the crew took it', () => {
  const { s, now } = boardingAt(1729, 5);
  const fw = s.flight.world;
  const later = now + (fw.bag.at + 3 - 5) * 1000;
  s.tick(later);
  const b = s.world.boarding.bag;
  assert.equal(b.state, 'aisle');
  assert.equal(b.since, s.flight.phaseStart.boarding + fw.bag.at);
  assert.equal(b.takenAt, null);
  s.intent('a', { t: 'act', id: 'tag_bag' }, later + 2000);
  assert.equal(s.world.boarding.bag.takenAt, s.flight.t, 'taken out of the aisle when tagged');
  const at = s.world.boarding.bag.takenAt;
  s.intent('a', { t: 'act', id: 'bag_to_door' }, later + 5000);
  assert.equal(s.world.boarding.bag.takenAt, at, 'handed out: still the time it left the aisle');
});

test('the oversized bag says when it was handed to the ground staff (screens walk them off with it from then)', () => {
  const { s, now } = boardingAt(1729, 5);
  const fw = s.flight.world;
  const later = now + (fw.bag.at + 3 - 5) * 1000;
  s.tick(later);
  assert.equal(s.world.boarding.bag.handedAt, null, 'still in the aisle');
  s.intent('a', { t: 'act', id: 'tag_bag' }, later + 2000);
  assert.equal(s.world.boarding.bag.handedAt, null, 'tagged, not handed over yet');
  s.intent('a', { t: 'act', id: 'bag_to_door' }, later + 9000);
  const b = s.world.boarding.bag;
  assert.equal(b.state, 'gone');
  assert.equal(b.handedAt, s.flight.t, 'the flight second it went out of the door');
  assert.ok(b.handedAt > b.takenAt, 'after it was taken out of the aisle');
  s.tick(later + 15000);
  assert.equal(s.world.boarding.bag.handedAt, b.handedAt, 'and it stays that time');
});
