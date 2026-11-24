// The cartoon look of the model cabin: two steps of light and a dark outline, no real-time shadows.
// (The same recipe as Order Up!'s toon-look.js, far smaller: every model here already shares one material.)
// The outline is an "inverted hull": the model drawn once more, back faces only, in a dark colour, each vertex pushed
// out along a smoothed normal by a couple of pixels (never more than a few millimetres). One more draw per mesh.
import * as THREE from 'three';

const DARK_STEP = 0.55; // the shaded side keeps this much of the key light
const OUTLINE_COLOR = '#15131c';
const OUTLINE_PX = 2; // on a flat screen (CSS pixels)
const OUTLINE_PX_XR = 3; // in a headset (pixels of the eye buffer)
const OUTLINE_MAX_M = 0.006;
const TINY_M = 0.012; // (radius) smaller than this, an outline would paint the thing black
// LOD: the plain outline thins away between these distances (metres from the eye), and past the far one an instanced
// model's hull is not drawn at all (its triangles are clipped before they reach a pixel). Far off it is a pixel or
// two wide and costs a whole extra copy of the model: the passengers alone are ~48 x 1.1k triangles of it.
// The highlight outlines (glow, hover) never thin: they say "this one", however far away it is.
const LOD_NEAR_M = 5, LOD_FAR_M = 7;

function gradient(steps, dark) {
  const a = new Uint8Array(steps);
  for (let i = 0; i < steps; i++) a[i] = Math.round(255 * (dark + ((1 - dark) * i) / (steps - 1)));
  const t = new THREE.DataTexture(a, steps, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

/** One normal per position (the average of the faces that meet there), so the hull stays closed at flat-shaded edges. */
export function smoothNormals(g) {
  const pos = g.attributes.position, nor = g.attributes.normal, n = pos.count;
  const sums = new Map(), keys = new Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    keys[i] = k;
    let s = sums.get(k);
    if (!s) sums.set(k, (s = [0, 0, 0]));
    s[0] += nor.getX(i); s[1] += nor.getY(i); s[2] += nor.getZ(i);
  }
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const s = sums.get(keys[i]), l = Math.hypot(s[0], s[1], s[2]) || 1;
    out[i * 3] = s[0] / l; out[i * 3 + 1] = s[1] / l; out[i * 3 + 2] = s[2] / l;
  }
  return new THREE.BufferAttribute(out, 3);
}

/**
 * Turn the shared materials (models.js MAT) into the cartoon ones. Call before anything is built with them.
 * outline: false = light steps only (?outline=0, to compare the frame rate in a headset).
 * Returns { update(renderer) }: call it every frame, it keeps the outline's width in pixels.
 */
