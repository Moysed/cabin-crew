// Done, where it happened (Mond 2026-11-24: "so I can see which ones are finished"): a green tick that pops out of
// the spot, rises and fades, a ring that spreads and sparks that scatter and fall. A mistake: a red cross that
// shakes, no sparks. Everyone sees everyone's (a teammate's finish shows too, smaller), on the PC and in the headset.
// Drawn over the cabin (no depth test): a belt behind a seat back is still seen being done.
// The tick and the cross are drawn on a canvas, not typed: the Thai font has no ✓ (and would not be a picture anyway).
import * as THREE from 'three';

const GREEN = '#3f9e62', RED = '#d0483f', SPARK = [0x7fd49a, 0xf4d27a, 0xffffff];
const LIFE = 1.5; // seconds a badge lives
const ORDER = 990; // (over the cabin and the labels)

function badgeTexture(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0.22)'; // a soft shadow under the disc
  g.beginPath(); g.arc(64, 68, 54, 0, Math.PI * 2); g.fill();
  g.fillStyle = kind === 'bad' ? RED : GREEN;
  g.beginPath(); g.arc(64, 62, 52, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 4;
  g.beginPath(); g.arc(64, 62, 46, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#ffffff'; g.lineWidth = 13; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath();
  if (kind === 'bad') { g.moveTo(44, 42); g.lineTo(84, 82); g.moveTo(84, 42); g.lineTo(44, 82); }
  else { g.moveTo(38, 63); g.lineTo(56, 81); g.lineTo(90, 45); }
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function ringTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 40, 64, 64, 62);
  r.addColorStop(0, 'rgba(255,255,255,0)');
  r.addColorStop(0.55, 'rgba(255,255,255,1)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const ease = {
  back: (x) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2, // overshoots, then settles at 1
  out: (x) => 1 - (1 - x) ** 3,
};

/**
 * The effects live in `scene` (world space: `at` is a world point). Call update(dt) every frame.
 * pop(at, { kind: 'good' | 'bad', mine }): mine is my own doing (bigger, more sparks); a teammate's is smaller.
 */
export function createDoneFx(scene) {
  const tex = { good: badgeTexture('good'), bad: badgeTexture('bad'), ring: ringTexture() };
  const live = [];
  const sparkGeo = new THREE.BufferGeometry();

  function sprite(map, color = 0xffffff) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthTest: false, depthWrite: false }));
    m.renderOrder = ORDER;
    return m;
  }

  const api = {
    pop(at, { kind = 'good', mine = true } = {}) {
      if (!at) return;
      const k = mine ? 1 : 0.7;
      const root = new THREE.Group();
      root.position.set(at[0], at[1], at[2]);
      const badge = sprite(tex[kind]);
      const ring = sprite(tex.ring, kind === 'bad' ? 0xff8a80 : 0x9be7b2);
      root.add(ring, badge);
      // sparks: points flung up and out, falling back
      let sparks = null, vel = null;
      if (kind === 'good') {
        const n = mine ? 14 : 8;
        const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
        vel = [];
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, s = 0.35 + Math.random() * 0.45;
          vel.push(new THREE.Vector3(Math.cos(a) * s, 0.5 + Math.random() * 0.7, Math.sin(a) * s));
          new THREE.Color(SPARK[i % SPARK.length]).toArray(col, i * 3);
        }
        const geo = sparkGeo.clone();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        sparks = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.032 * k, vertexColors: true, transparent: true, depthTest: false, depthWrite: false }));
        sparks.renderOrder = ORDER;
        root.add(sparks);
      }
      scene.add(root);
      live.push({ root, badge, ring, sparks, vel, kind, k, t: 0 });
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const f = live[i];
        f.t += dt;
        const t = f.t, k = f.k;
        // the badge: pops in (overshoot), a cross shakes; it rises and fades at the end
        const grow = ease.back(Math.min(1, t / 0.32));
        const size = 0.17 * k * Math.max(0, grow);
        f.badge.scale.set(size, size, 1);
        const rise = 0.22 * ease.out(Math.min(1, t / LIFE));
        const shake = f.kind === 'bad' && t < 0.45 ? Math.sin(t * 60) * 0.018 * (1 - t / 0.45) : 0;
        f.badge.position.set(shake, 0.06 + rise, 0);
        f.badge.material.opacity = t < LIFE - 0.4 ? 1 : Math.max(0, (LIFE - t) / 0.4);
        // the ring: spreads and fades in half a second
        const r = Math.min(1, t / 0.55);
        const rs = (0.08 + 0.6 * ease.out(r)) * k;
        f.ring.scale.set(rs, rs, 1);
        f.ring.material.opacity = 0.85 * (1 - r);
        f.ring.visible = r < 1;
        // the sparks
        if (f.sparks) {
          const p = f.sparks.geometry.attributes.position;
          for (let j = 0; j < f.vel.length; j++) {
            const v = f.vel[j];
            v.y -= 1.6 * dt;
            p.setXYZ(j, p.getX(j) + v.x * dt * 0.5, p.getY(j) + v.y * dt * 0.5, p.getZ(j) + v.z * dt * 0.5);
          }
          p.needsUpdate = true;
          f.sparks.material.opacity = Math.max(0, 1 - t / 0.9);
          f.sparks.visible = t < 0.9;
        }
        if (t > LIFE) {
          scene.remove(f.root);
          f.badge.material.dispose(); f.ring.material.dispose();
          if (f.sparks) { f.sparks.geometry.dispose(); f.sparks.material.dispose(); }
          live.splice(i, 1);
        }
      }
    },
    /** For tests: how many are showing. */
    get count() { return live.length; },
  };
  return api;
}
