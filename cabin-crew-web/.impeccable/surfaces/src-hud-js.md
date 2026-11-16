---
version: 1
slug: "src-hud-js"
primary_target: "src/hud.js"
related_targets: ["src/hud-mr.js","src/cabin/crew-room.js","index.html"]
---

Scope: every UI of Cabin Crew: Turbulence (PC HTML HUD in index.html + src/hud.js; headset panels in src/hud-mr.js; in-world canvas screens and cards in src/cabin/crew-room.js). Mode: Operate.
Audience and job: one to four players at the Fortal venue, mostly in a Quest 3 headset with both hands busy; they glance to learn what is theirs to do now, what is on a clock, what the Captain said, and at the end who did what and why each rule exists.
Constraints: Thai first, English second; no commas in Thai UI text, never the middle dot; no runtime web fonts or services; keep element ids and data attributes the browser tests read; Quest draw-call budget.
Research: airline digital brands (deep navy structure + one recognition accent; BA's BAgel one accessible system from kiosks to crew apps), airport wayfinding (Schiphol / Mijksenaar: black on yellow only for time-critical flight information, humanist sans, alphanumeric codes), safety cards (schematic pictograms, one line weight), Airbus FAP (plain function tiles).

## Direction contract

THESIS: The crew's HUD is Fortal Airways' own departure board. Every job is a board row with a code, a verb and a time; only what is on a clock turns black-on-amber like a gate sign. It refuses the stock dark-glass game HUD of rounded cards and toasts.

OWN-WORLD: Navy board ground (#14233f family) with cream ink (#f3ead7), coral (#e8674a) as Fortal Airways' brand stripe and mark only, signal amber (#ffbf2e) with near-black ink for anything timed, red only for critical, green only for done. Square-shouldered rows with hairline cream rules, 2 px radius at most; humanist system sans (Segoe UI / Roboto / Leelawadee UI / Noto Sans Thai), uppercase tracked codes, tabular figures; line pictograms (one 1.75 px stroke) per job kind from the safety-card language.

STORY: The player understands at a glance which rows are theirs, which one is about to be late (amber), and what the Captain says; trusts the board; does the top row; in the debrief sees each crew member's boarding-pass-shaped card and every rule's reason.

FIRST VIEWPORT: In flight: top-left board (360 px) headed by the Fortal Airways mark and FA number, route, phase and clock in one header strip; three to six job rows below; Captain's call as an amber PA strip; critical errors as a full-width red banner at top centre. Lobby: centred check-in board with one boarding pass per station and the Start control as the gate button.

FORM: Airport departure board (Mijksenaar-style wayfinding), first on my ordered list; seed key: none (concept-seed not run: it calls an external API, against the project's local-only rule).

Signature interaction: a phase change and a new job row flip in like split-flap characters (once, short, off under reduced motion).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
