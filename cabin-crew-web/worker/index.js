// The Worker: serves the page and runs the rooms.
// STUB: the room does not run the game yet. See ../PROTOCOL.md for what it has to do.
import { routeRoom } from './sdk/router.js';
import { FortalRoom } from './sdk/room.js';

export default {
  async fetch(request, env) {
    return (await routeRoom(request, env, { aud: env.FORTAL_AUD, rooms: env.ROOMS })) ?? env.ASSETS.fetch(request);
  },
};

export class GameRoom extends FortalRoom {
  maxPlayers = 8;
}
