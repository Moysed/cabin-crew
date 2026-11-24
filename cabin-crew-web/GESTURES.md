# Cabin Crew: how things are used with your hands (MR, Quest controllers)

Rule: use each thing the way a crew member really does. Close your hand (the **grip** button) to take a thing; it stays
in your hand until you open it. The **trigger** only where the real thing has a button or a trigger. Big or heavy things
take two hands. On a PC a click still does it (the PC is for development and tests).

Code: `src/hands.js`. Tests drive a simulated controller with `window.game.hand(side, { pos | head, quat, grip })`
(`test/browser/offline-hands.cdp.mjs`). **Nothing here has been tried on a headset yet.**

## Done

| Thing | How | What the room hears |
|---|---|---|
| Interphone handset | Grip it off the cradle, lift it to your ear: a tone, and your calls show by the handset. Pick one with the other hand (ray + trigger). Take it from your ear and the line closes. Hang it back on the cradle; let go anywhere else and it hangs on its cord. The coiled cord reaches about 1.8 m: walk further and it slips out of your hand. | the call you picked |
| Briefing question card (crew room) | Pick it up off the table and hold it up in front of your eyes: your question opens. Let go over its spot and it is back in place; let go anywhere else and it lies there. | `answer` |
| Silent review card (by the jump seat) | Take it off its clip and read it in front of your eyes for 1.5 s. | `silent_review` |
| Door arming lever | Grip the knob and swing it over along its arc (it follows your hand). At the end of its travel the door is armed; swing it back down to disarm. Let go halfway and it falls back. | `arm_door` / `disarm_door` |
| Door handle | Grip it and lift: it swings up about one end. All the way up (your hand about 20 cm higher) opens the door (an armed door fires its slide). Let go and it drops back. | `open_door` |
| Cross-check | Look at the other door's lever or porthole for 1 s when it is yours to check (it glows). No button. | `crosscheck_door` |
| Reclined seat back, open tray, open bin door | Grip the part and push it along its own hinge (it moves as far as your hand takes it): upright, folded up, swung shut. 85% of the way counts. Let go before that and it goes back. | `fix_fault` |
| Closed window shade | Grip it and slide it up. | `fix_fault` |
| Any seat back, tray table, bin door or window shade (any time, not only as a fault) | Grip it and move it along its own hinge or slide (recline, fold down, swing open, pull down); it stays wherever you let go (within 6% of an end it goes to the end). A PC click swings it over. Shared: the others see it move with your hand, live, and where you leave it is kept by the room (late joiners see it too). | none |
| Lavatory E door (not a task) | Grip the handle on the fold and push it in: it folds open; let go and it folds shut. A PC click opens or shuts it. Only lav D's door counts for the cabin check. | none |
| Lavatory tap / flush button (both lavs) | With the door open, grip (or click) the tap on the basin: water runs 3 s. Grip the button over the toilet: the bowl swirls. Nothing is held. The others see and hear it too. | none |
| Galley oven door, drawer, overhead locker door (front and aft galley, any time) | Grip the handle / pull / latch and move it on its hinge or slide: an oven door folds down, a drawer slides out, a locker door swings open. It stays where you let go. A PC click swings the nearest one. Shared, as the seat parts. | none |
| Galley sink tap | Grip (or click) the tap or its knob: water runs 3 s. The others see it too. | none |
| Coffee maker | Grip (or click) the top of the coffee maker: its light goes amber, after 8 s the jug is full (brown) and the light is green again. The others see it brew too. | `brew_coffee` |
| Bag in the aisle | Pick it up and let go of it up in a bin (above about 1.45 m, over the seats). Put down anywhere else and it is back in the aisle. | `fix_fault` |
| Laptop still out | Take it off the lap and put it down low (under the seat ahead, below 0.45 m). | `fix_fault` |
| Seat belt open (cabin check or turbulence) | Both hands: one end in each, bring your hands together (within 8 cm). | `fix_fault` / `fasten_belt` |
| Galley cart latch | Grip it and turn your wrist, like a key. About a quarter turn (70 degrees) locks the carts and it stays turned; a smaller turn springs back when you let go. | `secure_galley` |
| Lavatory door | Grip the handle on the door's middle and push in: the bi-fold door folds in as far as your hand goes and you can see the toilet, basin and mirror inside. 18 cm in counts as checked. Let go and it folds shut. | `check_lav` |
| Equipment check (pre-flight, your own rack) | Take each item off the rack and hold it up in front of your eyes (any side) for about a second. Put it back on the rack (let go within 22 cm of its place). Only during the equipment check. | `check_item` |
| Fire extinguisher (battery fire) | Grip it off any rack. The trigger does nothing while the safety pin is in: close your other hand on the pin and pull it away (6 cm) and it comes out; open that hand and it drops. Aim the nozzle at the fire and squeeze the trigger: it sprays while you squeeze, and 1.5 s of spray on the fire puts it out. Spray that misses does nothing. | `extinguish` |
| Water bottle or ice bucket (galley) | Grip it, hold it over the device and tip it upside down: it pours while tipped, and 0.8 s over the device cools it. | `pour_water` / `use_ice` |
| Fire bag (R1's rack) | Grip it, carry it to the fire (that is the backup step) and bring it down over the device (within 25 cm): the device goes in and the bag stays there. | `fetch_backup`, `bag_device` |
| Drinks cart | Close a hand on a push handle (a bar at each end): the cart is yours. One hand does not move it; with both hands on the handle it goes where your hands push it (it stays in the aisle among the rows, and stops against the first row if it is not in the aisle yet). Let go with both hands: it is parked. | cart take / park |
| Brake pedal | A foot is not tracked, so reach down, close your hand on the pedal and press it down 3 cm. It comes back up when you let go (the room keeps the brake on). | `brake_cart` |
| The service from scratch (front galley) | Nothing is on the cart at first. Coffee: grip the top of the coffee maker, wait 8 s, take the full jug and tip it over the cart's coffee pot for 1 s. Drinks: open the bottom middle overhead locker, take the drinks basket out and let go of it over the cart. Meals: open an oven door and the bottom left overhead locker, take the meal carrier out and let go of it in the oven, shut the door; after 10 s shut it is hot (steam): open the door, take it out and let go of it over the cart. Nothing comes out through a shut door. A PC click does each one (the carrier goes into the top oven). | `brew_coffee` `fill_pot` `load_cart` `heat_meals` `load_meals` |
| A hot meal | Take a meal off the cart (it shows once the carrier is on the cart) and hand it to one of the three meal seats, as a drink. | `serve_meal` |
| A drink in a cup | Take the cup off the cart in one hand and a drink (water, juice, coffee) in the other; tip the drink over the cup and it fills (0.6 s). Bring the cup to the passenger (within 20 cm of them) and they take it: the cup is back on the cart, empty. An empty cup: the screen says to pour first. The cart must be near (1.5 m), as before. | `serve_water` / `serve_juice` / `serve_coffee` |
| Blanket, sick bag (rear locker, on the aisle side of lavatory D) | Take it and bring it to the passenger whose call you answered: they take it. | `give_blanket` / `give_sickbag` |
| Boarding pass (seat mix-up) | Take it out of the passenger's hand and hold it up in front of your eyes for 0.8 s: it is read, and it is back in their hand. Let go before that and it goes back unread. | `check_boarding_pass` |
| Bag tag | While a bag waits for one, a spare tag hangs from the front galley's worktop edge (left side). Take it, go to the bag and hold the tag on the bag's handle (within 12 cm) for 0.6 s: it is tied on, your hand is empty and the bag shows its tag. The trigger on the untagged bag says what to do instead. | `tag_bag` |
| Oversized bag (tagged) | Heavy: one hand on it does not lift it; both hands on it and it comes up between them. Carry it to the ground staff at the L1 door and open your hands there (within 50 cm of the hand-over spot). Let go anywhere else, or one arm let go, and it goes down on the floor where it is. | `bag_to_door` |
| Demo seat belt | Two halves on the stand: the tongue end and the buckle end. Take one in each hand (life size), turn to the passengers and do it where they can see it (in front of you, shoulder height or higher): push the tongue into the buckle (it clicks), pull your hands apart 10 cm (tight), lift the buckle hand 7 cm (the flap opens and the halves come apart). Each step only counts in view. | `demo_belt` |
| Demo exits | No card in the hand: face the passengers and point with an empty hand, arm out, at the doors at the front (behind you), the exits over the wings, the doors at the back, and down at the floor lights in the aisle. About 0.4 s on each; all four and it is shown. The trigger on the exits card says what to do instead. | `demo_exits` |
| Other safety demo props | Mask, vest, card, devices: take each prop off the stand (it is life size in your hand), turn to the passengers and hold it up in front of you, about shoulder height or higher, for 1.5 s. Held low it does not count. Put it back on its peg. The order is still the room's (belt, exits, mask, vest, card, devices). | `demo_*` |

**Put down anywhere.** Let go of a thing you carry and it drops onto what is under it (a worktop, a seat, the cart top, the floor), standing upright and still facing the way it was, and stays there until someone takes it again (at any moment of the flight). Let go within 22 cm of its own place and it goes back there (rack, peg, galley, cart, locker, the card's clip). Exceptions: the handset hangs on its cord; a boarding pass goes back to its passenger; a cup or blanket the passenger took, a used fire bag and a tied-on tag go back to their place; cabin faults keep their own rules. A new flight puts everything back. Water from the cart cools the fire too (juice and coffee do not, here).

## Not yet

- None of this has been tried on a headset: grip offsets, ear distance, twist axis, how high "held up" is, how near "to the passenger" is, the belt's click distance and the pointing angle (25 degrees) are all guesses to tune on a Quest.
- Pointing down at the floor lights may count a little early if a relaxed hand already points down the aisle (only during the exits step).

## Placing the cabin on your floor, and the TV (2026-11-17)

Woodshop got both the same day. Its `docs/TV-AND-FLOOR.md` has the full story.

**Placing the cabin (MR).** On entering MR, the cabin's plan lies on your real floor as a ghost (`src/cabin/ghost.js`).
It shows the walls with the four doors, the seat rows, the galleys and the lavatories, plus a ring with an arrow at your
L1 door spot.

- Point the right controller at the floor and pull the trigger to put the ghost there. A stick turns it.
- "Start here" starts play. Every station move then puts you back on that same real spot (`rig-mr.js` `floor`).
- "Place the cabin again" on the lobby board does it over.
- When the headset allows it, the place is kept as Quest anchors.
- Code: `src/floor-place.js`, copied from Woodshop. Test: `offline-floor.cdp.mjs`.

**The TV (`?tv=1&room=<room>`).** It joins as a spectator, not as crew (`src/tv.js`).

- Shots:
  - the crew room during the briefing
  - down the aisle when a phase starts
  - the burning seat when the battery fire breaks out
  - from the back during turbulence
  - a crew member's shoulder, or their door, when they do a step
  - with nothing happening, it takes turns: forward, a shoulder, aft
- On screen:
  - the phase and its clock
  - safety slips
  - the crew at their doors
  - flashes (red for a safety slip)
  - the debrief stars
- Test: `online-tv.cdp.mjs`. A crew member joins over a raw socket, takes L1 and starts the flight.

None of this has been tried on a headset or a real TV.

**Later the same day: the floor height first, then red and blue tape marks.** These work the same way as in Woodshop
(see its `docs/TV-AND-FLOOR.md`). The steps:

1. The right controller set on the floor plus the trigger sets the floor height.
2. The host places the ghost and then shoots the red and blue marks on real tape. The room keeps this layout
   (`worker/layout.js`).
3. Everyone else shoots the same two spots and lands where the host did.

When everyone is lined up on the marks, the cabin stays put for the whole crew:
- you walk to your own door
- the left stick still walks, but the right stick does not turn

Hold **A + B** on the right controller for a second to switch the sticks off (no walking, no turning), and the
same again to switch them back on. The controller buzzes harder while you hold, gives one strong buzz when it
switches, and a message says which way it went. It fires once per hold, and a quick press does nothing
(`src/stick-toggle.js`). Tracked hands have no A + B, so this is controllers only. On a PC it is the A and B
keys, held together a second: WASD and Q / E stop, and A does not strafe while B is down.
- the crew room shows up at door L1's spot, around L1's place at the table

Alone, without marks, each station's spot still lands where you placed the ghost.

Test: `online-marks.cdp.mjs`.

**Locked to Happitat (later the same day).** Without `?venue=home`, MR fits the cabin to Happitat's tape. Touch the red
tape and pull the trigger (this also sets the floor height), then touch or point at the blue tape. There is no ghost
and no host. The venue file is `src/venues/happitat.json`. The cabin lies along the court: its middle is 0.3 m toward
-z, clear of the electrical cabinet and the admin desk. It stays fixed for the whole crew: you walk to your door, and
the crew room shows at door L1's spot. Test: `offline-venue.cdp.mjs`.

**Hands, and boarding on the court (later the same day).** In MR each controller shows Order Up!'s glove
(`src/controller-hands.js`, `assets/hands/glove.fbx`), with its fingers curling from the trigger, the grip and the
thumb (test: `offline-gloves.cdp.mjs`). Lined up on tape, you board a step into the jet bridge (`BRIDGE_MOUTH`)
rather than at its end. The LowPoly plan of Happitat showed the end 4 m off the court: from the table it was 8.4 m
to walk, more than the court is wide. Now it is 3.7 m. LowPoly scene: zc3gddtlas99 in project Cabin Crew.

## The headset guide (2026-11-19)

Woodshop's headset guide, copied in (`src/guide-mr.js`, `src/guide-steps.js`), in Fortal Airways' colours. In MR (and
`?guide=1` on a PC):

- **The next step.** An amber arrow bobs over the thing for my most pressing job (the top row of my board), with a ring
  on it and its words on a label above. In a 30 m cabin the glow alone could be ten rows behind me. A step with nothing
  in view to point at (the other area) shows its words low in front of me.
- **Toasts in front.** Every message that goes to the door boards also floats in front of me for a moment.
- **Results.** When I do a step: a green burst where I did it, a chime and a short buzz. A mistake: a red burst and a
  long buzz.

The galley prep steps (brew, pour the jug, load the drinks, heat and load the meals) had no object in `objectFor`, so
they never glowed either. Now they point at the front coffee maker, the jug, the drinks pack and the meal box.

Tests: `test/guide-steps.test.mjs` (every crew step of a whole bot flight points at something),
`offline-guide.cdp.mjs`. Not tried on a headset yet: the arrow's height over each thing and the label size are guesses.
