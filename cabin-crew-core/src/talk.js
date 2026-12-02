// Talking to passengers: any passenger, any time in the flight, from a short menu of questions.
// Every passenger is somebody: a voice that fits how they look (a man, a woman, an older man, a child), a mood and
// a reason to travel, all fixed by the flight's seed. A few of them also have a small problem they keep to
// themselves until a crew member asks (cold, thirsty, feeling sick, scared of flying, a tight connection):
// found by asking, solved by the right thing (a blanket, water, a sick bag, a calm word).
// Real practice: crew walk the cabin and check in on passengers; small needs found early stop complaints,
// and a passenger who feels unwell or panics is far easier to help early.
//
// How the lines are written (so they sound like people):
// - several ways to say each thing, and each passenger keeps their own, so a row of people does not repeat itself;
// - people remember: asked the same thing twice they say something else, their story goes on, and someone still
//   waiting for a blanket asks where it is;
// - people answer what was said: tell a cold passenger not to worry and they say they are not worried, just cold;
// - the time matters: boarding, the bumps and the landing each have their own small talk.
// Thai: no commas (line breaks or spaces). {k} {q} {i} are the speaker's own words (see VOICE).

/** What a crew member can say. give: hand over what you hold (item). */
export const QUESTIONS = ['greet', 'need', 'trip', 'reassure', 'give'];

/** The hidden problems. from: the phase they start in (before it they are fine); item: what solves it (or a word). */
export const CONCERNS = {
  cold: { from: 'cruise', item: 'blanket', label: { en: 'Cold: wants a blanket', th: 'หนาว อยากได้ผ้าห่ม' } },
  thirsty: { from: 'cruise', item: 'water', label: { en: 'Thirsty: wants water', th: 'คอแห้ง อยากได้น้ำ' } },
  unwell: { from: 'cruise', item: 'sickbag', label: { en: 'Feels sick: no sick bag in the seat pocket', th: 'คลื่นไส้ ช่องหลังเบาะไม่มีถุงอาเจียน' } },
  nervous: { from: 'boarding', item: 'reassure', label: { en: 'Scared of flying: needs calming', th: 'กลัวเครื่องบิน ต้องการคนปลอบ' } },
  connection: { from: 'cruise', item: 'reassure', label: { en: 'Tight connection: worried', th: 'ต่อเครื่องกระชั้น กังวลอยู่' } },
};
const CONCERN_COUNT = 4;

// moods, as many of each as a cabin of 20 would have: mostly pleasant people, a few grumps
const MOODS = { friendly: 7, chatty: 5, quiet: 5, grumpy: 3 };

/**
 * Who sits where. The six seated passenger models, in the order the screen draws them (passenger-seated-a to f):
 * voice picks the Thai words a speaker uses for themselves, age picks what they might be travelling for.
 */
export const CAST = [
  { voice: 'm', age: 'young' }, // a: a young man in a hoodie
  { voice: 'f', age: 'adult' }, // b: a woman with a bob and a book
  { voice: 'f', age: 'adult' }, // c: a woman with a bun
  { voice: 'm', age: 'adult' }, // d: a man with curly hair
  { voice: 'elder', age: 'elder' }, // e: an older man with glasses
  { voice: 'f', age: 'young' }, // f: a young woman with headphones
];
const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
/** Which of the cast a seat's passenger is (the screen draws that model, the lines use that voice). */
export const castIndex = (seat) => hash(seat) % CAST.length;

// The speaker's own words in Thai: {k} ends a sentence politely, {q} ends a question, {i} is "I" (women mostly leave it out).
const VOICE = {
  m: { k: 'ครับ', q: 'ครับ', i: 'ผม' },
  f: { k: 'ค่ะ', q: 'คะ', i: '' },
  elder: { k: 'ครับ', q: 'ครับ', i: 'ลุง' },
  kid: { k: 'ค่ะ', q: 'คะ', i: 'หนู' },
};

const TRIPS = {
  young: ['beach', 'concert', 'first', 'study', 'friends', 'interview'],
  adult: ['home', 'work', 'wedding', 'reunion', 'move', 'food', 'run', 'anniversary'],
  elder: ['grandkids', 'oldFriends', 'daughter', 'niece', 'hometown'],
  kid: ['grandma', 'sea'],
};

const S = (en, th) => ({ en, th });

