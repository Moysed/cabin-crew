// The PC screen's HUD: a DOM overlay. Lobby (stations, ready, start), flight (phase, time left, my checklist,
// toasts, the alarm), the handset call panel, and the debrief. MR uses hud-mr.js (3D boards) with the same words.
import { t, L, lang } from './i18n.js';
import { mySeat, myHints, flightNow, didIt, hintKey as keyOf } from './my-hints.js';
import { svgIcon, svgMark, iconFor, ICON } from './brand.js';
import { motion } from './motion.js';
import { PLAN } from './cabin/layout.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const secs = (s) => `${Math.max(0, Math.ceil(s))} ${t('s')}`;
export const clock = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const pct = (x) => `${Math.round((x ?? 0) * 100)}%`;
export const stars = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

/** A board's header strip: the Fortal Airways mark and name, and a code on the right (a flight number). */
const brand = (right = '') => `<header class="brand">${svgMark()}<span>${esc(t('airline'))}</span><span class="fno">${esc(right)}</span></header>`;
// Text cut into letters (whole Thai clusters) for the split-flap: each drops in once, a little after the last.
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const letters = (s) => (seg ? [...seg.segment(String(s))].map((x) => x.segment) : [...String(s)]);
const flapHtml = (s) => letters(s).map((c, i) => `<span${c === ' ' ? ' class="sp"' : ''} style="--i:${i}">${esc(c)}</span>`).join('');
/** Set innerHTML only when it changes (keeps focus, hover and animations). */
const put = (el, html) => { if (el.__h !== html) { el.innerHTML = html; el.__h = html; } };

