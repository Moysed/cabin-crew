// The online session client: the same shape as createLocalClient (cabin-crew-core/src/local-client.js),
// talking to the GameRoom in worker/index.js through the SDK RoomClient. See PROTOCOL.md section 2.
//   const client = await connectRoom({ room: 'lobby', name: 'Ann', setup: (net) => { players = new Players(scene, net); } });
//   client.on('state', (s) => ...); client.on('events', (evs) => ...); client.on('reply', (r) => ...);
//   client.send({ t: 'seat', station: 'R1' });
import { RoomClient } from './sdk/net.js';

export async function connectRoom({ room, name, token = null, setup = null } = {}) {
  const net = new RoomClient({ room, name, token });
  setup?.(net); // the page's own listeners (the SDK Players), in place before the welcome arrives
  const handlers = { state: [], events: [], reply: [], layout: [] };
  const emit = (type, payload) => { for (const fn of handlers[type]) fn(payload); };
  const pending = new Map(); // n -> the intent sent with it
  let n = 0;

  const client = {
    id: null,
    state: null,
    layout: null, // the room's tape marks (worker/layout.js), or null
    net,
    on(type, fn) { handlers[type]?.push(fn); return client; },
    now: () => net.now(),
    send(intent) {
      if (net.ws?.readyState !== WebSocket.OPEN) { emit('reply', { intent, ok: false, reason: 'offline' }); return; }
      n += 1;
      pending.set(n, intent);
      if (pending.size > 64) pending.delete(pending.keys().next().value); // (a reply that never came)
      net.send({ ...intent, n });
    },
    close() { pending.clear(); net.close(); },
  };

  const take = (state) => { if (state) { client.state = state; emit('state', state); } };
  net.on('welcome', (msg) => { // the first join, and again after every reconnect (a new id; old requests get no answer)
    client.id = msg.id;
    client.layout = msg.layout ?? null;
    emit('layout', client.layout);
    pending.clear();
    take(msg.cc);
  });
  net.on('cc', (msg) => take(msg.state));
  net.on('layout', (msg) => { client.layout = msg.layout ?? null; emit('layout', client.layout); });
  net.on('cc-ev', (msg) => { if (Array.isArray(msg.events) && msg.events.length) emit('events', msg.events); });
  net.on('cc-re', (msg) => {
    const intent = pending.get(msg.n) ?? null;
    pending.delete(msg.n);
    emit('reply', { intent, ok: msg.ok, reason: msg.reason, kind: msg.kind, flags: msg.flags, right: msg.right });
  });

  await net.connect();
  setTimeout(() => { if (client.state) emit('state', client.state); }, 0); // for listeners added after the await
  return client;
}
