// Light turbulence in cruise: the seatbelt sign comes on. Service goes on with care, hot drinks stop.
// ctx: unbelted (seats whose passengers have their belts off)
//
// The flight deck sees it coming and calls the Purser a little before (flight.js: warn). From that moment
// the steps below can be done, so a crew that hears about it has the cart braked and the belts on before
// the first bump. Only the Purser gets the call: the rest of the crew know when the Purser tells them.
export const TURBULENCE_WARNING = {
  what: {
    en: 'The Captain warned of turbulence {n} s ahead, and nothing was ready when it began',
    th: 'กัปตันเตือนล่วงหน้า {n} วินาที แต่ตอนเครื่องเริ่มสั่นยังไม่มีอะไรพร้อมเลย',
  },
  why: {
    en: 'The flight deck warns the cabin so that carts are braked and belts are on before the first bump. A warning that stays with one crew member protects nobody.',
    th: 'นักบินเตือนล่วงหน้าเพื่อให้เบรกรถเข็นและรัดเข็มขัดเสร็จก่อนเครื่องสั่นครั้งแรก คำเตือนที่รู้อยู่คนเดียวไม่ได้ช่วยใคร',
  },
};
export const turbulenceLight = {
  id: 'turbulence_light',
  title: { en: 'Light turbulence', th: 'หลุมอากาศเบา' },
  steps: [
    {
      id: 'pa', action: 'pa_seatbelts', by: 'purser', within: 12, score: 'teamwork',
      text: { en: 'Purser on the PA: please fasten your seatbelts', th: 'Purser ประกาศ PA: กรุณารัดเข็มขัดนิรภัย' },
      why: {
        en: 'Passengers do not look at the sign. They listen to a voice.',
        th: 'ผู้โดยสารไม่ได้มองป้ายสัญญาณ แต่ฟังเสียงประกาศ',
      },
    },
    {
      id: 'brake', action: 'brake_cart', within: 20,
      text: { en: 'Brake the cart', th: 'เหยียบเบรกรถเข็น' },
      why: {
        en: 'A loose cart in turbulence is the most common way cabin crew get hurt.',
        th: 'รถเข็นที่ไม่ได้เบรกตอนหลุมอากาศคือสาเหตุที่ลูกเรือบาดเจ็บบ่อยที่สุด',
      },
    },
    {
      id: 'belt', each: 'unbelted', action: 'fasten_belt', within: 45,
      text: { en: 'Seat {target}: ask them to fasten the seatbelt', th: 'ที่นั่ง {target}: ขอให้รัดเข็มขัด' },
      why: {
        en: 'Unbelted passengers are the ones who hit the ceiling when it gets worse without warning.',
        th: 'ผู้โดยสารที่ไม่รัดเข็มขัดคือคนที่ลอยชนเพดานเมื่ออากาศแย่ลงกะทันหัน',
      },
    },
  ],
  never: [
    {
      id: 'hot_drink', action: 'serve_coffee', penalty: 0.2,
      text: { en: 'Served a hot drink in turbulence', th: 'เสิร์ฟเครื่องดื่มร้อนตอนหลุมอากาศ' },
      why: {
        en: 'Scalds from hot drinks are the most common passenger injury in turbulence.',
        th: 'น้ำร้อนลวกคือการบาดเจ็บของผู้โดยสารที่พบบ่อยที่สุดตอนหลุมอากาศ',
      },
    },
  ],
};
