# Cabin Crew: how the pieces talk

The contract between the rules (`cabin-crew-core`), the room on the server (`cabin-crew-web/worker`) and the game screen (`cabin-crew-web/src`). If code and this file disagree, fix one of them in the same change.

## 1. The one rule

A player's device only **asks**. The room decides and everyone shows the result.
`CrewSession` (`cabin-crew-core/src/session.js`) is the room's brain. It is plain JS and already tested. The server wraps it; the offline in-tab room (`cabin-crew-core/src/local-client.js`) wraps the same class.

## 2. The session client (what the game screen codes against)

The screen never touches WebSockets or `CrewSession` directly. It gets a **session client** and does not care which kind:

```js
client.id                    // my player id (string)
client.state                 // latest snapshot (section 4), or null before the first one
client.on('state', (snapshot) => {})   // whenever the room's state changes
client.on('events', (events) => {})    // one-shot events (section 5): sounds, flashes, toasts
client.on('reply', ({ intent, ok, reason, kind, flags }) => {})  // the answer to my own request
client.send(intent)          // ask for something (section 3)
client.now()                 // the room's clock, ms
client.close()
```

- Offline: `createLocalClient({ name })` from `cabin-crew-core/src/local-client.js`. Works today.
- Online: `connectRoom({ room, name })` from `cabin-crew-web/src/net-client.js` returns a Promise of the same shape, plus `client.net` (the SDK `RoomClient`, for `Players`, `selfState` and voice).
- The page picks with the link: `?offline=1` uses the local client; otherwise it connects to the room named by `?room=<name>` (default `lobby`).

## 3. What a player can ask (client to room)

Plain JSON messages. `n` is optional: a number the room echoes in its reply.

| Message | When | Meaning |
|---|---|---|
| `{ t:'seat', station }` | lobby | Take a free station: `L1` (Purser), `R1`, `L2`, `R2` |
| `{ t:'ready', on }` | lobby | Show ready or not |
| `{ t:'start' }` | lobby | Start the flight. Needs a Purser (someone at `L1`). There is no helper crew: the jobs of an empty station are everyone's (see **No helper crew** below). |
| `{ t:'act', id, target? }` | flight | "I did this": an action id from section 6, and what it was done to |
| `{ t:'act', id:'answer', target:'<my station>:<choice>' }` | briefing | My answer to my own safety question (`world.briefing.questions`, choice 0 to 2). The room says if it was right (`right` in the reply). `answer_safety` and `answer_wrong` sent directly are refused (`bad_action`) |
| `{ t:'cart', do:'take' }` | flight | Start pushing the drinks cart. Refused (`taken`) while someone else pushes it |
| `{ t:'cart', do:'park', x, z }` | flight | Leave the cart at that spot. Only the one pushing it (`not_yours`) |
| `{ t:'part', key, u }` | flight | Where I left a cabin part: `back:3C`, `tray:3C`, `bin:3:-1`, `shade:3:1`, `oven:F:1`, `drawer:A:2`, `locker:F:6` (u 0 = home, 1 = all the way), or `carrier:F` (u = the oven the meal carrier went into, 1 or 2). Kept in `world.parts` (a part at 0 is left out). Anything else is `bad_target` |
| `{ t:'look', key }` | flight | The security search, the part that is looked at, not opened: a seat pocket `pocket:3:-1`, under a seat `under:3:1` (row:side, a block of three) or inside a lavatory `lav:D`. Counts in pre-flight while the equipment check is open (`world.opened`, then `world.searched`); otherwise `not_now`. Anything else is `bad_target` |
| `{ t:'put', id, at }` | flight | I set a thing down (`at`: `[frame, x, y, z, qx, qy, qz, qw]`, frame 0 = the cabin, 1 = on the cart, riding with it) or picked it up / put it back (`null`). Kept in `world.down`: every screen draws it there and anyone can take it from there |
| `{ t:'fx', id }` | flight | I used a fixture: `tap:D`, `flush:E`, `gtap:F`, `gknob:A`, `brew:F`... Nothing is kept: the others get an `fx` event and play it |
| `{ t:'again' }` | debrief | Back to the lobby, seats kept |
| `{ t:'skip' }` | flight, dev rooms only | Jump to the next phase |

