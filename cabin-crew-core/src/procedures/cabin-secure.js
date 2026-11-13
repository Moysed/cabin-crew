// Before take-off and before landing: fix what is wrong in the cabin, then report.
// ctx: faults (fault ids), zones (zone ids), labels (fault id -> { text, why }), names (zone id -> name)
export const cabinSecure = {
  id: 'cabin_secure',
  title: { en: 'Cabin secure check', th: 'ตรวจความพร้อมห้องโดยสาร' },
  steps: [
    {
      id: 'fix', each: 'faults', action: 'fix_fault',
      text: { en: 'Fix: {target}', th: 'แก้: {target}' },
      why: { en: 'Anything loose or out of place slows an evacuation.', th: 'ของที่หลวมหรือวางผิดที่ทำให้อพยพช้า' },
    },
    {
      id: 'galley', action: 'secure_galley',
      text: { en: 'Secure the galley: carts braked and latched, ovens off', th: 'เก็บครัว: รถเข็นเหยียบเบรกและล็อก ปิดเตาอบ' },
      why: {
        en: 'A loose cart weighs as much as a person and rolls down the aisle on take-off.',
        th: 'รถเข็นที่หลุดหนักพอๆ กับคนหนึ่งคน และจะไหลไปตามทางเดินตอนขึ้นบิน',
      },
    },
    {
      id: 'lav', action: 'check_lav',
      text: { en: 'Check the lavatory is empty and locked', th: 'เช็กว่าห้องน้ำว่างและล็อกแล้ว' },
      why: {
        en: 'A passenger in the lavatory at take-off has no seatbelt and nobody knows they are there.',
        th: 'ผู้โดยสารที่อยู่ในห้องน้ำตอนขึ้นบินไม่มีเข็มขัด และไม่มีใครรู้ว่าอยู่ตรงนั้น',
      },
    },
    {
      id: 'report_zone', each: 'zones', action: 'report_secure', after: ['fix', 'galley', 'lav'], early: 'critical', score: 'teamwork',
      text: { en: 'Report to the Purser: {target} cabin secure', th: 'รายงาน Purser: {target} cabin secure' },
      why: {
        en: 'Reporting "secure" when it is not is the worst kind of error: everyone after you trusts it.',
        th: 'รายงานว่า secure ทั้งที่ยังไม่เรียบร้อยคือความผิดพลาดที่แย่ที่สุด เพราะทุกคนถัดจากเราเชื่อมัน',
      },
    },
    {
      id: 'report_captain', action: 'report_captain_secure', by: 'purser', after: 'report_zone', early: 'critical', score: 'teamwork',
      text: { en: 'Purser tells the Captain: cabin secure', th: 'Purser แจ้งกัปตัน: cabin secure' },
      why: {
        en: 'The pilots take off or land on this word.',
        th: 'นักบินจะขึ้นหรือลงตามคำรายงานนี้',
      },
    },
  ],
};

// What can be wrong in the cabin. The flight picks a few of these for each check.
// "{seat}" is filled in when the fault is made.
export const FAULT_KINDS = {
  seatback: {
    text: { en: 'Seat {seat}: seat back reclined', th: 'ที่นั่ง {seat}: พนักเก้าอี้เอนอยู่' },
    why: { en: 'A reclined seat blocks the row behind from getting out.', th: 'เก้าอี้ที่เอนอยู่ขวางแถวหลังไม่ให้ออก' },
  },
  tray: {
    text: { en: 'Seat {seat}: tray table open', th: 'ที่นั่ง {seat}: โต๊ะพับกางอยู่' },
    why: { en: 'An open tray table traps the passenger and injures them in a hard stop.', th: 'โต๊ะที่กางอยู่ขังผู้โดยสารไว้ และทำให้บาดเจ็บตอนเบรกแรง' },
  },
  belt: {
    text: { en: 'Seat {seat}: seatbelt not fastened', th: 'ที่นั่ง {seat}: ยังไม่รัดเข็มขัด' },
    why: { en: 'An unbelted passenger becomes a flying object.', th: 'ผู้โดยสารที่ไม่รัดเข็มขัดจะกลายเป็นวัตถุที่ลอยได้' },
  },
  bag: {
    text: { en: 'Seat {seat}: bag in the aisle', th: 'ที่นั่ง {seat}: กระเป๋าวางบนทางเดิน' },
    why: { en: 'A bag in the aisle trips people in the dark.', th: 'กระเป๋าบนทางเดินทำให้คนสะดุดในที่มืด' },
  },
  shade: {
    text: { en: 'Seat {seat}: window shade closed', th: 'ที่นั่ง {seat}: ม่านหน้าต่างปิดอยู่' },
    why: { en: 'Crew and rescuers need to see fire or water outside before a door is opened.', th: 'ลูกเรือและหน่วยกู้ภัยต้องมองเห็นไฟหรือน้ำข้างนอกก่อนเปิดประตู' },
  },
  bin: {
    text: { en: 'Row {seat}: overhead bin open', th: 'แถว {seat}: ช่องเก็บของเหนือศีรษะเปิดอยู่' },
    why: { en: 'Bags fall out of an open bin on take-off.', th: 'กระเป๋าจะหล่นจากช่องที่เปิดอยู่ตอนขึ้นบิน' },
  },
  device: {
    text: { en: 'Seat {seat}: laptop still out', th: 'ที่นั่ง {seat}: ยังไม่เก็บ laptop' },
    why: { en: 'A laptop is heavy enough to hurt someone when it flies.', th: 'laptop หนักพอจะทำให้คนเจ็บได้เมื่อมันลอย' },
  },
};
