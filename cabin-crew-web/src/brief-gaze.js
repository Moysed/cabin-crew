// The crew room briefing in MR with no trigger and no walk to the screen (Mond 2026-12-01: "ถือแท่นตำแหน่งตัวเองแล้ว
// กด Trigger ละต้องไปกดตรงจอมันแปลก ... ไม่ละก็จับการมองที่จอบรีฟเอา"):
//   - sign in: touch your own card on the table with either hand;
//   - your safety / first-aid question opens over your card by itself once the briefing has started, while you are at
//     the table (answer it on that panel as before);
//   - the Purser starts the briefing, and later sends the crew to the aircraft, by LOOKING at the briefing screen for a
//     moment: a ring fills on the screen (the security search's look ring, search-look.js).
// The room still decides everything (interact.trigger: the same intents as a click). On a PC nothing changes.
//   const bg = createBriefGaze({ scene, interact, items });
//   every MR frame: bg.update(dt, { where, snap, head: Vector3, dir: Vector3, hands: [Vector3], camera })
import * as THREE from 'three';
import { createLookRing } from './search-look.js';

export const BRIEF = {
  touch: 0.2, // metres from my card's middle: a hand this close signs me in
  quizNear: 1.6, // metres from my card: the question opens by itself while I am at the table
  range: 8, // metres: looking at the screen from further than this does not count
  cone: 0.95, // cos of the angle off the screen's middle that still counts as looking at it (about 18 degrees)
  dwell: 1.2, // seconds of looking
  ring: 3, // the look ring's scale on the screen (the search ring is sized for a seat pocket an arm away)
};

export function createBriefGaze({ scene, interact, items }) {
  const ring = createLookRing(scene);
  ring.group.scale.setScalar(BRIEF.ring);
  let held = 0, wait = 0, cardWait = 0, quizWait = 0;
  const _p = new THREE.Vector3(), _to = new THREE.Vector3();
  const state = { looking: false, progress: 0, last: null };

  const posOf = (id) => items.get(id)?.mesh.getWorldPosition(_p) ?? null;

  return {
    get state() { return { ...state }; },
    reset() { held = 0; ring.show(null); state.looking = false; state.progress = 0; },
    update(dt, { where, snap, head, dir, hands = [], camera }) {
      wait -= dt; cardWait -= dt; quizWait -= dt;
      const b = snap?.phase === 'flight' ? snap.flight?.world?.briefing : null;
      const st = interact.seat?.station;
      if (where !== 'room' || !b || !st) { this.reset(); return; }

      // my card: a touch signs me in; at the table once the briefing runs, my question opens by itself
      const cardId = `brief:card:${st}`, card = posOf(cardId);
      if (card) {
        if (!b.signed?.[st] && cardWait <= 0 && hands.some((h) => h.distanceTo(card) < BRIEF.touch)) {
          cardWait = 1;
          state.last = interact.trigger(cardId);
        } else if (b.started && !b.answered?.[st] && b.questions?.[st] && !interact.callsOpen && quizWait <= 0 && head.distanceTo(card) < BRIEF.quizNear) {
          quizWait = 2;
          state.last = interact.trigger(cardId);
        }
      }

      // the screen: only while it would do something (start the briefing, or go to the aircraft) for me
      const can = interact.peek('brief:screen');
      const screen = (can?.id === 'start_briefing' || can?.id === 'go_to_aircraft') && posOf('brief:screen');
      if (!screen) { held = 0; ring.show(null); state.looking = false; state.progress = 0; return; }
      _to.copy(screen).sub(head);
      const d = _to.length();
      state.looking = d < BRIEF.range && _to.divideScalar(d || 1).dot(dir) > BRIEF.cone && wait <= 0;
      held = state.looking ? held + dt : Math.max(0, held - dt * 2);
      state.progress = Math.min(1, held / BRIEF.dwell);
      ring.show(held > 0 ? [screen.x + 0.13, screen.y, screen.z] : null, state.progress, camera); // (in front of the screen's face: it faces +X)
      if (state.progress >= 1) { held = 0; wait = 1.5; ring.show(null); state.last = interact.trigger('brief:screen'); }
    },
  };
}
