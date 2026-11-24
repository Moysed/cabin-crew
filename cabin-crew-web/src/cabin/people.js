// The passengers and their trouble, drawn from snapshot.flight (PROTOCOL.md section 4): everyone in their seat
// (two instanced meshes: bodies and heads), and on top of that whatever a passenger needs right now: their body
// becomes an interactable (pax:<seat>, pax:sit:<seat>, pax:stand:<seat>), a label over their head (the exit row
// answer, the drink they ordered, what the call bell was for), boarding passes, the oversized bag, open belts and
// call lights. Like view.js it keeps meshes, never its own idea of the game.
import * as THREE from 'three';
import { PAX, sitAt, standAt, passAt, beltAt, bagAt, BAG, fireNeighbour, BRIDGE, BRIDGE_STUB } from './layout.js';
import { PALETTE, text } from './build.js';
import { paxLook } from './build-models.js';
import { t, L, drinkName } from '../i18n.js';
import { hitBox } from './models.js';
import { WALK_STEP, strideOf, speedOf } from './pax-life.js';
import { thrown, JOLTS, THROW_S } from './jolts.js';
import { sayAloud } from './pax-voice.js';
import { CAST, castIndex } from '../../../cabin-crew-core/src/talk.js';
const SEAT_YAW = Math.PI; // (build-models.js: the seated models face the nose)
import { NO_PASSENGERS } from '../../../cabin-crew-core/src/session.js';

const CAP = 40; // 30 passengers, plus room to spare
const SHIRTS = ['#7a8fa6', '#a67a6b', '#6f9a7d', '#b59a5a', '#8a7aa6', '#5f7f8f', '#a6866f', '#6d7d5a', '#9a6f86', '#7f8a96'];
const SKIN = ['#e0b896', '#c99a74', '#8d5f3e', '#f0cfb0', '#a8754f'];
const DRINK_BG = { water: '#7fb6d9', juice: '#f0a030', coffee: '#8a5a3a' };
const GREEN = '#4fae6e', RED = PALETTE.red, AMBER = PALETTE.amber;

/** A stable small number from a string, for a figure's colours. */
const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/**
 * Where everyone is, from the snapshot: figure key -> { x, z, standing, seat }.
 * The key is the passenger's own seat ("3C"), or "stand:3C" for the second passenger of a seat mix-up.
 */
export function figuresOf(flight) {
  const out = new Map();
  if (NO_PASSENGERS.has(flight?.phase?.id)) return out; // (the cabin is empty until boarding)
  for (const seat of flight?.passengers ?? []) { const p = sitAt(seat); if (p) out.set(seat, p); }
  const b = flight?.world?.boarding;
  for (const e of b?.exitRow ?? []) if (e.moved && e.to) out.set(e.seat, sitAt(e.to));
  // the one beside a battery fire, once moved: in the seat they were shown to (session.js #spareSeat)
  const fire = flight?.world?.fire, fn = fire?.movedTo ? fireNeighbour(fire.seat) : null;
  if (fn && out.has(fn)) out.set(fn, sitAt(fire.movedTo));
  const m = b?.mixup;
  if (m) {
    const X = m.seat;
    if (m.resolved) {
      if (m.wrong === `sit:${X}`) { out.set(X, sitAt(m.to)); out.set(`stand:${X}`, sitAt(X)); }
      else out.set(`stand:${X}`, sitAt(m.to));
    } else if (!m.over) out.set(`stand:${X}`, standAt(X));
    // (a mix-up nobody sorted out: the passenger in the aisle leaves with the ground staff)
  }
  for (const [k, v] of out) if (!v) out.delete(k);
  return out;
}