The reply goes only to the sender: `{ t:'cc-re', n, ok, reason?, kind?, flags?, right? }` (`right`: the briefing answer was the right one).
- `ok:false` reasons: `not_now`, `no_seat`, `taken`, `not_yours`, `bad_station`, `bad_action`, `bad_target`, `no_purser`, `unknown`, `too_fast`.
- For `act`, `kind` is `step` (it counted; `flags` may hold `early`, `late`, `wrong_crew`, `same_crew`), `violation` (it was a mistake), `rejected` (too soon, try again later) or `repeat` (already done).
- An `act` that no open procedure knows comes back `not_now`. That is how levers and handsets stay inert outside their moment.

SDK messages (`s`, `ping`, `rtc`, `set`, `spectate`) keep working as the SDK defines them. Positions are the SDK's `s` message; never send them yourself.

## 4. The snapshot (room to everyone)

`{ t:'cc', state }`, sent whole on every change (never a diff), and in the welcome as `cc`. Shape, from `CrewSession.snapshot()`:

```js
{
  v, now, phase,            // phase: 'lobby' | 'flight' | 'debrief'
  dev,                      // true: the skip request works
  seats:   [{ station, role, name:{en,th}, player, playerName }],   // player null = nobody plays it
  players: [{ id, name, ready, station }],
  flight: null | {
    seed, t, startedAt, skipped, speed,   // flight seconds now = (client.now() - startedAt)/1000*speed + skipped
    load,                                 // real players when the flight began (1 to 4): decides how much lands at once in the cruise
    passengers: ['1A', '1C', ...],        // the 30 seats that are taken, the same for the whole flight
    phase: { id, title:{en,th}, endsAt }, // endsAt in flight seconds
    criticals,                            // count so far
    runs:  [{ key, id, title:{en,th}, closesAt, steps:[{ key, status, flags, by }] }],   // open procedures only
    hints: [{ run, key, action, target, by, owner, not, group, taken, score, quiet, deadline, optional, text:{en,th} }],
    world: {
      story:     { airline, flight, from:{en,th}, to:{en,th}, mins, pax },   // the flight of the day ('Fortal Air', 'FA 512', a route, rough minutes, passengers)
      briefing:  { started, questions, answered:{ L1:true, ... }, wrong:{ L1:1, ... }, go },   // questions: { L1:{ id, q:{en,th}, choices:[{en,th} x3] }, ... } during the briefing (never the right one), null after it
      doors:     { L1:{ armed, open, slide }, ... },
      equipment: { 'L1:extinguisher':{ checked, defect, reported }, ... },   // defect: null | 'missing' | 'expired' | 'seal_broken', known once checked
      secure:    null | { run, galley, lav, faults:[{ id, kind, seat, row, zone, fixed }] },
      seated:    { L1:true, ... },
      demo:      ['belt', ...],
      fire:      null | { at, seat, device, state },   // state: 'burning' | 'out' | 'cooled' | 'bagged' | 'left'
      boarding: {
        exitRow: [{ seat, briefed, unfit, moved, to, upset }],   // unfit: null until asked, then null | 'child' | 'unwilling' | 'injured'; upset: a fit passenger someone tried to move (they stay put)
        mixup:   null | { seat, checked:{ sit, stand }, wrong, to, resolved, upset, over },   // wrong: null until both passes are read, then 'sit:3C' or 'stand:3C'; upset: null, or the one who was moved by mistake
        bag:     null | { seat, state },                  // state: 'aisle' | 'tagged' | 'gone' | 'left'
      },
      service:    null | { orders:[{ seat, drink, served }], meals:[{ seat, served }], prep:{ brewed, pot, drinks, heated, meals }, stowed, over },   // drink: 'water' | 'juice' | 'coffee'. meals: the first three orders also get a hot meal. prep: what the crew have made in the galley (nothing is on the cart until then)
      calls:      [{ run, seat, need, state }],           // need: null until answered, then 'water' | 'blanket' | 'sickbag'; state: 'ringing' | 'answered' | 'done'
      turbulence: null | { soon, unbelted:[{ seat, fastened }], cartBraked },   // soon: the Captain has warned of it and it has not begun. Nothing shakes, the signs are dark, but belts can be fastened and the cart braked
      captain:    null | { id, at, until },               // what the Captain told the Purser on the interphone, while it matters. id: 'turbulence_soon'; until: the flight second it begins. Show it to the Purser only
      cart:       { holder, x, z },   // holder: the station pushing it, or null. While held, draw it 0.8 m in front of that player (x and z are then the last parking spot). A holder who leaves drops it back there.
    },
  },
  result:  null | {
    grade, stars, scores:{ safety, teamwork, passengers }, criticals:[...],
    load,                                 // real players when the flight began
    crew: [{ station, player, name, did, late, slips, cared,   // one per real player: steps done, done late, mistakes, passengers looked after
             award:{ id, title:{en,th}, line:{en,th} }, also:[{en,th}] }],   // one award each, and up to two more they earned
    helpers,                              // 0 (there is no helper crew); kept for old screens
    warning: undefined | { lead, total, ahead },   // the Captain's warning: seconds ahead, the steps it was about, and how many were done before it began
    peak: null | { runs:[{ key, id, title:{en,th} }], total, ok },   // more than one player: what was open while the fire burned, and how many of its steps were done in time
  },
  debrief: null | [{ key, t, procedure:{en,th}, what:{en,th}, status, why:{en,th}, critical, by }],   // by: the station that made the slip, or null (a step nobody did)
}
```

