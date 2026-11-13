// Fortal Game SDK · client/xr/room-setup.js
// Lines your scene up with the real room, the way Rustline and Destiny Star do it in the Fortal arena:
// Every choice is a button on the panel (point at it, pull the trigger or pinch): nothing hidden on A / B / X.
//   1. the floor: touch it with the right controller and pull its trigger (or "Use Quest's floor"). askFloor: false
//      skips this: Quest's floor as set in its menu ("Set floor height" on the next step, after all)
//   2. the marks: the scene's anchor sets (LowPoly: map.anchorSets, e.g. "Table" first, then "Floor"); "Switch
//      anchors" (at the end of the title) the next one. A raised set (the table): touch its RED mark with the bottom of
//      the right controller, then the BLUE one with the left (either trigger). A floor set: point at the red mark on the
//      floor, then the blue one. No skipping: the game needs the room lined up.
//   3. confirm: START, or Set up again.
// With a SavedRoom (opts.saved: client/xr/saved-room.js), the confirm step can "Save this booth" after a hand setup,
// and the next setup starts by looking for it: "Use saved booth" lines the room up from its anchors, no touching.
// The scene never moves: the rig (you) is placed so the real marks land on the scene's. Height comes from the floor,
// or from the marks of a raised set. The floor and the last place are remembered on this headset.
// Kiosk (opts.kiosk: a booth where staff set up and hand the headset over): once it's lined up, just a big START for
// the player (a hand setup saves the booth by itself); holding the LEFT trigger for 5 s there sets it up again.
//   const setup = new RoomSetup(mr, { sets: map.anchorSets, panel });
//   const { anchored, set } = await setup.run();     // call setup.update(dt) every frame while setup.running
import * as THREE from 'three';

const CONTROLLER_BELOW = 0.03; // m: a Quest controller's shell below its grip / pointer points
const KIOSK_HOLD = 5; // s: the left trigger held on the kiosk START: set up again
const UP = new THREE.Vector3(0, 1, 0);

/** The Fortal arena's anchor sets (court coordinates), for a game without its own LowPoly scene. */
export const ARENA_SETS = [
  { name: 'Table', origin: new THREE.Vector3(4.08, 1.06, 14.62), direction: new THREE.Vector3(4.12, 1.07, 15.08), default: true, raised: true },
  { name: 'Floor', origin: new THREE.Vector3(0.002, 0, -0.002), direction: new THREE.Vector3(-3.72, 0, 0.395), default: false, raised: false },
];

export class RoomSetup {
  /**
   * @param mr the MrSession
   * @param opts.sets anchor sets ({ name, origin, direction, raised }) in world space, the default first
   * @param opts.panel a Panel for the instructions (src/sdk/xr/panel.js)
   * @param opts.key localStorage prefix (per game)
   * @param opts.kiosk true: the ready step is only a big START (staff: hold the left trigger 5 s to set up again).
   * @param opts.askFloor true: start by touching the floor. false (venues whose headsets have their floor set in the
   *   Quest menu): Quest's floor as it is, straight to the marks; X there sets it by touching it after all.
   */
  constructor(mr, { sets = ARENA_SETS, panel, key = 'fortal', askFloor = true, saved = null, kiosk = false } = {}) {
    Object.assign(this, { mr, sets, panel, key, askFloor, saved, kiosk });
    this.floorY = Number(this.load('floorY')) || 0; // the real floor's height in the headset's space
    this.anchored = false;
    this.running = false;
    this.step = null;
    this.reticle = disc('#ffffff');
    mr.rig.add(this.reticle);
    this.discs = ['#ff3b30', '#2f7bff'].map((c) => { const d = disc(c); mr.scene.add(d); return d; });
    this.rays = {}; // side -> a pointer line from that controller (shown while the setup runs: what you aim the buttons with)
  }

  load(k) { try { return localStorage.getItem(`${this.key}.${k}`); } catch { return null; } }
  save(k, v) { try { localStorage.setItem(`${this.key}.${k}`, String(v)); } catch { /* private mode */ } }

