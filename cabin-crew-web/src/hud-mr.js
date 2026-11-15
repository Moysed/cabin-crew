// The HUD in MR: there is no DOM in a headset, so the same things go on 3D boards (SDK Panel), one near each
// door station, plus a call panel that opens by the handset you pressed. Text is kept short.
import { Panel } from './sdk/xr/panel.js';
import { STATIONS, STATION } from './cabin/layout.js';
import { t, L } from './i18n.js';
import { mySeat, myHints, flightNow } from './my-hints.js';
import { clock, secs, pct, stars } from './hud.js';

const AMBER = '#ffbf47', RED = '#ff6b5e', GREEN = '#7fd69a', DIM = '#c9c4b8';
const cut = (s, n = 46) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function createMrHud({ scene, client }) {
  const boards = STATIONS.map((id) => {
    const st = STATION[id];
    const p = new Panel(scene, { width: 0.8, height: 0.62, px: 768 });
    p.mesh.material.depthTest = true; // a board on the wall, not drawn through the seats
    p.mesh.renderOrder = 0;
    p.mesh.position.set(st.board.x, st.board.y, st.board.z);
    p.mesh.rotation.y = st.end < 0 ? 0 : Math.PI;
    return { id, p };
  });
  const callPanel = new Panel(scene, { width: 0.6, height: 0.85, px: 900 });
  let snap = null, toast = null, alarm = null, visible = false, calls = null;

  function linesFor(station) {
    const s = snap;
    if (!s) return [{ text: t('title'), size: 40 }];
    const me = mySeat(s, client.id);
    const out = [];
    if (alarm && client.now() < alarm.until) out.push({ text: t('critical'), color: RED, size: 34 }, { text: cut(alarm.text, 60), color: RED, size: 24 });
    if (s.phase === 'lobby') {
      out.push({ text: `${t('lobby')}  ${station}`, color: AMBER, size: 34 });
      for (const seat of s.seats) {
        const who = seat.player ? `${seat.playerName}${seat.player === client.id ? ` (${t('you')})` : ''}` : t('helper');
        out.push({ text: `${seat.station}  ${who}`, size: 24, color: seat.player === client.id ? GREEN : DIM });
      }
      const holder = s.seats.find((x) => x.station === station)?.player;
      if (!holder) out.push({ text: `${t('take')} ${station}`, button: `seat:${station}`, size: 28 });
      if (me && s.seats.find((x) => x.station === 'L1')?.player) out.push({ text: t('start'), button: 'start', size: 28, color: GREEN });
      return out;
    }
    if (s.phase === 'flight') {
      const f = s.flight, now = flightNow(s, client.now());
      out.push({ text: `${L(f.phase?.title)}  ${f.phase ? clock(f.phase.endsAt - now) : ''}`, color: AMBER, size: 34 });
      out.push({ text: me ? `${t('mySeat')} ${me.station}` : t('noSeat'), size: 22, color: DIM });
      // the Captain on the interphone: on the Purser's boards only. The Purser tells the crew out loud.
      const cap = me?.role === 'purser' ? f.world?.captain : null;
      if (cap) {
        out.push({ text: cut(`${t('captainCalls')}: ${t(`captain_${cap.id}`).replace('{n}', Math.max(0, Math.ceil(cap.until - now)))}`, 60), size: 24, color: AMBER });
        out.push({ text: cut(t('captainTell'), 70), size: 18, color: DIM });
      }
      const mine = myHints(s, me).slice(0, cap ? 3 : 4);
      if (!mine.length) out.push({ text: t('nothing'), size: 22, color: DIM });
      for (const h of mine) {
        const left = h.deadline != null ? h.deadline - now : null;
        out.push({ text: cut(`${L(h.text)}${left != null ? `  ${left < 0 ? t('late') : secs(left)}` : ''}`), size: 24, color: left != null && left < 10 ? AMBER : '#fff3e2' });
      }
      if (toast && client.now() < toast.until) out.push({ text: cut(toast.text, 60), size: 22, color: toast.color });
      return out;
    }
    if (s.phase === 'debrief' && s.result) {
      const r = s.result;
      out.push({ text: `${t('debrief')}  ${stars(r.stars)}`, color: AMBER, size: 36 });
      out.push({ text: `${t('safety')} ${pct(r.scores.safety)}  ${t('teamwork')} ${pct(r.scores.teamwork)}  ${t('passengers')} ${pct(r.scores.passengers)}`, size: 20 });
      // every real player and their award; the board at a player's own door spells theirs out
      const crew = r.crew ?? [];
      for (const c of crew) {
        const mine = c.player === client.id;
        out.push({ text: cut(`${c.station} ${c.name}  ${L(c.award.title)}`, 50), size: 21, color: mine ? GREEN : c.station === station ? AMBER : '#fff3e2' });
        if (c.station === station) out.push({ text: cut(L(c.award.line), 70), size: 17, color: DIM });
      }
      if (r.peak) out.push({ text: `${t('peakTitle')}  ${t('peakLine').replace('{ok}', r.peak.ok).replace('{n}', r.peak.total)}`, size: 17, color: DIM });
      for (const row of (s.debrief ?? []).slice(0, crew.length > 2 ? 1 : 2)) {
        out.push({ text: cut(L(row.what), 54), size: 20, color: row.critical ? RED : '#fff3e2' });
        out.push({ text: cut(L(row.why), 70), size: 17, color: DIM });
      }
      out.push({ text: t('again'), button: 'again', size: 26 });
    }
    return out;
  }

  return {
    get panels() { return [callPanel, ...boards.map((b) => b.p)]; },
    show(on) { visible = on; if (!on) { for (const b of boards) b.p.lines([]); callPanel.lines([]); } },
    setSnapshot(s) { snap = s; },
    toast(text, kind) { toast = { text, color: kind === 'bad' ? RED : kind === 'good' ? GREEN : DIM, until: client.now() + 4000 }; },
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
      callPanel.lines([
        { text: c.title ?? `${t('calls')} ${c.station}`, color: AMBER, size: c.title ? 28 : 34 },
        ...(c.list.length || c.talk ? [] : [{ text: t('noCalls'), size: 24 }]),
        ...c.list.map((x, i) => ({ text: cut(x.label, 34), button: `call:${i}`, size: 26, color: x.ready ? GREEN : '#ffe0c8' })),
        { text: t('close'), button: 'closecalls', size: 24, color: DIM },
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
