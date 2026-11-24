// The passengers' voices: a line said over someone's head is also heard, from where they sit (in the headset: the
// one to your left sounds from your left). The clips are made by scripts/voice-gen.mjs (ElevenLabs) into
// assets/voice/<key>.mp3; manifest.json lists the ones there, and a line without a clip is only shown.
import * as THREE from 'three';
import { voiceKey } from '../../../cabin-crew-core/src/talk.js';
import { lang } from '../i18n.js';

let listener = null, have = null, next = 0;
/** What was said out loud, and lines with no clip (tests, and a check that the clips match the lines). */
export const voiceStats = { played: 0, missing: 0, lastMissing: null };
const buffers = new Map(); // key -> Promise<AudioBuffer | null>

/** Hear the passengers through this camera. Call once; the sound starts with the first click, key or touch. */
export function initPaxVoice(camera) {
  if (listener) return;
  listener = new THREE.AudioListener();
  camera.add(listener);
  const wake = () => { if (listener.context.state !== 'running') listener.context.resume(); };
  for (const e of ['pointerdown', 'keydown', 'touchstart']) addEventListener(e, wake, { passive: true });
  fetch('/voice/manifest.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null)).then((m) => { have = new Set(m?.keys ?? []); })
    .catch(() => { have = new Set(); });
}

function load(key) {
  if (!buffers.has(key)) {
    buffers.set(key, fetch(`/voice/${key}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((b) => (b ? listener.context.decodeAudioData(b) : null)).catch(() => null));
  }
  return buffers.get(key);
}

/**
 * Say a line out loud. voice: 'm' | 'f' | 'elder' | 'kid'; words: the line as shown (in this page's language);
 * parent, at: where the speaker is (at in parent's space). Someone already talking finishes first (a cut-in waits a beat).
 */
export async function sayAloud(voice, words, parent, at) {
  if (!listener || !have || !words) return;
  const key = voiceKey(voice, lang, words);
  if (!have.has(key)) { voiceStats.missing++; voiceStats.lastMissing = `${voice}|${lang}|${words}`; if ((voiceStats.missed ??= []).length < 200) voiceStats.missed.push(voiceStats.lastMissing); return; }
  const buf = await load(key);
  if (!buf) return;
  const ctx = listener.context, now = ctx.currentTime;
  const start = Math.max(now, next);
  if (start - now > 4) return; // (too far behind the bubbles: let it go)
  next = start + buf.duration + 0.15;
  const a = new THREE.PositionalAudio(listener);
  a.setBuffer(buf);
  a.setRefDistance(1.2);
  a.setRolloffFactor(1.4);
  a.position.copy(at);
  parent.add(a);
  a.onEnded = () => { a.isPlaying = false; a.removeFromParent(); a.disconnect(); };
  a.play(start - now);
  voiceStats.played++;
}