// Every line is a list: ways to say the same thing. Each passenger keeps one for the flight.
const LINES = {
  greet: {
    friendly: [
      S('Hi! All good here, thanks.', 'สวัสดี{k} สบายดี ขอบคุณนะ{q}'),
      S('Hello! Yes, nice and comfy.', 'สวัสดี{k} นั่งสบายดีเลย{k}'),
      S('Oh, hi! Doing fine, thank you.', 'อ้อ สวัสดี{k} โอเคดี ขอบคุณ{k}'),
      S('Good, thank you! Smooth flight so far.', 'ดี{k} ขอบคุณ{k} บินนิ่งดีนะ{q}'),
      S("Hi there! Can't complain.", 'สวัสดี{k} ไม่มีอะไรให้บ่นเลย{k}'),
    ],
    chatty: [
      S('Great! First time on this airline. Love the uniform, by the way.', 'ดีมากเลย{k} เพิ่งเคยบินสายนี้ครั้งแรก ชุดลูกเรือสวยดีนะ{q}'),
      S('Really good! I even slept a bit, and I never sleep on planes.', 'ดีเลย{k} เมื่อกี้หลับไปแป๊บนึงด้วย ปกติบนเครื่องไม่เคยหลับได้เลยนะ{q}'),
      S('Lovely, thanks! Do you fly this route a lot?', 'ดีเลย{k} บินเส้นนี้บ่อยไหม{q}'),
      S("Great! I'm halfway through a series on my phone and it's better than I expected.", 'ดี{k} กำลังดูซีรีส์ในมือถือเพลินเลย เรื่องนี้สนุกกว่าที่คิดอีก'),
      S('Lovely! Have you done this job long? I always wanted to try it.', 'ดีมาก{k} ทำงานนี้มานานหรือยัง{q} เคยอยากเป็นลูกเรือเหมือนกัน'),
    ],
    quiet: [
      S('Fine, thanks.', 'ก็ดี{k}'),
      S('Mm. Okay.', 'อืม โอเค{k}'),
      S('Good. Thanks.', 'ดี{k} ขอบคุณ{k}'),
      S('Okay.', 'โอเค{k}'),
      S('All right, thanks.', 'เรื่อยๆ {k}'),
    ],
    grumpy: [
      S("It'd be better if the seat went back a bit more.", 'ก็งั้นๆ แหละ{k} เบาะเอนได้นิดเดียวเอง'),
      S("Legroom's tight. But I'll live.", 'ที่วางขาแคบไปหน่อย{k} แต่ก็ทนได้'),
      S('Could be worse, I suppose.', 'ก็พอไหว{k} ไม่ถึงกับแย่'),
      S("I've been on better flights.", 'เคยบินสบายกว่านี้{k}'),
      S('Tired. Airports wear me out.', 'เหนื่อย{k} แค่ผ่านสนามบินมาก็หมดแรงแล้ว'),
    ],
  },
  greetBoarding: { // while people are still getting on
    friendly: [
      S('Hi! Just settling in.', 'สวัสดี{k} กำลังจัดของอยู่เลย{k}'),
      S('Hello! Found my seat, all good.', 'สวัสดี{k} หาที่นั่งเจอแล้ว{k} เรียบร้อยดี'),
    ],
    chatty: [
      S('Hi! I nearly missed it, the queue at security was mad.', 'สวัสดี{k} เกือบมาไม่ทันแน่ะ คิวตรวจกระเป๋ายาวมากเลย{k}'),
      S('Hello! Are we leaving on time, do you think?', 'สวัสดี{k} เครื่องจะออกตรงเวลาไหม{q}'),
    ],
    quiet: [
      S('Hi.', 'สวัสดี{k}'),
      S('Hello.', 'หวัดดี{k}'),
    ],
    grumpy: [
      S('That queue took forever.', 'ต่อคิวขึ้นเครื่องนานมากเลย{k}'),
      S('Are the bins always this full?', 'ช่องเก็บของเต็มแบบนี้ทุกเที่ยวเลยเหรอ{q}'),
    ],
  },
  greetLanding: {
    friendly: [S('Good, thanks! Nearly there, right?', 'ดี{k} ใกล้ถึงแล้วใช่ไหม{q}')],
    chatty: [S('Great flight! That went so fast.', 'บินสบายมากเลย{k} แป๊บเดียวถึงแล้ว')],
    quiet: [S('Fine. Almost there.', 'ก็ดี{k} ใกล้ถึงแล้ว')],
    grumpy: [S('Landing at last. My back is done.', 'ถึงสักที{k} ปวดหลังไปหมดแล้ว')],
  },
  greetBumpy: { // in turbulence
    friendly: [S('Whoa, bit bumpy! Is this normal?', 'โอ๊ะ สั่นเหมือนกันนะ{q} ปกติใช่ไหม{q}')],
    chatty: [S('Ooh, that was a big one! My drink nearly flew.', 'โห เมื่อกี้สั่นแรงเลย{k} น้ำเกือบหกแน่ะ')],
    quiet: [S('...Bumpy.', '...สั่นนะ{q}')],
    grumpy: [S("Can't the pilot find some smoother air?", 'กัปตันหาทางที่มันนิ่งกว่านี้ไม่ได้เหรอ{q}')],
  },
  greetAgain: { // greeted twice in a row
    friendly: [S('Still good, thanks! Ha.', 'ยังสบายดีเหมือนเดิม{k} ฮ่าๆ')],
    chatty: [S("Even better, with you stopping by again!", 'ดีขึ้นอีก{k} มีคนแวะมาถามบ่อยๆ แบบนี้')],
    quiet: [S('Same as before.', 'เหมือนเดิม{k}')],
    grumpy: [S('You just asked me that.', 'เมื่อกี้ก็เพิ่งถามไปนะ{q}')],
  },
  hint: { // a greeting from someone with a problem: they let it slip
    cold: [
      S("I'm okay... it's a bit chilly in here though.", 'ก็โอเค{k}... แต่แอร์เย็นไปหน่อยนะ{q}'),
      S('Fine, just... is it cold in here, or is it me?', 'ก็ดี{k} แต่ว่า... ตรงนี้หนาวไหม{q} หรือเป็นอยู่คนเดียว'),
    ],
    thirsty: [
      S('Fine, just a really dry throat.', 'ก็ดี{k} แค่คอแห้งมากเลย'),
      S("Okay. The air's so dry up here, isn't it?", 'โอเค{k} แต่อากาศบนเครื่องแห้งจัง คอแห้งไปหมดเลย'),
    ],
    unwell: [
      S("Not great, honestly. My stomach's a bit off.", 'ไม่ค่อยดีเท่าไหร่{k} รู้สึกพะอืดพะอมนิดหน่อย'),
      S('Mm... a little queasy, to be honest.', 'อืม... เวียนหัวนิดหน่อย{k} เหมือนจะคลื่นไส้'),
    ],
    nervous: [
      S("Honestly? I'm terrified of flying.", 'บอกตรงๆ นะ{q} กลัวเครื่องบินมากเลย'),
      S("Um... I really don't like flying. My hands are freezing.", 'เอ่อ... ไม่ชอบขึ้นเครื่องบินเลย{k} มือเย็นไปหมดแล้ว'),
    ],
    connection: [
      S('A bit stressed. My connection is really tight.', 'เครียดนิดหน่อย{k} ต้องต่อเครื่องแล้วเวลากระชั้นมาก'),
      S("Okay, but I keep checking the time. I've got another flight to catch.", 'ก็โอเค{k} แต่นั่งดูนาฬิกาตลอดเลย ต้องไปต่ออีกไฟลต์'),
    ],
  },
  hintAgain: {
    cold: [S('Still freezing, honestly.', 'ยังหนาวอยู่เลย{k}')],
    thirsty: [S('Still parched.', 'ยังคอแห้งอยู่เลย{k}')],
    unwell: [S('Still feeling a bit sick...', 'ยังพะอืดพะอมอยู่เลย{k}...')],
    nervous: [S('Still scared. Sorry.', 'ยังกลัวอยู่เลย{k} ขอโทษนะ{q}')],
    connection: [S('Still worried about that connection.', 'ยังห่วงเรื่องต่อเครื่องอยู่เลย{k}')],
  },
  ask: { // "can I get you anything?" from someone with a problem
    cold: [
      S('Could I get a blanket, please?', 'ขอผ้าห่มสักผืนได้ไหม{q}'),
      S("Do you have a blanket? I'm freezing.", 'มีผ้าห่มไหม{q} หนาวมากเลย'),
    ],
    thirsty: [
      S('Some water would be lovely.', 'ขอน้ำเปล่าหน่อยได้ไหม{q}'),
      S("Yes please, just water. I'm parched.", 'ขอน้ำเปล่าหน่อย{k} คอแห้งมาก'),
    ],
    unwell: [
      S("There's no sick bag in my seat pocket... could I have one?", 'ช่องหลังเบาะไม่มีถุงอาเจียน{k} ขอสักใบได้ไหม{q} เผื่อไว้ก่อน'),
      S("My seat pocket's empty. Do you have one of those paper bags? Just in case.", 'ช่องหลังเบาะว่างเปล่าเลย{k} มีถุงสำหรับอาเจียนไหม{q} เผื่อไม่ไหว'),
    ],
    nervous: [
      S('Can you just tell me those noises are normal?', 'ช่วยบอกหน่อยได้ไหม{q} ว่าเสียงพวกนี้มันปกติ'),
      S("Not really a thing... just tell me we'll be okay?", 'ไม่ได้อยากได้อะไร{k} แค่อยากให้มีคนบอกว่าไม่เป็นไร'),
    ],
    connection: [
      S('Not unless you can land us early! Will I make my connection?', 'ถ้าช่วยให้ถึงเร็วขึ้นได้ก็ดี{k} จะต่อเครื่องทันไหม{q}'),
      S("Do you know if we're on time? My next flight is right after.", 'เครื่องถึงตรงเวลาไหม{q} ต้องไปต่ออีกไฟลต์ทันทีเลย'),
    ],
  },
  waiting: { // asked again, and the thing has not come
    cold: [S('Any luck with that blanket?', 'ผ้าห่มได้หรือยัง{q}')],
    thirsty: [S('Is the water coming?', 'น้ำยังไม่มาเลย{k}')],
    unwell: [S('That bag, when you can... sooner is better.', 'ถุงได้หรือยัง{q} เริ่มจะไม่ไหวแล้ว')],
    nervous: [S("I just need someone to say it's fine.", 'แค่อยากได้ยินว่าทุกอย่างปกติ{k}')],
    connection: [S('Any news about my connection?', 'เรื่องต่อเครื่องพอมีข่าวบ้างไหม{q}')],
  },
  none: { // nothing needed
    friendly: [
      S("I'm all good, thank you!", 'ไม่เป็นไร{k} ขอบคุณ{k}'),
      S('Nothing right now, thanks.', 'ตอนนี้ยังไม่รับอะไร{k} ขอบคุณนะ{q}'),
      S('All set here!', 'เรียบร้อยดี{k} ไม่ต้องห่วง'),
      S("No, I'm fine for now. Thank you for asking.", 'ยังไม่ต้อง{k} ขอบคุณที่ถามนะ{q}'),
    ],
    chatty: [
      S("Nothing, but thanks for asking! You're all so nice.", 'ไม่ต้องหรอก{k} แต่ขอบคุณที่ถามนะ{q} ลูกเรือน่ารักกันทุกคนเลย'),
      S("I'm fine! Unless you've got a spare upgrade, ha.", 'ไม่มีอะไร{k} นอกจากจะมีอัปเกรดที่นั่งแจก ฮ่าๆ'),
      S('No no, I am good. You must be on your feet all day!', 'ไม่ต้อง{k} สบายดี เดินทั้งวันแบบนี้เมื่อยแย่เลยนะ{q}'),
      S('Not a thing! Well, maybe your secret for smiling all day.', 'ไม่มีเลย{k} อยากรู้แค่ว่าทำไมยิ้มได้ทั้งวันแบบนี้'),
    ],
    quiet: [
      S('No, thanks.', 'ไม่ต้อง{k}'),
      S("I'm fine.", 'ไม่เป็นไร{k}'),
      S('Nothing, thanks.', 'ไม่รับ{k} ขอบคุณ'),
      S("I'm okay.", 'โอเคอยู่{k}'),
    ],
    grumpy: [
      S('A bigger seat. Kidding. No.', 'ขอเบาะใหญ่กว่านี้ได้ไหมล่ะ{q} ล้อเล่น ไม่ต้องหรอก'),
      S('Some peace and quiet. So, no.', 'ขอความสงบ{k} ก็คือไม่ต้อง'),
      S("No. I'll ring if I do.", 'ไม่ต้อง{k} มีอะไรเดี๋ยวกดเรียกเอง'),
      S('No. Just wake me when we land.', 'ไม่ต้อง{k} ถึงแล้วค่อยปลุกก็พอ'),
    ],
  },
  noneAgain: {
    friendly: [S('Still fine, really! Thanks.', 'ยังไม่รับอะไรจริงๆ {k} ขอบคุณ{k}')],
    chatty: [S("You're sweet, but honestly I'm fine!", 'ใจดีจัง{k} แต่ไม่เป็นไรจริงๆ')],
    quiet: [S('Still no.', 'ยังไม่ต้อง{k}')],
    grumpy: [S("I said I'm fine.", 'บอกแล้วไง{q} ว่าไม่ต้อง')],
  },
  // why they travel: what they say first, then what they add if you ask on (quiet and grumpy people stop at one)
  trip: {
    home: [[S('Heading home. Six months away for work.', 'กลับบ้าน{k} ไปทำงานต่างจังหวัดมาหกเดือน'), S("First thing I'm doing is eating my mum's cooking.", 'ถึงบ้านปุ๊บจะกินข้าวฝีมือแม่ก่อนเลย{k}')]],
    beach: [[S('Holiday! A week by the sea.', 'ไปเที่ยว{k} ไปทะเลหนึ่งอาทิตย์'), S('No plan at all. Just sleep and eat and swim.', 'ไม่มีแผนอะไรเลย{k} นอน กิน แล้วก็เล่นน้ำ')]],
    work: [[S('Work. Two days of meetings and straight back.', 'ไปทำงาน{k} ประชุมสองวันแล้วก็กลับเลย'), S('I never get to see the city. Just the hotel and the office.', 'ไม่เคยได้เที่ยวเลย{k} เห็นแต่โรงแรมกับห้องประชุม')]],
    wedding: [[S("My sister's getting married!", 'ไปงานแต่งพี่สาว{k}'), S("I'm giving a speech. Haven't written a word yet.", 'ต้องขึ้นพูดบนเวทีด้วย{k} ยังไม่ได้เตรียมอะไรเลย')]],
    concert: [[S("A concert! I've waited two years for this.", 'ไปดูคอนเสิร์ต{k} รอมาสองปีแล้ว'), S('Front row tickets. I nearly cried when I got them.', 'ได้บัตรแถวหน้าด้วยนะ{q} ตอนกดได้แทบร้องไห้')]],
    first: [[S("It's my first time on a plane!", 'ขึ้นเครื่องบินครั้งแรกเลย{k}'), S('I checked my boarding pass about ten times this morning.', 'เมื่อเช้าเช็ก boarding pass ไปสิบรอบได้{k} กลัวลืม')]],
    study: [[S('Going back to uni. Term starts Monday.', 'กลับไปเรียน{k} เปิดเทอมวันจันทร์นี้แล้ว'), S("I haven't touched the holiday reading. Don't tell anyone.", 'การบ้านปิดเทอมยังไม่ได้แตะเลย{k} อย่าบอกใครนะ{q}')]],
    reunion: [[S('Meeting old university friends. Ten years since we were all together.', 'ไปเจอเพื่อนสมัยมหาลัย{k} ไม่ได้เจอกันครบแก๊งมาสิบปีแล้ว'), S("They all have kids now. I'm the only one who hasn't changed, ha.", 'ตอนนี้ทุกคนมีลูกกันหมดแล้ว{k} เหลือ{i}คนเดียวที่ยังเหมือนเดิม ฮ่าๆ')]],
    move: [[S('Moving, actually. New job, new city.', 'ย้ายที่ทำงาน{k} ได้งานใหม่ในเมืองใหม่'), S('Everything I own is in two suitcases down below. Feels strange.', 'ของทั้งชีวิตอยู่ในกระเป๋าสองใบใต้ท้องเครื่อง{k} รู้สึกแปลกๆ เหมือนกัน')]],
    food: [[S('A food trip! I have a list of twelve places.', 'ไปตะลอนกิน{k} จดร้านไว้สิบสองร้านแล้ว'), S("Three days. I did the maths, that's four meals a day.", 'ไปแค่สามวัน{k} คิดแล้วต้องกินวันละสี่มื้อ')]],
    run: [[S("I'm running a marathon on Sunday.", 'ไปวิ่งมาราธอนวันอาทิตย์นี้{k}'), S('My first one. I just want to finish before they pack up.', 'ครั้งแรกเลย{k} ขอแค่เข้าเส้นชัยก่อนเขาเก็บงานก็พอ')]],
    friends: [[S('A trip with my friends. They flew out yesterday.', 'ไปเที่ยวกับเพื่อน{k} เพื่อนไปรอกันตั้งแต่เมื่อวานแล้ว'), S("I had an exam, so I'm the late one. They keep sending me photos.", 'ติดสอบเลยต้องตามไปทีหลัง{k} เพื่อนส่งรูปมาอวดไม่หยุดเลย')]],
    interview: [[S('A job interview, tomorrow morning.', 'ไปสัมภาษณ์งานพรุ่งนี้เช้า{k}'), S("I've practised my answers about a hundred times.", 'ซ้อมตอบคำถามมาเป็นร้อยรอบแล้ว{k}')]],
    anniversary: [[S('Our anniversary trip. Ten years!', 'ไปเที่ยวฉลองครบรอบแต่งงานสิบปี{k}'), S('My other half is flying in from another city. We meet at the airport.', 'แฟนบินมาจากอีกเมือง{k} นัดเจอกันที่สนามบินเลย')]],
  },
  tripDone: {
    friendly: [S("That's the whole story, really!", 'เล่าหมดแล้ว{k} ฮ่าๆ')],
    chatty: [S("I could go on, but you've got a whole cabin to look after!", 'เล่าได้อีกยาวเลย{k} แต่เดี๋ยวจะไม่ได้ไปดูแลคนอื่น')],
    quiet: [S("That's all.", 'ก็แค่นั้น{k}'), S('Nothing much else.', 'ไม่มีอะไรมาก{k}')],
    grumpy: [S("That's all there is to it.", 'ก็แค่นั้นแหละ{k} ไม่มีอะไรน่าเล่า'), S("That's enough about me.", 'พอแล้ว{k} ขอพักหน่อย')],
  },
  calmed: {
    nervous: [
      S('Thank you... that really helps.', 'ขอบคุณนะ{q}... ค่อยยังชั่วขึ้นเยอะเลย'),
      S("Okay. Okay. If you're calm then I'm calm.", 'โอเค{k}... เห็นลูกเรือนิ่งๆ แบบนี้ก็ค่อยอุ่นใจ'),
    ],
    connection: [
      S("Oh, that's a relief. Thank you.", 'โล่งใจไปเยอะเลย{k} ขอบคุณมาก{k}'),
      S('Thanks for checking. At least I know what to do when we land.', 'ขอบคุณที่ช่วยเช็กให้{k} อย่างน้อยก็รู้แล้วว่าลงไปต้องทำยังไง'),
    ],
  },
  // told not to worry before anyone asked what is wrong
  blurt: {
    cold: [S("I'm not worried. I'm just cold.", 'ไม่ได้กังวล{k} แค่หนาว')],
    thirsty: [S('Not worried, just thirsty!', 'ไม่ได้กังวลอะไร{k} แค่คอแห้ง')],
    unwell: [S("It's not nerves... I feel sick.", 'ไม่ได้กลัว{k}... แต่คลื่นไส้')],
    connection: [S("Easy for you to say. I'm about to miss my connection.", 'ไม่กังวลได้ไง{q} จะต่อเครื่องไม่ทันอยู่แล้ว')],
  },
  calmTurbulence: {
    friendly: [S("Okay. Belt's on!", 'โอเค{k} คาดเข็มขัดไว้แล้ว')],
    chatty: [S('Good to know! I thought the wing was coming off, ha.', 'ค่อยยังชั่ว{k} นึกว่าปีกจะหลุดซะแล้ว ฮ่าๆ')],
    quiet: [S('Okay.', 'โอเค{k}')],
    grumpy: [S("Fine. Belt's on. Happy?", 'คาดแล้ว{k} คาดแล้ว')],
  },
  calmNone: {
    friendly: [
      S("I wasn't worried, but thanks!", 'ไม่ได้กังวลอะไรนะ{q} แต่ขอบคุณ{k}'),
      S("Oh, I'm fine. Not scared at all.", 'สบายดี{k} ไม่ได้กลัวอะไรเลย'),
      S("No worries here. I fly so much I'm used to it.", 'อ๋อ ไม่เป็นไร{k} ขึ้นเครื่องบ่อยจนชินแล้ว'),
    ],
    chatty: [
      S("Oh I'm fine! Is it always this smooth?", 'สบายมาก{k} บินนิ่งแบบนี้ทุกเที่ยวเลยเหรอ{q}'),
      S('Not worried at all! I love flying.', 'ไม่กังวลเลย{k} ชอบขึ้นเครื่องบินจะตาย'),
      S('Me? I can sleep through anything, bumps and all.', 'โอ๊ย สบายมาก{k} ขนาดเครื่องสั่นยังหลับได้เลย'),
    ],
    quiet: [
      S('...Okay.', '...โอเค{k}'),
      S("Mm. I'm not worried.", 'อืม ไม่ได้กังวล{k}'),
      S("It's fine.", 'ไม่เป็นไร{k}'),
    ],
    grumpy: [
      S('Why? Should I be worried?', 'ทำไมเหรอ{q} มีอะไรต้องกังวลหรือเปล่า'),
      S("I'm not worried. I just want to get there.", 'ไม่ได้กังวล{k} แค่อยากให้ถึงเร็วๆ'),
      S('The only thing I worry about is landing late.', 'กังวลอย่างเดียว{k} ว่าจะถึงช้า'),
    ],
  },
  calmAgain: {
    friendly: [S("Really, I'm fine! Ha.", 'สบายดีจริงๆ {k} ฮ่าๆ')],
    chatty: [S("Now you're making me nervous!", 'พูดบ่อยๆ แบบนี้ชักเริ่มกังวลแล้วนะ{q}')],
    quiet: [S('Mm.', 'อืม')],
    grumpy: [S('Now I am worried.', 'ย้ำแบบนี้ชักไม่น่าไว้ใจแล้วนะ{q}')],
  },
  thanks: {
    blanket: [
      S("Oh, that's so much better. Thank you!", 'อุ่นขึ้นเยอะเลย{k} ขอบคุณมาก{k}'),
      S('Ahh. Lovely. Thanks!', 'โอ๊ย ค่อยยังชั่ว ขอบคุณนะ{q}'),
    ],
    water: [
      S('Perfect. Thank you!', 'ชื่นใจเลย{k} ขอบคุณ{k}'),
      S('Oh, I needed that. Thanks.', 'กำลังอยากได้พอดีเลย{k} ขอบคุณนะ{q}'),
    ],
    sickbag: [
      S("Thanks... hopefully I won't need it.", 'ขอบคุณ{k}... หวังว่าจะไม่ต้องใช้นะ{q}'),
      S('Thank you. Just having it helps.', 'ขอบคุณ{k} มีไว้ใกล้มือก็อุ่นใจขึ้น'),
    ],
  },
  after: { // greeted again once their problem is solved
    cold: [S('So much warmer now. Thanks again!', 'อุ่นแล้ว{k} ขอบคุณอีกทีนะ{q}')],
    thirsty: [S('Much better now, thanks.', 'ดีขึ้นแล้ว{k} หายคอแห้งแล้ว')],
    unwell: [S('A bit better, I think. Thanks for checking.', 'ดีขึ้นนิดนึงแล้ว{k} ขอบคุณที่แวะมาดูนะ{q}')],
    nervous: [S('Better. Thank you for stopping by.', 'ดีขึ้นแล้ว{k} ขอบคุณที่แวะมาคุยด้วยนะ{q}')],
    connection: [S('More relaxed now. Thanks again.', 'สบายใจขึ้นแล้ว{k} ขอบคุณอีกครั้ง{k}')],
  },
  wrongItem: { // handed the wrong thing while they need another
    cold: [S("Oh, not that... a blanket is what I'm after.", 'เอ่อ ไม่ใช่อันนี้{k} อยากได้ผ้าห่มมากกว่า')],
    thirsty: [S("Oh... I'd just like some water, really.", 'เอ่อ... ขอเป็นน้ำเปล่าดีกว่า{k}')],
    unwell: [S('Not that... a sick bag, please. Quickly.', 'ไม่ใช่{k}... ขอถุงอาเจียนดีกว่า เร็วหน่อยนะ{q}')],
    nervous: [S("That's kind, but I don't need a thing. I'm just scared.", 'ขอบคุณ{k} แต่ไม่ได้อยากได้ของ แค่กลัว')],
    connection: [S("Thanks, but it's my connection I'm worried about.", 'ขอบคุณ{k} แต่ที่ห่วงคือเรื่องต่อเครื่อง')],
  },
  notNeeded: {
    friendly: [S("Oh, that's not for me. Thanks though!", 'อ้อ ไม่ได้ขอ{k} ขอบคุณนะ{q}')],
    chatty: [S('Oh! Not mine. Maybe another row?', 'อ้าว ไม่ใช่ของตรงนี้{k} น่าจะเป็นแถวอื่นนะ{q}')],
    quiet: [S('Not mine.', 'ไม่ได้ขอ{k}')],
    grumpy: [S("I didn't ask for that.", 'ไม่ได้สั่ง{k}')],
  },
  nothingInHand: [S('Sorry?', 'อะไรนะ{q}')],
};

