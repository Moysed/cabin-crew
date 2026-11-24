// Pre-flight: every crew member checks the emergency equipment at their own station, and searches their own zone of
// the cabin (the security search: seat pockets, under the seats, the overhead bins, the galleys and lavatories), before
// the Purser tells the Captain the cabin is ready (FSF Cabin Safety Compendium: "pre-flight aircraft checks must be
// accomplished on each flight prior to passenger boarding"; anything found is reported to the flight deck).
// ctx: equipment (item ids like "L1:extinguisher"), defects (the ones that are wrong),
//      ownerOf (item id -> station), names (item id -> display name)
export const equipmentCheck = {
  id: 'equipment_check',
  title: { en: 'Emergency equipment check', th: 'เช็กอุปกรณ์ฉุกเฉิน' },
  steps: [
    {
      id: 'check', each: 'equipment', action: 'check_item', by: 'owner',
      text: { en: 'Check: {target}', th: 'เช็ก: {target}' },
      why: {
        en: 'You can only trust equipment you checked yourself: present, sealed, in date and stowed in its place.',
        th: 'อุปกรณ์ที่ไว้ใจได้คือชิ้นที่เราเช็กเองแล้ว: อยู่ครบ ซีลไม่แตก ไม่หมดอายุ และเก็บถูกที่',
      },
    },
    {
      id: 'search', each: 'zones', action: 'search_zone', by: 'owner',
      text: { en: 'Security search: {target}', th: 'ค้นความปลอดภัย: {target}' },
      why: {
        en: 'Nothing may be on board that nobody can account for. Each crew member searches their own zone before the first passenger arrives.',
        th: 'บนเครื่องต้องไม่มีของที่ไม่รู้ว่าเป็นของใคร ลูกเรือแต่ละคนค้นโซนของตัวเองก่อนผู้โดยสารคนแรกขึ้น',
      },
    },
    {
      id: 'report_defect', each: 'defects', action: 'report_defect', after: 'check', early: 'reject', score: 'teamwork',
      text: { en: 'Report the problem with {target} to the Purser', th: 'แจ้ง Purser ว่า {target} มีปัญหา' },
      why: {
        en: 'A missing or expired item must be replaced before passengers board. Only the Purser can get that done.',
        th: 'อุปกรณ์ที่หายหรือหมดอายุต้องเปลี่ยนก่อนผู้โดยสารขึ้น และคนที่สั่งเปลี่ยนได้คือ Purser',
      },
    },
    {
      id: 'report_ready', action: 'report_cabin_ready', by: 'purser', after: ['check', 'search', 'report_defect'], early: 'critical',
      text: { en: 'Purser tells the Captain: cabin ready for boarding', th: 'Purser แจ้งกัปตัน: ห้องโดยสารพร้อมรับผู้โดยสาร' },
      why: {
        en: 'The Captain relies on this report. Saying "ready" with checks still open is a false report.',
        th: 'กัปตันเชื่อรายงานนี้ ถ้าบอกว่าพร้อมทั้งที่ยังเช็กไม่ครบ ถือเป็นรายงานเท็จ',
      },
    },
  ],
};
