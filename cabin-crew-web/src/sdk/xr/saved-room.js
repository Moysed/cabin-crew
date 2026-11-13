// Fortal Game SDK · client/xr/saved-room.js   (0.10)
// A saved booth / room (MR, the Quest browser's persistent anchors): after a hand setup to the red / blue marks, "Save this
// booth" drops an anchor on each mark and keeps their handles on this headset. Next launch the setup looks for them
// first: rings show where the headset thinks the marks are, and "Use saved booth" lines the room up from them (no
// touching). The anchors live in the Quest's own map of the room: a reset, the headset losing the room, or clearing
// this site's data loses them; then it's the usual setup, and it can be saved again.
import * as THREE from 'three';

const GIVE_UP = 15; // s of looking before it says it can't find them (it keeps looking)

export class SavedRoom {
  /** mr: the MrSession; key: localStorage key (per game). */
  constructor(mr, key = 'fortal.savedRoom') {
    Object.assign(this, { mr, key });
    const s = mr.session;
    this.can = typeof s.restorePersistentAnchor === 'function' && typeof XRFrame !== 'undefined' && 'createAnchor' in XRFrame.prototype;
    this.state = 'idle'; // looking | found | notfound | failed
    this.why = '';
    this.t = 0;
    this.anchors = { red: null, blue: null };
    this.pos = { red: null, blue: null }; // where they are now, in the headset's floor space (rig-local)
    this.save = { state: 'none', why: '' }; // none | saving | saved | failed
    const ring = (color) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.2, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false }));
      m.renderOrder = 999;
      m.visible = false;
      mr.rig.add(m);
      return m;
    };
    this.rings = { red: ring('#ff3b30'), blue: ring('#2f7bff') };
  }

  load() { try { return JSON.parse(localStorage.getItem(this.key) || 'null'); } catch { return null; } }
  store(v) { try { if (v) localStorage.setItem(this.key, JSON.stringify(v)); else localStorage.removeItem(this.key); } catch { /* private mode */ } }

  /** The saved booth on this headset ({ set, red, blue, at }: the place's name and the two anchors' handles), or null. */
  stored() { return this.can ? this.load() : null; }

  /** Start looking for its two anchors. */
  async start() {
    const room = this.stored();
    this.state = 'looking'; this.why = ''; this.t = 0;
    this.pos = { red: null, blue: null };
    if (!room) { this.state = 'failed'; this.why = 'nothing saved'; return; }
    for (const k of ['red', 'blue']) {
      if (this.anchors[k]) continue;
      try { this.anchors[k] = await this.mr.session.restorePersistentAnchor(room[k]); }
      catch (e) { this.state = 'notfound'; this.why = `the ${k} anchor isn't on this headset any more (${e?.name ?? 'error'})`; }
    }
  }

  /** Every frame while looking: where the anchors are now (the rings follow); found once both are tracked. */
  update(dt) {
    if (this.state === 'idle' || this.state === 'failed') return;
    this.t += dt;
    const r = this.mr.renderer, frame = r.xr.getFrame(), ref = r.xr.getReferenceSpace();
    for (const k of ['red', 'blue']) {
      const a = this.anchors[k];
      const pose = a && frame && ref && frame.trackedAnchors?.has(a) !== false ? frame.getPose(a.anchorSpace, ref) : null;
      if (pose) {
        const p = pose.transform.position;
        (this.pos[k] ??= new THREE.Vector3()).set(p.x, p.y, p.z);
        this.rings[k].position.set(p.x, p.y + 0.01, p.z);
      }
      this.rings[k].visible = !!this.pos[k];
    }
    if (this.pos.red && this.pos.blue) this.state = 'found';
    else if (this.state === 'looking' && this.t > GIVE_UP) this.state = 'notfound';
  }

  hide() { this.rings.red.visible = this.rings.blue.visible = false; this.state = 'idle'; }

  /** "Save this booth": anchors on the two marks just touched (rig-local), their handles kept with the place's name.
   *  Must run inside an XR frame (a panel button press does). Replaces a booth saved before. */
  async saveMarks(marks) {
    if (!this.can || !marks) { this.save = { state: 'failed', why: this.can ? 'no marks' : 'this browser can’t save anchors' }; return; }
    const r = this.mr.renderer, frame = r.xr.getFrame(), ref = r.xr.getReferenceSpace();
    if (!frame || !ref) { this.save = { state: 'failed', why: 'no XR frame' }; return; }
    this.save = { state: 'saving', why: '' };
    try {
      const made = await Promise.all(['red', 'blue'].map((k) => frame.createAnchor(new XRRigidTransform({ x: marks[k].x, y: marks[k].y, z: marks[k].z }), ref)));
      const handles = await Promise.all(made.map((a) => a.requestPersistentHandle()));
      await this.forget(true); // (the old booth's anchors: deleted only once the new ones are saved)
      this.store({ set: marks.set, red: handles[0], blue: handles[1], at: Date.now() });
      this.anchors = { red: made[0], blue: made[1] };
      this.save = { state: 'saved', why: '' };
    } catch (e) {
      this.save = { state: 'failed', why: e?.message || e?.name || 'unknown error' };
    }
  }

  /** "Forget saved booth": its anchors deleted from the headset, the handles from this site. */
  async forget(keepNew = false) {
    const room = this.load();
    if (room && this.can) for (const k of ['red', 'blue']) { try { await this.mr.session.deletePersistentAnchor(room[k]); } catch { /* gone already */ } }
    if (!keepNew) { this.store(null); this.anchors = { red: null, blue: null }; this.save = { state: 'none', why: '' }; }
    this.hide();
  }

  dispose() { for (const m of Object.values(this.rings)) m.removeFromParent(); }
}
