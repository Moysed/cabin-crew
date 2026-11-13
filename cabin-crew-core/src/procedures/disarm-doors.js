// At the gate: disarm every door, cross-check, and only then open, on the signal from the ground staff.
// ctx: doors (door ids), exitDoors (the doors that will be opened, normally just L1)
export const disarmDoors = {
  id: 'disarm_doors',
  title: { en: 'Disarm doors and cross-check', th: 'Disarm ประตูและ cross-check' },
  steps: [
    {
      id: 'announce', action: 'pa_disarm_doors', by: 'purser', within: 20, score: 'teamwork',
      text: { en: 'Purser on the PA: "Cabin crew disarm doors and cross-check"', th: 'Purser ประกาศ PA: "Cabin crew disarm doors and cross-check"' },
      why: {
        en: 'Doors are disarmed on one call, only after the aircraft has stopped at the gate.',
        th: 'ทุกประตู disarm ตามคำสั่งเดียว หลังเครื่องจอดสนิทที่ gate แล้วเท่านั้น',
      },
    },
    {
      id: 'disarm', each: 'doors', action: 'disarm_door', by: 'owner', after: 'announce',
      text: { en: 'Disarm door {target}', th: 'Disarm ประตู {target}' },
      why: {
        en: 'A door opened while armed fires the slide into the jet bridge and whoever is standing there.',
        th: 'ประตูที่เปิดตอนยัง arm อยู่จะปล่อยสไลด์ใส่สะพานเทียบและคนที่ยืนอยู่ตรงนั้น',
      },
    },
    {
      id: 'crosscheck', each: 'doors', action: 'crosscheck_door', by: { notActorOf: 'disarm' }, after: 'disarm',
      text: { en: 'Cross-check door {target}', th: 'Cross-check ประตู {target}' },
      why: {
        en: 'Slides fired at the gate almost always come from a door somebody thought was disarmed.',
        th: 'สไลด์ที่พองที่ gate เกือบทุกครั้งมาจากประตูที่มีคนคิดว่า disarm แล้ว',
      },
    },
    {
      id: 'signal', action: 'ground_signal', by: 'ground',
      text: { en: 'Ground staff signal from outside', th: 'พนักงานภาคพื้นให้สัญญาณจากข้างนอก' },
      why: { en: 'They can see what is outside the door. You cannot.', th: 'เขามองเห็นว่ามีอะไรอยู่นอกประตู แต่เรามองไม่เห็น' },
    },
    {
      id: 'open', each: 'exitDoors', action: 'open_door', after: ['crosscheck', 'signal'],
      text: { en: 'Open door {target}', th: 'เปิดประตู {target}' },
      why: {
        en: 'The door opens only when it is disarmed, cross-checked and the ground staff are ready.',
        th: 'เปิดประตูได้ก็ต่อเมื่อ disarm แล้ว cross-check แล้ว และพนักงานภาคพื้นพร้อม',
      },
    },
  ],
  never: [
    {
      id: 'slide_fired', action: 'open_door', until: 'disarm', critical: true,
      text: { en: 'Opened an armed door at the gate: the slide fired', th: 'เปิดประตูที่ยัง arm อยู่ที่ gate: สไลด์พอง' },
      why: {
        en: 'The slide inflates in seconds with enough force to kill someone outside, and the aircraft is grounded.',
        th: 'สไลด์พองในไม่กี่วินาทีด้วยแรงที่ฆ่าคนข้างนอกได้ และเครื่องต้องหยุดบิน',
      },
    },
  ],
};
