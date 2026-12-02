// The passenger trouble of a flight: boarding, drinks service, call bells, light turbulence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProcedureRun } from '../src/procedure.js';
import { exitRowBriefing, seatMixup, giantBag, cartService, callBell, turbulenceLight } from '../src/procedures/index.js';
import { Flight, makeWorld, EXIT_ROW } from '../src/flight.js';
import { playFlight, doAvailable } from '../src/bot.js';
import { CrewSession } from '../src/session.js';

const crew = { id: 'R1', role: 'fa', station: 'R1' };
const purser = { id: 'L1', role: 'purser', station: 'L1' };

test('exit row: you must ask before you move anyone, and only the unfit passenger moves', () => {
  const run = new ProcedureRun(exitRowBriefing, { ctx: { exitRow: ['5A', '5F'], unfit: ['5F'], fit: ['5A'] } });
  assert.equal(run.act({ id: 'reseat_passenger', target: '5F', actor: crew, t: 1 }).kind, 'rejected', 'not asked yet');
  run.act({ id: 'brief_exit_row', target: '5A', actor: crew, t: 2 });
  run.act({ id: 'brief_exit_row', target: '5F', actor: crew, t: 3 });
  assert.equal(run.act({ id: 'reseat_passenger', target: '5A', actor: crew, t: 4 }).rule, 'moved_fit');
  assert.equal(run.act({ id: 'reseat_passenger', target: '5F', actor: crew, t: 5 }).kind, 'step');
  assert.equal(run.complete, true);
});

test('seat mix-up: guessing moves the wrong person; reading both passes first is clean', () => {
  const ctx = { parties: ['sit:3C', 'stand:3C'], wrong: ['stand:3C'], right: ['sit:3C'] };
  const guess = new ProcedureRun(seatMixup, { ctx });
  assert.equal(guess.act({ id: 'reseat_passenger', target: 'sit:3C', actor: crew, t: 1 }).rule, 'moved_right');
  const half = new ProcedureRun(seatMixup, { ctx });
  half.act({ id: 'check_boarding_pass', target: 'stand:3C', actor: crew, t: 1 });
  assert.deepEqual(half.act({ id: 'reseat_passenger', target: 'stand:3C', actor: crew, t: 2 }).flags, ['early'], 'one pass is not enough');
  const clean = new ProcedureRun(seatMixup, { ctx });
  clean.act({ id: 'check_boarding_pass', target: 'sit:3C', actor: crew, t: 1 });
  clean.act({ id: 'check_boarding_pass', target: 'stand:3C', actor: crew, t: 2 });
  assert.deepEqual(clean.act({ id: 'reseat_passenger', target: 'stand:3C', actor: crew, t: 3 }).flags, []);
  assert.equal(clean.complete, true);
});

test('giant bag: tag it, then hand it out at the door', () => {
  const run = new ProcedureRun(giantBag, { ctx: {} });
  assert.deepEqual(run.act({ id: 'bag_to_door', actor: crew, t: 1 }).flags, ['early']);
  const ok = new ProcedureRun(giantBag, { ctx: {} });
  ok.act({ id: 'tag_bag', actor: crew, t: 1 });
  assert.deepEqual(ok.act({ id: 'bag_to_door', actor: crew, t: 2 }).flags, []);
});

