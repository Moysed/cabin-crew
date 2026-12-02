# Cabin Crew — ส่งต่องาน (2 ธ.ค. 2026)

สำหรับน้องฝึกงานที่มารับงานต่อ อ่าน `README.md` ก่อน (repo นี้คืออะไร) แล้วอ่าน `PROTOCOL.md` (client กับห้องคุยกันยังไง)
ไฟล์นี้บอกว่าตอนนี้อะไรรันอยู่ อะไรเพิ่งทำเสร็จ เช็กยังไง และเหลืออะไร
ภาพรวมพร้อมรูป: เปิด `handoff/index.html`

- เวอร์ชันที่ใช้งานอยู่: https://cabin-crew.order-in.workers.dev deploy โดย CI จาก `main`
- Repo (public): https://github.com/Moysed/cabin-crew ดูผล CI ที่ https://github.com/Moysed/cabin-crew/actions
- `main` คือของที่ใช้งานอยู่ งานในหัวข้อ "เพิ่งทำเสร็จ" commit แล้วทั้งหมด (`ec764df`) เพิ่ม CI ใน `7755a9a`
  แก้ใน `35cf9e1` (รอบแรกที่เขียวครบ: test, build, deploy, เช็กเว็บ)

**วิธีทำงานใน repo นี้ (ฉบับย่อ):** แตก branch จาก `main` push branch ตัวเอง เปิด pull request รอ check
`Test and build` เขียว พี่ Mond approve แล้ว merge การ merge จะ deploy ขึ้นเว็บจริงเอง push เข้า `main` ตรงไม่ได้

---

## 1. ติดตั้ง

- Windows, Node 22 และ Microsoft Edge (browser probe ใช้ Edge แบบ headless)
- `cd cabin-crew-web && npm install`
- เปิด dev server: `npx vite --port 5175` แล้วเปิด `http://localhost:5175/?offline=1&lang=th` (หรือ `lang=en`)
  `offline=1` รันทั้งห้องในหน้าเว็บ ไม่ต้องมี server ไม่ต้องมีแว่น เดินด้วย WASD คลิกเพื่อใช้ของ
- ในแว่น Quest: URL เดียวกันผ่านเครือข่าย หรือใช้ตัวที่ deploy แล้ว MR คือแพลตฟอร์มหลัก PC เป็นทางสำรอง
  วัด performance บน Quest เท่านั้น ตัวเลขบน PC ใช้ไม่ได้

## 2. โครงสร้าง repo

| โฟลเดอร์ | คืออะไร |
|---|---|
| `cabin-crew-core/` | กฎของเกมเป็น JS ล้วน: procedure, นาฬิกาเที่ยวบิน, event (`session.js`), คำพูดผู้โดยสาร (`talk.js`) ไม่มี 3D |
| `cabin-crew-web/` | ตัวเกม: client three.js (`src/`), Cloudflare Worker + Durable Object ของห้อง, browser probe (`test/browser/`) |
| `cabin-crew-assets/` | ต้นฉบับโมเดล: `glb/` + `manifest.json` (ขนาด, bounds, origin, socket ของแต่ละโมเดล) |

โมเดลไหลทางเดียว: แก้ใน `cabin-crew-assets/` แล้วรัน `node scripts/sync-models.mjs` ใน `cabin-crew-web`
(copy ไป `assets/models/` พร้อม cache hash) ห้ามแก้ `cabin-crew-web/assets/models/` ด้วยมือ

## 3. เช็กงานยังไง

| เช็ก | คำสั่ง (รันในโฟลเดอร์ที่ระบุ) | ผลที่ควรได้ |
|---|---|---|
| Unit test core | `cabin-crew-core`: `node --test test/*.test.mjs` | ผ่าน 99 |
| Unit test เว็บ | `cabin-crew-web`: `node --test test/*.test.mjs` (**ต้องเปิด dev server ไว้**: `room.test.mjs` เล่นห้องผ่าน WebSocket ที่ :5175 และ `.dev.vars` ต้องมี `CC_DEV=on`) | ผ่าน 40 |
| Build | `cabin-crew-web`: `npx vite build` | built |
| Browser probe | `cabin-crew-web`: `CDP_GPU=1 node test/tools/cdp.mjs "http://localhost:5175/?offline=1&lang=th" test/browser/<probe>.cdp.mjs "../.tmp/<ชื่อ>"` | `... ok` / `PASSED` และมีภาพในโฟลเดอร์ผลลัพธ์ |

