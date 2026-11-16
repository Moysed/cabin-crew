# Cabin Crew: the model set

Every model the greybox needs, so the cabin can be drawn with real shapes. Mond approved the look on 2026-11-13 from the first four models (`specs/seat.json`, `door.json`, `cart.json`, `extinguisher.json`): match them.

## How a model is made
- A LowPoly ModelSpec in `specs/<id>.json`, baked locally to `glb/<id>.glb`. Toolkit: `AI/Almondo-local/ψ/tools/lowpoly/` (`docs/SPEC.md` is the format).
- Bake: `node <toolkit>/bake.mjs specs/<id>.json glb/<id>.glb`. Preview: `bash <toolkit>/preview/render.sh specs/<id>.json ../.tmp/renders/<id>.png` (one at a time: it uses a fixed port).
- No `text` parts: the local baker cannot make them. Use shapes (arrows, crosses, bars) instead of letters.
- Nothing is uploaded anywhere. Everything stays in this folder.

## The look
- Clean hand-built shapes: boxes (with `taper`), 8 to 12 sided cylinders, `lathe` for round things, `tube` for rails and straps. `jitter: 0` everywhere.
- Flat colours, no textures. `colorVariance` 0.012 on big surfaces, 0 on small details and on anything coloured for meaning.
- Chunky and readable from 1 to 10 m: no detail thinner than 2 cm, exaggerate what the player must recognise.
- Budgets: a prop up to about 400 triangles, a big piece (galley, lavatory, door leaf) up to about 900, a person up to about 700.
- Palette (use these, or a shade of them):
  - Fortal Airways livery: navy `#2f5586` (dark `#24405f`, light `#33598c`), cream `#ece6d6`, coral `#e8674a`
  - Cabin shell: wall `#e9e4d8`, panel `#dcd6c8`, trim `#b9b2a2`, pack `#cfc9bb`
  - Metal: light `#c8ccd2`, mid `#8d939b`, aluminium `#c3c8ce`, dark `#3a3f47`, black `#2a2e36`
  - Meaning: red `#d9483b` (danger, armed, fire), green `#4fb86a` (safe, disarmed), amber `#f0b23a` (attention), exit green `#2f8f52`
  - Glass and water `#8fc3e8`, paper `#f4f1e8`, juice `#f29a3a`
  - Skin tones `#f0c9a4` `#d9a577` `#a9714b` `#6f4a33`; clothes: any calm mid-tone, never the three meaning colours

## Frames
- Metres, +Y up. A model stands on y = 0 with its footprint centred on x = z = 0, and its front faces +Z, unless the table says otherwise.
- A part that moves in the game is its own model, with the origin at its hinge or pivot.
- Held things carry a `grip`.

## The manifest
`manifest.json` lists every model for the game:
```json
{ "models": { "seat-base": { "file": "glb/seat-base.glb", "size": [0.52, 0.6, 0.5], "tris": 150, "origin": "floor centre", "sockets": { "back": [0, 0.4, -0.19] } } } }
```
`sockets` are named points in the model's own frame where another model attaches or where a hand acts.

## The list

Sizes are width (x), height (y), depth (z) in metres. "Cabin position" is where the game puts it; it is here so sizes fit, the model itself stays at its own origin.

### Split from the four approved models
| id | What | Notes |
|---|---|---|
| `seat-base` | legs, pan, cushion, front roll, armrests, belt | from `seat.json`; origin floor centre; socket `back` at the hinge [0, 0.40, -0.19] |
| `seat-back` | back, lumbar pad, bolsters, headrest, wings, cover, stripe, shell, pocket, safety card | origin at the hinge, so the game can recline it; drawn upright-leaning as in `seat.json`; socket `tray` at the tray's lower edge |
| `seat-tray` | the tray table and its latch | origin at its lower edge (the hinge), drawn stowed |
| `door-frame` | frame left, right, top, sill, exit sign and arrow | origin floor centre |
| `door-leaf` | slab, panels, stripe, porthole, lamp housing, handle mounts, arming plate and zones, lever pivot, slide pack, assist handle | origin at the floor on the hinge edge (x = -0.53), so it swings; sockets `lamp`, `lever`, `handle`, `window` |
| `door-lever` | lever arm and knob | origin at the pivot; drawn pointing down (the disarmed, green side) |
| `door-handle` | the bar and its red grip | origin at the bar centre |
| `cart-body` | the cart without the drinks, with both pedals | from `cart.json`; sockets `water`, `juice`, `coffee`, `brake` |
| `water-bottle`, `juice-carton`, `coffee-pot`, `cup` | the things on the cart | held: each with a `grip`, origin at its base |
| `extinguisher` | as approved | keep |