test('drinks and meals: made in the galley first, each seat gets what it ordered, and the cart goes back last', () => {
  const run = new ProcedureRun(cartService, { ctx: { waterSeats: ['2A'], juiceSeats: [], coffeeSeats: ['6D'], mealSeats: ['2A'] } });
  const act = (id, target, t) => run.act({ id, target, actor: crew, t });
  assert.equal(act('serve_water', '2A', 1).kind, 'rejected', 'nothing is on the cart yet');
  assert.equal(act('fill_pot', undefined, 2).kind, 'rejected', 'no coffee brewed yet');
  assert.equal(act('load_meals', undefined, 3).kind, 'rejected', 'the meals are not hot yet');
  for (const [i, id] of ['brew_coffee', 'fill_pot', 'load_cart', 'heat_meals', 'load_meals'].entries()) assert.equal(act(id, undefined, 4 + i).kind, 'step', id);
  assert.equal(act('serve_juice', '2A', 10).kind, 'none', 'not what 2A ordered');
  assert.equal(act('stow_cart', undefined, 11).kind, 'rejected');
  assert.equal(act('serve_water', '2A', 12).kind, 'step');
  assert.equal(act('serve_coffee', '6D', 13).kind, 'step');
  assert.equal(act('stow_cart', undefined, 14).kind, 'rejected', 'a hot meal is still on the cart');
  assert.equal(act('serve_meal', '2A', 15).kind, 'step');
  assert.equal(act('stow_cart', undefined, 16).kind, 'step');
});

test('call bell: answer within 30 s, then bring the thing within a minute', () => {
  const run = new ProcedureRun(callBell('blanket'), { ctx: { seats: ['7B'] } });
  assert.equal(run.act({ id: 'give_blanket', target: '7B', actor: crew, t: 5 }).kind, 'rejected', 'you do not know what they want yet');
  assert.deepEqual(run.act({ id: 'answer_call', target: '7B', actor: crew, t: 40 }).flags, ['late']);
  assert.deepEqual(run.act({ id: 'give_blanket', target: '7B', actor: crew, t: 90 }).flags, []);
  const slow = new ProcedureRun(callBell('sickbag'), { ctx: { seats: ['7B'] } });
  slow.act({ id: 'answer_call', target: '7B', actor: crew, t: 10 });
  assert.deepEqual(slow.act({ id: 'give_sickbag', target: '7B', actor: crew, t: 80 }).flags, ['late']);
});

test('turbulence: PA, brake, belts; a hot drink is a mistake', () => {
  const run = new ProcedureRun(turbulenceLight, { ctx: { unbelted: ['1A', '4C'] } });
  assert.equal(run.act({ id: 'serve_coffee', target: '6D', actor: crew, t: 1 }).rule, 'hot_drink');
  run.act({ id: 'pa_seatbelts', actor: purser, t: 3 });
  run.act({ id: 'brake_cart', actor: crew, t: 5 });
  run.act({ id: 'fasten_belt', target: '1A', actor: crew, t: 8 });
  assert.equal(run.act({ id: 'fasten_belt', target: '4C', actor: crew, t: 10 }).complete, true);
});

test('in a flight, coffee during turbulence is caught although it is also a service step', () => {
  // find a seed where turbulence comes while the drinks service is open and someone ordered coffee
  let seed = 1;
  for (; seed < 200; seed++) {
    const w = makeWorld(seed);
    if (w.turbulence.at < 100 && w.service.orders.some((o) => o.drink === 'coffee')) break;
  }
  const flight = new Flight({ seed });
  const coffee = flight.world.service.orders.find((o) => o.drink === 'coffee').seat;
  let result = null;
  playFlight(flight, {
    perfect: false,
    each(f) {
      const turbulent = f.entries.some((e) => e.key === 'turbulence' && e.state === 'open');
      if (turbulent && !result) {
        assert.ok(f.hints().find((h) => h.action === 'serve_coffee' && h.target === coffee)?.unwise, 'the hint is marked unwise');
        result = f.act({ id: 'serve_coffee', target: coffee, actor: f.crew[1] });
      }
      // a sensible crew for everything else; the coffee is held back so it is still owed when the bumps start
      doAvailable(f, { skip: (h) => !result && h.action === 'serve_coffee' });
    },
  });
  assert.equal(result.kind, 'violation');
  assert.equal(result.rule, 'hot_drink');
  assert.equal(result.run, 'turbulence');
  const res = flight.result();
  assert.equal(res.criticals.length, 0);
  assert.ok(res.scores.safety < 1);
  assert.equal(res.scores.passengers, 1, 'the coffee was still served after the turbulence');
  assert.ok(flight.debrief('en').some((r) => /hot drink/.test(r.what)));
});