ใน Git Bash ถ้า build หรือ `npm` พังเพราะ TLS ให้รัน `unset SSL_CERT_FILE REQUESTS_CA_BUNDLE` ก่อน

Probe คือการทดสอบจริงของงานที่มองเห็นได้ มันเล่นเกมใน Edge แบบ headless (จำลอง controller ผ่าน `game.hand`,
`game.teleport`, `game.look`) แล้วเก็บภาพ **ต้องเปิดดูภาพทุกครั้ง** probe ที่ผ่านพิสูจน์แค่ตัวเลขที่มัน assert
ไฟล์ชั่วคราวใส่ใน `.tmp/` (gitignore แล้ว) ห้ามวางนอก repo

## 4. เพิ่งทำเสร็จ (2 ธ.ค. 2026)

### ก. ผู้โดยสารยื่น boarding pass ให้ (event ที่นั่งซ้ำ)

ผู้โดยสารสองคนอ้างที่นั่งเดียวกัน เล่นเหมือนเหตุการณ์จริง ทีละคน:

1. เดินเข้าไปหาคนใดคนหนึ่ง (ใกล้ไม่เกิน 2 เมตร) เฉพาะคนนั้นที่ตอบสนอง คนยืนหันมาหา คนนั่งวางมือถือแล้วหันมามอง
   ยื่นบัตรมาในมือพร้อมพูด ("ขอโทษค่ะ ช่วยดูหน่อย...")
2. หยิบบัตรจากมือเขา (กด grip) ยกขึ้นค้างไว้ 0.8 วินาทีเพื่ออ่าน เจ้าของบัตรพูดเลขที่นั่งบนบัตร
3. บัตรอยู่ในมือเราจนกว่าจะปล่อย ปล่อยแล้วบัตรกลับไปที่มือเขา
4. อ่านครบสองใบ คนที่ผิดยอมรับว่าอ่านแถวผิด อีกคนตอบกลับ บน PC คลิกอ่านบัตรได้เหมือนเดิม

| ไฟล์ | ทำอะไร |
|---|---|
| `cabin-crew-core/src/talk.js` | ประโยค `PASS` (offer / read / wrong / right) และ `passLine(key, kind, seat)` |
| `cabin-crew-core/src/session.js` | `check_boarding_pass`: `mixup.onPass` (เลขที่นั่งบนแต่ละใบ) และสั่งให้พูด |
| `cabin-crew-web/src/cabin/people.js` | `offerFrame`: ใครยื่น การหัน แขน ตำแหน่งบัตร; ค่าปรับใน `OFFER`; `sayLocal` |
| `cabin-crew-web/src/cabin/pax-life.js` | shader: uniform `paxGive` จัดท่าแขนคนนั่ง (`giveMe` หยุดท่าทางอื่นระหว่างยื่น) |
| `cabin-crew-web/src/cabin/pax-props.js` | `GIVE_POSE` (มุมแขนตอนนั่งยื่น) |
| `cabin-crew-web/src/cabin/build-models.js` | `poseStanding`, `seatedGiveHand` (ตำแหน่งมือฝั่ง CPU), `passMesh` |
| `cabin-crew-web/src/main.js` | เรียก `view.offer(...)` ทุกเฟรมก่อน `updatePaxLife` |
| Probe | `offline-pass-offer.cdp.mjs` (flow นี้), `offline-boarding-hands.cdp.mjs` (แก้แล้ว: อ่านเสร็จต้องปล่อยเอง) |

### ข. Boarding pass ที่อ่านได้

พิมพ์ทั้งสองหน้าตั้งแต่แรก: สายการบิน, ชื่อ, ต้นทาง > ปลายทาง, เลขที่นั่งตัวใหญ่, เที่ยวบิน, เกต, เวลาขึ้นเครื่อง
และ stub สีส้มบอกที่นั่งซ้ำ เที่ยวบินกับเส้นทางมาจากเที่ยวบินของวันนั้น (`world.story`) ชื่อตรงกับเพศเสียงผู้โดยสาร
บัตรของคนที่ผิดพิมพ์เลขอีกที่ ตัวบัตรเลยบอกได้เองว่าใครผิด
ตอนถือ บัตรตั้งขึ้นหันหน้าเข้าหาเราเหมือนถือการ์ด (`hands.js` `holdMatrix`: ไม่ใช้ grip socket เมื่อ `kind === 'pass'`)
โค้ดพิมพ์: `passMesh` → `m.userData.print(p)` ใน `build-models.js`; ข้อมูลใน `people.js` (`printed`, `IATA`, `NAMES`)

