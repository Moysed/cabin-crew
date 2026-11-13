// Fortal Game SDK · client/arena.js
// Your game's world: LowPoly Studio scenes ("realms") laid out on the same Fortal court, one shown at a time, so moving
// between them is seamless (you stay where you are; another scene appears around you).
//   import { loadScene } from '../lowpoly/lowpoly-three.js';     // from lowpoly-sync, in your game
//   const arena = new Arena(scene, { loadScene });
//   await arena.load(['/lowpoly/scenes/a.json', '/lowpoly/scenes/b.json'], { onProgress });
//   arena.setRealm(1); arena.setMixedReality(true); every frame: arena.update(dt)
// Passthrough MR hides each scene's ground (its "ground" folder) so your real floor shows, unless the realm's look says
// full (or the scene has a marker tagged mr-show-ground). Static scenery is merged into a few meshes for the Quest.
// No scene yet? arena.loadCourt(): a plain Fortal court with its Table / Floor marks, to get going.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA_SETS } from './xr/room-setup.js';

export class Arena {
  /** @param opts.loadScene lowpoly-three's loadScene; opts.keepTags: model tags never merged (things you move / hide) */
  constructor(scene, { loadScene = null, keepTags = [] } = {}) {
    this.scene = scene;
    this.loadScene = loadScene;
    this.keepTags = new Set(['animated', 'grab', 'interact', 'door', 'gate', 'portal', 'npc', 'character', 'vehicle', ...keepTags]);
    this.root = new THREE.Group();
    scene.add(this.root);
    this.realms = [];
    this.realm = 0;
    this.mr = false;
  }

  /** Load the scenes (the first is shown). looks[i]: { full, fog: [near, far], keepLive: [name regexps] }. */
  async load(urls, { onProgress, looks = [], humanoids = false } = {}) {
    if (!this.loadScene) throw new Error('Arena needs { loadScene } from lowpoly-three');
    for (let i = 0; i < urls.length; i++) {
      const map = await this.loadScene(urls[i], { humanoids, onProgress: ({ loaded, total }) => onProgress?.((i + loaded / total) / urls.length) });
      const look = { ...(looks[i] ?? {}) };
      if (map.markersTagged?.('mr-show-ground')?.length) look.full = true;
      this.root.add(map.root);
      this.merge(map, look);
      this.realms.push({ map, look });
    }
    this.light();
    this.setRealm(0);
  }

  /** No LowPoly scene: a plain court (40 × 40 m grid) with the Fortal arena's marks drawn on it. */
  loadCourt() {
    const g = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7d8a96', roughness: 1 }));
    const grid = new THREE.GridHelper(40, 40, '#3b4652', '#56636f');
    grid.position.y = 0.002;
    g.add(floor, grid);
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.04, 0.8), new THREE.MeshStandardMaterial({ color: '#a77b4f' }));
    table.position.set(4.1, 0.52, 14.85);
    g.add(table);
    for (const s of ARENA_SETS) for (const [p, c] of [[s.origin, '#ff3b30'], [s.direction, '#2f7bff']]) {
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.05, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c }));
      dot.position.copy(p).setY(p.y + 0.004);
      g.add(dot);
    }
    this.root.add(g);
    const map = { root: g, ground: [floor, grid], setGround: (v) => { floor.visible = grid.visible = v; }, anchorSets: ARENA_SETS, markers: [], markersTagged: () => [], update() {} };
    this.realms.push({ map, look: {} });
    this.light();
    this.setRealm(0);
  }

  get map() { return this.realms[this.realm]?.map; }

  /** The places to sync MR to (the first realm's LowPoly anchor sets, else the Fortal arena's). */
  get anchorSets() {
    const m = this.realms[0]?.map;
    return m?.anchorSets?.length ? m.anchorSets : m?.anchors ? [{ name: 'Floor', ...m.anchors, raised: false }] : ARENA_SETS;
  }

  /** Show realm i only. */
  setRealm(i) {
    this.realm = i;
    this.realms.forEach((r, k) => { r.map.root.visible = k === i; });
    this.applyLook();
  }

  /** Passthrough on (MR) / off. */
  setMixedReality(on) {
    this.mr = on;
    this.applyLook();
  }

  applyLook() {
    const r = this.realms[this.realm];
    if (!r) return;
    for (const x of this.realms) x.map.setGround?.(!this.mr || !!x.look.full);
    // occluders (models tagged `occluder`: the real venue's walls, floors, railings): depth-only while the real room shows
    // through (MR, not a full scene), so virtual things behind real walls are hidden; off otherwise (no venue there)
    for (const x of this.realms) x.map.setOccluders?.(this.mr && !x.look.full ? 'mr' : 'hidden');
    const fog = r.look.fog;
    this.scene.fog = fog ? new THREE.Fog(this.fogColor ?? '#9fb3c4', fog[0], fog[1]) : null;
  }

  /** Every frame: the scenes' animations. */
  update(dt) { this.map?.update?.(dt); }

  light() {
    if (this.lit) return;
    this.lit = true;
    this.scene.add(new THREE.HemisphereLight('#dbe8f6', '#4a4440', 1.2));
    const sun = new THREE.DirectionalLight('#fff4e0', 2.2);
    sun.position.set(-20, 30, 15);
    this.scene.add(sun);
  }

  /** Fewer draw calls: the scenery that never moves (no animation, no keepTags tag) becomes one mesh per material. */
  merge(map, look) {
    if (look.noMerge) return;
    const keepName = (look.keepLive ?? []).map((re) => new RegExp(re));
    const shown = (o, top) => { for (let p = o; p && p !== top; p = p.parent) if (!p.visible) return false; return true; };
    const ok = (o) => o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !Array.isArray(o.material) && !o.material.transparent && !/^__lang_/.test(o.parent?.name ?? '');
    const ground = new Set(map.ground ?? []), underGround = (o) => { for (let p = o; p; p = p.parent) if (ground.has(p)) return true; return false; };
    const groups = new Map(); // parent -> key -> meshes
    map.root.updateMatrixWorld(true);
    for (const it of map.items ?? []) {
      const o = it.object;
      if (!o?.parent || it.model?.humanoid || it.clips?.length || it.animation || it.autoplayed || it.movingBones?.length) continue;
      if (it.model?.tags?.some((t) => this.keepTags.has(t) || t.startsWith('magic-') || t === 'occluder') || keepName.some((re) => re.test(it.name ?? ''))) continue; // (occluders: never merged, setOccluders swaps their material)
      if (!shown(o, map.root) || underGround(o)) continue; // (the ground: kept as it is, setGround shows / hides it)
      o.traverse((m) => {
        if (!ok(m) || !shown(m, o)) return;
        const parent = o.parent, k = `${m.material.uuid}|${!!m.geometry.index}|${Object.keys(m.geometry.attributes).sort()}`;
        if (!groups.has(parent)) groups.set(parent, new Map());
        const g = groups.get(parent);
        if (!g.has(k)) g.set(k, []);
        g.get(k).push(m);
      });
    }
    for (const [parent, byKey] of groups) {
      const inv = parent.matrixWorld.clone().invert();
      for (const meshes of byKey.values()) {
        if (meshes.length < 2) continue;
        const geo = mergeGeometries(meshes.map((o) => o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld))));
        if (!geo) continue;
        const mesh = new THREE.Mesh(geo, meshes[0].material);
        mesh.name = 'merged';
        parent.add(mesh);
        for (const o of meshes) o.visible = false;
      }
    }
  }
}