// An older man talks his own way (he calls himself uncle and the crew "child"): where he has a line it is used,
// anywhere else he says the lines above.
const ELDER = {
  greet: {
    friendly: [
      S('Very well, thank you, dear.', 'ลุงสบายดี ขอบใจนะลูก'),
      S('All fine. You young people work so hard.', 'สบายดี พวกหนูทำงานกันเหนื่อยแย่เลยนะ'),
      S('Fine, thank you. These seats are softer than I remember.', 'สบายดี{k} เบาะนุ่มกว่าที่ลุงจำได้อีกนะ'),
    ],
    chatty: [
      S('Good, good. In my day you dressed up to fly, you know.', 'ดีๆ สมัยลุงหนุ่มๆ ขึ้นเครื่องบินทีต้องแต่งตัวเต็มยศเลยนะ'),
      S('Fine, fine. How old is the captain? They all look so young now.', 'สบายดี กัปตันอายุเท่าไหร่ล่ะเนี่ย เดี๋ยวนี้ดูเด็กกันไปหมด'),
    ],
    grumpy: [S("My knees don't like these seats.", 'เข่าลุงไม่ค่อยถูกกับเบาะแบบนี้เลย')],
  },
  none: {
    friendly: [
      S('Nothing, dear. Thank you.', 'ไม่ต้องหรอกลูก ขอบใจนะ'),
      S("I'm fine, dear. Go and look after the others.", 'ลุงไม่เป็นไร ไปดูคนอื่นเถอะลูก'),
      S('Not a thing. Thank you for asking.', 'ไม่ต้องหรอก ขอบใจที่ถามนะ'),
    ],
  },
  calmNone: { friendly: [S('At my age not much scares me, dear.', 'อายุปูนนี้แล้ว ไม่ค่อยมีอะไรให้กลัวแล้วลูก')] },
  trip: {
    grandkids: [[S('Off to see my grandchildren.', 'ลุงไปเยี่ยมหลาน{k}'), S('The little one just started walking. I have to see it for myself.', 'คนเล็กเพิ่งหัดเดินได้ ต้องไปดูให้เห็นกับตา')]],
    oldFriends: [[S('A trip with old friends. Temples and good food.', 'ไปเที่ยวกับเพื่อนเก่า{k} ไหว้พระแล้วก็หาของอร่อยกิน'), S("We've gone every year since we retired.", 'ตั้งแต่เกษียณก็ไปด้วยกันทุกปีเลย')]],
    daughter: [[S('Going home. I stayed with my daughter for a month.', 'กลับบ้าน{k} ไปอยู่กับลูกสาวมาเดือนนึง'), S('It was lovely, but I miss my own bed.', 'อยู่กับลูกก็ดีนะ แต่คิดถึงที่นอนตัวเอง')]],
    niece: [[S('My niece is getting married.', 'ไปงานแต่งหลานสาว{k}'), S('I held her the day she was born. Now look.', 'อุ้มมาตั้งแต่วันแรกที่เกิด ตอนนี้จะแต่งงานแล้ว')]],
    hometown: [[S('Back to my home town for the temple fair.', 'กลับบ้านเกิด{k} ไปงานบุญที่วัด'), S("I haven't missed one in forty years.", 'ลุงไม่เคยขาดเลยสี่สิบปีแล้ว')]],
  },
  calmed: { nervous: [S("Thank you. At my age you'd think I'd be used to it.", 'ขอบใจนะลูก แก่ป่านนี้แล้วยังไม่ชินสักที')] },
  thanks: {
    blanket: [S("Ah, that's better. Thank you, dear.", 'อุ่นขึ้นเยอะเลย ขอบใจนะลูก')],
    water: [S('Just what I needed. Thank you.', 'ชื่นใจ ขอบใจนะลูก')],
    sickbag: [S('Thank you, dear. Just in case.', 'ขอบใจนะลูก เผื่อไว้ก่อน')],
  },
};