- **Before the flight.** The briefing phase happens in the crew room at the gate (a separate scene on the screens). The Purser starts it at the screen (`start_briefing`), every crew member answers one safety question (`answer`), then the Purser takes the crew to the aircraft (`go_to_aircraft`, optional): the briefing then ends 15 s later (`WALK_TO_AIRCRAFT`) instead of at its full 60 s, time to walk the jet bridge. Nobody is in the passenger seats during `briefing` and `preflight` (`NO_PASSENGERS`): `talk` is `not_now` and the screens draw an empty cabin; the passengers are on board from `boarding`.
- **Crew size.** The flight is laid out when it starts, from the seed and the number of real players (`load`). One player: the fire, the turbulence and the call bells come one at a time, as before. Two: one more call bell rings while the fire burns. Three: two more call bells, and the turbulence comes during the fire. Four: three more call bells, and the turbulence comes sooner. The table is `PEAK` in `cabin-crew-core/src/flight.js`. A player who joins or leaves after the start changes nothing.
- **The Captain's warning.** 30 s before turbulence the Captain calls the Purser (`warn` event, `world.captain`, quiet hints). The turbulence steps can be done from then on and their clocks only start when it begins, so a crew that hears about it is ready before the first bump. Turbulence now lasts its full 50 s even when every step is done. If nothing was done ahead, the debrief gets a row (`turbulence/warning`).
- **Awards** are picked in `cabin-crew-core/src/awards.js` from a tally the room keeps per station. Every real player gets one, no two players the same one unless nothing else fits.

- **`hints`** are the steps that can be done right now. They drive the checklist on screen, which objects glow, and what the handset offers. A hint is **mine** when:
  `cover` is true (see below); or `by` is `'any'` and my station is not in `taken`; or `by` is `'owner'` and `owner` is my station; or `by` is `'self'` and `target` is my station; or `by` is `{ notActorOf }` and my station is not in `not`; or `by` equals my role.
