// UI words. Game words (steps, reasons, phase titles) already come from the room as { en, th };
// this file only holds the screen's own chrome. ?lang=th|en, default th.
// Thai rules for this project: no commas, and never the middle dot character.

export const lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'th';

/** Pick a { en, th } word set (or pass a plain string through). */
export function L(words) {
  if (words == null) return '';
  if (typeof words === 'string') return words;
  return words[lang] ?? words.en ?? '';
}

const WORDS = {
  title: { en: 'Cabin Crew', th: 'Cabin Crew' },
  lobby: { en: 'Crew room', th: 'ห้องลูกเรือ' },
  lobbyHelp: { en: 'Pick a station. Empty stations get helper crew.', th: 'เลือกประจำประตู ที่ว่างจะมีลูกเรือผู้ช่วยมาแทน' },
  helper: { en: 'helper crew', th: 'ลูกเรือผู้ช่วย' },
  you: { en: 'you', th: 'คุณ' },
  youCap: { en: 'You', th: 'คุณ' },
  take: { en: 'Take', th: 'เลือก' },
  ready: { en: 'Ready', th: 'พร้อม' },
  notReady: { en: 'Not ready', th: 'ยังไม่พร้อม' },
  start: { en: 'Start the flight', th: 'เริ่มเที่ยวบิน' },
  needPurser: { en: 'Someone must sit at L1 (Purser) to start.', th: 'ต้องมีคนนั่ง L1 (Purser) ก่อนเริ่ม' },
  mySeat: { en: 'You are', th: 'คุณคือ' },
  noSeat: { en: 'No station yet', th: 'ยังไม่ได้เลือกประตู' },
  left: { en: 'left', th: 'เหลือ' },
  s: { en: 's', th: 'วิ' },
  todo: { en: 'Your next steps', th: 'สิ่งที่ต้องทำต่อ' },
  nothing: { en: 'Nothing for you right now. Watch the cabin.', th: 'ตอนนี้ยังไม่มีงานของคุณ คอยดูห้องโดยสาร' },
  others: { en: 'other crew steps open', th: 'งานของลูกเรือคนอื่นที่ยังเปิดอยู่' },
  optional: { en: 'optional', th: 'ไม่บังคับ' },
  late: { en: 'late', th: 'ช้าแล้ว' },
  critical: { en: 'CRITICAL ERROR', th: 'ผิดพลาดร้ายแรง' },
  criticals: { en: 'critical errors', th: 'ข้อผิดพลาดร้ายแรง' },
  calls: { en: 'Handset', th: 'โทรศัพท์ภายใน' },
  callsNow: { en: 'Calls you can make now', th: 'สายที่โทรได้ตอนนี้' },
  callsOther: { en: 'Other calls (think first)', th: 'สายอื่น (คิดก่อนโทร)' },
  noCalls: { en: 'No calls to make right now.', th: 'ตอนนี้ยังไม่มีสายที่ต้องโทร' },
  close: { en: 'Close', th: 'ปิด' },
  debrief: { en: 'Debrief', th: 'สรุปหลังบิน' },
  pass: { en: 'Flight passed', th: 'ผ่าน' },
  fail: { en: 'Flight failed', th: 'ไม่ผ่าน' },
  safety: { en: 'Safety', th: 'ความปลอดภัย' },
  teamwork: { en: 'Teamwork', th: 'การทำงานเป็นทีม' },
  passengers: { en: 'Passengers', th: 'ผู้โดยสาร' },
  rows: { en: 'What went wrong and why', th: 'อะไรผิดพลาดและเพราะอะไร' },
  clean: { en: 'A clean flight. Nothing went wrong.', th: 'บินเรียบร้อย ไม่มีอะไรผิดพลาด' },
  again: { en: 'Back to the crew room', th: 'กลับห้องลูกเรือ' },
  missed: { en: 'missed', th: 'ไม่ได้ทำ' },
  early: { en: 'too early', th: 'เร็วเกินไป' },
  never: { en: 'mistake', th: 'ทำผิด' },
  status_late: { en: 'late', th: 'ช้า' },
  enterMr: { en: 'Enter MR', th: 'เข้า MR' },
  clickToPlay: { en: 'Click to look around. WASD to walk. Click on a thing to use it. Esc frees the mouse.', th: 'คลิกเพื่อมองรอบตัว WASD เพื่อเดิน คลิกที่ของเพื่อใช้ กด Esc เพื่อปล่อยเมาส์' },
  offline: { en: 'Offline room (this tab only)', th: 'ห้องออฟไลน์ (เฉพาะแท็บนี้)' },
  online: { en: 'Room', th: 'ห้อง' },
  netFail: { en: 'Could not reach the online room. Add ?offline=1 to the link to play alone in this tab.', th: 'ต่อห้องออนไลน์ไม่ได้ ใส่ ?offline=1 ต่อท้ายลิงก์เพื่อเล่นคนเดียวในแท็บนี้' },
  // replies to my own requests
  not_now: { en: 'Nothing to do with that right now', th: 'ตอนนี้ยังไม่ต้องทำสิ่งนี้' },
  rejected: { en: 'Too soon. Try again in a moment.', th: 'เร็วไป รอสักครู่แล้วลองใหม่' },
  repeat: { en: 'Already done', th: 'ทำไปแล้ว' },
  violation: { en: 'That was a mistake', th: 'นั่นคือความผิดพลาด' },
  stepOk: { en: 'Done', th: 'เรียบร้อย' },
  flag_early: { en: 'early', th: 'เร็วไป' },
  flag_late: { en: 'late', th: 'ช้าไป' },
  flag_wrong_crew: { en: 'not your job', th: 'ไม่ใช่หน้าที่ของคุณ' },
  flag_same_crew: { en: 'same person twice', th: 'คนเดิมทำซ้ำ' },
  taken: { en: 'That station is taken', th: 'มีคนนั่งแล้ว' },
  no_purser: { en: 'Needs a Purser at L1', th: 'ต้องมี Purser ที่ L1' },
  no_seat: { en: 'Take a station first', th: 'เลือกประตูก่อน' },
  too_fast: { en: 'Slow down', th: 'ช้าลงหน่อย' },
  notYourSeat: { en: 'That is not your jump seat', th: 'นั่นไม่ใช่ jump seat ของคุณ' },
  helperDoing: { en: 'is on it', th: 'กำลังทำ' },
  ground: { en: 'Ground staff', th: 'พนักงานภาคพื้น' },
  holding: { en: 'Holding', th: 'ถืออยู่' },
  hold_extinguisher: { en: 'extinguisher', th: 'ถังดับเพลิง' },
  hold_water: { en: 'water bottle', th: 'ขวดน้ำ' },
  hold_ice: { en: 'ice bucket', th: 'ถังน้ำแข็ง' },
  hold_kit: { en: 'fire kit', th: 'ชุดดับไฟ' },
  fire: { en: 'Burning device', th: 'อุปกรณ์ที่ไหม้' },
  passenger: { en: 'Passenger', th: 'ผู้โดยสาร' },
  fault: { en: 'Fix', th: 'แก้' },
  item: { en: 'Check', th: 'เช็ก' },
  pickup: { en: 'Pick up', th: 'หยิบ' },
  connecting: { en: 'Connecting to the room', th: 'กำลังต่อห้อง' },
  // object labels
  lever: { en: 'Arm lever', th: 'คันโยก arm' },
  window: { en: 'Indicator', th: 'ช่องแสดงสถานะ' },
  handle: { en: 'Door handle', th: 'มือจับประตู' },
  armed: { en: 'ARMED', th: 'ARMED' },
  disarmed: { en: 'DISARMED', th: 'DISARMED' },
  open: { en: 'OPEN', th: 'เปิดอยู่' },
  slide: { en: 'SLIDE FIRED', th: 'สไลด์พองแล้ว' },
  jumpseat: { en: 'Jump seat', th: 'Jump seat' },
  card: { en: 'Review card', th: 'การ์ดทบทวน' },
  handset: { en: 'Handset', th: 'โทรศัพท์' },
  galley: { en: 'Galley cart latch', th: 'ตัวล็อกรถเข็น' },
  lav: { en: 'Lavatory', th: 'ห้องน้ำ' },
  demo: { en: 'Safety demo', th: 'สาธิตความปลอดภัย' },
  rack: { en: 'Equipment', th: 'อุปกรณ์' },
  checked: { en: 'OK', th: 'OK' },
  seated: { en: 'seated', th: 'นั่งแล้ว' },
};