// A child (the one moved out of the exit row): no moods, just a child.
const KID = {
  greet: [
    S("Hi! This is my second time on a plane!", 'สวัสดีค่ะ หนูขึ้นเครื่องบินครั้งที่สองแล้วนะ'),
    S('Hello! Are you the boss of the plane?', 'สวัสดีค่ะ พี่เป็นหัวหน้าเครื่องบินเหรอคะ'),
  ],
  greetBoarding: [S('Hi! Is the plane going to go really fast?', 'สวัสดีค่ะ เครื่องบินจะวิ่งเร็วมากไหมคะ')],
  greetLanding: [S('Are we there yet?', 'ใกล้ถึงหรือยังคะ')],
  greetBumpy: [S("Whee! It's like a rollercoaster!", 'เย้ เหมือนรถไฟเหาะเลย')],
  greetAgain: [S('Hi again!', 'สวัสดีอีกรอบค่ะ')],
  none: [
    S('No thank you!', 'ไม่เอาค่ะ ขอบคุณค่ะ'),
    S('Can I see where the pilot sits?', 'หนูขอไปดูห้องนักบินได้ไหมคะ'),
  ],
  noneAgain: [S('Still no thank you!', 'ยังไม่เอาค่ะ')],
  trip: {
    grandma: [[S("I'm going to Grandma's house!", 'ไปบ้านคุณยายค่ะ'), S('Grandma has a cat. His name is Mango.', 'บ้านคุณยายมีแมวด้วย ชื่อมะม่วง')]],
    sea: [[S("We're going to the sea!", 'ไปทะเลค่ะ'), S('I brought my swimming goggles.', 'หนูเอาแว่นว่ายน้ำมาด้วย')]],
  },
  tripDone: [S("That's all!", 'หมดแล้วค่ะ')],
  calmTurbulence: [S('Okay! My belt is on tight.', 'ค่ะ หนูคาดเข็มขัดแน่นเลย')],
  calmNone: [S("I'm not scared! I'm brave.", 'หนูไม่กลัวค่ะ หนูเก่ง')],
  calmAgain: [S("I told you, I'm brave!", 'บอกแล้วไงคะ ว่าหนูไม่กลัว')],
  notNeeded: [S("That's not mine.", 'ไม่ใช่ของหนูค่ะ')],
  nothingInHand: [S('Huh?', 'อะไรเหรอคะ')],
};
const OWN = { elder: ELDER, kid: KID };