### The cabin shell (one module per seat row, 0.8 m long)
| id | Size | What |
|---|---|---|
| `wall-module` | 0.8 x 2.33 x 2.14 | one row of side wall and half the ceiling, shaped after an A320-family cabin (3.70 m wide, about 2.25 m in the aisle [verify]): a dado that slopes in toward the floor with an air-return grille, an armrest ledge, a rounded-rectangle window (about 26 x 35 cm) with a deep reveal, then the ceiling half arching from a cove lip above the bins (2.13 m) to the cabin middle (2.28 m), warm by the cove, cooler in the middle, a panel seam at each row. The inner face is at z = 0, the wall goes back to z = -0.16, the ceiling reaches z 1.98 (the middle is z 1.95) |
| `wall-module-exit` | same | the exit-row version: a type III overwing hatch outline (about 51 x 86 cm) in exit green with a red handle recess |
| `ceiling-end` | 3.92 x 0.42 x 0.03 | closes the arched ceiling where the seat rows end and the flat door-area ceiling begins |
| `exit-sign` | 0.25 x 0.12 x 0.05 | hanging EXIT sign, lit green face, white block letters readable from both sides |
| `window-shade` | 0.3 x 0.34 x 0.02 | the pull-down shade; origin at its top edge; drawn fully closed |
| `bin-module` | 0.8 x 0.4 x 0.8 | one row of overhead bin: body, underside with two reading lights and an air vent; open front (the door is separate); origin at the lower back edge centre (where it meets the wall) |
| `bin-door` | 0.78 x 0.36 x 0.04 | the bin door with a latch; origin at its top edge (the hinge); drawn closed |
| `call-light` | 0.06 | a small dome under the bin; the game recolours it |
| `seatbelt-sign` | 0.5 x 0.16 x 0.05 | hanging sign: a dark box, a belt-buckle pictogram made of shapes, two hanger rods; origin at the top of the rods |
| `floor-light` | 0.12 x 0.02 x 0.3 | one strip of the aisle path lighting |