const DEMO = {
  belt: { en: 'Belt', th: 'เข็มขัด' },
  exits: { en: 'Exits', th: 'ทางออก' },
  mask: { en: 'Mask', th: 'หน้ากาก' },
  vest: { en: 'Vest', th: 'เสื้อชูชีพ' },
  card: { en: 'Card', th: 'การ์ด' },
  devices: { en: 'Devices', th: 'อุปกรณ์' },
};

const KIT = {
  extinguisher: { en: 'Extinguisher', th: 'ถังดับเพลิง' },
  oxygen: { en: 'Oxygen', th: 'ออกซิเจน' },
  first_aid: { en: 'First aid', th: 'ปฐมพยาบาล' },
  megaphone: { en: 'Megaphone', th: 'โทรโข่ง' },
  smoke_hood: { en: 'Smoke hood', th: 'หน้ากากควัน' },
  fire_bag: { en: 'Fire bag', th: 'ถุงกักไฟ' },
  aed: { en: 'AED', th: 'AED' },
  torch: { en: 'Torch', th: 'ไฟฉาย' },
  life_vests: { en: 'Life vests', th: 'เสื้อชูชีพ' },
};

const DEFECT = {
  missing: { en: 'MISSING', th: 'หาย' },
  expired: { en: 'EXPIRED', th: 'หมดอายุ' },
  seal_broken: { en: 'SEAL BROKEN', th: 'ซีลแตก' },
};