  /** The full setup (floor, marks, confirm). Resolves { anchored, set } once confirmed (or { cancelled } if MR ends). */
  run() {
    this.running = true;
    this.mr.busy = true;
    this.begin();
    return new Promise((done) => { this.done = done; });
  }

  /** The first step: the floor, or (askFloor false) Quest's floor and straight to the marks. */
  begin() {
    this.lastMarks = null;
    if (this.saved?.stored() && !this.byHand) return this.startSaved();
    if (this.askFloor) return this.startFloor();
    this.setFloor(0);
    this.startMarks();
  }

  /** How many steps, and this one's number (no floor step: marks, then confirm). */
  stepOf(n) { return this.askFloor || this.touchedFloor ? `${n} / 3` : `${n - 1} / 2`; }

  /** Just the marks again (a re-align from your game's menu, or after the headset's view was reset). */
  realign() {
    this.running = true;
    this.mr.busy = true;
    this.onlyMarks = true;
    this.startMarks();
    return new Promise((done) => { this.done = done; });
  }

  /** The place to sync to: the one picked now, else the one used last time here, else the default. */
  current() {
    const want = this.set?.name ?? this.load('place');
    return this.sets.find((s) => s.name === want) ?? this.sets[0];
  }

  /** The panel's lines; `buttons` [{ id, text, color, act }] go under them (pointed at + trigger / pinch: act()). */
  show(lines, buttons = [], more = {}) { // (more: acts for buttons at a line's end: { id: act })
    this.acts = { ...Object.fromEntries(buttons.map((b) => [b.id, b.act])), ...more };
    this.panel?.lines([...lines, ...buttons.map((b) => ({ button: b.id, text: b.text, color: b.color, size: b.size ?? 26 }))]);
  }

  startFloor() {
    this.step = 'floor';
    const h = this.mr.usingHands;
    this.show([
      { text: `SET UP YOUR ROOM · ${this.stepOf(1)}`, color: '#ff8a3d', size: 36 },
      { text: `Touch the floor with your RIGHT ${h ? 'hand' : 'controller'} · ${h ? 'pinch' : 'pull its trigger'}`, color: '#ffe0c8', size: 28 },
    ], [
      { id: 'keep-floor', text: this.floorY ? 'Keep the floor as it is' : 'Use Quest’s floor', act: () => this.startMarks() },
    ]);
  }

  startMarks() {
    if (!this.sets.length) return this.startConfirm();
    this.step = 'red';
    this.red = null;
    this.set = this.current();
    this.placeDiscs();
    this.prompt();
  }

  prompt() {
    const h = this.mr.usingHands, set = this.set, red = this.step === 'red';
    const what = red ? 'RED' : 'BLUE', side = red ? 'RIGHT' : 'LEFT';
    const how = set.raised
      ? `Touch the ${what} mark on the ${set.name.toLowerCase()} with your ${side} ${h ? 'hand' : 'controller'} · ${h ? 'pinch' : 'pull its trigger'}`
      : `Point at the ${what} mark on your floor · ${h ? 'pinch' : 'pull trigger'}`;
    const next = this.sets.length > 1 ? this.sets[(this.sets.indexOf(set) + 1) % this.sets.length] : null;
    this.show([
      { text: `SYNC TO ${set.name.toUpperCase()} ANCHORS${this.onlyMarks ? '' : ` · ${this.stepOf(2)}`}`, color: '#ff8a3d', size: 36, side: next ? { button: 'next-set', text: 'Switch anchors' } : null },
      { text: how, color: red ? '#ff6b5e' : '#6fa8ff', size: 28 },
    ], [
      ...(!this.askFloor || this.onlyMarks ? [{ id: 'touch-floor', text: 'Set floor height', color: '#cdb9a4', act: () => { this.touchedFloor = true; this.reticle.visible = false; this.startFloor(); } }] : []),
    ], next ? { 'next-set': () => this.nextSet() } : {});
  }