test('the world: who is on board and what will go wrong, the same for the same seed', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const w = makeWorld(seed);
    assert.equal(w.passengers.length, 30);
    assert.equal(new Set(w.passengers).size, 30);
    const taken = new Set(w.passengers);
    assert.ok(w.exitRow.seats.length >= 2 && w.exitRow.seats.every((s) => s.startsWith(String(EXIT_ROW)) && taken.has(s)));
    assert.ok(w.exitRow.seats.includes(w.exitRow.unfit[0].seat));
    const used = [w.mixup.seat, w.bag.seat, ...w.service.orders.map((o) => o.seat), ...w.calls.map((c) => c.seat), ...w.turbulence.unbelted];
    assert.equal(new Set(used).size, used.length, `seed ${seed}: one passenger, one trouble`);
    assert.ok(used.every((s) => taken.has(s)), 'trouble only happens to passengers who are on board');
    assert.ok(![w.mixup.to, w.exitRow.unfit[0].to].some((s) => taken.has(s)), 'people are moved to free seats');
    assert.ok(Math.abs(w.turbulence.at - w.fire.at) > 40, `seed ${seed}: turbulence and the fire are apart`);
  }
  assert.deepEqual(makeWorld(5), makeWorld(5));
});

test('a passenger-blind crew: the safety score survives, the passenger score does not', () => {
  const flight = new Flight({ seed: 12 });
  const service = new Set(['seat_mixup', 'giant_bag', 'cart_service', 'call_1', 'call_2']);
  playFlight(flight, { perfect: false, each: (f) => doAvailable(f, { skip: (h) => service.has(h.run) }) });
  const res = flight.result();
  assert.equal(res.criticals.length, 0);
  assert.ok(res.scores.passengers < 0.3, `passengers ${res.scores.passengers}`);
  assert.ok(res.scores.safety > 0.9, `safety ${res.scores.safety}`);
});

test('the drinks cart is one shared thing: one pusher at a time, parked where they leave it', () => {
  const s = new CrewSession({ seed: 33 });
  s.join('a', 'Ann');
  s.join('b', 'Bo');
  assert.equal(s.intent('a', { t: 'cart', do: 'take' }, 0).reason, 'not_now', 'no flight yet');
  s.intent('a', { t: 'start' }, 1000);
  assert.deepEqual(s.world.cart, { holder: null, x: 0.82, z: -4.56 });
  assert.equal(s.intent('b', { t: 'cart', do: 'park', x: 0, z: 0 }, 1100).reason, 'not_yours');
  assert.equal(s.intent('b', { t: 'cart', do: 'take' }, 1100).ok, true);
  assert.equal(s.world.cart.holder, 'R1');
  assert.equal(s.intent('a', { t: 'cart', do: 'take' }, 1200).reason, 'taken');
  assert.equal(s.intent('b', { t: 'cart', do: 'park', x: 0.1, z: 99 }, 1300).ok, true);
  assert.deepEqual(s.world.cart, { holder: null, x: 0.1, z: 4.7 }, 'kept inside the cabin');
  assert.equal(s.intent('b', { t: 'cart', do: 'park', x: 'here', z: 0 }, 1400).reason, 'not_yours');
  assert.equal(s.intent('a', { t: 'cart', do: 'take' }, 1500).ok, true);
  assert.equal(s.intent('a', { t: 'cart', do: 'park', x: NaN, z: 0 }, 1600).reason, 'bad_target');
  assert.equal(s.intent('a', { t: 'cart', do: 'fly' }, 1600).reason, 'bad_action');
  assert.deepEqual(s.flush().events.filter((e) => e.type === 'cart').map((e) => [e.do, e.crew]), [['take', 'R1'], ['park', 'R1'], ['take', 'L1']]);
  s.leave('a');
  assert.deepEqual(s.world.cart, { holder: null, x: 0.1, z: 4.7 }, 'a pusher who leaves drops it where it was last parked');
  assert.deepEqual(s.snapshot(2000).flight.world.cart, s.world.cart);
});

