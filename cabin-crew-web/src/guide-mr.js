// What a player in a headset sees and feels as feedback, on top of the door boards (hud-mr.js) and the "do this now"
// glow (interact.js). Woodshop's guide-mr.js, copied in (nothing is shared between the two repos), in Fortal Airways'
// colours (brand.js), without the reach glow (interact.js already lights what a hand is on).
//   - The next step: an amber arrow bobbing over the thing to do, its words on a label above it, a ring around it.
//     Nothing to point at: the words float low in front of you.
//   - Toasts: every mrHud.toast also floats in front of you for a moment (the boards are on the walls by the doors).
//   - Results: a burst of light where it happened (green done, red wrong), a chime, and a buzz in the hands.
//   const guide = createGuide({ scene, camera, pulse });
//   guide.point(step | null); guide.toast(text, kind); guide.result(at, kind); guide.update(dt); guide.show(on)
import * as THREE from 'three';
import { C } from './brand.js';

const BG = { good: C.green, bad: C.red, warn: C.amber, info: C.board, target: C.amber };
const FG = { good: C.board, bad: C.ink, warn: C.amberInk, info: C.ink, target: C.amberInk };
const PULSE_HZ = 0.8;
const HOLD = { good: 1.2, warn: 2, bad: 2.5, info: 2 };
const FONT = (px) => `700 ${px}px system-ui, "Noto Sans Thai", sans-serif`;

/** A canvas label on a plane: a tone pill, drawn through walls (depthTest off). */
function makeLabel(widthM, px = 1024) {
  const c = document.createElement('canvas');
  c.width = px; c.height = px / 4;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthM, widthM / 4), mat);
  mesh.renderOrder = 30;
  mesh.visible = false;
  let last = '';
  return {
    mesh, mat,
    set(text, tone = 'target') {
      const key = `${tone}|${text}`;
      if (key === last) return;
      last = key;
      g.clearRect(0, 0, c.width, c.height);
      // words broken into at most 3 lines that fit (Thai has no spaces: a long line just gets a smaller size)
      let size = 64;
      const lines = [];
      for (; size >= 34; size -= 6) {
        g.font = FONT(size);
        lines.length = 0;
        let cur = '';
        for (const w of String(text).split(' ')) {
          const tryLine = cur ? `${cur} ${w}` : w;
          if (g.measureText(tryLine).width > c.width - 80 && cur) { lines.push(cur); cur = w; } else cur = tryLine;
        }
        if (cur) lines.push(cur);
        if (lines.length * size * 1.25 <= c.height - 30 && lines.every((l) => g.measureText(l).width <= c.width - 60)) break;
      }
      const h = Math.min(c.height, lines.length * size * 1.25 + 34);
      const y0 = (c.height - h) / 2;
      g.fillStyle = BG[tone] ?? C.board;
      g.strokeStyle = C.board;
      g.lineWidth = 8;
      g.beginPath(); g.roundRect(6, y0, c.width - 12, h, 36); g.fill(); g.stroke();
      g.fillStyle = FG[tone] ?? C.ink;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      lines.forEach((l, i) => g.fillText(l, c.width / 2, y0 + 17 + size * 1.25 * (i + 0.5), c.width - 40));
      tex.needsUpdate = true;
    },
  };
}

function ringMesh(r0, r1, color, opacity = 0.9) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  m.renderOrder = 29;
  return m;
}

