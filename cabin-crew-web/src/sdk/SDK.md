# Fortal Game SDK

Shared code for Fortal OS games, taken from Rustline (the wizard map) and Destiny Star (the Space Saga). This file
arrives in your game with every sync, next to the code it describes. It's written for people and AI agents alike.

**Building a whole game** (LowPoly Studio, multiplayer, MR, hosting, lessons learned): read `GUIDE.md`, next to this file.

The full docs (Manual + Scripting API, one page per class and member): https://fortal-os.fortal-interactive.workers.dev/fgs/docs/

## A new game in one go

```bash
curl -o fortal-sdk.mjs https://fortal-os.fortal-interactive.workers.dev/fgs/fortal-sdk.mjs
node fortal-sdk.mjs create my-game
cd my-game
npm install
node fortal-sdk.mjs sync
npm run dev
```

This gives a working multiplayer starter for the Fortal arena: PC and Quest MR, room setup on the Table / Floor marks,
voice, and Fortal OS launch. See its `AGENTS.md`.

## Getting it into a game

```bash
curl -o fortal-sdk.mjs https://fortal-os.fortal-interactive.workers.dev/fgs/fortal-sdk.mjs
node fortal-sdk.mjs init https://fortal-os.fortal-interactive.workers.dev/fgs/
node fortal-sdk.mjs sync
```

- Browser code lands in `src/sdk/` and Worker code in `worker/sdk/`. `init --client <dir> --server <dir>` changes that.
- Run `sync` again for updates. It only touches what changed.
- **Don't edit SDK files in your game.** Sync keeps a file you edited and lists it (`--force` replaces it). Make the
  change in the SDK instead, so every game gets it.
- The tool updates itself, and `fortal-sdk.lock.json` records what you have.
- Commit `fortal-sdk.config.json`, `fortal-sdk.lock.json`, `fortal-sdk.mjs` and the synced files.
- The SDK expects a three.js game and these npm packages: `three`, `jsqr`. Sync tells you if one is missing.

## Modules

### client/fortal.js: Fortal OS launch (browser)

Fortal OS opens a game with `?room=&name=&map=&arena=&mode=&return=&token=`. All of them are optional, so the game
still works on its own.

- `fortal`: `{ token, arena, mode ('mr' | 'pc' | null), name, back }`. The token is taken out of the address bar.
- `fortalReady`: resolves once the return link has been checked against the Worker's `/api/fortal` origins.
- `backToFortal()`: closes this tab (Fortal OS opens games in a new tab), or goes back to the launcher if the tab can't close. It only goes to an allowed origin.
- `identityParams()`: what to put on your room's WebSocket URL to say who you are. That's the game session once you have one, else the launch token (`?token=`).
- `keepSession(msg.session)`: keep the game session the room sends in its welcome (for this tab). `RoomClient` does this for you.

### server/fortal.js: Fortal OS launch (Worker)

