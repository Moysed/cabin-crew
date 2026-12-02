// What makes one crew member look like themselves (Mond 2026-12-02: "make them different: change the hair colour,
// change the face"). Every crew member is the same sculpt (crew-f: body, head, hand), painted per person: the hair,
// the eyes, the skin and the lips are swapped by colour (the sculpt's own palette, its SPEC.md), and the head takes
// one of the sculpt's designed faces (FACES below). Picked by who they are (a name, a station), so the same
// person looks the same on every screen and every time.
import * as THREE from 'three';

// the sculpt's palette (sRGB hex, from its SPEC.md): what each region is painted in the GLB
const SRC = {
  hair: 0x9e1f35, hairShadow: 0x6e1426, hairLight: 0xc23a4c, brow: 0x3a1620,
  skin: 0xf0c9a4, skinShadow: 0xd9a577, stocking: 0xe2b996, blush: 0xf0a0a0,
  iris: 0x3f7fc6, irisTop: 0x2a5a99,
  lips: 0xc46f68,
};

// [base, shadow, highlight, brows]
export const HAIR = {
  black: [0x23201f, 0x141212, 0x3a3532, 0x141212],
  darkBrown: [0x45291d, 0x2c1a12, 0x6a4330, 0x22140e],
  chestnut: [0x7a4126, 0x522a18, 0xa0603c, 0x3a1e12],
  crimson: [0x9e1f35, 0x6e1426, 0xc23a4c, 0x3a1620],
  auburn: [0xa24b24, 0x6f3016, 0xc96d3a, 0x4a2412],
  honey: [0xc99a55, 0x9a7036, 0xe2bd7c, 0x6e4c26],
};
// [iris, upper iris]
export const EYES = {
  blue: [0x3f7fc6, 0x2a5a99],
  brown: [0x7a4c2a, 0x52321b],
  darkBrown: [0x46301f, 0x2c1d12],
  green: [0x4e8c5c, 0x356540],
  grey: [0x7b8794, 0x56616c],
};
// [skin, skin shadow, stockings, blush (the cheeks: the skin, a little rosier; the sculpt's pink is a pale patch on a darker face)]
export const SKIN = {
  fair: [0xf6d6b8, 0xdfb28a, 0xe8c4a2, 0xf4aeac],
  light: [0xf0c9a4, 0xd9a577, 0xe2b996, 0xf0a0a0],
  medium: [0xd9a37a, 0xbb8256, 0xcf9d78, 0xdb8a78],
  tan: [0xb87d52, 0x96603a, 0xb7845e, 0xbf735a],
};
export const LIPS = { rose: 0xc46f68, berry: 0xb5525c, coral: 0xd07a66, nude: 0xc08a78 };

const pick = (obj, h) => { const k = Object.keys(obj); return k[h % k.length]; };
function hash(s) { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; }

/** A look for whoever this is (key: a player id or name, a station): the same key, the same look. */
export function crewLook(key) {
  const h = hash(key), n = (k) => hash(`${key}:${k}`);
  return {
    hair: pick(HAIR, h), eyes: pick(EYES, n('eyes')), skin: pick(SKIN, n('skin')), lips: pick(LIPS, n('lips')),
    // the face (Mond 2026-12-02: "faces not alike too", then "the faces look totally unnatural" of every feature
    // drawn at random): one of the designed faces, leaning a little toward a second one. Never a slider per feature.
    face: pickFace(n('face'), n('face2'), n('lean')),
    hairLen: [1, 0.78, 0.55][n('hairLen') % 3], // the long back hair and the front locks: long, mid, shoulder
  };
}

// The faces: the sculpt's own (classic) and five designed on it in Blender as shape keys (the head GLB's morph
// targets "face-..."; .tmp/sculpt/crew-f rounds/r55, make_faces.py). Each is one whole face: eyes, brows, nose,
// mouth, jaw and chin shaped together.
export const FACES = ['classic', 'soft', 'sharp', 'gentle', 'bright', 'slim'];
const LEAN = [0, 0.15, 0.3]; // how far a face leans toward its second one
function pickFace(h, h2, h3) {
  const a = FACES[h % FACES.length], others = FACES.filter((f) => f !== a);
  return { a, b: others[h2 % others.length], lean: LEAN[h3 % LEAN.length] };
}

/**
 * The head takes its face: the designed shapes' offsets (geometry.userData.shapes, kept by cabin/models.js) added to
 * the sculpt, positions and normals both (so each face is lit the way it was modelled).
 */
