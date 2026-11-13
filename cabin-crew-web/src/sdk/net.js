// Fortal Game SDK · client/net.js
// The game's connection to its room (server/room.js): join, messages, reconnects, the room's clock.
//   const net = new RoomClient({ room: 'arena-1', name, token: fortal.token });
//   net.on('join', (msg) => ...); net.on('s', (msg) => ...);   // any message type, including your own
//   const welcome = await net.connect();
//   every frame: net.sendState({ p: [x, y, z], y: yaw, rm: realm })   (sent 20 times a second at most)
// A dropped connection comes back by itself (backoff), with the same tab key, so the room gives back your saved
// fields; 'welcome' fires again then (rebuild your players from it).
import { identityParams, keepSession } from './fortal.js';

const KEY = 'fortal.playerKey';

/** This tab's private key (a reconnect is the same player). */
export function playerKey() {
  try {
    let k = sessionStorage.getItem(KEY);
    if (!k) { k = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''); sessionStorage.setItem(KEY, k); }
    return k;
  } catch { return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); }
}

export class RoomClient {
  constructor({ room, name, token = null, arena = null, path = '/api/room/', params = {} }) {
    Object.assign(this, { room, name, token, arena, path, params });
    this.key = playerKey();
    this.handlers = new Map();
    this.ws = null;
    this.myId = null;
    this.clockOffset = 0;
    this.attempt = 0;
    this.joined = false;
    this.ping = null; // ms, the last round trip
    this.onStatus = null; // (status: 'connected' | 'reconnecting' | 'lost', attempt) => {}
    this.stateT = 0;
  }

  /** Listen for a message type ('welcome', 'join', 'leave', 's', 'set', 'rtc', 'pong', or your own). */
  on(type, fn) { (this.handlers.get(type) ?? this.handlers.set(type, []).get(type)).push(fn); return this; }

  emit(msg) { for (const fn of this.handlers.get(msg.t) ?? []) fn(msg); for (const fn of this.handlers.get('*') ?? []) fn(msg); }

  /** Join. Resolves with the welcome; rejects if the room can't be joined (full, offline). */
  connect() { return new Promise((resolve, reject) => this.open(resolve, reject)); }

  open(onWelcome, onFail) {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const who = this.token ? { token: this.token, ...(this.arena ? { arena: this.arena } : {}) } : identityParams(); // (a launch token first, then the game session from its welcome)
    const qs = new URLSearchParams({ name: this.name, key: this.key, ...this.params, ...who });
    const ws = new WebSocket(`${proto}://${location.host}${this.path}${encodeURIComponent(this.room)}?${qs}`);
    this.ws = ws;
    let welcomed = false;
    ws.onmessage = (e) => {
      if (ws !== this.ws) return;
      this.lastAt = performance.now();
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      if (msg.t === 'welcome') {
        welcomed = true;
        this.myId = msg.id;
        if (msg.session) { keepSession(msg.session); this.token = null; } // (reconnects prove who we are with it)
        this.clockOffset = msg.now - Date.now();
        this.attempt = 0;
        const first = !this.joined;
        this.joined = true;
        this.onStatus?.('connected', 0);
        if (first) this.startTimers();
        onWelcome?.(msg);
      } else if (msg.t === 'pong') this.ping = Math.round(performance.now() - msg.c);
      this.emit(msg);
    };
    ws.onclose = (e) => {
      if (ws !== this.ws) return;
      if (!this.joined) { onFail?.(new Error(e.reason || 'Could not join the room')); return; }
      this.retry(welcomed ? 0 : this.attempt + 1);
    };
    ws.onerror = () => {};
  }

  retry(attempt) {
    clearTimeout(this.retryT);
    this.attempt = attempt;
    this.onStatus?.(attempt < 6 ? 'reconnecting' : 'lost', attempt);
    this.retryT = setTimeout(() => this.open(), Math.min(8000, 400 * 2 ** attempt));
  }

  startTimers() {
    this.pingT = setInterval(() => this.send({ t: 'ping', c: performance.now() }), 2000);
    this.watchT = setInterval(() => { // gone silent (a sleeping headset): drop it, it reconnects
      if (this.ws?.readyState === WebSocket.OPEN && performance.now() - (this.lastAt ?? 0) > 6000) this.ws.close();
    }, 1000);
  }

  send(msg) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg)); }

  /** Your state for the others, at most every `every` s: { p: [x,y,z], y: yaw, x: pitch, rm: realm, h, l, r, e }. */
  sendState(state, dt, every = 0.05) {
    this.stateT -= dt;
    if (this.stateT > 0) return;
    this.stateT = every;
    this.send({ t: 's', ...state });
  }

  /** The room's clock (ms), as near as we can tell: time story events and timers on it. */
  now() { return Date.now() + this.clockOffset; }

  close() { clearInterval(this.pingT); clearInterval(this.watchT); clearTimeout(this.retryT); this.joined = false; this.ws?.close(); }
}