test('the room shows the trouble as it unfolds', () => {
  const s = new CrewSession({ seed: 31, dev: true });
  s.join('a', 'Ann');
  let now = 1000;
  s.intent('a', { t: 'start' }, now);
  const fw = s.flight.world;
  const until = (cond) => { for (let i = 0; i < 4000 && !cond(); i++) { now += 250; s.tick(now); } assert.ok(cond(), 'never happened'); };
  const act = (id, target) => s.intent('a', { t: 'act', id, target }, now);

  assert.deepEqual(s.snapshot(now).flight.passengers, fw.passengers);

  // (each check is made the moment its trouble starts: a few seconds later a helper would have dealt with it)
  const unfit = fw.exitRow.unfit[0];
  until(() => s.flight.hints().some((h) => h.run === 'exit_row'));
  assert.equal(s.world.boarding.exitRow.find((p) => p.seat === unfit.seat).unfit, null, 'you only find out by asking');
  act('brief_exit_row', unfit.seat);
  assert.equal(s.world.boarding.exitRow.find((p) => p.seat === unfit.seat).unfit, unfit.kind);
  assert.equal(act('reseat_passenger', unfit.seat).kind, 'step');
  assert.equal(s.world.boarding.exitRow.find((p) => p.seat === unfit.seat).to, unfit.to);

  until(() => s.world.boarding.mixup);
  assert.equal(s.world.boarding.mixup.wrong, null, 'nobody knows who is wrong yet');
  act('check_boarding_pass', `sit:${fw.mixup.seat}`);
  act('check_boarding_pass', `stand:${fw.mixup.seat}`);
  assert.equal(s.world.boarding.mixup.wrong, fw.mixup.wrong, 'both passes read: now it shows');
  { // out loud: each pass is read out, then the one who got it wrong owns up (Mond 2026-12-02)
    const X = fw.mixup.seat, wk = fw.mixup.wrong.startsWith('sit:') ? X : `stand:${X}`;
    const said = Object.fromEntries(s.world.talk.bubbles.map((b) => [b.seat, b.line.th]));
    assert.ok(said[wk]?.includes(fw.mixup.to), `the wrong one names the seat on their pass: ${said[wk]}`);
    assert.equal(s.world.boarding.mixup.onPass[fw.mixup.wrong.startsWith('sit:') ? 'sit' : 'stand'], fw.mixup.to);
    assert.equal(Object.keys(said).filter((k) => k === X || k === `stand:${X}`).length, 2, 'both of them say something');
  }
  assert.equal(act('reseat_passenger', fw.mixup.wrong).kind, 'step');
  assert.equal(s.world.boarding.mixup.to, fw.mixup.to);

  until(() => s.world.boarding.bag);
  act('tag_bag');
  assert.equal(s.world.boarding.bag.state, 'tagged');

  until(() => s.world.service);
  const order = fw.service.orders[0];
  for (const id of ['brew_coffee', 'fill_pot', 'load_cart', 'heat_meals', 'load_meals']) assert.equal(act(id).ok, true, id);
  assert.deepEqual(s.world.service.prep, { brewed: true, pot: true, drinks: true, heated: true, meals: true });
  assert.equal(act(`serve_${order.drink}`, order.seat).ok, true);
  assert.equal(s.world.service.orders[0].served, true);
  assert.equal(act('serve_meal', fw.service.meals[0]).ok, true);
  assert.equal(s.world.service.meals[0].served, true);

  until(() => s.world.calls.length);
  const call = s.world.calls[0];
  assert.equal(call.need, null, 'you learn what they want when you get there');
  act('answer_call', call.seat);
  assert.equal(s.world.calls[0].need, fw.calls.find((c) => c.seat === call.seat).need);
  assert.equal(s.world.calls[0].state, 'answered');
});
