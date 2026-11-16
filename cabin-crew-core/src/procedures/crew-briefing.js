// The crew briefing, before the crew go to the aircraft: the Purser runs it in the crew room at the gate.
// Real-world practice (model knowledge, not checked against a source yet: [verify]): the Purser goes through the
// flight (route, time, passenger numbers, what the Captain expects on the way), who works which door, and asks every
// crew member a question on safety and emergency procedures. A crew member who cannot answer may be taken off the flight.
// ctx: crew (crew ids), names (crew id -> display name)
//
// A wrong answer is the action 'answer_wrong' (a slip, and the question stays open); the right one completes the step.
// The room decides which it was (session.js): the screen only sends the choice.

export const crewBriefing = {
  id: 'crew_briefing',
  title: { en: 'Crew briefing', th: 'บรีฟลูกเรือ' },
  steps: [
    {
      id: 'open', action: 'start_briefing', by: 'purser', score: 'teamwork',
      text: { en: 'Purser: start the briefing at the screen', th: 'Purser: เริ่มบรีฟที่จอ' },
      why: {
        en: 'The whole crew hears the same plan once: the flight, who works which door, and what the Captain expects.',
        th: 'ลูกเรือทุกคนได้ยินแผนเดียวกันพร้อมกัน: เที่ยวบินนี้ ใครประจำประตูไหน และกัปตันคาดว่าจะเจออะไร',
      },
    },
    {
      id: 'answer', each: 'crew', action: 'answer_safety', by: 'self', after: 'open', early: 'reject',
      text: { en: '{target}: answer your safety question (the card on the table)', th: '{target}: ตอบคำถามความปลอดภัย (การ์ดบนโต๊ะ)' },
      why: {
        en: 'In an emergency there is no time to look anything up. The Purser checks every crew member knows the drills before the flight.',
        th: 'ตอนฉุกเฉินไม่มีเวลาเปิดหาคำตอบ Purser จึงเช็กก่อนบินว่าลูกเรือทุกคนจำขั้นตอนได้',
      },
    },
    {
      id: 'go', action: 'go_to_aircraft', by: 'purser', after: 'answer*', early: 'reject', optional: true, score: 'teamwork',
      text: { en: 'Purser: take the crew to the aircraft (the screen)', th: 'Purser: พาลูกเรือไปที่เครื่อง (ที่จอ)' },
      why: {
        en: 'The crew go on board well before the passengers: the checks must be done before the first passenger arrives.',
        th: 'ลูกเรือขึ้นเครื่องก่อนผู้โดยสารนาน เพราะต้องเช็กให้เสร็จก่อนผู้โดยสารคนแรกจะมาถึง',
      },
    },
  ],
  never: [
    {
      id: 'wrong_answer', action: 'answer_wrong', penalty: 0.1,
      text: { en: 'Got a safety question wrong at the briefing', th: 'ตอบคำถามความปลอดภัยตอนบรีฟผิด' },
      why: {
        en: 'Every crew member must know the drills by heart. The answer is in the steps you do later in this flight.',
        th: 'ลูกเรือทุกคนต้องจำขั้นตอนได้ขึ้นใจ คำตอบอยู่ในสิ่งที่เราต้องทำต่อจากนี้ในเที่ยวบินนี้เอง',
      },
    },
  ],
};

