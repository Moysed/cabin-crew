// Finding the flicker a player sees: draw the view several times with the camera moved by less than a millimetre,
// in flat unlit colours, and mark the pixels whose colour keeps changing in the middle of a surface (not at an
// edge). That is z-fighting: two surfaces at (nearly) the same depth swapping places. Each patch is named by the
// meshes drawn there. A test/debug tool (game.flicker()), not part of the game.
import * as THREE from 'three';

function pathOf(o) {
  const out = [];
  for (let x = o; x && out.length < 3; x = x.parent) if (x.name) out.push(x.name);
  return out.join(' < ') || o.type;
}

export function findFlicker(renderer, scene, camera, { w = 640, h = 400, jitters = 8, step = 0.0006 } = {}) {
  // a 24-bit depth buffer like the screen's (a plain render target may get 16 bits, which fights at 1 mm)
  const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
  const cam = camera.clone();
  camera.updateMatrixWorld(true);
  camera.matrixWorld.decompose(cam.position, cam.quaternion, cam.scale); // (the camera sits in the player's rig)
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
  // flat colours (what each surface looks like, unlit), and an id per mesh to name what is where
  const meshes = [], saved = new Map();
  // outlines (inverted hulls, pushed out in their shader) and other shader materials keep their own material
  const own = (o) => /outline/i.test(o.name) || (Array.isArray(o.material) ? o.material : [o.material]).some((m) => !m || m.isShaderMaterial || !m.color);
  scene.traverseVisible((o) => { if (o.isMesh && !own(o)) meshes.push(o); });
  const flat = new Map(), ids = new Map();
  meshes.forEach((o, i) => {
    saved.set(o, o.material);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    flat.set(o, mats.map((m) => new THREE.MeshBasicMaterial({
      color: m?.color ?? 0xffffff, vertexColors: !!m?.vertexColors && !!o.geometry.attributes.color, side: m?.side ?? THREE.FrontSide,
      transparent: false, depthTest: m?.depthTest ?? true, depthWrite: m?.depthWrite ?? true, visible: m?.visible !== false && !(m?.transparent && m.opacity < 0.05),
      polygonOffset: !!m?.polygonOffset, polygonOffsetFactor: m?.polygonOffsetFactor ?? 0, polygonOffsetUnits: m?.polygonOffsetUnits ?? 0, map: m?.map ?? null,
    })));
    const id = new THREE.Color((i + 1) & 0xff, ((i + 1) >> 8) & 0xff, 0).multiplyScalar(1 / 255);
    ids.set(o, mats.map((m) => new THREE.MeshBasicMaterial({ color: id, side: m?.side ?? THREE.FrontSide, depthTest: m?.depthTest ?? true, visible: m?.visible !== false && !(m?.transparent && m.opacity < 0.05), polygonOffset: !!m?.polygonOffset, polygonOffsetFactor: m?.polygonOffsetFactor ?? 0, polygonOffsetUnits: m?.polygonOffsetUnits ?? 0 })));
  });
  const use = (which) => { for (const o of meshes) { const m = which.get(o); o.material = Array.isArray(saved.get(o)) ? m : m[0]; } };
  const bg = scene.background, oldTone = renderer.toneMapping, oldTarget = renderer.getRenderTarget(), oldXr = renderer.xr.enabled;
  scene.background = new THREE.Color(0, 0, 0);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.xr.enabled = false;
  const read = () => { const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); return px; };
  const draw = () => { renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); return read(); };
  // the id picture (unmoved)
  use(ids);
  const idPx = draw();
  // the flat picture, and how often each pixel changes as the camera moves a hair
  use(flat);
  const base = draw();
  const changed = new Uint16Array(w * h);
  const swaps = new Map(); // 'idA|colourA>idB|colourB' -> { n, sx, sy }
  const idAt = (px, k) => px[k] + (px[k + 1] << 8) - 1;
  const hex = (px, k) => ((px[k] << 16) | (px[k + 1] << 8) | px[k + 2]).toString(16).padStart(6, '0');
  const p0 = cam.position.clone(), q0 = cam.quaternion.clone();
  for (let j = 0; j < jitters; j++) {
    cam.position.copy(p0).add(new THREE.Vector3((Math.random() - 0.5) * step, (Math.random() - 0.5) * step, (Math.random() - 0.5) * step));
    cam.quaternion.copy(q0);
    cam.updateMatrixWorld(true);
    const px = draw();
    use(ids);
    const idj = draw();
    use(flat);
    for (let i = 0; i < w * h; i++) {
      const k = i * 4;
      if (Math.abs(px[k] - base[k]) + Math.abs(px[k + 1] - base[k + 1]) + Math.abs(px[k + 2] - base[k + 2]) > 24) {
        changed[i]++;
        const a = `${idAt(idPx, k)}|${hex(base, k)}`, b = `${idAt(idj, k)}|${hex(px, k)}`;
        const key = a < b ? `${a}>${b}` : `${b}>${a}`;
        const e = swaps.get(key) ?? { n: 0, sx: 0, sy: 0, at: [] };
        e.n++; e.sx += i % w; e.sy += Math.floor(i / w);
        e.at.push(i);
        swaps.set(key, e);
      }
    }
  }
  cam.position.copy(p0);
  // keep only changes inside a surface: a changed pixel most of whose neighbours changed too (an edge moving
  // under the jitter is a line one pixel wide; a fight is a patch)
  const hot = new Uint8Array(w * h);
  let total = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (!changed[i]) continue;
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && changed[i + dy * w + dx]) n++;
    if (n >= 4) { hot[i] = 1; total++; }
  }
  // name the patches: which meshes are drawn on the hot pixels (and the meshes next to them)
  const byMesh = new Map();
  for (let i = 0; i < w * h; i++) {
    if (!hot[i]) continue;
    const k = i * 4, idx = idPx[k] + (idPx[k + 1] << 8) - 1;
    const o = meshes[idx];
    if (!o) continue;
    const e = byMesh.get(o) ?? { n: 0, sx: 0, sy: 0 };
    e.n++; e.sx += i % w; e.sy += Math.floor(i / w);
    byMesh.set(o, e);
  }
  // a marked picture: the flat view, hot pixels in magenta
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d'), img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = ((h - 1 - y) * w + x) * 4, d = (y * w + x) * 4, i = (h - 1 - y) * w + x;
    if (hot[i]) { img.data[d] = 255; img.data[d + 1] = 0; img.data[d + 2] = 255; } else { img.data[d] = base[s]; img.data[d + 1] = base[s + 1]; img.data[d + 2] = base[s + 2]; }
    img.data[d + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // put everything back
  for (const o of meshes) o.material = saved.get(o);
  for (const list of [...flat.values(), ...ids.values()]) for (const m of list) m.dispose();
  scene.background = bg;
  renderer.toneMapping = oldTone;
  renderer.xr.enabled = oldXr;
  renderer.setRenderTarget(oldTarget);
  rt.depthTexture?.dispose();
  rt.dispose();
  const name = (s) => { const [id, c] = s.split('|'); const o = meshes[+id]; return `${o ? pathOf(o) : 'sky'} #${c}`; };
  const pairs = [...swaps].map(([key, e]) => {
    const on = e.at.filter((i) => hot[i]), mid = on[on.length >> 1] ?? 0; // (one pixel of the patch, not the middle of two patches)
    return { key, n: on.length, x: mid % w, y: h - 1 - Math.floor(mid / w) };
  })
    .filter((e) => e.n > 6).sort((a, b) => b.n - a.n).slice(0, 12)
    .map((e) => {
      const [a, b] = e.key.split('>');
      // where it is in the world: the first surface under that pixel
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((e.x + 0.5) / w * 2 - 1, 1 - (e.y + 0.5) / h * 2), cam); // (at: from the top left)
      const hit = ray.intersectObjects(meshes, false)[0];
      return { a: name(a), b: name(b), px: e.n, at: [e.x, e.y], world: hit ? hit.point.toArray().map((v) => +v.toFixed(3)) : null, normal: hit?.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).toArray().map((v) => +v.toFixed(2)) : null };
    });
  return {
    pairs,
    hot: total,
    meshes: [...byMesh].sort((a, b) => b[1].n - a[1].n).slice(0, 12).map(([o, e]) => ({ name: pathOf(o), px: e.n, at: [Math.round(e.sx / e.n), h - 1 - Math.round(e.sy / e.n)], uuid: o.uuid })),
    image: canvas.toDataURL('image/png'),
  };
}
