// The HUD in MR: there is no DOM in a headset, so the same things go on Fortal Airways boards (board-panel.js),
// one near each door station, plus a call panel that opens by the handset you pressed. Text is kept short.
import { BoardPanel } from './board-panel.js';
import { STATIONS, STATION } from './cabin/layout.js';
import { t, L } from './i18n.js';
import { mySeat, myHints, flightNow } from './my-hints.js';
import { clock, secs, pct } from './hud.js';
import { iconFor, C } from './brand.js';

export function createMrHud({ scene, client }) {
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
  let snap = null, toast = null, alarm = null, visible = false, calls = null;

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
      const mine = myHints(s, me).slice(0, cap ? 3 : 4);
      if (!mine.length) out.push({ text: t('nothing'), tone: 'dim', size: 22, lines: 2 });
      for (const h of mine) {
        const left = h.deadline != null ? h.deadline - now : null;
        const tone = left == null ? '' : left < 0 ? 'late' : left < 10 ? 'urgent' : 'timed';
        out.push({ text: L(h.text), icon: iconFor(h.action), chip: left == null ? null : left < 0 ? t('late') : secs(left), tone, size: 24 });
      }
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
    get panels() { return [callPanel, ...boards.map((b) => b.p)]; },
    show(on) { visible = on; if (!on) { for (const b of boards) b.p.lines([]); callPanel.lines([]); } },
    setSnapshot(s) { snap = s; },
    toast(text, kind) { toast = { text, tone: kind === 'bad' ? 'late' : kind === 'good' ? 'good' : kind === 'warn' ? 'timed' : 'dim', icon: { good: 'check', warn: 'clock', bad: 'warn' }[kind] ?? 'dot', until: client.now() + 4000 }; },
    alarm(text) { alarm = { text, until: client.now() + 7000 }; },
    /** The handset panel ({ station, list } or null), placed by that handset. */
    calls(c) {
      calls = c;
      if (!visible) return;
      if (!c) { callPanel.lines([]); return; }
      if (c.quiz && c.at) { // over my question card in the crew room, facing me
        const s = c.at.z < -4.2 ? -1 : 1;
        callPanel.mesh.position.set(c.at.x, 1.5, c.at.z + s * 0.08);
        callPanel.mesh.rotation.set(0, s < 0 ? Math.PI : 0, 0);
      } else if (c.talk && c.at) { // by the passenger, over the aisle, facing it
        const side = c.at.x < 0 ? -1 : 1;
        callPanel.mesh.position.set(side * 0.25, 1.45, c.at.z);
        callPanel.mesh.rotation.set(0, side < 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      } else {
        const st = STATION[c.station];
        callPanel.mesh.position.set(st.handset.x - st.side * 0.15, st.handset.y + 0.2, st.handset.z - st.end * 0.45);
        callPanel.mesh.rotation.set(0, st.end < 0 ? 0 : Math.PI, 0);
      }
      callPanel.code = c.station ?? '';
      callPanel.lines([
        { label: c.title ?? `${t('calls')} ${c.station}`, size: c.title ? 26 : 30, color: C.ink },
        ...(c.list.length || c.talk ? [] : [{ text: t('noCalls'), tone: 'dim', size: 24 }]),
        ...c.list.map((x, i) => ({ text: x.label, button: `call:${i}`, key: i + 1, size: 25, primary: x.ready })),
        { text: t('close'), button: 'closecalls', size: 23 },
      ]);
    },
    /** Redraw the boards (Panel redraws only when the words change). */
    update() {
      if (!visible) return;
      for (const b of boards) b.p.lines(linesFor(b.id));
      if (calls) this.calls(calls);
    },
  };
}
