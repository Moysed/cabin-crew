# Cabin Crew — handoff (2026-12-02)

For the intern devs picking this up. Start with `README.md` (what the repo is) and `PROTOCOL.md` (how the client and
the room talk). This file covers what is running now, what was just built, how to check it, and what is left.
Visual overview with screenshots: open `handoff/index.html`. Thai version of this file: `HANDOFF.th.md`.

- Live build: https://cabin-crew.order-in.workers.dev, deployed by CI from `main`.
- Repo (public): https://github.com/Moysed/cabin-crew. CI runs: https://github.com/Moysed/cabin-crew/actions
- `main` is what is live. Everything in "Just built" is committed (`ec764df`), CI added in `7755a9a`, fixed in `35cf9e1`
  (the first green run: tests, build, deploy, site check).

**How you work here (short version):** branch off `main`, push your branch, open a pull request, wait for the
`Test and build` check to go green, Mond approves, merge. The merge deploys to the live site by itself. You cannot push
to `main` directly.

---

## 1. Setup

- Windows, Node 22 (`C:/Users/nonga/AppData/Local/nvm/v22.1.0/node.exe` on Mond's machine), Microsoft Edge (the
  browser probes drive it headless).
- `cd cabin-crew-web && npm install`
- Dev server: `npx vite --port 5175` then open `http://localhost:5175/?offline=1&lang=th` (or `lang=en`).
  `offline=1` runs the whole room in the page, no server, no headset needed. WASD walks, click to use things.
- In a Quest: the same URL over the network, or the deployed one. MR is the main platform; PC is the fallback, so
  judge performance on the Quest, not on a PC.

## 2. Repo map

| Folder | What |
|---|---|
| `cabin-crew-core/` | The rules as plain JS: procedures, the flight clock, events (`session.js`), what passengers say (`talk.js`). No 3D. |
| `cabin-crew-web/` | The game: three.js client (`src/`), Cloudflare Worker + Durable Object room, browser probes (`test/browser/`). |
| `cabin-crew-assets/` | Source of truth for models: `glb/` + `manifest.json` (size, bounds, origin, sockets per model). |

Models flow one way: edit `cabin-crew-assets/`, then run `node scripts/sync-models.mjs` in `cabin-crew-web` (copies
them to `assets/models/` with cache hashes). Never edit `cabin-crew-web/assets/models/` by hand.

## 3. How to check your work

| Check | Command (from the folder named) | Expect |
|---|---|---|
| Core unit tests | `cabin-crew-core`: `node --test test/*.test.mjs` | 99 pass |
| Web unit tests | `cabin-crew-web`: `node --test test/*.test.mjs` (**the dev server must be running**: `room.test.mjs` plays the room over WebSockets on :5175, and `.dev.vars` must hold `CC_DEV=on`) | 40 pass |
| Build | `cabin-crew-web`: `npx vite build` | built |
| Browser probe | `cabin-crew-web`: `CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=th" test/browser/<probe>.cdp.mjs "../.tmp/<name>"` | `... ok` / `PASSED`, screenshots in the out dir |

On Windows Git Bash, if a build or `npm` call fails with TLS errors, run `unset SSL_CERT_FILE REQUESTS_CA_BUNDLE` first.

The probes are the real test of anything visual: they play the game in a headless Edge (simulated controllers via
`game.hand`, `game.teleport`, `game.look`) and save screenshots. **Look at the screenshots**, a green probe only
proves the numbers it asserts. Put scratch output in `.tmp/` (gitignored), never outside the repo.

## 4. Just built (2026-12-02)

### a. Passengers hand you their boarding pass (seat mix-up event)

Two passengers claim the same seat. It plays out like the real thing, one person at a time:

1. Walk up to one of them (within 2 m). Only that one reacts: a standing passenger turns to you; a seated one puts
   their phone down and looks at you. They hold the pass out in their hand and say a line ("ขอโทษค่ะ ช่วยดูหน่อย...").
2. Take the pass out of their hand (controller grip), hold it up for 0.8 s to read it. The owner says the seat on it.
3. It stays in your hand until you let go; then it goes back to them.
4. Once both are read: the one who got it wrong owns up, the other answers. A PC click still reads a pass.

| Where | What |
|---|---|
| `cabin-crew-core/src/talk.js` | `PASS` lines (offer / read / wrong / right) and `passLine(key, kind, seat)` |
| `cabin-crew-core/src/session.js` | `check_boarding_pass`: `mixup.onPass` (seat printed on each pass), says the lines |
| `cabin-crew-web/src/cabin/people.js` | `offerFrame`: who offers, the turn, the arm, the pass position; `OFFER` tunables; `sayLocal` |
| `cabin-crew-web/src/cabin/pax-life.js` | shader: `paxGive` uniform poses a seated passenger's arm (`giveMe` stops their idle routines) |
| `cabin-crew-web/src/cabin/pax-props.js` | `GIVE_POSE` (the seated arm angles) |
| `cabin-crew-web/src/cabin/build-models.js` | `poseStanding`, `seatedGiveHand` (CPU hand positions), `passMesh` |
| `cabin-crew-web/src/main.js` | calls `view.offer(...)` every frame before `updatePaxLife` |
| Probes | `offline-pass-offer.cdp.mjs` (this flow), `offline-boarding-hands.cdp.mjs` (updated: let go after reading) |

### b. A readable boarding pass

