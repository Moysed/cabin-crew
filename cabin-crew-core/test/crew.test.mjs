// Playing as a team: the pile-up that grows with the number of real players, and the
// debrief that says who did what.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Flight, makeWorld, DEFAULT_CREW, PEAK, PHASES } from '../src/flight.js';
import { playFlight } from '../src/bot.js';
import { CrewSession, STATIONS } from '../src/session.js';
import { AWARDS, blankTally, crewReport } from '../src/awards.js';

const CRUISE = PHASES.find((p) => p.id === 'cruise').s;

// A human who does every step the rules let their crew member do, the moment it is possible.
function humanActs(session, id, now, { skip = () => false } = {}) {
  const station = session.seatOf(id);
  if (!station || session.phase !== 'flight') return;
  const role = STATIONS.find((s) => s.station === station).role;
  for (let guard = 0; guard < 200; guard++) {
    const mine = session.flight.hints().find((h) => !h.unwise && !skip(h) && (
      h.by === 'any' ? !h.taken.includes(station)
        : h.by === 'owner' ? h.owner === station
          : h.by === 'self' ? h.target === station
            : typeof h.by === 'object' ? !h.not.includes(station)
              : h.by === role));
    if (!mine) return;
    const r = session.intent(id, { t: 'act', id: mine.action, target: mine.target ?? undefined }, now);
    if (!r.ok) return;
  }
}

function run(session, each = () => {}) {
  let now = 1000;
  for (let i = 0; i < 40000 && session.phase !== 'debrief'; i++) {
    now += 250;
    session.tick(now);
    each(now);
  }
  return now;
}

function crewOf(n, seed) {
  const s = new CrewSession({ seed });
  const ids = ['a', 'b', 'c', 'd'].slice(0, n);
  ids.forEach((id, i) => s.join(id, ['Ann', 'Bo', 'Cy', 'Di'][i]));
  s.intent('a', { t: 'start' }, 1000);
  return { s, ids };
}

test('one player: the flight is the flight it always was, with no pile-up', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const w = makeWorld(seed, DEFAULT_CREW, 1);
    assert.deepEqual(w, makeWorld(seed));
    assert.equal(w.peak, undefined);
    assert.equal(w.calls.length, 2);
  }
  assert.equal(new Flight({ seed: 3 }).peak(), null);
});

test('more players: more lands on the fire, and there is still time to deal with all of it', () => {
  for (const load of [2, 3, 4]) {
    for (let seed = 1; seed <= 40; seed++) {
      const w = makeWorld(seed, DEFAULT_CREW, load);
      const plan = PEAK[load];
      assert.deepEqual(w, makeWorld(seed, DEFAULT_CREW, load), 'the same seed and crew size, the same flight');
      assert.equal(w.peak.at, w.fire.at);
      assert.ok(w.fire.at >= 70 && w.fire.at < 150, `load ${load} seed ${seed}: the fire is in the middle of the cruise`);
      assert.equal(w.calls.length, 2 + plan.calls.length);
      const rush = w.calls.filter((c) => c.peak);
      assert.ok(rush.every((c) => c.at > w.fire.at && c.at < w.peak.until), 'the extra call bells ring while the fire burns');
      assert.ok(rush.every((c) => CRUISE - c.at >= 90), 'a call bell has time to be answered and served before landing');
      const t = w.turbulence.at;
      if (plan.turbulence == null) assert.ok(t + 50 < w.fire.at || t > w.peak.until, `load ${load} seed ${seed}: turbulence stays clear of the fire`);
      else assert.ok(t > w.fire.at && t < w.peak.until && t + 50 < CRUISE, `load ${load} seed ${seed}: turbulence comes during the fire`);
      const used = [w.mixup.seat, w.bag.seat, ...w.service.orders.map((o) => o.seat), ...w.calls.map((c) => c.seat), ...w.turbulence.unbelted];
      assert.equal(new Set(used).size, used.length, 'one passenger, one trouble');
      assert.ok(used.every((s) => w.passengers.includes(s)));
    }
  }
});

test('four players: fire, turbulence and call bells are open at the same moment, and a perfect crew still flies clean', () => {
  const flight = new Flight({ seed: 9, load: 4 });
  // a crew that only watches: every trouble stays open for as long as it lasts
  const idle = new Flight({ seed: 9, load: 4 });
  let most = 0;
  playFlight(idle, {
    perfect: false,
    each: (f) => {
      const open = f.entries.filter((e) => e.state === 'open').map((e) => e.key);
      if (open.includes('battery_fire') && open.includes('turbulence')) most = Math.max(most, open.filter((k) => k.startsWith('call_')).length);
    },
  });
  assert.ok(most >= 2, 'two call bells rang while the cabin shook and the fire burned');
  playFlight(flight);
  const res = flight.result();
  assert.deepEqual(res.criticals, []);
  assert.equal(res.scores.safety, 1);
  const peak = flight.peak();
  assert.ok(peak.runs.length >= 4, 'the fire, the turbulence and at least two call bells');
  assert.equal(peak.runs[0].key, 'battery_fire');
  assert.equal(peak.ok, peak.total);
  assert.ok(peak.runs.every((r) => r.title.en && r.title.th));
});

