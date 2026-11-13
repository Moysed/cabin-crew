// Fortal Game SDK · server/device-gate.js   (worker/sdk/device-gate.js)
// Venue devices only: the game opens only on devices a venue's staff approved for it in Fortal OS (staff tablet: the
// device's "Allowed games"). Everything else gets nothing: not the page, not the code, models, scenes or sounds, not
// a room. For a game set to "Venue devices only" in Fortal OS (Admin › Games); set to "Anyone" there, Fortal OS says
// so (env.FORTAL.access(game) → 'open', asked at most every `recheck` s) and the lock steps aside for everyone.
//
// How a device gets in:
//   1. Fortal OS launches the game on a paired, approved device with ?devtoken= (ES256, aud 'fortal-device', 10 min,
//      claims did / venue / device / games). Checked here: this game in `games`, then Fortal OS asked once.
//   2. The game sets its own cookie (HttpOnly, 12 h, HMAC-signed with FORTAL_SESSION_SECRET): did / venue / device.
//      Every request after that needs it, and Fortal OS is asked again at most every `recheck` s (a device removed,
//      or this game unticked on it, is out within a minute).
//   3. Staff: ?admin=<ADMIN_KEY> sets the same cookie as 'admin' (no Fortal OS check).
//
//   // worker/index.js
//   import { deviceGate } from './sdk/device-gate.js';
//   export default { fetch: (request, env) => deviceGate(request, env, () => yourFetch(request, env)) };
//   // wrangler.jsonc: the Fortal OS check (same Cloudflare account), every asset through the Worker, and the switch
//   "services": [{ "binding": "FORTAL", "service": "fortal-os", "entrypoint": "FortalAccess" }],
//   "assets": { ..., "run_worker_first": true },  "vars": { "DEVICE_GATE": "on" }
// Off (DEVICE_GATE not "on"): it just calls next(). Needs FORTAL_SESSION_SECRET; without it every request is refused.
import { verifyFortalJwt, sessionKey, b64u, b64uOf, json } from './fortal.js';

const COOKIE = 'fgs_device';
const enc = new TextEncoder();
const checks = new Map(); // did -> { ok, at }: Fortal OS's answers, for `recheck` s (per Worker instance)
let access = null; // { game, value, at }: who can open this game, Fortal OS's word ('open' / 'devices'), for `recheck` s

/** Fortal OS › Games › "Who can open it": 'open' (Anyone: no lock), 'devices' (venue devices only) or null (an older
 *  Fortal OS without access(), an unknown slug, or unreachable: the lock as usual). */
async function accessOf(env, game, now, recheck) {
  if (!env?.FORTAL?.access) return null;
  if (access && access.game === game && now - access.at < recheck * 1000) return access.value;
  let value = null;
  try { value = (await env.FORTAL.access(game))?.access ?? null; } catch (e) { value = access?.game === game ? access.value : null; console.log(`device-gate: access(${game}) unreachable (${e?.message ?? e})`); }
  access = { game, value, at: now };
  return value;
}

/**
 * request, env: your Worker's. next(): your normal fetch (assets, rooms). Options: game (this game's slug, default
 * FORTAL_AUD), hours (the cookie, default 12), recheck (s between Fortal OS checks, default 60), name (shown on the
 * "not here" page), check (did, game) → { ok, venue, device } (default env.FORTAL.check).
 */
