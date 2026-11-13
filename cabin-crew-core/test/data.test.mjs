// Checks on the procedure data itself: every reference resolves, every line has both languages,
// and the Thai text follows the house rules (no commas, no middle dot).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../src/procedures/index.js';

const defs = [
  P.equipmentCheck, P.armDoors, P.safetyDemo, P.cabinSecure, P.seated(20), P.batteryFire, P.disarmDoors,
  P.exitRowBriefing, P.seatMixup, P.giantBag, P.cartService, P.turbulenceLight,
  ...Object.keys(P.NEEDS).map((need) => ({ ...P.callBell(need), id: `call_bell (${need})` })),
];
const list = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const THAI = /[฀-๿]/;

function checkWords(words, where) {
  assert.ok(words && typeof words.en === 'string' && words.en.length > 3, `${where}: English missing`);
  assert.ok(typeof words.th === 'string' && words.th.length > 3, `${where}: Thai missing`);
  assert.ok(!words.th.includes(','), `${where}: Thai text has a comma`);
  assert.ok(!words.th.includes(String.fromCharCode(0xb7)) && !words.en.includes(String.fromCharCode(0xb7)), `${where}: middle dot`);
}

for (const def of defs) {
  test(`data: ${def.id}`, () => {
    checkWords(def.title, `${def.id} title`);
    const ids = def.steps.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length, 'step ids are unique');
    for (const s of def.steps) {
      const where = `${def.id}.${s.id}`;
      checkWords(s.text, `${where} text`);
      checkWords(s.why, `${where} why`);
      assert.ok(THAI.test(s.why.th), `${where}: the Thai reason is not Thai`);
      for (const ref of list(s.after).map((r) => r.replace(/[*]$/, ''))) assert.ok(ids.includes(ref), `${where}: after "${ref}" does not exist`);
      if (typeof s.within === 'object') assert.ok(ids.includes(s.within.from), `${where}: within.from`);
      if (typeof s.by === 'object') assert.ok(ids.includes(s.by.notActorOf), `${where}: by.notActorOf`);
      assert.ok(['penalty', 'reject', 'critical', undefined].includes(s.early), `${where}: early`);
      assert.ok(['penalty', 'critical', undefined].includes(s.late), `${where}: late`);
      assert.ok(['safety', 'teamwork', 'passengers', undefined].includes(s.score), `${where}: score`);
    }
    for (const n of list(def.never)) {
      const where = `${def.id} never ${n.id}`;
      checkWords(n.text, `${where} text`);
      checkWords(n.why, `${where} why`);
      if (n.until) assert.ok(ids.includes(n.until), `${where}: until`);
    }
  });
}

test('data: cabin fault kinds', () => {
  for (const [kind, f] of Object.entries(P.FAULT_KINDS)) {
    checkWords(f.text, `fault ${kind} text`);
    checkWords(f.why, `fault ${kind} why`);
    assert.ok(f.text.en.includes('{seat}') && f.text.th.includes('{seat}'), `fault ${kind}: {seat} missing`);
  }
});