function shapeFace(g, face) {
  const shapes = g.userData.shapes ?? {}, p = g.attributes.position.array, n = g.attributes.normal.array;
  const parts = [[shapes[`face-${face.a}`], 1 - face.lean], [shapes[`face-${face.b}`], face.lean]].filter(([d, w]) => d && w > 0);
  if (!parts.length) return; // (a head without the shapes: the sculpt as it is)
  // (face-classic moves nothing; its "normal offsets" are what the exporter's shape normals differ by from the
  // sculpt's own hand-set ones, on every face alike: taken out, so only a face's real turn of the surface is added)
  const still = shapes['face-classic']?.normal;
  for (const [d, w] of parts) {
    for (let i = 0; i < p.length; i++) p[i] += d.position[i] * w;
    if (d.normal && d.normal !== still) for (let i = 0; i < n.length; i++) n[i] += (d.normal[i] - (still ? still[i] : 0)) * w;
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  g.attributes.normal.needsUpdate = true;
}

// The crew are drawn smooth, the way the sculpt was modelled (her face is a few hundred triangles: flat-shaded, the
// light's edge ran down her cheek in steps). One material for all of them, beside the cabin's flat one.
const smoothOf = new WeakMap();
function smoothMat(mat) {
  if (!mat.isMeshToonMaterial && !mat.isMeshLambertMaterial) return mat;
  if (!smoothOf.has(mat)) {
    const m = mat.clone();
    m.flatShading = false;
    m.name = `${mat.name}:crew`;
    m.userData.ownOf = mat.userData.ownOf ?? mat;
    smoothOf.set(mat, m);
  }
  return smoothOf.get(mat);
}


/** Hair length: what hangs below `from` (y, the model's frame) shortened by k; only hair-coloured vertices. */
function shortenHair(pos, col, from, k, hairCols) {
  if (k >= 1) return;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y >= from || !hairCols.some((c) => same(c, col.getX(i), col.getY(i), col.getZ(i)))) continue;
    pos.setY(i, from + (y - from) * k);
  }
}

const lin = (hex) => new THREE.Color().setHex(hex); // (a vertex colour is linear: setHex converts the sRGB hex)
const same = (a, r, g, b) => Math.abs(a.r - r) < 0.004 && Math.abs(a.g - g) < 0.004 && Math.abs(a.b - b) < 0.004;

/** from -> to colour pairs for a look. */
function swaps(look) {
  const H = HAIR[look.hair], E = EYES[look.eyes], S = SKIN[look.skin];
  return [
    [SRC.hair, H[0]], [SRC.hairShadow, H[1]], [SRC.hairLight, H[2]], [SRC.brow, H[3]],
    [SRC.iris, E[0]], [SRC.irisTop, E[1]],
    [SRC.skin, S[0]], [SRC.skinShadow, S[1]], [SRC.stocking, S[2]], [SRC.blush, S[3]],
    [SRC.lips, LIPS[look.lips]],
  ].map(([a, b]) => [lin(a), lin(b)]);
}

/**
 * Paint one crew-f mesh (from lib.mesh) for a look: its own copy of the geometry with the colours swapped (and its
 * outline on the same copy). Returns the mesh. The head also takes its face.
 */
export function dressCrew(mesh, look, { head = false } = {}) {
  const src = (mesh.userData.crewSculpt ??= mesh.geometry); // (kept: a mesh can be dressed again, as someone else)
  const g = src.clone(), col = g.attributes.color, pairs = swaps(look), pos = g.attributes.position;
  // the shape first (it reads the sculpt's own colours to find the hair), then the paint
  const hairCols = [SRC.hair, SRC.hairShadow, SRC.hairLight].map(lin);
  if (head) { shapeFace(g, look.face); shortenHair(pos, col, -0.13, look.hairLen, hairCols); }
  else if (mesh.userData.model === 'crew-f-body') shortenHair(pos, col, 1.44, look.hairLen, hairCols);
  pos.needsUpdate = true;
  g.computeBoundingSphere();
  for (let i = 0; i < col.count; i++) {
    const r = col.getX(i), gg = col.getY(i), b = col.getZ(i);
    for (const [from, to] of pairs) if (same(from, r, gg, b)) { col.setXYZ(i, to.r, to.g, to.b); break; }
  }
  col.needsUpdate = true;
  mesh.geometry = g;
  if (mesh.userData.outline) mesh.userData.outline.geometry = g;
  mesh.material = smoothMat(mesh.material);
  mesh.userData.look = look;
  return mesh;
}