export async function deviceGate(request, env, next, { game = env?.FORTAL_AUD, hours = 12, recheck = 60, name = null, check = null } = {}) {
  if (env?.DEVICE_GATE !== 'on') return next();
  const url = new URL(request.url), now = Date.now();
  if ((await accessOf(env, game, now, recheck)) === 'open') return next(); // (Fortal OS › Games › Who can open it: Anyone)
  const ask = check ?? (env?.FORTAL?.check ? (did, g) => env.FORTAL.check(did, g) : null);
  let asked = ''; // (what the last check said: for the refusal log)
  const allowed = async (did) => {
    if (did === 'admin') return true;
    const c = checks.get(did);
    if (c && now - c.at < recheck * 1000) { asked = `cached ${c.ok} (${Math.round((now - c.at) / 1000)} s old)`; return c.ok; }
    let ok = false;
    if (!ask) asked = 'no FORTAL binding';
    else try { const a = await ask(did, game); ok = !!a?.ok; asked = `Fortal OS said ${JSON.stringify(a)}`; } catch (e) { ok = c?.ok ?? false; asked = `Fortal OS unreachable (${e?.message ?? e})`; } // (Fortal OS unreachable: keep the last answer)
    checks.set(did, { ok, at: now });
    return ok;
  };
  // 1. the cookie
  const held = await readCookie(request, env, game);
  if (held && (await allowed(held.did))) return next();
  // 2. a launch from an approved device, or staff with the admin key
  let who = null;
  const devtoken = url.searchParams.get('devtoken'), admin = url.searchParams.get('admin');
  if (env?.ADMIN_KEY && admin && admin === env.ADMIN_KEY) who = { did: 'admin', venue: null, device: 'staff' };
  else if (devtoken) {
    const c = await verifyFortalJwt(devtoken, { env, aud: 'fortal-device' });
    const why = !c ? 'token not valid (signature / iss / aud / expired)' : typeof c.did !== 'string' ? 'no did' : !Array.isArray(c.games) || !c.games.includes(game) ? `${game} not in games [${c.games}]` : !(await allowed(c.did)) ? `check(${c.did}) no: ${asked}` : null;
    if (c) console.log(`device-gate: launch token did=${c.did} device=${c.device} venue=${c.venue} games=[${c.games}] exp in ${Math.round(c.exp - now / 1000)} s`);
    if (!why) who = { did: c.did, venue: c.venue ?? null, device: c.device ?? null };
    else console.log(`device-gate: refused a launch: ${why}`); // (no secrets: what to fix, in wrangler tail)
  } else if (held) console.log(`device-gate: cookie for ${held.did} no longer allowed, and no devtoken`);
  if (who) {
    const cookie = await makeCookie(who, env, game, hours);
    if (cookie) {
      const res = await next(), out = new Response(res.body, res); // (a fresh copy: asset responses are immutable)
      out.headers.append('Set-Cookie', `${COOKIE}=${cookie}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${hours * 3600}`);
      out.headers.set('Cache-Control', 'no-store');
      return out;
    }
  }
  return refuse(request, name ?? game);
}

async function makeCookie(who, env, game, hours) {
  const key = await sessionKey(env);
  if (!key) return null;
  const body = b64uOf(enc.encode(JSON.stringify({ ...who, game, exp: Math.floor(Date.now() / 1000) + hours * 3600 })));
  return `fd1.${body}.${b64uOf(await crypto.subtle.sign('HMAC', key, enc.encode(body)))}`;
}

async function readCookie(request, env, game) {
  try {
    const raw = (request.headers.get('Cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    const key = raw && (await sessionKey(env));
    if (!key || raw.length > 2048) return null;
    const [v, body, sig] = raw.split('.');
    if (v !== 'fd1' || !body || !sig || !(await crypto.subtle.verify('HMAC', key, b64u(sig), enc.encode(body)))) return null;
    const p = json(body);
    return p.game === game && p.exp > Date.now() / 1000 && typeof p.did === 'string' ? p : null;
  } catch {
    return null;
  }
}

/** Nothing for this browser: a small page for a page load, a bare 403 for everything else (code, models, rooms). */
function refuse(request, name) {
  const page = request.method === 'GET' && (request.headers.get('Accept') ?? '').includes('text/html') && request.headers.get('Upgrade') !== 'websocket';
  if (!page) return new Response('Forbidden', { status: 403, headers: { 'Cache-Control': 'no-store' } });
  const title = String(name).replace(/[<>&"]/g, '');
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>
<style>html,body{margin:0;height:100%;background:#15101f;color:#eee8f6;font:16px/1.5 system-ui,sans-serif}main{min-height:100%;display:grid;place-items:center;padding:24px;text-align:center}h1{margin:0 0 8px;font-size:22px}p{margin:0;color:#b9add0;max-width:30em}</style></head>
<body><main><div><h1>${title}</h1><p>This experience only runs on approved devices at Fortal venues. Ask the staff at the booth to play.</p></div></main></body></html>`,
  { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
