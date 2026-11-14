// Who did what, for the debrief: one row per crew member, and one award each.
//
// A flight is scored as a team. This is the other half: the thing friends talk about when the
// headsets come off. Every real player gets exactly one award, and no two players get the same
// one (unless nothing else fits). The slips come first on purpose: the person who fired the
// slide is "Slide Tester" even if they also put out the fire. What else they earned is listed
// under "also", so the good work is still on the card.
//
// The room keeps a tally per station while the flight runs (session.js) and hands it to
// crewReport() at the end. Plain data in, plain data out.

const S = (en, th) => ({ en, th });
const sum = (acts, ids) => ids.reduce((n, id) => n + (acts[id] ?? 0), 0);
const SERVES = ['serve_water', 'serve_juice', 'serve_coffee'];
const VOICE = ['pa_arm_doors', 'pa_disarm_doors', 'pa_seatbelts', 'report_cabin_ready', 'report_captain_doors',
  'report_captain_secure', 'report_fire_out', 'report_door', 'report_secure', 'report_defect', 'call_flight_deck', 'call_for_help'];

/** A fresh tally for one station. */
export const blankTally = () => ({
  player: null, name: null, // the last real player who acted from this station
  did: 0, late: 0, slips: 0, // steps done, steps done after the deadline, mistakes
  acts: {}, rules: {}, // action id -> times done, broken rule id -> times
  talks: 0, found: 0, solved: 0, // passengers spoken to, hidden problems found, and solved
  helper: 0, // steps a helper crew member did from this station
  relayed: 0, kept: 0, // the Purser and the Captain's warning: things other players had ready before it began, or 1 when nobody had anything ready
});

// In order: the first award a player qualifies for (and nobody qualifies for more) is theirs.
// n: the number behind the award (0 = not earned). min: how much it takes. show: the number to print, when it
// is not n. only: never listed under "also" (it says what a player did not do, which the main award already tells).
export const AWARDS = [
  { id: 'slide', n: (c) => c.rules.slide_fired ?? 0, min: 1,
    title: S('Slide Tester', 'นักทดสอบสไลด์'),
    line: S('Opened a door that was still armed. The slide works.', 'เปิดประตูที่ยัง arm อยู่ สไลด์ใช้งานได้ดี') },
  { id: 'hot_coffee', n: (c) => c.rules.hot_drink ?? 0, min: 1,
    title: S('Hot Coffee Daredevil', 'สายกาแฟร้อน'),
    line: S('Hot coffee served in turbulence: {n}', 'เสิร์ฟกาแฟร้อนกลางหลุมอากาศ {n} แก้ว') },
  { id: 'hot_hands', n: (c) => c.rules.pickup_hot ?? 0, min: 1,
    title: S('Hot Hands', 'มือทนไฟ'),
    line: S('Picked up the burning device before it was cooled', 'หยิบอุปกรณ์ที่ไหม้ขึ้นมาตอนยังร้อนอยู่') },
  { id: 'ice', n: (c) => c.rules.ice ?? 0, min: 1,
    title: S('Ice Theory', 'ทฤษฎีน้ำแข็ง'),
    line: S('Tried ice on a battery fire', 'เอาน้ำแข็งไปสู้กับไฟแบตเตอรี่') },
  { id: 'mover', n: (c) => (c.rules.moved_right ?? 0) + (c.rules.moved_fit ?? 0), min: 1,
    title: S('Seat Shuffler', 'นักย้ายที่นั่ง'),
    line: S('Passengers moved who were sitting in the right place: {n}', 'ย้ายผู้โดยสารที่นั่งถูกที่อยู่แล้ว {n} คน') },
  { id: 'secret', n: (c) => c.kept, min: 1,
    title: S('Secret Keeper', 'เก็บความลับเก่ง'),
    line: S('The Captain warned of turbulence. The crew never heard.', 'กัปตันโทรมาเตือนเรื่องหลุมอากาศ แต่เรื่องไปไม่ถึงทีม') },
  { id: 'sightseer', n: (c) => (c.did + c.talks <= 2 ? 1 : 0), min: 1, show: (c) => c.did + c.talks, only: true,
    title: S('Passenger No. 31', 'ผู้โดยสารคนที่ 31'),
    line: S('Things done all flight: {n}', 'ทั้งเที่ยวบินทำไป {n} อย่าง') },
  { id: 'firefighter', n: (c) => c.acts.extinguish ?? 0, min: 1,
    title: S('Firefighter', 'นักดับเพลิง'),
    line: S('Knocked down the battery fire', 'ดับไฟแบตเตอรี่ด้วยมือตัวเอง') },
  { id: 'crier', n: (c) => c.relayed, min: 2,
    title: S('Town Crier', 'โทรโข่งประจำลำ'),
    line: S('Passed on the Captain\'s warning. Things the crew had ready before the first bump: {n}', 'ส่งต่อคำเตือนของกัปตัน ทีมเตรียมเสร็จ {n} อย่างก่อนเครื่องสั่น') },
  { id: 'heart', n: (c) => c.solved, min: 2,
    title: S('Passengers\' Favourite', 'ขวัญใจผู้โดยสาร'),
    line: S('Passengers helped before they had to ask: {n}', 'ช่วยผู้โดยสาร {n} คนก่อนที่เขาจะต้องกดเรียก') },
  { id: 'detective', n: (c) => c.found, min: 2,
    title: S('Cabin Detective', 'นักสืบประจำลำ'),
    line: S('Hidden problems found by asking: {n}', 'ถามจนเจอปัญหาที่ซ่อนอยู่ {n} เรื่อง') },
  { id: 'cart', n: (c) => sum(c.acts, SERVES), min: 4,
    title: S('Cart Captain', 'เจ้าของรถเข็น'),
    line: S('Drinks served: {n}', 'เสิร์ฟเครื่องดื่ม {n} แก้ว') },
  { id: 'eagle', n: (c) => c.acts.fix_fault ?? 0, min: 3,
    title: S('Eagle Eye', 'ตาเหยี่ยว'),
    line: S('Things put right in the cabin before take-off and landing: {n}', 'เก็บจุดที่ยังไม่เรียบร้อยในห้องโดยสาร {n} จุด') },
  { id: 'bell', n: (c) => c.acts.answer_call ?? 0, min: 2,
    title: S('Faster Than the Bell', 'ไวกว่าเสียงกริ่ง'),
    line: S('Call bells answered: {n}', 'ไปหาผู้โดยสารที่กดเรียก {n} ครั้ง') },
  { id: 'runner', n: (c) => c.acts.fetch_backup ?? 0, min: 1,
    title: S('Quick Feet', 'ขาไว'),
    line: S('Ran for the second extinguisher and the fire bag', 'วิ่งไปเอาถังสำรองกับถุงกักไฟ') },
  { id: 'voice', n: (c) => sum(c.acts, VOICE), min: 4,
    title: S('Voice of the Cabin', 'เสียงประจำลำ'),
    line: S('Calls and announcements made: {n}', 'ประกาศและรายงาน {n} ครั้ง') },
  { id: 'doors', n: (c) => c.acts.crosscheck_door ?? 0, min: 2,
    title: S('Door Partner', 'คู่หูเช็กประตู'),
    line: S('Doors cross-checked for a crewmate: {n}', 'cross-check ประตูให้เพื่อน {n} บาน') },
  { id: 'chatty', n: (c) => c.talks, min: 6,
    title: S('Small Talk Champion', 'แชมป์ชวนคุย'),
    line: S('Times they spoke to a passenger: {n}', 'คุยกับผู้โดยสาร {n} ครั้ง') },
  { id: 'late', n: (c) => c.late, min: 3,
    title: S('Fashionably Late', 'มาช้าแต่มานะ'),
    line: S('Steps done after the deadline: {n}', 'ทำช้ากว่าเวลา {n} อย่าง') },
  { id: 'book', n: (c) => (c.late === 0 && c.slips === 0 ? c.did : 0), min: 8,
    title: S('By the Book', 'เป๊ะตามคู่มือ'),
    line: S('Steps done: {n}. None late and none wrong.', 'ทำ {n} อย่าง ไม่ช้าและไม่พลาดเลย') },
];
const STEADY = { id: 'steady', title: S('Steady Hands', 'มือนิ่ง'), line: S('Steps done: {n}', 'ทำไป {n} อย่าง') };

