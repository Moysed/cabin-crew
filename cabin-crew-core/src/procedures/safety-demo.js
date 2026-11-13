// The safety demonstration, in its fixed order.
const item = (id, prev, en, th, whyEn, whyTh) => ({
  id,
  action: `demo_${id}`,
  after: prev ? [prev] : [],
  text: { en, th },
  why: { en: whyEn, th: whyTh },
});

export const safetyDemo = {
  id: 'safety_demo',
  title: { en: 'Safety demonstration', th: 'สาธิตความปลอดภัย' },
  steps: [
    item('belt', null, 'Show the seatbelt: fasten, tighten, release', 'สาธิตเข็มขัด: รัด ดึงให้แน่น ปลด',
      'Aircraft belts open by lifting the buckle. People used to car belts lose seconds in an evacuation.',
      'เข็มขัดเครื่องบินปลดด้วยการยกหัวเข็มขัด คนที่ชินกับเข็มขัดรถจะเสียเวลาตอนอพยพ'),
    item('exits', 'belt', 'Point out the exits and the floor lights', 'ชี้ทางออกและไฟนำทางที่พื้น',
      'The nearest exit may be behind you. In smoke the floor lights are all you can see.',
      'ทางออกที่ใกล้ที่สุดอาจอยู่ข้างหลัง และตอนมีควันจะเห็นแค่ไฟที่พื้น'),
    item('mask', 'exits', 'Show the oxygen mask: pull, fit, your own first', 'สาธิตหน้ากากออกซิเจน: ดึง ครอบ ของตัวเองก่อน',
      'Without oxygen you pass out in under a minute. You cannot help anyone after that.',
      'ถ้าขาดออกซิเจนจะหมดสติในไม่ถึงนาที หลังจากนั้นช่วยใครไม่ได้แล้ว'),
    item('vest', 'mask', 'Show the life vest: inflate only outside', 'สาธิตเสื้อชูชีพ: เป่าลมข้างนอกเท่านั้น',
      'An inflated vest inside a flooding cabin pins you to the ceiling.',
      'เสื้อชูชีพที่พองในห้องโดยสารที่น้ำเข้าจะดันเราติดเพดาน'),
    item('card', 'vest', 'Show the safety card and the brace position', 'ชี้การ์ดความปลอดภัยและท่า brace',
      'The brace position keeps your head and limbs from being thrown on impact.',
      'ท่า brace กันไม่ให้ศีรษะและแขนขาถูกเหวี่ยงตอนกระแทก'),
    item('devices', 'card', 'No smoking, devices in flight mode', 'ห้ามสูบบุหรี่ และเปิด flight mode',
      'A fire on board is the fastest way to lose an aircraft.',
      'ไฟไหม้บนเครื่องคือเรื่องที่อันตรายเร็วที่สุด'),
  ],
};
