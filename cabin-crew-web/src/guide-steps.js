// The one next step for me, and what to point at (Woodshop's headset guide, the same idea: Mond 2026-11-17 on the
// headset there: "ไม่มี Feedback visual ไม่รู้ต้องเล่นยังไง"). The boards by the doors already list my jobs and the thing
// glows; in a 30 m cabin the glow can be ten rows behind me, so guide-mr.js hangs an arrow over it.
// Pure: no three.js, no DOM (the words come in already chosen), so a node test can walk a whole flight through it.
//   nextStep(snap, seat, nowS, words) -> { key, text, id, tone } | null
import { objectFor } from './cabin/layout.js';
import { myHints } from './my-hints.js';

/** My most pressing hint as a step: id is the interactable to point at (cabin.items), or null (words only). */
export function nextStep(snap, seat, nowS, words = (w) => w) {
  if (snap?.phase !== 'flight' || !seat) return null;
  const h = myHints(snap, seat)[0];
  if (!h) return null;
  const left = h.deadline != null ? h.deadline - nowS : null;
  return {
    key: `${h.run}/${h.key}`,
    text: words(h.text),
    id: objectFor(h.action, h.target, seat.station),
    tone: left != null && left < 10 ? 'warn' : 'target',
  };
}