### Stations and service areas
| id | Size | What |
|---|---|---|
| `galley` | 1.1 x 1.05 x 0.55 | the front galley counter seen from the cabin: two cart bays with doors (one is the drinks cart's bay), oven fronts, a drawer bank, a coffee maker and a sink on top, a red latch bar across the cart bays at y 0.85; sockets `latch`, `bay`, `water`, `ice` |
| `galley-upper` | 1.1 x 0.9 x 0.4 | overhead galley lockers that hang above the counter (bottom at y 1.35 in the cabin); origin at its bottom back edge centre |
| `galley-shell` | 1.1 x 1.3 x 0.56 | the galley without the parts a hand moves (oven doors, drawers, coffee jug), dark insides behind them; the game builds both galleys from this; sockets as `galley` plus `oven1`, `oven2`, `drawer1..3` (hinge / slide origins), `tap`, `tapKnob`, `brew` |
| `galley-oven-door` | 0.34 x 0.27 x 0.05 | one oven door, origin on its bottom hinge, turns on X (top out); socket `handle` |
| `galley-drawer` | 0.34 x 0.1 x 0.34 | one drawer: front, pull and the box behind with cups; slides out along +Z; socket `pull` |
| `galley-locker-door` | 0.34 x 0.37 x 0.04 | one overhead galley compartment door, origin on its left hinge half way up, turns on Y; socket `latch` |
| `galley-upper-shell` | 1.1 x 0.9 x 0.4 | the overhead galley lockers without their doors (dark insides) |
| `coffee-jug` | 0.11 x 0.12 x 0.12 | the coffee maker's glass jug, empty (the game draws the coffee) |
| `ice-bucket` | 0.18 | steel bucket with ice cubes and tongs; held |
| `lavatory` | 1.2 x 2.1 x 0.65 | the lavatory block seen from the cabin: a bifold door, a handle at x 0.3, y 1.0, an occupied/vacant slider above it, a small no-smoking pictogram made of shapes; sockets `handle`, `sign` |
| `rear-locker` | 0.5 x 0.6 x 0.3 | a small wall cabinet with two open pigeonholes for the blanket and the sick bags; sockets `blanket`, `sickbag` |
| `jump-seat` | 0.45 x 1.25 x 0.42 | a fold-down crew seat on a wall plate: seat pad at y 0.5, back pad, headrest, an X of harness straps with a round buckle; origin floor centre, back plate at z = -0.21 |
| `review-card` | 0.16 x 0.22 x 0.01 | a laminated card on a clip (the silent review); amber header bar, lines made of thin boxes |
| `handset-cradle` | 0.12 x 0.3 x 0.06 | wall plate with a hook and a small keypad |
| `handset` | 0.06 x 0.22 x 0.05 | the interphone handset; held; origin at its centre |
| `equipment-rack` | 0.6 x 1.7 x 0.22 | open wall rack: back plate, four shelves at y 0.55, 0.85, 1.15, 1.45 with retaining lips, a navy header bar; sockets `shelf1` to `shelf4` at each shelf's top centre |
| `status-tag-ok`, `status-tag-bad` | 0.1 x 0.06 x 0.01 | a green tick tag and a red cross tag made of shapes, to hang on a checked item |
| `demo-stand` | 0.6 x 1.7 x 0.08 | a slim board that stands at the head of the aisle with six small pegs in two columns (x -0.16 and 0.16) at y 1.45, 1.15, 0.85; sockets `peg1` to `peg6` |

### Emergency equipment (held, each with a `grip`, origin at its base)
| id | Size | What |
|---|---|---|
| `oxygen-bottle` | 0.1 x 0.42 x 0.1 | green cylinder, regulator, a coiled tube and a yellow mask cup |
| `first-aid-kit` | 0.3 x 0.22 x 0.1 | white case, a red cross made of two boxes, a handle |
| `megaphone` | 0.18 x 0.2 x 0.32 | cone horn, pistol grip, coral body |
| `smoke-hood` | 0.22 x 0.24 x 0.1 | an orange pouch with a pull tab and a hood pictogram made of shapes |
| `fire-bag` | 0.3 x 0.34 x 0.08 | a red fire-resistant bag with a fold-over flap and a flame pictogram made of shapes |
| `aed` | 0.3 x 0.26 x 0.1 | a case in exit green with a heart-and-bolt pictogram made of shapes, a handle |
| `torch` | 0.05 x 0.2 x 0.05 | a chunky hand torch, amber lens |
| `life-vests` | 0.32 x 0.2 x 0.22 | a stack of three folded amber vests in a pouch |
| `fire-kit` | 0.34 x 0.26 x 0.2 | an open-top box holding a second extinguisher top, fire gloves and the containment bag (what the helper fetches) |

### Safety demo props (held, origin at centre)
| id | What |
|---|---|
| `demo-belt` | a short length of belt with a big lift-flap buckle |
| `demo-exits` | an exit-green card with a white arrow |
| `demo-mask` | amber mask cup, clear bag, elastic strap and tube |
| `demo-vest` | an amber life vest shown open, with a red pull toggle and a mouth tube |
| `demo-card` | a folded safety card with pictogram blocks |
| `demo-devices` | a phone with an aeroplane pictogram made of shapes on the screen |

### People (static figures, one mesh each, no bones)
House proportions: big head (about 0.22 m wide), thick limbs, simple face (two dark eyes, no mouth). Faces +Z.
| id | Size | What |
|---|---|---|
| `passenger-seated-a`, `-b`, `-c`, `-d` | 0.42 x 1.3 x 0.6 | an adult sitting in the seat: hips at y 0.44, thighs forward, lower legs down, hands on the lap. Four looks: different hair shape and colour, skin tone and clothes colour. The origin is the seat's floor centre, so it drops straight into a seat |
| `passenger-child-seated` | smaller | a child sitting (for the exit row): head at about y 0.95 |
| `passenger-standing-a`, `-b` | 0.45 x 1.7 x 0.3 | an adult standing in the aisle, one arm bent forward holding nothing (the boarding pass is separate) |
| `ground-staff` | 0.45 x 1.75 x 0.3 | standing, amber hi-vis vest with two grey reflective bands, ear defenders, one arm raised in a thumbs-up |

### Passenger trouble
| id | Size | What |
|---|---|---|
| `boarding-pass` | 0.15 x 0.09 x 0.01 | a paper card: navy header band, a coral tear-off stub, bars for the printed lines; origin at centre |
| `big-bag` | 0.42 x 0.56 x 0.3 | a hard-shell suitcase too big for the bin: ribs, two wheels, a telescopic handle, corner bumpers; with a `grip` on the handle |
| `bag-tag` | 0.06 x 0.14 x 0.01 | a looped paper tag in amber with a bar code made of bars |
| `blanket` | 0.3 x 0.08 x 0.22 | folded, navy with a coral edge band; held |
| `sick-bag` | 0.12 x 0.2 x 0.06 | a white paper bag with a folded top and a small coral band; held |
| `belt-open` | 0.3 x 0.1 x 0.1 | two loose belt ends with the buckle hanging open, to show an unfastened belt on a passenger's lap |
| `laptop` | 0.3 x 0.2 x 0.22 | open laptop, screen lit pale blue |
| `aisle-bag` | 0.36 x 0.26 x 0.2 | a soft cabin bag left in the aisle |
| `fire-device` | 0.14 x 0.02 x 0.07 | a phone or power bank, scorched at one corner; held (it must be possible to pick it up) |
| `containment-bag` | 0.3 x 0.2 x 0.25 | the fire bag standing closed and full, flap sealed |
| `slide` | 1.0 x 1.7 x 3.2 | the inflated escape slide: two fat side tubes and a floor between them, sloping from the door sill (origin: the sill, top centre) down and out along -Z to the ground; grey with amber stripes |