export function applyToon(MAT, { outline = true } = {}) {
  const steps = gradient(2, DARK_STEP);
  const toon = (name) => {
    const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: steps });
    m.flatShading = true; // (not in MeshToonMaterial's own list, but its shader honours it: the facets stay crisp)
    m.name = name;
    return m;
  };
  MAT.base = toon('cabin-models');
  MAT.shell = toon('cabin-shell');
  MAT.toon = true;

  // Three outlines: the plain dark one, and two wider coloured ones that say "this is your next step" (styles.glow)
  // and "you are pointing at this" (styles.hover): interact.js swaps them, so the thing keeps its own colours.
  const px = { value: 0.002 }, aspect = { value: 1 };
  const makeHull = (name, color, wide, extra = {}) => {
    const hull = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, name, ...extra });
    hull.userData.wide = { value: wide };
    hull.onBeforeCompile = (sh) => {
      sh.uniforms.olPx = px;
      sh.uniforms.olWide = hull.userData.wide;
      sh.uniforms.olMax = { value: OUTLINE_MAX_M * wide };
      sh.uniforms.olAspect = aspect;
      sh.uniforms.olLod = { value: wide === 1 ? new THREE.Vector2(LOD_NEAR_M, LOD_FAR_M) : new THREE.Vector2(1e5, 2e5) };
      sh.vertexShader = `uniform float olPx, olWide, olMax, olAspect;\nuniform vec2 olLod;\nattribute vec3 olNormal;\n${sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vec3 olDir = olNormal;
  #ifdef USE_INSTANCING
  olDir = mat3(instanceMatrix) * olDir;
  #endif
  vec4 olClip = projectionMatrix * vec4(normalMatrix * olDir, 0.0);
  vec2 olScreen = olClip.xy * vec2(olAspect, 1.0); // (the same number of pixels sideways as up)
  float olLen = length(olScreen);
  // LOD: an instance thins as a whole (from its own origin); a single big mesh (the merged shell) by each vertex
  #ifdef USE_INSTANCING
  float olDist = length((modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz);
  #else
  float olDist = length(mvPosition.xyz);
  #endif
  float olKeep = 1.0 - smoothstep(olLod.x, olLod.y, olDist);
  if (olLen > 1e-6) gl_Position.xy += olScreen / olLen * vec2(1.0 / olAspect, 1.0) * min(olPx * olWide * gl_Position.w, olMax * projectionMatrix[1][1]) * olKeep;
  #ifdef USE_INSTANCING
  if (olKeep <= 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0); // (past the far end: clipped, never rasterised)
  #endif`)}`;
    };
    return hull;
  };
  if (outline) {
    MAT.outline = makeHull('cabin-outline', OUTLINE_COLOR, 1);
    MAT.outline.userData.styles = {
      plain: MAT.outline,
      glow: makeHull('cabin-outline-glow', '#ffffff', 2.5, { toneMapped: false }),
      hover: makeHull('cabin-outline-hover', '#ffffff', 2.5, { toneMapped: false }),
    };
  }

  const size = new THREE.Vector2();
  return {
    update(renderer) {
      if (!outline) return;
      const layer = renderer.xr.isPresenting ? renderer.xr.getSession()?.renderState.baseLayer : null;
      if (layer?.framebufferHeight) {
        px.value = (OUTLINE_PX_XR * 2) / layer.framebufferHeight;
        aspect.value = 1; // (an eye's buffer is close to square, and each eye has its own projection)
        return;
      }
      renderer.getDrawingBufferSize(size);
      px.value = (OUTLINE_PX * 2 * renderer.getPixelRatio()) / Math.max(1, size.y);
      aspect.value = size.x / Math.max(1, size.y);
    },
  };
}

/** Does an outline suit this geometry? Not something tiny (it would be mostly outline). */
function suits(g) {
  if (g.userData.noOutline) return false;
  if (!g.attributes.position || g.attributes.position.count <= 6) return false;
  if (!g.boundingSphere) g.computeBoundingSphere();
  return g.boundingSphere.radius >= TINY_M;
}

/**
 * Give a mesh (or an InstancedMesh) its outline, as a child that draws the same geometry.
 * Nothing happens without an outline material (the plain look, ?outline=0) or for a see-through mesh.
 */
export function addOutline(mesh, material) {
  if (!material || !mesh.isMesh || mesh.userData.outline) return mesh;
  const g = mesh.geometry;
  if (!suits(g) || !g.attributes.normal) return mesh;
  if (!g.attributes.olNormal) g.setAttribute('olNormal', smoothNormals(g));
  let ol;
  if (mesh.isInstancedMesh) {
    ol = new THREE.InstancedMesh(g, material, mesh.count);
    ol.instanceMatrix = mesh.instanceMatrix; // (the same buffer: an instance that moves takes its outline along)
    ol.onBeforeRender = () => { ol.count = mesh.count; };
    ol.count = mesh.count;
  } else {
    ol = new THREE.Mesh(g, material);
  }
  ol.name = `${mesh.name}:outline`;
  ol.frustumCulled = mesh.frustumCulled;
  ol.userData.isOutline = true;
  ol.userData.styles = material.userData.styles ?? null;
  ol.raycast = () => {};
  mesh.add(ol);
  mesh.userData.outline = ol;
  return mesh;
}
