// The HUD in MR: there is no DOM in a headset, so the same things go on Fortal Airways boards (board-panel.js),
// one near each door station, plus a call panel that opens by the handset you pressed. Text is kept short.
import { BoardPanel } from './board-panel.js';
import { STATIONS, STATION } from './cabin/layout.js';
import { t, L } from './i18n.js';
import { mySeat, myHints, flightNow, didIt, hintKey } from './my-hints.js';
import { motion } from './motion.js';
import { clock, secs, pct } from './hud.js';
import { iconFor, C } from './brand.js';
import * as THREE from 'three';

export function createMrHud({ scene, client, camera = null }) {
  const boards = STATIONS.map((id) => {
    const st = STATION[id];
    const p = new BoardPanel(scene, { width: 0.8, height: 0.62, px: 768, code: id });
    p.mesh.material.depthTest = true; // a board on the wall, not drawn through the seats
    p.mesh.renderOrder = 0;
    p.mesh.position.set(st.board.x, st.board.y, st.board.z);
    p.mesh.rotation.y = st.end < 0 ? 0 : Math.PI;
    return { id, p };
  });
  const callPanel = new BoardPanel(scene, { width: 0.6, height: 0.85, px: 900 });
  // My own board on my left wrist (Mond 2026-11-24: "make all UIs for MR too"): the door boards stay by the doors, so
  // in the crew room, the jet bridge or the middle of the cabin my list was out of sight. The same lines as my door's
  // board (the PC's flight board: time, the Captain, my list, the lobby's buttons, the debrief), shown while I look
  // at my wrist like a watch; the other hand's ray presses its buttons.
  const wrist = new BoardPanel(scene, { width: 0.27, height: 0.21, px: 768 });
  wrist.mesh.material.depthTest = false; // (over my own hand and the seats)
  wrist.mesh.renderOrder = 40;
  let wristLook = false;
  const _w = { p: new THREE.Vector3(), head: new THREE.Vector3(), fwd: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() };
  let snap = null, toast = null, alarm = null, visible = false, calls = null;
  // My rows one at a time, at the 4 Hz the boards are redrawn (no per-frame redraws: each one re-uploads a texture):
  // a new phase reveals one more row per tick, a row I finish stays as a green tick for a moment, and the rest of
  // my list is a "+N" count. Kept once per update, the same for every board.
  const rowState = { phase: null, reveal: 0, shown: new Map(), ticks: [] };
  function trackRows(s) {
    const f = s?.phase === 'flight' ? s.flight : null;
    const me = mySeat(s, client.id), now = client.now();
    if (!f || !me) { rowState.shown.clear(); rowState.ticks = []; rowState.phase = null; return; }
    if (f.phase?.id !== rowState.phase) { rowState.phase = f.phase?.id; rowState.reveal = motion ? 0 : 99; rowState.shown.clear(); rowState.ticks = []; }
    else if (rowState.reveal < 99) rowState.reveal++;
    const mineKeys = new Set(myHints(s, me).map(hintKey));
    for (const [key, h] of rowState.shown) if (!mineKeys.has(key) && didIt(f, h, me)) rowState.ticks.push({ h, until: now + 600 });
    rowState.ticks = rowState.ticks.filter((x) => x.until > now);
    const room = (me.role === 'purser' && f.world?.captain ? 3 : 4) - rowState.ticks.length;
    rowState.shown = new Map(myHints(s, me).slice(0, Math.max(0, Math.min(room, rowState.reveal + 1))).map((h) => [hintKey(h), h]));
  }

  function linesFor(station) {
    const s = snap;
    if (!s) return [{ title: t('title') }];
    const me = mySeat(s, client.id);
    const out = [];
    if (alarm && client.now() < alarm.until) out.push({ text: `${t('critical')}  ${alarm.text}`, icon: 'warn', tone: 'crit', size: 24, lines: 2 });
    if (s.phase === 'lobby') {
      out.push({ title: t('checkin'), time: station });
      out.push({ label: t('title') });
      for (const seat of s.seats) {
        const mine = seat.player === client.id;
        const who = seat.player ? `${seat.playerName}${mine ? ` (${t('you')})` : ''}` : t('helper');
        out.push({ text: `${seat.station}   ${who}`, icon: seat.player ? 'person' : 'dot', size: 23, tone: mine ? 'me' : seat.player ? '' : 'dim' });
      }
      const holder = s.seats.find((x) => x.station === station)?.player;
      if (!holder) out.push({ text: `${t('take')} ${station}`, button: `seat:${station}`, size: 26, icon: 'person' });
      if (me && s.seats.find((x) => x.station === 'L1')?.player) out.push({ text: t('start'), button: 'start', size: 26, primary: true, icon: 'plane' });
      out.push({ text: t('fpAgain'), button: 'floor', size: 22, icon: 'dot' });
      return out;
    }
    if (s.phase === 'flight') {
      const f = s.flight, now = flightNow(s, client.now());
      out.push({ title: L(f.phase?.title) ?? '', time: f.phase ? clock(f.phase.endsAt - now) : '' });
      // the Captain on the interphone: on the Purser's boards only. The Purser tells the crew out loud.
      const cap = me?.role === 'purser' ? f.world?.captain : null;
      if (cap) out.push({ text: `${t('captainCalls')}: ${t(`captain_${cap.id}`).replace('{n}', Math.max(0, Math.ceil(cap.until - now)))}`, icon: 'handset', tone: 'urgent', size: 22, lines: 2 });
      out.push({ label: me ? `${t('todo')}  ${me.station}` : t('noSeat'), right: t('when') });
      const all = myHints(s, me), room = (cap ? 3 : 4) - rowState.ticks.length;
      const mine = all.slice(0, Math.max(0, Math.min(room, rowState.reveal + 1)));
      if (!all.length && !rowState.ticks.length) out.push({ text: t('nothing'), tone: 'dim', size: 22, lines: 2 });
      for (const x of rowState.ticks) out.push({ text: L(x.h.text), icon: 'check', tone: 'good', color: C.dim, size: 24 });
      for (const h of mine) {
        const left = h.deadline != null ? h.deadline - now : null;
        const tone = left == null ? '' : left < 0 ? 'late' : left < 10 ? 'urgent' : 'timed';
        out.push({ text: L(h.text), icon: iconFor(h.action), chip: left == null ? null : left < 0 ? t('late') : secs(left), tone, size: 24 });
      }
      if (all.length > mine.length) out.push({ text: `+${all.length - mine.length} ${t('more')}`, tone: 'dim', size: 20, rule: false });
      if (toast && client.now() < toast.until) out.push({ text: toast.text, icon: toast.icon, tone: toast.tone, size: 21, rule: false });
      return out;
    }
    if (s.phase === 'debrief' && s.result) {
      const r = s.result;
      out.push({ title: t('debrief'), time: `${r.stars}/3` });
      out.push({ text: `${t('safety')} ${pct(r.scores.safety)}   ${t('teamwork')} ${pct(r.scores.teamwork)}   ${t('passengers')} ${pct(r.scores.passengers)}`, icon: 'star', fill: true, tone: r.grade === 'pass' ? 'good' : 'late', size: 20 });
      // every real player and their award; the board at a player's own door spells theirs out
      const crew = r.crew ?? [];
      for (const c of crew) {
        out.push({ text: `${c.station}  ${c.name}  ${L(c.award.title)}`, icon: 'person', size: 21, tone: c.player === client.id ? 'me' : '' });
        if (c.station === station) out.push({ text: L(c.award.line), tone: 'dim', size: 17, lines: 2 });
      }
      if (r.peak) out.push({ text: `${t('peakTitle')}  ${t('peakLine').replace('{ok}', r.peak.ok).replace('{n}', r.peak.total)}`, tone: 'dim', size: 17 });
      for (const row of (s.debrief ?? []).slice(0, crew.length > 2 ? 1 : 2)) {
        out.push({ text: L(row.what), icon: row.critical ? 'warn' : 'dot', tone: row.critical ? 'late' : '', size: 20 });
        out.push({ text: L(row.why), tone: 'dim', size: 17, lines: 2 });
      }
      out.push({ text: t('again'), button: 'again', size: 24, primary: true, icon: 'plane' });
    }
    return out;
  }

  return {
    get panels() { return [wrist, callPanel, ...boards.map((b) => b.p)]; },
    show(on) { visible = on; if (!on) { for (const b of boards) b.p.lines([]); callPanel.lines([]); wrist.lines([]); } },
    /** Every frame in MR: my wrist board rides above my left controller, facing me, shown while I look at it. */
    wristFrame(grip, camera) {
      if (!visible || !grip) { wrist.mesh.visible = false; wristLook = false; return; }
      grip.getWorldPosition(_w.p);
      _w.p.y += 0.11;
      camera.getWorldPosition(_w.head);
      _w.fwd.set(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(_w.q));
      _w.to.copy(_w.p).sub(_w.head);
      const d = _w.to.length();
      // looking at it (within ~30 degrees) and holding it up (closer than an arm), with a little hysteresis
      const cos = _w.to.dot(_w.fwd) / Math.max(d, 1e-6);
      wristLook = d < 0.75 && cos > (wristLook ? 0.8 : 0.87);
      if (wristLook && !wrist.items?.length) wrist.lines(linesFor(mySeat(snap, client.id)?.station ?? 'L1'));
      wrist.mesh.visible = wristLook && !!wrist.items?.length;
      if (!wristLook) return;
      wrist.mesh.position.copy(_w.p);
      wrist.mesh.lookAt(_w.head);
    },
    /** For tests: is my wrist board up. */
    get wristUp() { return wristLook; },
    setSnapshot(s) { snap = s; },
    toast(text, kind) { toast = { text, tone: kind === 'bad' ? 'late' : kind === 'good' ? 'good' : kind === 'warn' ? 'timed' : 'dim', icon: { good: 'check', warn: 'clock', bad: 'warn' }[kind] ?? 'dot', until: client.now() + 4000 }; },
    alarm(text) { alarm = { text, until: client.now() + 7000 }; },
    /** The handset panel ({ station, list } or null), placed by that handset. */
    calls(c) {
      calls = c;
      if (!visible) return;
      if (!c) { callPanel.lines([]); return; }
      if (c.quiz && c.at && camera) { // over my question card, a little toward me, low enough to read the question at
        // the top without looking up (Mond 2026-12-01: it stood 1.5 m up, its question cut off over my head), facing me
        const eye = camera.getWorldPosition(new THREE.Vector3()), to = new THREE.Vector3(eye.x - c.at.x, 0, eye.z - c.at.z);
        to.normalize();
        callPanel.mesh.position.set(c.at.x, 1.34, c.at.z); // (right over the card, about 0.6 m from my eyes)
        callPanel.mesh.rotation.set(0, Math.atan2(to.x, to.z), 0);
        callPanel.mesh.scale.setScalar(0.9); // (the handset panel's size is for an arm's length further off)
      } else if (c.quiz && c.at) { // (no camera given: over the card, as before)
        callPanel.mesh.scale.setScalar(1);
        const s = c.at.z < -4.2 ? -1 : 1;
        callPanel.mesh.position.set(c.at.x, 1.5, c.at.z + s * 0.08);
        callPanel.mesh.rotation.set(0, s < 0 ? Math.PI : 0, 0);
      } else if (c.talk && c.at) { // by the passenger, over the aisle, facing it
        callPanel.mesh.scale.setScalar(1);
        const side = c.at.x < 0 ? -1 : 1;
        callPanel.mesh.position.set(side * 0.25, 1.45, c.at.z);
        callPanel.mesh.rotation.set(0, side < 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      } else {
        callPanel.mesh.scale.setScalar(1);
        const st = STATION[c.station];
        callPanel.mesh.position.set(st.handset.x - st.side * 0.15, st.handset.y + 0.2, st.handset.z - st.end * 0.45);
        callPanel.mesh.rotation.set(0, st.end < 0 ? 0 : Math.PI, 0);
      }
      callPanel.code = c.station ?? '';
      callPanel.lines([
        { label: c.title ?? `${t('calls')} ${c.station}`, size: c.title ? 26 : 30, color: C.ink },
        ...(c.list.length || c.talk ? [] : [{ text: t('noCalls'), tone: 'dim', size: 24 }]),
        ...(c.picked != null && c.list.length ? [{ text: t('callPick'), tone: 'dim', size: 21 }] : []),
        ...c.list.map((x, i) => ({ text: x.picked ? `[ ${i + 1} ]  ${x.label}` : x.label, button: `call:${i}`, key: i + 1, size: 25, primary: c.picked != null ? !!x.picked : x.ready })),
        ...(c.picked ? [{ text: `${t('callSend')} (${c.picked})`, button: 'sendcalls', size: 26, primary: true }] : []),
        { text: t('close'), button: 'closecalls', size: 23 },
      ]);
    },
    /** Redraw the boards (Panel redraws only when the words change). */
    update() {
      if (!visible) return;
      trackRows(snap);
      for (const b of boards) b.p.lines(linesFor(b.id));
      if (wristLook) { wrist.lines(linesFor(mySeat(snap, client.id)?.station ?? 'L1')); wrist.mesh.visible = !!wrist.items?.length; }
      if (calls) this.calls(calls);
    },
  };
}
