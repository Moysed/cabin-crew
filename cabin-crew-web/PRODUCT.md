# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Groups of one to four players at the Fortal venue (mainly the Fortal court, flexible enough for a smaller room), playing cabin crew of one flight together. Most play in mixed reality on Meta Quest 3 with controllers; the same game runs on a PC browser (mouse and keyboard) for development, tests and spectating. Thai first, English second.

## Product Purpose
Cabin Crew: Turbulence is a co-op WebXR simulation of a cabin crew's flight, where real crew procedure is the game: the briefing, arming doors and cross-checks, the safety demo, the cabin secure, the drinks and meal service made from scratch in the galley, call bells, a battery fire, turbulence, landing and disarming. Every object in the cabin is used by hand. Success is a flight the crew flew safely and well together, explained in a debrief that says what went wrong and the real reason for each rule.

## Positioning
The rules are real crew procedure with the reasons attached, and the players do every job themselves (there is no AI crew): you learn why a door is cross-checked by having one fire its slide.

## Operating Context
A flight runs about 15 minutes through phases (crew room briefing, preflight, boarding, doors, demo, take-off, cruise, landing, debrief). The UI is read in glances while both hands are busy: a checklist of what is mine to do now, warnings with a clock, the Captain's calls, alerts for critical errors, a handset menu for PA and interphone calls, then a debrief with awards per player. In the headset the UI lives on panels in the world; on the PC it is an HTML overlay.

## Capabilities and Constraints
- three.js + Vite; PC HUD in HTML/CSS (`index.html`, `src/hud.js`), headset HUD and in-world screens drawn on canvas textures (`src/hud-mr.js`, `src/cabin/crew-room.js`).
- Must stay light on Quest 3 (draw calls already near the cap); no external fonts or services at runtime beyond what ships with the app.
- All text in Thai and English (`src/i18n.js`); Thai UI text uses no commas and never the middle dot.
- Browser tests read HUD text and element ids (`#flight`, `#lobby`, `#debrief`, `#calls`, `#alarm`, `.todo li`, `[data-do=start]`, `[data-call=...]`): keep them working.

## Brand Commitments
- The airline is **Fortal Airways** (renamed from "Fortal Air", 2026-11-16), a made-up airline: no real airline names, logos or branding.
- Brand colours come from the cabin livery Mond approved: navy, cream and coral; red, green and amber are kept for meaning only (danger, done, warning).

## Evidence on Hand
Real procedure text with reasons in `cabin-crew-core/src/procedures/*.js` (marked [verify] where airlines differ). No real airline assets, photos or testimonials; none may be invented.

## Product Principles
1. What is mine to do now comes first, in one glance.
2. Danger is loud, everything else stays calm.
3. Every rule carries its real reason, in the debrief if not before.
4. The crew is a team: the UI shows who did what without ranking people down.

## Accessibility & Inclusion
Readable at a glance in a headset (large type, high contrast); colour never carries meaning alone (danger also has words and shape); reduced-motion respected on the PC.