const fill = (words, n) => Object.fromEntries(Object.entries(words).map(([l, s]) => [l, s.replaceAll('{n}', String(n))]));

/**
 * tallies: [{ station, ...tally }] in station order.
 * Returns { crew: [{ station, player, name, did, late, slips, cared, award: { id, title, line }, also: [title] }], helpers }.
 * crew: the real players only. cared: passengers they served, answered or helped. helpers: steps the helper crew did.
 */
export function crewReport(tallies) {
  const humans = tallies.filter((c) => c.player != null);
  const earned = new Map(humans.map((c) => [c.station, AWARDS.filter((a) => a.n(c) >= a.min)]));
  const given = new Map(); // station -> award
  for (const a of AWARDS) { // each award goes to the player with the most of it who has none yet
    let best = null;
    for (const c of humans) {
      if (given.has(c.station) || !earned.get(c.station).includes(a)) continue;
      if (!best || a.n(c) > a.n(best)) best = c;
    }
    if (best) given.set(best.station, a);
  }
  const crew = humans.map((c) => {
    const a = given.get(c.station) ?? STEADY;
    const n = a === STEADY ? c.did : (a.show ?? a.n)(c);
    return {
      station: c.station,
      player: c.player,
      name: c.name,
      did: c.did,
      late: c.late,
      slips: c.slips,
      cared: sum(c.acts, [...SERVES, 'answer_call', 'give_blanket', 'give_sickbag']) + c.solved,
      award: { id: a.id, title: a.title, line: fill(a.line, n) },
      also: earned.get(c.station).filter((x) => x !== a && !x.only).slice(0, 2).map((x) => x.title),
    };
  });
  return { crew, helpers: tallies.reduce((n, c) => n + c.helper, 0) };
}
