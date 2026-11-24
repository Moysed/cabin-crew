// The passengers' voices: every line anyone can say (cabin-crew-core talk.js everyLine), in both languages, spoken
// by ElevenLabs into assets/voice/<key>.mp3, plus assets/voice/manifest.json (the keys there; the game plays only those).
//
//   node scripts/voice-gen.mjs --dry            what would be made, and how many characters (no network)
//   node scripts/voice-gen.mjs                  make what is missing (already made files are kept)
//   node scripts/voice-gen.mjs --limit 10       only the first 10 missing (try the voices first)
//   node scripts/voice-gen.mjs --budget 900     spend at most ~900 credits (characters)
//   node scripts/voice-gen.mjs --lang th --voice kid
//
// The key: ELEVENLABS_API_KEY in D:\Folder Project\xr-sims\.env (gitignored) or the environment.
// The voices: scripts/voices.json { m, f, elder, kid } -> ElevenLabs voice ids. Missing, it is filled from your voice
// list by their labels and written down; change an id there and delete that voice's mp3s to make them again.
// The model: ELEVENLABS_MODEL, else the newest text-to-speech model your account has that speaks Thai.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { everyLine, voiceKey } from '../../cabin-crew-core/src/talk.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, '..', 'assets', 'voice');
const VOICES = path.join(HERE, 'voices.json');


const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? null : process.argv[i + 1] ?? true; };
const dry = process.argv.includes('--dry');
const limit = Number(arg('limit')) || Infinity;
const onlyLang = arg('lang'), onlyVoice = arg('voice');

// every clip, once
const clips = new Map();
for (const l of everyLine()) {
  for (const lang of ['en', 'th']) {
    if (onlyLang && lang !== onlyLang) continue;
    if (onlyVoice && l.voice !== onlyVoice) continue;
    const text = l[lang], key = voiceKey(l.voice, lang, text);
    clips.set(key, { key, voice: l.voice, lang, text });
  }
}
fs.mkdirSync(OUT, { recursive: true });
const have = (k) => fs.existsSync(path.join(OUT, `${k}.mp3`));
const budget = Number(arg('budget')) || Infinity; // (characters ~ credits: stop before spending more than this)
let spend = 0;
const todo = [...clips.values()].filter((c) => !have(c.key))
  .sort((a, b) => (a.lang === b.lang ? 0 : a.lang === 'th' ? -1 : 1)) // (Thai first: the game's default language)
  .filter((c) => (spend + c.text.length <= budget ? ((spend += c.text.length), true) : false))
  .slice(0, limit);
const chars = todo.reduce((a, c) => a + c.text.length, 0);
console.log(`${clips.size} clips, ${clips.size - [...clips.values()].filter((c) => !have(c.key)).length} made, ${todo.length} to make (${chars} characters)`);

function writeManifest(extra = {}) {
  const made = [...clips.keys()].filter(have);
  const file = path.join(OUT, 'manifest.json');
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const keys = [...new Set([...(old.keys ?? []), ...made])].filter(have).sort();
  fs.writeFileSync(file, JSON.stringify({ ...old, ...extra, keys }, null, 0));
  return keys.length;
}

if (dry || !todo.length) { if (!dry) console.log(`manifest: ${writeManifest()} clips`); process.exit(0); }

// the key: ELEVENLABS_API_KEY from the environment, or from .env.local (the ElevenLabs CLI's onboard writes it there).
// The SDK reads it itself; it is never printed or written anywhere.
const ENV = path.join(HERE, '..', '.env.local');
if (!process.env.ELEVENLABS_API_KEY && fs.existsSync(ENV)) process.loadEnvFile(ENV);
if (!process.env.ELEVENLABS_API_KEY) { console.error(`no ELEVENLABS_API_KEY: run npx @elevenlabs/cli onboard init in cabin-crew-web (it writes ${ENV})`); process.exit(1); }
const eleven = new ElevenLabsClient({ maxRetries: 4 }); // (429 and 5xx are retried with backoff)

