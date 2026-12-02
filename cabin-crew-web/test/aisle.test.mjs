// The aisle while boarding (src/cabin/aisle.js): nobody walks through anybody, someone in the way holds up the queue
// until they step aside, a passenger walking back up the aisle holds the queue at the door, and the same state played
// from the start, in one go or bit by bit, puts everyone in the same place.
import test from 'node:test';
import assert from 'node:assert/strict';
const { createAisle, along, CLEAR } = await import('../src/cabin/aisle.js');

const DOOR = [[-4, -4.2], [-2.5, -4.2], [0, -3.75]];
const rowZ = (r) => -2.8 + (r - 1) * 0.8;
const walkTo = (r) => [...DOOR, [0, rowZ(r) - 0.08]];
const queue = (rows, gap = 2) => rows.map((r, i) => ({ key: `${r}C`, at: i * gap, path: walkTo(r), v: 0.9, stow: 4 }));
const sDoor = Math.hypot(1.5, 0);

/** The closest two bodies on their feet got, over the whole run. */
function closest(sim, T) {
  let min = Infinity;
  for (let t = 0; t < T; t += 0.1) {
    sim.to(t);
    const ps = [];
    for (const w of sim.walkers) if (!w.seated && !w.done && w.in) ps.push(along(w.path, w.s));
    for (const m of sim.movers) if (m.state === 'walk' || m.state === 'there' || m.state === 'sit') ps.push(along(m.path, m.s));
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) min = Math.min(min, Math.hypot(ps[i].x - ps[j].x, ps[i].z - ps[j].z));
  }
  return min;
}

test('the queue keeps its distance, and everyone gets to their seat', () => {
  const sim = createAisle({ walkers: queue([8, 3, 6, 2, 7]), sDoor });
  assert.ok(closest(sim, 60) >= CLEAR - 1e-6);
  assert.ok(sim.walkers.every((w) => w.seated), 'all seated by a minute');
});

test('someone standing in the aisle holds up everyone behind them, until they step aside', () => {
  const late = { key: 'stand:2A', at: 0, path: [...walkTo(2), [-0.13, rowZ(2) - 0.08]], v: 0.9, stow: 0, hold: true };
  const make = (asideAt) => createAisle({
    walkers: [late, ...queue([6, 7, 8], 2).map((w) => ({ ...w, at: w.at + 3 }))],
    movers: asideAt == null ? [] : [{ id: 'aside', key: 'stand:2A', at: asideAt, path: [[-0.13, rowZ(2) - 0.08], [0, rowZ(2) - 0.08], [0, rowZ(3) - 0.36], [0.55, rowZ(3) - 0.36]], v: 0.9, up: false, sit: false, prev: late }],
    sDoor,
  });
  const stuck = make(null);
  stuck.to(60);
  assert.ok(stuck.walkers.filter((w) => !w.hold).every((w) => !w.seated), 'nobody behind gets to their row');
  assert.ok(stuck.behind(rowZ(2) - 0.08).length === 3, `three held up: ${stuck.behind(rowZ(2) - 0.08)}`);
  assert.ok(closest(make(null), 60) >= CLEAR - 0.14 - 1e-6, 'and nobody walks through them'); // (the one in the way stands 0.13 off the middle)
  const freed = make(30);
  freed.to(30);
  assert.ok(freed.walkers.slice(1).every((w) => !w.seated), 'still waiting at 30 s');
  freed.to(70);
  assert.ok(freed.walkers.slice(1).every((w) => w.seated), 'seated once the way is clear');
  assert.equal(freed.movers[0].state, 'there', 'standing in the free row');
  assert.ok(freed.walkers[0].done, 'no longer in the aisle');
});

test('a passenger walking back up the aisle holds the queue at the door, and they never meet', () => {
  const mover = { id: 'm', key: '7C', at: 5, path: [[-0.13, rowZ(7) - 0.08], [0, rowZ(7) - 0.08], [0, rowZ(2) - 0.08], [-0.13, rowZ(2) - 0.08]], v: 0.9, up: true, sit: true, fromSeat: '7C', toSeat: '2C' };
  const sim = createAisle({ walkers: queue([8, 6, 5, 7, 8, 6], 2.3), movers: [mover], sDoor });
  assert.ok(closest(sim, 90) >= CLEAR - 0.14 - 1e-6, 'never face to face in the aisle');
  assert.equal(sim.movers[0].state, 'done', 'they got to their new seat');
  assert.ok(sim.walkers.every((w) => w.seated), 'and the queue got on after them');
});

test('the same state gives the same places, played in one go or a frame at a time', () => {
  const make = () => createAisle({ walkers: queue([8, 3, 6, 2, 7, 4, 5], 1.5), movers: [{ id: 'm', key: '3C', at: 12, path: [[-0.13, rowZ(3) - 0.08], [0, rowZ(3) - 0.08], [0, rowZ(8) - 0.08], [-0.13, rowZ(8) - 0.08]], v: 0.85, up: true, sit: true, fromSeat: '3C', toSeat: '8B' }], sDoor });
  const a = make().to(40), b = make();
  for (let t = 0; t < 40; t += 0.0173) b.to(t);
  b.to(40);
  assert.equal(a.t, b.t);
  assert.deepEqual(a.walkers.map((w) => [w.s, w.seated]), b.walkers.map((w) => [w.s, w.seated]));
  assert.deepEqual(a.movers.map((m) => [m.s, m.state]), b.movers.map((m) => [m.s, m.state]));
});
