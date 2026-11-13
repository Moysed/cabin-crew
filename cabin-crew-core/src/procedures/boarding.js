// Boarding: three things that go wrong while passengers come on.
// Passengers are named by their seat ("5A"). {target} shows that name.

// The passengers in the exit row must be able and willing to open the exit.
// ctx: exitRow (seats in the exit row), unfit (the ones who must move), names
export const exitRowBriefing = {
  id: 'exit_row',
  title: { en: 'Exit row briefing', th: 'บรีฟแถวทางออกฉุกเฉิน' },
  steps: [
    {
      id: 'brief', each: 'exitRow', action: 'brief_exit_row',
      text: { en: 'Ask seat {target}: are you willing and able to open the exit?', th: 'ถามที่นั่ง {target}: ยินดีและสามารถเปิดทางออกได้ไหม' },
      why: {
        en: 'In an evacuation this passenger opens the exit before any crew member can get there.',
        th: 'ตอนอพยพ ผู้โดยสารคนนี้คือคนเปิดทางออกก่อนที่ลูกเรือจะไปถึง',
      },
    },
    {
      id: 'move', each: 'unfit', action: 'reseat_passenger', after: 'brief', early: 'reject', weight: 2,
      text: { en: 'Move the passenger in {target} out of the exit row', th: 'ย้ายผู้โดยสารที่นั่ง {target} ออกจากแถวทางออก' },
      why: {
        en: 'A child, or someone who cannot or will not open the exit, blocks the way out for everyone behind them.',
        th: 'เด็กหรือคนที่เปิดทางออกไม่ได้หรือไม่ยินดี จะขวางทางออกของทุกคนที่อยู่ข้างหลัง',
      },
    },
  ],
  never: [
    {
      id: 'moved_fit', action: 'reseat_passenger', only: 'fit', penalty: 0.1, score: 'passengers',
      text: { en: 'Moved an exit row passenger who was fit to sit there', th: 'ย้ายผู้โดยสารแถวทางออกที่นั่งตรงนั้นได้อยู่แล้ว' },
      why: { en: 'They were willing and able. Moving them helped nobody.', th: 'เขายินดีและทำได้ การย้ายไม่ได้ช่วยใครเลย' },
    },
  ],
};

// Two passengers, one seat. Read both boarding passes before moving anyone.
// ctx: parties (the two passenger ids), wrong (the one in the wrong place), right (the other one), names
export const seatMixup = {
  id: 'seat_mixup',
  title: { en: 'Two passengers, one seat', th: 'ผู้โดยสารสองคน ที่นั่งเดียว' },
  steps: [
    {
      id: 'pass', each: 'parties', action: 'check_boarding_pass', score: 'passengers',
      text: { en: 'Read the boarding pass of {target}', th: 'อ่าน boarding pass ของ {target}' },
      why: {
        en: 'One of them is on the wrong flight, the wrong date or the wrong row. Only the pass says which.',
        th: 'มีคนหนึ่งขึ้นผิดเที่ยวบิน ผิดวัน หรือผิดแถว มีแต่ boarding pass ที่บอกได้ว่าใคร',
      },
    },
    {
      id: 'reseat', each: 'wrong', action: 'reseat_passenger', after: 'pass*', within: 75, score: 'passengers',
      text: { en: 'Show {target} to the right seat', th: 'พา {target} ไปที่นั่งที่ถูกต้อง' },
      why: {
        en: 'A blocked aisle stops boarding for everyone behind and the flight leaves late.',
        th: 'ทางเดินที่ติดขัดทำให้ทุกคนข้างหลังขึ้นเครื่องไม่ได้ และเที่ยวบินออกช้า',
      },
    },
  ],
  never: [
    {
      id: 'moved_right', action: 'reseat_passenger', only: 'right', penalty: 0.3, score: 'passengers',
      text: { en: 'Moved the passenger who was in the right seat', th: 'ย้ายผู้โดยสารที่นั่งถูกที่อยู่แล้ว' },
      why: { en: 'You guessed instead of reading both passes.', th: 'เราเดาแทนที่จะอ่าน boarding pass ทั้งสองใบ' },
    },
  ],
};

// A bag that will never fit in the bin. It goes in the hold, before the door closes.
export const giantBag = {
  id: 'giant_bag',
  title: { en: 'A bag too big for the cabin', th: 'กระเป๋าใหญ่เกินห้องโดยสาร' },
  steps: [
    {
      id: 'tag', action: 'tag_bag', score: 'passengers',
      text: { en: 'Tag the oversized bag for the hold', th: 'ติดป้ายกระเป๋าใบใหญ่เพื่อส่งลงใต้เครื่อง' },
      why: {
        en: 'The tag is how the passenger gets the bag back at the other end.',
        th: 'ป้ายคือสิ่งที่ทำให้ผู้โดยสารได้กระเป๋าคืนที่ปลายทาง',
      },
    },
    {
      id: 'hold', action: 'bag_to_door', after: 'tag',
      text: { en: 'Hand the bag to the ground staff at door L1', th: 'ส่งกระเป๋าให้พนักงานภาคพื้นที่ประตู L1' },
      why: {
        en: 'A bag that fits nowhere ends up in the aisle or in front of an exit.',
        th: 'กระเป๋าที่ไม่มีที่เก็บจะไปจบที่ทางเดินหรือหน้าทางออก',
      },
    },
  ],
};