// ---------------------------------------------------------------- boarding: one at a time through door L1
// world.boarding.arrive says when each passenger steps in (seconds into boarding, the same on every screen). They
// walk the jet bridge, turn into the aisle and walk aft; at their row they stop to put their bag up, then sit. Nobody
// walks through anybody: a passenger keeps a step behind the one ahead, so a bag being stowed holds up the queue
// behind it, as it does on a real flight. Played forward from the start of boarding in small steps, so a screen
// that joins late, or a skipped clock, still shows who is where.
const WALK = 0.9; // m/s
const STEP_BEHIND = 0.75; // m to the back of the one ahead
const STOW = 1.6; // s at the row: the bag up, then sit
// They come up the jet bridge (Mond 2026-11-24): out of the gate lounge at its far end (crew-room.js stub), along its middle, in through door L1, round into the aisle.
const BRIDGE_IN = [BRIDGE.x1 - BRIDGE_STUB - 0.5, -4.2]; // (just inside the gate lounge, through its door)
const DOOR_IN = [-2.5, -4.2], AISLE_IN = [0, -3.75]; // in the jet bridge, outside door L1; the aisle by the galley
function walkPath(seat) {
  const a = standAt(seat);
  return a ? [BRIDGE_IN, DOOR_IN, AISLE_IN, [0, a.z]] : null;
}
const legLen = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const pathLen = (p) => p.slice(1).reduce((n, q, i) => n + legLen(p[i], q), 0);
/** Where along a path (metres from its start) someone is, and which way they face (yaw: the models face +Z). */
function along(p, s) {
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], l = legLen(a, b);
    if (s <= l || i === p.length - 1) {
      const k = l ? Math.min(1, Math.max(0, s / l)) : 1;
      return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) };
    }
    s -= l;
  }
  return null;
}
// How they walk (pax-life.js poses it in the shader): the walk cycle is the distance gone in steps, so the feet keep
// pace with the ground whatever the speed, and stop with them when the queue stops. walk.amt eases in and out (a
// passenger held up in the queue stands), walk.sit is them sitting down at their row before they become a seated figure.
const cycleAt = (s, g) => s / (2 * WALK_STEP * strideOf(g)); // (each walker's own stride: pax-life.js strideOf)
const EASE_WALK = 7; // per second: from standing to walking (and back) in about a third of a second
const SIT_T = 0.8; // s: the end of their time at the row (STOW) is sitting down
const smooth01 = (k) => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };

