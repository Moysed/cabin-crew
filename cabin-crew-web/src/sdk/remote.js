// Fortal Game SDK · client/remote.js
// Staff remote control for a venue's headsets. A headset paired to a venue (vr1, vr2... at "bangkok-1") is launched with
// ?venue=&device=&devtoken=. This keeps a link from the game to that device's place in the venue's hub on Fortal OS:
// the staff tablet sees what the headset is doing (game, scene, in MR, "waiting: put it on and tap"), and can send it
// back to the launcher, end the session, or launch another game.
//   import { connectDevice } from './sdk/remote.js';
//   connectDevice({ status: () => ({ game: 'my-game', map, room, scene, inMR, waitingForTap, players }), onEnd: () => {...} });
// Not a paired headset (no venue / device / devtoken): it does nothing and returns null, so call it unconditionally.
// The device token lasts 10 minutes; the hub answers with a 12 h ticket, renewed on every reconnect (kept for the tab).
import { fortal, backToFortal } from './fortal.js';

const HUB = 'https://fortal-os.fortal-interactive.workers.dev'; // (the default; a headset talks to the Fortal OS that launched it: its return link's site)
const TICKET = 'fortal.deviceTicket';
const STATUS_KEYS = ['game', 'map', 'room', 'scene', 'inMR', 'waitingForTap', 'players', 'controls', 'settings']; // (the hub keeps only these)

/**
 * status(): the headset's state now ({ game, map, room, scene, inMR, waitingForTap, players }); read every second,
 * sent when it changes, and every 10 s anyway. onEnd(): staff ended the session (end MR, leave the room, show it).
 * onReturn() / onLaunch(url): instead of the defaults (back to the launcher / go to the url). hub: Fortal OS's origin.
 * Settings staff can change from the tablet (0.9.1): declare them in status as controls: [{ key, label, options:
 * [{ value, label }] }] with their current values in settings: { key: value }; onSetting(key, value) gets a tap (only
 * a declared option's value), and the next status reports the new value.
 */
export function connectDevice({ status, onEnd = null, onReturn = null, onLaunch = null, onSetting = null, hub = null } = {}) {
  if (!fortal.venue || !fortal.device) return null;
  // the hub: what you pass, else the site that launched this headset (its return link: the old or the new Fortal OS
  // during a move; a redirect doesn't carry a WebSocket), else the default
  hub ??= fortal.launcher ?? HUB;
  if (!/^https?:\/\/(fortal-os\.|localhost)/.test(hub)) hub = HUB;
  const store = {
    get: () => { try { return JSON.parse(sessionStorage.getItem(TICKET) ?? 'null'); } catch { return null; } },
    set: (t) => { try { sessionStorage.setItem(TICKET, JSON.stringify({ venue: fortal.venue, device: fortal.device, ticket: t })); } catch { /* private mode */ } },
    drop: () => { try { sessionStorage.removeItem(TICKET); } catch { /* private mode */ } },
  };
  const link = { ws: null, open: false, last: '', attempt: 0, stopped: false, devtoken: fortal.devtoken };

  const ticket = () => { const t = store.get(); return t?.venue === fortal.venue && t?.device === fortal.device ? t.ticket : null; };
  const current = () => {
    const s = status?.() ?? {};
    return Object.fromEntries(STATUS_KEYS.filter((k) => s[k] !== undefined).map((k) => [k, s[k]]));
  };
  const send = (force = false) => {
    if (!link.open) return;
    const s = JSON.stringify(current());
    if (!force && s === link.last) return;
    link.last = s;
    try { link.ws.send(JSON.stringify({ type: 'status', ...JSON.parse(s) })); } catch { /* closing */ }
  };

  const command = (msg) => {
    if (msg.type === 'ticket' && typeof msg.ticket === 'string') { store.set(msg.ticket); return; }
    if (msg.type === 'return') { if (onReturn) onReturn(); else backToFortal(); return; }
    if (msg.type === 'end') { onEnd?.(); send(true); return; }
    if (msg.type === 'setting' && typeof msg.key === 'string') { // (staff changed a declared setting: only its options)
      const c = (status?.()?.controls ?? []).find((x) => x.key === msg.key);
      if (c && (c.options ?? []).some((o) => o.value === msg.value)) { onSetting?.(msg.key, msg.value); send(true); }
      return;
    }
    if (msg.type === 'launch' && typeof msg.url === 'string') {
      let url;
      try { url = new URL(msg.url); } catch { return; }
      if (url.origin !== new URL(hub).origin) return; // (only Fortal OS's launcher: it re-launches with fresh tokens)
      if (onLaunch) onLaunch(url.href); else location.href = url.href;
    }
  };

  const connect = () => {
    if (link.stopped) return;
    const t = ticket();
    const auth = t ? `ticket=${encodeURIComponent(t)}` : link.devtoken ? `token=${encodeURIComponent(link.devtoken)}` : null;
    if (!auth) return; // (no ticket yet and the device token is spent: nothing can open it)
    const usedTicket = !!t;
    const ws = new WebSocket(`${hub.replace(/^http/, 'ws')}/api/venues/${encodeURIComponent(fortal.venue)}/devices/${encodeURIComponent(fortal.device)}/ws?${auth}`);
    link.ws = ws;
    let opened = false;
    ws.onopen = () => { opened = true; link.open = true; link.attempt = 0; link.last = ''; send(true); };
    ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } command(m); };
    ws.onclose = () => {
      if (ws !== link.ws) return;
      link.open = false;
      if (!opened) { // refused (a bad / expired ticket or token, or the device was removed)
        if (usedTicket) store.drop(); // (try the device token next, while it lasts)
        else link.devtoken = null;
        if (!ticket() && !link.devtoken) { link.stopped = true; return; } // (nothing left to try)
      }
      link.attempt++;
      setTimeout(connect, Math.min(30000, 500 * 2 ** Math.min(link.attempt, 6)));
    };
    ws.onerror = () => {};
  };

  const tick = setInterval(() => send(false), 1000); // (on change)
  const beat = setInterval(() => send(true), 10000); // (and a heartbeat)
  connect();
  return {
    /** Send the status now (e.g. right after entering MR). */
    report: () => send(true),
    /** Is the hub link up? */
    get connected() { return link.open; },
    close() { link.stopped = true; clearInterval(tick); clearInterval(beat); link.ws?.close(); },
  };
}
