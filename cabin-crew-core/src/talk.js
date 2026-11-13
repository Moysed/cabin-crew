// Talking to passengers: any passenger, any time in the flight, from a short menu of questions.
// Every passenger has a mood and a reason to travel, fixed by the flight's seed. A few of them also have a small
// problem they keep to themselves until a crew member asks (cold, thirsty, feeling sick, scared of flying, a tight
// connection): found by asking, solved by the right thing (a blanket, water, a sick bag, a calm word).
// Real practice: crew walk the cabin and check in on passengers; small needs found early stop complaints,
// and a passenger who feels unwell or panics is far easier to help early.
// Thai text: no commas (line breaks or spaces).

/** What a crew member can say. give: hand over what you hold (item). */
export const QUESTIONS = ['greet', 'need', 'trip', 'reassure', 'give'];

/** The hidden problems. from: the phase they start in (before it they are fine); item: what solves it (or a word). */
export const CONCERNS = {
  cold: { from: 'cruise', item: 'blanket', label: { en: 'Cold: wants a blanket', th: 'หนาว อยากได้ผ้าห่ม' } },
  thirsty: { from: 'cruise', item: 'water', label: { en: 'Thirsty: wants water', th: 'คอแห้ง อยากได้น้ำ' } },
  unwell: { from: 'cruise', item: 'sickbag', label: { en: 'Feels sick: needs a sick bag', th: 'คลื่นไส้ ต้องการถุงอาเจียน' } },
  nervous: { from: 'boarding', item: 'reassure', label: { en: 'Scared of flying: needs calming', th: 'กลัวเครื่องบิน ต้องการคนปลอบ' } },
  connection: { from: 'cruise', item: 'reassure', label: { en: 'Tight connection: worried', th: 'ต่อเครื่องกระชั้น กังวลอยู่' } },
};
const CONCERN_COUNT = 4;

const MOODS = ['friendly', 'chatty', 'quiet', 'grumpy'];
const TRIPS = ['home', 'beach', 'work', 'grandkids', 'wedding', 'first', 'concert'];

