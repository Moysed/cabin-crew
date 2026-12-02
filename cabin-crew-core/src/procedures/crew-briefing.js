// The crew briefing, before the crew go to the aircraft: the Purser runs it in the crew room at the gate.
// Real-world practice (researched 2026-11-24: Airbus "Effective Briefings for Cabin Operations", the FSF Cabin Safety
// Compendium, crew accounts from Azores Airlines, Simple Flying and These Golden Wings): the crew report 60-120 min
// before departure; the Purser (SCCM) goes through the flight (aircraft, route, times, passengers, special passengers),
// gives out the positions (who works which door), and asks every crew member ONE SAFETY AND ONE FIRST-AID QUESTION
// (a crew member who cannot answer can be taken off the flight); the pilots join for their part: flight time,
// weather and when to expect turbulence, how to come to the flight deck, the evacuation commands.
// ctx: crew (crew ids), names (crew id -> display name)
//
// A wrong answer is the action 'answer_wrong' (a slip, and the question stays open); the right one completes the step.
// The room decides which it was (session.js): the screen only sends the choice.

export const crewBriefing = {
  id: 'crew_briefing',
  title: { en: 'Crew briefing', th: 'บรีฟลูกเรือ' },
  steps: [
    {
      id: 'sign_in', each: 'crew', action: 'sign_in', by: 'self',
      text: { en: '{target}: sign in for duty, crew ID and crew licence ready (your card)', th: '{target}: ลงชื่อเข้างาน เตรียมบัตรพนักงานและใบอนุญาตลูกเรือ (การ์ดของตัวเอง)' },
      why: {
        en: 'Every crew member signs in before the briefing, and the Purser checks the crew ID and crew licence (a domestic flight: no passport). No valid documents, no flight.',
        th: 'ลูกเรือทุกคนต้องลงชื่อก่อนบรีฟ และ Purser ตรวจบัตรพนักงานกับใบอนุญาตลูกเรือ (บินในประเทศ ไม่ต้องใช้พาสปอร์ต) เอกสารไม่ครบหรือหมดอายุ บินไม่ได้',
      },
    },
    {
      id: 'open', action: 'start_briefing', by: 'purser', after: 'sign_in*', early: 'reject', score: 'teamwork',
      text: { en: 'Purser: start the briefing at the screen', th: 'Purser: เริ่มบรีฟที่จอ' },
      why: {
        en: 'The whole crew hears the same plan once: the flight, who works which door, and what the Captain expects.',
        th: 'ลูกเรือทุกคนได้ยินแผนเดียวกันพร้อมกัน: เที่ยวบินนี้ ใครประจำประตูไหน และกัปตันคาดว่าจะเจออะไร',
      },
    },
    {
      id: 'answer', each: 'crew', action: 'answer_safety', by: 'self', after: 'open', early: 'reject',
      text: { en: '{target}: answer your safety and first-aid questions (the card on the table)', th: '{target}: ตอบคำถามความปลอดภัยและปฐมพยาบาล (การ์ดบนโต๊ะ)' },
      why: {
        en: 'In an emergency there is no time to look anything up. Every crew member answers one safety and one first-aid question before every flight.',
        th: 'ตอนฉุกเฉินไม่มีเวลาเปิดหาคำตอบ ลูกเรือทุกคนจึงต้องตอบคำถามความปลอดภัยหนึ่งข้อและปฐมพยาบาลหนึ่งข้อก่อนบินทุกเที่ยว',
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
      id: 'stood_down', action: 'answer_twice_wrong', penalty: 0.3,
      text: { en: 'Got the same briefing question wrong twice', th: 'ตอบคำถามบรีฟข้อเดิมผิดสองครั้ง' },
      why: {
        en: 'On a real flight the Purser can take a crew member who does not know the drills off the flight. Read the procedure again before you fly.',
        th: 'บนเที่ยวบินจริง Purser ถอดลูกเรือที่จำขั้นตอนไม่ได้ออกจากเที่ยวบินได้ ทบทวนขั้นตอนอีกครั้งก่อนบิน',
      },
    },
    {
      id: 'wrong_answer', action: 'answer_wrong', penalty: 0.1,
      text: { en: 'Got a safety or first-aid question wrong at the briefing', th: 'ตอบคำถามความปลอดภัยหรือปฐมพยาบาลตอนบรีฟผิด' },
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

// One first-aid question each, beside the safety one. Standard first-aid teaching (UK Resuscitation Council / ERC,
// NHS, Red Cross), the kind a cabin crew first-aid course drills; the game itself has no medical events yet.
export const FIRST_AID_QUESTIONS = [
  {
    id: 'burn',
    q: { en: 'A passenger spills hot coffee on their hand. First?', th: 'ผู้โดยสารทำกาแฟร้อนหกใส่มือ ต้องทำอะไรก่อน' },
    choices: [
      { en: 'Cool it under cool running water for 20 minutes', th: 'ราดน้ำเย็นไหลผ่านแผล 20 นาที' },
      { en: 'Hold ice straight on the skin', th: 'เอาน้ำแข็งกดลงบนผิวตรงๆ' },
      { en: 'Spread butter or cream on it', th: 'ทาเนยหรือครีมทับ' },
    ],
    right: 0,
  },
  {
    id: 'cpr',
    q: { en: 'An adult has no normal breathing. CPR is…', th: 'ผู้ใหญ่ไม่หายใจปกติ การทำ CPR คือ…' },
    choices: [
      { en: '30 chest compressions, then 2 rescue breaths', th: 'กดหน้าอก 30 ครั้ง แล้วช่วยหายใจ 2 ครั้ง' },
      { en: '5 compressions, then 1 breath', th: 'กด 5 ครั้ง แล้วช่วยหายใจ 1 ครั้ง' },
      { en: 'Breaths only, until they wake', th: 'ช่วยหายใจอย่างเดียวจนกว่าจะฟื้น' },
    ],
    right: 0,
  },
  {
    id: 'choking',
    q: { en: 'An adult is choking and cannot cough or speak.', th: 'ผู้ใหญ่สำลัก ไอไม่ออก พูดไม่ได้' },
    choices: [
      { en: 'Up to 5 back blows, then 5 abdominal thrusts', th: 'ตบหลังไม่เกิน 5 ครั้ง แล้วกดท้อง 5 ครั้ง' },
      { en: 'Give them water to wash it down', th: 'ให้ดื่มน้ำตามลงไป' },
      { en: 'Lay them down and wait for it to pass', th: 'ให้นอนลงแล้วรอให้หายเอง' },
    ],
    right: 0,
  },
  {
    id: 'recovery',
    q: { en: 'A passenger is unconscious but breathing normally.', th: 'ผู้โดยสารหมดสติ แต่หายใจปกติ' },
    choices: [
      { en: 'Recovery position, and keep checking the breathing', th: 'จัดท่าพักฟื้น แล้วเฝ้าดูการหายใจต่อ' },
      { en: 'Start chest compressions at once', th: 'เริ่มกดหน้าอกทันที' },
      { en: 'Sit them up and give them a drink', th: 'จับนั่งแล้วให้ดื่มน้ำ' },
    ],
    right: 0,
  },
  {
    id: 'nosebleed',
    q: { en: 'A passenger has a nosebleed.', th: 'ผู้โดยสารเลือดกำเดาไหล' },
    choices: [
      { en: 'Lean forward, pinch the soft part of the nose 10 minutes', th: 'ก้มหน้าไปข้างหน้า บีบปีกจมูก 10 นาที' },
      { en: 'Tip the head back', th: 'เงยหน้าขึ้น' },
      { en: 'Lie flat on their back', th: 'นอนหงายราบ' },
    ],
    right: 0,
  },
  {
    id: 'aed',
    q: { en: 'The AED arrives during CPR.', th: 'เครื่อง AED มาถึงระหว่างทำ CPR' },
    choices: [
      { en: 'Switch it on and follow its voice prompts', th: 'เปิดเครื่องแล้วทำตามเสียงที่เครื่องบอก' },
      { en: 'Finish 10 minutes of CPR first', th: 'ทำ CPR ให้ครบ 10 นาทีก่อน' },
      { en: 'Wait for a doctor to use it', th: 'รอให้หมอเป็นคนใช้' },
    ],
    right: 0,
  },
];

// What the Captain says at the briefing (the pilots join for their part). Standard Airbus cabin commands
// ("Cabin crew at stations", "Evacuate"); the turbulence time comes from this flight's plan (makeWorld).
export function captainBrief(story, turb) { // turb: { from, to } minutes after take-off, or null (nothing forecast)
  const h = Math.floor(story.mins / 60), m = story.mins % 60;
  return [
    { en: `Good morning, I'm your Captain today. Flight time about ${h} h ${m} min.`, th: `สวัสดีครับ ผมกัปตันเที่ยวบินนี้ ใช้เวลาบินประมาณ ${h} ชม. ${m} นาที` },
    turb
      ? { en: `The forecast shows some turbulence on the route, roughly ${turb.from} to ${turb.to} minutes after take-off. Plan the service around it; I'll call the Purser before we get there.`, th: `พยากรณ์อากาศมีหลุมอากาศบนเส้นทาง ประมาณ ${turb.from} ถึง ${turb.to} นาทีหลังขึ้นบิน วางแผนเสิร์ฟเลี่ยงช่วงนั้น ก่อนถึงผมจะโทรแจ้ง Purser` }
      : { en: 'Nothing significant on the weather forecast. But clear-air turbulence comes without warning: if the seat belt sign comes on, brake the carts, stop the hot drinks and check belts. If I call "cabin crew, take your seats", sit down straight away.', th: 'พยากรณ์อากาศไม่มีอะไรน่าห่วง แต่หลุมอากาศในท้องฟ้าใสมาได้โดยไม่มีสัญญาณเตือน ถ้าไฟรัดเข็มขัดติด ให้ล็อกล้อรถเข็น งดเครื่องดื่มร้อน และเช็กเข็มขัดผู้โดยสาร ถ้าผมประกาศ "cabin crew, take your seats" ให้นั่งทันที' },
    { en: 'Coming to the flight deck: call us on the interphone first, every time.', th: 'จะเข้าห้องนักบิน โทรอินเตอร์โฟนก่อนทุกครั้ง' },
    { en: 'If you hear "Cabin crew at stations", get ready. "Evacuate, evacuate": open your exits.', th: 'ถ้าได้ยิน "Cabin crew at stations" ให้เตรียมพร้อม ถ้าได้ยิน "Evacuate, evacuate" ให้เปิดทางออก' },
    { en: 'See you on board.', th: 'เจอกันบนเครื่องครับ' },
  ];
}

// The flight of the day: a made-up airline (Fortal Airways) on Thai domestic routes. The times are rough
// block times from model knowledge ([verify]); they only set the scene, the game clock does not use them.
export const ROUTES = [
  { from: { en: 'Bangkok', th: 'กรุงเทพ' }, to: { en: 'Chiang Mai', th: 'เชียงใหม่' }, mins: 70 },
  { from: { en: 'Bangkok', th: 'กรุงเทพ' }, to: { en: 'Phuket', th: 'ภูเก็ต' }, mins: 85 },
  { from: { en: 'Bangkok', th: 'กรุงเทพ' }, to: { en: 'Krabi', th: 'กระบี่' }, mins: 80 },
  { from: { en: 'Bangkok', th: 'กรุงเทพ' }, to: { en: 'Udon Thani', th: 'อุดรธานี' }, mins: 65 },
  { from: { en: 'Chiang Mai', th: 'เชียงใหม่' }, to: { en: 'Bangkok', th: 'กรุงเทพ' }, mins: 75 },
];