- A **quiet** hint belongs to something that has not begun: the Captain has warned the Purser, and nobody else. It is mine only if I am the Purser. Every other screen must show nothing of it (no checklist line, no glow, no count), but the room accepts the step from anyone: the Purser tells the crew out loud, and whoever hears can do it.
- **No helper crew.** Nobody plays a station? Nobody does its work for you: the real players do every job. A hint with `cover: true` is a job of a station nobody plays (an `owner` step, like arming R2's door), of a role nobody plays (the Purser's, when nobody sits at L1 mid-flight), or a cross-check that every player is ruled out of (I armed L1, so I can't check it, but empty R1 can: I do it in R1's name). It is **everyone's**. The room does it in that station's name and puts the work on the card of the player who did it. The empty stations' own steps (their briefing question, sitting in their jump seat, their silent review) are **excused**: done by nobody, not in the score, `status: 'excused'` in the report. A player who leaves mid-flight makes their station empty the same way. Only the ground staff (not crew) still give their signal by themselves.
- Crew ids are station names (`L1`, `R1`, `L2`, `R2`).
- **What hands move, live.** A screen adds `e` to its SDK pose message (20 a second) while its hands move something: `{ m: [[part key, u]], d: { D|E: lav door push in metres }, k: [[item id, x, y, z, qx, qy, qz, qw]] }` (k: a thing carried, its pose in the cabin frame). The others make that part follow the hand, fold that lav door, and draw the thing in that hand (and hide it on its shelf, unless it is a stock like the galley water). When a key stops coming (400 ms), the part eases to where `world.parts` has it. Every change a screen makes by itself is eased, never a jump.
- `world` is what the cabin looks like. Draw from it every time; never keep your own copy of whether a door is armed.

## 5. Events (room to everyone)

`{ t:'cc-ev', events:[...] }`, one-shot, may be missed by a late joiner (the snapshot is the truth).

