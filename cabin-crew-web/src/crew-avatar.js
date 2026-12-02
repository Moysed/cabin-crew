// How another player looks: a cabin crew member in uniform.
// The body stands where they stand; the head and the hands are separate and go where their real head and hands are
// (the SDK sends those poses for a player in a headset). A player on a PC has no pose: the head sits on the body
// and the hands are hidden. Made for the SDK's Players ({ makeAvatar }).
import * as THREE from 'three';
import { crewLook, dressCrew } from './crew-look.js';

const EYE = 1.6;
// The head model's origin is at the eyes, its skull 0.28 m behind them: right for a headset (the head goes where the
// eyes are), but a figure with no headset pose must bring it forward so the skull sits on the neck (Mond 2026-11-24:
// "the head position not right and quite creepy"). Model frame: the face toward +Z. (crew-f, 2026-12-02: her eyes are
// 0.085 m ahead of the neck axis: its SPEC.md)
export const HEAD_ON_NECK = 0.085;

function nameTag(text) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(20, 26, 34, 0.7)';
  ctx.beginPath();
  ctx.roundRect(4, 8, 248, 48, 14);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33, 236);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
  sprite.scale.set(0.8, 0.2, 1);
  return sprite;
}

/** lib: the model library (cabin/models.js). Returns the makeAvatar function for the SDK Players. */
export function makeCrewAvatar(lib) {
  return (info) => {
    const root = new THREE.Group();
    // The models face +Z; a player whose yaw is 0 looks toward -Z, so the figure is turned round.
    const look = crewLook(info.id ?? info.name ?? '?'); // (each player their own hair, eyes, skin and face: crew-look.js)
    const body = dressCrew(lib.mesh('crew-f-body'), look);
    body.rotation.y = Math.PI;
    const head = new THREE.Group();
    const face = dressCrew(lib.mesh('crew-f-head'), look, { head: true });
    face.rotation.y = Math.PI;
    head.add(face);
    head.position.y = EYE;
    const hand = () => {
      const g = new THREE.Group();
      g.add(dressCrew(lib.mesh('crew-f-hand'), look)); // fingers toward -Z, the way a controller points
      g.visible = false;
      return g;
    };
    const hands = { left: hand(), right: hand() };
    const tag = nameTag(info.name ?? '?');
    tag.position.y = 2.0;
    root.add(body, head, hands.left, hands.right, tag);

    const inv = new THREE.Matrix4();
    const m = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const drop = new THREE.Vector3();
    return {
      root, head, hands, tag, look,
      /** Put the head and hands where the player's really are (world poses, into this figure's space). */
      pose(p) {
        if (!p?.h) {
          head.position.set(0, EYE, -HEAD_ON_NECK); // (the figure is turned round: its front is -Z here)
          head.quaternion.identity();
          hands.left.visible = hands.right.visible = false;
          return;
        }
        root.updateWorldMatrix(true, false);
        inv.copy(root.matrixWorld).invert();
        const place = (o, a) => {
          if (!a) { o.visible = false; return; }
          m.compose(v.fromArray(a, 0), q.fromArray(a, 3), one).premultiply(inv);
          m.decompose(o.position, o.quaternion, drop);
          o.visible = true;
        };
        place(head, p.h);
        place(hands.left, p.l);
        place(hands.right, p.r);
      },
      dispose() { tag.material.map.dispose(); tag.material.dispose(); },
    };
  };
}