export function createHud({ client, onCall, onCloseCalls, onSendCalls }) {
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
    if (what === 'start') client.send({ t: 'start', cabin: PLAN.key }); // (the venue's cabin: layout.js PLAN)
    if (what === 'again') client.send({ t: 'again' });
    if (what === 'call') onCall(Number(arg));
    if (what === 'closecalls') onCloseCalls();
    if (what === 'sendcalls') onSendCalls();
  });

  function lobby(s) {
    const me = mySeat(s, client.id);
    const myP = s.players.find((p) => p.id === client.id);
    // a boarding pass per station: the station code, who holds it, and a stub with "take" or "ready"
    const rows = s.seats.map((seat) => {
      const mine = seat.player === client.id;
      const who = seat.player ? `<b>${esc(seat.playerName)}${mine && seat.playerName?.toLowerCase() !== t('you').toLowerCase() ? ` (${t('you')})` : ''}</b>` : `<b class="dim">${t('helper')}</b>`;
      const ready = seat.player && s.players.find((p) => p.id === seat.player)?.ready;
      const stub = !seat.player ? `<button data-do="seat:${seat.station}">${t('take')}</button>` : ready ? `<span class="ok">${svgIcon('check')}${t('ready')}</span>` : '';
      return `<li class="${mine ? 'me' : seat.player ? '' : 'open'}"><span class="st">${seat.station}</span><span class="who">${who}<span class="role">${esc(L(seat.name))}</span></span><span class="stub">${stub}</span></li>`;
    }).join('');
    const canStart = !!s.seats.find((x) => x.station === 'L1')?.player;
    put(els.lobby, `${brand(t('checkin'))}<div class="in">
      <h1>${t('title')}</h1><p class="story">${t('lobbyStory')}</p><p class="dim small">${t('lobbyHelp')}</p>
      <ul class="stations">${rows}</ul>
      <div class="row">
        ${me ? `<button data-do="ready:${myP?.ready ? 'off' : 'on'}" class="ghost">${myP?.ready ? t('notReady') : t('ready')}</button>` : ''}
        <button data-do="start" class="primary" ${me && canStart ? '' : 'disabled'}>${t('start')}</button>
      </div>
      ${canStart ? '' : `<p class="warn">${t('needPurser')}</p>`}</div>`);
  }

  // the flight board is built once and then patched, so a row that is already up never flips again
  let fl = null;
  function flightBoard() {
    if (fl) return fl;
    els.flight.classList.add('board');
    els.flight.innerHTML = `${brand()}
      <div class="phase"><b class="flap"></b><span class="time" id="phase-left"></span></div>
      <div class="me"></div>
      <div class="body"><div class="extra"></div>
        <h2><span>${t('todo')}</span><span>${t('when')}</span></h2>
        <ul class="todo"></ul><p class="more dim small" hidden></p><p class="none dim" hidden>${t('nothing')}</p><p class="others dim small" hidden></p>
        <div class="msgs" aria-live="polite"></div></div>`;
    const q = (sel) => els.flight.querySelector(sel);
    fl = { fno: q('.fno'), title: q('.phase b'), time: q('.time'), me: q('.me'), extra: q('.extra'), todo: q('.todo'), more: q('.more'), none: q('.none'), others: q('.others'), msgs: q('.msgs') };
    return fl;
  }

  function flight(s) {
    const f = s.flight, me = mySeat(s, client.id);
    const now = flightNow(s, client.now());
    const mine = myHints(s, me);
    const purser = me?.role === 'purser';
    const b = flightBoard();
    // (steps the Captain has only warned the Purser about are not counted on anyone else's screen)
    const others = (f.hints ?? []).filter((h) => purser || !h.quiet).length - mine.length;
    const st = f.world?.story;
    put(b.fno, st ? esc(`${L(st.from)} → ${L(st.to)}  ${st.flight}`) : '');
    const title = L(f.phase?.title) ?? '';
    if (b.title.__t !== title) { b.title.__t = title; b.title.innerHTML = flapHtml(title); }
    const clockNow = f.phase ? clock(f.phase.endsAt - now) : '';
    if (b.time.textContent !== clockNow) b.time.textContent = clockNow;
    put(b.me, me ? `<span>${t('mySeat')} <span class="code">${me.station}</span> ${esc(L(s.seats.find((x) => x.station === me.station)?.name))}</span>${f.criticals ? `<span class="bad">${svgIcon('warn')}${f.criticals} ${t('criticals')}</span>` : ''}` : t('noSeat'));
    // the Captain on the interphone: only the Purser hears it, and has to tell the crew out loud
    const cap = purser ? f.world?.captain : null;
    const call = cap ? `<div class="captain" data-captain="${esc(cap.id)}">${svgIcon('handset')}<div><b>${t('captainCalls')}</b><div>${t(`captain_${cap.id}`).replace('{n}', Math.max(0, Math.ceil(cap.until - now)))}</div><div class="tell">${t('captainTell')}</div></div></div>` : '';
    // the flight of the day, while the crew are still in the crew room
    const story = st && f.phase?.id === 'briefing' ? `<div class="story" data-story="${esc(st.flight)}">
        <b>${esc(t('airline'))} ${esc(t('storyFlight').replace('{flight}', st.flight).replace('{from}', L(st.from)).replace('{to}', L(st.to)))}</b>
        <div>${esc(t('storyLine').replace('{h}', Math.floor(st.mins / 60)).replace('{m}', st.mins % 60).replace('{n}', st.pax))}</div>
        <div class="dim">${esc(t(f.world.briefing?.go ? 'room_go' : 'storyGo'))}</div></div>` : '';
    put(b.extra, story + call);
    rowsFor(s, f, me, mine, now);
    b.none.hidden = mine.length > 0;
    b.others.hidden = !(others > 0);
    if (others > 0) put(b.others, `${others} ${t('others')}`);
  }

  // My rows, one at a time: at most ROWS on the board, the soonest clock on top (myHints sorts them), the rest a
  // "+N more" count. A row flips in once. When I finish it, it turns to a green tick, holds, flaps away, the rows
  // below close up and the next one flips into the free slot. A row pushed down by a more urgent one just leaves.
  // States (li.dataset.state): in -> up -> done -> out (removed). Done and leaving rows keep their slot until gone.
  const ROWS = 4, HOLD = 600;
  const rows = new Map(); // key -> { li, state, h }
  let rowsPhase = null;
  const EASE_IN = 'cubic-bezier(0.16, 1, 0.3, 1)', EASE_OUT = 'cubic-bezier(0.4, 0, 1, 1)';
  function rowHtml(h, now) {
    const left = h.deadline != null ? h.deadline - now : null;
    const when = left == null ? (h.optional ? `<span class="dim">${t('optional')}</span>` : '')
      : left < 0 ? `<b class="chip late">${t('late')}</b>` : `<b class="chip">${secs(left)}</b>`;
    return { left, html: `${svgIcon(iconFor(h.action))}<span class="tx">${h.quiet ? `<i class="tag">${t('quietTag')}</i>` : ''}${esc(L(h.text))}</span><span class="tm">${when}</span>` };
  }
  /** Move rows to their new places, sliding each from where it was (FLIP). */
  function placeRows(ul, order) {
    const before = motion ? new Map(order.map((r) => [r.li, r.li.getBoundingClientRect().top])) : null;
    let prev = null;
    for (const r of order) {
      const at = prev ? prev.nextSibling : ul.firstChild;
      if (at !== r.li) ul.insertBefore(r.li, at);
      prev = r.li;
    }
    if (!before) return;
    for (const r of order) {
      const was = before.get(r.li);
      if (was == null || !r.li.isConnected) continue;
      const dy = was - r.li.getBoundingClientRect().top;
      if (Math.abs(dy) > 0.5 && r.state !== 'in') r.li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 180, easing: EASE_IN });
    }
  }
  function leave(key, r) {
    r.state = 'out';
    r.li.dataset.state = 'out';
    const gone = () => {
      const ul = r.li.parentNode;
      r.li.remove();
      rows.delete(key);
      if (ul && motion) placeRows(ul, [...ul.children].map((li) => rows.get(li.dataset.key)).filter(Boolean));
      if (snap?.phase === 'flight') flight(snap); // (the free slot fills now, not at the next tick)
    };
    if (!motion) return gone();
    r.li.animate([{ transform: 'perspective(500px) rotateX(0)', opacity: 1 }, { transform: 'perspective(500px) rotateX(88deg)', opacity: 0 }],
      { duration: 200, easing: EASE_OUT, fill: 'forwards' }).finished.then(gone, gone);
  }
  function rowsFor(s, f, me, mine, now) {
    const ul = fl.todo;
    // a new phase: a clean board, its first rows flipping in one after another
    const phase = f.phase?.id ?? null;
    let stagger = false;
    if (phase !== rowsPhase) {
      rowsPhase = phase;
      for (const r of rows.values()) r.li.getAnimations().forEach((a) => a.cancel());
      rows.clear();
      ul.textContent = '';
      stagger = true;
    }
    const want = mine.slice(0, ROWS), wantKeys = new Set(want.map(keyOf)), mineKeys = new Set(mine.map(keyOf));
    // rows that are up but no longer wanted: done (a tick, hold, then away) or just away
    for (const [key, r] of rows) {
      if (r.state !== 'up' && r.state !== 'in') continue;
      if (wantKeys.has(key)) continue;
      if (!mineKeys.has(key) && didIt(f, r.h, me)) {
        r.state = 'done';
        r.li.dataset.state = 'done';
        r.li.classList.remove('now', 'timed', 'urgent', 'late', 'quiet');
        put(r.li, `${svgIcon('check')}<span class="tx">${esc(L(r.h.text))}</span><span class="tm"></span>`);
        setTimeout(() => { if (rows.get(key) === r && r.state === 'done') leave(key, r); }, HOLD);
      } else leave(key, r);
    }
    // the rows I keep, brought up to date
    for (const h of want) {
      const r = rows.get(keyOf(h));
      if (!r || (r.state !== 'up' && r.state !== 'in')) continue;
      r.h = h;
    }
    // new rows into free slots, in list order
    let n = 0;
    for (const h of want) {
      const key = keyOf(h);
      if (rows.has(key) || rows.size >= ROWS) continue;
      const li = document.createElement('li');
      li.dataset.key = key;
      li.dataset.state = 'in';
      const r = { li, state: 'in', h };
      rows.set(key, r);
      ul.appendChild(li);
      const up = () => { if (r.state === 'in') { r.state = 'up'; li.dataset.state = 'up'; } };
      if (motion) {
        li.animate([{ transform: 'perspective(500px) rotateX(-88deg)', opacity: 0.2 }, { transform: 'none', opacity: 1 }],
          { duration: 420, delay: stagger ? n * 70 : 0, easing: EASE_IN, fill: 'backwards' }).finished.then(up, up);
      } else up();
      n++;
    }
    // contents and colours of the live rows; the first of my list is the one to do now
    const first = want[0] && keyOf(want[0]);
    for (const [key, r] of rows) {
      if (r.state !== 'up' && r.state !== 'in') continue;
      const { left, html } = rowHtml(r.h, now);
      r.li.classList.toggle('now', key === first);
      r.li.classList.toggle('quiet', !!r.h.quiet);
      r.li.classList.toggle('timed', left != null && left >= 10);
      r.li.classList.toggle('urgent', left != null && left >= 0 && left < 10);
      r.li.classList.toggle('late', left != null && left < 0);
      put(r.li, html);
    }
    // order: live rows follow the list; done and leaving rows keep the slot they are in
    const slots = [...ul.children].map((li) => rows.get(li.dataset.key)).filter(Boolean);
    const live = slots.filter((r) => r.state === 'up' || r.state === 'in').sort((a, b) => want.indexOf(a.h) - want.indexOf(b.h));
    let i = 0;
    const order = slots.map((r) => (r.state === 'up' || r.state === 'in' ? live[i++] : r));
    if (order.some((r, j) => r !== slots[j])) placeRows(ul, order);
    // the rest of my list, as a count
    // (counted against the board's slots, not the rows up this instant: a slot waiting for its next row does not
    // make the count jump up and back)
    const more = mine.length - Math.min(mine.length, ROWS);
    fl.more.hidden = more <= 0;
    if (more > 0) put(fl.more, `+${more} ${esc(t('more'))}`);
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
      <li class="${row.critical ? 'crit' : ''}"><div>
        ${what.map((w) => `<b class="item">${esc(w)}</b>`).join('')}
        <div class="what"><span class="tag">${esc(t(row.status === 'late' ? 'status_late' : row.status))}</span>${row.critical ? `<span class="tag bad">${t('critical')}</span>` : ''}<span class="dim small">${esc(L(row.procedure))}</span></div>
        <div class="why">${esc(L(row.why))}</div>
      </div></li>`).join('');
    // who did what: a card and one award for every real player (core awards.js)
    const cards = (r.crew ?? []).map((c) => `
      <li class="${c.player === client.id ? 'me' : ''}" data-award="${esc(c.award.id)}"><div class="pass">
        <div class="award">${esc(L(c.award.title))}</div>
        <div class="who"><b>${esc(c.station)}</b>${esc(c.name)}</div>
        <div class="line">${esc(L(c.award.line))}</div>
        ${c.also.length ? `<div class="also">${t('alsoLabel')}${c.also.map((a) => `<span>${esc(L(a))}</span>`).join('')}</div>` : ''}
        <div class="stats"><span>${t('statDid')} <b>${c.did}</b></span><span>${t('statLate')} <b>${c.late}</b></span><span>${t('statSlips')} <b>${c.slips}</b></span><span>${t('statCared')} <b>${c.cared}</b></span></div>
      </div><div class="stub" aria-hidden="true">${svgIcon('plane')}${esc(c.station)}</div></li>`).join('');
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
    const starIcons = [0, 1, 2].map((i) => `<svg class="s${i < r.stars ? ' on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON.star}"/></svg>`).join('');
    els.debrief.classList.add('board');
    els.debrief.innerHTML = `${brand(snap?.flight?.world?.story?.flight ?? '')}<div class="in">
      <h1>${t('debrief')}</h1>
      <div class="verdict"><div class="stars" role="img" aria-label="${r.stars} / 3" data-stars="${stars(r.stars)}">${starIcons}</div>
      <p class="grade ${r.grade}">${r.grade === 'pass' ? t('pass') : t('fail')}</p></div>
      <div class="scores">${score('safety')}${score('teamwork')}${score('passengers')}</div>
      ${cards ? `<h2>${t('crewTitle')}</h2><ul class="crew">${cards}</ul>` : ''}
      ${r.helpers ? `<p class="dim small helpers">${t('helpersDid').replace('{n}', r.helpers)}</p>` : ''}
      ${r.warning ? `<p class="dim small warning">${t('warningLine').replace('{a}', r.warning.ahead).replace('{n}', r.warning.total)}</p>` : ''}
      ${peak}
      <h2>${t('rows')}</h2>
      ${rows.length ? `<ol class="rows">${list}</ol>` : `<p>${t('clean')}</p>`}
      <div class="row"><button data-do="again" class="primary">${t('again')}</button></div></div>`;
  }

  const api = {
    render(s) {
      snap = s;
      const ph = s?.phase;
      els.lobby.hidden = ph !== 'lobby';
      els.flight.hidden = ph !== 'flight';
      els.debrief.hidden = ph !== 'debrief';
      els.lobby.classList.add('board');
      els.calls.classList.add('board');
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
      el.innerHTML = `${svgIcon({ good: 'check', warn: 'clock', bad: 'warn' }[kind] ?? 'dot')}<span></span>`;
      el.lastChild.textContent = t(keyOrText);
      // in flight a message is the board's own message line, at its foot (newest on top, two at most)
      const host = snap?.phase === 'flight' ? flightBoard().msgs : els.toasts;
      host.prepend(el);
      while (host.children.length > (host === els.toasts ? 4 : 2)) host.lastChild.remove();
      setTimeout(() => el.remove(), 4200);
    },
    alarm(text, why) {
      els.alarm.innerHTML = `<span class="code">${svgIcon('warn')}<b>${t('critical')}</b></span><div class="msg">${esc(text)}<div class="why">${esc(why)}</div></div>`;
      els.alarm.hidden = false;
      clearTimeout(alarmTimer);
      alarmTimer = setTimeout(() => { els.alarm.hidden = true; }, 7000);
    },
    phaseCard(title) {
      if (snap?.phase !== 'flight') return;
      els.card.innerHTML = flapHtml(title);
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
      const btn = (x, i) => `<button data-do="call:${i}" data-call="${x.action}${x.target ? `:${x.target}` : ''}" aria-pressed="${!!x.picked}" class="${x.ready ? 'primary' : 'ghost'}${x.picked ? ' picked' : ''}"><span class="k">${i + 1}</span><span>${esc(x.label)}<small>${esc(x.text)}</small></span></button>`;
      const pick = c.picked != null; // (the handset: tick, then call)
      const now = c.list.map((x, i) => [x, i]).filter(([x]) => x.ready), other = c.list.map((x, i) => [x, i]).filter(([x]) => !x.ready);
      els.calls.innerHTML = `${brand(c.station ?? '')}<div class="in">
        <h2>${c.title ? esc(c.title) : `${t('calls')} ${c.station}`}</h2>
        ${c.list.length || c.talk ? '' : `<p class="dim">${t('noCalls')}</p>`}
        ${now.length ? `${c.talk ? '' : `<h3>${t('callsNow')}</h3>`}${now.map(([x, i]) => btn(x, i)).join('')}` : ''}
        ${other.length ? `<h3>${t('callsOther')}</h3>${other.map(([x, i]) => btn(x, i)).join('')}` : ''}
        ${pick && c.list.length ? `<p class="dim pickhint">${t('callPick')}</p><button data-do="sendcalls" class="send"${c.picked ? '' : ' disabled'}>${t('callSend')}${c.picked ? ` ${c.picked}` : ''} (Enter)</button>` : ''}
        <button data-do="closecalls" class="ghost close">${t('close')} (Esc)</button></div>`;
    },
  };
  return api;
}