// The exit row, out loud (Mond 2026-11-24: "unexpected answers, people asking back"). What a passenger says when asked
// if they will open the exit (by what they are: fit, unwilling, injured, the child, the parent), what they say when
// moved, and the parent cutting in when you ask their child.
const EXIT = {
  answer: {
    fit: [
      S('Yes, no problem.', 'ได้{k} ไม่มีปัญหา'),
      S('Sure. Pull the handle, then push the door out?', 'ได้{k} ดึงที่จับแล้วดันประตูออกไปใช่ไหม{q}'),
      S('Yes... is it heavy, though?', 'ได้{k} ว่าแต่ประตูมันหนักไหม{q}'),
      S('Of course. Do I get a free drink for this?', 'ได้อยู่แล้ว{k} แบบนี้ได้น้ำฟรีไหม{q}'),
      S('Yes. I always read the safety card, you know.', 'ได้{k} การ์ดความปลอดภัยอ่านทุกรอบเลยนะ{q}'),
      S('Yes. Wait, do I have to do anything now?', 'ได้{k} เดี๋ยวนะ ตอนนี้ต้องทำอะไรไหม{q}'),
    ],
    unwilling: [
      S("Honestly? I'd rather not. I just wanted the legroom.", 'พูดตรงๆ ไม่อยากรับหน้าที่นี้{k} แค่อยากได้ที่วางขากว้างๆ'),
      S('Me? No, no. Ask someone else.', 'ให้ทำเหรอ{q} ไม่ดีกว่า ให้คนอื่นเถอะ'),
      S("If something happens I'll freeze. I know myself.", 'ถ้ามีอะไรเกิดขึ้นคงทำอะไรไม่ถูก รู้ตัวดี{k}'),
    ],
    injured: [
      S("I'd like to, but my shoulder's still healing. I can't lift much.", 'อยากช่วยนะ{k} แต่ไหล่ยังไม่หายดี ยกของหนักไม่ได้'),
      S('I just had knee surgery. I can barely stand up quickly.', 'เพิ่งผ่าตัดเข่ามา{k} ลุกเร็วๆ ยังไม่ได้เลย'),
    ],
    child: [
      S("I can do it! I'm really strong!", 'หนูทำได้ค่ะ หนูแรงเยอะมาก'),
      S('Is the door going to open in the sky?', 'ประตูจะเปิดตอนบินอยู่เหรอคะ'),
    ],
    parent: [
      S("She's with me. If anything happens I'm grabbing her, not the door.", 'มากับลูก{k} ถ้ามีอะไรเกิดขึ้นคงคว้าลูกก่อน ไม่ใช่ประตู'),
      S("We're together. Can we both sit somewhere else?", 'เรามาด้วยกัน{k} ย้ายไปนั่งที่อื่นด้วยกันได้ไหม{q}'),
    ],
  },
  // the parent, cutting in while you ask their child
  cutIn: [
    S("Sorry, she's seven. She's with me.", 'ขอโทษ{k} ลูกเพิ่งเจ็ดขวบ นั่งมาด้วยกัน'),
    S("She's my daughter. We didn't know these were exit seats.", 'ลูกเอง{k} ตอนจองไม่รู้ว่าเป็นแถวทางออก'),
  ],
  moved: {
    child: [S('Can I have the window seat?', 'หนูขอนั่งริมหน้าต่างได้ไหมคะ'), S('Bye bye, door!', 'บ๊ายบายประตูค่ะ')],
    parent: [S("Thank you. That's much better for us.", 'ขอบคุณมาก{k} แบบนี้ดีกว่าเยอะ'), S('Come on, sweetie. New seats.', 'มาลูก ไปนั่งที่ใหม่กัน')],
    unwilling: [S('Oh, thank goodness. Thanks.', 'โล่งไปที ขอบคุณ{k}'), S('Fine by me. Less pressure.', 'ก็ดี{k} ไม่ต้องกดดัน')],
    injured: [S("That's kind of you. Thank you.", 'ใจดีจัง ขอบคุณมาก{k}')],
    fit: [S('Wait, I said yes. Why are you moving me?', 'เดี๋ยวนะ{k} ก็ตอบว่าได้แล้วนี่ ย้ายทำไม{q}'), S('Hm? But I wanted this seat...', 'อ้าว ก็อยากนั่งตรงนี้นะ{q}')],
  },
  // the parent, when you try to move one of them before you have asked them both
  together: [
    S("No. We stay together. She's not sitting anywhere without me.", 'ไม่ได้{k} เราต้องนั่งด้วยกัน จะให้ลูกไปนั่งคนเดียวไม่ได้'),
    S("Hold on, you're splitting us up? We're a family.", 'เดี๋ยว จะแยกเราเหรอ{q} เรามาด้วยกันนะ{q}'),
  ],
};