export function createPeople(cabin) {
  // the model look draws people with the passenger models (build-models.js); the greybox with a box and a ball
  const draw = cabin.models?.people ?? null;
  const bodyGeo = new THREE.BoxGeometry(PAX.w, 1, PAX.d); // unit height, scaled per figure
  const headGeo = new THREE.SphereGeometry(PAX.headR, 12, 8);
  const bodies = new THREE.InstancedMesh(bodyGeo, new THREE.MeshLambertMaterial(), CAP);
  const heads = new THREE.InstancedMesh(headGeo, new THREE.MeshLambertMaterial(), CAP);
  const white = new THREE.Color(1, 1, 1);
  for (let i = 0; i < CAP; i++) { bodies.setColorAt(i, white); heads.setColorAt(i, white); }
  bodies.frustumCulled = heads.frustumCulled = false;
  bodies.count = heads.count = 0;
  if (!draw) cabin.root.add(bodies, heads);
  let children = new Set(); // exit row passengers known to be children (model look: the child figure)
  const lookOf = (key, fig) => paxLook(key, { standing: fig.standing, child: children.has(key) });

  const lightMat = new THREE.MeshBasicMaterial({ color: AMBER, toneMapped: false });
  const lightGeo = new THREE.SphereGeometry(0.05, 10, 8);
  const tagMat = new THREE.MeshLambertMaterial({ color: '#f2d64b' });
  const labelMats = new Map(); // "words|bg|ink" -> SpriteMaterial (shared by every label with those words)

  const specials = new Map(); // item id -> { key, mesh }
  const talks = new Map(); // talk:<seat> -> { mesh, sig }: every other seated passenger, to talk to (talk.js)
  const bubbles = new Map(); // seat -> { sprite, sig, since }: a passenger's answer over their head
  const labels = new Map(); // figure key -> { sprite, words }
  const lights = new Map(); // seat -> mesh
  const extras = new Map(); // item id (pass:, belt:, bag) -> { mesh, sig }
  let bag = null; // { mesh, tag, interactive }
  let localHold = null;
  let upsetTarget = null; // who was moved by mistake in the mix-up (the room's state only says that someone was)
  let figures = new Map();
  let info = { drawn: 0, seated: 0, standing: 0 };
  let clock = () => 0; // flight seconds now (main.js: the room's clock)
  let board = null; // { start, t, walkers: [{ seat, at, path, len, s, stow, seated }] } while boarding plays
  let moving = false; // someone shown to another seat is still walking there (withBoarding)
  let boardSig = ''; // who is on board and who has sat: a change redraws everything (labels, specials, talk)
  let lastOpts = {};

  /** Play boarding forward to the flight clock (null: not boarding, everyone sits as the snapshot says). */
  function boardStep(f) {
    const arrive = f?.world?.boarding?.arrive;
    if (!arrive || f.phase?.id !== 'boarding' || f.phase.startsAt == null) { board = null; return null; }
    const target = Math.max(0, clock() - f.phase.startsAt);
    if (!board || board.start !== f.phase.startsAt || target < board.t - 0.5) {
      board = {
        start: f.phase.startsAt, t: 0,
        walkers: Object.entries(arrive).sort((a, b) => a[1] - b[1]).map(([seat, at]) => {
          const path = walkPath(seat);
          return { seat, at, path, len: path ? pathLen(path) : 0, s: 0, stow: STOW, seated: !path, amt: 0, v: WALK * speedOf(seedOf(seat)) }; // (their own pace: pax-life.js GAITS)
        }),
      };
    }
    for (let guard = 0; board.t < target && guard < 4000; guard++) {
      const dt = Math.min(0.1, target - board.t);
      board.t += dt;
      let ahead = null;
      for (const w of board.walkers) {
        if (w.seated) continue;
        if (board.t < w.at) break; // (in order: nobody after them is in yet either)
        const s0 = w.s;
        if (w.s < w.len) {
          const limit = ahead ? Math.min(w.len, ahead.s - STEP_BEHIND) : w.len;
          w.s = Math.max(w.s, Math.min(limit, w.s + w.v * dt));
        } else if ((w.stow -= dt) <= 0) { w.seated = true; continue; }
        // walking while they get somewhere (a stop in the queue: they stand)
        w.amt += ((w.s > s0 + 1e-5 ? 1 : 0) - w.amt) * Math.min(1, dt * EASE_WALK);
        ahead = w;
      }
    }
    return board;
  }
  /** A passenger's own number (0.05 to 0.95) from their seat: the same all the way down the aisle (pax-life.js h). */
  const seedOf = (k) => {
    let x = 0x811c9dc5;
    for (const ch of String(k)) x = Math.imul(x ^ ch.charCodeAt(0), 0x01000193); // (FNV-1a, then mixed: "3C" and "3D" land far apart)
    x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12;
    return 0.05 + 0.9 * ((x >>> 0) / 4294967296);
  };
  /**
   * Someone shown to another seat, u seconds after the room moved them: up out of their seat (from.sit) or from where
   * they stand in the aisle (from.stand), along the aisle, and down into seat `to`. Null when they are done (seated).
   */
  function moverAt(key, from, to, u) {
    if (u < 0) return null;
    const seed = seedOf(key), v = WALK * speedOf(seed);
    const fromSeat = from.sit ?? from.stand, s0 = standAt(fromSeat), s1 = standAt(to), seatFrom = sitAt(fromSeat), seatTo = sitAt(to);
    if (!s0 || !s1 || !seatTo) return null;
    const up = from.sit && seatFrom ? SIT_T : 0;
    const path = [[s0.x, s0.z], [0, s0.z], [0, s1.z], [s1.x, s1.z]].filter((p, i, a) => i === 0 || legLen(a[i - 1], p) > 0.02);
    const len = pathLen(path), walkT = len / v;
    const side = (seat) => Math.atan2(Math.sign(seat?.x ?? 1), 0); // (facing the seat, from the aisle)
    const seatYaw = (seat) => { const y0 = side(seat); return y0 + ((y0 > 0 ? Math.PI : -Math.PI) - y0); };
    if (u < up) { // getting up: sitting down played backwards
      const k = 1 - u / SIT_T, go = smooth01(k / 0.7), y0 = side(seatFrom);
      return { x: s0.x + (seatFrom.x - s0.x) * go, z: s0.z + (seatFrom.z - s0.z) * go, yaw: y0 + (seatYaw(seatFrom) - y0) * go, y: 0,
        walk: { u: 0, amt: 0, sit: smooth01((k - 0.25) / 0.75), seed }, standing: true, walking: true, seat: null };
    }
    const s = (u - up) * v;
    if (len > 0.02 && s < len) {
      const at = along(path, s);
      return { x: at.x, z: at.z, yaw: at.yaw, y: 0, walk: { u: cycleAt(s, seed), amt: smooth01(Math.min(s, len - s) / 0.3), sit: 0, seed }, standing: true, walking: true, seat: null };
    }
    const k = (u - up - walkT) / SIT_T;
    if (k >= 1) return null;
    const go = smooth01(k / 0.7), y0 = side(seatTo);
    return { x: s1.x + (seatTo.x - s1.x) * go, z: s1.z + (seatTo.z - s1.z) * go, yaw: y0 + (seatYaw(seatTo) - y0) * go, y: 0,
      walk: { u: cycleAt(len, seed), amt: 0, sit: smooth01((k - 0.25) / 0.75), seed }, standing: true, walking: true, seat: null };
  }
  /** The snapshot's figures, with boarding on top: not in yet (gone), walking on (standing, their own way). */
  function withBoarding(f, figs) {
    const b = boardStep(f);
    if (b) {
      for (const w of b.walkers) {
        if (w.seated || !figs.has(w.seat)) continue;
        if (b.t < w.at) { figs.delete(w.seat); continue; }
        const moving = w.s < w.len;
        const seed = seedOf(w.seat), walk = { u: cycleAt(w.s, seed), amt: w.amt, sit: 0, seed };
        let at;
        if (moving) at = along(w.path, w.s);
        else { // at their row: facing the seat (the bag goes up), then a step in and down into it
          const end = along(w.path, w.len), seat = sitAt(w.seat);
          const yaw0 = Math.atan2(Math.sign(seat?.x ?? 1), 0);
          const k = (SIT_T - w.stow) / SIT_T, go = smooth01(k / 0.7);
          walk.sit = smooth01((k - 0.25) / 0.75);
          at = seat ? { x: end.x + (seat.x - end.x) * go, z: end.z + (seat.z - end.z) * go, yaw: yaw0 + ((yaw0 > 0 ? Math.PI : -Math.PI) - yaw0) * go } : { ...end, yaw: yaw0 };
        }
        figs.set(w.seat, { x: at.x, z: at.z, yaw: at.yaw, y: 0, walk, standing: true, walking: true, seat: null });
      }
    }
    // the second passenger of the seat mix-up turns up late: they walk on too, to the row where they find it taken
    const m = f?.world?.boarding?.mixup;
    const key = m ? `stand:${m.seat}` : null;
    if (key && figs.has(key) && m.since != null && !m.resolved) {
      const path = walkPath(m.seat), len = path ? pathLen(path) : 0, s = (clock() - m.since) * WALK * speedOf(seedOf(key));
      if (path && s < len) {
        const at = along(path, Math.max(0, s));
        const seed = seedOf(key), walk = { u: cycleAt(Math.max(0, s), seed), amt: smooth01(Math.min(s, len - s) / 0.3), sit: 0, seed }; // (they come to a stop at the row)
        figs.set(key, { x: at.x, z: at.z, yaw: at.yaw, y: 0, walk, standing: true, walking: true, seat: null });
      }
    }
    // shown to another seat (the mix-up, the exit row): they get up, walk the aisle and sit down there, from when the
    // room says they were moved (Mond 2026-11-24: they used to vanish and appear in the new seat)
    const now = clock();
    moving = false;
    const mover = (key, from, to, t0) => {
      const fig = moverAt(key, from, to, now - t0);
      if (fig) { figs.set(key, fig); moving = true; } // (update() draws every frame while anyone is on their way)
    };
    if (key && m.resolved && m.movedAt != null && m.to) {
      const X = m.seat;
      if (m.wrong === `stand:${X}`) mover(key, { stand: X }, m.to, m.movedAt);
      else {
        mover(X, { sit: X }, m.to, m.movedAt); // the one in the wrong seat gets up and goes...
        mover(key, { stand: X }, X, m.movedAt + SIT_T + 1.2); // ...then the other one, waiting in the aisle, sits down
        if (now - m.movedAt < SIT_T + 1.2) { const a = standAt(X); if (a) figs.set(key, { x: a.x, z: a.z, yaw: Math.atan2(Math.sign(sitAt(X)?.x ?? 1), 0), y: 0, walk: { u: 0, amt: 0, sit: 0, seed: seedOf(key) }, standing: true, walking: true, seat: null }); }
      }
    }
    for (const e of f?.world?.boarding?.exitRow ?? []) if (e.moved && e.to && e.movedAt != null) mover(e.seat, { sit: e.seat }, e.to, e.movedAt);
    const fire = f?.world?.fire, fn = fire?.movedTo && fire.movedAt != null ? fireNeighbour(fire.seat) : null;
    if (fn && figs.has(fn)) mover(fn, { sit: fn }, fire.movedTo, fire.movedAt); // (away from the fire, Mond 2026-11-24)
    return figs;
  }
  const sigOfBoard = () => [...figures].map(([k, f]) => `${k}${f.walking ? 'w' : f.standing ? 's' : ''}`).join(',');

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();

  function labelMaterial(words, bg, ink = '#1d232a') {
    const key = `${words}|${bg}|${ink}`;
    if (labelMats.has(key)) return labelMats.get(key);
    const cv = document.createElement('canvas');
    cv.width = 320; cv.height = 72;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.roundRect(3, 3, 314, 66, 18); ctx.fill();
    text(ctx, words, 160, 37, { size: 34, color: ink, max: 296 });
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, depthWrite: false, toneMapped: false });
    labelMats.set(key, mat);
    return mat;
  }

  /** A speech bubble with the words wrapped, as a sprite (its own texture: answers are all different). */
  function bubbleSprite(words) {
    const cv = document.createElement('canvas');
    const W = 512, pad = 26, size = 30, lh = 38;
    cv.width = W;
    const ctx = cv.getContext('2d');
    ctx.font = `600 ${size}px system-ui, "Segoe UI", sans-serif`;
    const lines = [];
    let line = '';
    // Break at the spaces first: in Thai a space ends a phrase, so a line then holds whole phrases.
    // A phrase too long for a line is broken between its words (Thai has no spaces there: the browser knows where they end).
    const fits = (s) => ctx.measureText(s).width <= W - pad * 2;
    const seg = /[\u0e00-\u0e7f]/.test(words) && typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
    const put = (p) => {
      if (fits(line + p) || !line.trim()) { line += p; return; }
      lines.push(line.trim());
      line = p.trimStart();
    };
    for (const phrase of words.split(/(?=\s)/)) {
      if (fits(line + phrase) || (fits(phrase.trim()) && line.trim())) { put(phrase); continue; }
      for (const word of seg ? [...seg.segment(phrase)].map((x) => x.segment) : [phrase]) put(word);
    }
    if (line.trim()) lines.push(line.trim());
    cv.height = pad * 2 + lines.length * lh + 22;
    ctx.font = `600 ${size}px system-ui, "Segoe UI", sans-serif`;
    const h = cv.height - 22;
    ctx.fillStyle = '#fffdf7';
    ctx.strokeStyle = '#15131c';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(3, 3, W - 6, h - 3, 26); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W / 2 - 18, h - 2); ctx.lineTo(W / 2, cv.height - 3); ctx.lineTo(W / 2 + 18, h - 2); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W / 2 - 18, h); ctx.lineTo(W / 2, cv.height - 3); ctx.lineTo(W / 2 + 18, h); ctx.stroke();
    ctx.fillStyle = '#1d232a';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lines.forEach((l, i) => ctx.fillText(l, W / 2, pad + lh * (i + 0.5)));
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    // drawn over everything: a long answer is tall, and by the window it would go up behind the overhead bin
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, depthTest: false, toneMapped: false }));
    const wm = 0.62;
    sprite.scale.set(wm, (wm * cv.height) / W, 1);
    sprite.renderOrder = 20;
    return sprite;
  }

  function syncBubbles(list) { // [{ seat, line }]
    const want = new Map(list.map((b) => [b.seat, L(b.line)]));
    for (const [seat, b] of bubbles) {
      if (want.get(seat) === b.sig && figures.has(seat)) continue;
      b.sprite.removeFromParent(); b.sprite.material.map.dispose(); b.sprite.material.dispose();
      bubbles.delete(seat);
    }
    for (const [seat, words] of want) {
      if (bubbles.has(seat)) continue;
      const fig = figures.get(seat);
      if (!fig) continue;
      const sprite = bubbleSprite(words);
      sprite.position.set(fig.x, (fig.standing ? PAX.stand : PAX.sit).labelY + 0.12 + sprite.scale.y / 2, fig.z);
      cabin.root.add(sprite);
      sayAloud(children.has(seat) ? 'kid' : CAST[castIndex(seat)].voice, words, cabin.root,
        new THREE.Vector3(fig.x, (fig.standing ? PAX.stand : PAX.sit).headY, fig.z)); // (heard from their head)
      // a short answer is said quickly, a long one takes a while (the mouth moves that long)
      bubbles.set(seat, { sprite, sig: words, since: performance.now(), fig, ms: Math.min(4200, Math.max(900, 500 + [...words].length * 75)) });
    }
  }

  const figColor = (key) => SHIRTS[hash(key) % SHIRTS.length];

  function bodyMesh(key, fig) {
    if (draw) return draw.bodyMesh(lookOf(key, fig), fig);
    const h = fig.standing ? PAX.stand : PAX.sit;
    const m = new THREE.Mesh(bodyGeo, new THREE.MeshLambertMaterial({ color: figColor(key) }));
    m.position.set(fig.x, h.bodyY, fig.z);
    m.scale.set(1, h.bodyH, 1);
    return m;
  }

  /** Make the set of live interactables (or plain meshes) under ids match `want`: id -> { make(), sig }. */
  function syncSet(have, want, kind) {
    for (const [id, x] of have) {
      if (want.has(id) && want.get(id).sig === x.sig) continue;
      cabin.removeItem(id);
      x.mesh.material.dispose?.();
      have.delete(id);
    }
    for (const [id, w] of want) {
      if (have.has(id)) continue;
      const mesh = w.make();
      cabin.addItem(id, w.kind ?? kind, w.target, mesh);
      have.set(id, { mesh, sig: w.sig, key: w.key });
    }
  }

  function syncLabels(want) { // figure key -> [words, bg, ink?]
    const sigOf = (key, w) => { const f = figures.get(key); return f ? `${w.join('|')}@${f.x},${f.z},${f.standing}` : null; };
    for (const [key, l] of labels) {
      const w = want.get(key);
      if (w && sigOf(key, w) === l.sig) continue;
      l.sprite.removeFromParent();
      labels.delete(key);
    }
    for (const [key, w] of want) {
      if (labels.has(key)) continue;
      const fig = figures.get(key);
      if (!fig) continue;
      const sprite = new THREE.Sprite(labelMaterial(...w));
      sprite.scale.set(0.34, 0.077, 1);
      sprite.position.set(fig.x, (fig.standing ? PAX.stand : PAX.sit).labelY, fig.z);
      sprite.renderOrder = 2;
      cabin.root.add(sprite);
      labels.set(key, { sprite, sig: sigOf(key, w), words: w[0] });
    }
  }

  function syncLights(seats) {
    for (const [seat, m] of lights) if (!seats.has(seat)) { m.removeFromParent(); lights.delete(seat); }
    for (const seat of seats) {
      if (lights.has(seat)) continue;
      const fig = [...figures.values()].find((f) => f.seat === seat) ?? sitAt(seat);
      let m;
      if (draw) m = draw.callLight(fig); // a call light under the bin line, over their seat
      else {
        m = new THREE.Mesh(lightGeo, lightMat);
        m.position.set(fig.x, PAX.sit.headY + 0.22, fig.z);
      }
      cabin.root.add(m);
      lights.set(seat, m);
    }
  }

  function syncBag(b) {
    const want = b && b.state !== 'gone' ? b : null;
    if (!want) { if (bag) { cabin.removeItem('bag'); bag.mesh.removeFromParent(); bag = null; } return; }
    if (!bag) {
      const p = bagAt(want.seat);
      if (!p) return;
      if (draw) {
        const made = draw.bagMesh(); // big-bag with its bag-tag on the handle
        made.mesh.position.set(p.x, p.y, p.z);
        bag = { mesh: made.mesh, tag: made.tag, interactive: false };
      } else {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(BAG.w, BAG.h, BAG.d), new THREE.MeshLambertMaterial({ color: '#7a4f2e' }));
        mesh.position.set(p.x, p.y, p.z);
        const tag = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.02), tagMat);
        tag.position.set(0, BAG.h / 2 + 0.04, BAG.d / 2 - 0.02);
        mesh.add(tag);
        bag = { mesh, tag, interactive: false };
      }
      cabin.root.add(bag.mesh);
    }
    const interactive = want.state === 'aisle' || want.state === 'tagged';
    if (interactive && !bag.interactive) cabin.addItem('bag', 'bag', null, bag.mesh);
    if (!interactive && bag.interactive) { cabin.items.delete('bag'); bag.mesh.material.emissive.setRGB(0, 0, 0); }
    bag.interactive = interactive;
    bag.tag.visible = want.state === 'tagged';
    bag.mesh.visible = !(want.state === 'tagged' && localHold === 'bag'); // I am carrying it
  }

  // turbulence: the passengers whose belts are still open, and how far into it we are (cabin/jolts.js)
  const flyE = new THREE.Euler(), flyQ = new THREE.Quaternion(), HIP = new THREE.Vector3(0, 0.5, 0), flyV = new THREE.Vector3();
  function openBelts() {
    const tw = lastSnap?.flight?.world?.turbulence;
    if (!tw || tw.soon || tw.began == null) return null;
    const seats = new Set(tw.unbelted.filter((u) => !u.fastened).map((u) => u.seat));
    return seats.size ? { seats, e: clock() - tw.began } : null;
  }
  /** A thrown passenger: their figure lifted and tipped about the hips (the seat stays where it is). */
  function flung(key, fig, e) {
    const th = thrown(e, (hash(key) % 997) / 997 + 0.13, Math.sign(fig.x) || 1);
    if (th.lift <= 0 && Math.abs(th.pitch) + Math.abs(th.roll) < 1e-3) return fig;
    const yaw = (fig.yaw ?? SEAT_YAW) + th.yaw;
    flyQ.setFromEuler(flyE.set(th.pitch, yaw, th.roll, 'YXZ'));
    flyV.copy(HIP).applyQuaternion(flyQ).sub(HIP); // (about the hips, not the feet)
    return { ...fig, x: fig.x + th.dx - flyV.x, y: (fig.y ?? 0) + th.lift - flyV.y, z: fig.z - flyV.z, yaw, pitch: th.pitch, roll: th.roll };
  }

  /** Everyone not drawn as their own mesh: the instanced bodies (again each frame while people walk on). */
  function drawFigures(hideSeat) {
    const special = new Set([...specials.values()].map((x) => x.key));
    const open = openBelts();
    let i = 0, seated = 0, standing = 0;
    draw?.begin();
    for (const [key, fig] of figures) {
      if (hideSeat && fig.seat === hideSeat) continue;
      const h = fig.standing ? PAX.stand : PAX.sit;
      if (fig.standing) standing++; else seated++;
      const hh = hash(key);
      if (i >= CAP) break;
      if (draw) { if (!special.has(key)) draw.add(lookOf(key, fig), open?.seats.has(fig.seat) && !fig.standing ? flung(key, fig, open.e) : fig); i++; continue; } // a special body is its own mesh
      // a special body is its own mesh: the instance shrinks to nothing (its head stays)
      sc.set(1, special.has(key) ? 1e-4 : h.bodyH, special.has(key) ? 1e-4 : 1);
      bodies.setMatrixAt(i, m4.compose(v.set(fig.x, h.bodyY, fig.z), q.identity(), sc));
      bodies.setColorAt(i, c.set(SHIRTS[hh % SHIRTS.length]));
      heads.setMatrixAt(i, m4.compose(v.set(fig.x, h.headY, fig.z), q.identity(), sc.set(1, 1, 1)));
      heads.setColorAt(i, c.set(SKIN[hh % SKIN.length]));
      i++;
    }
    draw?.end();
    bodies.count = heads.count = draw ? 0 : i;
    bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
    info = { drawn: i, seated, standing };
  }

  let lastSnap = null, flying = false;

  const api = {
    /** A new snapshot. hideSeat: a seat whose passenger is drawn by someone else (the fire). */
    apply(snap, { hideSeat = null } = {}) {
      lastSnap = snap;
      const f = snap?.flight ?? null;
      const w = f?.world ?? null;
      lastOpts = { hideSeat };
      figures = withBoarding(f, figuresOf(f));
      boardSig = sigOfBoard();
      children = new Set((w?.boarding?.exitRow ?? []).filter((e) => e.child || e.unfit === 'child').map((e) => e.seat)); // (a child from the door on)
      const runs = new Set((f?.runs ?? []).map((r) => r.id));
      const wantPax = new Map(); // pax:... -> { key, target }
      const wantLabels = new Map();
      const wantExtras = new Map();
      const ring = new Set();
      const b = w?.boarding;

      // the exit row: ask, then the answer over their head; the unfit (or anyone, a mistake) can be moved
      if (runs.has('exit_row')) {
        for (const e of b?.exitRow ?? []) {
          if (e.moved) continue;
          wantPax.set(`pax:${e.seat}`, { key: e.seat, target: e.seat });
          if (e.briefed) wantLabels.set(e.seat, e.unfit ? [t(`unfit_${e.unfit}`), RED, '#fff6ea'] : [t('exitOk'), GREEN, '#fff6ea']);
        }
      }
      // the seat mix-up: two people, two passes
      const m = b?.mixup;
      if (m && !m.over && !m.resolved) {
        const X = m.seat;
        const keyOf = (side) => (side === 'sit' ? X : `stand:${X}`);
        for (const side of ['sit', 'stand']) {
          const key = keyOf(side), fig = figures.get(key);
          if (!fig) continue;
          wantPax.set(`pax:${side}:${X}`, { key, target: `${side}:${X}` });
          const read = !!m.checked?.[side];
          const p = passAt(fig);
          wantExtras.set(`pass:${side}:${X}`, {
            kind: 'pass', target: `${side}:${X}`, sig: String(read),
            make: () => {
              if (draw) return draw.passMesh(p, fig, read);
              const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.012), new THREE.MeshLambertMaterial({ color: read ? '#bfe3c8' : '#f6f2e6' }));
              mesh.position.set(p.x, p.y, p.z);
              return mesh;
            },
          });
        }
        if (m.wrong) {
          const wrongKey = keyOf(m.wrong.split(':')[0]);
          for (const side of ['sit', 'stand']) {
            const key = keyOf(side);
            wantLabels.set(key, key === wrongKey ? [t('wrongSeat'), RED, '#fff6ea'] : [t('rightSeat'), GREEN, '#fff6ea']);
          }
        }
        // the room names who was moved by mistake (older snapshots only said true: then the remembered target is used)
        const upsetWho = typeof m.upset === 'string' ? m.upset : m.upset ? upsetTarget : null;
        if (upsetWho) wantLabels.set(keyOf(upsetWho.split(':')[0]), [t('upset'), AMBER]);
      }
      if (!m || m.over || m.resolved) upsetTarget = null;
      syncBag(b?.bag ?? null);
      cabin.handover.visible = b?.bag?.state === 'tagged';

      // drinks: the order over the head of everyone still waiting
      const sv = w?.service;
      if (sv && !sv.over) {
        for (const o of sv.orders) {
          if (o.served) continue;
          wantPax.set(`pax:${o.seat}`, { key: o.seat, target: o.seat });
          wantLabels.set(o.seat, [drinkName(o.drink), DRINK_BG[o.drink] ?? AMBER, o.drink === 'coffee' ? '#fff6ea' : '#1d232a']);
        }
      }
      // call bells: a light while it rings, then what they need
      for (const call of w?.calls ?? []) {
        if (call.state === 'done') continue;
        wantPax.set(`pax:${call.seat}`, { key: call.seat, target: call.seat });
        if (call.state === 'ringing') ring.add(call.seat);
        if (call.state === 'answered' && call.need) wantLabels.set(call.seat, [t(`need_${call.need}`), AMBER]);
      }
      // turbulence: open belts
      for (const u of w?.turbulence?.unbelted ?? []) {
        if (u.fastened) continue;
        const p = beltAt(u.seat);
        if (!p) continue;
        wantExtras.set(`belt:${u.seat}`, {
          kind: 'belt', target: u.seat, sig: 'open',
          make: () => {
            if (draw) return draw.beltMesh(p);
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.3), new THREE.MeshLambertMaterial({ color: AMBER }));
            mesh.position.set(p.x, p.y, p.z);
            mesh.rotation.x = 0.9; // hanging down off the front of the seat
            return mesh;
          },
        });
        if (!wantLabels.has(u.seat)) wantLabels.set(u.seat, [t('beltOpen'), AMBER]);
      }

      // problems a crew member found by talking (talk.js), until they are solved
      for (const k of w?.talk?.known ?? []) if (!k.solved && !wantLabels.has(k.seat)) wantLabels.set(k.seat, [L(k.label), AMBER]);

      // special bodies: interactables in place of the instanced body
      const wantBodies = new Map();
      for (const [id, s] of wantPax) {
        const fig = figures.get(s.key);
        if (!fig) continue;
        wantBodies.set(id, { kind: 'pax', target: s.target, key: s.key, sig: `${fig.x},${fig.z},${fig.standing},${draw ? lookOf(s.key, fig) : ""}`, make: () => bodyMesh(s.key, fig) });
      }
      syncSet(specials, wantBodies, 'pax');
      syncSet(extras, wantExtras, 'extra');
      syncLabels(wantLabels);
      syncLights(ring);
      syncBubbles(w?.talk?.bubbles ?? []);
      // everyone else seated can be talked to: an invisible box round them (it shows as a soft shell when aimed at)
      const specialKeys = new Set([...wantBodies.values()].map((x) => x.key));
      const wantTalk = new Map();
      if (f && snap.phase === 'flight') {
        for (const [key, fig] of figures) {
          if (key.includes(':') || fig.standing || specialKeys.has(key) || (hideSeat && fig.seat === hideSeat)) continue;
          wantTalk.set(`talk:${key}`, {
            kind: 'talk', target: key, sig: `${fig.x},${fig.z}`,
            make: () => { const m = hitBox(0.42, 0.78, 0.46); m.position.set(fig.x, 0.86, fig.z + 0.02); m.userData.faint = true; return m; }, // (faint: a box of colour over a face hides it)
          });
        }
      }
      syncSet(talks, wantTalk, 'talk');

      // everyone else: instanced
      drawFigures(hideSeat);
    },

    /** What I carry (local): a bag I carry is not in the aisle. */
    setHold(h) {
      localHold = h;
      if (lastSnap) syncBag(lastSnap.flight?.world?.boarding?.bag ?? null);
    },

    /** A mix-up move that the room called a mistake (the snapshot says "upset" but not who). */
    markUpset(target) { upsetTarget = target; if (lastSnap) api.apply(lastSnap); },

    /** The flight clock (seconds), for passengers walking on. */
    setClock(fn) { clock = fn; },

    update(dt, time) {
      // boarding: move the ones walking on; when someone comes in or sits, everything is drawn again
      if (lastSnap?.flight?.phase?.id === 'boarding' || board || moving) {
        const f = lastSnap?.flight ?? null;
        figures = withBoarding(f, figuresOf(f));
        if (sigOfBoard() !== boardSig) api.apply(lastSnap, lastOpts);
        else drawFigures(lastOpts.hideSeat);
      } else {
        // turbulence: while an open belt can be thrown (around each jolt, and the slump after it) draw again every frame
        const open = openBelts();
        const busy = open && JOLTS.some(([at]) => open.e >= at - 0.1 && open.e < at + THROW_S + 8);
        if (busy || flying) drawFigures(lastOpts.hideSeat);
        flying = !!busy;
      }
      const s = 1 + 0.35 * (0.5 + 0.5 * Math.sin(time * 6));
      for (const l of lights.values()) l.scale.setScalar(s);
    },

    /** Passengers answering a crew member right now (their mouths move, they look at you): [{ x, z }]. */
    speakers() {
      const now = performance.now(), out = [];
      for (const b of bubbles.values()) if (now - b.since < b.ms) out.push(b.fig);
      return out;
    },

    /** For tests and the debug handle. */
    info() {
      return {
        ...info,
        at: Object.fromEntries([...figures].map(([k, f]) => [k, f.standing ? 'aisle' : f.seat])),
        /** Everyone walking on: walk cycle u, walking 0 to 1, sitting down 0 to 1 (what the shader gets), and where. */
        walk: Object.fromEntries([...figures].filter(([, f]) => f.walk).map(([k, f]) => [k, { ...f.walk, x: f.x, z: f.z }])),
        labels: Object.fromEntries([...labels].map(([k, l]) => [k, l.words])),
        lights: [...lights.keys()],
        bubbles: Object.fromEntries([...bubbles].map(([k, b]) => [k, b.sig])),
        talkable: talks.size,
        bag: bag ? { shown: bag.mesh.visible, tagged: bag.tag.visible, interactive: bag.interactive } : null,
      };
    },
  };
  return api;
}

