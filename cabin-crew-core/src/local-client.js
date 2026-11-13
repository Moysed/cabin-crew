// The room in your own tab: the same CrewSession the server runs, with no network.
// For offline play, for building the game screen before the server exists, and for tests.
//
// It has the same shape as the networked client (the "session client"):
//   client.id                       my player id
//   client.state                    the latest snapshot, or null before the first one
//   client.on('state', (snapshot) => {})    every time the room's state changes
//   client.on('events', (events) => {})     one-shot events, for sounds and flashes
//   client.send(intent)             ask for something: { t:'seat'|'ready'|'start'|'act'|'again'|'skip', ... }
//   client.now()                    the room's clock in ms
//   client.close()

import { CrewSession } from './session.js';

export function createLocalClient({
  session = new CrewSession({ dev: true }), id = 'me', name = 'You', seat = null, tickMs = 250, clock = () => Date.now(),
} = {}) {
  const handlers = { state: [], events: [], reply: [] };
  const emit = (type, payload) => { for (const fn of handlers[type]) fn(payload); };
  const client = {
    id,
    session,
    state: null,
    on(type, fn) { handlers[type]?.push(fn); return client; },
    now: clock,
    send(intent) {
      const reply = session.intent(id, intent, clock());
      emit('reply', { intent, ...reply });
      pump();
      return reply;
    },
    close() { clearInterval(timer); session.leave(id); },
  };
  function pump() {
    const { events, changed } = session.flush();
    if (changed) { client.state = session.snapshot(clock()); emit('state', client.state); }
    if (events.length) emit('events', events);
  }
  session.join(id, name, seat);
  const timer = setInterval(() => { session.tick(clock()); pump(); }, tickMs);
  timer.unref?.();
  queueMicrotask(pump); // the first snapshot, after the caller has added its listeners
  return client;
}
