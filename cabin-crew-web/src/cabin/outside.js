// The world outside the windows, and the aircraft moving through it (Mond 2026-11-24: "a view outside the windows,
// and at take-off the aircraft pitches up a little", then "like a real airport, research it"). Where the aircraft is
// comes from outside-path.js (Bangkok Suvarnabhumi to Phuket, a real taxi and a real approach); what is out there is
// drawn by outside-shader.js, one quad per window just inside the glass, so every window shows its own part of one
// world and it moves with your head like a real window (one draw call for the 16 windows, one for the 4 portholes).
// The cabin itself never tilts and the camera is never moved in MR (that would fight the real floor): the pitch shows
// as the horizon tilting in the windows, the signs leaning back, the engines' sound, a rumble in the controllers on
// the runway and, on a PC only, a small lean of the view.
import { joltNow, lastJolt } from './jolts.js';
import * as THREE from 'three';
import { ROWS, rowZ, CABIN, wallYaw, SOCKET, EXIT_ROW } from './layout.js';
import { attitude, CHIMES, THUMPS, FLOOR_H } from './outside-path.js';
import { VERT, FRAG } from './outside-shader.js';
import { KIT, CAPS } from './outside-kit.js';

export { attitude, CHIMES, THUMPS };

const WING_Z = rowZ(EXIT_ROW) - 2.6; // our wing's leading edge at its root (the overwing exits sit over the middle of the wing)

// The aircraft parked at each airport's gates (x, z, heading, livery; a livery below 0 is an empty stand: its bridge
// and its ground crew only). Ours is the empty stand: at Bangkok we have just left it, at Phuket it waits for us.
const PLANES = {
  0: [[-48, 0, 0, 2], [-96, 0, 0, 3], [48, 0, 0, 4], [96, 0, 0, 5], [0, 0, 0, -7]],
  2: [[730, 150, Math.PI, 5], [830, 150, Math.PI, 6], [780, 150, Math.PI, -8]],
};
function pad(list, n, make) { if (list.length > n) throw new Error(`outside-kit: ${list.length} parts, the shader holds ${n}`); while (list.length < n) list.push(make()); return list; }
/** The uniforms every view material shares (one set, written once a frame). */
const shared = {
  uCabinInv: { value: new THREE.Matrix4() }, uPos: { value: new THREE.Vector3(0, FLOOR_H, 0) },
  uYaw: { value: 0 }, uPitch: { value: 0 }, uRoll: { value: 0 }, uTime: { value: 0 }, uWingZ: { value: WING_Z },
  // what stands at a gate (outside-kit.js), padded to the arrays' length
  uKitA: { value: pad(KIT.map((k) => new THREE.Vector3(...k.a)), 32, () => new THREE.Vector3()) },
  uKitB: { value: pad(KIT.map((k) => new THREE.Vector3(...k.b)), 32, () => new THREE.Vector3()) },
  uKitC: { value: pad(KIT.map((k) => new THREE.Vector4(...k.c)), 32, () => new THREE.Vector4()) },
  uKitN: { value: KIT.length },
  uCapA: { value: pad(CAPS.map((k) => new THREE.Vector4(...k.a)), 4, () => new THREE.Vector4()) },
  uCapB: { value: pad(CAPS.map((k) => new THREE.Vector4(...k.b)), 4, () => new THREE.Vector4()) },
  uCapC: { value: pad(CAPS.map((k) => new THREE.Vector4(...k.c)), 4, () => new THREE.Vector4()) },
  uCapN: { value: CAPS.length },
};
/** A window's view at one scene (0 Bangkok, 1 en route, 2 Phuket): its own program, a third of the one-for-all. */
function viewMaterial(round, scene) {
  const planes = PLANES[scene] ?? [];
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, defines: { SCENE: scene },
    uniforms: {
      ...shared, uRound: { value: round ? 1 : 0 },
      uPlanes: { value: Array.from({ length: 6 }, (_, i) => new THREE.Vector4(...(planes[i] ?? [0, 0, 0, 0]))) },
      uPlaneN: { value: planes.length },
    },
  });
}
const SCENES = [0, 1, 2];

// ------------------------------------------------------------------ the sound: engines, chimes, the gear, the touchdown
function createSound() {
  let ctx = null, eng = null;
  const start = () => {
    if (ctx) return ctx;
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
    // the engines: brown noise through a low-pass whose cut-off and level follow the thrust
    const n = ctx.sampleRate * 2, buf = ctx.createBuffer(1, n, ctx.sampleRate), ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; ch[i] = last * 3.5; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(lp).connect(g).connect(ctx.destination); src.start();
    eng = { lp, g };
    return ctx;
  };
  // (an AudioContext may only start after a click or a key: try again on each one)
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { start(); ctx?.resume?.(); }, { passive: true });
  const tone = (f, at, dur, vol) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + dur + 0.05);
  };
  return {
    engines(thrust) {
      if (!eng) return;
      const now = ctx.currentTime;
      eng.lp.frequency.setTargetAtTime(220 + thrust * 1100, now, 0.6);
      eng.g.gain.setTargetAtTime(0.015 + thrust * 0.11, now, 0.6);
    },
    chime() { if (!ctx) return; const t0 = ctx.currentTime + 0.02; tone(1175, t0, 1.1, 0.06); tone(880, t0 + 0.55, 1.4, 0.06); }, // ding-dong
    thump(k = 1) {
      if (!ctx) return;
      const t0 = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(90, t0); o.frequency.exponentialRampToValueAtTime(38, t0 + 0.25);
      g.gain.setValueAtTime(0.25 * k, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
      o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + 0.4);
    },
  };
}

