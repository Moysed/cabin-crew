// Fortal Game SDK · client/players.js
// The other players: simple avatars (a body, a head, two hands, a name tag) moved from the room's 's' messages,
// eased between updates, shown only in your linked scene. MR players' head and hands follow their real pose.
//   const players = new Players(scene, net);      // listens to welcome / join / leave / s / set on the RoomClient
//   every frame: players.update(dt, { realm: arena.realm })
//   players.remotes: id -> { name, realm, data, avatar: { root, tag, head, hands } }   (what Voice reads too)
// Your own state for the others: net.sendState(selfState({ camera, mr, rig, realm }), dt)
// Want your own avatars (LowPoly characters)? Pass makeAvatar(info) returning { root, tag?, head?, hands?: { left, right },
// hand?(side) → an Object3D (a hand bone: where the pickup kit puts what they hold) }.
import * as THREE from 'three';

const EYE = 1.6;

export class Players {
  constructor(scene, net, { makeAvatar = defaultAvatar } = {}) {
    Object.assign(this, { scene, net, makeAvatar });
    this.remotes = new Map();
    net.on('welcome', (m) => { for (const id of [...this.remotes.keys()]) this.remove(id); for (const p of m.players) this.add(p); });
    net.on('join', (m) => { this.remove(m.player.id); this.add(m.player); });
    net.on('leave', (m) => this.remove(m.id));
    net.on('set', (m) => { const r = this.remotes.get(m.id); if (r) { r.data = { ...r.data, ...m.data }; this.onSet?.(r, m.data); } });
    net.on('s', (m) => this.onState(m));
  }

  add(info) {
    const avatar = this.makeAvatar(info);
    avatar.root.visible = false; // until its first position
    this.scene.add(avatar.root);
    this.remotes.set(info.id, { id: info.id, name: info.name, verified: info.verified, data: info.data ?? {}, realm: 0, avatar, target: new THREE.Vector3(), yaw: 0, seen: false });
  }

  remove(id) {
    const r = this.remotes.get(id);
    if (!r) return;
    r.avatar.root.removeFromParent();
    r.avatar.dispose?.();
    this.remotes.delete(id);
  }

  onState(m) {
    const r = this.remotes.get(m.id);
    if (!r) return;
    r.target.fromArray(m.p);
    r.yaw = m.y ?? 0;
    r.realm = m.rm ?? 0;
    r.pose = { h: m.h, l: m.l, r: m.r };
    r.extra = m.e;
    if (!r.seen) { r.seen = true; r.avatar.root.position.copy(r.target); }
  }

  /** Every frame: ease toward the latest positions; MR heads and hands; only your scene's players show. */
  update(dt, { realm = 0 } = {}) {
    const k = 1 - Math.exp(-14 * dt);
    for (const r of this.remotes.values()) {
      const a = r.avatar;
      a.root.visible = r.seen && r.realm === realm;
      if (!r.seen) continue;
      if (a.root.position.distanceTo(r.target) > 5) a.root.position.copy(r.target); else a.root.position.lerp(r.target, k);
      let d = r.yaw - a.root.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      a.root.rotation.y += d * k;
      a.pose?.(r.pose); // (a head and hands that follow an MR player's real ones)
    }
  }
}

/** What you send the others every frame: { p (feet), y (yaw), rm, h / l / r (MR head, hands: x,y,z + quaternion) }. */
export function selfState({ camera, mr = null, realm = 0, feet = null }) {
  const head = camera.getWorldPosition(new THREE.Vector3()), q = camera.getWorldQuaternion(new THREE.Quaternion());
  const d = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  const p = feet ?? head.clone().setY(head.y - EYE);
  const pose = (o) => { if (!o) return undefined; const v = o.getWorldPosition(new THREE.Vector3()), r = o.getWorldQuaternion(new THREE.Quaternion()); return [...v.toArray(), ...r.toArray()].map((n) => Math.round(n * 1000) / 1000); };
  return {
    p: p.toArray().map((n) => Math.round(n * 1000) / 1000), y: Math.atan2(-d.x, -d.z), x: Math.asin(Math.max(-1, Math.min(1, d.y))), rm: realm,
    ...(mr ? { h: pose(camera), l: pose(mr.controllers.left?.grip), r: pose(mr.controllers.right?.grip) } : {}),
  };
}

/** A simple avatar: a capsule body, a head, two hands and a name tag. */
export function defaultAvatar(info) {
  const root = new THREE.Group();
  const color = new THREE.Color().setHSL((hash(info.id) % 360) / 360, 0.55, 0.55);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.8, 4, 12), mat);
  body.position.y = 0.85;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), new THREE.MeshStandardMaterial({ color: '#f0c9a4', roughness: 0.8 }));
  head.position.y = EYE;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.05), new THREE.MeshStandardMaterial({ color: '#20242a' }));
  visor.position.set(0, 0.02, -0.13);
  head.add(visor);
  const hand = () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), mat); m.visible = false; return m; };
  const hands = { left: hand(), right: hand() };
  root.add(body, head, hands.left, hands.right);
  const tag = nameTag(info.name ?? '?');
  tag.position.y = 2.05;
  root.add(tag);
  const inv = new THREE.Matrix4(), m = new THREE.Matrix4(), v = new THREE.Vector3(), qq = new THREE.Quaternion();
  return {
    root, head, hands, tag,
    /** MR: put the head / hands where the player's really are (world poses, into the avatar's space). */
    pose(p) {
      if (!p?.h) { head.position.set(0, EYE, 0); head.quaternion.identity(); hands.left.visible = hands.right.visible = false; return; }
      root.updateWorldMatrix(true, false);
      inv.copy(root.matrixWorld).invert();
      const place = (o, a) => { if (!a) { o.visible = false; return; } m.compose(v.fromArray(a, 0), qq.fromArray(a, 3), new THREE.Vector3(1, 1, 1)).premultiply(inv); m.decompose(o.position, o.quaternion, new THREE.Vector3()); o.visible = true; };
      place(head, p.h);
      place(hands.left, p.l);
      place(hands.right, p.r);
    },
    dispose() { tag.material.map.dispose(); },
  };
}

function nameTag(text) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath(); ctx.roundRect(4, 8, 248, 48, 14); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = '700 30px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33, 236);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(0.8, 0.2, 1);
  return s;
}

function hash(s) { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); }