| `type` | Fields | Use |
|---|---|---|
| `joined` / `left` | `player`, `station` | lobby list |
| `started` | `seed` | flight begins |
| `phase` | `id`, `t` | new flight phase: chime, title card |
| `cart` | `do` (`take` or `park`), `crew`, `player` | someone took or parked the drinks cart |
| `part` | `key`, `u`, `crew`, `player` | someone left a cabin part somewhere (the snapshot's `world.parts` has it too) |
| `put` | `id`, `down`, `crew`, `player` | someone set a thing down (`down: true`) or picked it up |
| `fx` | `id`, `crew`, `player` | someone used a tap, a flush or the coffee maker: play it (not on the sender's own screen: they already did) |
| `warn` | `run`, `id`, `t`, `opensAt` | the Captain calls the Purser: this procedure opens at `opensAt` (30 s ahead for turbulence). Tell the Purser only |
| `open` / `close` | `run`, `id`, `complete` | a procedure starts or ends |
| `did` | `kind`, `id`, `target`, `crew`, `player` (null = ground staff), `run`, `step`, `flags`, `critical`, `violation` | someone did something: tick sound, flash on the object |
| `critical` | `run`, `violation:{ id, text, why, ... }` | a flight-failing error: alarm, red flash |
| `debrief` | `grade`, `stars` | flight over |
| `lobby` | | back to the lobby |

## 6. Actions and the object each one belongs to

The cabin frame: metres, +Y up, aisle along Z, the nose at −Z, origin on the floor in the middle of the cabin slice. Facing the nose, **left (L doors, seats A B C) is −X**.

| Zone | Z range | Holds |
|---|---|---|
| Front door area | −5.0 to −3.4 | Doors L1 (x −1.8) and R1 (x +1.8) at z −4.2, front galley, Purser panel |
| Seat rows 1 to 8 | −3.2 to 3.2 | Row r is centred at z = −2.8 + (r−1) × 0.8. Seats A B C at x −1.55 −1.05 −0.55, D E F at x 0.55 1.05 1.55. Aisle 0.5 m wide. |
| Rear area | 3.2 to 5.6 | As on a classic A320 [verify]: lavatory D (x −1.95 to −0.75, the one the crew checks) and lavatory E (mirror image, x 0.75 to 1.95) from z 3.2 to 3.85, doors facing aft, rear locker on lav D's aisle side; doors L2 and R2 at z 4.55; the aft galley across the rear bulkhead (z 5.04 to 5.6) between the two jump seats |
| Jet bridge (own scene) | x −7.7 to −2.0, z −5.0 to −3.4 | A glass tube from the crew room to door L1, 2.3 m high. Walking into the aircraft door at its end (x > −2.6) fades the screen to black and puts you at your station in the cabin, once the Purser has said go |
| Crew room (own scene) | x −12.9 to −7.7, z −6.8 to −1.6 | The gate crew room, 2.6 m high: briefing screen on the far wall (x −12.9), the high table at x −10.3, lockers, clock. Crew stand at the table: L1/R1 at x −10.95, L2/R2 at x −9.65, z −4.2 ± 0.75, facing the screen |

The cabin and the crew room with its jet bridge are two scenes: only one is drawn at a time, and moving from one to the other fades the screen. The lobby and the briefing are in the crew room; the flight is in the cabin (a crew member still in the room when pre-flight starts is faded to their station).

Every interactable is "reach it, then press the trigger" in this greybox pass (real lever pulls and pours come later). Reach: a hand within about 0.25 m. On a PC: look at it within 2.5 m and click.

| Action `id` | `target` | Object in the cabin | Notes |
|---|---|---|---|
| `start_briefing` | none | The briefing screen in the crew room (`brief:screen`) | Purser only; the screen then shows the questions being answered |
| `answer_safety` | none (sent as the `answer` act) | My question card on the table (`brief:card:<station>`) | Opens the three answers; only my own card |
| `go_to_aircraft` | none | The briefing screen (`brief:screen`) | Purser only, once every crew member has answered; green arrows light the way along the jet bridge |
| `check_item` | equipment id, e.g. `L1:extinguisher` | The item on the rack at its station (4 per station) | After checking, show a green tick, or a red tag with the defect |
| `arm_door` / `disarm_door` | door id | The arming lever on that door | Lever position comes from `world.doors[id].armed` |
| `crosscheck_door` | door id | The round indicator window on that door | You must walk to the door. Own-door checks get flagged `wrong_crew`. |
| `open_door` | door id | The big door handle | On an armed door at the gate this fires the slide (`world.doors[id].slide`): show it |
| `sit_jumpseat` | my own station | The jump seat at my station | Only my own seat is live for me |
| `silent_review` | my own station | A small card on my jump seat | Optional step |
| `fix_fault` | fault id, e.g. `tray:3A`, `bin:5` | The wrong thing itself, at that seat (kinds: seatback, tray, belt, bag, shade, bin, device) | Faults come from `world.secure.faults`; hide or right them when `fixed` |
| `secure_galley` | none | The cart latch in the front galley | |
| `check_lav` | none | The lavatory door handle | |
| `demo_belt` `demo_exits` `demo_mask` `demo_vest` `demo_card` `demo_devices` | none | Six demo props on a stand at the front of the aisle | Order matters |
| `extinguish` `pour_water` `bag_device` | none | Done at the burning device (`world.fire.seat`) while holding the right thing | Holding is local to the player in this pass; show it to others with the SDK `set` message (`data.hold`) |
| `pickup_device` `use_ice` | none | Mistakes that must be possible: bare hand on the hot device; the ice bucket from the galley | |
| `fetch_backup` | none | Carry the fire kit from the R1 rack to within 1.5 m of the fire | |
| `move_passengers` | none | A passenger next to the fire | |
| `monitor_device` | none | The containment bag after bagging | |
| `brief_exit_row` | seat in the exit row (row 5) | That passenger | Asking is how you learn they are a child, unwilling or hurt (`unfit` appears in the state) |
| `reseat_passenger` | an exit row seat, or `sit:<seat>` / `stand:<seat>` in a seat mix-up | That passenger | They go to the seat in `to`. Moving the wrong person is a mistake that must be possible |
| `check_boarding_pass` | `sit:<seat>` or `stand:<seat>` | The pass each of the two passengers holds up | Who is wrong shows only after both are read |
| `tag_bag` then `bag_to_door` | none | The oversized bag in the aisle near its owner's seat, then door L1 while carrying it | Left in the cabin (`state:'left'`) if the door shuts first |
| `brew_coffee` | none | The coffee maker in the front galley, when it has finished brewing (8 s) | Sent by the screen that brewed it |
| `fill_pot` | none | The full coffee jug tipped over the cart's coffee pot (1 s), the cart within reach | After `brew_coffee` |
| `load_cart` | none | The drinks basket (front galley, the bottom middle overhead locker) put on the cart | Before any water or juice is served |
| `heat_meals` | none | The meal carrier in a front galley oven with its door shut for 10 s | Sent by the screen that heated it |
| `load_meals` | none | The hot meal carrier put on the cart | After `heat_meals` |
| `serve_water` `serve_juice` `serve_coffee` | seat | Hand the drink to that passenger, with the cart within reach | The order shows above the passenger. The wrong drink comes back `not_now`. Water and juice only after `load_cart`, coffee only after `fill_pot` (else `not_now`) |
| `serve_meal` | seat | Hand a hot meal (taken off the cart) to that passenger, with the cart within reach | Only the three meal seats, only after `load_meals` |
| `stow_cart` | none | The cart bay in the front galley, with the cart | Only after every order and every hot meal |
| `answer_call` | seat | The passenger whose call light is on | The need (`water`, `blanket`, `sickbag`) shows only after answering |
| `give_blanket` `give_sickbag` | seat | Bring it from the galley locker to that passenger | Water uses `serve_water` |
| `brake_cart` | none | The cart's brake pedal | During turbulence |
| `fasten_belt` | seat | The passenger with the belt off | During turbulence |
| `pa_seatbelts` | none | Purser PA, on the handset | During turbulence |
| **Calls on the handset** | | A handset at every station. Pressing it opens a small panel listing the calls I can make now. | The list is my hints whose action is one of the below |
| `pa_arm_doors` `pa_disarm_doors` | none | Purser PA | |
| `report_door` | door id | "L1 armed and cross-checked" | |
| `report_captain_doors` `report_cabin_ready` `report_captain_secure` `report_fire_out` | none | Purser to Captain | |
| `report_defect` | equipment id | "L2 torch: expired" | |
| `report_secure` | zone id `front` / `rear` | "Front cabin secure" | Reporting early is a flight-failing error, so the panel must offer it even when faults remain: only the room knows it is wrong |
| `call_for_help` `call_flight_deck` | none | Fire calls | |

Calls the room would flag as a mistake are still offered when a real crew member could make them (a false "cabin secure", an early report to the Captain). The game teaches by letting the mistake happen.

`ground_signal` is done by the room itself (the ground staff), never by a player.

## 7. The room on the server

`GameRoom extends FortalRoom` holds one `CrewSession`.
- Join: `session.join(id, name, savedSeat)`; keep the seat in `saved` so a reconnect gets it back if it is still free. Leave: `session.leave(id)`.
- `onMessage`: check the shape, rate-limit (`too_fast`), pass to `session.intent(id, msg, Date.now())`, reply with `cc-re`.
- A ticker (4 times a second while anyone is in the room) calls `session.tick(Date.now())`.
- After every intent and every tick: `session.flush()`; send `cc-ev` if there are events and `cc` if `changed`.
- `welcomeExtra()` returns `{ cc: session.snapshot(Date.now()) }`.
- Dev switches come from the room name and only when `CC_DEV` is `on` in `.dev.vars`: a name starting `x10-` runs the flight clock ten times faster, a name containing `-s<digits>` fixes the seed, and `skip` is allowed. Production has none of these.

Not done yet, on purpose: the room does not check that a player is physically near the object they acted on. That comes with the reach rules.
