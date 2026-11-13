// Take-off and landing: every crew member is in a jump seat with the harness on, in time.
// ctx: crew (crew ids), names (crew id -> display name).
// seconds: how long the crew have before the aircraft moves.
export const seated = (seconds) => ({
  id: 'seated',
  title: { en: 'Crew seated', th: 'ลูกเรือนั่งประจำที่' },
  steps: [
    {
      id: 'seat', each: 'crew', action: 'sit_jumpseat', by: 'self', within: seconds, late: 'critical',
      text: { en: '{target}: in the jump seat with the harness on', th: '{target}: นั่ง jump seat และรัดสายรัดตัว' },
      why: {
        en: 'Take-off and landing are when accidents happen. A crew member who is hurt cannot run an evacuation.',
        th: 'อุบัติเหตุมักเกิดตอนขึ้นและลง ลูกเรือที่บาดเจ็บจะนำการอพยพไม่ได้',
      },
    },
    {
      id: 'review', each: 'crew', action: 'silent_review', by: 'self', after: 'seat', optional: true, score: 'teamwork',
      text: { en: '{target}: silent review', th: '{target}: ทบทวนในใจ (silent review)' },
      why: {
        en: 'Thirty seconds thinking through your exit and your commands, so you act at once if something goes wrong.',
        th: 'สามสิบวินาทีทบทวนทางออกและคำสั่งของตัวเอง จะได้ลงมือทันทีถ้ามีอะไรผิดพลาด',
      },
    },
  ],
});
