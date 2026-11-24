// Hold A + B on the right controller for a second: the sticks (walk on the left, turn on the right) go off, or back
// on. Mond 2026-11-24: "I just want a hotkey to toggle it". Both buttons, held, so it cannot happen by a stray press
// while the hands are busy with the cabin's things. It fires once per hold: let go of either button to arm it again.

export const HOLD_S = 1;

/** A hold timer: step(bothHeld, dt) -> true on the one frame the hold reaches HOLD_S. progress() is 0..1 for a buzz. */
export function holdToggle(hold = HOLD_S) {
  let t = 0, fired = false;
  return {
    step(both, dt) {
      if (!both) { t = 0; fired = false; return false; }
      if (fired) return false;
      t += dt;
      if (t < hold) return false;
      fired = true;
      return true;
    },
    progress: () => (fired ? 0 : Math.min(1, t / hold)),
  };
}