// The seat mix-up, out loud (Mond 2026-12-02: "the passenger really hands it over, and reacts"): what they say as they
// hold their boarding pass out to a crew member who comes up to them, what they say while it is read ({s}: the seat
// on it), and once both passes are read: the one who read their pass wrong, and the one who was right all along.
const PASS = {
  offer: [
    S("Here's my boarding pass.", 'นี่{k} boarding pass'),
    S("Here, look. This is my seat.", 'นี่{k} ดูได้เลย ที่นั่ง{i}ตรงนี้'),
    S('Sorry, could you check this? We both have this seat.', 'ขอโทษ{k} ช่วยดูหน่อยได้ไหม{q} ตั๋วเราสองคนที่นั่งเดียวกัน'),
  ],
  read: [
    S('It says {s}, right?', 'ในตั๋วเขียน {s} ใช่ไหม{q}'),
    S('{s}. That is what I was given at check-in.', '{s} {k} ได้มาตอนเช็กอินเลย'),
  ],
  wrong: [
    S("Oh! {s}. I read the row wrong. I'm so sorry.", 'อ้าว {s} นี่นา อ่านแถวผิดเอง ขอโทษนะ{q}'),
    S('Oh no, {s}... Sorry about that, I was in a rush.', 'ตายแล้ว {s} ขอโทษ{k} รีบไปหน่อย'),
  ],
  right: [
    S('See? This one is mine.', 'เห็นไหม{q} ที่นี่ของ{i}'),
    S('Thank you. I thought I was going mad.', 'ขอบคุณ{k} นึกว่าตัวเองดูผิดซะแล้ว'),
  ],
};
/**
 * The seat mix-up's words (key: the figure, "1F" sitting or "stand:1F" in the aisle, whose voice it is; kind: offer |
 * read | wrong | right; seat: the seat on their pass). The same words on every screen: by who they are, not by chance.
 */
