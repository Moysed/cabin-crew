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
| Briefing question card (crew room) | Pick it up off the table and hold it up in front of your eyes: your question opens. Let go and it is back on the table. | `answer` |
| Silent review card (by the jump seat) | Take it off its clip and read it in front of your eyes for 1.5 s. | `silent_review` |
| Door arming lever | Grip the knob and swing it over along its arc (it follows your hand). At the end of its travel the door is armed; swing it back down to disarm. Let go halfway and it falls back. | `arm_door` / `disarm_door` |
| Door handle | Grip it and lift: it swings up about one end. All the way up (your hand about 20 cm higher) opens the door (an armed door fires its slide). Let go and it drops back. | `open_door` |
| Cross-check | Look at the other door's lever or porthole for 1 s when it is yours to check (it glows). No button. | `crosscheck_door` |
| Reclined seat back, open tray, open bin door | Grip the part and push it along its own hinge (it moves as far as your hand takes it): upright, folded up, swung shut. 85% of the way counts. Let go before that and it goes back. | `fix_fault` |
| Closed window shade | Grip it and slide it up. | `fix_fault` |
| Bag in the aisle | Pick it up and let go of it up in a bin (above about 1.45 m, over the seats). Put down anywhere else and it is back in the aisle. | `fix_fault` |
| Laptop still out | Take it off the lap and put it down low (under the seat ahead, below 0.45 m). | `fix_fault` |
| Seat belt open (cabin check or turbulence) | Both hands: one end in each, bring your hands together (within 8 cm). | `fix_fault` / `fasten_belt` |
| Galley cart latch | Grip it and turn your wrist, like a key. About a quarter turn (70 degrees) locks the carts and it stays turned; a smaller turn springs back when you let go. | `secure_galley` |
| Lavatory door | Grip the handle on the door's middle and push in: the bi-fold door folds in as far as your hand goes and you can see the toilet, basin and mirror inside. 18 cm in counts as checked. Let go and it folds shut. | `check_lav` |
| Equipment check (pre-flight, your own rack) | Take each item off the rack and hold it up in front of your eyes (any side) for about a second. Let go and it is back on the rack. Only during the equipment check. | `check_item` |
| Fire extinguisher (battery fire) | Grip it off any rack. The trigger does nothing while the safety pin is in: close your other hand on the pin and pull it away (6 cm) and it comes out; open that hand and it drops. Aim the nozzle at the fire and squeeze the trigger: it sprays while you squeeze, and 1.5 s of spray on the fire puts it out. Spray that misses does nothing. | `extinguish` |
| Water bottle or ice bucket (galley) | Grip it, hold it over the device and tip it upside down: it pours while tipped, and 0.8 s over the device cools it. | `pour_water` / `use_ice` |
| Fire bag (R1's rack) | Grip it, carry it to the fire (that is the backup step) and bring it down over the device (within 25 cm): the device goes in and the bag stays there. | `fetch_backup`, `bag_device` |
| Drinks cart | Close a hand on a push handle (a bar at each end): the cart is yours. One hand does not move it; with both hands on the handle it goes where your hands push it (it stays in the aisle among the rows, and stops against the first row if it is not in the aisle yet). Let go with both hands: it is parked. | cart take / park |
| Brake pedal | A foot is not tracked, so reach down, close your hand on the pedal and press it down 3 cm. It comes back up when you let go (the room keeps the brake on). | `brake_cart` |
| A drink in a cup | Take the cup off the cart in one hand and a drink (water, juice, coffee) in the other; tip the drink over the cup and it fills (0.6 s). Bring the cup to the passenger (within 20 cm of them) and they take it: the cup is back on the cart, empty. An empty cup: the screen says to pour first. The cart must be near (1.5 m), as before. | `serve_water` / `serve_juice` / `serve_coffee` |
| Blanket, sick bag (rear locker) | Take it and bring it to the passenger whose call you answered: they take it. | `give_blanket` / `give_sickbag` |
| Boarding pass (seat mix-up) | Take it out of the passenger's hand and hold it up in front of your eyes for 0.8 s: it is read, and it is back in their hand. Let go before that and it goes back unread. | `check_boarding_pass` |
| Oversized bag (tagged) | Tag it with the trigger (as before). Then it is heavy: one hand on it does not lift it; both hands on it and it comes up between them. Carry it to the ground staff at the L1 door and open your hands there (within 50 cm of the hand-over spot). Put down anywhere else, or one arm let go, and it is back in the aisle. | `tag_bag`, `bag_to_door` |
| Safety demo props | Take each prop off the stand (it is life size in your hand), turn to the passengers and hold it up in front of you, about shoulder height or higher, for 1.5 s. Held low it does not count. Let go and it is back on its peg. The order is still the room's (belt, exits, mask, vest, card, devices). | `demo_*` |

Any tool let go is back where it came from (rack, galley, cart, locker) at once; putting it down somewhere is not there yet. Water from the cart cools the fire too (juice and coffee do not, here).

## Not yet

- Putting things down anywhere (a tool let go goes straight back to its rack, cart or locker).
- The belt demo is one hold, not fasten, tighten and release; the exits are shown by holding the card, not by pointing.
- Tagging the bag is still a trigger, not a tag tied on by hand.
- None of this has been tried on a headset: grip offsets, ear distance, twist axis, how high "held up" is, how near "to the passenger" is are all guesses to tune on a Quest.
