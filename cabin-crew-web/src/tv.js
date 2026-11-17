// The TV cast (Mond 2026-11-17: "ระบบ Cast บน TV", a live broadcast): ?tv=1&room=<room> on any screen joins the room as a
// spectator (no avatar, not crew) and shows the flight like a TV show.
// - The director cuts by what happens: the crew room at the briefing; down the aisle when a phase starts; the burning
//   seat when the battery fire breaks out; a crew member's shoulder when they do a step; the whole cabin from the back
//   in turbulence. With nothing happening it changes every few seconds. Cameras drift slowly while they hold.
// - Over it: the LIVE bug and the room, the flight phase and its clock, the crew at their doors (who is on camera), a
//   flash when something happens (red for a safety slip), and the debrief's stars at the end.
//   const tv = createTv({ camera, players, state, show, phaseLeft, stepWords, phaseTitle });
//   tv.event(e) for every room event; tv.state(s) on every snapshot; tv.frame(dt) every frame (it moves the camera)
import * as THREE from 'three';
import { CABIN, CREW_ROOM, STATION, fireAt, offCabin } from './cabin/layout.js';
import { t, L } from './i18n.js';

const HOLD = 2.8, IDLE = 7, FLASH = 2.8;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const CSS = `
  body.tv #hud, body.tv #status { display: none !important; }
  #tv { position: fixed; inset: 0; pointer-events: none; font-family: system-ui, "Leelawadee UI", sans-serif; color: #f6f1e7; z-index: 50; }
  #tv > * { position: absolute; }
  #tv .bug { top: 3vmin; left: 3vmin; display: flex; gap: 1.4vmin; align-items: center; font-size: 2.6vmin; background: rgba(20,28,44,0.8); padding: 1vmin 1.8vmin; border-radius: 1.2vmin; }
  #tv .bug b { font-weight: 800; letter-spacing: 0.12em; }
  #tv .live { background: #d6453a; color: #fff; font-weight: 800; padding: 0.3vmin 1.1vmin; border-radius: 0.6vmin; animation: tvpulse 2s ease-in-out infinite; }
  #tv .room { opacity: 0.75; }
  #tv .phase { top: 3vmin; right: 3vmin; text-align: right; background: rgba(20,28,44,0.8); padding: 1.2vmin 2vmin; border-radius: 1.2vmin; display: grid; gap: 0.4vmin; }
  #tv .phase b { font-size: 3.4vmin; }
  #tv .phase .clock { font: 800 6vmin system-ui, sans-serif; font-variant-numeric: tabular-nums; color: #f4b860; line-height: 1; }
  #tv .phase .small { font-size: 2.2vmin; opacity: 0.85; }
  #tv .phase .small.bad { color: #ff8a7a; opacity: 1; }
  #tv .cam { bottom: 3vmin; right: 3vmin; font-size: 2.2vmin; background: rgba(20,28,44,0.6); padding: 0.6vmin 1.4vmin; border-radius: 0.8vmin; text-transform: uppercase; letter-spacing: 0.1em; }
  #tv .who { bottom: 3vmin; left: 3vmin; display: flex; gap: 1vmin; flex-wrap: wrap; max-width: 64vw; }
  #tv .who span { font-size: 2.4vmin; background: rgba(20,28,44,0.8); padding: 0.6vmin 1.5vmin; border-radius: 99px; border: 0.3vmin solid transparent; }
  #tv .who span i { font-style: normal; opacity: 0.7; margin-right: 0.8vmin; }
  #tv .who span.on { border-color: #f4b860; color: #f4b860; }
  #tv .who .dim { opacity: 0.6; }
  #tv .flash { left: 50%; bottom: 14vmin; transform: translateX(-50%); font: 800 4.6vmin system-ui, "Leelawadee UI", sans-serif; padding: 1.4vmin 3.4vmin; border-radius: 1.6vmin; background: rgba(20,28,44,0.9); max-width: 86vw; text-align: center; animation: tvpop 0.35s ease-out; }
  #tv .flash.good { color: #9fe0a8; } #tv .flash.warn { color: #f4b860; } #tv .flash.bad { color: #fff; background: rgba(200,58,48,0.94); } #tv .flash.info { color: #f6f1e7; }
  #tv .board { left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(72vmin, 90vw); background: rgba(20,28,44,0.94); border: 0.3vmin solid #f4b860; border-radius: 2vmin; padding: 3vmin 4vmin; text-align: center; }
  #tv .board h1 { margin: 0; font-size: 4.6vmin; }
  #tv .board .stars { font-size: 9vmin; color: #f4b860; letter-spacing: 0.1em; } #tv .board .stars i { font-style: normal; color: #4a5468; }
  #tv .board p { font-size: 2.8vmin; margin: 1vmin 0; }
  #tv .sound { pointer-events: auto; left: 50%; top: 3vmin; transform: translateX(-50%); font-size: 2.2vmin; padding: 0.8vmin 1.8vmin; border-radius: 99px; border: 0; background: #f4b860; color: #141c2c; font-weight: 700; cursor: pointer; }
  @keyframes tvpulse { 50% { opacity: 0.55; } }
  @keyframes tvpop { from { opacity: 0; transform: translate(-50%, 8px); } }
  @media (prefers-reduced-motion: reduce) { #tv * { animation: none !important; } }`;

