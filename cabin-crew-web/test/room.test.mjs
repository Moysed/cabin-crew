// The room on the server (worker/index.js), end to end over real WebSockets.
// Needs the dev server running on :5175 (npx vite), with CC_DEV=on in .dev.vars.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const BASE = process.env.CC_URL ?? 'ws://localhost:5175/api/room/';
const uid = () => Math.random().toString(36).slice(2, 8);
const newKey = () => `k${Array.from({ length: 20 }, () => Math.floor(Math.random() * 36).toString(36)).join('')}`;
const open = new Set();

/** One player in a room: the latest state, every event, and send() that resolves with the reply to that request. */
function join(room, name, key = newKey()) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${BASE}${room}?name=${encodeURIComponent(name)}&key=${key}`);
    const p = { ws, key, id: null, state: null, welcome: null, events: [], replies: new Map(), waiters: new Set(), n: 0 };
    open.add(p);
    const check = () => { for (const w of p.waiters) { const v = w.fn(); if (v) { p.waiters.delete(w); clearTimeout(w.timer); w.resolve(v); } } };
    p.wait = (fn, what = 'condition', ms = 4000) => new Promise((res, rej) => {
      const v = fn();
      if (v) return res(v);
      const w = { fn, resolve: res, timer: setTimeout(() => { p.waiters.delete(w); rej(new Error(`${name}: timed out waiting for ${what}`)); }, ms) };
      p.waiters.add(w);
    });
    p.send = (intent) => {
      const n = ++p.n;
      ws.send(JSON.stringify({ ...intent, n }));
      return p.wait(() => p.replies.get(n), `reply ${n} to ${intent.t}`);
    };
    p.seat = () => p.state?.seats.find((s) => s.player === p.id)?.station ?? null;
    p.close = () => new Promise((res) => {
      open.delete(p);
      if (ws.readyState === WebSocket.CLOSED) return res();
      ws.once('close', () => res());
      ws.close();
    });
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.t === 'welcome') { p.id = m.id; p.welcome = m; p.state = m.cc; resolve(p); }
      if (m.t === 'cc') p.state = m.state;
      if (m.t === 'cc-ev') p.events.push(...m.events);
      if (m.t === 'cc-re') p.replies.set(m.n, m);
      check();
    });
    ws.on('error', reject);
    ws.on('unexpected-response', (_, res) => reject(new Error(`HTTP ${res.statusCode}`)));
  });
}

after(async () => { await Promise.all([...open].map((p) => p.close())); });

test('the welcome carries the room state; seats go L1 (Purser) then R1; a taken seat is refused', async () => {
  const room = `t-seat-${uid()}`;
  const a = await join(room, 'Ann');
  assert.ok(a.welcome.cc, 'welcome has cc');
  assert.equal(a.welcome.cc.phase, 'lobby');
  await a.wait(() => a.seat() === 'L1', 'Ann at L1');
  assert.equal(a.state.seats.find((s) => s.station === 'L1').role, 'purser');
  const b = await join(room, 'Bo');
  assert.ok(b.welcome.cc.seats, 'the second welcome has cc too');
  await b.wait(() => b.seat() === 'R1', 'Bo at R1');
  await a.wait(() => a.state.seats.find((s) => s.station === 'R1').player === b.id, 'Ann sees Bo at R1');
  const r = await b.send({ t: 'seat', station: 'L1' });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'taken');
  assert.equal((await b.send({ t: 'seat', station: 'Z9' })).reason, 'bad_station');
  assert.equal((await b.send({ t: 'act', id: 42 })).reason, 'bad_action', 'shape is checked');
  await Promise.all([a.close(), b.close()]);
});

test('start begins a flight; an act before its moment is not_now; replies match their n', async () => {
  const room = `t-start-${uid()}`;
  const a = await join(room, 'Ann');
  await a.wait(() => a.seat() === 'L1', 'seated');
  const replies = await Promise.all([a.send({ t: 'ready', on: true }), a.send({ t: 'seat', station: 'L1' }), a.send({ t: 'ready', on: true })]);
  assert.deepEqual(replies.map((r) => r.n), [1, 2, 3]);
  const s = await a.send({ t: 'start' });
  assert.equal(s.ok, true);
  await a.wait(() => a.state.phase === 'flight' && a.state.flight, 'the flight');
  assert.ok(a.events.some((e) => e.type === 'started'), 'started event');
  const early = await a.send({ t: 'act', id: 'arm_door', target: 'L1' });
  assert.equal(early.ok, false);
  assert.equal(early.reason, 'not_now');
  assert.equal((await a.send({ t: 'skip' })).ok, true, 'skip works in a dev room');
  await a.close();
});

test('dev room x10: skip to the doors, arm and cross-check each other, helpers do L2 and R2', async () => {
  const room = `x10-doors-${uid()}-s7`;
  const a = await join(room, 'Ann');
  await a.wait(() => a.seat() === 'L1', 'Ann at L1');
  const b = await join(room, 'Bo');
  await b.wait(() => b.seat() === 'R1', 'Bo at R1');
  assert.equal((await a.send({ t: 'start' })).ok, true);
  await b.wait(() => b.state.phase === 'flight', 'Bo sees the flight');
  await a.wait(() => a.state.phase === 'flight', 'Ann sees the flight');
  assert.equal(a.state.flight.seed, 7, 'fixed seed from the name');
  assert.equal(a.state.flight.speed, 10);
  for (let i = 0; i < 6 && a.state.flight.phase.id !== 'doors'; i++) {
    const before = a.state.flight.phase.id;
    assert.equal((await (i % 2 ? b : a).send({ t: 'skip' })).ok, true);
    await a.wait(() => a.state.flight.phase.id !== before, `a phase after ${before}`);
  }
  assert.equal(a.state.flight.phase.id, 'doors');

  const step = (r) => { assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.kind, 'step', JSON.stringify(r)); return r; };
  step(await a.send({ t: 'act', id: 'pa_arm_doors' }));
  const [armA, armB] = await Promise.all([a.send({ t: 'act', id: 'arm_door', target: 'L1' }), b.send({ t: 'act', id: 'arm_door', target: 'R1' })]);
  step(armA); step(armB);
  const [xA, xB] = await Promise.all([a.send({ t: 'act', id: 'crosscheck_door', target: 'R1' }), b.send({ t: 'act', id: 'crosscheck_door', target: 'L1' })]);
  step(xA); step(xB);
  assert.deepEqual(xA.flags, []);
  assert.deepEqual(xB.flags, []);

  const did = (p, crew, id, target) => p.events.some((e) => e.type === 'did' && e.crew === crew && e.id === id && e.target === target);
  for (const p of [a, b]) {
    await p.wait(() => did(p, 'L1', 'crosscheck_door', 'R1') && did(p, 'R1', 'crosscheck_door', 'L1') && did(p, 'R1', 'arm_door', 'R1'), 'did events');
    assert.equal(p.events.find((e) => e.type === 'did' && e.crew === 'L1' && e.id === 'crosscheck_door').player, a.id);
    await p.wait(() => ['L2', 'R2'].every((st) => p.events.some((e) => e.type === 'helper' && e.crew === st && e.action === 'arm_door' && e.target === st)), 'helper crew arming L2 and R2');
    await p.wait(() => p.state.flight.world.doors.L1.armed && p.state.flight.world.doors.R1.armed, 'doors armed in the state');
  }
  await Promise.all([a.close(), b.close()]);
});

test('a player who drops out mid-flight leaves their station to a helper', async () => {
  const room = `t-drop-${uid()}`;
  const a = await join(room, 'Ann');
  await a.wait(() => a.seat() === 'L1', 'Ann at L1');
  const b = await join(room, 'Bo');
  await a.wait(() => a.state.seats.find((s) => s.station === 'R1').player === b.id, 'Bo at R1');
  assert.equal((await a.send({ t: 'start' })).ok, true);
  await b.wait(() => b.state.phase === 'flight', 'flight');
  await b.close();
  await a.wait(() => a.state.phase === 'flight' && a.state.seats.find((s) => s.station === 'R1').player === null
    && !a.state.players.some((p) => p.id === b.id), 'R1 handed to a helper');
  assert.ok(a.events.some((e) => e.type === 'left' && e.player === b.id));
  await a.close();
});

test('a reconnect with the same key gets the same station back while it is free', async () => {
  const room = `t-back-${uid()}`;
  const a = await join(room, 'Ann');
  await a.wait(() => a.seat() === 'L1', 'Ann at L1');
  const key = newKey();
  const b = await join(room, 'Bo', key);
  await b.wait(() => b.seat() === 'R1', 'Bo at R1');
  assert.equal((await b.send({ t: 'seat', station: 'L2' })).ok, true);
  await a.wait(() => a.state.seats.find((s) => s.station === 'L2').player === b.id, 'Bo moved to L2');
  await b.close();
  await a.wait(() => a.state.players.length === 1, 'Bo gone');
  const b2 = await join(room, 'Bo', key);
  assert.notEqual(b2.id, b.id, 'a new connection id');
  await b2.wait(() => b2.seat() === 'L2', 'back at L2 (not the first free seat, R1)');
  // and a newcomer with a different key does not get it
  const c = await join(room, 'Cy');
  await c.wait(() => c.seat() === 'R1', 'Cy at R1');
  await Promise.all([a.close(), b2.close(), c.close()]);
});

test('too many requests at once: too_fast', async () => {
  const a = await join(`t-rate-${uid()}`, 'Ann');
  const replies = await Promise.all(Array.from({ length: 40 }, () => a.send({ t: 'ready', on: true })));
  replies.forEach((r, i) => assert.equal(r.n, i + 1));
  assert.ok(replies.some((r) => r.reason === 'too_fast'), 'some were refused');
  assert.ok(replies.filter((r) => r.ok).length >= 15, 'the first burst went through');
  await new Promise((r) => setTimeout(r, 1100));
  assert.equal((await a.send({ t: 'ready', on: false })).ok, true, 'fine again after a second');
  await a.close();
});

test('the drinks cart: one pusher at a time, everyone sees who has it and where it is parked', async () => {
  const room = `cart-${uid()}-s7`;
  const a = await join(room, 'Ann');
  const b = await join(room, 'Bo');
  await a.wait(() => a.state.players.length === 2, 'both in the room');
  assert.equal((await a.send({ t: 'cart', do: 'take' })).reason, 'not_now', 'no flight yet');
  assert.equal((await a.send({ t: 'start' })).ok, true);
  await b.wait(() => b.state.flight?.world?.cart, 'the cart in the state');
  assert.deepEqual(b.state.flight.world.cart, { holder: null, x: 0.82, z: -4.56 });

  assert.equal((await b.send({ t: 'cart', do: 'take' })).ok, true);
  await a.wait(() => a.state.flight.world.cart.holder === 'R1', 'Ann sees Bo push the cart');
  assert.equal((await a.send({ t: 'cart', do: 'take' })).reason, 'taken');
  assert.equal((await a.send({ t: 'cart', do: 'park', x: 0, z: 0 })).reason, 'not_yours');
  assert.equal((await b.send({ t: 'cart', do: 'park', x: 'here', z: 0 })).reason, 'bad_target');
  assert.equal((await b.send({ t: 'cart', do: 'fly' })).reason, 'bad_action');
  assert.equal((await b.send({ t: 'cart', do: 'park', x: 0.05, z: 1.5 })).ok, true);
  await a.wait(() => a.state.flight.world.cart.holder === null, 'Ann sees it parked');
  assert.deepEqual(a.state.flight.world.cart, { holder: null, x: 0.05, z: 1.5 });
  assert.deepEqual(a.events.filter((e) => e.type === 'cart').map((e) => [e.do, e.crew]), [['take', 'R1'], ['park', 'R1']]);

  // the one pushing it leaves: the cart is dropped back at its last parking spot
  assert.equal((await b.send({ t: 'cart', do: 'take' })).ok, true);
  await a.wait(() => a.state.flight.world.cart.holder === 'R1', 'Bo has it again');
  await b.close();
  await a.wait(() => a.state.flight.world.cart.holder === null, 'the cart is free after Bo left');
  assert.deepEqual(a.state.flight.world.cart, { holder: null, x: 0.05, z: 1.5 });
  assert.equal((await a.send({ t: 'cart', do: 'take' })).ok, true);
  await a.close();
});
