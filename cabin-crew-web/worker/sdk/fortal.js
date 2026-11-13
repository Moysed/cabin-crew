// Fortal Game SDK · server/fortal.js
// Fortal OS launch contract v0 (the game side): Fortal OS opens a game with ?room=&name=&map=&arena=&mode=&return=
// &token=. The token is a short-lived Fortal ID JWT, ES256, checked here at the WebSocket connect against Fortal's
// JWKS (cached ~10 min, refetched once for an unknown kid). Valid: a verified identity (sub, name). Missing or
// invalid: the player is a guest, never refused (for now).

const SKEW = 60; // s of clock skew allowed
const JWKS_TTL = 10 * 60 * 1000;
// (Fortal OS, on the company account since 2026-10-16. FORTAL_JWKS may still list several key sets, comma-separated)
const DEFAULT_JWKS = 'https://fortal-os.fortal-interactive.workers.dev/.well-known/jwks.json';
const DEFAULT_ORIGINS = 'https://fortal-os.fortal-interactive.workers.dev,http://localhost:8787,http://localhost:5173';

/** Where "Back to Fortal" may go (Worker var FORTAL_ORIGINS, comma-separated). */
export const fortalOrigins = (env) => String(env?.FORTAL_ORIGINS || DEFAULT_ORIGINS).split(',').map((s) => s.trim()).filter(Boolean);

let jwks = null; // { at, keys: Map(kid -> CryptoKey promise) }

async function keyFor(kid, env, retry = true) {
  if (!jwks || Date.now() - jwks.at > JWKS_TTL) {
    // FORTAL_JWKS may list several key sets (comma-separated: a move between sites); keys are picked by kid
    // Where the keys come from (all tried, keys merged): Fortal OS over the service binding (env.FORTAL.jwks(): a Worker
    // can't fetch another Worker's workers.dev URL on the same Cloudflare account, error 1042), the public keys kept in
    // FORTAL_JWKS_KEYS ({"keys":[...]}, public: safe in vars), then the FORTAL_JWKS URLs (another account / site).
    const urls = String(env?.FORTAL_JWKS || DEFAULT_JWKS).split(',').map((s) => s.trim()).filter(Boolean);
    const sets = await Promise.allSettled([
      (async () => { if (typeof env?.FORTAL?.jwks !== 'function') throw new Error('no FORTAL.jwks()'); return (await env.FORTAL.jwks())?.keys ?? []; })(),
      (async () => { if (!env?.FORTAL_JWKS_KEYS) throw new Error('no FORTAL_JWKS_KEYS'); const v = env.FORTAL_JWKS_KEYS; return (typeof v === 'string' ? JSON.parse(v) : v).keys ?? []; })(),
      ...urls.map(async (u) => { const res = await fetch(u); if (!res.ok) throw new Error(`jwks ${u}: ${res.status} ${(await res.text()).slice(0, 120)}`); return (await res.json()).keys ?? []; }),
    ]);
    const keys = sets.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    if (!keys.length) throw new Error(`jwks: none (${sets.map((r) => r.reason?.message ?? 'ok').join('; ')})`);
    jwks = { at: Date.now(), keys: new Map(keys.filter((k) => k.kty === 'EC' && k.crv === 'P-256').map((k) => [k.kid,
      crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: k.x, y: k.y, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])])) };
  }
  if (!jwks.keys.has(kid) && retry) { jwks = null; return keyFor(kid, env, false); } // rotated: fetch once more
  return jwks.keys.get(kid) ?? null;
}

export const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
export const json = (s) => JSON.parse(new TextDecoder().decode(b64u(s)));

/**
 * Any Fortal OS token (ES256 against the JWKS, iss fortal-os, this aud, not expired): its claims, else null. Never
 * throws. (Launch tokens: aud = the game's slug; venue device tokens: aud 'fortal-device'.)
 */
export async function verifyFortalJwt(token, { env, aud }) {
  try {
    if (typeof token !== 'string' || token.length > 4096 || !aud) return null;
    const [h, p, s] = token.split('.');
    if (!h || !p || !s) return null;
    const header = json(h), claims = json(p);
    if (header.alg !== 'ES256' || !header.kid) return null;
    const key = await keyFor(header.kid, env);
    if (!key) { console.log(`fortal: no key ${header.kid} in the JWKS`); return null; }
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await key, b64u(s), new TextEncoder().encode(`${h}.${p}`));
    if (!ok) { console.log('fortal: token signature does not match'); return null; }
    const now = Date.now() / 1000, auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (claims.iss !== 'fortal-os' || !auds.includes(aud)) { console.log(`fortal: token iss ${claims.iss} / aud ${claims.aud} (want ${aud})`); return null; }
    if (!(claims.exp > now - SKEW) || (claims.iat && claims.iat > now + SKEW)) { console.log(`fortal: token expired / not yet valid (exp ${Math.round(claims.exp - now)} s)`); return null; }
    return claims;
  } catch (e) {
    console.log(`fortal: token check failed: ${e?.message ?? e}`); // (why, in wrangler tail: e.g. the key set can't be fetched)
    return null;
  }
}