const S = (en, th) => ({ en, th });
const LINES = {
  greet: {
    friendly: S("Hi! I'm good, thanks.", 'สวัสดี สบายดี ขอบคุณนะ'),
    chatty: S('Great! First time flying with you. Love the scarf.', 'ดีมากเลย บินกับสายการบินนี้ครั้งแรก ผ้าพันคอสวยนะ'),
    quiet: S('Fine. Thanks.', 'ก็ดี ขอบคุณ'),
    grumpy: S("It'd be better if this seat leaned back further.", 'จะดีกว่านี้ถ้าเบาะเอนได้มากกว่านี้'),
  },
  hint: { // a greeting from someone with a problem: they let it slip
    cold: S("Okay... it's a bit chilly in here though.", 'ก็โอเค แต่หนาวนิดหน่อยนะ'),
    thirsty: S('Fine, just a very dry throat.', 'ก็ดี แค่คอแห้งมากเลย'),
    unwell: S('Not great. My stomach feels a bit off.', 'ไม่ค่อยดี รู้สึกคลื่นไส้นิดหน่อย'),
    nervous: S("Honestly? I'm really scared of flying.", 'บอกตรงๆ กลัวเครื่องบินมากเลย'),
    connection: S('Stressed. My connection is really tight.', 'เครียดอยู่ ต่อเครื่องเวลากระชั้นมาก'),
  },
  ask: { // "is there anything I can get you?" from someone with a problem
    cold: S('Could I have a blanket, please?', 'ขอผ้าห่มผืนหนึ่งได้ไหม'),
    thirsty: S('Some water would be lovely.', 'ขอน้ำเปล่าแก้วหนึ่งได้ไหม'),
    unwell: S('I might need a sick bag...', 'อาจต้องใช้ถุงอาเจียนนะ'),
    nervous: S('Can you tell me those noises are normal?', 'บอกหน่อยได้ไหมว่าเสียงพวกนี้ปกติ'),
    connection: S('Will I make my connecting flight?', 'จะทันต่อเครื่องไหม'),
  },
  none: { // nothing needed
    friendly: S("I'm all good, thank you!", 'ไม่เป็นไร ขอบคุณนะ'),
    chatty: S("Nothing, but thanks for asking! You're all so nice.", 'ไม่ต้องหรอก แต่ขอบคุณที่ถามนะ ลูกเรือใจดีกันทุกคนเลย'),
    quiet: S('No.', 'ไม่ต้อง'),
    grumpy: S('A bigger seat. Kidding. No.', 'ขอที่นั่งใหญ่กว่านี้ ล้อเล่น ไม่ต้อง'),
  },
  trip: {
    home: S('Going home after six months away.', 'กลับบ้านหลังจากไปทำงานมาหกเดือน'),
    beach: S("Beach holiday! I can't wait.", 'ไปเที่ยวทะเล รอไม่ไหวแล้ว'),
    work: S('A work meeting. Nothing exciting.', 'ไปประชุมงาน ไม่มีอะไรน่าตื่นเต้น'),
    grandkids: S('Visiting my grandkids.', 'ไปเยี่ยมหลานๆ'),
    wedding: S("My sister's wedding!", 'ไปงานแต่งพี่สาว'),
    first: S('My first trip abroad!', 'เที่ยวต่างประเทศครั้งแรก'),
    concert: S('A concert. Front row tickets!', 'ไปดูคอนเสิร์ต ได้บัตรแถวหน้าด้วย'),
  },
  calmed: {
    nervous: S('Thank you... that really helps.', 'ขอบคุณนะ ค่อยรู้สึกดีขึ้นเยอะเลย'),
    connection: S("Okay. If the ground staff know I'll relax.", 'โอเค ถ้าพนักงานภาคพื้นรู้แล้วก็สบายใจ'),
  },
  calmTurbulence: S("Okay. I'll keep my belt on.", 'โอเค จะคาดเข็มขัดไว้ตลอด'),
  calmNone: {
    friendly: S("I wasn't worried, but thanks!", 'ไม่ได้กังวลอะไรนะ แต่ขอบคุณ'),
    chatty: S("Oh I'm fine! Is it always this smooth?", 'สบายดี บินนิ่งแบบนี้ตลอดเลยเหรอ'),
    quiet: S('Okay.', 'โอเค'),
    grumpy: S('Why? Should I be worried?', 'ทำไม ต้องกังวลอะไรเหรอ'),
  },
  thanks: {
    blanket: S("Oh that's so much better. Thank you!", 'อุ่นขึ้นเยอะเลย ขอบคุณมาก'),
    water: S('Perfect. Thanks!', 'ชื่นใจเลย ขอบคุณ'),
    sickbag: S("Thanks... hopefully I won't need it.", 'ขอบคุณ หวังว่าจะไม่ต้องใช้นะ'),
  },
  notNeeded: S("Oh... I don't need that, thanks.", 'อ้อ ไม่ต้องหรอก ขอบคุณ'),
  nothingInHand: S('Sorry?', 'อะไรนะ'),
};

const WHY = {
  title: S('Checking in on passengers', 'ดูแลผู้โดยสาร'),
  missed: (c) => ({
    cold: S('was cold all flight and nobody asked', 'หนาวทั้งเที่ยวบินแต่ไม่มีใครถาม'),
    thirsty: S('was thirsty and nobody asked', 'คอแห้งแต่ไม่มีใครถาม'),
    unwell: S('felt sick and had no sick bag', 'คลื่นไส้แต่ไม่ได้ถุงอาเจียน'),
    nervous: S('was scared of flying and nobody calmed them', 'กลัวเครื่องบินแต่ไม่มีใครปลอบ'),
    connection: S('worried about a connection the whole way', 'กังวลเรื่องต่อเครื่องตลอดทาง'),
  }[c]),
  foundOnly: S('found but not solved', 'รู้แล้วแต่ไม่ได้ช่วย'),
  why: S('Crew walk the cabin and check in on passengers. Small needs found early stop complaints, and someone who feels unwell or panics is far easier to help early.',
    'ลูกเรือต้องเดินดูและถามไถ่ผู้โดยสาร ความต้องการเล็กๆ ที่เจอเร็วช่วยกันเรื่องร้องเรียน และคนที่ไม่สบายหรือตื่นตระหนกช่วยได้ง่ายกว่าถ้าเจอเร็ว'),
};

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The passengers' side of talking, for one flight.
 * passengers: the seats taken; busy: seats already in some other trouble (no hidden problem for them);
 * phases: the phase ids in order.
 */