/**
 * The windows' view, the sound and the cues. cabin: the built cabin (root, doors, models). pulse(strength, ms): a
 * buzz in both controllers (MR), or nothing. Call update(dt, time, snap, flightSeconds) every frame.
 */
export function createOutside(cabin, { pulse = () => {} } = {}) {
  const W = CABIN.halfWidth;
  const winGeo = new THREE.PlaneGeometry(0.27, 0.36);
  const winMats = SCENES.map((s) => viewMaterial(false, s)), portMats = SCENES.map((s) => viewMaterial(true, s));
  const windows = new THREE.InstancedMesh(winGeo, winMats[0], ROWS * 2);
  windows.name = 'outside-windows';
  const m = new THREE.Matrix4(), r = new THREE.Matrix4();
  const [sx, sy, sz] = SOCKET.wall.window;
  let i = 0;
  for (let row = 1; row <= ROWS; row++) for (const side of [-1, 1]) {
    // the wall module's frame (as build-models wallM), then the window, just on the cabin side of the glass
    m.makeRotationY(wallYaw(side)).setPosition(side * W, 0, rowZ(row));
    m.multiply(r.makeTranslation(sx, sy, sz + 0.012)); // (the glass is 13 mm deep about sz: this is 5 mm in front of it)
    windows.setMatrixAt(i++, m);
  }
  windows.frustumCulled = false; // (the instances span the cabin; the box of the first one would cull them all)
  cabin.root.add(windows);

  // the door portholes: they turn with their doors, so their places are copied from the leaves every frame
  const doorIds = Object.keys(cabin.doors ?? {});
  const ports = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.27, 0.27), portMats[0], Math.max(1, doorIds.length));
  ports.name = 'outside-portholes';
  ports.frustumCulled = false;
  ports.count = doorIds.length;
  cabin.root.add(ports);
  const portAt = new THREE.Matrix4().makeTranslation(...SOCKET.doorLeaf.window).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.004));
  const rootInv = new THREE.Matrix4();

  const sound = createSound();
  const said = new Set(); // chimes and thumps already played, by "phase:second"
  const att = attitude('gate', 0);
  let lastPhase = null;
  let rumble = 0;
  let pinned = null; // dev: { ph, u } to look at one moment (game.sky)

  return {
    /** The aircraft now (attitude()), for the cues in main.js and view.js. */
    get now() { return att; },
    /** Every view material (each scene's, both meshes'), for compiling them all while the page loads. */
    materials: [...winMats, ...portMats],
    /** Dev: hold the view at a phase and a second into it (null: follow the flight). */
    pin(ph, u) { pinned = ph ? { ph, u } : null; },
    update(dt, time, snap, nowS) {
      const f = snap?.phase === 'flight' || snap?.phase === 'debrief' ? snap.flight : null;
      const ph = pinned?.ph ?? f?.phase?.id ?? (snap?.phase === 'debrief' ? 'debrief' : 'gate');
      const u = pinned?.u ?? (f?.phase ? nowS - f.phase.startsAt : 0);
      const turb = !!f?.world?.turbulence && !f.world.turbulence.soon;
      const a = attitude(ph, u, { turb, time });
      // the jolts (cabin/jolts.js): by the room's clock, the same drop on every screen
      const tb = turb ? f.world.turbulence.began : null;
      const je = tb != null ? nowS - tb : -1;
      a.jolt = je >= 0 ? joltNow(je) : 0;
      const lj = je >= 0 ? lastJolt(je) : null;
      if (lj && lj.tau < 0.5 && !said.has(`jolt:${tb}:${lj.i}`)) { said.add(`jolt:${tb}:${lj.i}`); sound.thump(0.6 + 0.4 * lj.sev); pulse(0.5 + 0.5 * lj.sev, 220); }
      Object.assign(att, a);
      // the uniforms: the same for both meshes
      cabin.root.updateWorldMatrix(true, false);
      rootInv.copy(cabin.root.matrixWorld).invert();
      const U = shared;
      U.uCabinInv.value.copy(rootInv);
      U.uPos.value.set(a.x, a.h, a.z); U.uYaw.value = a.yaw; U.uPitch.value = a.pitch; U.uRoll.value = a.roll;
      U.uTime.value = time;
      windows.material = winMats[a.scene]; ports.material = portMats[a.scene];
      // the portholes follow their doors
      doorIds.forEach((id, k) => {
        const g = cabin.doors[id]?.group;
        if (!g) return;
        g.updateWorldMatrix(true, false);
        m.copy(rootInv.copy(cabin.root.matrixWorld).invert()).multiply(g.matrixWorld).multiply(portAt);
        ports.setMatrixAt(k, m);
      });
      ports.instanceMatrix.needsUpdate = true;
      // sound: the engines all along; a chime and a thump at their moments (once each, and not when joining late)
      sound.engines(f ? a.thrust : 0);
      if (ph !== lastPhase) { lastPhase = ph; for (const k of [...said]) if (!k.startsWith(`${ph}:`) && !k.startsWith('jolt:')) said.delete(k); }
      for (const [list, play] of [[CHIMES[ph], () => sound.chime()], [THUMPS[ph], () => { sound.thump(ph === 'landing' ? 1 : 0.5); pulse(ph === 'landing' ? 0.9 : 0.4, 160); }]]) {
        for (const at of list ?? []) {
          const key = `${ph}:${at}`;
          if (u >= at && u < at + 2 && !said.has(key)) { said.add(key); play(); }
          else if (u >= at + 2) said.add(key);
        }
      }
      // the runway in your hands: a light buzz that grows with the speed (MR controllers)
      rumble -= dt;
      if (a.shake > 0.15 && rumble <= 0) { pulse(0.08 + a.shake * 0.35, 60); rumble = 0.18; }
    },
  };
}
