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

// The galley work before the cart goes out: nothing is on the cart until the crew put it there.
const prep = (id, action, after, en, th, why) => ({ id, action, ...(after ? { after, early: 'reject' } : {}), score: 'passengers', text: { en, th }, why });
const READY_WHY = {
  en: 'The cart leaves the galley ready: going back for something mid-aisle blocks the aisle and keeps everyone waiting.',
  th: 'รถเข็นต้องพร้อมก่อนออกจากครัว ถ้าต้องกลับมาเอาของกลางทางจะขวางทางเดินและทุกคนต้องรอ',
};

// ctx: waterSeats, juiceSeats, coffeeSeats (the seats that ordered each drink), mealSeats (the hot meals)
export const cartService = {
  id: 'cart_service',
  title: { en: 'Drinks and meal service', th: 'บริการเครื่องดื่มและอาหาร' },
  steps: [
    prep('brew', 'brew_coffee', null, 'Brew the coffee in the galley', 'ชงกาแฟที่เครื่องชงในครัว', READY_WHY),
    prep('fill_pot', 'fill_pot', 'brew', 'Pour the coffee into the cart pot', 'เทกาแฟจากเหยือกลงกาบนรถเข็น', READY_WHY),
    prep('load_drinks', 'load_cart', null, 'Load the water and juice onto the cart', 'ยกตะกร้าน้ำเปล่ากับน้ำผลไม้ขึ้นรถเข็น', READY_WHY),
    prep('heat', 'heat_meals', null, 'Heat the pre-ordered hot meals in the oven', 'อุ่นอาหารร้อนที่สั่งล่วงหน้าในเตาอบ', {
      en: 'Hot meals are heated in their carrier with the oven door shut, and only served hot.',
      th: 'อาหารร้อนต้องอุ่นทั้งกล่องโดยปิดประตูเตาอบ และเสิร์ฟตอนยังร้อน',
    }),
    prep('load_meals', 'load_meals', 'heat', 'Put the hot meals on the cart', 'วางกล่องอาหารร้อนบนรถเข็น', READY_WHY),
    { ...serve('water', DRINKS.water.en, DRINKS.water.th), after: 'load_drinks', early: 'reject' },
    { ...serve('juice', DRINKS.juice.en, DRINKS.juice.th), after: 'load_drinks', early: 'reject' },
    { ...serve('coffee', DRINKS.coffee.en, DRINKS.coffee.th), after: 'fill_pot', early: 'reject' },
    {
      id: 'serve_meal', each: 'mealSeats', action: 'serve_meal', after: 'load_meals', early: 'reject', score: 'passengers',
      text: { en: 'Seat {target}: pre-ordered hot meal', th: 'ที่นั่ง {target}: อาหารร้อนที่สั่งล่วงหน้า' },
      why: { en: 'A hot meal that waits on the cart goes cold.', th: 'อาหารร้อนที่วางรอบนรถเข็นนานจะเย็น' },
    },
    {
      id: 'stow', action: 'stow_cart', after: ['serve_water', 'serve_juice', 'serve_coffee', 'serve_meal'], early: 'reject', optional: true,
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