  startConfirm() {
    this.step = 'confirm';
    if (this.kiosk) return this.startKiosk();
    const S = this.saved?.save, saving = { none: 'Save this booth', saving: 'Saving…', saved: 'Booth saved ✓', failed: 'Save again' }[S?.state ?? 'none'];
    this.show([
      { text: `SET UP YOUR ROOM · ${this.stepOf(3)}`, color: '#ff8a3d', size: 36 },
      { text: this.anchored ? `${this.fromSaved ? 'From the saved booth: ' : 'Floor and '}${this.set.name.toLowerCase()} set` : 'Floor set (free roam)', color: '#8dffb0', size: 30 },
      ...(S?.state === 'failed' ? [{ text: `Couldn’t save: ${S.why}`, color: '#ff8a80', size: 22 }] : []),
    ], [
      { id: 'start', text: 'START', color: '#8dffb0', act: () => this.finish({ anchored: this.anchored, set: this.anchored ? this.set : null }) },
      ...(this.saved && this.lastMarks ? [{ id: 'save-booth', text: saving, color: '#6fd3ff', act: () => { if (S?.state === 'saving' || S?.state === 'saved') return; this.saved.saveMarks(this.lastMarks).then(() => { if (this.step === 'confirm') this.startConfirm(); }); this.startConfirm(); } }] : []),
      { id: 'again', text: 'Set up again', color: '#cdb9a4', act: () => { this.touchedFloor = false; this.byHand = true; this.fromSaved = false; this.begin(); } },
    ]);
  }

  /** Kiosk: the room's lined up: only a big START for the player. A fresh hand setup is saved as the booth (staff
   *  would anyway); holding the left trigger KIOSK_HOLD s sets it up again (update). */
  startKiosk() {
    const S = this.saved?.save;
    if (this.saved && this.lastMarks && (!S || S.state === 'none' || S.state === 'failed') && !this.kioskSaving) {
      this.kioskSaving = true;
      this.saved.saveMarks(this.lastMarks).finally(() => { this.kioskSaving = false; });
    }
    this.kioskHold = 0;
    this.acts = { start: () => this.finish({ anchored: this.anchored, set: this.anchored ? this.set : null }) };
    this.panel?.lines([{ button: 'start', text: 'START', color: '#8dffb0', size: 64 }, { text: `Staff: hold the LEFT trigger ${KIOSK_HOLD} s to set up again`, color: '#9a9a9a', size: 18 }]); // (the button, then a small note under it)
  }

  /** The saved booth: look for its anchors (rings show where), then "Use saved booth", or set up by hand. */
  startSaved() {
    this.step = 'saved';
    const room = this.saved.stored();
    this.set = this.sets.find((s) => s.name === room?.set) ?? this.current();
    this.saved.start().then(() => this.promptSaved());
    this.seenState = null;
    this.promptSaved();
  }

  promptSaved() {
    const S = this.saved, st = S.state;
    this.seenState = st;
    const line = st === 'found' ? { text: 'Found it: are the red and blue rings on your tape marks?', color: '#8dffb0', size: 28 }
      : st === 'notfound' || st === 'failed' ? { text: `Can’t find the saved booth${S.why ? ` (${S.why})` : ''}. Look around the room and look again, or set up by hand.`, color: '#ffb3a8', size: 24 }
      : { text: 'Looking for the saved booth… look around the room', color: '#ffe0c8', size: 28 };
    const lost = st === 'notfound' || st === 'failed';
    this.show([{ text: `SAVED BOOTH · ${this.set.name.toUpperCase()}`, color: '#ff8a3d', size: 36 }, line], [
      ...(st === 'found' ? [{ id: 'use-saved', text: 'Use saved booth', color: '#8dffb0', act: () => this.useSaved() }] : []),
      ...(lost ? [{ id: 'look-again', text: 'Look again', color: '#6fd3ff', act: () => { this.saved.start().then(() => this.promptSaved()); this.promptSaved(); } }] : []),
      { id: 'by-hand', text: 'Set up by hand', color: '#cdb9a4', act: () => { this.saved.hide(); this.byHand = true; this.begin(); } }, // (just this time: the saved booth stays, unless you save the new one)
      { id: 'forget', text: 'Forget saved booth', color: '#cdb9a4', act: () => { this.saved.forget(); this.byHand = true; this.begin(); } }, // (deleted from this headset: set up by hand, save again to have one)
    ]);
  }