test('a room counts its real players when the flight starts', () => {
  for (const n of [1, 2, 3, 4]) {
    const { s } = crewOf(n, 30 + n);
    assert.equal(s.flight.load, n);
    assert.equal(s.snapshot(1000).flight.load, n);
    assert.equal(s.flight.world.calls.length, 2 + (PEAK[n]?.calls.length ?? 0));
    assert.equal(s.talk.report().total, 4, `${n} players: there are still passengers free for the four hidden problems`);
  }
});

test('debrief: every player has a card and an award of their own', () => {
  const { s, ids } = crewOf(4, 41);
  run(s, (now) => ids.forEach((id) => humanActs(s, id, now)));
  const r = s.result;
  assert.equal(r.load, 4);
  assert.equal(r.helpers, 0);
  assert.deepEqual(r.crew.map((c) => c.station), ['L1', 'R1', 'L2', 'R2']);
  assert.deepEqual(r.crew.map((c) => c.name), ['Ann', 'Bo', 'Cy', 'Di']);
  assert.equal(new Set(r.crew.map((c) => c.award.id)).size, 4, 'no two players share an award');
  for (const c of r.crew) {
    assert.ok(c.did > 5, `${c.name} did their share`);
    assert.ok(c.award.title.en && c.award.title.th && c.award.line.en && c.award.line.th);
    assert.doesNotMatch(c.award.line.en + c.award.line.th, /\{n\}/);
  }
  assert.ok(r.peak.total > 0 && r.peak.ok <= r.peak.total);
  assert.ok(JSON.stringify(s.snapshot(0)).length < 30000);
});

test('debrief: the slip is on the card of the one who made it, the work on the cards of those who did it', () => {
  const { s, ids } = crewOf(3, 42);
  let fired = false;
  run(s, (now) => {
    if (!fired && s.flight.hints().some((h) => h.run === 'disarm_doors')) {
      fired = true;
      s.intent('b', { t: 'act', id: 'open_door', target: 'R1' }, now); // Bo opens an armed door
    }
    // Cy stands and watches. Ann and Bo work.
    for (const id of ['a', 'b']) humanActs(s, id, now, { skip: (h) => fired && h.run === 'disarm_doors' && h.action === 'open_door' });
  });
  const by = Object.fromEntries(s.result.crew.map((c) => [c.name, c]));
  assert.equal(by.Bo.award.id, 'slide');
  assert.ok(by.Bo.slips >= 1);
  assert.equal(by.Cy.award.id, 'sightseer');
  assert.equal(by.Cy.did, 0);
  assert.notEqual(by.Ann.award.id, 'slide');
  assert.equal(s.result.helpers, 0, 'no helper crew: R2 is empty and its jobs fell to the players');
  const slide = s.rows.find((row) => row.critical && /slide_fired/.test(row.key));
  assert.equal(slide.by, 'R1', 'the row says who did it');
  assert.ok(by.Bo.also.length <= 2);
  assert.equal(ids.length, 3);
});

test("debrief: a solo player gets one card and does the whole crew's jobs", () => {
  const { s } = crewOf(1, 43);
  run(s, (now) => humanActs(s, 'a', now));
  assert.equal(s.result.crew.length, 1);
  assert.equal(s.result.peak, null);
  assert.equal(s.result.helpers, 0);
  assert.ok(s.result.crew[0].did > 30);
});

test('awards: written in both languages, and shared out one each', () => {
  const ids = new Set();
  for (const a of AWARDS) {
    assert.ok(!ids.has(a.id), a.id);
    ids.add(a.id);
    for (const words of [a.title, a.line]) {
      assert.ok(words.en && words.th, a.id);
      assert.doesNotMatch(words.th, /[,\u00b7]/, `${a.id}: Thai has no commas`);
      assert.doesNotMatch(words.en + words.th, /\u00b7/);
    }
  }
  const tally = (station, over) => ({ station, ...blankTally(), player: station, name: station, ...over });
  // two firefighters is not possible in a flight, but two people can both be best at the same thing
  const { crew, helpers } = crewReport([
    tally('L1', { did: 20, acts: { serve_water: 5, fix_fault: 4 } }),
    tally('R1', { did: 18, acts: { serve_water: 6 } }),
    tally('L2', { did: 0 }),
    { station: 'R2', ...blankTally(), helper: 7 },
  ]);
  assert.equal(helpers, 7);
  assert.deepEqual(crew.map((c) => c.award.id), ['eagle', 'cart', 'sightseer']);
  assert.equal(crew[1].award.line.en, 'Drinks served: 6');
  assert.equal(crew[1].cared, 6);
  assert.deepEqual(crew[0].also.map((x) => x.en), ['Cart Captain', 'By the Book']);
  assert.equal(crew[2].award.line.th, 'ทั้งเที่ยวบินทำไป 0 อย่าง');
  // someone who did one great thing and little else is not also called a passenger
  const few = crewReport([tally('L1', { did: 0 }), tally('R1', { did: 1, acts: { extinguish: 1 } })]).crew;
  assert.deepEqual(few.map((c) => [c.award.id, c.also.length]), [['sightseer', 0], ['firefighter', 0]]);
});
