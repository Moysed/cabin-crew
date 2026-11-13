// A phone or power bank catches fire in the cabin.
// Three jobs for three different crew: one fights, one calls the flight deck, one fetches.
export const batteryFire = {
  id: 'battery_fire',
  title: { en: 'Lithium battery fire', th: 'ไฟแบตเตอรี่ลิเธียม' },
  steps: [
    {
      id: 'alert', action: 'call_for_help', within: 12, score: 'teamwork',
      text: { en: 'Call the other crew: fire', th: 'เรียกลูกเรือคนอื่น: ไฟไหม้' },
      why: {
        en: 'A cabin fire needs three people at once. Nobody comes if nobody knows.',
        th: 'ไฟในห้องโดยสารต้องใช้สามคนพร้อมกัน ถ้าไม่มีใครรู้ก็ไม่มีใครมา',
      },
    },
    {
      id: 'extinguish', action: 'extinguish', distinct: 'fire', within: 25, weight: 2,
      text: { en: 'Knock down the flames with the extinguisher', th: 'ดับเปลวไฟด้วยถังดับเพลิง' },
      why: {
        en: 'A cabin fire can get out of control in minutes. The nearest crew member fights it straight away.',
        th: 'ไฟในห้องโดยสารลุกลามจนคุมไม่ได้ในไม่กี่นาที คนที่ใกล้ที่สุดต้องดับทันที',
      },
    },
    {
      id: 'notify', action: 'call_flight_deck', distinct: 'fire', within: 30, score: 'teamwork',
      text: { en: 'Tell the flight deck: where, what, how bad', th: 'แจ้งห้องนักบิน: ที่ไหน อะไรไหม้ หนักแค่ไหน' },
      why: {
        en: 'The pilots may need to divert, and every minute of warning counts.',
        th: 'นักบินอาจต้องเปลี่ยนสนามบินลงจอด และทุกนาทีที่รู้ล่วงหน้ามีค่า',
      },
    },
    {
      id: 'fetch', action: 'fetch_backup', distinct: 'fire', within: 40, score: 'teamwork',
      text: { en: 'Bring a second extinguisher, the fire gloves and the containment bag', th: 'เอาถังดับเพลิงถังที่สอง ถุงมือกันไฟ และถุงกักไฟมา' },
      why: {
        en: 'One extinguisher may not be enough, and the firefighter cannot leave to fetch more.',
        th: 'ถังเดียวอาจไม่พอ และคนดับไฟทิ้งจุดไปเอาเพิ่มไม่ได้',
      },
    },
    {
      id: 'move', action: 'move_passengers', within: 40, score: 'passengers',
      text: { en: 'Move the passengers away from the smoke', th: 'ย้ายผู้โดยสารออกห่างจากควัน' },
      why: { en: 'Battery smoke is toxic.', th: 'ควันจากแบตเตอรี่เป็นพิษ' },
    },
    {
      id: 'cool', action: 'pour_water', after: 'extinguish', weight: 2,
      text: { en: 'Cool the device with water or any non-alcoholic drink', th: 'ราดน้ำหรือเครื่องดื่มที่ไม่มีแอลกอฮอล์ให้อุปกรณ์เย็น' },
      why: {
        en: 'The flames are out but the cells are still hot and will light again. Only cooling stops it.',
        th: 'เปลวไฟดับแล้วแต่เซลล์ยังร้อนและจะติดไฟอีก มีแต่การทำให้เย็นที่หยุดมันได้',
      },
    },
    {
      id: 'contain', action: 'bag_device', after: 'cool',
      text: { en: 'Put the cooled device in the containment bag', th: 'ใส่อุปกรณ์ที่เย็นแล้วในถุงกักไฟ' },
      why: { en: 'If it lights again, it does so inside the bag.', th: 'ถ้ามันติดไฟอีก ก็จะติดอยู่ในถุง' },
    },
    {
      id: 'watch', action: 'monitor_device', after: 'contain', score: 'teamwork',
      text: { en: 'Leave one crew member watching the bag', th: 'ให้ลูกเรือหนึ่งคนเฝ้าถุงไว้' },
      why: { en: 'Batteries can re-ignite long after they look dead.', th: 'แบตเตอรี่ติดไฟซ้ำได้แม้ดูเหมือนดับไปนานแล้ว' },
    },
    {
      id: 'report_out', action: 'report_fire_out', by: 'purser', after: 'contain', early: 'critical', score: 'teamwork',
      text: { en: 'Purser tells the Captain: fire out and contained', th: 'Purser แจ้งกัปตัน: ไฟดับและกักไว้แล้ว' },
      why: {
        en: 'The Captain decides whether to divert on this report. It must be true.',
        th: 'กัปตันตัดสินใจเรื่องเปลี่ยนสนามบินจากรายงานนี้ มันต้องเป็นความจริง',
      },
    },
  ],
  never: [
    {
      id: 'pickup_hot', action: 'pickup_device', until: 'cool', penalty: 0.25,
      text: { en: 'Picked up the device while it was hot', th: 'หยิบอุปกรณ์ตอนที่ยังร้อน' },
      why: {
        en: 'A hot battery burns your hand and can burst into flame again while you carry it.',
        th: 'แบตเตอรี่ที่ร้อนลวกมือได้ และอาจลุกเป็นไฟอีกตอนที่ถืออยู่',
      },
    },
    {
      id: 'ice', action: 'use_ice', penalty: 0.2,
      text: { en: 'Put ice on the device', th: 'เอาน้ำแข็งโปะอุปกรณ์' },
      why: {
        en: 'Ice wraps the device and keeps the heat in. Use running liquid.',
        th: 'น้ำแข็งห่อหุ้มอุปกรณ์และเก็บความร้อนไว้ข้างใน ให้ใช้ของเหลวราด',
      },
    },
  ],
};
