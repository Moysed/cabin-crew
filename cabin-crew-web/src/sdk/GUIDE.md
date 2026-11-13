# Building a Fortal game: the guide

How to make a multiplayer mixed-reality game for the Fortal arena, from an empty folder to a link people play on a
Quest. It's for people and AI agents alike. It's what we learned building **Rustline** (the wizard world) and
**Destiny Star** (the Space Saga). `SDK.md` next to this file lists the SDK's code; this guide is how to use it all
together.

- [1. What a Fortal game is](#1-what-a-fortal-game-is)
- [2. Start](#2-start)
- [3. Your world: LowPoly Studio](#3-your-world-lowpoly-studio)
- [4. Multiplayer](#4-multiplayer)
- [5. Mixed reality on Quest](#5-mixed-reality-on-quest)
- [6. Hosting](#6-hosting)
- [7. Performance on the Quest](#7-performance-on-the-quest)
- [8. Testing](#8-testing)
- [9. Lessons from Rustline and Destiny Star](#9-lessons-from-rustline-and-destiny-star)

---

## 1. What a Fortal game is

- **A web page.** It uses three.js and WebXR, and it's built with Vite. There's no app store and no install: players open a link.
- **Played in the real Fortal arena.** The game's world is laid over the real room, 1 m = 1 m. Players wear Quest 3 headsets in passthrough MR and walk for real. Everyone lines up their world to the same marks, so everyone shares one space.
- **Also playable on a PC.** The same rooms, with WASD and the mouse. It's handy for testing, and for people who aren't in the arena.
- **Multiplayer through a room server.** That's a Cloudflare Worker with a Durable Object per room. Players' devices talk to it over WebSockets, and voice goes player to player (WebRTC).

```
 Quest / PC browser  ──WebSocket──►  Cloudflare Worker  ──►  Durable Object "room"  (one per room name)
   three.js + SDK                     (your worker/index.js)    GameRoom extends FortalRoom
        ▲   │
        └───┘ voice: WebRTC between players (the room only passes the call setup along)
```

## 2. Start

You need **Node 18+** and a free **Cloudflare account** (for hosting: section 6).

```bash
curl -o fortal-sdk.mjs https://fortal-os.fortal-interactive.workers.dev/fgs/fortal-sdk.mjs
node fortal-sdk.mjs create my-game                 # or: --kit wizard,pickup  (wands and spells; things to pick up and throw)
cd my-game
npm install
node fortal-sdk.mjs sync
npm run dev                                        # http://localhost:5173
```

Open it in two browser tabs: two players in one room. Read the game's `AGENTS.md` for its files. Then:

1. **Your world:** LowPoly scenes in `src/scenes.js` (section 3).
2. **Your rules:** your messages in `worker/index.js` (section 4).
3. **Your play:** `src/game.js`.

**Don't edit `src/sdk/` or `worker/sdk/`.** `sync` updates them. If the SDK needs a change, it goes in the SDK.

## 3. Your world: LowPoly Studio

LowPoly Studio (https://lowpoly-studio.wisitnik.workers.dev) is where a game's models, characters, animations and
scenes are made. Claude builds them through the LowPoly Studio connector, and `lowpoly-sync` copies them into your game.
Everything is low-poly with vertex colours, so there are no textures.

**Read their docs too:**
- [SPEC.md](https://lowpoly-studio.wisitnik.workers.dev/SPEC.md): models, bones, clips, scenes, markers, anchors, projects. An agent gets it with `get_spec_docs`.
- `LOWPOLY.md`: lands in your game with the first sync. It covers the loader, markers, MR alignment and the ground toggle.
- [llms.txt](https://lowpoly-studio.wisitnik.workers.dev/llms.txt): a short index for agents.

This section is the Fortal-specific part those docs don't cover.

### Getting access

1. **An account.** Sign in at https://lowpoly-studio.wisitnik.workers.dev/login with Google or Fortal ID (scan the QR code with the Fortal ID phone app). A Quest browser can use the device-code login. New accounts wait for the studio admin's approval.
2. **Connect your Claude.** The studio's MCP server is `https://lowpoly-studio.wisitnik.workers.dev/mcp`. It uses OAuth: you sign in and consent in the browser, and no key is needed.
   - **Claude Code:** `claude mcp add --transport http lowpoly https://lowpoly-studio.wisitnik.workers.dev/mcp`, then `/mcp` → Authenticate.
   - **claude.ai / Claude Desktop:** Settings → Connectors → Add custom connector → paste the URL.
   - **Scripts / REST, and AIs without MCP (ChatGPT, Cursor...):** an API key from the studio's Account → Connect AI, sent as `Authorization: Bearer <key>`. The REST endpoints are listed in SPEC.md §1 and llms.txt.
   - **Keys:**
     - Use **your own** key.
     - Make one key per AI or tool, and delete it when you're done.
     - Never share a key, and never use an admin key.

   Have the agent call `get_spec_docs` first, and `get_style_guide` before modelling.
3. **Who can change what:**
   - **Your own things.** You own what you create. Only the owner can edit or delete a model, scene, animation or project.
   - **Scenes.** A scene's owner can add editors with an invite link (Share on the scene), or put the scene in a class whose members can all edit it.
   - **Never edit our existing models.** Outside builders make their own models, or their own variants of ours. Changes to ours go through the LowPoly Studio team. The server enforces this: only a model's owner or the admin can update or delete a model or animation, and models and projects have no editor role.
   - **Visibility.** New things are private. Make a model public if it should appear in someone else's project.
4. **A project for your game.** A project collects the models, scenes and animations a game uses. Its **share link** (`share_project`, or Manage → Create share link) is read-only, and it's what `lowpoly-sync` reads.
   - Use your own project, or ask the owner of an existing one to add your public models to it.

### lowpoly-sync

```bash
curl -O https://lowpoly-studio.wisitnik.workers.dev/sync/lowpoly-sync.mjs     # Node 18+, the game needs three
node lowpoly-sync.mjs init <project-share-url> --assets assets/lowpoly --code src/lowpoly
node lowpoly-sync.mjs sync                                                     # --dry-run to preview
```

`init` writes `lowpoly.config.json`. Use `--assets assets/lowpoly`: the starter serves `assets/` as the site, so the files are at `/lowpoly/...`. What lands:

| Where | What |
|---|---|
| `assets/lowpoly/models/*.glb` | Models (humanoids carry every project clip) |
| `assets/lowpoly/scenes/*.json` | Scenes: list them in `src/scenes.js` |
| `assets/lowpoly/animations/*.json`, `index.json` | The animation library, and the catalogue (tags, clips, humanoid, holdable) |
| `src/lowpoly/lowpoly-three.js` | The loader (`loadScene`, `loadModel`, `hold`...) the Arena uses |
| `LOWPOLY.md` | Their guide |

Never edit synced files by hand. Run `sync` again when the scenes change.

For a room server that needs the map (colliders, a walk grid for NPCs), use `--bake`, `--server` and `--nav`; LOWPOLY.md has the details.

### First: ask where people will play

**AI agents: before you build any scene for a new game, ask the user where it will be played.** The answer picks the
LowPoly Studio template every scene of the game starts from, so the game lines up with the real space in MR.

| Where | Template (LowPoly scene id) | Size | How players line up |
|---|---|---|---|
| **The Fortal court** at the venue | **Fortal Site** (`b9uz5uuavr9l`) | court 14.27 × 22.14 m, plus the extension court to the south; enter by Door 4 | **Table** pair (default): two marks on the real table, ~1 m up |
| **An event booth** | **Booth 10 × 10 m** (`vwyjy1jh89r9`) | x and z −5 to 5 m round the centre; the front entrance is +Z | **Floor** pair (default): a red tape cross at the centre, blue 3 m towards the back |
| **A long floor** (a corridor-shaped space) | **Play Area 7 × 17 m** (`wdbzw1bo8sfc`) | x −3.5 to 3.5, z −8.5 to 8.5; the entrance is the short side at +Z | **Floor** pair only: a red tape cross at the centre, blue 3 m towards the back |
| **The Happitat mall** (the venue's game zone) | **Happitat Game Zone** (`v436pb92zru7`) | the 7 × 17 m play area under the mall's open atrium, entrance at +Z; the mall around it is an `occluder` blockout (it hides virtual things behind real walls, floors and railings in MR); the admin desk inside the play area is an obstacle | **Desk** pair (default, beside the admin desk, 3.1 m apart); **Long** (16 m along the play area: more accurate far away, use it when distant things look off); **Floor**. The anchors are provisional: copies need re-copying when the template changes |
| **The Happitat MR field** (the real booth's field) | **Happitat MR Field 15 × 8** (`lgxp8sjgrtb4`) | x −7.5 (west wall) to 7.5 (by the goggle zone), z −4 (north) to 4 (south); the staff room cuts out the south-east corner (an obstacle); players come in by door #13 (east), leave by #20 (north), and #22 (south-west) is an emergency door to keep clear | **Side** (default: in the goggle zone just outside the east edge, where the Game Master syncs; red and blue 2 m apart); **Long** (13 m along the north side: more accurate, as a 1° error with Side is about 25 cm at the far wall); the centre **Floor** pair. Provisional: the anchors may still move |
| **VR only** (no real space) | none: an **Empty** scene | the origin is where the player starts | no marks |
| **Somewhere else** (their own room, another venue) | none yet | — | the space is mapped in the headset first |

Ask, and tell them:
- **Where will people play?** The Fortal court, an event booth (10 × 10 m), a long 7 × 17 m floor, the Happitat mall or its 15 × 8 m MR field, VR only, or somewhere else?
- **How much of the space does the game use?** The whole court, or part of it?
- **How many players at once**, and where they come in (the court: Door 4; the booth: the front).
- **Lining up:** someone puts the marks on the real table or floor before playing (Table pair on the court, Floor pair in a booth).
- **Somewhere else:** that space has to be mapped in the headset first (LowPoly Studio's MR edit mode: two align marks, then the corners). Ask the user, or the LowPoly Studio team, for a new template. Don't guess a size.

Don't use the old "Fortal Play Area Template" (`whjxmwt9pg5h`): it's the raw headset mapping Fortal Site was built from.

**Copying a template (LowPoly MCP).** There's no copy parameter:
1. `get_scene` the template, then `create_scene` with its data unchanged and the name `"<Game> — <scene>"`. (In the studio: New scene → pick the play area, or Save as copy.)
2. Put the new scenes in the game's own LowPoly project: `create_project` if it has none, then `update_project` add `{ type: "scene", id }`. Don't add the template itself.
3. One copy per game scene, so all of them share the same real-world frame.

**Keep exactly:** every anchor marker (id, position, set, default), the scene's origin and orientation (never move, rotate or regroup the whole scene), the boundary and play-area markers, the real walls, doors, obstacles and the entrance spawn, and the guide model at [0, 0, 0] (it hides in MR).
**The game may change:** environment and lighting; add models, FX, sounds and its own markers in its own folders; its own ground tiles, tagged `ground` so they hide in MR (fit them to the boundary). Keep walking lines and spawns clear (~1.5 m), put scenery just outside the real walls, and don't block doors. `get_fortal_guide` (LowPoly MCP) has the court's full coordinates and rules.

### Scenes on the Fortal court

- **Units and axes:** metres, +Y up, models face +Z, origin on the floor. Light the scene with a hemisphere and a directional light (the Arena does).
- **Build on the play area's template.** Every scene of a game is a copy of one template (above): **Fortal Site** for the court, **Booth 10 × 10 m** for a booth. The copies share the real space's frame, so the marks line up.
- **Anchor sets: the sync marks.** Each scene carries named pairs of red and blue marks (`map.anchorSets`, the default first):
  - **Table:** the default. Raised on a real table, about 1.06 m up. Hold the right controller on red and the left on blue.
  - **Floor:** marks on the floor, aimed at with the ray.

  `RoomSetup` handles both. More places may come, so never hard-code how many there are, and never floor-ray a raised pair. Leave the existing markers and annotations alone.
- **Realms.** Several scenes on the same court make linked scenes ("realms"). The `Arena` shows one at a time; walking through a portal switches which one shows, while you stay where you are.
- **The ground.** Models tagged `ground` hide in passthrough MR, so the real floor shows. A scene marker tagged `mr-show-ground` keeps them.

### Tags and markers games read

| Tag / marker | What it means |
|---|---|
| `ground` | Floor and paving: hidden in MR passthrough |
| `occluder` | The real venue's walls, floors and railings (a blockout): invisible in MR but hides virtual things behind them. `Arena` turns them on in MR and off on PC (`map.setOccluders('mr' \| 'hidden' \| 'visible')`; 'visible' is a see-through grey for checking alignment). Never merged |
| `grab`, `held`, `food`, `drink` | Things to pick up. A model with a "Grip" is holdable (`index.json` holdable) |
| `pickup` (+ `throwable` / `keep`) | Things to pick up with the pickup kit (the starter's `src/pickup-play.js`): carry it, throw it, or keep it in your hand |
| `wand-target` + `magic-float` / `magic-toggle` / `magic-banish` / `magic-emote` | Magic objects for the wizard kit (a toggle with On / Off clips is a light) |
| a box zone "Aim" tagged `aim` | The part of a model spells aim at (a lamp's head, not its pole) |
| `npc`, `humanoid`, `character` | Characters. Every humanoid placed in a scene also counts as a spawn |
| `interact`, `door`, `gate`, `portal`, `vehicle`, `animated` | Kept as separate meshes (never merged), because the game moves or hides them |
| Scene markers | Spawns (`player`), points (`ref`), the play area's corners (`boundary`), zones (`interact`, `door`, `to-<scene>`...), paths |
| A model's own markers | Muzzle, Seat N, Socket...: they come with the model |

Your game can read any tag: `map.items` gives each object with its `model.tags`, and `map.markersTagged('x')` gives markers.
Glow materials are named `<model>_glow_<hex>`, so the game can fade or recolour them.

### Modelling in our house style

**Before modelling for a Fortal game, have your Claude call `get_style_guide`.** It returns
[STYLE.md](https://lowpoly-studio.wisitnik.workers.dev/STYLE.md), which covers:
- the look and the palettes for each world
- recipes for people, creatures, mechs, props, buildings, signs and effects
- 22 reference models to study with `get_model`

Then use the builders instead of modelling from scratch (`get_style_options` lists what they accept):
- **Any character:** `make_humanoid`.
  - 7 body presets (hero, lean, slim, kid, kid_slim, giant, small)
  - face, 8 hair styles and clothes colours
  - 17 outfit pieces (robe, cape, wizard hat, scarf, hood, coat, helmet, apron...)

  It uses the standard rig, so every library animation plays on it. The result is saved as your own model.
- **Dinosaurs, big cats and mechs:** `make_creature`. It takes our templates (t-rex, sabre-tooth, mecha-rex-warlord, mecha-sabre-commander, mecha-sky-dragon) and recolours them under a new name, rig and clips included.

**Without MCP** the same builders work over plain REST:

| Request | What it does |
|---|---|
| `GET /api/style/options` | What the builders accept (no key) |
| `POST /api/style/humanoid`, `POST /api/style/creature` | The same JSON body as `make_humanoid` / `make_creature`. `"create": false` returns a preview (`{ spec, warnings, triangles }`) with no key; otherwise send your key, and the model is saved as yours |
| `GET /STYLE.md` | The style guide |

### Model rules

- **No near-coplanar faces.** Detail must stand at least 2 cm proud of the surface behind it (4 % of the size on small models), or be cut in, or be merged as vertex colour. Lift stacked models (a rug on a floor) 1–2 cm. Headsets and tablets have little depth precision, so near-coplanar faces flicker (z-fighting).
- **Budgets for the Quest 3 in MR:**
  - 60–120k triangles on screen, and fewer than about 100–150 draw calls
  - props: a few hundred to about 2k triangles
  - characters: about 3–8k
  - one model: at most 20k
  - text parts are heavy (1–6k triangles per sign), so draw long text in the game instead
- **Static props stay plain.** Games merge still scenery by material, so give static props no glow, no transparency and no gameplay tags. Keep glow to a few materials.
- **Names must be unique across the studio.** Lookups match by name, so name your models "<Your Game> <Thing>". Players never see model or marker names.
- **Humanoids:** a T-pose with the canonical bone names (`hips`, `spine`, `chest`, `neck`, `head`, `leftUpperArm`...). Library clips then play on any humanoid. Don't declare the root bone "base"; the kit adds it.
- **Clips:** name them by state ("Idle", "Hidden", "Open" / "Close", "Win"). Use `loop: false` for one-shots. Anything that appears later needs a "Hidden" clip.
- **Saved lists:** only ever append to a list players save indices of (outfit pieces). Never reorder it.
- **Sounds:** the studio has a sound library (made with ElevenLabs). Ask for a sound by name and what it's for (one-shot or loop, a rough length); it's synced with the rest into `assets/lowpoly/sounds/`, and its level is set in the studio. Play them with the sound kit (`node fortal-sdk.mjs add sound`), which falls back to your own sound while a file is missing.

## 4. Multiplayer

The SDK gives you the room (`FortalRoom`) and the connection (`RoomClient`). What it already does:
- join and leave
- positions, 20 times a second
- voice relay
- reconnects: the same tab gets its saved fields back
- dropping idle players
- the room's clock

Everything else is your messages.

### The room is the referee

**Never trust a player's device.** The room server decides what happens; clients ask and show. For every message:
- **Check its shape.** Types, lengths, finite numbers. The `vec()` / `num()` pattern clamps everything.
- **Rate-limit it.** For example, one beacon a second, or casts no faster than their cooldown.
- **Check it's possible.** Same realm, a plausible distance (positions are on `this.positions`), alive, and the cast really happened (the wizard kit records each cast, and a hit must name one).
- **Then broadcast the result.** Every client, the sender included, shows what the room said.

```js
onMessage(ws, me, msg, now) {
  if (msg.t !== 'open-door') return false;
  if (typeof msg.door !== 'string' || !DOORS[msg.door]) return true;       // shape
  if (now - (me.lastDoor ?? 0) < 500) return true;                          // rate
  me.lastDoor = now; ws.serializeAttachment(me);
  this.doors[msg.door] = { open: true, until: now + 8000 };                 // the room's state
  this.broadcast({ t: 'door', door: msg.door, ...this.doors[msg.door], now });
  return true;
}
welcomeExtra() { return { doors: this.doors }; }                            // newcomers see it too
```

### State that lasts

- **Per player, through reconnects:** list the fields in `saved = ['house', 'outfit', 'score']`. The room keeps them by the tab's key, even if the room restarted. *(Rustline bug: a player's school robes went back to normal after a reconnect, because the outfit wasn't saved.)*
- **Room-wide, for newcomers:** send it in `welcomeExtra()`. Anything with a timer should carry the room's time (`until`, `now`), and clients convert it (`net.now()`).
- **Public per-player look:** `net.send({ t: 'set', data: { outfit } })` stores it and sends it to everyone; others get it in `Players.onSet`.

### Rules of thumb

- **Use the room's clock.** Send times as the room's `Date.now()`, never as the device's.
- **Send absolute state, not changes.** For example "door 3 is open until T", not "toggle door 3". A dropped or repeated message then can't put players out of step.
- **Keep messages small.** They're capped at 4 KB (16 KB for voice). Positions are already handled; don't send them yourself.
- **Realms.** Only players in the same realm see and hear each other (`Players.update({ realm })`, `Voice`). Check realms in the room too.
- **Voice is peer-to-peer.** It uses STUN only, no TURN server, so some strict office networks can't connect. If two players can't hear each other, suspect that first.

## 5. Mixed reality on Quest

The starter's `playMr()` is the pattern. The rules:

1. **Start MR straight from the button's click,** before any other `await`. Browsers only allow it during the click.
2. **Set up the room first, with the world hidden.** `RoomSetup` runs in three steps:
   - the floor
   - the marks: touch the raised red mark with the right controller and the blue one with the left; floor marks use the ray
   - confirm

   Then show the world and join. If the headset's view resets (the room moved), `mr.onReset` re-aligns.
3. **Don't move the world; move the rig.** The scene stays in arena coordinates (what PC players and the room use). MR places the `rig` (the group holding the camera). A player aligned to the marks moves by walking.
4. **Don't use `requestAnimationFrame` for game logic.** It doesn't run in MR. Use `renderer.setAnimationLoop` (the starter's `frame()`).
5. **Controllers and hands give the same input.** Pinch is the trigger, a fist is the grip, and a wrist tap is the menu (`mr.btn('right', 'trigger')`). Fast movements (wand flicks, sword swings) lose hand tracking, so design them for controllers.
6. **Use 3D panels, not HTML.** There's no DOM in MR. Use `Panel` for prompts and wrist readouts.
7. **Measure real movement in room space.** Swings and flicks are measured in room space (`rig.worldToLocal`), so walking with the stick or snap turning doesn't count as a swing.
8. **Talk is push-to-talk in MR.** Hold the left trigger (`voice.setTalk`), because an open mic picks up the whole arena.

### Controls we've settled on

| | |
|---|---|
| Left stick / right stick | Move / snap turn (only when not aligned to the room) |
| Left trigger (hold) | Talk |
| Right trigger | The main action |
| Y | Line up with the room again |
| Grip | Hold an object / the "attack" modifier (wizard duels) |

## 6. Hosting

Games run on **Cloudflare Workers**. One Worker serves the page and runs the rooms. On the free plan, Workers and Durable Objects (SQLite) cost nothing at playtest size.

```bash
npx wrangler login              # once, in a browser
# rename "name" in wrangler.jsonc first: it becomes https://<name>.<your-account>.workers.dev
npm run deploy                  # builds, then deploys page + rooms together
```

- **A Quest needs https** for MR, so test MR on the deployed address. `localhost` works on the PC.
- **The first deploy of a new name can answer 404 for a minute** while the address comes up.
- **One Worker per game.** `wrangler.jsonc` binds the rooms (`ROOMS` → `GameRoom`). Don't remove the `migrations` entry. When you rename the room class, add a new migration; never edit an old one.
- **Your own domain** is optional: add it to the Worker in the Cloudflare dashboard.
- **Logs:** `npx wrangler tail` shows the live Worker's errors.

## 7. Performance on the Quest

For the details (merging, shadows, depth precision, the Fast mode, the numbers we measured), see **KNOWHOW.md** next to this file, or Know-how on the docs website.

The Quest is a phone-class GPU drawing two eyes at 72–90 fps. What mattered most for us:

1. **Draw calls before anything else.** Every separate mesh and material is a draw call. The `Arena` merges still scenery into one mesh per material, so ask LowPoly for shared materials and tag only what moves. *(Merging the ground took an iPad from 30–55 fps to 59 fps.)*
2. **No heavy work per frame.** Avoid raycasting against the whole scene from many things, and avoid allocating big arrays. Cache what you can (the wizard kit caches the meshes that block bolts).
3. **Small textures, unlit effects.** Particles are `MeshBasicMaterial` boxes, a few dozen at most. Leave shadows off in MR.
4. **The camera's near plane.** Don't set it closer than you need: precision is spread between near and far.
5. **Test the real frame rate on the headset.** The PC hides all of this.

## 8. Testing

- **Two players:** two browser tabs on `npm run dev`, with the same room name.
- **MR without a headset:** the Immersive Web Emulator extension (Rustline has a `?xr=emulate` switch that loads Meta's IWER emulator; worth adding to your game).
- **A real Quest:** deploy, open the link in the Quest Browser, then PLAY IN MR.
- **Useful switches to add to your game's link:**
  - `?scene=<name>`: start in a realm
  - `?debug=1`: show colliders and aim boxes
  - `?admin=<key>`: a top-view spectator for the person running the session

  Keep them in the link so they survive reloads.
- **Check the build succeeds** before deploying. Piping `npm run build` into another command can hide a failed build.

## 9. Lessons from Rustline and Destiny Star

- **Reconnects happen all the time** (headsets sleep, Wi-Fi drops). Anything a player should keep goes in `saved`, and anything others should still see goes in `welcomeExtra`. Test by reloading one tab mid-game.
- **Things can arrive in any order.** A message about a player can arrive before the 'join', and after a reconnect the welcome comes again. Build your lists from the welcome every time it arrives.
- **One frame of something wrong is visible in MR.** For example, an object snapping for one frame, or an animation flicking back to its walk cycle. Ease positions and blend animations.
- **Effects at a contact point** (sparks where two blades meet, a hit on a player) should be decided where they're seen. Run them on every client from shared state, not from one player's messages.
- **Grab zones in MR need to be small** (5–10 cm from the hand), and you need to show the hand. Pointing rays from far away feel wrong for picking things up.
- **Give feedback for everything** in MR: a buzz (`mr.pulse`), a sound, a flash. The player can't see the HUD you'd use on a PC.
- **A cooldown after a round ends** (about 5 s) stops a new round from starting over the winner's message.
- **Hold-to-confirm** for anything you'd regret (throwing your weapon away: hold 1 s).
- **Ask the people playing.** Most of our best changes came from playtest notes: thresholds, distances and timings. Make those numbers constants, easy to find and change.