export function createTv({ camera, players, state, show, phaseLeft, stepWords, phaseTitle = (id) => id }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  document.body.classList.add('tv');
  const el = document.createElement('div');
  el.id = 'tv';
  el.innerHTML = `
    <div class="bug"><span class="live">${t('tvLive')}</span><b>CABIN CREW</b><span class="room"></span></div>
    <div class="phase"></div><div class="cam"></div><div class="who"></div>
    <div class="flash" hidden></div><div class="board" hidden></div>
    <button class="sound">${t('tvSound')}</button>`;
  document.body.append(el);
  const $ = (s) => el.querySelector(s);
  $('.room').textContent = new URLSearchParams(location.search).get('room') || 'lobby';
  $('.sound').addEventListener('click', (e) => e.currentTarget.remove());

  // ---------------------------------------------------------------- the cameras
  const shot = { name: 'fwd', since: 0, focus: V(), who: null, pri: 0, seed: 0 };
  const pos = V(), at = V();
  const seen = () => [...players.remotes.values()].filter((r) => r.seen);
  const inRoom = () => { const s = state(); return !s || s.phase === 'lobby' || (seen().length > 0 && seen().every((r) => offCabin(r.avatar.root.position))); };
  function frame(k) {
    const d = Math.sin(k * 0.25 + shot.seed) * 0.1;
    switch (shot.name) {
      case 'room': pos.set(CREW_ROOM.x1 - 0.5 + d, 2.15, CREW_ROOM.z1 - 0.4); at.set(CREW_ROOM.table.x, 0.9, CREW_ROOM.table.z); return 64;
      case 'aft': pos.set(0.35 + d, 2.0, CABIN.rear - 1.4); at.set(0, 0.95, -2.5); return 62;
      case 'door': {
        const st = STATION[shot.who] ?? STATION.L1, side = st.side;
        pos.set(-side * 0.55 + d, 1.85, st.door.z - st.end * 1.6); at.set(st.door.x, 1.1, st.door.z); return 56;
      }
      case 'focus': pos.set(shot.focus.x < 0 ? 0.6 + d : -0.6 + d, 1.9, shot.focus.z + 1.5); at.copy(shot.focus); return 52;
      case 'follow': {
        const r = players.remotes.get(shot.who);
        if (r?.seen) {
          const p = r.avatar.root.position, y = r.avatar.root.rotation.y, fx = -Math.sin(y), fz = -Math.cos(y);
          pos.set(p.x - fx * 1.2 + fz * 0.3, p.y + 2.0, p.z - fz * 1.2 - fx * 0.3);
          at.set(p.x + fx * 1.2, p.y + 1.0, p.z + fz * 1.2);
          return 60;
        }
      } // falls through
      default: pos.set(-0.35 + d, 2.0, CABIN.front + 1.1); at.set(0, 0.95, 2.5); return 62;
    }
  }
  function cut(name, { focus = null, who = null, pri = 0 } = {}) {
    if (name !== 'room' && name !== 'follow' && inRoom() && state()?.phase !== 'flight') name = 'room';
    shot.name = name; shot.since = 0; shot.pri = pri; shot.who = who; shot.seed = Math.random() * 6;
    if (focus) shot.focus.copy(focus);
    const fov = frame(0);
    camera.position.copy(pos); camera.lookAt(at); camera.fov = fov; camera.updateProjectionMatrix();
    show(name === 'room' || (name === 'follow' && offCabin(pos)) ? 'room' : 'cabin');
    drawCam();
  }
  let rot = 0;
  function idleShot() {
    if (inRoom()) { rot += 1; const ps = seen(); return ps.length && rot % 2 ? cut('follow', { who: ps[Math.floor(rot / 2) % ps.length].id }) : cut('room'); }
    rot += 1;
    const ps = seen().filter((r) => !offCabin(r.avatar.root.position));
    if (ps.length && rot % 3 === 1) return cut('follow', { who: ps[Math.floor(rot / 3) % ps.length].id });
    return cut(rot % 3 === 2 ? 'aft' : 'fwd');
  }
  const playerAt = (station) => state()?.seats?.find((x) => x.station === station)?.player ?? null;

  // ---------------------------------------------------------------- the words
  function drawCam() {
    const name = players.remotes.get(shot.who)?.name;
    $('.cam').textContent = { room: t('tvCamRoom'), fwd: t('tvCamFwd'), aft: t('tvCamAft'), door: `${t('tvCamDoor')} ${shot.who ?? ''}`, focus: t('tvCamFocus'), follow: name ?? '' }[shot.name] ?? '';
    drawWho();
  }
  function drawWho() {
    const s = state();
    const crew = (s?.seats ?? []).filter((x) => x.player);
    $('.who').innerHTML = crew.length ? crew.map((x) => `<span class="${shot.who && (shot.who === x.player || shot.who === x.station) ? 'on' : ''}"><i>${esc(x.station)}</i>${esc(x.playerName)}</span>`).join('') : `<span class="dim">${esc(t('tvEmpty'))}</span>`;
  }
  let phaseHtml = '';
  function drawPhase(s) {
    let html;
    if (s?.phase === 'flight' && s.flight) {
      const crit = s.flight.criticals ?? 0;
      html = `<b>${esc(L(s.flight.phase?.title))}</b><span class="clock">${esc(phaseLeft(s))}</span><span class="small ${crit ? 'bad' : ''}">${crit ? `${t('tvSlips')} ${crit}` : t('tvSafe')}</span>`;
    } else if (s?.result) html = `<b>${esc(t('tvDebrief'))}</b>`;
    else html = `<b>${esc(t('tvBoarding'))}</b>`;
    if (html !== phaseHtml) { phaseHtml = html; $('.phase').innerHTML = html; }
  }
  let flashT = 0;
  function flash(words, tone = 'good') {
    const f = $('.flash');
    f.textContent = words; f.className = `flash ${tone}`; f.hidden = false; flashT = FLASH;
  }
  let boardFor = null;
  function drawBoard(s) {
    const b = $('.board');
    if (!s?.result) { b.hidden = true; boardFor = null; return; }
    if (boardFor === s.result) return;
    boardFor = s.result;
    const r = s.result, stars = Math.max(0, Math.min(3, r.stars ?? 0));
    b.innerHTML = `<h1>${esc(t('tvDebrief'))}</h1><div class="stars">${'★'.repeat(stars)}<i>${'★'.repeat(3 - stars)}</i></div><p>${esc(t('tvGrade'))} <b>${esc(String(r.grade ?? '').toUpperCase())}</b></p>`;
    b.hidden = false;
  }

  const api = {
    event(e) {
      const s = state();
      if (e.type === 'phase') {
        flash(phaseTitle(e.id), 'info');
        return cut(e.id === 'briefing' ? 'room' : 'fwd', { pri: 2 });
      }
      if (e.type === 'open' && /fire/.test(e.run)) {
        flash(t('tvFire'), 'bad');
        const f = fireAt(s?.flight?.world?.fire);
        return f ? cut('focus', { focus: V(f.x, f.y, f.z), pri: 3 }) : cut('fwd', { pri: 3 });
      }
      if (e.type === 'open' && /turbulence/.test(e.run)) { flash(t('tvTurbulence'), 'warn'); return cut('aft', { pri: 2 }); }
      if (e.type === 'critical') { flash(`${t('tvSlip')}  ${L(e.violation?.text)}`, 'bad'); return; }
      if (e.type === 'debrief') { flash(`${'★'.repeat(e.stars ?? 0)}${'☆'.repeat(3 - (e.stars ?? 0))}`, (e.stars ?? 0) >= 2 ? 'good' : 'warn'); return; }
      if (e.type === 'did' && (e.kind === 'step' || e.kind === 'violation')) {
        const words = stepWords(e);
        const crew = e.crew && e.crew !== 'ground' ? e.crew : null;
        if (words && crew) flash(`${crew}  ${words}${e.kind === 'step' ? ' ✓' : ''}`, e.kind === 'violation' ? 'bad' : 'good');
        if (shot.since < HOLD && shot.pri >= 1) return;
        const pid = crew && playerAt(crew);
        if (pid && players.remotes.get(pid)?.seen) return cut('follow', { who: pid, pri: 1 });
        if (crew && STATION[crew]) return cut('door', { who: crew, pri: 1 });
      }
    },
    state(s) { drawPhase(s); drawBoard(s); drawWho(); if (shot.name !== 'room' && inRoom() && s?.phase !== 'flight') cut('room'); },
    frame(dt) {
      shot.since += dt;
      for (const r of players.remotes.values()) if (r.avatar.tag) r.avatar.tag.visible = false; // (names are in the corner)
      if (shot.since > IDLE) idleShot();
      const fov = frame(shot.since);
      const k = 1 - Math.exp(-2.5 * dt);
      camera.position.lerp(pos, k);
      const look = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).add(camera.position).lerp(at, k);
      camera.lookAt(look);
      if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * k; camera.updateProjectionMatrix(); }
      if (flashT > 0) { flashT -= dt; if (flashT <= 0) $('.flash').hidden = true; }
      drawPhase(state());
    },
    info: () => ({ shot: shot.name, who: shot.who, flash: $('.flash').hidden ? null : $('.flash').textContent, phase: $('.phase').textContent, board: !$('.board').hidden, crew: $('.who').textContent }),
  };
  cut('room');
  return api;
}
