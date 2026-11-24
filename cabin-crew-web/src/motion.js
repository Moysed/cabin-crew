// One switch for the HUD's motion (the board rows, the phase flap, the toasts), on the PC and in the headset.
// The OS setting decides, unless the URL says otherwise: ?motion=1 forces it on, ?motion=0 off (remembered in
// this browser), ?motion=auto forgets the choice. A PC whose OS has animations turned off reports
// prefers-reduced-motion, and the Quest browser does not, so a demo on the PC needs the override to show the motion.

const KEY = 'cc.motion';

/** Pure: is motion on, from the URL search string, the remembered choice ('1' | '0' | null) and the OS setting. */
export function motionOn(search, stored, reduced) {
  const p = new URLSearchParams(search).get('motion');
  if (p === '1' || p === '0') return { on: p === '1', store: p };
  if (p === 'auto') return { on: !reduced, store: null, forget: true };
  if (stored === '1' || stored === '0') return { on: stored === '1' };
  return { on: !reduced };
}

function read() {
  if (typeof window === 'undefined') return true;
  let stored = null;
  try { stored = localStorage.getItem(KEY); } catch { /* (private mode) */ }
  const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const r = motionOn(location.search, stored, reduced);
  try {
    if (r.store) localStorage.setItem(KEY, r.store);
    if (r.forget) localStorage.removeItem(KEY);
  } catch { /* (private mode) */ }
  document.documentElement.dataset.motion = r.on ? 'on' : 'off';
  return r.on;
}

export const motion = read();
