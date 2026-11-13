// Fortal Game SDK · server/router.js
// Your Worker's front door: /api/room/<name> → your room (a FortalRoom Durable Object), with the Fortal OS launch token
// checked here (a verified player reaches the room as a trusted header, never anything the client sends), and
// /api/fortal (where "Back to Fortal" may go).
//   export default { fetch: (req, env) => routeRoom(req, env, { aud: 'my-game', rooms: env.ROOMS }) ?? env.ASSETS.fetch(req) };
import { fortalPlayer, fortalOrigins } from './fortal.js';

/** The response for the SDK's routes, or null for anything else (serve your assets then). */
export async function routeRoom(request, env, { aud, rooms }) {
  const url = new URL(request.url);
  if (url.pathname === '/api/fortal') return Response.json({ origins: fortalOrigins(env) });
  const m = url.pathname.match(/^\/api\/room\/([A-Za-z0-9_-]{1,32})(\/info)?$/);
  if (!m) return null;
  if (!m[2] && request.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
  const headers = new Headers(request.headers);
  headers.delete('x-fortal');
  const player = m[2] ? null : await fortalPlayer(url, { env, room: m[1], aud }); // (a game session, else the launch token)
  if (player) headers.set('x-fortal', JSON.stringify(player));
  const stub = rooms.get(rooms.idFromName(m[1].toLowerCase()));
  return stub.fetch(new Request(request, { headers }));
}