/**
 * aud: this game's slug in the Fortal OS catalog (e.g. 'rustline'), or the Worker var FORTAL_AUD.
 * The token's claims if it's a valid Fortal ID for this game (and, when it names them, this room / arena), else null.
 * Never throws.
 */
export async function verifyFortal(token, { env, room, arena, aud: want = env?.FORTAL_AUD } = {}) {
  try {
    if (!want) { console.warn('fortal-sdk: verifyFortal needs this game’s slug (aud option or FORTAL_AUD)'); return null; }
    const claims = await verifyFortalJwt(token, { env, aud: want });
    if (!claims || typeof claims.sub !== 'string') return null;
    // names a different room / arena than the link: a guest (not refused)
    if (claims.room && room && String(claims.room).toLowerCase() !== String(room).toLowerCase()) return null;
    if (claims.arena && arena && claims.arena !== arena) return null;
    return claims;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- the game's own session (reconnects)
// The launch token lasts 10 minutes on purpose (a one-time handoff in the URL). Once it's checked, the Worker issues
// its OWN session: { sub, name, aud, exp: +12 h }, HMAC-SHA256 signed with the secret FORTAL_SESSION_SECRET
// (npx wrangler secret put FORTAL_SESSION_SECRET: any long random string). The room sends it in the welcome, the
// client keeps it for the tab and sends ?session= on reconnects, so a headset that drops Wi-Fi an hour in is still
// the same verified player. No secret set: no session (reconnects after 10 minutes become guests, as before).

const SESSION_HOURS = 12;
const enc = new TextEncoder();
export const b64uOf = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let hmacKey = null; // [secret, CryptoKey]
export async function sessionKey(env) {
  const secret = env?.FORTAL_SESSION_SECRET;
  if (!secret || secret.length < 16) return null;
  if (hmacKey?.[0] !== secret) hmacKey = [secret, await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])];
  return hmacKey[1];
}

/** A signed game session for a verified player ({ sub, name }), or null (no FORTAL_SESSION_SECRET). */
export async function issueSession(player, { env, aud = env?.FORTAL_AUD, hours = SESSION_HOURS } = {}) {
  const key = await sessionKey(env);
  if (!key || !player?.sub || !aud) return null;
  const body = b64uOf(enc.encode(JSON.stringify({ sub: player.sub, name: player.name ?? null, aud, exp: Math.floor(Date.now() / 1000) + hours * 3600 })));
  return `fs1.${body}.${b64uOf(await crypto.subtle.sign('HMAC', key, enc.encode(body)))}`;
}

/** The player in a game session ({ sub, name, exp }) if it's ours, for this game and not expired, else null. */
export async function verifySession(session, { env, aud = env?.FORTAL_AUD } = {}) {
  try {
    const key = await sessionKey(env);
    if (!key || typeof session !== 'string' || session.length > 1024) return null;
    const [v, body, sig] = session.split('.');
    if (v !== 'fs1' || !body || !sig) return null;
    if (!(await crypto.subtle.verify('HMAC', key, b64u(sig), enc.encode(body)))) return null;
    const p = json(body);
    if (p.aud !== aud || typeof p.sub !== 'string' || !(p.exp > Date.now() / 1000)) return null;
    return p;
  } catch {
    return null;
  }
}

/**
 * Who is connecting (call it in your Worker's fetch, before the room): a valid ?session= first, else a valid launch
 * ?token=. Returns { sub, name, arena, session } (session: a fresh one to hand back in the welcome) or null (a guest).
 */
export async function fortalPlayer(url, { env, room, aud = env?.FORTAL_AUD } = {}) {
  const fromSession = await verifySession(url.searchParams.get('session'), { env, aud });
  const claims = fromSession ?? (url.searchParams.get('token') ? await verifyFortal(url.searchParams.get('token'), { env, room, arena: url.searchParams.get('arena'), aud }) : null);
  if (!claims) return null;
  const renew = !fromSession || fromSession.exp - Date.now() / 1000 < 3600; // (renewed in its last hour)
  return {
    sub: claims.sub, name: claims.name ?? null, arena: claims.arena ?? url.searchParams.get('arena') ?? null,
    session: renew ? await issueSession(claims, { env, aud }) : url.searchParams.get('session'),
  };
}
