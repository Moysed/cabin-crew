// One flight from briefing to debrief.
//
// The flight walks through its phases on a clock, opens each procedure when its moment
// comes, passes crew actions to the open procedures, and adds up the result.
// Same seed, same flight: the equipment defects, cabin faults and event times come from
// a seeded random generator, so a test (or a replay) sees exactly what the players saw.

import { ProcedureRun } from './procedure.js';
import { cabinPlan } from './cabin-plan.js';
import {
  equipmentCheck, armDoors, safetyDemo, cabinSecure, FAULT_KINDS, seated, batteryFire, disarmDoors,
  exitRowBriefing, seatMixup, giantBag, cartService, callBell, DRINKS, NEEDS, turbulenceLight, TURBULENCE_WARNING,
  crewBriefing, SAFETY_QUESTIONS, FIRST_AID_QUESTIONS, captainBrief, ROUTES,
} from './procedures/index.js';

// The Captain calls the Purser this long before turbulence (flight seconds). See the "warn" entry in makePlan.
export const TURBULENCE_WARN = 30;

export const PHASES = [
  { id: 'briefing', s: 60, title: { en: 'Briefing', th: 'บรีฟ' } },
  { id: 'preflight', s: 120, title: { en: 'Pre-flight checks', th: 'เช็กก่อนบิน' } },
  { id: 'boarding', s: 180, title: { en: 'Boarding', th: 'รับผู้โดยสาร' } },
  { id: 'doors', s: 120, title: { en: 'Doors and demo', th: 'ประตูและสาธิต' } },
  { id: 'takeoff', s: 30, title: { en: 'Take-off', th: 'ขึ้นบิน' } },
  { id: 'cruise', s: 300, title: { en: 'Cruise', th: 'Cruise' } },
  { id: 'landing', s: 150, title: { en: 'Landing', th: 'ลงจอด' } },
  { id: 'debrief', s: 60, title: { en: 'Debrief', th: 'สรุปหลังบิน' } },
];

export const DEFAULT_CREW = [
  { id: 'c1', role: 'purser', station: 'L1', name: { en: 'Purser', th: 'Purser' } },
  { id: 'c2', role: 'fa', station: 'R1', name: { en: 'Crew R1', th: 'ลูกเรือ R1' } },
  { id: 'c3', role: 'fa', station: 'L2', name: { en: 'Crew L2', th: 'ลูกเรือ L2' } },
  { id: 'c4', role: 'fa', station: 'R2', name: { en: 'Crew R2', th: 'ลูกเรือ R2' } },
];

const EQUIPMENT = {
  extinguisher: { en: 'fire extinguisher', th: 'ถังดับเพลิง' },
  oxygen: { en: 'portable oxygen bottle', th: 'ถังออกซิเจนพกพา' },
  first_aid: { en: 'first aid kit', th: 'ชุดปฐมพยาบาล' },
  megaphone: { en: 'megaphone', th: 'โทรโข่ง' },
  smoke_hood: { en: 'smoke hood', th: 'หน้ากากกันควัน' },
  fire_bag: { en: 'battery containment bag', th: 'ถุงกักไฟแบตเตอรี่' },
  aed: { en: 'AED', th: 'AED' },
  torch: { en: 'torch', th: 'ไฟฉาย' },
  life_vests: { en: 'spare life vests', th: 'เสื้อชูชีพสำรอง' },
};
export const STATION_KIT = {
  L1: ['extinguisher', 'oxygen', 'first_aid', 'megaphone'],
  R1: ['extinguisher', 'oxygen', 'smoke_hood', 'fire_bag'],
  L2: ['extinguisher', 'oxygen', 'aed', 'torch'],
  R2: ['extinguisher', 'oxygen', 'smoke_hood', 'life_vests'],
};
const DEFECT_KINDS = ['missing', 'expired', 'seal_broken'];
// What can be wrong with each item at the pre-flight check (Mond 2026-12-01, realism review): a dated item can be
// out of date, a sealed one can have its seal broken, anything can be missing; a megaphone or a torch has no date or seal.
const ITEM_DEFECTS = {
  extinguisher: ['missing', 'expired', 'seal_broken'], oxygen: ['missing', 'expired', 'seal_broken'],
  first_aid: ['missing', 'expired', 'seal_broken'], smoke_hood: ['missing', 'expired', 'seal_broken'],
  life_vests: ['missing', 'expired', 'seal_broken'], fire_bag: ['missing', 'seal_broken'], aed: ['missing', 'expired'],
  megaphone: ['missing'], torch: ['missing'],
};
// The security search: each station's zone of the cabin (web cabin/search-spots.js puts them in the cabin).
// parts: every compartment in the zone, by the screens' part keys (web cabin/build-models.js); the zone is searched
// once each has been opened and looked into (Mond 2026-11-24: "open them one at a time", as a real search is).
const GALLEY_PARTS = (g) => [1, 2].map((i) => `oven:${g}:${i}`).concat([1, 2, 3].map((i) => `drawer:${g}:${i}`), [1, 2, 3, 4, 5, 6].map((i) => `locker:${g}:${i}`));
const BIN_PARTS = (r0, r1) => { const o = []; for (let r = r0; r <= r1; r++) o.push(`bin:${r}:-1`, `bin:${r}:1`); return o; };
// Seat pockets and under the seats, per block of three seats (row:side): not opened but LOOKED into, from close by
// (under a seat: crouched down). Mond 2026-11-25, MOY-42: a real search covers the pockets, under every seat and the
// lavatories, not only the bins and the galley.
const SEAT_PARTS = (r0, r1) => { const o = []; for (let r = r0; r <= r1; r++) for (const sd of [-1, 1]) o.push(`pocket:${r}:${sd}`, `under:${r}:${sd}`); return o; };
/** A search key that is looked at ('look' intent), not opened by hand ('part' intent). */
export const isLookKey = (key) => /^(pocket|under|lav):/.test(key);
/** The four search zones of a cabin plan (cabin-plan.js): the seat rows split in two halves (ids stay rows1 / rows5). */
export function searchZones(plan = cabinPlan()) {
  const h = plan.rows / 2, n = plan.rows;
  return {
    L1: { id: 'zone:fwd', parts: GALLEY_PARTS('F'), name: { en: 'forward galley: every oven, drawer and locker', th: 'ครัวหน้า: เตาอบ ลิ้นชัก ตู้ ทุกช่อง' } },
    R1: { id: 'zone:rows1', parts: [...BIN_PARTS(1, h), ...SEAT_PARTS(1, h)], name: { en: `rows 1-${h}: every overhead bin, seat pocket and under every seat`, th: `แถว 1-${h}: ช่องเหนือศีรษะ กระเป๋าหลังเบาะ และใต้เบาะทุกที่` } },
    L2: { id: 'zone:rows5', parts: [...BIN_PARTS(h + 1, n), ...SEAT_PARTS(h + 1, n)], name: { en: `rows ${h + 1}-${n}: every overhead bin, seat pocket and under every seat`, th: `แถว ${h + 1}-${n}: ช่องเหนือศีรษะ กระเป๋าหลังเบาะ และใต้เบาะทุกที่` } },
    R2: { id: 'zone:aft', parts: [...GALLEY_PARTS('A'), 'lav:D', 'lav:E'], name: { en: 'aft galley and both lavatories: every oven, drawer and locker, inside each lavatory', th: 'ครัวท้ายและห้องน้ำทั้งสอง: เตาอบ ลิ้นชัก ตู้ทุกช่อง และในห้องน้ำ' } },
  };
}
/** The whole cabin's zones (a short cabin's: searchZones(cabinPlan(world.cabin))). */
export const SEARCH_ZONES = searchZones();
const ZONES = { front: { en: 'Front', th: 'ด้านหน้า' }, rear: { en: 'Rear', th: 'ด้านหลัง' } };
const SEATS = 'ABCDEF';