- `verifyFortal(token, { env, room, arena, aud })`
  - Returns the token's claims (`sub`, `name`, ...) if it's a valid Fortal ID for this game, else `null`. Never throws.
  - `aud` is your game's slug in the Fortal OS catalog (or set the Worker var `FORTAL_AUD`).
  - Keys come from `FORTAL_JWKS` (default: Fortal OS's `/.well-known/jwks.json`).
- `fortalOrigins(env)`: where "Back to Fortal" may go (`FORTAL_ORIGINS`, comma-separated).
- **Upgrading from before 0.7.3:** the defaults are the company site only (fortal-os.fortal-interactive.workers.dev). If your wrangler config sets `FORTAL_JWKS` or `FORTAL_ORIGINS` itself, those win over the defaults: make sure they name the company site. The old fortal-os.wisitnik.workers.dev only redirects now.

- `fortalPlayer(url, { env, room, aud })`: who is connecting, at the WebSocket upgrade. It checks a `?session=` first, else the launch `?token=`. It returns `{ sub, name, arena, session }`, or `null` for a guest. `routeRoom` uses it.
- `issueSession(player, { env, aud })` / `verifySession(session, { env, aud })`: the game's own session.

**Why a game session:** the launch token lasts only 10 minutes (it's a one-time handoff in the URL), but headsets reconnect all the time. So once the token checks out, the Worker issues its own session: `{ sub, name }`, signed with your secret, valid 12 h. The room sends it in the welcome, and the client sends it on reconnects.
- Set the secret once: `npx wrangler secret put FORTAL_SESSION_SECRET` (any long random string).
- Without it, reconnects after 10 minutes become guests.

**Test switches through the launcher:** `/play/?go=<slug>&x.<name>=<value>` launches the game with `<name>=<value>` appended (for example `x.weapon=blaster`). Admins and the staff tablet also have a "Test options" box. These are plain, unsigned URL params: treat them as untrusted test switches.

`sub` is the player's Fortal OS account id. It's the same on every launch and every device, so it's safe to save player data under. Never trust a name the client sends when a token was given.

### client/remote.js: staff remote control (venue headsets)

Headsets paired to a venue (vr1, vr2... at a store) are launched with `?venue=&device=&devtoken=`. `connectDevice` links the game to that headset's place in the venue's hub on Fortal OS, so the staff tablet can:
- see what it's doing: game, map, room, scene, in MR, and "waiting: put it on and tap"
- send it back to the launcher
- end the session
- launch another game

```js
import { connectDevice } from './sdk/remote.js';
connectDevice({
  status: () => ({ game: 'my-game', map, room, scene, inMR: !!mr, waitingForTap, players }),
  onEnd: () => { /* end MR, leave the room, show "session ended" */ },
});
```

- **Call it unconditionally:** on a headset that isn't paired it does nothing and returns `null`.
- **Status:** read every second, sent when it changes, and every 10 s anyway.
- **Commands:** `return` = `backToFortal()`; `launch` goes only to Fortal OS's own launcher, which re-launches with fresh tokens.
- **Auth:** the device token lasts 10 minutes. The hub answers with a 12 h ticket, renewed on every reconnect and kept for the tab.
- **Paired headsets are launched in the same tab,** so "Back to Fortal" goes straight back there instead of closing the tab.

### client/voice.js: proximity voice chat

```js
const voice = new Voice(game, { range: 'radius', talkRange: 2, shoutRange: 6 }); // or the default 'falloff'
```

- **Transport:** WebRTC audio, browser to browser. The room relays `rtc` messages `{ t: 'rtc', to, d }` and
  `{ t: 'rtc', from, d }`. The game calls `voice.onWelcome(players)`, `onJoin(id)`, `onLeave(id)`, `onSignal(from, d)`
  and `voice.update()` every frame.
- **Range:**
  - `'falloff'`: full volume to `refDistance` (2 m), then fading, heard up to `hearRange` (30 m).
  - `'radius'`: a firm `talkRange` (2 m). It becomes `shoutRange` (6 m) while that player's remote has `shout` set
    (a cupped hand in MR, V on PC).
  - Only players in the same linked scene (`remote.realm`) are heard.
- **Mic:** `prepare()` asks once, from a click. `devices()` and `setDevice(id)` pick the microphone. `setMuted`,
  `toggleMute` work as you'd expect. MR is push-to-talk: `setTalk(held)` every frame; `openMic()` when MR ends.
- **Indicators:** `selfTalking` is true while your voice is going out (for a HUD badge). `label()` gives "Mic: on" and
  similar text. Other players' name tags turn green while they talk (`avatar.tag`).
- **Admin voice:** if the game has an admin mode (`game.adminMode`, `game.adminTalk`, `game.adminVol`, players with
  `admin: true`), the admin's voice plays flat to the players they picked, and the admin hears those players flat.

### client/qr.js: QR reader

```js
const qr = new QrReader({ width: 480, every: 250 });
await qr.start({ onCode: (text) => ..., onStatus: (text) => ... }); // qr.video is the live picture
qr.stop();
```

- Uses the back or environment camera; a Quest 3 / 3S passthrough camera works in Quest Browser.
- It stops after the first code unless `keepGoing: true`, and reads light-on-dark codes too (a Fortal ID pass).
- `cameras()` lists the cameras, and `start({ next: true })` switches to the next one.
- **Keep it light in MR:** small frames, few reads a second, and only while you need it.

### More modules (0.2)

| Module | What it does |
|---|---|
| `client/net.js` | `RoomClient`: the connection to your room (join, reconnect, your messages, the room clock) |
| `client/players.js` | `Players` (other players' avatars), `selfState()` (what you send) |
| `client/arena.js` | `Arena`: LowPoly scenes as linked realms (passthrough ground hidden, static scenery merged), or a plain court |
| `client/xr/mr.js` | `startMr()` / `MrSession`: Quest passthrough, controllers and hands as one input, haptics |
| `client/xr/room-setup.js` | `RoomSetup`: floor, then the Table / Floor marks, then confirm; `ARENA_SETS`. 0.10: every choice is a panel button (point + trigger / pinch); `askFloor: false` (Quest's floor, straight to the marks); `saved` (a saved booth) |
| `client/xr/saved-room.js` | 0.10: `SavedRoom`: "Save this booth" after a hand setup (Quest persistent anchors on the red / blue marks), "Use saved booth" next launch: no touching |
| `client/xr/panel.js` | `Panel`: text in the 3D world for MR. 0.10: buttons (`{ button: id, text }` lines), `pickHit(ray)`, `hover(id)` |
| `client/xr/hands.js` | `XrHands`: pinch = trigger, fist = grip, wrist MENU tap (used by `MrSession`) |
| `server/room.js` | `FortalRoom`: the room base (players, positions, voice relay, reconnects, saved fields). 0.8.1: `onPosition(ws, me, p, msg, now)` checks every move (true / false / a corrected [x, y, z], sent back as `{ t:'pos', p }`); `positionAt` (id → ms of the last accepted) |
| `server/router.js` | `routeRoom()`: `/api/room/<name>` with the launch token checked, `/api/fortal` |

Every class, with examples: https://fortal-os.fortal-interactive.workers.dev/fgs/docs/

## Kits: optional modules (0.3)

A kit is a bigger piece of gameplay. It only syncs into games that turn it on (`modules` in `fortal-sdk.config.json`):

```bash
node fortal-sdk.mjs add wizard                      # turn it on in this game, then sync
node fortal-sdk.mjs create my-game --kit wizard     # a new game with the kit already wired in
```

### The wizard kit: `src/sdk/kits/wizard/`, `worker/sdk/kits/wizard/`

Wands and spells, from Rustline's wizard map.

- **A wand in your hand.** In MR it's in your right hand; on PC it's in the corner of your view.
- **Casting.** In MR, look at a magic object and flick the wand (or pull the right trigger). On PC, click.
- **Soft lock.** Bolts home in on what you're aiming at.
- **Magic objects.** LowPoly models tagged `magic-float` / `magic-banish` / `magic-toggle` / `magic-emote`, or your own objects with `wizard.objects.add`. The room keeps their state.
- **Duels.** Hold the right grip and flick at a player. A faster flick casts a stronger spell: Stunnis 10, Flammora 20, Ignivar 30, Nox Ultima 99. At 0 HP a player is stunned for 5 s.

```js
// browser: after new Players(...), before net.connect()
import { Wizard } from './sdk/kits/wizard/wizard.js';
const wizard = new Wizard({ scene, camera, arena, net, players });
wizard.setup();                                  // after arena.load
canvas.onclick = () => wizard.castPc();          // PC
wizard.update(dt, { mr });                       // every frame (mr: the MrSession, or null)

// room
import { WizardRules } from './sdk/kits/wizard/wizard.js';
export class GameRoom extends FortalRoom {
  wizard = new WizardRules(this);
  onJoin(me, ws) { this.wizard.onJoin(me, ws); }
  onMessage(ws, me, msg, now) { return this.wizard.onMessage(ws, me, msg, now); }
  welcomeExtra() { return { ...this.wizard.welcome() }; }
}
```

`spells.js` holds the spell tables and the magic-object rules, and it's the same file on both sides. To use your own tables, pass `{ spells, objectSpells, targets }` to both `Wizard` and `WizardRules`. The kit's messages are `w-cast`, `w-hit`, `w-magic` and `w-hp`.

### The sound kit (0.7): `src/sdk/kits/sound/`

```js
import { Sound } from './sdk/kits/sound/sound.js';
const sound = new Sound();                 // LowPoly Studio's recordings (lowpoly-sync), in 3D
playButton.onclick = () => sound.unlock(); // audio needs a click
sound.play('blaster-shot', { at: muzzle }) ?? myStandIn();   // null while not loaded
sound.ambience('amb-desert');              // the scene's loop, crossfaded
sound.bridgeFx(fxs, { skip: ['Blaster Bolt'] });  // studio FX sounds, minus the ones you play yourself
sound.listen(camera);                      // every frame
```

### The hold kit (0.7): `src/sdk/kits/hold/`

```js
import { HoldButtons } from './sdk/kits/hold/hold.js';
const holds = new HoldButtons(scene, camera);
holds.add({ id: 'launch', at: buttonPos, seconds: 3, onDone: launch });
holds.update(dt, { feet, hands, held, mr });  // MR: a hand at the button; PC: near it and looking at it
```

### The pickup kit (0.8): `src/sdk/kits/pickup/`, `worker/sdk/kits/pickup/`

Things you pick up, carry and throw, the same for everyone. From Dino XR Park (flare guns, meat, keycards).

- **MR:** grip with your hand on any part of a thing (10 cm) to take it. Let go: a `throwable` thing flies with your hand's swing (a slow let-go just drops it), a `keep` thing stays in your hand, anything else goes back where it was.
- **PC:** F takes the nearest one in front of you (1.6 m); F again puts it back. Click throws a throwable one.
- **Everyone sees it in your hand:** an MR player's real hand, a PC player's avatar's right hand. Your own avatars: give them `hand(side)` (a hand bone).
- **One holder per thing, one thing per player.** Someone leaves: what they held goes back. Thrown things land where the room worked out (the same for everyone and for newcomers), on the floor (`floorY`); they fly through walls.

```js
// browser: after new Players(...), before net.connect()
import { Pickups } from './sdk/kits/pickup/pickup.js';
const pickups = new Pickups({ net, camera, players, root: scene });   // root: the space positions are in
pickups.add(crate, { key: 'crate-1', throwable: true });
pickups.add(gun, { key: 'gun-1', keep: true, hold: { ray: true } }); // a gun rides the pointing ray
pickups.update(dt, { mr });                      // every frame
// PC: F → pickups.grabPc()   click → pickups.click()

// room
import { PickupRules } from './sdk/kits/pickup/pickup.js';
export class GameRoom extends FortalRoom {
  pickups = new PickupRules(this, { afterThrow: (key) => 'rest' });  // 'rest' | 'home' | 'gone' | 'refuse'
  onLeave(me) { this.pickups.onLeave(me); }
  onMessage(ws, me, msg, now) { return this.pickups.onMessage(ws, me, msg, now); }
  welcomeExtra() { return { ...this.pickups.welcome() }; }
}
```

In LowPoly scenes, the starter makes any model tagged `pickup` a pickup (`throwable` or `keep` as well). The kit's messages are `p-grab`, `p-drop`, `p-throw` and `p-item`.

### Starter kits: `create --kit wizard,pickup`

Several kits at once: each kit's part of the starter is `src/<kit>-play.js` (exports `<kit>Kit`) and `worker/<kit>-room.js` (exports `<kit>RoomKit`), and `create` writes `src/kits.js` and `worker/kits.js` listing them. Kit hooks: `update(dt)`, `click()`, `key(code)`, `ownsTrigger`, `hint` (browser); `onJoin`, `onLeave`, `onMessage`, `welcomeExtra` (room).

## Staff settings (0.9.1): `connectDevice({ ..., onSetting })`

A game can offer settings on the Fortal OS staff tablet (e.g. Dino's player helper): add `controls: [{ key, label, options: [{ value, label }] }]` and `settings: { key: value }` to `status()`, and handle `onSetting(key, value)` (only a declared option's value arrives). Apply it to the whole room if it's a group setting, and report the new value in the next status.

## Venue devices only (0.9): `worker/sdk/device-gate.js`

For a game set to "Venue devices only" in Fortal OS (Admin › Games): it opens only on devices a venue's staff approved for it (staff tablet: the device's "Allowed games"). Anyone else who opens the game's URL gets a small "only at Fortal venues" page, and a 403 for the code, every model, scene and sound, and the rooms.

- Fortal OS launches it on an approved device with `?devtoken=` (aud `fortal-device`, 10 min: `did`, `venue`, `device`, `games`). The gate checks this game is in `games` and asks Fortal OS once, then sets its own HttpOnly cookie (12 h, signed with `FORTAL_SESSION_SECRET`).
- Every request then needs the cookie, and Fortal OS is asked again at most every 60 s, so a device removed (or the game unticked on it) is out within a minute.
- Staff: `?admin=<ADMIN_KEY>` sets the same cookie (no Fortal OS check).

```js
// worker/index.js
import { deviceGate } from './sdk/device-gate.js';
export default { fetch: (request, env) => deviceGate(request, env, () => yourFetch(request, env), { name: 'My Game' }) };
```
```jsonc
// wrangler.jsonc (same Cloudflare account as Fortal OS)
"services": [{ "binding": "FORTAL", "service": "fortal-os", "entrypoint": "FortalAccess" }],
"assets": { "binding": "ASSETS", "run_worker_first": true },   // every file through the gate
"vars": { "DEVICE_GATE": "on" }                                   // off (or unset): no gate
```
Local dev: put `DEVICE_GATE=off` in `.dev.vars`, or open the dev server with `?admin=<key>`.

**On the company Cloudflare account (with Fortal OS), 0.10.1:** a Worker can't fetch another Worker's workers.dev URL on the same account (Cloudflare error 1042), so Fortal OS's JWKS URL fails there and every devtoken / launch token would be refused. The token check now gets the public keys from the service binding first (`env.FORTAL.jwks()`, the `FORTAL` binding above), then a `FORTAL_JWKS_KEYS` var (`{"keys":[...]}`, public: safe in vars), then the `FORTAL_JWKS` URLs (fine from another account). Why a launch was refused is in `wrangler tail` (`device-gate: refused a launch: …`, `fortal: …`), with no secrets.

## Saved booth (0.10): `client/xr/saved-room.js`

Venue headsets set up once: after a hand setup the confirm step offers **Save this booth** (a Quest persistent anchor on each mark, kept on that headset); every later launch starts by finding them (rings show where), and **Use saved booth** lines the room up with no touching (**Set up by hand** / **Forget saved booth** are there too). Works with Quest's boundary off (tested at a desk; Dino XR Park, 2026-10-26). Each headset saves its own.

```js
const mr = await startMr({ renderer, scene, rig, camera, anchors: true });   // ask for 'anchors' (Quest may ask about spatial data once)
const saved = new SavedRoom(mr, 'my-game.savedBooth');
const setup = new RoomSetup(mr, { sets: arena.anchorSets, panel, key: 'my-game', askFloor: false, saved });
```
Lost when the headset loses its map of the room (a reset, clearing the site's data): then it's the usual setup, and it can be saved again.

## Spectators (0.10): `{ t: 'spectate' }`

A watcher in the room (a booth TV, a stream PC): after it sends `{ t: 'spectate' }` the room marks it `spec` (and `data.spec` for everyone), ignores its positions, its `set`, and every message of yours (`onMessage` never sees them), and calls `onSpectate(me, ws)`. Use `activePlayers()` (not `players()`) for "everyone's ready", counts and "the room's empty". It sends no position, so it has no avatar. Dino XR Park's TV view (`?tv=1`) is one: a director's camera over the game, for the screen by the booth.

## What's next in the SDK

More kits from the games: grab and eat, the Force, potions, admin mode, a zone-run kit (Rift Rush).
