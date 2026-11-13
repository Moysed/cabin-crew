// Cruise: the drinks service, and passengers who press the call bell.
// Passengers are named by their seat ("5A").

export const DRINKS = {
  water: { en: 'water', th: 'น้ำเปล่า' },
  juice: { en: 'juice', th: 'น้ำผลไม้' },
  coffee: { en: 'coffee', th: 'กาแฟ' },
};

const serve = (drink, en, th) => ({
  id: `serve_${drink}`, each: `${drink}Seats`, action: `serve_${drink}`, score: 'passengers',
  text: { en: `Seat {target}: ${en}`, th: `ที่นั่ง {target}: ${th}` },
  why: {
    en: 'A long wait is the first thing passengers remember about a flight.',
    th: 'การรอนานคือสิ่งแรกที่ผู้โดยสารจำได้เกี่ยวกับเที่ยวบิน',
  },
});

// ctx: waterSeats, juiceSeats, coffeeSeats (the seats that ordered each drink)
export const cartService = {
  id: 'cart_service',
  title: { en: 'Drinks service', th: 'บริการเครื่องดื่ม' },
  steps: [
    serve('water', DRINKS.water.en, DRINKS.water.th),
    serve('juice', DRINKS.juice.en, DRINKS.juice.th),
    serve('coffee', DRINKS.coffee.en, DRINKS.coffee.th),
    {
      id: 'stow', action: 'stow_cart', after: ['serve_water', 'serve_juice', 'serve_coffee'], early: 'reject', optional: true,
      text: { en: 'Put the cart back in the galley and latch it', th: 'เก็บรถเข็นเข้าครัวแล้วล็อก' },
      why: { en: 'A cart is only safe when it is latched in its bay.', th: 'รถเข็นปลอดภัยก็ต่อเมื่อล็อกอยู่ในช่องของมัน' },
    },
  ],
};

export const NEEDS = {
  water: { action: 'serve_water', text: { en: 'Bring water to seat {target}', th: 'เอาน้ำไปให้ที่นั่ง {target}' } },
  blanket: { action: 'give_blanket', text: { en: 'Bring a blanket to seat {target}', th: 'เอาผ้าห่มไปให้ที่นั่ง {target}' } },
  sickbag: { action: 'give_sickbag', text: { en: 'Bring a sick bag to seat {target}', th: 'เอาถุงอาเจียนไปให้ที่นั่ง {target}' } },
};

// One passenger presses the call bell. ctx: seats (one seat)
export const callBell = (need) => ({
  id: 'call_bell',
  title: { en: 'Call bell', th: 'ปุ่มเรียกลูกเรือ' },
  steps: [
    {
      id: 'answer', each: 'seats', action: 'answer_call', within: 30, score: 'passengers',
      text: { en: 'Answer the call bell at seat {target}', th: 'ไปหาที่นั่ง {target} ที่กดปุ่มเรียก' },
      why: {
        en: 'A call bell can be a thirsty passenger or a medical emergency. You only know when you get there.',
        th: 'ปุ่มเรียกอาจเป็นแค่คนหิวน้ำหรือเป็นผู้ป่วยฉุกเฉิน จะรู้ได้ก็ต่อเมื่อไปถึง',
      },
    },
    {
      id: 'bring', each: 'seats', action: NEEDS[need].action, after: 'answer', early: 'reject', within: { s: 60, from: 'answer' }, score: 'passengers',
      text: NEEDS[need].text,
      why: {
        en: 'Answering and then forgetting is worse than not answering.',
        th: 'รับเรื่องแล้วลืมแย่กว่าไม่ไปหาเลย',
      },
    },
  ],
});