  /** Line the room up from the saved anchors (their heights carry the floor, as touching the marks does). */
  useSaved() {
    const { red, blue } = this.saved.pos;
    if (!red || !blue) return;
    this.align(red.clone(), blue.clone(), this.set);
    if (!this.set.raised) { this.floorY = (red.y + blue.y) / 2; this.save('floorY', this.floorY); } // (floor marks: the real floor is where they are now; Quest's own floor level can differ from session to session, e.g. with the boundary off. Your feet and height are measured from this)
    this.saved.hide();
    this.fromSaved = true;
    this.startConfirm();
  }

  /** A hand's pointer line: to the panel where it meets it (orange on a button), else 1.5 m out. */
  pointer(side, hit) {
    const c = this.mr.controllers[side];
    if (!c) return;
    let line = this.rays[side];
    if (!line || line.parent !== c.ray) {
      line?.removeFromParent();
      line = this.rays[side] = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, depthTest: false }));
      line.renderOrder = 1000;
      line.frustumCulled = false;
      c.ray.add(line);
    }
    line.visible = this.running;
    line.scale.z = hit ? hit.distance : 1.5;
    line.material.color.set(hit?.id ? '#ff8a3d' : '#ffffff');
  }

  finish(result) {
    for (const l of Object.values(this.rays)) l.visible = false;
    this.running = false;
    this.mr.busy = false;
    this.onlyMarks = false;
    this.step = null;
    this.reticle.visible = false;
    this.show([]);
    this.done?.(result);
    this.done = null;
  }

  /** Every frame while running (after mr.update). */
  update() {
    if (!this.running) return;
    const mr = this.mr, trigger = mr.btn('right', 'trigger');
    if (this.kiosk && this.step === 'confirm') { // (staff: the left trigger held KIOSK_HOLD s: set up again)
      const now = performance.now() / 1000, dt = Math.min(0.1, now - (this.kioskT ?? now));
      this.kioskT = now;
      this.kioskHold = mr.btn('left', 'trigger').held ? (this.kioskHold ?? 0) + dt : 0;
      if (this.kioskHold >= KIOSK_HOLD) { this.kioskHold = 0; mr.pulse('left', 0.8, 200); this.touchedFloor = false; this.byHand = false; this.fromSaved = false; this.begin(); return; }
    }
    // the panel's buttons: pointed at (either hand) and pulled / pinched; each hand's pointer line shows where it aims
    let on = null, by = null;
    for (const side of ['right', 'left']) {
      const hit = this.panel?.pickHit(mr.ray(side));
      this.pointer(side, hit);
      if (hit?.id && !on) { on = hit.id; by = side; }
    }
    this.panel?.hover(on);
    if (on) {
      this.reticle.visible = false;
      if (mr.btn(by, 'trigger').pressed && this.acts?.[on]) { mr.pulse(by, 0.5, 50); this.acts[on](); }
      return; // (pointing at the panel: the trigger's for its buttons, not for the floor or the marks)
    }
    if (this.step === 'floor') {
      if (!trigger.pressed || !mr.controllers.right) return;
      this.touchedFloor = true;
      this.setFloor(this.lowPoint('right').y);
      mr.pulse('right', 0.4, 40);
      return this.startMarks();
    }
    if (this.step === 'red' || this.step === 'blue') return this.updateMarks(trigger);
    if (this.step === 'saved') { const now = performance.now(); this.saved.update(Math.min(0.1, (now - (this.savedT ?? now)) / 1000)); this.savedT = now; if (this.saved.state !== this.seenState) this.promptSaved(); }
  }

  /** "Sync to the … instead": the next anchor set. */
  nextSet() {
    this.set = this.sets[(this.sets.indexOf(this.set) + 1) % this.sets.length];
    this.step = 'red';
    this.placeDiscs();
    this.prompt();
  }

  updateMarks(trigger) {
    const mr = this.mr, set = this.set;
    let side = 'right', click = trigger.pressed;
    if (set.raised) {
      side = this.step === 'red' ? 'right' : 'left';
      if (mr.btn('left', 'trigger').pressed) { side = 'left'; click = true; } else if (click) side = 'right';
    }
    const hit = set.raised ? (this.lowPoint(side) ?? this.lowPoint(side === 'left' ? 'right' : 'left')) : this.floorHit();
    this.reticle.visible = !!hit;
    if (hit) { this.reticle.position.copy(hit); this.reticle.material.color.set(this.step === 'red' ? '#ff3b30' : '#2f7bff'); }
    if (!click || !hit) return;
    mr.pulse(side, 0.4, 30);
    if (this.step === 'red') { this.red = hit.clone(); this.step = 'blue'; this.prompt(); return; }
    this.align(this.red, hit, set);
    this.lastMarks = { set: set.name, red: this.red.clone(), blue: hit.clone() }; // (for "Save this booth")
    this.fromSaved = false;
    this.reticle.visible = false;
    if (this.onlyMarks) this.finish({ anchored: true, set });
    else this.startConfirm();
  }

  /** A controller's lowest point (grip or pointer, minus its shell), in the headset's floor space (rig-local). */
  lowPoint(side) {
    const c = this.mr.controllers[side];
    if (!c) return null;
    const g = new THREE.Vector3().setFromMatrixPosition(c.grip.matrix), r = new THREE.Vector3().setFromMatrixPosition(c.ray.matrix);
    const low = g.y < r.y ? g : r;
    return low.clone().setY(low.y - CONTROLLER_BELOW);
  }

  /** Where the right controller's ray meets the real floor, rig-local (null: not pointing down). */
  floorHit() {
    const c = this.mr.controllers.right ?? Object.values(this.mr.controllers)[0];
    if (!c) return null;
    const origin = new THREE.Vector3().setFromMatrixPosition(c.ray.matrix);
    const dir = new THREE.Vector3(0, 0, -1).transformDirection(c.ray.matrix);
    if (dir.y > -0.05) return null;
    return origin.addScaledVector(dir, (this.floorY - origin.y) / dir.y);
  }

  /** The real floor is at y (headset space): move the world to match (keeps any alignment). */
  setFloor(y) {
    const d = y - this.floorY;
    this.floorY = y;
    this.save('floorY', y);
    this.mr.rig.position.y -= d;
    this.mr.rig.updateMatrixWorld(true);
  }

  /** Place the rig so the real red mark lands on the set's red (height too) and red → blue points along the set's. */
  align(realRed, realBlue, set) {
    const { origin, direction } = set, rig = this.mr.rig;
    const mapDir = direction.clone().sub(origin).setY(0), realDir = realBlue.clone().sub(realRed).setY(0);
    const yaw = Math.atan2(mapDir.x, mapDir.z) - Math.atan2(realDir.x, realDir.z);
    rig.rotation.set(0, yaw, 0);
    const r = realRed.clone().applyAxisAngle(UP, yaw);
    rig.position.set(origin.x - r.x, origin.y - realRed.y, origin.z - r.z);
    rig.updateMatrixWorld(true);
    this.anchored = true;
    this.save('place', set.name);
    this.mismatch = realDir.length() - mapDir.length(); // m: the real marks farther apart (+) / closer (-) than the scene's
  }

  placeDiscs() {
    [this.set.origin, this.set.direction].forEach((p, i) => this.discs[i].position.copy(p).setY(p.y + 0.01));
  }

  /** Show the scene's mark discs (to check the fit) or hide them. */
  showMarks(on) { for (const d of this.discs) d.visible = on; }

  dispose() { this.reticle.removeFromParent(); for (const d of this.discs) d.removeFromParent(); this.saved?.dispose(); }
}

function disc(color) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.16, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthTest: false }));
  m.renderOrder = 998;
  return m;
}