### ค. โมเดล crew ใหม่ แต่ละคนหน้าตาไม่ซ้ำ

avatar ของผู้เล่นคนอื่น (และ crew ผู้ช่วยในห้อง ซึ่งตอนนี้ซ่อนอยู่) ใช้โมเดลใหม่ **crew-f**
(`crew-f-body`, `crew-f-head`, `crew-f-hand`) แทนตัวเหลี่ยมเดิม `crew-body/head/hand`

`cabin-crew-web/src/crew-look.js`:
- `crewLook(key)`: หน้าตาจาก key (id หรือชื่อผู้เล่น) key เดิมได้หน้าเดิมทุกจอ
- สลับสีจาก vertex colour: ผม 6 สี, ตา 5 สี, ผิว 4 ระดับ (แก้มแดงตามผิว), ปาก 4 สี
- หน้า: 1 ใน 6 แบบที่ออกแบบไว้ (`classic soft sharp gentle bright slim`) เอียงไปทางแบบที่สอง 0/15/30 %
  เป็น glTF morph target ชื่อ `face-*` บนหัว; `plain()` ใน `models.js` เก็บไว้เฉพาะ `face-*`
  (blink/smile/talk ยังถูกทิ้ง)
- ความยาวผม: ยาว / กลาง / ประบ่า
- ชิ้นส่วน crew-f ใช้ toon material แบบเนียน (smooth) เพราะ flat shading ทำให้หน้าเป็นเหลี่ยม
- Probe: `offline-crew-looks.cdp.mjs` (โชว์ crew ผู้ช่วย 4 คน ถ่ายหน้าทีละคน)