export function createGuide({ scene, camera, pulse = () => {} }) {
  const root = new THREE.Group();
  root.name = 'guide';
  root.visible = false; // (off until the first frame says it is wanted: guideFrame in main.js)
  scene.add(root);
  let on = false, time = 0, audio = null;
  const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _f = new THREE.Vector3();
  const faceCam = (o) => o.quaternion.copy(camera.getWorldQuaternion(_q));
  const buzz = (k, ms) => { pulse('left', k, ms); pulse('right', k, ms); };
  /** Two rising notes: done. */
  function chime(vol = 0.05) {
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      [880, 1320].forEach((f, i) => {
        const o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime + i * 0.09;
        o.frequency.value = f;
        g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
        o.connect(g).connect(audio.destination);
        o.start(t0); o.stop(t0 + 0.26);
      });
    } catch { /* no sound: fine */ }
  }

  // ---- the next step: arrow, label, ring
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 4), new THREE.MeshBasicMaterial({ color: C.amber, depthTest: false, transparent: true, toneMapped: false }));
  arrow.rotation.x = Math.PI; // (points down)
  arrow.renderOrder = 29;
  const stepLabel = makeLabel(0.5);
  const spot = ringMesh(0.08, 0.1, C.amber);
  root.add(arrow, stepLabel.mesh, spot);
  let step = null, stepAt = null;

  // ---- the toast in front of you
  const toastLabel = makeLabel(0.45);
  toastLabel.mesh.name = 'guide-toast'; // (main.js keeps it over the safety fade: prox-fade.js)
  root.add(toastLabel.mesh);
  let toastUntil = 0, toastIn = 0;
  const toastPos = new THREE.Vector3();

  // ---- bursts
  const bursts = [];
  function burst(at, kind = 'good') {
    if (!on || !at) return;
    const m = ringMesh(0.02, 0.04, kind === 'bad' ? C.red : C.green, 1);
    m.position.set(at[0], at[1], at[2]);
    root.add(m);
    bursts.push({ m, t: 0 });
  }

  const api = {
    root,
    show(v) { on = v; root.visible = v; },
    get on() { return on; },
    /** The next step: { key, text, tone } with at [x,y,z] or null. */
    point(s, at = null) {
      step = s;
      stepAt = s ? at : null;
      if (s) stepLabel.set(s.text, s.tone ?? 'target');
    },
    /** A short message in front of you. kind: good, warn, bad, info. */
    toast(text, kind = 'info', ms = null) {
      if (!on || !text) return;
      toastLabel.set(text, kind === 'good' || kind === 'bad' || kind === 'warn' ? kind : 'info');
      toastUntil = time + (ms ? ms / 1000 : HOLD[kind] ?? 2);
      if (toastIn <= 0) toastPos.copy(ahead(0.6, -0.14));
      toastIn = 1;
    },
    /** Something I did happened at `at` (or nowhere to show): good, with a chime; bad, with a long buzz. */
    result(at, kind = 'good') {
      if (!on) return;
      burst(at, kind);
      if (kind === 'good') { chime(); buzz(0.3, 50); } else buzz(0.7, 150);
    },
    update(dt) {
      time += dt;
      if (!on) return;
      const pulseK = 0.5 + 0.5 * Math.sin(time * Math.PI * 2 * PULSE_HZ);
      const show = !!(step && stepAt);
      arrow.visible = spot.visible = false; // (the green way and its arrow show the spot now: cabin/path-guide.js)
      stepLabel.mesh.visible = !!step;
      if (show) {
        const [x, y, z] = stepAt;
        arrow.position.set(x, y + 0.14 + 0.04 * pulseK, z);
        arrow.rotation.y = time * 1.5;
        spot.position.set(x, y, z);
        faceCam(spot);
        spot.scale.setScalar(1 + 0.25 * pulseK);
        stepLabel.mesh.position.set(x, y + 0.32, z);
        faceCam(stepLabel.mesh);
      } else if (step) {
        // no place to point at: the words float low in front of you
        stepLabel.mesh.position.lerp(ahead(0.7, -0.32), step.__seen ? Math.min(1, dt * 3) : 1);
        step.__seen = true;
        faceCam(stepLabel.mesh);
      }
      // toast: eases to a spot in front, stays put while you look around a little, fades out
      const live = time < toastUntil;
      toastIn = live ? 1 : Math.max(0, toastIn - dt / 0.35);
      toastLabel.mesh.visible = toastIn > 0;
      if (toastIn > 0) {
        const want = ahead(0.6, -0.14);
        if (want.distanceTo(toastPos) > 0.25) toastPos.lerp(want, Math.min(1, dt * 4));
        toastLabel.mesh.position.copy(toastPos);
        faceCam(toastLabel.mesh);
        toastLabel.mat.opacity = toastIn;
      }
      // bursts: grow and fade in half a second
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.t += dt;
        b.m.scale.setScalar(1 + b.t * 9);
        b.m.material.opacity = Math.max(0, 1 - b.t / 0.5);
        faceCam(b.m);
        if (b.t > 0.5) { root.remove(b.m); b.m.geometry.dispose(); b.m.material.dispose(); bursts.splice(i, 1); }
      }
    },
    /** For tests: what shows now. */
    info() {
      return {
        on, step: step && { key: step.key, text: step.text, at: stepAt, arrow: arrow.visible, label: stepLabel.mesh.visible },
        toast: toastIn > 0 ? { visible: true } : null, bursts: bursts.length,
      };
    },
  };
  /** A point in front of the eyes (flat forward), `up` metres below or above them. */
  function ahead(d, up) {
    camera.getWorldPosition(_v);
    camera.getWorldDirection(_f);
    _f.y = 0;
    if (_f.lengthSq() < 1e-6) _f.set(0, 0, -1);
    _f.normalize();
    return new THREE.Vector3(_v.x + _f.x * d, _v.y + up, _v.z + _f.z * d);
  }
  return api;
}
