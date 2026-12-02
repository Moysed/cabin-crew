# cabin-crew

Two co-op WebXR sim games on one shared kit. Quest 3, controllers, three.js, Fortal Game SDK.

- **Cabin Crew: Turbulence**: you are the cabin crew of one flight, and real crew procedure is the game.
- **Woodshop MR**: a carpenter sandbox with missions (not started).

Design docs (GDDs, crew roles and procedures, dev plan) live in `AI/Almondo-local/ψ/lab/xr-sims/`.

## Folders

| Folder | What | Check |
|---|---|---|
| `cabin-crew-core/` | Cabin Crew rules as plain JS: the procedure engine, the procedures as data, the flight clock, a bot crew. No 3D, no network. | `npm test` |

Still to come, in this order: the game app (`cabin-crew-web/`, from the Fortal SDK starter), the room code that runs the core on the server, then the shared kit pulled out once the second game needs it.

## How the rules core works

- `src/procedure.js`: checks what the crew did against a procedure. A procedure is data: steps, their order, who may do them, how fast, and what must never be done.
- `src/procedures/`: one file per real procedure, with English and Thai words and the real reason for every step.
- `src/flight.js`: one flight. Walks the phases on a clock, opens each procedure at its moment, adds up the score, writes the debrief. Same seed, same flight.
- `src/bot.js`: a crew that always does the right thing. Tests use it now; helper crew will use it later.

Rules for the data: Thai text has no commas and no middle dot (the tests check this).

Local only. Nothing is pushed or deployed without Mond's word.
