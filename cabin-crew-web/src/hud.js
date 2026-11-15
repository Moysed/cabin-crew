// The PC screen's HUD: a DOM overlay. Lobby (stations, ready, start), flight (phase, time left, my checklist,
// toasts, the alarm), the handset call panel, and the debrief. MR uses hud-mr.js (3D boards) with the same words.
import { t, L, lang } from './i18n.js';
import { mySeat, myHints, flightNow } from './my-hints.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const secs = (s) => `${Math.max(0, Math.ceil(s))} ${t('s')}`;
export const clock = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const pct = (x) => `${Math.round((x ?? 0) * 100)}%`;
export const stars = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

export function createHud({ client, onCall, onCloseCalls }) {
  const els = {
    lobby: $('#lobby'), flight: $('#flight'), debrief: $('#debrief'), calls: $('#calls'), toasts: $('#toasts'),
    alarm: $('#alarm'), card: $('#card'), aim: $('#aim'), status: $('#status'), help: $('#help'), cross: $('#crosshair'),
  };
  let snap = null;
  let alarmTimer = 0, cardTimer = 0;
  document.documentElement.lang = lang;
  els.help.textContent = t('clickToPlay');

  // one click handler for every button with data-do
  document.getElementById('hud').addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]');
    if (!b) return;
    e.stopPropagation();
    const [what, arg] = b.dataset.do.split(':');
    if (what === 'seat') client.send({ t: 'seat', station: arg });
    if (what === 'ready') client.send({ t: 'ready', on: arg === 'on' });
    if (what === 'start') client.send({ t: 'start' });
    if (what === 'again') client.send({ t: 'again' });
    if (what === 'call') onCall(Number(arg));
    if (what === 'closecalls') onCloseCalls();
  });

  function lobby(s) {
    const me = mySeat(s, client.id);
    const myP = s.players.find((p) => p.id === client.id);
    const rows = s.seats.map((seat) => {
      const mine = seat.player === client.id;
      const who = seat.player ? `${esc(seat.playerName)}${mine && seat.playerName?.toLowerCase() !== t('you').toLowerCase() ? ` (${t('you')})` : ''}` : `<span class="dim">${t('helper')}</span>`;
      const ready = seat.player && s.players.find((p) => p.id === seat.player)?.ready ? ` <span class="ok">${t('ready')}</span>` : '';
      const btn = !seat.player ? `<button data-do="seat:${seat.station}">${t('take')}</button>` : '';
      return `<li class="${mine ? 'me' : ''}"><b>${seat.station}</b><span class="role">${esc(L(seat.name))}</span><span class="who">${who}${ready}</span>${btn}</li>`;
    }).join('');
    const canStart = !!s.seats.find((x) => x.station === 'L1')?.player;
    els.lobby.innerHTML = `
      <h1>${t('title')}</h1><p class="story">${t('lobbyStory')}</p><p class="dim">${t('lobbyHelp')}</p>
      <ul class="stations">${rows}</ul>
      <div class="row">
        ${me ? `<button data-do="ready:${myP?.ready ? 'off' : 'on'}" class="ghost">${myP?.ready ? t('notReady') : t('ready')}</button>` : ''}
        <button data-do="start" class="primary" ${me && canStart ? '' : 'disabled'}>${t('start')}</button>
      </div>
      ${canStart ? '' : `<p class="warn">${t('needPurser')}</p>`}`;
  }

  function flight(s) {
    const f = s.flight, me = mySeat(s, client.id);
    const now = flightNow(s, client.now());
    const mine = myHints(s, me);
    const purser = me?.role === 'purser';
    // (steps the Captain has only warned the Purser about are not counted on anyone else's screen)
    const others = (f.hints ?? []).filter((h) => purser || !h.quiet).length - mine.length;
    const items = mine.map((h) => {
      const left = h.deadline != null ? h.deadline - now : null;
      const when = left == null ? (h.optional ? `<span class="dim">${t('optional')}</span>` : '')
        : left < 0 ? `<span class="bad">${t('late')}</span>` : `<span class="${left < 10 ? 'warnc' : 'dim'}">${secs(left)}</span>`;
      return `<li class="${h.quiet ? 'quiet' : ''}"><span>${h.quiet ? `<i class="tag">${t('quietTag')}</i>` : ''}${esc(L(h.text))}</span>${when}</li>`;
    }).join('');
    // the Captain on the interphone: only the Purser hears it, and has to tell the crew out loud
    const cap = purser ? f.world?.captain : null;
    const call = cap ? `<div class="captain" data-captain="${esc(cap.id)}"><b>${t('captainCalls')}</b><div>${t(`captain_${cap.id}`).replace('{n}', Math.max(0, Math.ceil(cap.until - now)))}</div><div class="tell">${t('captainTell')}</div></div>` : '';
    // the flight of the day, while the crew are still in the crew room
    const st = f.world?.story;
    const story = st && f.phase?.id === 'briefing' ? `<div class="story" data-story="${esc(st.flight)}">
        <b>Fortal Air ${esc(t('storyFlight').replace('{flight}', st.flight).replace('{from}', L(st.from)).replace('{to}', L(st.to)))}</b>
        <div>${esc(t('storyLine').replace('{h}', Math.floor(st.mins / 60)).replace('{m}', st.mins % 60).replace('{n}', st.pax))}</div>
        <div class="dim">${esc(t(f.world.briefing?.go ? 'room_go' : 'storyGo'))}</div></div>` : '';
    els.flight.innerHTML = `
      <div class="phase"><b>${esc(L(f.phase?.title))}</b><span class="time" id="phase-left">${f.phase ? clock(f.phase.endsAt - now) : ''}</span></div>
      <div class="me">${me ? `${t('mySeat')} <b>${me.station}</b> ${esc(L(s.seats.find((x) => x.station === me.station)?.name))}` : t('noSeat')}
        ${f.criticals ? ` <span class="bad">${f.criticals} ${t('criticals')}</span>` : ''}</div>
      ${story}${call}
      <h2>${t('todo')}</h2>
      ${items ? `<ul class="todo">${items}</ul>` : `<p class="dim">${t('nothing')}</p>`}
      ${others > 0 ? `<p class="dim small">${others} ${t('others')}</p>` : ''}`;
  }

  function debrief(s) {
    const r = s.result, rows = s.debrief ?? [];
    const score = (k) => `<div class="score"><span>${t(k)}</span><div class="bar"><i style="width:${pct(r.scores?.[k] ?? 0)}"></i></div><b>${pct(r.scores?.[k] ?? 0)}</b></div>`;
    // rows that share a procedure, a kind and a reason are one entry (eight unchecked items, one "why");
    // critical ones first, then in the order they happened
    const groups = [];
    const nameOf = (station) => (r.crew ?? []).find((c) => c.station === station)?.name ?? null; // real players only
    for (const row of rows) {
      const key = `${row.critical}|${L(row.procedure)}|${row.status}|${L(row.why)}`;
      const g = groups.find((x) => x.key === key);
      const who = nameOf(row.by);
      const what = who ? `${L(row.what)} (${who})` : L(row.what); // a slip somebody made carries their name
      if (g) g.what.push(what); else groups.push({ key, row, what: [what] });
    }
    for (const g of groups) { // the same slip at take-off and at landing: one line, x2
      const n = new Map();
      for (const w of g.what) n.set(w, (n.get(w) ?? 0) + 1);
      g.what = [...n].map(([w, c]) => (c > 1 ? `${w}  x${c}` : w));
    }
    groups.sort((a, b) => Number(b.row.critical) - Number(a.row.critical));
    const list = groups.map(({ row, what }) => `
      <li class="${row.critical ? 'crit' : ''}">
        <div class="what"><span class="tag">${esc(t(row.status === 'late' ? 'status_late' : row.status))}</span>${row.critical ? `<span class="tag bad">${t('critical')}</span>` : ''}<span class="dim small">${esc(L(row.procedure))}</span></div>
        ${what.map((w) => `<b class="item">${esc(w)}</b>`).join('')}
        <div class="why">${esc(L(row.why))}</div>
      </li>`).join('');
    // who did what: a card and one award for every real player (core awards.js)
    const cards = (r.crew ?? []).map((c) => `
      <li class="${c.player === client.id ? 'me' : ''}" data-award="${esc(c.award.id)}">
        <div class="who"><b>${esc(c.station)}</b>${esc(c.name)}</div>
        <div class="award">${esc(L(c.award.title))}</div>
        <div class="line">${esc(L(c.award.line))}</div>
        ${c.also.length ? `<div class="also">${t('alsoLabel')}${c.also.map((a) => `<span>${esc(L(a))}</span>`).join('')}</div>` : ''}
        <div class="stats"><span>${t('statDid')} <b>${c.did}</b></span><span>${t('statLate')} <b>${c.late}</b></span><span>${t('statSlips')} <b>${c.slips}</b></span><span>${t('statCared')} <b>${c.cared}</b></span></div>
      </li>`).join('');
    // the pile-up of a flight with more than one player: what came at once, and how much of it was done in time
    const p = r.peak;
    const kinds = new Map();
    for (const one of p?.runs ?? []) kinds.set(L(one.title), (kinds.get(L(one.title)) ?? 0) + 1);
    const share = p?.total ? p.ok / p.total : 1;
    const peak = p ? `
      <div class="peak">
        <h2>${t('peakTitle')}</h2>
        <div class="came">${[...kinds].map(([k, n]) => `<span>${esc(k)}${n > 1 ? `  x${n}` : ''}</span>`).join('')}</div>
        <div class="score"><span>${t('peakLine').replace('{ok}', p.ok).replace('{n}', p.total)}</span><div class="bar"><i style="width:${pct(share)}"></i></div><b>${pct(share)}</b></div>
      </div>` : '';
    els.debrief.innerHTML = `
      <h1>${t('debrief')}</h1>
      <div class="stars" aria-label="${r.stars} / 3">${stars(r.stars)}</div>
      <p class="grade ${r.grade}">${r.grade === 'pass' ? t('pass') : t('fail')}</p>
      <div class="scores">${score('safety')}${score('teamwork')}${score('passengers')}</div>
      ${cards ? `<h2>${t('crewTitle')}</h2><ul class="crew">${cards}</ul>` : ''}
      ${r.helpers ? `<p class="dim small helpers">${t('helpersDid').replace('{n}', r.helpers)}</p>` : ''}
      ${r.warning ? `<p class="dim small warning">${t('warningLine').replace('{a}', r.warning.ahead).replace('{n}', r.warning.total)}</p>` : ''}
      ${peak}
      <h2>${t('rows')}</h2>
      ${rows.length ? `<ol class="rows">${list}</ol>` : `<p>${t('clean')}</p>`}
      <div class="row"><button data-do="again" class="primary">${t('again')}</button></div>`;
  }

  const api = {
    render(s) {
      snap = s;
      const ph = s?.phase;
      els.lobby.hidden = ph !== 'lobby';
      els.flight.hidden = ph !== 'flight';
      els.debrief.hidden = ph !== 'debrief';
      els.cross.hidden = ph === 'lobby' || ph === 'debrief';
      if (ph === 'lobby') lobby(s);
      if (ph === 'flight') flight(s);
      if (ph === 'debrief' && s.result) debrief(s);
      document.body.dataset.phase = ph ?? '';
      if (ph !== 'flight') { els.alarm.hidden = true; els.card.hidden = true; }
    },
    /** A few times a second: the clocks move without a new snapshot. */
    tick() {
      if (snap?.phase === 'flight') flight(snap);
    },
    toast(keyOrText, kind = 'info') {
      const el = document.createElement('div');
      el.className = `toast ${kind}`;
      el.textContent = t(keyOrText);
      els.toasts.prepend(el);
      while (els.toasts.children.length > 4) els.toasts.lastChild.remove();
      setTimeout(() => el.remove(), 4200);
    },
    alarm(text, why) {
      els.alarm.innerHTML = `<b>${t('critical')}</b><div>${esc(text)}</div><div class="why">${esc(why)}</div>`;
      els.alarm.hidden = false;
      clearTimeout(alarmTimer);
      alarmTimer = setTimeout(() => { els.alarm.hidden = true; }, 7000);
    },
    phaseCard(title) {
      if (snap?.phase !== 'flight') return;
      els.card.textContent = title;
      els.card.hidden = false;
      clearTimeout(cardTimer);
      cardTimer = setTimeout(() => { els.card.hidden = true; }, 2200);
    },
    aim(label) { els.aim.textContent = label ?? ''; els.aim.hidden = !label; },
    status(html) { els.status.innerHTML = html; },
    help(on) { els.help.hidden = !on; },
    /** The handset panel: { station, list } or null. */
    calls(c) {
      els.calls.hidden = !c;
      if (!c) return;
      els.card.hidden = true; // the phase title card would sit on top of the panel
      const btn = (x, i) => `<button data-do="call:${i}" data-call="${x.action}${x.target ? `:${x.target}` : ''}" class="${x.ready ? 'primary' : 'ghost'}"><span class="k">${i + 1}</span>${esc(x.label)}<small>${esc(x.text)}</small></button>`;
      const now = c.list.map((x, i) => [x, i]).filter(([x]) => x.ready), other = c.list.map((x, i) => [x, i]).filter(([x]) => !x.ready);
      els.calls.innerHTML = `
        <h2>${c.title ? esc(c.title) : `${t('calls')} ${c.station}`}</h2>
        ${c.list.length || c.talk ? '' : `<p class="dim">${t('noCalls')}</p>`}
        ${now.length ? `${c.talk ? '' : `<h3>${t('callsNow')}</h3>`}${now.map(([x, i]) => btn(x, i)).join('')}` : ''}
        ${other.length ? `<h3>${t('callsOther')}</h3>${other.map(([x, i]) => btn(x, i)).join('')}` : ''}
        <button data-do="closecalls" class="ghost close">${t('close')} (Esc)</button>`;
    },
  };
  return api;
}