// the model: one that speaks Thai, newest first
let model = process.env.ELEVENLABS_MODEL;
if (!model) {
  const models = await eleven.models.list();
  const thai = models.filter((m) => m.canDoTextToSpeech && (m.languages ?? []).some((l) => l.languageId === 'th'));
  const rank = (m) => (m.modelId === 'eleven_v4' ? 5 : /turbo|flash/.test(m.modelId) ? 0 : /v4/.test(m.modelId) ? 4 :/v3/.test(m.modelId) ? 3 : /multilingual/.test(m.modelId) ? 2 : 1);
  thai.sort((a, b) => rank(b) - rank(a));
  model = thai[0]?.modelId;
  console.log('models that speak Thai:', thai.map((m) => m.modelId).join(', ') || 'none');
  if (!model) { console.error('no model on this account lists Thai: set ELEVENLABS_MODEL'); process.exit(1); }
}
console.log('model:', model);

// the voices: from voices.json, or picked by their labels
let voices = fs.existsSync(VOICES) ? JSON.parse(fs.readFileSync(VOICES, 'utf8')) : {};
if (!['m', 'f', 'elder', 'kid'].every((v) => voices[v])) {
  const list = (await eleven.voices.getAll()).voices ?? [];
  const lab = (v, k) => String(v.labels?.[k] ?? '').toLowerCase();
  const pick = (test, not = []) => list.find((v) => test(v) && !not.includes(v.voiceId))?.voiceId;
  const any = list[0]?.voiceId;
  const m = voices.m ?? pick((v) => lab(v, 'gender') === 'male' && /young|middle/.test(lab(v, 'age'))) ?? any;
  const f = voices.f ?? pick((v) => lab(v, 'gender') === 'female' && /young|middle/.test(lab(v, 'age'))) ?? any;
  const elder = voices.elder ?? pick((v) => lab(v, 'gender') === 'male' && /old/.test(lab(v, 'age')), [m]) ?? m;
  const kid = voices.kid ?? pick((v) => /child|kid/.test(`${lab(v, 'age')} ${lab(v, 'description')} ${lab(v, 'use_case')} ${v.name}`.toLowerCase()), [f])
    ?? pick((v) => lab(v, 'gender') === 'female' && /young/.test(lab(v, 'age')), [f]) ?? f;
  voices = { m, f, elder, kid };
  fs.writeFileSync(VOICES, JSON.stringify(voices, null, 2));
  const name = (id) => list.find((v) => v.voiceId === id)?.name ?? id;
  console.log('voices (scripts/voices.json):', Object.entries(voices).map(([k, id]) => `${k}=${name(id)}`).join(', '));
}
// a child's voice is a grown-up's unless the account has one: speak it lighter
const SETTINGS = { m: {}, f: {}, elder: { speed: 0.92 }, kid: { speed: 1.05 } };

async function speak(c) {
  try {
    const audio = await eleven.textToSpeech.convert(voices[c.voice], {
      text: c.text, modelId: model, outputFormat: 'mp3_44100_64', languageCode: c.lang,
      voiceSettings: { stability: 0.5, similarityBoost: 0.75, ...(/v4/.test(model) ? {} : SETTINGS[c.voice]) }, // (v4: no speed)
    });
    const chunks = [];
    for await (const ch of audio) chunks.push(ch);
    fs.writeFileSync(path.join(OUT, `${c.key}.mp3`), Buffer.concat(chunks));
  } catch (e) {
    throw new Error(`${c.voice} ${c.lang} "${c.text}": ${e.statusCode ?? ''} ${String(e.body ? JSON.stringify(e.body) : e.message).slice(0, 300)}`);
  }
}

let done = 0, failed = 0;
const queue = [...todo];
await Promise.all([0].map(async () => {
  for (let c; (c = queue.shift());) {
    try { await speak(c); done++; } catch (e) { failed++; console.error(e.message); if (/40[12]|quota|credit/i.test(e.message)) { queue.length = 0; } }
    if ((done + failed) % 25 === 0) { console.log(`${done + failed}/${todo.length}`); writeManifest({ model, voices }); }
  }
}));
console.log(`made ${done}, failed ${failed}; manifest: ${writeManifest({ model, voices })} clips`);
