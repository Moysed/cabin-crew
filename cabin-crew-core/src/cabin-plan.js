// How long the cabin is. Most venues play the whole cabin (8 rows); a venue with no room for it plays a short one: the
// same front end (galley, doors 1), fewer seat rows, the same aft end (lavatories, doors 2, aft galley) moved up to the
// last row. Mond 2026-12-01: in Mond's room a parked car stands where door L1 falls, and the cabin can only move clear
// of it with 4 rows (web venue.json "cabin": { "plan": "short" }; the host's start message carries it to the server).
//   rows: seat rows (6 seats each)   exitRow: the overwing exit row   passengers: seats taken (the rest stay free)

export const CABIN_PLANS = Object.freeze({
  full: Object.freeze({ key: 'full', rows: 8, exitRow: 5, passengers: 30 }), // of 48 seats
  short: Object.freeze({ key: 'short', rows: 4, exitRow: 3, passengers: 18 }), // of 24 seats
});

/** The plan for a key ('full' | 'short'); anything else is the whole cabin. */
export const cabinPlan = (key) => CABIN_PLANS[key] ?? CABIN_PLANS.full;
