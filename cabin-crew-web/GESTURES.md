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

## Next (in this order unless Mond says otherwise)

1. **Doors**: the arming lever is pulled over by hand (it follows the hand along its arc, and it acts at the end of its travel); the door handle is lifted; the cross-check is looking at the other door's lever for a moment (no button).
2. **Seats and bins**: tray table pushed up, seat back pushed upright, window shade slid up, armrest pulled down, bin lid pushed shut, a seat belt buckle closed.
3. **Galley and lav**: cart latches turned, lav door pulled open.
4. **Fire**: the extinguisher taken off the rack, the pin pulled with the other hand, aimed, the trigger squeezed (spray while aimed); water bottle tipped to pour; the fire bag held open by the device.
5. **Service**: drinks poured from the bottle into a cup, the cup handed into the passenger's hand; blanket and sick bag handed over the same way; the cart pushed with both hands on its handle, the brake pedal pressed down.
6. **Boarding**: the boarding pass taken from the passenger's hand and read; the big bag carried in both arms.
7. **Safety demo**: the life vest, the mask and the belt held up where the passengers can see.