const ZONE = { front: { en: 'Front', th: 'ด้านหน้า' }, rear: { en: 'Rear', th: 'ด้านหลัง' } };

// Short button words for the handset calls ({t} = the target). The full step text shows under it on a PC.
const CALL = {
  pa_arm_doors: { en: 'PA: arm doors and cross-check', th: 'PA: arm ประตูและ cross-check' },
  pa_disarm_doors: { en: 'PA: disarm doors and cross-check', th: 'PA: disarm ประตูและ cross-check' },
  report_door: { en: 'Report: {t} armed and checked', th: 'รายงาน: {t} arm และเช็กแล้ว' },
  report_captain_doors: { en: 'Captain: doors armed', th: 'แจ้งกัปตัน: ประตู arm แล้ว' },
  report_cabin_ready: { en: 'Captain: cabin ready', th: 'แจ้งกัปตัน: ห้องโดยสารพร้อม' },
  report_captain_secure: { en: 'Captain: cabin secure', th: 'แจ้งกัปตัน: cabin secure' },
  report_fire_out: { en: 'Captain: fire out', th: 'แจ้งกัปตัน: ไฟดับแล้ว' },
  report_defect: { en: 'Purser: {t} problem', th: 'แจ้ง Purser: {t} มีปัญหา' },
  report_secure: { en: 'Purser: {t} cabin secure', th: 'แจ้ง Purser: {t} cabin secure' },
  call_for_help: { en: 'All crew: fire', th: 'เรียกลูกเรือ: ไฟไหม้' },
  call_flight_deck: { en: 'Flight deck: fire report', th: 'แจ้งห้องนักบิน: ไฟไหม้' },
};

export const t = (key) => L(WORDS[key]) || key;
export const demoName = (id) => L(DEMO[id]) || id;
export const kitName = (kind) => L(KIT[kind]) || kind;
export const defectName = (kind) => L(DEFECT[kind]) || kind;
export const zoneName = (id) => L(ZONE[id]) || id;

/** The name of a call target: a zone, an equipment item, or a door id as it is. */
export function targetName(target) {
  if (target == null) return '';
  if (ZONE[target]) return zoneName(target);
  const [station, kind] = String(target).split(':');
  if (kind && KIT[kind]) return `${station} ${kitName(kind)}`;
  return String(target);
}

export function callLabel(action, target) {
  const w = CALL[action];
  return w ? L(w).replaceAll('{t}', targetName(target)) : action;
}
