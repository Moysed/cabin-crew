// What each hand (or the PC crosshair) is on, the "do this now" glow, and what a trigger does.
// A trigger only ever asks the room ({ t:'act', id, target }); the room decides and the next snapshot shows it.
// The handset opens the call panel instead. Holding things (the battery fire) is local in this pass and is
// shown to the others with the SDK 'set' message (data.hold). The drinks cart is shared: the room says who pushes it
// (world.cart.holder) and where it was last parked; while someone pushes it, it is drawn in front of that player.
import * as THREE from 'three';
import { REACH, CART, CART_REACH, clampCart } from './cabin/layout.js';
import { PALETTE } from './cabin/build.js';
import { mySeat, glowIds, callsFor } from './my-hints.js';
import { t, L } from './i18n.js';

const HOVER = new THREE.Color(PALETTE.hover);
const GLOW = new THREE.Color(PALETTE.amber);
const ray = new THREE.Raycaster();
/** Hidden things (a bag I carry, the hand-over spot before it is needed) cannot be touched. */
const shown = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };

export function createInteract({ cabin, client, hud, onHold = () => {}, autoBag = () => true }) {
  let snap = null, seat = null, glow = new Set();
  let nextQuiz = null; // { quiz, at }: the safety answer was right, the first-aid question opens once the room shows it
  const hovered = new Map(); // source key -> item id
  let hold = null; // 'extinguisher' | 'water' | 'ice' | 'kit' | 'juice' | 'coffee' | 'blanket' | 'sickbag' | 'bag' | null
  const cart = { pushing: false, holder: null, x: CART.home.x, z: CART.home.z }; // pushing: I am the one pushing it
  let stowedSeen = false;
  let bagGiven = false; // my bag came with me when the crew left the briefing (once a flight)
  let calls = null; // { station } while the handset panel is open
  const callListeners = [];

  const world = () => snap?.flight?.world ?? null;
  const openRun = (id) => (snap?.flight?.runs ?? []).some((r) => r.id === id);
  // the first-aid question straight after a right safety answer, on the same card, wherever the card was opened
  function openNextQuiz() {
    if (!nextQuiz?.armed || calls) return;
    if (snap?.flight?.world?.briefing?.questions?.[nextQuiz.quiz]?.kind !== 'aid') return; // (not in this snapshot yet)
    calls = { quiz: nextQuiz.quiz, at: nextQuiz.at };
    nextQuiz = null;
    api.renderCalls();
  }
  const send = (intent) => { client.send({ t: 'act', ...intent }); return intent; };

  function setHold(h) {
    hold = h;
    onHold(h);
  }

  /** What I can say to a passenger: handing over what I hold comes first. */
  const GIVABLE = new Set(['blanket', 'water', 'sickbag', 'juice', 'coffee']);
  function talkList() {
    const out = [];
    if (GIVABLE.has(hold)) out.push({ q: 'give', label: t(`q_give_${hold}`), text: '', ready: true });
    // the words follow the moment and what I know of this passenger (the room only needs to know which of the four)
    const paxSeat = calls?.talk, tw = world()?.talk;
    const phase = snap?.flight?.phase?.id;
    const bumpy = !!world()?.turbulence && !world().turbulence.soon;
    const known = (tw?.known ?? []).find((k) => k.seat === paxSeat && !k.solved);
    const words = {
      greet: bumpy ? 'q_greet_bumpy' : phase === 'boarding' || phase === 'doors' ? 'q_greet_boarding' : phase === 'landing' ? 'q_greet_landing' : 'q_greet',
      need: known && known.item !== 'reassure' ? 'q_need_known' : 'q_need',
      trip: (tw?.told ?? []).includes(paxSeat) ? 'q_trip_more' : 'q_trip',
      reassure: known?.item === 'reassure' ? `q_reassure_${known.kind}` : bumpy ? 'q_reassure_bumpy' : 'q_reassure',
    };
    for (const q of ['greet', 'need', 'trip', 'reassure']) out.push({ q, label: t(words[q]), text: '', ready: true });
    return out;
  }

  const GIVE = { water: 'serve_water', juice: 'serve_juice', coffee: 'serve_coffee', blanket: 'give_blanket', sickbag: 'give_sickbag' };
  const DRINKS = new Set(['water', 'juice', 'coffee']);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  function cartHome() { cart.pushing = false; cart.holder = null; cart.x = CART.home.x; cart.z = CART.home.z; }

  /** A passenger: what they need from me right now, from the world. */
  function paxIntent(target) {
    const w = world();
    if (/^(sit|stand):/.test(target)) return { id: 'reseat_passenger', target }; // the seat mix-up: move this one
    const ex = openRun('exit_row') ? w?.boarding?.exitRow?.find((e) => e.seat === target && !e.moved) : null;
    if (ex) return { id: ex.briefed ? 'reseat_passenger' : 'brief_exit_row', target };
    const call = w?.calls?.find((c) => c.seat === target && c.state !== 'done');
    if (call?.state === 'ringing') return { id: 'answer_call', target };
    if (call?.state === 'answered') return GIVE[hold] ? { id: GIVE[hold], target, give: true } : { local: `bring_${call.need}` };
    const meal = w?.service && !w.service.over ? w.service.meals?.find((m) => m.seat === target && !m.served) : null;
    if (meal && hold === 'meal') return api.cartNear() ? { id: 'serve_meal', target, give: true } : { local: 'cartFar' };
    const order = w?.service && !w.service.over ? w.service.orders.find((o) => o.seat === target && !o.served) : null;
    if (!order && meal) return { local: 'needMeal' };
    if (order) {
      if (!DRINKS.has(hold)) return { local: 'needDrink' };
      if (!api.cartNear()) return { local: 'cartFar' };
      return { id: `serve_${hold}`, target, give: true }; // the wrong drink: the room says not_now
    }
    return null;
  }

  /** What a trigger on this item means right now: an intent for the room, or something local. */
  function intentFor(item) {
    const w = world();
    switch (item.kind) {
      case 'lever': return { id: w?.doors?.[item.target]?.armed ? 'disarm_door' : 'arm_door', target: item.target };
      case 'window': return { id: 'crosscheck_door', target: item.target };
      case 'handle': return { id: 'open_door', target: item.target };
      case 'jumpseat': case 'card':
        if (item.target !== seat?.station) return { local: 'notYourSeat' };
        return { id: item.kind === 'card' ? 'silent_review' : 'sit_jumpseat', target: item.target };
      case 'handset': return { calls: item.target };
      case 'item': {
        // during the equipment check the rack is for checking; in the cruise R1's kit and any extinguisher can be carried
        if (openRun('equipment_check') || !w?.fire) return { id: 'check_item', target: item.target };
        const kind = item.target.split(':')[1];
        if (kind === 'extinguisher') return { pick: 'extinguisher' };
        if (item.target === 'R1:fire_bag') return { pick: 'kit' };
        return { id: 'check_item', target: item.target };
      }
      case 'pickup': return { pick: item.target };
      case 'fault': return { id: 'fix_fault', target: item.target };
      case 'galley': return { id: 'secure_galley' };
      case 'lav': return item.target === 'E' ? { fx: () => item.door.set(item.door.d > 0.1 ? 0 : item.door.max) } : { id: 'check_lav' };
      case 'fixture': return { fx: item.use };
      case 'supply': { // the service from scratch (a hand lets go of it where it goes; a click does it all)
        const p = w?.service?.prep, S = cabin.service;
        if (!p || w.service.over) return null;
        if (item.target === 'pack') return p.drinks ? null : api.cartNear() ? { id: 'load_cart' } : { local: 'cartFar' };
        if (item.target === 'jug') return p.pot ? null : !p.brewed ? { local: 'brewFirst' } : api.cartNear() ? { id: 'fill_pot' } : { local: 'cartFar' };
        if (p.meals) return null;
        if (p.heated) return api.cartNear() ? { id: 'load_meals' } : { local: 'cartFar' };
        if (S?.svc.box === 'oven') return { local: 'heating' };
        return { fx: () => S?.intoOven(1) }; // (a click: into the top oven, door shut)
      }
      case 'demo': case 'beltend': return { id: `demo_${item.target}` };
      case 'passenger': return { id: 'move_passengers' };
      case 'pax': return paxIntent(item.target);
      case 'talk': return { talk: item.target };
      case 'aside': return { aside: item.target }; // the "blocking the aisle" label over someone in the way: ask them to step into a free row (people.js)
      case 'pass': return { id: 'check_boarding_pass', target: item.target };
      case 'belt': return { id: 'fasten_belt', target: item.target };
      case 'bag': {
        const st = w?.boarding?.bag?.state;
        if (st === 'aisle') return { id: 'tag_bag' };
        if (st === 'tagged') return { pick: 'bag' };
        return null;
      }
      case 'handover': return hold === 'bag' ? { id: 'bag_to_door', give: true } : { local: 'needBag' };
      case 'crewbag': // my own bag, by the crew room door (any bag when nobody plays that station? no: only mine)
        if (item.target !== seat?.station) return { local: 'notYourBag' };
        return { pick: 'crewbag' };
      case 'crewbin':
        if (hold !== 'crewbag') return null;
        if (item.target !== seat?.station) return { local: 'notYourBin' };
        return { id: 'stow_crew_bag', target: `${seat.station}:crew_bag`, give: true };
      case 'briefscreen': { // the Purser runs the briefing from the screen
        const b = w?.briefing;
        if (!b) return null;
        const purserAway = !snap?.seats?.find((x) => x.role === 'purser')?.player; // (nobody plays the Purser: anyone runs it)
        if (seat?.role !== 'purser' && !purserAway) return { local: 'purserOnly' };
        if (!b.started) {
          const here = (snap?.seats ?? []).filter((x) => x.player).map((x) => x.station);
          return here.every((st) => b.signed?.[st]) ? { id: 'start_briefing' } : { local: 'notAllSigned' };
        }
        if (b.go) return { local: 'goAircraft' };
        if (Object.keys(b.answered).length < (snap?.seats ?? []).filter((x) => x.player).length) return { local: 'notAllAnswered' }; // (only the crew who are here answer)
        return { id: 'go_to_aircraft' };
      }
      case 'briefcard': { // my own card: sign in for duty, then my safety and first-aid questions
        const b = w?.briefing;
        if (!b) return null;
        if (item.target !== seat?.station) return { local: 'notYourCard' };
        if (!b.signed?.[item.target]) return { id: 'sign_in', target: item.target };
        if (!b.started) return { local: 'waitBriefing' };
        if (b.answered[item.target] || !b.questions?.[item.target]) return { local: 'answeredAlready' };
        return { quiz: item.target };
      }
      case 'search': { // the security search of my zone before boarding
        if (!openRun('equipment_check')) return { local: 'searchNotNow' };
        if (w?.searched?.[item.target]) return { local: 'searchedAlready' };
        return { local: 'searchOpenEach' }; // (the search is done by opening each compartment: cabin parts)
      }
      case 'cart': return { cart: true };
      case 'brake': return { id: 'brake_cart' };
      case 'bay': return api.haveCart() ? { id: 'stow_cart' } : { local: 'needCart' };
      case 'fire': {
        const state = w?.fire?.state;
        if (state === 'bagged') return { id: 'monitor_device' };
        if (hold === 'extinguisher') return { id: 'extinguish' };
        if (hold === 'water') return { id: 'pour_water' };
        if (hold === 'ice') return { id: 'use_ice' };
        if (hold === 'kit') return { id: 'bag_device' };
        return { id: 'pickup_device' }; // a bare hand on the device: allowed, and a lesson
      }
      default: return null;
    }
  }

  const callKey = (x) => `${x.action}|${x.target ?? ''}`;

  const api = {
    get hold() { return hold; },
    /** Empty my hands (a thing taken by hand was put back). */
    dropHold() { if (hold) setHold(null); },
    /** What a hand took for real (hands.js): the room checks it when I use it. */
    takeHold(h) { if (hold !== h) setHold(h); },
    get callsOpen() { return calls; },
    get seat() { return seat; },
    get cart() { return cart; },
    /** Where I stand (x, z): set by the page (the PC rig, or the head in MR). */
    mePos: () => ({ x: 0, z: 0 }),
    cartNear: () => dist(cart, api.mePos()) <= CART_REACH,
    haveCart: () => cart.pushing || dist(cart, CART.home) < 1.2,
    /** While I push it, the cart goes where the page puts it (in front of me). */
    moveCart(x, z) { if (!cart.pushing) return; const p = clampCart({ x, z }); cart.x = p.x; cart.z = p.z; },
    /** While another player pushes it, the page puts it in front of them. */
    followCart(x, z) { if (cart.pushing || !cart.holder) return; const p = clampCart({ x, z }); cart.x = p.x; cart.z = p.z; },
    /** The room's answer to my own request: what I handed over is gone from my hands. */
    onReply(r) {
      if (r?.ok && r.intent?.t === 'talk' && r.kind === 'given') { setHold(null); return; } // the passenger took it
      if (r?.ok && r.intent?.id === 'answer') { hud.toast(r.stood ? 'quizStood' : r.more ? 'quizNext' : r.right ? 'quizRight' : 'quizWrong', r.right ? 'good' : 'warn'); if (r.more && nextQuiz) { nextQuiz.armed = true; openNextQuiz(); } else nextQuiz = null; return; }
      if (r?.ok && r.searched) { // a compartment opened in my search: how many of the zone, and the zone done
        if (r.searched.done) hud.toast('searchClear', 'good');
        else hud.toast(t('searchCount').replace('{n}', r.searched.seen).replace('{of}', r.searched.of), 'info');
      }
      if (r?.ok && r.intent?.id === 'sign_in' && r.kind === 'step') hud.toast('signedIn', 'good');
      const id = r?.intent?.id;
      if (!r?.ok || !id || (r.kind !== 'step' && r.kind !== 'violation')) return;
      if (/^(serve_|give_)/.test(id) || id === 'bag_to_door' || id === 'stow_crew_bag') setHold(null);
      if (id === 'stow_cart' && r.kind === 'step') cartHome();
    },
    glowing: () => glow,
    talkList: () => talkList(),

    setSnapshot(s) {
      snap = s;
      seat = mySeat(s, client.id);
      glow = glowIds(s, seat);
      openNextQuiz();
      if (s?.phase !== 'flight') { if (hold) setHold(null); if (calls) api.closeCalls(); cartHome(); }
      const w = s?.flight?.world;
      const stowed = !!w?.service?.stowed;
      stowedSeen = stowed;
      // the cart: the room says who pushes it, and where it stands when nobody does
      const sc = w?.cart;
      if (sc) {
        cart.holder = sc.holder;
        cart.pushing = !!sc.holder && sc.holder === seat?.station;
        if (!sc.holder) { cart.x = sc.x; cart.z = sc.z; }
      }
      if (hold === 'bag' && w?.boarding?.bag?.state !== 'tagged') setHold(null); // gone, or left when the door shut
      if (hold === 'crewbag' && w?.crewBags?.[seat?.station] === 'stowed') setHold(null);
      // Leaving the briefing for the aircraft, I take my bag with me (Mond 2026-11-25: "really carry them": the step to
      // stow it only opens on board, so nobody ever went back for it). Once: if I put it down for something else, it
      // is not pushed back into my hands.
      const ph = s?.phase === 'flight' ? s.flight?.phase?.id : null;
      const leaving = (ph === 'briefing' && !!w?.briefing?.go) || ph === 'preflight';
      if (!leaving) bagGiven = false;
      else if (!bagGiven) {
        bagGiven = true;
        if (autoBag() && !hold && seat?.station && w?.crewBags && w.crewBags[seat.station] !== 'stowed') setHold('crewbag');
      }
      if (calls) api.renderCalls();
    },

    /** The item a source is on: { key, ray:{origin,dir}, max } (PC look) or { key, pos } (a hand). */
    pick(src) {
      if (src.pos) {
        let best = null, bestD = REACH.hand;
        for (const it of cabin.items.values()) {
          if (!shown(it.mesh)) continue;
          const d = it.pos.distanceTo(src.pos) + (it.kind === 'talk' ? 0.08 : 0); // (talking loses to a thing on them: a belt, a pass)
          if (d < bestD) { bestD = d; best = it.id; }
        }
        return best;
      }
      ray.set(src.ray.origin, src.ray.dir);
      ray.far = src.max ?? REACH.look;
      const meshes = [...cabin.items.values()].filter((it) => shown(it.mesh)).map((it) => it.mesh);
      // the talk box wraps the whole passenger, so it is hit first: anything on them (an open belt, a pass) behind it wins
      const hits = ray.intersectObjects(meshes, false);
      // (only what is ON a person: the seat back behind a face must not win over talking to them)
      const ON = new Set(['belt', 'pass', 'pax']);
      const kindOf = (h) => cabin.items.get(h.object.userData.item)?.kind;
      // ...and a job to put right (a "fault": a laptop on a lap, a tray, a bag; the fire and whoever sits by it) even past
      // the next passenger along: a window seat is aimed at through the people in the middle and aisle seats
      // (Mond 2026-11-24: a laptop only ever talked)
      const JOB = new Set(['fault', 'fire', 'passenger']);
      const onThem = (h) => ON.has(kindOf(h)) || JOB.has(kindOf(h));
      let hit = hits[0] && kindOf(hits[0]) === 'talk' ? hits.find(onThem) ?? hits[0] : hits[0];
      // several people of the same sort along the ray (the exit row: 5A at the window behind 5B): the one meant is the one
      // whose middle the ray passes nearest, not the first box it happens to clip on the way
      const PEOPLE = new Set(['talk', 'pax', 'passenger']);
      if (hit && PEOPLE.has(kindOf(hit))) {
        const sort = kindOf(hit) === 'talk' ? 'talk' : 'job';
        const sortOf = (h) => (kindOf(h) === 'talk' ? 'talk' : PEOPLE.has(kindOf(h)) ? 'job' : null);
        let bestD = Infinity;
        for (const h of hits) {
          if (sortOf(h) !== sort) continue;
          const d = ray.ray.distanceSqToPoint(cabin.items.get(h.object.userData.item).pos);
          if (d < bestD) { bestD = d; hit = h; }
        }
      }
      return hit?.object.userData.item ?? null;
    },

    /** Every frame: who is on what, and the glow. */
    update(dt, time, sources) {
      hovered.clear();
      for (const s of sources) { const id = api.pick(s); if (id) hovered.set(s.key, id); }
      const on = new Set(hovered.values());
      const pulse = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(time * 4));
      let styles = null;
      for (const it of cabin.items.values()) {
        if (it.mesh.userData.hit) { // an invisible hit shape (model look): it shows as a soft coloured shell while it glows
          const m = it.mesh.material, a = on.has(it.id) ? (it.mesh.userData.faint ? 0.08 : 0.3) : glow.has(it.id) ? pulse * 0.55 : 0;
          if (a) m.color.copy(on.has(it.id) ? HOVER : GLOW);
          m.opacity = a;
          m.visible = a > 0;
          continue;
        }
        // The cartoon look says it with the outline (a wide coloured one), so the thing keeps its own colours:
        // only a little of the tint is left on the surface. Without an outline, the surface carries it all.
        const ol = it.mesh.userData.outline, st = ol?.userData.styles, k = st ? 0.3 : 1;
        const e = it.mesh.material.emissive;
        if (on.has(it.id)) e.copy(HOVER).multiplyScalar(0.55 * k);
        else if (glow.has(it.id)) e.copy(GLOW).multiplyScalar(pulse * (st ? 0.1 : 1));
        else e.setRGB(0, 0, 0);
        if (st) {
          styles = st;
          ol.material = on.has(it.id) ? st.hover : glow.has(it.id) ? st.glow : st.plain;
        }
      }
      if (styles) { styles.hover.color.copy(HOVER); styles.glow.color.copy(GLOW).multiplyScalar(0.75 + pulse * 0.5); }
      // carrying the fire kit to the fire is the step itself
      if (hold === 'kit' && world()?.fire && api.nearFire?.() && !api.kitSent) { api.kitSent = true; send({ id: 'fetch_backup' }); }
    },

    hoveredBy: (key) => hovered.get(key) ?? null,

    /** The same path as a real trigger: a hand, a click, or window.game.clickOn. Returns what it did. */
    /** What a trigger on it would do now, without doing it (brief-gaze.js: look at the screen only when it would act). */
    peek(itemId) { const item = cabin.items.get(itemId); return item ? intentFor(item) : null; },
    trigger(itemId) {
      const item = cabin.items.get(itemId);
      if (!item) return { error: 'no_item' };
      const what = intentFor(item);
      if (!what) return { error: 'inert' };
      if (what.local) { hud.toast(what.local, 'info'); return what; }
      if (what.fx) { what.fx(); return what; } // only on this screen: a lavatory tap, flush, lav E's door
      if (what.calls) { api.openCalls(what.calls); return what; }
      if (what.talk) { api.openTalk(what.talk, item.pos); return what; }
      if (what.aside) { client.send({ t: 'aside', target: what.aside }); return what; } // (the room picks the row: session.js #asideSeat)
      if (what.quiz) { calls = { quiz: what.quiz, at: item.pos }; api.renderCalls(); return what; }
      if (what.cart) {
        if (cart.holder && !cart.pushing) { hud.toast('cartBusy', 'info'); return { ...what, busy: true }; }
        const mine = cart.pushing; // (offline the room answers inside send(), so read this first)
        client.send(mine ? { t: 'cart', do: 'park', x: cart.x, z: cart.z } : { t: 'cart', do: 'take' });
        hud.toast(mine ? 'cartParked' : 'cartTaken', 'info');
        return { ...what, pushing: !mine };
      }
      if (what.give) { const { give, ...intent } = what; send(intent); return what; } // the hands empty when the room says yes
      if (what.pick) { setHold(hold === what.pick ? null : what.pick); api.kitSent = false; return what; }
      if (['extinguish', 'pour_water', 'use_ice', 'bag_device'].includes(what.id)) { send(what); if (what.id !== 'extinguish') setHold(null); return what; }
      return send(what);
    },

    // ------------------------------------------------------------------ the handset panel
    onCalls(fn) { callListeners.push(fn); },
    openCalls(station) { calls = { station, picked: new Set() }; api.renderCalls(); },
    /** The talk menu for a passenger (their own seat), shown where the call panel goes. at: where they are. */
    openTalk(paxSeat, at = null) { calls = { talk: paxSeat, at }; api.renderCalls(); },
    closeCalls() { calls = null; for (const fn of callListeners) fn(null); },
    renderCalls() {
      if (calls.quiz) {
        const q = world()?.briefing?.questions?.[calls.quiz];
        if (!q || world()?.briefing?.answered?.[calls.quiz]) { api.closeCalls(); return; }
        const list = q.choices.map((c) => ({ label: L(c), text: '', ready: true }));
        for (const fn of callListeners) fn({ quiz: calls.quiz, talk: true, at: calls.at, title: `${t(q.kind === 'aid' ? 'quizTitleAid' : 'quizTitle')}: ${L(q.q)}`, list });
        return;
      }
      if (calls.talk) { for (const fn of callListeners) fn({ talk: calls.talk, at: calls.at, title: `${t('talkTo')} ${calls.talk}`, list: talkList() }); return; }
      // the handset (Mond 2026-11-24): tick what I will report, then one call tells them all
      const list = callsFor(snap, seat).map((x) => ({ ...x, picked: calls.picked.has(callKey(x)) }));
      for (const fn of callListeners) fn({ station: calls.station, list, picked: list.filter((x) => x.picked).length });
    },
    /** A line of the panel tapped (a click, its number key, an MR button): on the handset it ticks that call (or
     *  unticks it); in a talk menu or the briefing quiz it is the answer at once. */
    tap(i) {
      if (!calls) return null;
      if (calls.talk || calls.quiz) return api.call(i);
      const x = callsFor(snap, seat)[i];
      if (!x) return { error: 'no_call' };
      const k = callKey(x);
      if (calls.picked.has(k)) calls.picked.delete(k); else calls.picked.add(k);
      api.renderCalls();
      return { picked: calls.picked.has(k) };
    },
    /** Make every ticked call, in the list's order, and hang up. */
    sendPicked() {
      if (!calls?.picked?.size) return [];
      const made = callsFor(snap, seat).filter((x) => calls.picked.has(callKey(x)));
      for (const x of made) send({ id: x.action, ...(x.target != null ? { target: x.target } : {}) });
      api.closeCalls();
      return made;
    },
    /** Make one call from the open panel (index into the list, or { action, target }); in the talk menu, say that line. */
    call(which) {
      if (calls?.quiz) { // one of the three answers: the room says if it was the right one
        const q = world()?.briefing?.questions?.[calls.quiz];
        const i = typeof which === 'number' ? which : -1;
        if (!q || !(i >= 0 && i < q.choices.length)) return { error: 'no_call' };
        const was = calls;
        api.closeCalls();
        nextQuiz = { quiz: was.quiz, at: was.at, armed: false }; // (before sending: offline, the reply comes back inside send)
        send({ id: 'answer', target: `${was.quiz}:${i}` });
        return { answer: i };
      }
      if (calls?.talk) {
        const opt = typeof which === 'number' ? talkList()[which] : talkList().find((x) => x.q === which.q);
        if (!opt) return { error: 'no_call' };
        client.send({ t: 'talk', seat: calls.talk, q: opt.q, ...(opt.q === 'give' ? { item: hold } : {}) });
        api.closeCalls();
        return opt;
      }
      const list = callsFor(snap, seat);
      const c = typeof which === 'number' ? list[which] : list.find((x) => x.action === which.action && (x.target ?? null) === (which.target ?? null));
      if (!c) return { error: 'no_call' };
      send({ id: c.action, ...(c.target != null ? { target: c.target } : {}) });
      api.closeCalls();
      return c;
    },
  };
  return api;
}
