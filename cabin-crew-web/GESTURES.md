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

## Next (in this order unless Mond says otherwise)

1. **Fire**: the extinguisher taken off the rack, the pin pulled with the other hand, aimed, the trigger squeezed (spray while aimed); water bottle tipped to pour; the fire bag held open by the device.
2. **Service**: drinks poured from the bottle into a cup, the cup handed into the passenger's hand; blanket and sick bag handed over the same way; the cart pushed with both hands on its handle, the brake pedal pressed down.
3. **Boarding**: the boarding pass taken from the passenger's hand and read; the big bag carried in both arms.
4. **Safety demo**: the life vest, the mask and the belt held up where the passengers can see.