// Small seeded random generator (mulberry32).
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function makeFaults(rand, count, plan = cabinPlan()) {
  const ROWS = plan.rows;
  const kinds = Object.keys(FAULT_KINDS);
  const faults = [];
  const labels = {};
  while (faults.length < count) {
    const kind = kinds[Math.floor(rand() * kinds.length)];
    const row = 1 + Math.floor(rand() * ROWS);
    const seat = kind === 'bin' ? `${row}` : `${row}${SEATS[Math.floor(rand() * SEATS.length)]}`;
    const id = `${kind}:${seat}`;
    if (labels[id]) continue;
    const fill = (words) => Object.fromEntries(Object.entries(words).map(([l, s]) => [l, s.replaceAll('{seat}', seat)]));
    labels[id] = { text: fill(FAULT_KINDS[kind].text), why: FAULT_KINDS[kind].why };
    faults.push({ id, kind, seat, row, zone: row <= ROWS / 2 ? 'front' : 'rear' });
  }
  return { faults, labels };
}

/**
 * Everything that is decided by the seed before the flight starts.
 * load: how many of the crew are real players (1 to 4). One player gets the troubles one at a time;
 * more players get them piled up (PEAK below).
 */
// The flight of the day and each crew member's safety question for the briefing. Its own random stream, so the
// rest of a seeded flight is exactly what it was before the briefing had content.
function makeStory(seed, stations, pax) {
  const rand = rng((seed ^ 0x5eed) >>> 0);
  const route = ROUTES[Math.floor(rand() * ROUTES.length)];
  const pool = SAFETY_QUESTIONS.map((q, i) => i);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const quiz = {};
  stations.forEach((st, k) => {
    const q = SAFETY_QUESTIONS[pool[k % pool.length]];
    const order = q.choices.map((c, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    quiz[st] = { id: q.id, q: q.q, choices: order.map((i) => q.choices[i]), right: order.indexOf(q.right) };
  });
  // (the cabin is a cut-down section, 8 or 4 rows, as a real crew training mock-up is: Mond 2026-12-01, realism review)
  const story = { airline: 'Fortal Airways', flight: `FA ${200 + Math.floor(rand() * 700)}`, aircraft: 'Airbus A320 cabin trainer', from: route.from, to: route.to, mins: route.mins, pax };
  // the first-aid question: its own stream after everything above, so the safety questions are what they were
  const r2 = rng((seed ^ 0xa1d) >>> 0);
  const pool2 = FIRST_AID_QUESTIONS.map((q, i) => i);
  for (let i = pool2.length - 1; i > 0; i--) { const j = Math.floor(r2() * (i + 1)); [pool2[i], pool2[j]] = [pool2[j], pool2[i]]; }
  const aid = {};
  stations.forEach((st, k) => {
    const q = FIRST_AID_QUESTIONS[pool2[k % pool2.length]];
    const order = q.choices.map((c, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r2() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    aid[st] = { id: q.id, q: q.q, choices: order.map((i) => q.choices[i]), right: order.indexOf(q.right) };
  });
  return { story, quiz, aid };
}

export function makeWorld(seed, crew = DEFAULT_CREW, load = 1, plan = cabinPlan()) {
  const rand = rng(seed), ROWS = plan.rows;
  const doors = crew.map((c) => c.station);
  const equipment = [];
  const ownerOf = {};
  const names = {};
  for (const station of doors) {
    for (const kind of STATION_KIT[station] ?? STATION_KIT.L1) {
      const id = `${station}:${kind}`;
      equipment.push(id);
      ownerOf[id] = station;
      names[id] = { en: `${station} ${EQUIPMENT[kind].en}`, th: `${EQUIPMENT[kind].th} ${station}` };
    }
  }
  const defects = [];
  while (defects.length < 2) {
    const item = equipment[Math.floor(rand() * equipment.length)];
    if (defects.some((d) => d.item === item)) continue;
    const kinds = ITEM_DEFECTS[item.split(':')[1]] ?? DEFECT_KINDS; // (the same draw as before, read against the item's own kinds)
    defects.push({ item, kind: kinds[Math.floor(rand() * kinds.length)] });
  }
  const crewNames = Object.fromEntries(crew.map((c) => [c.id, c.name ?? c.id]));
  const world = {
    cabin: plan.key, // (cabin-plan.js: how many rows)
    seed,
    doors,
    exitDoors: [doors[0]],
    equipment,
    ownerOf,
    equipmentNames: names,
    defects,
    crewNames,
    secureTakeoff: makeFaults(rand, 5, plan),
    secureLanding: makeFaults(rand, 5, plan),
    fire: {
      at: 60 + Math.floor(rand() * 140),
      seat: `${1 + Math.floor(rand() * ROWS)}${SEATS[Math.floor(rand() * SEATS.length)]}`,
      device: rand() < 0.5 ? 'power_bank' : 'phone',
    },
  };
  const people = makePassengers(rand, world.fire.at, load, plan);
  if (people.peak) world.fire.at = people.peak.at;
  onBoard(seed, world, people, plan);
  people.boardAt = boardingOrder(seed, people);
  const told = makeStory(seed, doors, people.passengers.length);
  // the Captain's turbulence warning at the briefing: where this flight's turbulence sits in the cruise (0..300 s),
  // put on the real flight's clock (climb about the first sixth, the cruise up to about four fifths)
  const turbMin = Math.max(5, Math.round(told.story.mins * (0.17 + 0.63 * (people.turbulence.at / 300)) / 5) * 5);
  // ...as a real forecast gives it (Mond 2026-11-24: "as it really is"). Most flights: the pilots' weather pack (SIGWX
  // chart, SIGMETs, reports from earlier flights) shows an area of turbulence on the route, so the Captain gives a
  // window, not a minute, and its middle is off by up to 10 minutes. Some flights: nothing on the forecast, and the
  // bumps are clear-air turbulence, which nobody sees coming: no window at the briefing, no call to the Purser before.
  const wx = rng((seed ^ 0x7b1d) >>> 0);
  const forecast = wx() < 0.7;
  const mid = turbMin + Math.round((wx() * 2 - 1) * 2) * 5;
  // (the window ends before the descent: about 15 minutes before landing the seat belt sign is on anyway)
  const last = told.story.mins - 15;
  told.story.turb = forecast ? { from: Math.min(Math.max(5, mid - 10), last - 10), to: Math.min(Math.max(15, mid + 10), last) } : null;
  people.turbulence.forecast = forecast;
  told.story.captain = captainBrief(told.story, told.story.turb);
  return { ...world, ...people, ...told };
}

/**
 * Put what happens to a passenger where a passenger sits (Mond 2026-12-01, realism review: the burning phone was on the
 * lap of an empty seat; 'seatbelt not fastened' at a seat nobody had). What was already on board stays where it was;
 * the rest moves to a passenger, from its own random stream (the flight's other draws are untouched).
 * The fire: a passenger with a neighbour (move_passengers moves them), not in the exit row, not in the seat mix-up or
 * the bag. The faults: a belt, a device or a bag only at a passenger's seat; a window shade only at a window (A, F).
 */
function onBoard(seed, world, people, plan) {
  const r = rng((seed ^ 0x0b0a4d) >>> 0);
  const sat = new Set(people.passengers), exit = String(plan.exitRow);
  const nb = (s) => { const i = SEATS.indexOf(s.slice(-1)); return `${parseInt(s, 10)}${SEATS[i % 3 === 2 ? i - 1 : i + 1]}`; };
  const other = new Set([people.mixup?.seat, people.mixup?.to, people.bag?.seat].filter(Boolean));
  const fireOk = (s) => sat.has(s) && sat.has(nb(s)) && String(parseInt(s, 10)) !== exit && !other.has(s);
  if (!fireOk(world.fire.seat)) {
    const ok = people.passengers.filter(fireOk), any = people.passengers.filter((s) => String(parseInt(s, 10)) !== exit && !other.has(s));
    const from = ok.length ? ok : any;
    if (from.length) world.fire.seat = from[Math.floor(r() * from.length)];
  }
  for (const set of [world.secureTakeoff, world.secureLanding]) {
    const used = new Set(set.faults.map((f) => f.id));
    set.faults = set.faults.map((f) => {
      let seat = f.seat;
      if (f.kind === 'shade' && !/[AF]$/.test(seat)) {
        const wins = [];
        for (let row = 1; row <= plan.rows; row++) for (const l of 'AF') wins.push(`${row}${l}`);
        const near = `${f.row}${'ABC'.includes(seat.slice(-1)) ? 'A' : 'F'}`, free = wins.filter((s) => !used.has(`shade:${s}`));
        seat = !used.has(`shade:${near}`) ? near : free[Math.floor(r() * free.length)] ?? seat;
      }
      if (['belt', 'device', 'bag'].includes(f.kind) && !sat.has(seat)) {
        const free = people.passengers.filter((s) => !used.has(`${f.kind}:${s}`));
        const zone = free.filter((s) => (parseInt(s, 10) <= plan.rows / 2) === (f.zone === 'front'));
        const from = zone.length ? zone : free;
        if (from.length) seat = from[Math.floor(r() * from.length)];
      }
      const id = `${f.kind}:${seat}`;
      if (id === f.id || used.has(id)) return f;
      used.delete(f.id); used.add(id);
      const lab = set.labels[f.id]; delete set.labels[f.id];
      const fill = (words) => Object.fromEntries(Object.entries(words).map(([l, s]) => [l, s.replaceAll('{seat}', seat)]));
      set.labels[id] = { text: fill(FAULT_KINDS[f.kind].text), why: lab.why };
      const row = parseInt(seat, 10);
      return { ...f, id, seat, row, zone: row <= plan.rows / 2 ? 'front' : 'rear' };
    });
  }
}

export const EXIT_ROW = cabinPlan().exitRow; // the overwing exits (the whole cabin's; a short cabin's: cabin-plan.js)

/**
 * Boarding, one passenger at a time through door L1: seconds into the boarding phase when each one steps in.
 * The exit row comes first (their briefing opens once they sit), then the passenger whose seat gets mixed up
 * (seated before the second one turns up with the same seat), then the rest by zones from the back, the way
 * airlines board a single aisle so nobody waits behind someone stowing a bag further forward.
 * Its own dice (from the seed), so the flight's other dice stay what they were.
 */
export const BOARD_GAP = 2.3;
// The exit row's unfit passengers. A child never travels alone (Mond 2026-11-24: "a child should sit with their
// parents"): the parent sits next to them, and is unfit too (whoever looks after a child will grab the child, not the
// exit: no airline seats them there). The two are moved together, to two free seats side by side.
// (No new dice here: every other part of the flight is drawn exactly as before.)
const sameSide = (a, b) => parseInt(a, 10) === parseInt(b, 10) && Math.abs(a.charCodeAt(a.length - 1) - b.charCodeAt(b.length - 1)) === 1
  && 'ABC'.includes(a.slice(-1)) === 'ABC'.includes(b.slice(-1));
function exitUnfit(seat, kind, exitSeats, free) {
  if (kind === 'child') {
    const AISLE = { A: 'B', B: 'C', C: 'B', D: 'E', E: 'D', F: 'E' }; // (the parent on the aisle side if they can)
    const nb = (s) => [`${parseInt(s, 10)}${AISLE[s.slice(-1)]}`, ...exitSeats].find((o) => o !== s && exitSeats.includes(o) && sameSide(s, o));
    const child = nb(seat) ? seat : exitSeats.find(nb);
    if (child) {
      const parent = nb(child), rest = free.slice(2);
      const pair = rest.map((s) => [s, rest.find((o) => sameSide(s, o))]).find(([, o]) => o) ?? [free[0], free[2]];
      return [{ seat: child, kind: 'child', to: pair[0], with: parent }, { seat: parent, kind: 'parent', to: pair[1], with: child }];
    }
    kind = 'injured'; // (no seat beside them in the row: rare; then it is someone else's problem)
  }
  return [{ seat, kind, to: free[0] }];
}

function boardingOrder(seed, people) {
  let x = (seed ^ 0x9e3779b9) >>> 0 || 1;
  const rand = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  const shuffled = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const first = [...people.exitRow.seats, people.mixup.seat];
  const rest = people.passengers.filter((s) => !first.includes(s));
  const zone = (s) => { const row = parseInt(s, 10); return row >= 6 ? 0 : row >= 3 ? 1 : 2; }; // back, middle, front
  const order = [...first, ...[0, 1, 2].flatMap((z) => shuffled(rest.filter((s) => zone(s) === z)))];
  return Object.fromEntries(order.map((s, i) => [s, +(i * BOARD_GAP).toFixed(1)]));
}

// The busy part of the cruise, by the number of real players. With one player the troubles come one at a
// time. With more they land on top of the fire, more with every player, so a team has to split up and
// choose what waits (the fire first, the call bell after).
// calls: extra call bells, seconds after the fire starts. turbulence: seconds after the fire starts, or
// null to keep it in the other half of the cruise.
export const PEAK = {
  2: { calls: [10], turbulence: null },
  3: { calls: [10, 50], turbulence: 32 },
  4: { calls: [8, 26, 55], turbulence: 22 },
};
const FIRE_LASTS = 90;

// Who is on board, and the passenger trouble of this flight: boarding, service, call bells, turbulence.
function makePassengers(rand, fireAt, load = 1, cab = cabinPlan()) {
  const { rows: ROWS, exitRow: EXIT_ROW, passengers: PASSENGERS } = cab;
  const all = [];
  for (let row = 1; row <= ROWS; row++) for (const s of SEATS) all.push(`${row}${s}`);
  const shuffled = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const windows = [`${EXIT_ROW}A`, `${EXIT_ROW}F`]; // the two seats by the overwing exits are always taken
  const taken = new Set([...windows, ...shuffled(all.filter((s) => !windows.includes(s))).slice(0, PASSENGERS - windows.length)]);
  const passengers = all.filter((s) => taken.has(s));
  const free = shuffled(all.filter((s) => !taken.has(s) && !s.startsWith(String(EXIT_ROW))));
  const pool = shuffled(passengers.filter((s) => !s.startsWith(String(EXIT_ROW))));
  // (a short cabin has fewer passengers than the flight has jobs for them: when the pool runs dry it starts over, so a
  // passenger may also order a drink or ring the bell. Never the seat mix-up's: that one is standing in the aisle.)
  const refill = () => shuffled(passengers.filter((s) => !s.startsWith(String(EXIT_ROW)) && s !== mixSeat));
  let mixSeat = null;
  const pick = (n) => { const out = pool.splice(0, n); while (out.length < n && cab.key !== 'full') { const more = refill(); if (!more.length) break; pool.push(...more); out.push(...pool.splice(0, n - out.length)); } return out; };
  const any = (arr) => arr[Math.floor(rand() * arr.length)];

  const exitSeats = passengers.filter((s) => s.startsWith(String(EXIT_ROW)));
  const unfitSeat = any(exitSeats);
  const unfitKind = any(['child', 'unwilling', 'injured']);
  mixSeat = pick(1)[0];
  const wrong = rand() < 0.5 ? `sit:${mixSeat}` : `stand:${mixSeat}`;
  const orders = pick(8).map((seat) => ({ seat, drink: any(Object.keys(DRINKS)) }));
  const calls = pick(2).map((seat, i) => ({ seat, need: any(Object.keys(NEEDS)), at: 25 + i * 110 + Math.floor(rand() * 60) }));
  const out = {
    passengers,
    exitRow: {
      seats: exitSeats,
      unfit: exitUnfit(unfitSeat, unfitKind, exitSeats, free),
    },
    mixup: { seat: mixSeat, wrong, to: free[1], at: 30 + Math.floor(rand() * 50) }, // (from 30: the first one has walked on and sat by then)
    bag: { seat: pick(1)[0], at: 85 + Math.floor(rand() * 35) },
    service: { orders, meals: orders.slice(0, 3).map((o) => o.seat) }, // (the first three orders also get a hot meal: no new dice, seeds stay)
    calls,
    // light turbulence comes in the half of the cruise the fire does not use
    turbulence: { at: fireAt < 130 ? 195 + Math.floor(rand() * 40) : 25 + Math.floor(rand() * 30), unbelted: pick(3) },
  };
  // (everything above is drawn the same way for every load, so a solo flight is the flight it always was)
  const plan = PEAK[Math.min(4, Math.floor(load))];
  if (plan) {
    const at = 70 + Math.floor(rand() * 80); // the fire sits in the middle of the cruise: room for the pile-up to end
    for (const [i, seat] of pick(plan.calls.length).entries()) {
      out.calls.push({ seat, need: any(Object.keys(NEEDS)), at: at + plan.calls[i] + Math.floor(rand() * 8), peak: true });
    }
    out.turbulence.at = plan.turbulence != null ? at + plan.turbulence + Math.floor(rand() * 10)
      : at < 110 ? 200 + Math.floor(rand() * 35) : 20 + Math.floor(rand() * 25);
    out.peak = { at, until: at + FIRE_LASTS, load: Math.min(4, Math.floor(load)) };
  }
  return out;
}

// When each procedure opens: seconds into its phase. "lasts" closes it early; otherwise it runs to the phase end.
// warn: the crew are told this many seconds before it opens, and may do its steps from then on (their clocks
//       still count from the opening). hold: it stays open for its whole time even when every step is done.
function makePlan(world, crew) {
  const crewIds = crew.map((c) => c.id), ZONES_ = searchZones(cabinPlan(world.cabin));
  const secureCtx = (set) => ({
    faults: set.faults.map((f) => f.id), zones: Object.keys(ZONES), labels: set.labels, names: ZONES,
  });
  const mix = world.mixup;
  const parties = [`sit:${mix.seat}`, `stand:${mix.seat}`];
  const drinkSeats = (drink) => world.service.orders.filter((o) => o.drink === drink).map((o) => o.seat);
  return [
    { key: 'crew_briefing', phase: 'briefing', at: 0, hold: true, def: crewBriefing, ctx: { crew: crewIds, names: world.crewNames } },
    {
      key: 'equipment_check', phase: 'preflight', at: 0, def: equipmentCheck,
      ctx: {
        equipment: world.equipment, defects: world.defects.map((d) => d.item),
        zones: crew.map((c) => ZONES_[c.station]?.id).filter(Boolean),
        crewBags: crew.filter((c) => c.station).map((c) => `${c.station}:crew_bag`), // (one each: "L1:crew_bag")
        ownerOf: {
          ...world.ownerOf, ...Object.fromEntries(crew.filter((c) => ZONES_[c.station]).map((c) => [ZONES_[c.station].id, c.station])),
          ...Object.fromEntries(crew.filter((c) => c.station).map((c) => [`${c.station}:crew_bag`, c.station])),
        },
        names: {
          ...world.equipmentNames, ...Object.fromEntries(Object.values(ZONES_).map((z) => [z.id, z.name])),
          ...Object.fromEntries(crew.filter((c) => c.station).map((c) => [`${c.station}:crew_bag`, { en: `door ${c.station}`, th: `ประตู ${c.station}` }])),
        },
      },
    },
    {
      key: 'exit_row', phase: 'boarding', at: 15, def: exitRowBriefing, // (once the exit row has walked on and sat down)
      ctx: {
        exitRow: world.exitRow.seats,
        unfit: world.exitRow.unfit.map((u) => u.seat),
        fit: world.exitRow.seats.filter((s) => !world.exitRow.unfit.some((u) => u.seat === s)),
      },
    },
    {
      key: 'seat_mixup', phase: 'boarding', at: mix.at, lasts: 90, def: seatMixup,
      ctx: {
        parties,
        wrong: [mix.wrong],
        right: parties.filter((p) => p !== mix.wrong),
        names: {
          [parties[0]]: { en: `the passenger sitting in ${mix.seat}`, th: `ผู้โดยสารที่นั่งอยู่ที่ ${mix.seat}` },
          [parties[1]]: { en: `the passenger standing at ${mix.seat}`, th: `ผู้โดยสารที่ยืนรออยู่ที่ ${mix.seat}` },
        },
      },
    },
    { key: 'giant_bag', phase: 'boarding', at: world.bag.at, def: giantBag, ctx: {} },
    {
      key: 'cart_service', phase: 'cruise', at: 10, lasts: 230, def: cartService,
      ctx: { waterSeats: drinkSeats('water'), juiceSeats: drinkSeats('juice'), coffeeSeats: drinkSeats('coffee'), mealSeats: world.service.meals },
    },
    ...world.calls.map((c, i) => ({
      key: `call_${i + 1}`, phase: 'cruise', at: c.at, lasts: 100, def: callBell(c.need), ctx: { seats: [c.seat] },
    })),
    {
      // (clear-air turbulence: no warning, the seat belt sign comes on as it starts)
      key: 'turbulence', phase: 'cruise', at: world.turbulence.at, lasts: 50, warn: world.turbulence.forecast === false ? null : TURBULENCE_WARN, hold: true,
      def: turbulenceLight, ctx: { unbelted: world.turbulence.unbelted },
    },
    { key: 'arm_doors', phase: 'doors', at: 0, def: armDoors, ctx: { doors: world.doors } },
    { key: 'safety_demo', phase: 'doors', at: 30, def: safetyDemo, ctx: {} },
    { key: 'secure_takeoff', phase: 'doors', at: 55, def: cabinSecure, ctx: secureCtx(world.secureTakeoff) },
    { key: 'seated_takeoff', phase: 'takeoff', at: 0, def: seated(20), ctx: { crew: crewIds, names: world.crewNames } },
    { key: 'battery_fire', phase: 'cruise', at: world.fire.at, lasts: FIRE_LASTS, def: batteryFire, ctx: { fire: world.fire } },
    { key: 'secure_landing', phase: 'landing', at: 0, lasts: 80, def: cabinSecure, ctx: secureCtx(world.secureLanding) },
    { key: 'seated_landing', phase: 'landing', at: 40, def: seated(40), ctx: { crew: crewIds, names: world.crewNames } },
    { key: 'disarm_doors', phase: 'landing', at: 95, def: disarmDoors, ctx: { doors: world.doors, exitDoors: world.exitDoors } },
  ];
}

export class Flight {
  constructor({ seed = 1, crew = DEFAULT_CREW, phases = PHASES, load = 1, cabin = 'full' } = {}) {
    this.seed = seed;
    this.crew = crew;
    this.phases = phases;
    this.load = load; // real players on board: decides how much lands at once (PEAK)
    this.world = makeWorld(seed, crew, load, cabinPlan(cabin));
    this.t = 0;
    this.started = false;
    this.ended = false;
    this.phaseIndex = -1;
    this.entries = [];
    this.criticals = [];
    this.cover = { away: new Set(), awayRoles: new Set(), awayIds: new Set(), present: new Set(crew.map((m) => m.id)) }; // the stations nobody plays (setAway)
  }

  start(t = 0) {
    this.started = true;
    this.t0 = t;
    this.t = t;
    let at = t;
    this.phaseStart = {};
    for (const p of this.phases) { this.phaseStart[p.id] = at; at += p.s; }
    this.endsAt = at;
    this.entries = makePlan(this.world, this.crew).map((e) => {
      const phase = this.phases.find((p) => p.id === e.phase);
      const opensAt = this.phaseStart[e.phase] + e.at;
      const phaseEnd = this.phaseStart[e.phase] + phase.s;
      const warnAt = e.warn ? Math.max(this.phaseStart[e.phase], opensAt - e.warn) : null; // (never before its own phase)
      return { ...e, opensAt, warnAt, closesAt: e.lasts ? Math.min(opensAt + e.lasts, phaseEnd) : phaseEnd, run: null, state: 'waiting' };
    });
    return this.tick(t);
  }

  get phase() {
    return this.phases[this.phaseIndex] ?? null;
  }

  #critical(violation, key, out) {
    if (this.criticals.some((c) => c.key === `${key}/${violation.key}`)) return;
    const c = { ...violation, key: `${key}/${violation.key}`, run: key };
    this.criticals.push(c);
    out.push({ type: 'critical', run: key, violation: c, t: violation.t });
  }

  #close(entry, t, out) {
    for (const v of entry.run.close(t)) if (v.critical) this.#critical(v, entry.key, out);
    entry.state = 'closed';
    out.push({ type: 'close', run: entry.key, t, complete: entry.run.complete });
  }

  /** Move the clock. Returns what happened, for the room to send to the players. */
  tick(t) {
    const out = [];
    if (!this.started || this.ended) return out;
    this.t = t;
    while (this.phaseIndex + 1 < this.phases.length && t >= this.phaseStart[this.phases[this.phaseIndex + 1].id]) {
      this.phaseIndex += 1;
      out.push({ type: 'phase', id: this.phase.id, t: this.phaseStart[this.phase.id] });
    }
    for (const e of this.entries) {
      // warned: the crew know it is coming. Its steps can be done, nothing is late yet, its "never" rules sleep.
      if (e.state === 'waiting' && e.warnAt != null && t >= e.warnAt && t < e.opensAt) {
        e.run = new ProcedureRun(e.def, { t0: e.opensAt, ctx: e.ctx, cover: this.cover });
        e.run.excuse();
        e.state = 'warned';
        e.warned = true;
        out.push({ type: 'warn', run: e.key, id: e.def.id, t: e.warnAt, opensAt: e.opensAt });
      }
      if ((e.state === 'waiting' || e.state === 'warned') && t >= e.opensAt) {
        if (!e.run) { e.run = new ProcedureRun(e.def, { t0: e.opensAt, ctx: e.ctx, cover: this.cover }); e.run.excuse(); }
        e.state = 'open';
        out.push({ type: 'open', run: e.key, id: e.def.id, t: e.opensAt });
      }
      if (e.state !== 'open') continue;
      for (const v of e.run.tick(t)) this.#critical(v, e.key, out);
      if (t >= e.closesAt) this.#close(e, e.closesAt, out);
    }
    if (t >= this.endsAt) {
      this.ended = true;
      out.push({ type: 'end', t: this.endsAt });
    }
    return out;
  }

  /**
   * The stations nobody plays (no helper crew: the players do every job). Their jobs are anyone's; their own
   * "self" steps (their briefing question, sitting down in their jump seat) are excused. Called at the start, and
   * again when a player leaves mid-flight.
   */
  setAway(stations) {
    const away = new Set(stations), c = this.cover;
    c.away.clear(); c.awayRoles.clear(); c.awayIds.clear(); c.present.clear();
    for (const m of this.crew) {
      if (!away.has(m.station)) { c.present.add(m.id); continue; }
      c.away.add(m.station); c.awayIds.add(m.id); if (m.role) c.awayRoles.add(m.role);
    }
    for (const e of this.entries) e.run?.excuse();
  }

  /** One thing a crew member did: { id, actor, target, t }. */
  act(action) {
    if (!this.started || this.ended) return { kind: 'none', events: [] };
    const a = { ...action, t: action.t ?? this.t };
    const events = [];
    const open = this.entries.filter((e) => e.state === 'open');
    // First: is it a mistake in ANY open procedure? Coffee is a service step, and a mistake in turbulence.
    for (const e of open) {
      const r = e.run.never(a);
      if (!r) continue;
      for (const v of e.run.violations) if (v.critical) this.#critical(v, e.key, events);
      return { ...r, run: e.key, events };
    }
    let repeat = null;
    for (const e of [...open, ...this.entries.filter((x) => x.state === 'warned')]) {
      const r = e.run.step(a);
      if (r.kind === 'none') continue;
      if (r.kind === 'repeat') { repeat ??= { ...r, run: e.key, events }; continue; }
      for (const v of e.run.violations) if (v.critical) this.#critical(v, e.key, events);
      if (e.run.complete && r.kind === 'step' && e.state === 'open' && !e.hold) this.#close(e, a.t, events);
      return { ...r, run: e.key, events, ...(e.state === 'warned' ? { ahead: true } : {}) };
    }
    return repeat ?? { kind: 'none', events };
  }

  /**
   * Steps that can be done right now, across every open procedure.
   * unwise: doing it now would be a mistake under another open procedure (helpers and bots leave those alone).
   * quiet: it has not begun yet, only the Purser has been told (a warned procedure). Helper crew wait for it to begin.
   */
  hints() {
    const open = this.entries.filter((e) => e.state === 'open');
    const live = this.entries.filter((e) => e.state === 'open' || e.state === 'warned');
    return live.flatMap((e) => e.run.available().map((h) => ({
      ...h,
      run: e.key,
      unwise: open.some((o) => o.run.wouldViolate({ id: h.action, target: h.target ?? undefined })),
      ...(e.state === 'warned' ? { quiet: true } : {}),
    })));
  }

  result() {
    const sums = {};
    for (const e of this.entries) {
      if (!e.run) continue;
      const rep = e.run.report();
      for (const [cat, s] of Object.entries(rep.scores)) {
        const sum = (sums[cat] ??= { got: 0, max: 0 });
        sum.max += s.max;
        sum.got += s.got - s.penalty * (s.max || 1);
      }
    }
    const scores = {};
    for (const [cat, s] of Object.entries(sums)) scores[cat] = s.max ? Math.max(0, Math.min(1, s.got / s.max)) : 1;
    const safety = scores.safety ?? 0;
    const failed = this.criticals.length > 0;
    const stars = failed ? 0 : safety >= 0.9 ? 3 : safety >= 0.75 ? 2 : safety >= 0.5 ? 1 : 0;
    return { grade: stars > 0 ? 'pass' : 'fail', stars, scores, criticals: this.criticals };
  }

  /**
   * The pile-up, for the debrief: what was open while the fire burned, and how much of it the crew did
   * in time. null on a flight with no pile-up (one player).
   */
  peak() {
    const fire = this.entries.find((e) => e.key === 'battery_fire');
    if (!this.world.peak || !fire?.run) return null;
    const runs = this.entries.filter((e) => e.run && e !== fire && e.key !== 'cart_service'
      && e.opensAt >= fire.opensAt && e.opensAt < fire.closesAt);
    if (!runs.length) return null;
    let total = 0, ok = 0;
    for (const e of [fire, ...runs]) {
      for (const s of e.run.report().steps) {
        if (s.status === 'open') continue; // an optional step nobody took
        total += 1;
        if (s.status === 'ok') ok += 1;
      }
    }
    return { runs: [fire, ...runs].map((e) => ({ key: e.key, id: e.def.id, title: e.def.title })), total, ok };
  }

  /**
   * The Captain's warning, for the debrief: how much of what it was about was done before it began, and by whom.
   * null when no warning was given (the clock was skipped past it).
   */
  warning() {
    const e = this.entries.find((x) => x.warned);
    if (!e?.run) return null;
    const steps = e.run.report().steps.filter((s) => s.status !== 'open');
    const ahead = steps.filter((s) => s.status !== 'missed' && s.t != null && s.t < e.opensAt);
    const lead = e.opensAt - e.warnAt;
    const fill = (words) => Object.fromEntries(Object.entries(words).map(([l, w]) => [l, w.replaceAll('{n}', String(lead))]));
    return {
      run: e.key, lead, total: steps.length, ahead: ahead.length, by: ahead.map((s) => s.by),
      // the row for a debrief when the warning went nowhere
      row: { key: `${e.key}/warning`, t: e.opensAt, procedure: e.def.title, what: fill(TURBULENCE_WARNING.what), status: 'missed', why: TURBULENCE_WARNING.why, critical: false, by: null },
    };
  }

  /**
   * What went wrong, in time order, with the real reason for each.
   * With a language the words are plain strings; without one each is { en, th }.
   * by: the crew member who did it (a step nobody did has none).
   */
  debrief(lang = null) {
    const out = [];
    const say = (words) => (lang ? (words ? words[lang] ?? words.en : '') : words ?? null);
    for (const e of this.entries) {
      if (!e.run) continue;
      const rep = e.run.report();
      for (const s of rep.steps) {
        if (s.status === 'ok' || s.status === 'open') continue;
        out.push({ key: `${e.key}/${s.key}`, t: s.t, procedure: say(rep.title), what: say(s.text), status: s.status, why: say(s.why), critical: false, by: s.by ?? null });
      }
      for (const v of rep.violations) {
        if (v.kind !== 'never') {
          const row = out.find((r) => r.key === `${e.key}/${v.key.replace(/^(early|late):/, '')}`);
          if (row) { row.critical ||= v.critical; continue; }
        }
        out.push({ key: `${e.key}/${v.key}`, t: v.t, procedure: say(rep.title), what: say(v.text), status: v.kind, why: say(v.why), critical: v.critical, by: v.by ?? null });
      }
    }
    return out.sort((a, b) => (a.t ?? 0) - (b.t ?? 0));
  }

  /** Plain data for the players' screens and for anyone who joins late. */
  snapshot() {
    return {
      seed: this.seed,
      load: this.load,
      t: this.t,
      phase: this.phase?.id ?? null,
      ended: this.ended,
      criticals: this.criticals.length,
      runs: this.entries.filter((e) => e.run).map((e) => ({
        key: e.key,
        id: e.def.id,
        state: e.state,
        steps: e.run.steps.map((s) => ({ key: s.key, status: s.status, flags: s.flags, by: s.by })),
      })),
    };
  }
}
