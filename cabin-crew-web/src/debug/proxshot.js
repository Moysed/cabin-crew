// The safety fade as the headset would show it (a test/debug tool, game.prox.shot()): the scene drawn the way MR draws
// it (no background, cleared to alpha 0) into an RGBA target, read back, and laid over a stand-in for the camera feed
// the way the compositor lays a premultiplied layer: out = layer.rgb + room * (1 - layer.a). A PC canvas is opaque,
// so this is the only way to see (and measure) what the erase leaves on a PC.
import * as THREE from 'three';

/** A stand-in for the real room behind the layer: a plain wall with a skirting line and a door frame, labelled. */
function roomPattern(g, w, h) {
  g.fillStyle = '#8d8f86'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#6f6a60'; g.fillRect(0, h * 0.78, w, h * 0.22);
  g.fillStyle = '#4c4a44'; g.fillRect(0, h * 0.77, w, 4);
  g.strokeStyle = '#3c3b37'; g.lineWidth = 6; g.strokeRect(w * 0.62, h * 0.18, w * 0.2, h * 0.6);
  g.fillStyle = '#2c2b28'; g.font = `700 ${Math.round(h / 12)}px system-ui, sans-serif`;
  g.fillText('REAL ROOM (camera feed)', 12, h * 0.12);
}

export async function proxShot(renderer, scene, camera, { w = 480, h = 300, label = '' } = {}) {
  const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const bg = scene.background, aspect = camera.aspect, clear = renderer.getClearColor(new THREE.Color()), clearA = renderer.getClearAlpha();
  scene.background = null;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setClearColor(0x000000, 0);
  renderer.setRenderTarget(rt);
  renderer.clear();
  renderer.render(scene, camera);
  const calls = renderer.info.render.calls;
  const px = new Uint8Array(w * h * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
  renderer.setRenderTarget(null);
  renderer.setClearColor(clear, clearA);
  scene.background = bg;
  camera.aspect = aspect; camera.updateProjectionMatrix();
  rt.dispose();

  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  roomPattern(g, w, h);
  const room = g.getImageData(0, 0, w, h), out = room.data;
  let aSum = 0, rgbMax = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = ((h - 1 - y) * w + x) * 4, d = (y * w + x) * 4, a = px[s + 3] / 255; // (read back bottom row first)
    aSum += a;
    rgbMax = Math.max(rgbMax, px[s], px[s + 1], px[s + 2]);
    for (let k = 0; k < 3; k++) out[d + k] = Math.min(255, px[s + k] + out[d + k] * (1 - a));
  }
  g.putImageData(room, 0, 0);
  if (label) {
    g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(0, h - 34, w, 34);
    g.fillStyle = '#ffffff'; g.font = '600 17px system-ui, sans-serif'; g.fillText(label, 10, h - 11);
  }
  return { url: c.toDataURL('image/png'), alpha: +(aSum / (w * h)).toFixed(4), rgbMax, calls };
}
