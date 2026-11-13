// A crew that always does the right thing. Used by tests now, and later as the brain
// of the helper crew that fill empty stations.

const GROUND = { id: 'ground', role: 'ground', station: null };

/** Who should do this step, following the same rules the engine checks. */
export function pickActor(hint, crew) {
  const by = hint.by;
  if (by === 'ground') return GROUND;
  if (by === 'owner') return crew.find((c) => c.station === hint.owner) ?? null;
  if (by === 'self') return crew.find((c) => c.id === hint.target) ?? null;
  if (typeof by === 'object') return crew.find((c) => !hint.not.includes(c.id)) ?? null;
  if (by !== 'any') return crew.find((c) => c.role === by) ?? null;
  return crew.find((c) => !hint.taken.includes(c.id)) ?? crew[0];
}

/** Do everything that can be done at this moment. Returns the number of actions taken. */
export function doAvailable(flight, { skip = () => false } = {}) {
  let done = 0;
  const tried = new Set(); // a step that did not go through is left for the next tick
  for (let guard = 0; guard < 500; guard++) {
    const hint = flight.hints().find((h) => !h.unwise && !skip(h) && !tried.has(`${h.run}/${h.key}`));
    if (!hint) break;
    tried.add(`${hint.run}/${hint.key}`);
    const actor = pickActor(hint, flight.crew);
    if (!actor) continue;
    const r = flight.act({ id: hint.action, target: hint.target ?? undefined, actor });
    if (r.kind === 'step') done += 1;
  }
  return done;
}

/** Play a whole flight, one second at a time. "each" runs every second before the crew act. */
export function playFlight(flight, { perfect = true, each = () => {} } = {}) {
  const log = [];
  log.push(...flight.start(0));
  for (let t = 1; !flight.ended && t < 100000; t++) {
    log.push(...flight.tick(t));
    each(flight, t, log);
    if (perfect && !flight.ended) doAvailable(flight);
  }
  return log;
}