export function passLine(key, kind, seat = '') {
  const list = PASS[kind];
  if (!list) return null;
  const voice = CAST[castIndex(key)].voice, line = list[hash(key) % list.length];
  return inVoice({ en: line.en.replace('{s}', seat), th: line.th.replace('{s}', seat) }, voice); // (the seat first: inVoice empties every {x} it has no word for)
}

// Someone next to the one you are talking to cuts in with their own question (nothing to do about it: people).
const CUT_IN = {
  boarding: [
    S('Sorry, is there room up there for my bag?', 'ขอโทษ{k} ข้างบนยังมีที่วางกระเป๋าไหม{q}'),
    S('Excuse me, which way is the toilet?', 'ขอโทษ{k} ห้องน้ำไปทางไหน{q}'),
    S('Are we leaving on time?', 'เครื่องจะออกตรงเวลาไหม{q}'),
  ],
  cruise: [
    S('Sorry, could I get some water too?', 'ขอโทษ{k} ขอน้ำด้วยได้ไหม{q}'),
    S('Is there Wi-Fi on this flight?', 'บนเครื่องมีไวไฟไหม{q}'),
    S('Excuse me, what time do we land?', 'ขอโทษ{k} จะถึงกี่โมง{q}'),
  ],
  bumpy: [
    S("Is this normal? It's getting worse.", 'แบบนี้ปกติไหม{q} สั่นแรงขึ้นเรื่อยๆ'),
    S('Should I put my belt on too?', 'ต้องคาดเข็มขัดด้วยไหม{q}'),
  ],
  landing: [
    S('Can I still use the toilet?', 'ยังเข้าห้องน้ำได้ไหม{q}'),
    S('Will my connection be in the same terminal?', 'ไฟลต์ต่ออยู่อาคารเดียวกันไหม{q}'),
  ],
  kid: [S('Can I talk too?', 'หนูขอคุยด้วยได้ไหมคะ'), S('Are you the pilot?', 'พี่เป็นนักบินเหรอคะ')],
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

/** A line in a speaker's own voice (their Thai words filled in). */
const inVoice = (line, voice) => ({ en: line.en, th: line.th.replace(/\{(\w)\}/g, (_, x) => VOICE[voice][x] ?? '') });

/** The ways to say something: the speaker's own lines if they have any, else the common ones. key: mood, problem, item... */
function pool(voice, cat, key) {
  for (const src of [OWN[voice], LINES]) {
    const node = src?.[cat];
    const list = Array.isArray(node) ? node : node?.[key];
    if (list?.length) return list;
  }
  return null;
}

/** The file a spoken line is in (assets/voice/<key>.mp3): who says it, the language, the words. cyrb53, no crypto (the game computes it too). */
export function voiceKey(voice, lang, text) {
  const str = `${voice}|${lang}|${text}`;
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

/** Every line anyone can say, in every voice that can say it (for tests): [{ voice, cat, en, th }]. */
export function everyLine() {
  const out = [];
  const walk = (node, voice, cat) => {
    if (Array.isArray(node)) { for (const x of node) walk(x, voice, cat); return; }
    if (node && typeof node.en === 'string') { out.push({ voice, cat, ...inVoice(node, voice) }); return; }
    if (node && typeof node === 'object') for (const x of Object.values(node)) walk(x, voice, cat);
  };
  for (const [cat, node] of Object.entries(LINES)) for (const voice of ['m', 'f', 'elder']) walk(node, voice, cat);
  for (const [voice, own] of Object.entries(OWN)) for (const [cat, node] of Object.entries(own)) walk(node, voice, cat);
  // the exit row and the cut-ins: the child's lines in the child's voice, the rest in any grown-up's
  const KIDS = new Set(['exit.answer.child', 'exit.moved.child', 'cutIn.kid']);
  const each = (node, path) => {
    if (Array.isArray(node)) { for (const voice of KIDS.has(path) ? ['kid'] : ['m', 'f', 'elder']) walk(node, voice, path); return; }
    for (const [k, x] of Object.entries(node)) each(x, `${path}.${k}`);
  };
  each(EXIT, 'exit');
  each(CUT_IN, 'cutIn');
  return out;
}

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
  const any = (arr) => arr[Math.floor(rand() * arr.length)];
  // moods, trips and ways of saying things are dealt like cards, not rolled: a cabin then has its mix of people,
  // and two people with the same story or the same words are as rare as the lines allow
  const decks = new Map();
  const deal = (key, cards) => {
    let d = decks.get(key);
    if (!d?.length) {
      d = [...cards];
      for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
      decks.set(key, d);
    }
    return d.pop();
  };
  const moodCards = Object.entries(MOODS).flatMap(([m, n]) => Array(n).fill(m));
  const turn = new Map(); // mood -> how many people of that mood so far
  const people = new Map(passengers.map((seat) => {
    const who = CAST[castIndex(seat)];
    const mood = deal('mood', moodCards);
    const v = turn.get(mood) ?? Math.floor(rand() * 12);
    turn.set(mood, v + 1);
    return [seat, {
      voice: who.voice, mood, trip: deal(who.age, TRIPS[who.age]), kidTrip: any(TRIPS.kid),
      v, // which way of saying things is theirs: the next person of the same mood gets the next way
      cv: 0, // the same, among the people with the same problem
      asked: false, // have they asked for the thing they need (then they wait for it)
      concern: null, found: false, solved: false,
      last: {}, // question -> the phase it was last asked in
      told: 0, // how much of their trip they have told
      thanked: false, // (after their problem is solved) have they said so when greeted
    }];
  }));
  const free = passengers.filter((s) => !busy.includes(s));
  const kinds = Object.keys(CONCERNS);
  for (let i = 0; i < CONCERN_COUNT && free.length; i++) {
    const seat = free.splice(Math.floor(rand() * free.length), 1)[0];
    const p = people.get(seat);
    p.concern = any(kinds);
    p.cv = turn.get(p.concern) ?? Math.floor(rand() * 2);
    turn.set(p.concern, p.cv + 1);
  }
  const order = (id) => phases.indexOf(id);
  const active = (p, phase) => p.concern && !p.solved && order(phase) >= order(CONCERNS[p.concern].from);

  return {
    has: (seat) => people.has(seat),
    /**
     * A crew member says something to a passenger. phase: the current phase id; turbulence: is it bumpy;
     * item: what they hold (for give); kid: this passenger is the child (drawn as one).
     * Returns { line, kind: 'said' | 'given' | 'kept', found?, solved? }.
     */
    ask(seat, q, { phase, turbulence = false, item = null, kid = false } = {}) {
      const p = people.get(seat);
      if (!p) return null;
      const voice = kid ? 'kid' : p.voice;
      const say = (cat, key) => {
        const list = pool(voice, cat, key) ?? pool(voice, 'nothingInHand');
        if (key && key === p.concern || cat === 'thanks') return inVoice(list[p.cv % list.length], voice); // about their problem
        return inVoice(list[(p.v + hash(cat)) % list.length], voice); // (each kind of line starts its round somewhere else)
      };
      const on = active(p, phase);
      const c = p.concern;
      const again = p.last[q] === phase; // the same thing, twice in a row
      p.last[q] = phase;
      switch (q) {
        case 'greet': {
          if (on) {
            const first = !p.found;
            p.found = true;
            return { line: say(first || !again ? 'hint' : 'hintAgain', c), kind: 'said', found: c };
          }
          if (p.solved && !p.thanked) { p.thanked = true; return { line: say('after', c), kind: 'said' }; }
          if (again) return { line: say('greetAgain', p.mood), kind: 'said' };
          if (turbulence) return { line: say('greetBumpy', p.mood), kind: 'said' };
          const cat = phase === 'boarding' || phase === 'doors' ? 'greetBoarding' : phase === 'landing' ? 'greetLanding' : 'greet';
          return { line: say(cat, p.mood), kind: 'said' };
        }
        case 'need': {
          if (on) {
            const first = !p.asked;
            p.found = true; p.asked = true;
            return { line: say(first ? 'ask' : 'waiting', c), kind: 'said', found: c };
          }
          return { line: say(again ? 'noneAgain' : 'none', p.mood), kind: 'said' };
        }
        case 'trip': {
          const trip = kid ? p.kidTrip : p.trip;
          const versions = pool(voice, 'trip', trip);
          const beats = versions[p.v % versions.length];
          const short = !kid && (p.mood === 'quiet' || p.mood === 'grumpy'); // they say one thing and stop
          const n = p.told;
          if (n >= (short ? 1 : beats.length)) return { line: say('tripDone', p.mood), kind: 'said' };
          p.told = n + 1;
          return { line: inVoice(beats[n], voice), kind: 'said' };
        }
        case 'reassure': {
          if (on && CONCERNS[c].item === 'reassure' && (c === 'nervous' || p.found)) {
            p.found = true; p.solved = true;
            return { line: say('calmed', c), kind: 'said', solved: c };
          }
          // not worried, or not about that: they say what is really wrong
          if (on) { p.found = true; return { line: say('blurt', c), kind: 'said', found: c }; }
          if (turbulence) return { line: say('calmTurbulence', p.mood), kind: 'said' };
          return { line: say(again ? 'calmAgain' : 'calmNone', p.mood), kind: 'said' };
        }
        case 'give': {
          if (!item) return { line: say('nothingInHand'), kind: 'kept' };
          if (on && CONCERNS[c].item === item) { p.found = true; p.solved = true; return { line: say('thanks', item), kind: 'given', solved: c }; }
          if (on) { p.found = true; p.asked = true; return { line: say('wrongItem', c), kind: 'kept', found: c }; }
          return { line: say('notNeeded', p.mood), kind: 'kept' };
        }
        default:
          return null;
      }
    },
    /** The exit row out loud: what is said when asked (what: fit | unwilling | injured | child | parent), moved, or cut in. */
    exit(seat, kind, what, kid = false) {
      const p = people.get(seat);
      const voice = kid ? 'kid' : p?.voice ?? 'm', v = p?.v ?? 0;
      const list = kind === 'answer' || kind === 'moved' ? EXIT[kind][what] : EXIT[kind];
      const n = p ? (p.ex = (p.ex ?? -1) + 1) : 0; // (asked twice, they say it another way)
      return list ? inVoice(list[(v + n) % list.length], voice) : null;
    },
    /** Every few times a crew member talks to someone, the person beside them cuts in (null: not this time). */
    cutIn(seat, { phase, turbulence = false, kid = false } = {}) {
      const p = people.get(seat);
      if (!p) return null;
      p.cuts = (p.cuts ?? 0) + 1;
      if ((hash(seat) + p.cuts) % 4 !== 0) return null; // (one time in four, and not the same times for everyone)
      const list = kid ? CUT_IN.kid : turbulence ? CUT_IN.bumpy : phase === 'landing' ? CUT_IN.landing
        : phase === 'boarding' || phase === 'doors' ? CUT_IN.boarding : CUT_IN.cruise;
      return inVoice(list[(p.v + p.cuts) % list.length], kid ? 'kid' : p.voice);
    },
    /** The problems a crew member has found (for the screens): [{ seat, kind, label, item, solved }]. */
    known: () => [...people].filter(([, p]) => p.found).map(([seat, p]) => ({ seat, kind: p.concern, label: CONCERNS[p.concern].label, item: CONCERNS[p.concern].item, solved: p.solved })),
    /** Who has started telling why they travel (the screens then ask them to go on): [seat]. */
    told: () => [...people].filter(([, p]) => p.told > 0).map(([seat]) => seat),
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