Both faces are printed from the start: airline, name, FROM > TO, big seat number, flight, gate, boarding time, and a
coral stub repeating the seat. Flight and route come from the day's flight (`world.story`); the name fits the
passenger's voice. The wrong passenger's pass shows the other seat, so the pass itself tells you who is wrong.
Held passes are held up like a card, face to you (`hands.js` `holdMatrix`: no grip socket for `kind === 'pass'`).
Print code: `passMesh` → `m.userData.print(p)` in `build-models.js`; data in `people.js` (`printed`, `IATA`, `NAMES`).

### c. New crew model, every crew member looks different

Other players' avatars (and the helper crew, currently hidden in the room) use the new sculpt **crew-f**
(`crew-f-body`, `crew-f-head`, `crew-f-hand`) instead of the old blocky `crew-body/head/hand`.

`cabin-crew-web/src/crew-look.js`:
- `crewLook(key)`: a look from a key (player id / name): same key, same look on every screen.
- Colours swapped on the vertex colours: hair (6), eyes (5), skin (4, blush follows skin), lips (4).
- Face: one of 6 designed faces (`classic soft sharp gentle bright slim`), leaned 0/15/30 % toward a second. They are
  glTF morph targets `face-*` on the head; `models.js` `plain()` keeps only `face-*` morphs (blink/smile/talk are
  still dropped).
- Hair length: long / mid / shoulder.
- Crew-f parts use a smooth-shaded copy of the toon material (flat shading made the faces look faceted).
- Probe: `offline-crew-looks.cdp.mjs` (shows the 4 helpers, shoots each face).

Sculpt sources are **not in this repo** (they are on Mond's machine under
`D:\AI\Almondo-local\.tmp\sculpt\crew-f\`; faces in `rounds\r55\` — `model.blend`, `faces.json`, `make_faces.py`;
spec in `SPEC.md`). Ask Mond to copy them into the repo (e.g. `cabin-crew-assets/source/crew-f/`) if you will retune
faces.

## 5. Known issues and next tasks

Not verified in a headset yet (all of section 4 was judged from desktop screenshots):
1. Test the pass hand-over and pass legibility on a Quest 3. Tune `OFFER.near` (2.0 m), `GIVE_POSE`, `OFFER.arms`.
2. Crew-f performance on Quest: the body is ~12k triangles (old crew: < 1k), drawn twice with the outline. With
   several players, check the frame rate; if it drops, decimate the body (budget in the sculpt spec: body ≤ 6,500).

Bugs / gaps:
3. `offline-passengers.cdp.mjs` fails at `seated >= 30 && standing === 0`. It fails the same with the hand-over
   turned off, so it is not from section 4. Find out whether the probe or the boarding is wrong.
4. Two of the four helper crew get the same hair colour (the colour hash). Spread the picks.
5. Faces are blink/smile/talk-less: those morphs exist on the head but the loader drops them. Wiring them needs a
   check that blink still closes on the taller-eyed faces.
6. All crew share one hairstyle. Different hairstyles need new sculpting, not code.
7. Update the sculpt's `SPEC.md`: it says the only shape keys are blink/smile/talk; add the `face-*` keys.

Next features:
8. Generalise "a passenger hands you something" beyond the boarding pass (Mond's ask). The pattern is
   `people.js` `offerFrame` (pick the nearest, ease an amount, pose the arm, place the item, say a line once).
9. Open question for Mond: passthrough for the black jet bridge area outside door L1.

## 6. CI: push and it builds, merge to main and it deploys

`.github/workflows/ci.yml` (GitHub Actions), live and green since `35cf9e1`.

| When | What runs |
|---|---|
| Any push, any pull request | **Test and build**: core tests, then the web tests with a dev server started on :5175 (`CC_DEV=on`), then the build |
| Push / merge to `main`, after Test and build passes | **Deploy to Cloudflare**: build, `wrangler deploy`, then checks the live site answers 200 |
| "Run workflow" button on the Actions page | the same, by hand (deploys `main` again) |

`main` is protected: changes come in by pull request only, need Mond's approval (a new push after approval needs a new
one), and need the `Test and build` check green and the branch up to date with `main`.

Your loop:
1. `git switch -c <you>/<what>` (e.g. `nam/pass-offer-quest`), work, commit small.
2. Run the tests and the browser probes for what you changed **locally** (CI does not run the probes: they need Edge
   with a GPU). Look at the screenshots.
3. `git push -u origin <branch>`, open a pull request into `main`, say what you changed and paste a screenshot.
4. Red check: open it on the Actions page, read the failing step, fix, push again.
5. Green and approved: merge. Wait for the deploy job, then open the live URL and check your change is there.

The Cloudflare token and account id are repository secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`); the
game's own keys (ElevenLabs ...) live on Cloudflare. Never put a key in the repo: it is public.

## 7. Rules of this repo

- Small, honest commits; never `git push --force`, never `git commit --amend`, never `git stash` work away.
- The repo is public: no keys, passwords, tokens or `.env` files in commits. `.dev.vars` and `.env*` are gitignored.
- Deploys go through CI (merge to `main`). Never deploy by hand from your machine; if CI is broken, tell Mond.
  After a merge, open the live URL and check your change is there.
- Thai text in data: no commas, no middle dot (core tests check this).
- Comments explain *why* (and who asked, with a date), not what the next line does — follow the existing style.
- Art Mond delivers goes in at scale 1. Place it; never resize a model to fit.
