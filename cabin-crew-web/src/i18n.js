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
  loading: { en: 'Loading the cabin...', th: 'กำลังโหลดห้องโดยสาร' },
  lobby: { en: 'Crew room', th: 'ห้องลูกเรือ' },
  lobbyHelp: { en: 'Pick a station. Nobody does an empty station for you: everyone shares its jobs.', th: 'เลือกประจำประตู ไม่มีใครทำแทน งานของประตูที่ว่างเป็นของทุกคน' },
  helper: { en: 'empty', th: 'ว่าง' },
  // before the flight: the crew room at the gate (cabin/crew-room.js) and the walk to the aircraft
  lobbyStory: { en: 'You are cabin crew for Fortal Airways. The flight starts in the crew room at the gate: the Purser runs the briefing and then you all walk the jet bridge to the aircraft.', th: 'คุณคือลูกเรือของ Fortal Airways เที่ยวบินเริ่มที่ห้องลูกเรือหน้าเกต Purser จะบรีฟก่อน แล้วทุกคนเดินผ่านงวงช้างไปขึ้นเครื่อง' },
  roomTitle: { en: 'Crew room', th: 'ห้องลูกเรือ' },
  roomLobby: { en: 'Pick your station and start the flight', th: 'เลือกตำแหน่งของคุณแล้วเริ่มเที่ยวบิน' },
  roomPax: { en: '{n} passengers', th: 'ผู้โดยสาร {n} คน' },
  roomCrew: { en: 'Crew today', th: 'ลูกเรือวันนี้' },
  roomCaptain: { en: 'From the Captain', th: 'กัปตันแจ้ง' },
  roomCaptainNote: { en: 'Good weather for take-off', th: 'อากาศดีตอนขึ้นบิน' },
  roomCaptainNote2: { en: 'Some bumps likely in the cruise', th: 'ช่วงบินระดับอาจเจอหลุมอากาศ' },
  room_wait: { en: 'Purser: start the briefing at this screen', th: 'Purser: เริ่มบรีฟที่จอนี้' },
  room_quiz: { en: 'Answer the question on your card', th: 'ตอบคำถามบนการ์ดของตัวเอง' },
  room_ready: { en: 'All answered. Purser: take the crew to the aircraft', th: 'ตอบครบแล้ว Purser: พาลูกเรือไปที่เครื่อง' },
  room_go: { en: 'To the aircraft: walk the jet bridge to the aircraft door', th: 'ไปที่เครื่อง: เดินผ่านงวงช้างไปที่ประตูเครื่องบิน' },
  card_wait: { en: 'after the briefing starts', th: 'รอเริ่มบรีฟ' },
  card_ask: { en: 'your safety question', th: 'คำถามความปลอดภัยของคุณ' },
  card_done: { en: 'answered', th: 'ตอบแล้ว' },
  briefScreen: { en: 'Briefing screen', th: 'จอบรีฟ' },
  briefCard: { en: 'Question card', th: 'การ์ดคำถาม' },
  quizTitle: { en: 'Safety question', th: 'คำถามความปลอดภัย' },
  quizRight: { en: 'Right!', th: 'ถูกต้อง' },
  quizWrong: { en: 'Not quite. Read it again and try once more.', th: 'ยังไม่ใช่ ลองอ่านอีกรอบแล้วตอบใหม่' },
  notYourCard: { en: "That is another crew member's question", th: 'นั่นคำถามของลูกเรือคนอื่น' },
  waitBriefing: { en: 'Wait for the Purser to start the briefing', th: 'รอ Purser เริ่มบรีฟก่อน' },
  answeredAlready: { en: 'You have answered your question', th: 'คุณตอบคำถามแล้ว' },
  purserOnly: { en: 'The Purser runs the briefing', th: 'Purser เป็นคนนำบรีฟ' },
  notAllAnswered: { en: 'Not everyone has answered yet', th: 'ยังมีคนยังไม่ได้ตอบ' },
  goAircraft: { en: 'Purser: to the aircraft! Walk the jet bridge to the aircraft door', th: 'Purser: ไปที่เครื่องกันเลย เดินผ่านงวงช้างไปที่ประตูเครื่องบิน' },
  waitGo: { en: 'Not yet: the briefing comes first', th: 'ยังก่อน ต้องบรีฟให้เสร็จก่อน' },
  waitStart: { en: 'Start the flight first', th: 'เริ่มเที่ยวบินก่อน' },
  atStation: { en: 'Pre-flight checks: you are at your station', th: 'เช็กก่อนบิน: คุณมาถึงตำแหน่งของคุณแล้ว' },
  storyFlight: { en: '{flight}  {from} to {to}', th: '{flight}  {from} ไป {to}' },
  storyLine: { en: 'About {h} h {m} min  {n} passengers', th: 'ประมาณ {h} ชม. {m} นาที  ผู้โดยสาร {n} คน' },
  storyGo: { en: 'First the crew briefing: gather at the table in the crew room', th: 'เริ่มจากบรีฟลูกเรือ: มารวมกันที่โต๊ะในห้องลูกเรือ' },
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
  when: { en: 'Time', th: 'เวลา' },
  checkin: { en: 'Crew check-in', th: 'เช็กอินลูกเรือ' },
  airline: { en: 'Fortal Airways', th: 'Fortal Airways' },
  nothing: { en: 'Nothing for you right now. Watch the cabin.', th: 'ตอนนี้ยังไม่มีงานของคุณ คอยดูห้องโดยสาร' },
  others: { en: 'other crew steps open', th: 'งานของลูกเรือคนอื่นที่ยังเปิดอยู่' },
  optional: { en: 'optional', th: 'ไม่บังคับ' },
  captainCalls: { en: 'Captain on the interphone', th: 'กัปตันโทรมา' },
  captain_turbulence_soon: { en: 'Turbulence in about {n} s', th: 'อีกประมาณ {n} วินาทีจะเข้าหลุมอากาศ' },
  captainTell: { en: 'Only you heard this. Tell your crew: brake the cart and get the belts fastened.', th: 'มีแค่คุณที่ได้ยิน บอกทีมให้เบรกรถเข็นและดูเข็มขัดผู้โดยสาร' },
  quietTag: { en: 'get ready', th: 'เตรียมก่อน' },
  warningLine: { en: "Captain's warning: things ready before the first bump: {a} of {n}", th: 'คำเตือนจากกัปตัน: เตรียมเสร็จก่อนเครื่องสั่น {a} จาก {n} อย่าง' },
  late: { en: 'late', th: 'ช้าแล้ว' },
  critical: { en: 'CRITICAL ERROR', th: 'ผิดพลาดร้ายแรง' },
  criticals: { en: 'critical errors', th: 'ข้อผิดพลาดร้ายแรง' },
  calls: { en: 'Handset', th: 'โทรศัพท์ภายใน' },
  callsNow: { en: 'Calls you can make now', th: 'สายที่โทรได้ตอนนี้' },
  callsOther: { en: 'Other calls (think first)', th: 'สายอื่น (คิดก่อนโทร)' },
  noCalls: { en: 'No calls to make right now.', th: 'ตอนนี้ยังไม่มีสายที่ต้องโทร' },
  close: { en: 'Close', th: 'ปิด' },
  talk: { en: 'Talk to', th: 'คุยกับ' },
  talkTo: { en: 'Talk to the passenger in', th: 'คุยกับผู้โดยสารที่นั่ง' },
  // what I say to a passenger ({k} {q}: my own polite words, see CREW_VOICE). The words follow the moment:
  // boarding, the bumps, the landing, and what I already know about this passenger.
  q_greet: { en: "Hello! How's your flight so far?", th: 'สวัสดี{k} เดินทางเป็นยังไงบ้าง{q}' },
  q_greet_boarding: { en: 'Hello, welcome aboard! All settled in?', th: 'สวัสดี{k} ยินดีต้อนรับ{k} นั่งเรียบร้อยดีไหม{q}' },
  q_greet_landing: { en: "We'll be landing soon. How are you doing?", th: 'อีกสักครู่เครื่องจะลงแล้ว{k} เป็นยังไงบ้าง{q}' },
  q_greet_bumpy: { en: 'A few bumps right now. Are you all right?', th: 'ช่วงนี้เครื่องสั่นนิดหน่อยนะ{q} โอเคไหม{q}' },
  q_need: { en: 'Can I get you anything?', th: 'รับอะไรเพิ่มไหม{q}' },
  q_need_known: { en: "It's on its way. Anything else you need?", th: 'รอสักครู่นะ{q} รับอะไรเพิ่มอีกไหม{q}' },
  q_trip: { en: 'Travelling for work or for fun today?', th: 'วันนี้ไปเที่ยวหรือไปทำงาน{q}' },
  q_trip_more: { en: 'That sounds great. Tell me more!', th: 'ฟังดูดีจัง{k} แล้วยังไงต่อ{q}' },
  q_reassure: { en: "Nothing to worry about. Everything's normal.", th: 'ไม่ต้องกังวลนะ{q} ทุกอย่างปกติดี{k}' },
  q_reassure_bumpy: { en: "It's just some bumpy air. Keep your seatbelt fastened for me.", th: 'แค่อากาศแปรปรวนนิดหน่อย{k} คาดเข็มขัดไว้นะ{q}' },
  q_reassure_nervous: { en: "Those noises are normal: it's the wheels and the wings working. I'm right here if you need me.", th: 'เสียงพวกนี้ปกติ{k} เป็นเสียงล้อกับปีกทำงาน มีอะไรเรียกได้ตลอดนะ{q}' },
  q_reassure_connection: { en: "I'll let the ground staff know. Someone will point you the way when we land.", th: 'เดี๋ยวแจ้งพนักงานภาคพื้นให้นะ{q} ลงเครื่องแล้วจะมีคนบอกทางให้{k}' },
  q_give_water: { en: "Here's your water.", th: 'น้ำเปล่าได้แล้ว{k}' },
  q_give_juice: { en: "Here's your juice.", th: 'น้ำผลไม้ได้แล้ว{k}' },
  q_give_coffee: { en: "Here's your coffee.", th: 'กาแฟได้แล้ว{k}' },
  q_give_blanket: { en: "Here's a blanket for you.", th: 'ผ้าห่มได้แล้ว{k}' },
  q_give_sickbag: { en: "Here's a sick bag, just in case.", th: 'ถุงอาเจียน{k} เผื่อไว้ใกล้มือนะ{q}' },
  care: { en: 'Looking after passengers', th: 'การดูแลผู้โดยสาร' },
  debrief: { en: 'Debrief', th: 'สรุปหลังบิน' },
  pass: { en: 'Flight passed', th: 'ผ่าน' },
  fail: { en: 'Flight failed', th: 'ไม่ผ่าน' },
  safety: { en: 'Safety', th: 'ความปลอดภัย' },
  teamwork: { en: 'Teamwork', th: 'การทำงานเป็นทีม' },
  passengers: { en: 'Passengers', th: 'ผู้โดยสาร' },
  rows: { en: 'What went wrong and why', th: 'อะไรผิดพลาดและเพราะอะไร' },
  clean: { en: 'A clean flight. Nothing went wrong.', th: 'บินเรียบร้อย ไม่มีอะไรผิดพลาด' },
  crewTitle: { en: 'The crew of this flight', th: 'ลูกเรือเที่ยวบินนี้' },
  alsoLabel: { en: 'Also', th: 'และยังเป็น' },
  statDid: { en: 'Done', th: 'ทำ' },
  statLate: { en: 'Late', th: 'ช้า' },
  statSlips: { en: 'Slips', th: 'พลาด' },
  statCared: { en: 'Passengers looked after', th: 'ดูแลผู้โดยสาร' },
  helpersDid: { en: 'Steps the helper crew did for the team: {n}', th: 'ลูกเรือผู้ช่วยทำแทนไป {n} อย่าง' },
  peakTitle: { en: 'When it all came at once', th: 'ช่วงที่ทุกอย่างมาพร้อมกัน' },
  peakLine: { en: 'Done in time: {ok} of {n}', th: 'ทำทันเวลา {ok} จาก {n} อย่าง' },
  again: { en: 'Back to the crew room', th: 'กลับห้องลูกเรือ' },
  missed: { en: 'missed', th: 'ไม่ได้ทำ' },
  excused: { en: 'nobody at that station', th: 'ไม่มีคนประจำ' },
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
  // passengers
  hold_juice: { en: 'juice', th: 'น้ำผลไม้' },
  hold_coffee: { en: 'coffee', th: 'กาแฟ' },
  hold_meal: { en: 'hot meal', th: 'อาหารร้อน' },
  hold_blanket: { en: 'blanket', th: 'ผ้าห่ม' },
  hold_sickbag: { en: 'sick bag', th: 'ถุงอาเจียน' },
  hold_bag: { en: 'oversized bag', th: 'กระเป๋าใบใหญ่' },
  exit: { en: 'EXIT', th: 'ทางออก' },
  exitRow: { en: 'EXIT ROW', th: 'แถวทางออก' },
  exitOk: { en: 'Able and willing', th: 'เปิดทางออกได้' },
  unfit_child: { en: 'A child', th: 'เป็นเด็ก' },
  unfit_unwilling: { en: 'Not willing', th: 'ไม่ยินดี' },
  unfit_injured: { en: 'Injured', th: 'บาดเจ็บ' },
  wrongSeat: { en: 'Wrong seat', th: 'นั่งผิดที่' },
  rightSeat: { en: 'Right seat', th: 'ที่นั่งถูกต้อง' },
  upset: { en: 'Upset', th: 'ไม่พอใจ' },
  bagTwoHands: { en: 'This bag is heavy: carry it in both arms', th: 'กระเป๋าใบนี้หนัก ใช้สองมืออุ้ม' },
  cartTwoHands: { en: 'Both hands on the push handle to move the cart', th: 'จับที่ดันรถเข็นทั้งสองมือแล้วเข็น' },
  cupEmpty: { en: 'Pour their drink into the cup first', th: 'รินเครื่องดื่มใส่แก้วก่อน' },
  tagByHand: { en: 'Take a bag tag from the galley and hold it on the bag handle', th: 'หยิบป้ายกระเป๋าจากห้องครัว แล้วถือไว้ที่หูกระเป๋า' },
  pointExits: { en: 'Point them out with your hand: the doors at the front, over the wings, at the back, then the floor lights', th: 'ใช้มือชี้ให้ดู ประตูด้านหน้า เหนือปีก ด้านหลัง แล้วไฟที่พื้น' },
  pinFirst: { en: 'Pull the safety pin out first (with your other hand)', th: 'ดึงสลักนิรภัยออกก่อน ใช้อีกมือดึง' },
  cordPulled: { en: 'The handset cord is too short: it slipped out of your hand', th: 'สายโทรศัพท์ไม่ถึง หลุดมือแล้ว' },
  cartBusy: { en: 'Someone else has the cart', th: 'มีคนอื่นเข็นรถอยู่' },
  taken: { en: 'Someone else has it', th: 'มีคนอื่นใช้อยู่' },
  not_yours: { en: 'You are not pushing the cart', th: 'เราไม่ได้เข็นรถอยู่' },
  need_water: { en: 'Water please', th: 'ขอน้ำ' },
  need_blanket: { en: 'Blanket please', th: 'ขอผ้าห่ม' },
  need_sickbag: { en: 'Sick bag please', th: 'ขอถุงอาเจียน' },
  beltOpen: { en: 'Belt open', th: 'ไม่ได้รัดเข็มขัด' },
  seatbelt: { en: 'FASTEN SEATBELT', th: 'รัดเข็มขัดนิรภัย' },
  cartBay: { en: 'CART BAY', th: 'ช่องเก็บรถเข็น' },
  locker: { en: 'Locker', th: 'ตู้เก็บของ' },
  cart: { en: 'Drinks cart', th: 'รถเข็นเครื่องดื่ม' },
  brake: { en: 'Cart brake', th: 'เบรกรถเข็น' },
  bay: { en: 'Cart bay', th: 'ช่องเก็บรถเข็น' },
  bag: { en: 'Oversized bag', th: 'กระเป๋าใบใหญ่' },
  handover: { en: 'Ground staff (hand over the bag)', th: 'พนักงานภาคพื้น (ส่งกระเป๋า)' },
  pass: { en: 'Boarding pass', th: 'Boarding pass' },
  belt: { en: 'Seatbelt', th: 'เข็มขัดนิรภัย' },
  askFirst: { en: 'Ask them first', th: 'ถามผู้โดยสารก่อน' },
  wrongDrink: { en: 'That is not what they asked for', th: 'นั่นไม่ใช่สิ่งที่เขาขอ' },
  needDrink: { en: 'Take a drink from the cart first', th: 'หยิบเครื่องดื่มจากรถเข็นก่อน' },
  cartFar: { en: 'Bring the cart closer', th: 'เข็นรถเข็นมาใกล้กว่านี้' },
  needMeal: { en: 'Take a hot meal from the cart first', th: 'หยิบอาหารร้อนจากรถเข็นก่อน' },
  brewFirst: { en: 'Brew the coffee first', th: 'ชงกาแฟก่อน' },
  heating: { en: 'The meals are heating: keep the oven shut', th: 'อาหารกำลังอุ่น ปิดประตูเตาอบไว้' },
  needCart: { en: 'Bring the cart here first', th: 'เข็นรถเข็นมาที่นี่ก่อน' },
  needBag: { en: 'Carry the tagged bag here', th: 'ถือกระเป๋าที่ติดป้ายแล้วมาที่นี่' },
  bring_water: { en: 'They need water', th: 'ผู้โดยสารต้องการน้ำ' },
  bring_blanket: { en: 'They need a blanket (rear locker)', th: 'ผู้โดยสารต้องการผ้าห่ม (ตู้ด้านหลัง)' },
  bring_sickbag: { en: 'They need a sick bag (rear locker)', th: 'ผู้โดยสารต้องการถุงอาเจียน (ตู้ด้านหลัง)' },
  cartTaken: { en: 'Pushing the cart', th: 'กำลังเข็นรถเข็น' },
  cartParked: { en: 'Cart parked', th: 'จอดรถเข็นแล้ว' },
  runEnded: { en: 'ended unfinished', th: 'จบโดยยังไม่เสร็จ' },
};

const DRINK = {
  water: { en: 'Water', th: 'น้ำเปล่า' },
  juice: { en: 'Juice', th: 'น้ำผลไม้' },
  coffee: { en: 'Coffee', th: 'กาแฟ' },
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
  pa_seatbelts: { en: 'PA: fasten seatbelts', th: 'PA: รัดเข็มขัดนิรภัย' },
};

// My own polite words in Thai, in the lines I say to passengers. The crew in this game are drawn as women, so the
// default is the women's set; ?crew=m gives the men's.
const CREW_VOICE = new URLSearchParams(location.search).get('crew') === 'm' ? { k: 'ครับ', q: 'ครับ' } : { k: 'ค่ะ', q: 'คะ' };
export const t = (key) => (L(WORDS[key]) || key).replace(/\{([kq])\}/g, (_, x) => CREW_VOICE[x]);
export const demoName = (id) => L(DEMO[id]) || id;
export const kitName = (kind) => L(KIT[kind]) || kind;
export const defectName = (kind) => L(DEFECT[kind]) || kind;
export const zoneName = (id) => L(ZONE[id]) || id;
export const drinkName = (id) => L(DRINK[id]) || id;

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