ไฟล์ต้นฉบับที่ปั้น **ไม่ได้อยู่ใน repo นี้** (อยู่ในเครื่องพี่ Mond ที่ `D:\AI\Almondo-local\.tmp\sculpt\crew-f\`
หน้าอยู่ใน `rounds\r55\` คือ `model.blend`, `faces.json`, `make_faces.py`; spec อยู่ใน `SPEC.md`)
ถ้าจะปรับหน้า ให้ขอพี่ Mond copy เข้ามาใน repo (เช่น `cabin-crew-assets/source/crew-f/`)

## 5. ปัญหาที่รู้แล้วและงานต่อไป

ยังไม่ได้ทดสอบในแว่น (ทุกอย่างในหัวข้อ 4 ดูจากภาพบนเดสก์ท็อปเท่านั้น):
1. ลองยื่นบัตรและอ่านบัตรบน Quest 3 ปรับ `OFFER.near` (2.0 ม.), `GIVE_POSE`, `OFFER.arms`
2. Performance ของ crew-f บน Quest: ตัวราว 12k สามเหลี่ยม (ตัวเก่าไม่ถึง 1k) และวาดสองรอบเพราะเส้นขอบ
   ถ้าผู้เล่นหลายคนแล้ว frame rate ตก ให้ลดสามเหลี่ยมตัว (spec กำหนดตัว ≤ 6,500)

บัค / ช่องโหว่:
3. `offline-passengers.cdp.mjs` พังที่ `seated >= 30 && standing === 0` ปิดฟีเจอร์ยื่นบัตรแล้วก็พังเหมือนเดิม
   เลยไม่ได้มาจากงานในหัวข้อ 4 ต้องหาว่า probe ผิดหรือ boarding ผิด
4. crew ผู้ช่วย 2 ใน 4 คนได้สีผมเดียวกัน (มาจาก hash สี) ให้กระจายให้ทั่ว
5. หน้าไม่กะพริบ ไม่ยิ้ม ปากไม่ขยับ: morph พวกนี้มีบนหัวแต่ loader ทิ้งไป ถ้าจะต่อ ต้องเช็กว่าตาปิดสนิทในหน้าที่ตาสูง
6. crew ทุกคนทรงผมเดียวกัน จะให้ต่างต้องปั้นทรงผมเพิ่ม ไม่ใช่แก้โค้ด
7. แก้ `SPEC.md` ของงานปั้น: ตอนนี้บอกว่ามีแค่ blink/smile/talk ให้เพิ่ม key `face-*`

ฟีเจอร์ต่อไป:
8. ขยาย "ผู้โดยสารยื่นของให้" ไปใช้กับของอื่นนอกจาก boarding pass (พี่ Mond อยากได้) แบบแผนอยู่ใน `offerFrame`
   ของ `people.js` (เลือกคนใกล้สุด, ค่อย ๆ ยื่น, จัดท่าแขน, วางของ, พูดครั้งเดียว)
9. คำถามค้างถึงพี่ Mond: passthrough สำหรับพื้นที่ jet bridge สีดำนอกประตู L1

## 6. CI: push แล้ว build เอง merge เข้า main แล้ว deploy เอง

`.github/workflows/ci.yml` (GitHub Actions) ใช้งานจริงและเขียวตั้งแต่ `35cf9e1`

| เมื่อไหร่ | รันอะไร |
|---|---|
| ทุก push ทุก pull request | **Test and build**: core test แล้ว web test (เปิด dev server ที่ :5175 พร้อม `CC_DEV=on` ให้เอง) แล้ว build |
| push หรือ merge เข้า `main` หลัง Test and build ผ่าน | **Deploy to Cloudflare**: build, `wrangler deploy` แล้วเช็กว่าเว็บตอบ 200 |
| ปุ่ม "Run workflow" ในหน้า Actions | เหมือนกัน แต่กดเอง (deploy `main` ซ้ำ) |

`main` ถูกล็อกไว้: งานเข้าได้ทาง pull request เท่านั้น ต้องให้พี่ Mond approve (push เพิ่มหลัง approve ต้อง approve ใหม่)
check `Test and build` ต้องเขียว และ branch ต้องอัปเดตตาม `main` แล้ว

ขั้นตอนของน้อง:
1. `git switch -c <ชื่อ>/<งาน>` (เช่น `nam/pass-offer-quest`) ทำงาน commit ทีละน้อย
2. รัน test และ browser probe ของส่วนที่แก้**ในเครื่องตัวเอง** (CI ไม่รัน probe เพราะต้องใช้ Edge กับ GPU) แล้วเปิดดูภาพ
3. `git push -u origin <branch>` เปิด pull request เข้า `main` เขียนว่าแก้อะไรพร้อมแนบภาพ
4. check แดง: เปิดดูในหน้า Actions อ่าน step ที่พัง แก้ แล้ว push ใหม่
5. เขียวและ approve แล้ว: merge รอ job deploy เสร็จ แล้วเปิด URL จริงเช็กว่างานตัวเองขึ้นแล้ว

token กับ account id ของ Cloudflare เก็บเป็น repository secret (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`)
key ของตัวเกม (ElevenLabs ฯลฯ) อยู่บน Cloudflare ห้ามใส่ key ใด ๆ ลง repo เพราะ repo เป็น public

## 7. กติกาของ repo นี้

- commit เล็กและตรงไปตรงมา ห้าม `git push --force` ห้าม `git commit --amend` ห้ามใช้ `git stash` ซ่อนงาน
- repo เป็น public: ห้ามมี key รหัสผ่าน token หรือไฟล์ `.env` ใน commit (`.dev.vars` กับ `.env*` อยู่ใน gitignore แล้ว)
- deploy ผ่าน CI เท่านั้น (merge เข้า `main`) ห้าม deploy มือจากเครื่องตัวเอง ถ้า CI พังให้บอกพี่ Mond
  merge แล้วเปิด URL เช็กว่างานตัวเองขึ้นจริง
- ข้อความภาษาไทยใน data: ห้ามมีจุลภาค ห้ามมีจุดกลาง (core test เช็กอยู่)
- comment อธิบายว่า *ทำไม* (และใครขอ พร้อมวันที่) ไม่ใช่อธิบายว่าบรรทัดถัดไปทำอะไร ทำตามสไตล์เดิม
- งานโมเดลที่พี่ Mond ส่งมาให้ใส่ที่ scale 1 วางอย่างเดียว ห้ามย่อขยายโมเดลให้พอดี