// The questions. Each answer is a step this game really asks for later, so the briefing teaches the flight.
// right: the index of the right choice before the room shuffles them.
export const SAFETY_QUESTIONS = [
  {
    id: 'arm_pa',
    q: { en: 'Before the doors are armed, what does the Purser say on the PA?', th: 'ก่อนอาร์มประตู Purser ประกาศว่าอะไร' },
    choices: [
      { en: '"Cabin crew, arm doors and cross-check"', th: '"ลูกเรือ อาร์มประตูและครอสเช็ก"' },
      { en: '"Cabin crew, please take your seats"', th: '"ลูกเรือ กรุณานั่งประจำที่"' },
      { en: '"Boarding is complete"', th: '"ผู้โดยสารขึ้นเครื่องครบแล้ว"' },
    ],
    right: 0,
  },
  {
    id: 'crosscheck',
    q: { en: 'A door has just been armed. Who cross-checks it?', th: 'ประตูเพิ่งถูกอาร์ม ใครเป็นคนครอสเช็ก' },
    choices: [
      { en: 'Another crew member, not the one who armed it', th: 'ลูกเรืออีกคน ไม่ใช่คนที่อาร์ม' },
      { en: 'The same crew member, once more', th: 'คนเดิมเช็กซ้ำอีกรอบ' },
      { en: 'Nobody: the lamp shows it', th: 'ไม่ต้องมีใคร ไฟบอกอยู่แล้ว' },
    ],
    right: 0,
  },
  {
    id: 'exit_row',
    q: { en: 'Who may sit in an exit row?', th: 'ใครนั่งแถวทางออกฉุกเฉินได้' },
    choices: [
      { en: 'A passenger willing and able to open the exit', th: 'ผู้โดยสารที่ยินดีและสามารถเปิดทางออกได้' },
      { en: 'A child, with a parent beside them', th: 'เด็ก ถ้ามีผู้ปกครองนั่งข้างๆ' },
      { en: 'Anyone who asks for the legroom', th: 'ใครก็ได้ที่ขอที่วางขากว้าง' },
    ],
    right: 0,
  },
  {
    id: 'battery_fire',
    q: { en: 'A phone catches fire in a passenger\'s hand. What comes first?', th: 'โทรศัพท์ในมือผู้โดยสารไฟลุก ต้องทำอะไรก่อน' },
    choices: [
      { en: 'Call for help and fight it with the extinguisher', th: 'เรียกคนช่วยแล้วใช้ถังดับเพลิงดับ' },
      { en: 'Pick it up and carry it to the galley', th: 'หยิบมันไปที่ห้องครัว' },
      { en: 'Wait for the Captain to say what to do', th: 'รอกัปตันสั่งก่อน' },
    ],
    right: 0,
  },
  {
    id: 'turbulence',
    q: { en: 'Turbulence begins during the drinks service. The cart?', th: 'เจอหลุมอากาศระหว่างเสิร์ฟเครื่องดื่ม รถเข็นต้องทำยังไง' },
    choices: [
      { en: 'Put its brake on at once', th: 'เหยียบเบรกรถเข็นทันที' },
      { en: 'Keep pouring the hot coffee', th: 'รินกาแฟร้อนต่อ' },
      { en: 'Run it to the back of the cabin', th: 'รีบเข็นไปท้ายเครื่อง' },
    ],
    right: 0,
  },
  {
    id: 'takeoff',
    q: { en: 'Where are you during take-off?', th: 'ตอนเครื่องขึ้น เราต้องอยู่ที่ไหน' },
    choices: [
      { en: 'In my jump seat with the harness on', th: 'นั่ง jump seat และรัดสายรัดตัว' },
      { en: 'Walking the aisle checking belts', th: 'เดินเช็กเข็มขัดตามทางเดิน' },
      { en: 'In the galley getting the drinks ready', th: 'อยู่ในครัวเตรียมเครื่องดื่ม' },
    ],
    right: 0,
  },
  {
    id: 'defect',
    q: { en: 'The seal on your extinguisher is broken. What do you do?', th: 'ซีลถังดับเพลิงของเราแตก ต้องทำยังไง' },
    choices: [
      { en: 'Report it to the Purser before boarding', th: 'แจ้ง Purser ก่อนผู้โดยสารขึ้น' },
      { en: 'Leave it: there are other extinguishers', th: 'ปล่อยไว้ เพราะมีถังอื่นอยู่แล้ว' },
      { en: 'Tape the seal back on', th: 'เอาเทปแปะซีลกลับ' },
    ],
    right: 0,
  },
];

// The flight of the day: a made-up airline (Fortal Airways) on Thai domestic routes. The times are rough
// block times from model knowledge ([verify]); they only set the scene, the game clock does not use them.
export const ROUTES = [
  { from: { en: 'Bangkok', th: 'กรุงเทพ' }, to: { en: 'Chiang Mai', th: 'เชียงใหม่' }, mins: 70 },
  { from: { en: 'Bangkok', th: 'กรุงเทพ' }, to: { en: 'Phuket', th: 'ภูเก็ต' }, mins: 85 },
  { from: { en: 'Bangkok', th: 'กรุงเทพ' }, to: { en: 'Krabi', th: 'กระบี่' }, mins: 80 },
  { from: { en: 'Bangkok', th: 'กรุงเทพ' }, to: { en: 'Udon Thani', th: 'อุดรธานี' }, mins: 65 },
  { from: { en: 'Chiang Mai', th: 'เชียงใหม่' }, to: { en: 'Bangkok', th: 'กรุงเทพ' }, mins: 75 },
];
