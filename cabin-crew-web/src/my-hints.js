// Reading the snapshot for one player: which hints are mine (PROTOCOL.md section 4), which object each
// one points at, and what my handset offers. Pure functions of the snapshot: nothing is remembered here.
import { objectFor, CALL_ACTIONS } from './cabin/layout.js';
import { STATIONS as CORE_STATIONS } from '../../cabin-crew-core/src/session.js';
import * as P from '../../cabin-crew-core/src/procedures/index.js';
import { L, callLabel, targetName } from './i18n.js';

/** My seat in this snapshot: { station, role } or null. */
export function mySeat(snap, myId) {
  const s = snap?.seats?.find((x) => x.player === myId);
  return s ? { station: s.station, role: s.role } : null;
}

/** The "mine" rule of PROTOCOL.md section 4. */
export function isMine(h, seat) {
  if (!seat) return false;
  // quiet: the Captain has only told the Purser it is coming. The rest of the crew see nothing on their own
  // screens until it begins. They can still do the step, when the Purser tells them out loud.
  if (h.quiet && seat.role !== 'purser') return false;
  const st = seat.station;
  if (h.cover) return true; // no helper crew: a station (or the Purser) nobody plays is everyone's job
  if (h.by === 'any') return !(h.taken ?? []).includes(st);
  if (h.by === 'owner') return h.owner === st;
  if (h.by === 'self') return h.target === st;
  if (h.by && typeof h.by === 'object') return !(h.not ?? []).includes(st);
  return h.by === seat.role;
}

// The most pressing first: when a fire, turbulence and call bells are all open (a flight with several players),
// the steps on a clock go above the drinks orders, soonest deadline on top. Steps with no clock keep their order.
export const myHints = (snap, seat) => (snap?.flight?.hints ?? []).filter((h) => isMine(h, seat))
  .map((h, i) => [h, i]).sort(([a, i], [b, j]) => (a.deadline ?? Infinity) - (b.deadline ?? Infinity) || i - j).map(([h]) => h);

/** A hint's identity across snapshots (the same step for the same target). */
export const hintKey = (h) => `${h.run ?? ''}/${h.key ?? ''}/${h.action}/${h.target ?? ''}`;

/** A hint of mine has left my list: did I do it (rather than it closing, or someone else taking it)? */
export function didIt(flight, h, seat) {
  const step = flight?.runs?.find((r) => r.key === h.run)?.steps.find((x) => x.key === h.key);
  if (step?.status === 'done') return true;
  // a step each crew member must do (by "any"): mine is done once my station is in its taken list
  const still = flight?.hints?.find((x) => hintKey(x) === hintKey(h));
  return !!(still && seat && (still.taken ?? []).includes(seat.station));
}

/** The interactable ids that should glow "do this now" for me. */
export function glowIds(snap, seat) {
  const out = new Set();
  for (const h of myHints(snap, seat)) {
    const id = objectFor(h.action, h.target, seat?.station);
    if (id) out.add(id);
  }
  return out;
}

/** Flight seconds now (PROTOCOL.md section 4). */
export function flightNow(snap, nowMs) {
  const f = snap?.flight;
  if (!f) return 0;
  return ((nowMs - f.startedAt) / 1000) * f.speed + f.skipped;
}

// The procedure definitions, to know which pending call steps a real crew member could still make
// early (a false "cabin secure"). The snapshot's runs carry step keys but not their action or rules.
const DEFS = {
  crew_briefing: P.crewBriefing, equipment_check: P.equipmentCheck, arm_doors: P.armDoors, safety_demo: P.safetyDemo, cabin_secure: P.cabinSecure,
  seated: P.seated(0), battery_fire: P.batteryFire, disarm_doors: P.disarmDoors,
  exit_row: P.exitRowBriefing, seat_mixup: P.seatMixup, giant_bag: P.giantBag, cart_service: P.cartService,
  call_bell: P.callBell('water'), // (only the "bring" words depend on the need; a live hint carries the right ones)
  turbulence_light: P.turbulenceLight,
};
const ROLE_OF = Object.fromEntries(CORE_STATIONS.map((s) => [s.station, s.role]));

function byFits(by, target, seat) {
  if (by == null || by === 'any') return true;
  if (by === 'owner') return (String(target).split(':')[0]) === seat.station;
  if (by === 'self') return target === seat.station;
  if (typeof by === 'object') return true;
  return ROLE_OF[seat.station] === by;
}

/**
 * What my handset offers: [{ action, target, label, text, ready }].
 * ready: one of my hints right now. The others are calls a real crew member could make too soon
 * (the room decides; making one is how the game teaches). Steps that the room only rejects
 * (early: 'reject') are left out, they would just say "try later".
 */
export function callsFor(snap, seat) {
  if (!seat || snap?.phase !== 'flight') return [];
  const out = [];
  const seen = new Set();
  for (const h of myHints(snap, seat)) {
    if (!CALL_ACTIONS.has(h.action)) continue;
    const k = `${h.action}|${h.target ?? ''}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ action: h.action, target: h.target ?? null, label: callLabel(h.action, h.target), text: L(h.text), ready: true });
  }
  for (const run of snap.flight.runs ?? []) {
    const def = DEFS[run.id];
    if (!def) continue;
    for (const s of run.steps) {
      if (s.status !== 'pending') continue;
      const i = s.key.indexOf(':');
      const stepId = i < 0 ? s.key : s.key.slice(0, i);
      const target = i < 0 ? null : s.key.slice(i + 1);
      const sd = def.steps.find((x) => x.id === stepId);
      const action = sd?.action ?? stepId;
      if (!sd || !CALL_ACTIONS.has(action) || sd.early === 'reject') continue;
      if (!byFits(sd.by, target, seat)) continue;
      const k = `${action}|${target ?? ''}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const words = sd.text ? Object.fromEntries(Object.entries(sd.text).map(([l, w]) => [l, w.replaceAll('{target}', targetName(target))])) : null;
      out.push({ action, target, label: callLabel(action, target), text: L(words), ready: false });
    }
  }
  return out;
}

const procOf = (runKey) => (runKey?.startsWith('secure_') ? 'cabin_secure' : runKey?.startsWith('seated_') ? 'seated'
  : runKey?.startsWith('call_') ? 'call_bell' : runKey === 'turbulence' ? 'turbulence_light' : runKey);

/** Words for a step or a mistake when no hint carries them (an early call, a 'never' rule). */
export function stepWords(runKey, stepKey, violationId = null) {
  const def = DEFS[procOf(runKey)];
  if (!def) return null;
  if (violationId) {
    const v = (def.never ?? []).find((x) => x.id === violationId);
    if (v) return v.text;
  }
  if (!stepKey) return null;
  const i = stepKey.indexOf(':');
  const sd = def.steps.find((x) => x.id === (i < 0 ? stepKey : stepKey.slice(0, i)));
  if (!sd?.text) return null;
  const target = i < 0 ? '' : targetName(stepKey.slice(i + 1));
  return Object.fromEntries(Object.entries(sd.text).map(([l, w]) => [l, w.replaceAll('{target}', target)]));
}
