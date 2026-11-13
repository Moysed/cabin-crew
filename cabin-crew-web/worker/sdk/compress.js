// Fortal Game SDK · server/compress.js
// 3D models load several times faster compressed. Cloudflare doesn't compress .glb files on its own (model/gltf-binary
// isn't on its list), and LowPoly models are mostly vertex data that compresses about 10x: Rustline's wizard map
// went from 39 MB of models to a few MB. So the Worker serves them itself, with Content-Encoding set: the runtime
// then compresses the body (brotli or gzip, whatever the browser accepts).
//   wrangler.jsonc: "assets": { "binding": "ASSETS", ..., "run_worker_first": ["/api/*", "/lowpoly/models/*"] }
//   export default { fetch: async (req, env) => (await compressedAsset(req, env)) ?? ... };
const COMPRESS = /\.(glb|gltf|bin)$/i;

/** The asset, compressed, for a model request (.glb / .gltf / .bin); null for anything else (handle it yourself). */
export async function compressedAsset(request, env, { test = COMPRESS } = {}) {
  const url = new URL(request.url);
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  if (!test.test(url.pathname)) return null;
  if (!env?.ASSETS?.fetch) return new Response('fortal-sdk compressedAsset: add "binding": "ASSETS" to "assets" in wrangler.jsonc', { status: 500 }); // (say what's wrong, don't crash)
  const res = await env.ASSETS.fetch(request);
  if (res.status !== 200 || !res.body) return res; // (304 Not Modified, 404...: as they are)
  const accept = request.headers.get('Accept-Encoding') ?? '';
  const encoding = /\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : null;
  if (!encoding) return res;
  const headers = new Headers(res.headers);
  headers.set('Content-Encoding', encoding); // (the runtime compresses the body to match)
  headers.delete('Content-Length');
  headers.append('Vary', 'Accept-Encoding');
  return new Response(res.body, { status: 200, headers, encodeBody: 'automatic' });
}
