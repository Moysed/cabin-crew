// Fortal Game SDK · client/xr/panel.js
// Text panels in the 3D world, for MR (no HTML there): a prompt that floats in front of you, or a small panel that
// follows an object (a wrist readout on the left controller's grip).
//   const msg = new Panel(scene, { width: 0.9, height: 0.45 });         // metres; drawn on a canvas
//   msg.lines([{ text: 'HELLO', color: '#ff8a3d', size: 48 }, { text: 'Pull the trigger', size: 30 }]);
//   every frame: msg.follow(camera, dt)   or   msg.attach(obj, offset, camera)
// Buttons: a line with `button: '<id>'` is drawn as a button. msg.pick(ray) says which one a pointing ray is on
// ({ origin, dir }, world), msg.hover(id) lights it up. A text line can carry a small button at its end too:
// { text: 'SYNC TO …', side: { button: 'switch', text: 'Switch anchors' } }. Long text lines wrap.
import * as THREE from 'three';

/** A line of text broken into lines no wider than `max` px (at the context's font), at spaces. */
function wrap(ctx, text, max) {
  const out = [];
  let cur = '';
  for (const word of String(text).split(' ')) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && ctx.measureText(next).width > max) { out.push(cur); cur = word; } else cur = next;
  }
  out.push(cur);
  return out;
}

export class Panel {
  constructor(scene, { width = 0.9, height = 0.45, px = 1024 } = {}) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = px;
    this.canvas.height = Math.round(px * height / width);
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    this.mesh.renderOrder = 999;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.sig = '';
    this.items = [];
    this.buttons = []; // { id, x0, y0, x1, y1 } in canvas pixels
    this.hovered = null;
  }

  /** Show these lines (top to bottom, centred, each on a dark pill); [] hides the panel. Redraws only on a change. */
  lines(items) {
    const sig = JSON.stringify([items, this.hovered]);
    if (sig === this.sig) return;
    this.sig = sig;
    this.items = items;
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    this.mesh.visible = items.length > 0;
    this.buttons = [];
    let y = 60, afterText = false;
    ctx.textAlign = 'center';
    for (const it of items) {
      const size = it.size ?? 32;
      ctx.font = `700 ${size}px system-ui, sans-serif`;
      if (it.button) { // a button: an outlined pill, about half the panel wide (lit when pointed at)
        if (afterText) y += size * 0.5; // (a little room between the text and the first button)
        y = Math.max(y, size * 1.2 + 12); // (a big one at the top: all of it on the panel)
        afterText = false;
        const w = canvas.width * 0.45, h = size * 1.95, x0 = canvas.width / 2 - w / 2, y0 = y - size * 1.2, on = this.hovered === it.button;
        ctx.beginPath();
        ctx.roundRect(x0, y0, w, h, 18);
        ctx.fillStyle = on ? (it.color ?? '#ff8a3d') : 'rgba(0,0,0,0.7)';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = it.color ?? '#ff8a3d';
        ctx.stroke();
        ctx.fillStyle = on ? '#111' : (it.color ?? '#ffe0c8');
        ctx.fillText(it.text, canvas.width / 2, y + size * 0.15, w - 30);
        this.buttons.push({ id: it.button, x0, y0, x1: x0 + w, y1: y0 + h });
        y += size * 2.75; // (clear space between buttons)
        if (y > canvas.height) break;
        continue;
      }
      afterText = true;
      // a text line (wrapped onto more lines when it's too wide), and an optional small button at its end (it.side:
      // { button, text, color }, e.g. a title with "Switch anchors" after it)
      const side = it.side, sideW = side ? ctx.measureText(side.text).width * 0.8 + 50 : 0, gap = side ? 24 : 0;
      const rows = wrap(ctx, it.text, canvas.width - 80 - sideW - gap);
      for (const [n, text] of rows.entries()) {
        const w = ctx.measureText(text).width + 40, last = n === rows.length - 1;
        const total = w + (last && side ? gap + sideW : 0), x0 = canvas.width / 2 - total / 2;
        ctx.beginPath();
        ctx.roundRect(x0, y - size, w, size * 1.35, 14);
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fill();
        ctx.fillStyle = it.color ?? '#fff3e2';
        ctx.fillText(text, x0 + w / 2, y);
        if (last && side) {
          const bx = x0 + w + gap, by = y - size * 1.05, bh = size * 1.5, on = this.hovered === side.button;
          ctx.beginPath();
          ctx.roundRect(bx, by, sideW, bh, 14);
          ctx.fillStyle = on ? (side.color ?? '#ff8a3d') : 'rgba(0,0,0,0.7)';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = side.color ?? '#ff8a3d';
          ctx.stroke();
          ctx.save();
          ctx.font = `700 ${Math.round(size * 0.8)}px system-ui, sans-serif`;
          ctx.fillStyle = on ? '#111' : (side.color ?? '#ffe0c8');
          ctx.fillText(side.text, bx + sideW / 2, y - size * 0.1);
          ctx.restore();
          this.buttons.push({ id: side.button, x0: bx, y0: by, x1: bx + sideW, y1: by + bh });
        }
        y += size * 1.5;
      }
      if (y > canvas.height) break;
    }
    this.tex.needsUpdate = true;
  }

  /** Light up a button (null: none). */
  hover(id) {
    if (id === this.hovered) return;
    this.hovered = id;
    this.lines(this.items);
  }

  /** The button a pointing ray ({ origin, dir }, world) is on, or null. */
  pick(ray) { return this.pickHit(ray)?.id ?? null; }

  /** Where a pointing ray meets the panel: { distance, id (the button there, or null) }, or null (it misses). */
  pickHit(ray) {
    if (!ray || !this.mesh.visible) return null;
    const hit = new THREE.Raycaster(ray.origin, ray.dir).intersectObject(this.mesh)[0];
    if (!hit?.uv) return null;
    const x = hit.uv.x * this.canvas.width, y = (1 - hit.uv.y) * this.canvas.height;
    return { distance: hit.distance, id: this.buttons.find((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1)?.id ?? null };
  }

  /** Float in front of the camera (dist m ahead, a little below eye level), catching up lazily so it doesn't shake. */
  follow(camera, dt, { dist = 1.3, below = 0.2 } = {}) {
    const head = camera.getWorldPosition(new THREE.Vector3());
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
    const target = head.clone().addScaledVector(fwd, dist).add(new THREE.Vector3(0, -below, 0));
    if (!this.placed) { this.mesh.position.copy(target); this.placed = true; } else this.mesh.position.lerp(target, 1 - Math.exp(-4 * dt));
    this.mesh.lookAt(head);
  }

  /** Sit just above an object (a controller's grip), facing the camera. */
  attach(obj, camera, up = 0.09) {
    obj.getWorldPosition(this.mesh.position).add(new THREE.Vector3(0, up, 0));
    this.mesh.lookAt(camera.getWorldPosition(new THREE.Vector3()));
  }

  dispose() { this.mesh.removeFromParent(); this.tex.dispose(); }
}