export function createTalk(seed, passengers, busy = [], phases = []) {
  const rand = mulberry32((seed ^ 0x5eed7a1c) >>> 0);
  const people = new Map(passengers.map((seat) => [seat, {
    mood: MOODS[Math.floor(rand() * MOODS.length)],
    trip: TRIPS[Math.floor(rand() * TRIPS.length)],
    concern: null, found: false, solved: false,
  }]));
  const free = passengers.filter((s) => !busy.includes(s));
  const kinds = Object.keys(CONCERNS);
  for (let i = 0; i < CONCERN_COUNT && free.length; i++) {
    const seat = free.splice(Math.floor(rand() * free.length), 1)[0];
    people.get(seat).concern = kinds[Math.floor(rand() * kinds.length)];
  }
  const order = (id) => phases.indexOf(id);
  const active = (p, phase) => p.concern && !p.solved && order(phase) >= order(CONCERNS[p.concern].from);

  return {
    has: (seat) => people.has(seat),
    /**
     * A crew member says something to a passenger. phase: the current phase id; turbulence: is it bumpy;
     * item: what they hold (for give). Returns { line, kind: 'said' | 'given' | 'kept', found?, solved? }.
     */
    ask(seat, q, { phase, turbulence = false, item = null } = {}) {
      const p = people.get(seat);
      if (!p) return null;
      const on = active(p, phase);
      const c = p.concern;
      switch (q) {
        case 'greet':
          if (on) { p.found = true; return { line: LINES.hint[c], kind: 'said', found: c }; }
          return { line: LINES.greet[p.mood], kind: 'said' };
        case 'need':
          if (on) { p.found = true; return { line: LINES.ask[c], kind: 'said', found: c }; }
          return { line: LINES.none[p.mood], kind: 'said' };
        case 'trip':
          return { line: LINES.trip[p.trip], kind: 'said' };
        case 'reassure':
          if (on && CONCERNS[c].item === 'reassure') { p.found = true; p.solved = true; return { line: LINES.calmed[c], kind: 'said', solved: c }; }
          if (turbulence) return { line: LINES.calmTurbulence, kind: 'said' };
          return { line: LINES.calmNone[p.mood], kind: 'said' };
        case 'give':
          if (!item) return { line: LINES.nothingInHand, kind: 'kept' };
          if (on && CONCERNS[c].item === item) { p.found = true; p.solved = true; return { line: LINES.thanks[item], kind: 'given', solved: c }; }
          return { line: LINES.notNeeded, kind: 'kept' };
        default:
          return null;
      }
    },
    /** The problems a crew member has found (for the screens): [{ seat, kind, label, item, solved }]. */
    known: () => [...people].filter(([, p]) => p.found).map(([seat, p]) => ({ seat, kind: p.concern, label: CONCERNS[p.concern].label, item: CONCERNS[p.concern].item, solved: p.solved })),
    /** At the end: how well the cabin was looked after (null if nobody had a problem), and the rows for the debrief. */
    report(t = null) {
      const all = [...people].filter(([, p]) => p.concern);
      const rows = all.filter(([, p]) => !p.solved).map(([seat, p]) => ({
        key: `talk/${seat}`, t, procedure: WHY.title, status: 'missed', critical: false, why: WHY.why,
        what: p.found
          ? { en: `${seat}: ${CONCERNS[p.concern].label.en}, ${WHY.foundOnly.en}`, th: `${seat} ${CONCERNS[p.concern].label.th} ${WHY.foundOnly.th}` }
          : { en: `${seat} ${WHY.missed(p.concern).en}`, th: `${seat} ${WHY.missed(p.concern).th}` },
      }));
      return { care: all.length ? all.filter(([, p]) => p.solved).length / all.length : null, rows, total: all.length };
    },
  };
}
