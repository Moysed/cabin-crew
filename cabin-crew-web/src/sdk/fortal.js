// Fortal Game SDK · client/fortal.js
// Fortal OS launch contract v0 (the browser side; the token is checked by the Worker, worker/fortal.js).
// Fortal OS opens the game with ?room=&name=&map=&arena=&mode=&return=&token=, all optional (standalone still works).
// The token is read once and dropped from the address bar; "Back to Fortal" only goes to an allowed origin
// (the Worker's FORTAL_ORIGINS, from /api/fortal).
const params = new URLSearchParams(location.search);

export const fortal = {
  token: params.get('token'),
  arena: params.get('arena'),
  mode: params.get('mode') === 'mr' || params.get('mode') === 'pc' ? params.get('mode') : null,
  name: params.get('name'),
  // a headset paired to a venue (staff can send it into games: client/remote.js): which venue and device, and the
  // short-lived device token that opens its remote-control link (dropped from the address bar below)
  venue: /^[a-z0-9-]{1,40}$/.test(params.get('venue') ?? '') ? params.get('venue') : null,
  device: /^[a-z0-9-]{1,24}$/.test(params.get('device') ?? '') ? params.get('device') : null,
  devtoken: params.get('devtoken'),
  back: null, // the launcher's address, once allowed
  // the site that launched us (its return link's origin, read now: games rewrite the address bar later); the venue
  // link (client/remote.js) talks to it
  launcher: (() => { try { return new URL(params.get('return') ?? '').origin; } catch { return null; } })(),
};

// The game's own session (server/fortal.js issueSession): the room hands it over in the welcome, after it checked the
// launch token, and it proves who you are on reconnects (the launch token only lasts 10 minutes). Kept for this tab.
const SESSION = 'fortal.session';
/** The game session this tab holds, or null. */
export function savedSession() { try { return sessionStorage.getItem(SESSION); } catch { return null; } }
/** Keep (or with null, forget) the game session from a welcome: keepSession(msg.session). */
export function keepSession(session) {
  try { if (session) sessionStorage.setItem(SESSION, session); else sessionStorage.removeItem(SESSION); } catch { /* private mode */ }
}
/** What to put on the room's WebSocket URL to say who you are: the game session once you have one, else the launch token. */
export function identityParams() {
  const session = savedSession();
  if (session) return { session, ...(fortal.arena ? { arena: fortal.arena } : {}) };
  return fortal.token ? { token: fortal.token, ...(fortal.arena ? { arena: fortal.arena } : {}) } : {};
}

if (fortal.token || fortal.devtoken) { // not left in the address bar / history
  if (fortal.token) keepSession(null); // (a new launch: any session from before in this tab is someone else's, maybe)
  const clean = new URL(location.href);
  clean.searchParams.delete('token');
  clean.searchParams.delete('devtoken');
  history.replaceState(null, '', clean);
}

/** Resolves once the return link is checked; callbacks get the allowed URL (or nothing). */
export const fortalReady = (async () => {
  const back = params.get('return');
  if (!back) return null;
  try {
    const { origins = [] } = await fetch('/api/fortal').then((r) => r.json());
    const url = new URL(back);
    if (origins.includes(url.origin)) fortal.back = url.href;
  } catch { /* not allowed */ }
  return fortal.back;
})();

/**
 * Back to the Fortal OS launcher. Fortal OS opens games in a new tab, so close this one (the launcher is still open
 * behind it); if the browser keeps it open (it wasn't opened by a script), go to the launcher's address instead.
 * A paired venue headset (fortal.device) was opened in the same tab: go straight back.
 */
export function backToFortal() {
  if (!fortal.back) return;
  if (fortal.device) { location.href = fortal.back; return; } // (a paired headset: the launcher opened us in this same tab)
  window.close();
  setTimeout(() => { location.href = fortal.back; }, 200); // (still here: it couldn't close)
}
