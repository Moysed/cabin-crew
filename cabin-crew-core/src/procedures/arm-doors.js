// After the doors close: arm every door, cross-check the opposite one, report.
// ctx: doors (door ids). A door's owner is the crew member whose station is that door.
export const armDoors = {
  id: 'arm_doors',
  title: { en: 'Arm doors and cross-check', th: 'Arm ประตูและ cross-check' },
  steps: [
    {
      id: 'announce', action: 'pa_arm_doors', by: 'purser', within: 20, score: 'teamwork',
      text: { en: 'Purser on the PA: "Cabin crew arm doors and cross-check"', th: 'Purser ประกาศ PA: "Cabin crew arm doors and cross-check"' },
      why: {
        en: 'Everyone arms on the same call, once the jet bridge is clear of the aircraft.',
        th: 'ทุกคน arm พร้อมกันตามคำสั่งเดียว หลังจากสะพานเทียบเครื่องถอยออกแล้ว',
      },
    },
    {
      id: 'arm', each: 'doors', action: 'arm_door', by: 'owner', after: 'announce', within: 60,
      text: { en: 'Arm door {target}', th: 'Arm ประตู {target}' },
      why: {
        en: 'An armed door fires its escape slide when opened. An unarmed door in an emergency means no slide.',
        th: 'ประตูที่ arm แล้วจะปล่อยสไลด์เมื่อเปิด ถ้าฉุกเฉินแล้วประตูไม่ได้ arm ก็ไม่มีสไลด์',
      },
    },
    {
      id: 'crosscheck', each: 'doors', action: 'crosscheck_door', by: { notActorOf: 'arm' }, after: 'arm', within: 75,
      text: { en: 'Cross-check door {target}', th: 'Cross-check ประตู {target}' },
      why: {
        en: 'A second pair of eyes catches a door someone forgot. Checking your own door is not a cross-check.',
        th: 'ตาคู่ที่สองช่วยจับประตูที่มีคนลืม การเช็กประตูของตัวเองไม่นับเป็น cross-check',
      },
    },
    {
      id: 'report', each: 'doors', action: 'report_door', after: 'crosscheck', score: 'teamwork',
      text: { en: 'Report on the interphone: {target} armed and cross-checked', th: 'รายงานทาง interphone: {target} arm และ cross-check แล้ว' },
      why: {
        en: 'The Purser cannot see every door. The report is how the whole aircraft is confirmed.',
        th: 'Purser มองไม่เห็นทุกประตู รายงานคือวิธียืนยันทั้งลำ',
      },
    },
    {
      id: 'confirm', action: 'report_captain_doors', by: 'purser', after: 'report', within: 100, score: 'teamwork',
      text: { en: 'Purser tells the Captain: doors armed', th: 'Purser แจ้งกัปตัน: ประตู arm แล้ว' },
      why: {
        en: 'The aircraft does not push back until the Captain knows the cabin doors are armed.',
        th: 'เครื่องจะไม่ถอยออกจนกว่ากัปตันจะรู้ว่าประตูห้องโดยสาร arm แล้ว',
      },
    },
  ],
};
