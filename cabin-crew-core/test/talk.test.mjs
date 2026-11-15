import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTalk, CONCERNS, QUESTIONS, CAST, castIndex, everyLine } from '../src/talk.js';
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
  assert.equal(s.intent('a', { t: 'talk', seat, q: 'greet' }, 1000).reason, 'not_now', 'nobody on board during the briefing');
  s.intent('a', { t: 'skip' }, 1000); s.intent('a', { t: 'skip' }, 1000); // -> boarding
  assert.equal(s.flight.phase.id, 'boarding');
  assert.equal(s.intent('a', { t: 'talk', seat: 'ZZ', q: 'greet' }, 1100).reason, 'bad_target');
  assert.equal(s.intent('a', { t: 'talk', seat, q: 'dance' }, 1100).reason, 'bad_action');
  const r = s.intent('a', { t: 'talk', seat, q: 'trip' }, 1100);
  assert.ok(r.ok && r.line.en);
  const snap = s.snapshot(1100);
  assert.equal(snap.flight.world.talk.bubbles[0].seat, seat);
  assert.deepEqual(snap.flight.world.talk.told, [seat], 'the screens know their story has begun');
  // the bubble goes after a few seconds (longer lines stay longer, never more than 11 s)
  s.tick(1100 + 12000);
  assert.equal(s.snapshot(13200).flight.world.talk.bubbles.length, 0);
  // to the end with nobody looked after: the care rows are in the debrief and the passengers score has the care in it
  let now = 10000;
  while (s.phase !== 'debrief') { now += 1000; s.intent('a', { t: 'skip' }, now); }
  assert.equal(s.result.scores.care, 0);
  assert.equal(s.rows.filter((row) => row.key.startsWith('talk/')).length, 4);
});

// who has which problem in a flight: asked on a twin of the flight, so the one under test is untouched
function problems(seed) {
  const twin = createTalk(seed, SEATS, [], PH);
  const out = {};
  for (const seat of SEATS) { const r = twin.ask(seat, 'need', { phase: 'cruise' }); if (r.found) out[seat] = r.found; }
  return out;
}
const seatWith = (kind) => {
  for (let seed = 1; seed < 400; seed++) {
    const seat = Object.entries(problems(seed)).find(([, k]) => k === kind)?.[0];
    if (seat) return { seed, seat };
  }
  throw new Error(`no flight with a ${kind} passenger`);
};
const calm = (seed) => SEATS.find((s) => !(s in problems(seed)));

test('talk: every line is written in both languages, in the right voice', () => {
  const lines = everyLine();
  assert.ok(lines.length > 300, `plenty of lines (${lines.length})`);
  for (const l of lines) {
    assert.ok(l.en && l.th, `${l.cat}: both languages`);
    assert.ok(!/[,،\u00b7{}]/.test(l.th), `${l.cat}: no comma, middle dot or unfilled word in "${l.th}"`);
    assert.ok(!/[\u00b7{}]/.test(l.en), `${l.cat}: "${l.en}"`);
    if (l.voice === 'm' || l.voice === 'elder') assert.ok(!/ค่ะ|คะ/.test(l.th), `a man does not say "${l.th}"`);
    if (l.voice === 'f' || l.voice === 'kid') assert.ok(!/ครับ|ผม/.test(l.th), `a woman does not say "${l.th}"`);
  }
  // the cast is the six seated models, and a seat always gets the same one
  assert.equal(CAST.length, 6);
  for (const seat of SEATS) { assert.equal(castIndex(seat), castIndex(seat)); assert.ok(castIndex(seat) < CAST.length); }
});

test('talk: people do not repeat themselves, and their story goes on', () => {
  const seed = 21, seat = calm(seed), talk = createTalk(seed, SEATS, [], PH);
  const said = (q, o = {}) => talk.ask(seat, q, { phase: 'cruise', ...o }).line.th;
  const hello = said('greet');
  assert.notEqual(said('greet'), hello, 'greeted twice in a row: something else');
  assert.notEqual(said('greet', { phase: 'landing' }), hello, 'the landing has its own small talk');
  const no = said('need');
  assert.notEqual(said('need'), no);
  const story = [said('trip'), said('trip'), said('trip'), said('trip')];
  assert.notEqual(story[0], story[1], 'asked on, they say more (or that there is no more)');
  assert.equal(story[2], story[3], 'and then the story is told');
  assert.deepEqual(talk.told(), [seat]);
  // the same people, another flight: not everyone greets with the same words
  const greetings = new Set(SEATS.map((s) => createTalk(4, SEATS, SEATS, PH).ask(s, 'greet', { phase: 'cruise' }).line.th));
  assert.ok(greetings.size >= 5, `a cabin of different greetings (${greetings.size})`);
});

test('talk: people answer what was said to them', () => {
  // "do not worry" to someone who is cold: they say what is wrong, and it is found, not solved
  let { seed, seat } = seatWith('cold');
  let talk = createTalk(seed, SEATS, [], PH);
  let r = talk.ask(seat, 'reassure', { phase: 'cruise' });
  assert.equal(r.found, 'cold');
  assert.equal(r.solved, undefined);
  // the wrong thing: they keep asking for the right one, and it stays in your hand
  r = talk.ask(seat, 'give', { phase: 'cruise', item: 'water' });
  assert.equal(r.kind, 'kept');
  const waiting = talk.ask(seat, 'need', { phase: 'cruise' }).line.th;
  assert.match(waiting, /ผ้าห่ม/, 'still waiting for the blanket');
  assert.equal(talk.ask(seat, 'give', { phase: 'cruise', item: 'blanket' }).solved, 'cold');
  const glad = talk.ask(seat, 'greet', { phase: 'cruise' });
  assert.equal(glad.found, undefined, 'solved: greeted again they are glad, with nothing new to find');
  // a tight connection: a plain "do not worry" is not an answer; knowing what it is about, it is
  ({ seed, seat } = seatWith('connection'));
  talk = createTalk(seed, SEATS, [], PH);
  r = talk.ask(seat, 'reassure', { phase: 'cruise' });
  assert.equal(r.found, 'connection');
  assert.equal(r.solved, undefined);
  assert.equal(talk.ask(seat, 'reassure', { phase: 'cruise' }).solved, 'connection');
  // scared of flying: a calm word is the answer straight away
  ({ seed, seat } = seatWith('nervous'));
  talk = createTalk(seed, SEATS, [], PH);
  assert.equal(talk.ask(seat, 'reassure', { phase: 'boarding' }).solved, 'nervous');
});

test('talk: the child of the exit row talks like a child', () => {
  const talk = createTalk(9, SEATS, SEATS, PH);
  for (const q of ['greet', 'need', 'trip', 'trip', 'trip', 'reassure', 'give']) {
    const r = talk.ask('2A', q, { phase: 'cruise', kid: true, item: q === 'give' ? 'water' : null });
    assert.ok(r.line.en && r.line.th, q);
    assert.ok(!/ครับ|ผม|ลุง/.test(r.line.th), `a little girl does not say "${r.line.th}"`);
  }
});
