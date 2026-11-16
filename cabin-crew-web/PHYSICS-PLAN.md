# Physics props: a plan and what it would cost (not built)

Mond, 2026-11-16: "partial 4 or plan later because it might cost a lot of cpu, gpu". So this is a plan only.
Nothing here is in the game. Every number below is an **estimate**. None of it has been measured on a Quest 3.

## What we have now (cost: about zero)

Everything you touch moves along a fixed path: seat backs, tray tables, shades, bin doors, lav doors, oven doors,
drawers, lockers. Carried things (water, juice, the coffee jug, the drinks basket, the meal carrier, a meal) follow
the hand. When you let go they snap back, or onto the cart or into the oven. There is no gravity and no collision.
CPU cost is a few matrix updates per frame. No new draw calls.

## The options, cheapest first

| Tier | What it feels like | CPU per frame (Quest 3, estimate) | GPU / draws | Risk |
|------|--------------------|-----------------------------------|-------------|------|
| 0 (now) | Snap back / snap onto a target | ~0 | 0 | none |
| 1 fake drop | A cup you let go of falls, lands on the tray, seat, cart top or floor, and stays there. A short bounce, no tumbling. | < 0.1 ms (one ray down per falling item, against ~40 boxes) | 0 new (same meshes) | low |
| 2 real rigid bodies (Rapier WASM) | Cups, cans, meal trays, pillows and a dropped bag tumble, stack and can be knocked over. Asleep until touched. | 0.3 to 1 ms with up to ~20 awake bodies and ~60 static box colliders for the cabin. Spikes of 2 ms or more if many wake up at once. | +2 draws per loose prop (base + outline) unless instanced | medium |
| 3 everything is physics | Turbulence throws every loose item around | 3 to 8 ms in a spike; would drop frames at 90 Hz | as tier 2, many more props | high: do not do this |

At 90 Hz a frame is 11.1 ms, and the game already uses most of it for rendering (draws are up to about 150 at row 7,
right at the cap). So tier 2 has to come out of the CPU budget, and every loose prop has to be instanced or merged.

## Recommendation

1. **Tier 1 first.** It gives most of the "real" feel (put a cup down anywhere, drop a can on the floor and pick it up
   again) for almost nothing. Surfaces: tray tables (when down), seat cushions, the cart top, galley counters, the floor.
2. **Tier 2 later, and only for the drinks at the cart:** cups, cans, the meal tray. Load Rapier only in the cruise. Cap
   the awake bodies at 12. Put a body to sleep after 1 s at rest. Instance cups and cans (one draw call per kind).
3. **Turbulence stays an animation** (tier 3 is out). Loose items on the cart slide by a scripted amount if the cart
   is not braked. That's the lesson, and it's cheap.

## What tier 2 needs before it starts

- A headset fps baseline for the cabin as it is now (not measured yet). Use the Quest autopilot from Order Up!.
- Rapier adds about 1.5 MB of WASM to the download and about 100 to 200 ms of start-up when it first loads.
- Co-op: one player owns each awake body and sends its pose about 10 times a second; the others smooth it. A body
  nobody touches is asleep and sends nothing.
- A kill switch in the URL (`?physics=0`) and an in-headset switch, like Order Up!'s A/B switches.

## Not decided (Mond's call)

- Whether passengers' own items (phones, books, bags) should be physics props too. They would make the cabin feel
  alive, but they double the prop count.
- Whether a spilled drink should be a mess you have to clean (gameplay), or just a sound.
