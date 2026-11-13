# Know-how: what we learned building Fortal games

The techniques, numbers and traps from building **Rustline** (the wizard world) and **Destiny Star** (the space saga):
three.js + WebXR on Quest 3, phones and iPads, and Cloudflare Durable Objects for multiplayer. Each item says what went
wrong or what was needed, what we did (with the numbers we settled on), and where to see it in the code.

**Where:** **R** = Rustline (`fortal-interactive-dev/rustline`), **DS** = Destiny Star (`fortal-interactive-dev/destiny-star`).
About 50 items have a **Code** box (click to open) with the real code, trimmed, so you can see how it's done without access to the repos. Both repos are private: ask your lead for access. The references use file and function names, not line numbers, and were last checked against **Rustline 2576dcd** and **Destiny Star b0a0a8a** (2026-10-06); `node scripts/check-knowhow.mjs` in the SDK repo re-checks them. Many numbers came from playtests. Treat them as good starting points, then tune them with your players.

1. [Rendering and performance](#1-rendering-and-performance)
2. [Collision, physics and navigation](#2-collision-physics-and-navigation)
3. [MR: lining up with the real arena](#3-mr-lining-up-with-the-real-arena)
4. [MR: input, hands and physical play](#4-mr-input-hands-and-physical-play)
5. [Avatars and animation](#5-avatars-and-animation)
6. [Multiplayer and netcode](#6-multiplayer-and-netcode)
7. [Scripted scenes, NPCs and enemies](#7-scripted-scenes-npcs-and-enemies)
8. [Effects, sound and game feel](#8-effects-sound-and-game-feel)
9. [Voice chat](#9-voice-chat)
10. [Phones and iPads: the camera man](#10-phones-and-ipads-the-camera-man)
11. [Testing and tuning](#11-testing-and-tuning)
12. [Design decisions that worked](#12-design-decisions-that-worked)
13. [The wizard kit (SDK)](#13-the-wizard-kit-sdk)
14. [Sound, hold buttons and MR space (2026-10)](#14-sound-hold-buttons-and-mr-space-2026-10)

---

## 1. Rendering and performance

**Serve the 3D models compressed.**
- Cloudflare doesn't compress `.glb` files on its own, and LowPoly models are mostly vertex data that compresses about 10x.
- Rustline's wizard map: 212 models, 40.7 MB downloaded before, 4.7 MB after. Play was ready in 4.6 s instead of 10.4 s on a fast PC, and the gain is bigger over a headset's Wi-Fi.
- The Worker serves them itself with `Content-Encoding: br`, and the runtime compresses the body. It needs `"binding": "ASSETS"` and `"/lowpoly/models/*"` in `run_worker_first`. Without the binding the Worker crashes on every model, which took Rustline's models down for a few minutes. *SDK: `server/compress.js` `compressedAsset`*

**Draw calls come first, not triangles.**
- On an iPad mini 6 in AR, merging the ground tiles into one mesh per material took it from 30–55 fps to a steady 59, with log depth still on.
- In a 7-player Quest playtest, the floor model alone (621 identical tiles, all casting shadows) went from 669 to 2,601 draw calls. Each tile is drawn three times: left eye, right eye and shadow map.
- Measure draw calls (`renderer.info`) before anything else. *R: `src/world.js` `mergeStatic`*

**Merge everything that never moves.**
- Group by parent, material, index and attributes, plus cast and receive shadow, and merge groups of 2 or more.
- Never merge skinned, instanced, multi-material, transparent or language-switchable meshes, or anything tagged as moving or interactive (doors, gates, magic targets, NPCs, animated items).
- Merge per folder, so hiding a folder still works.
- Build colliders *before* merging, and keep the originals hidden for lookups.
- Floor on: 10 draw calls instead of 322. *R: `World.mergeStatic`, `KEEP_TAGS`; SDK: `client/arena.js` `merge`*

<details><summary>Code: <code>src/world.js</code> World.mergeStatic, KEEP_TAGS (Rustline)</summary>

```js
// Models the game moves, hides or plays with (kept as they are when the static scenery is merged, World.mergeStatic)
const KEEP_TAGS = ['grab', 'held', 'portal', 'portal-warning', 'interact', 'door', 'doors', 'gate', 'carriage', 'sky-target',
  // ...
  mergeStatic(map, look = {}) {
    // ...
    const inLanguage = (o) => { for (let p = o; p; p = p.parent) if (p.userData?.lowpolyLang || /^__lang_/.test(p.name)) return true; return false; };
    const canMerge = (o) => o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !Array.isArray(o.material) && !o.material.transparent && !inLanguage(o);
    const key = (o) => `${o.material.uuid}|${!!o.geometry.index}|${Object.keys(o.geometry.attributes).sort()}|${o.receiveShadow}|${o.castShadow}`;
        // ...
        for (const meshes of groups.values()) {
          if (meshes.length < 2) continue;
          const geo = mergeGeometries(meshes.map((o) => o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld))));
          if (!geo) continue;
          const mesh = new THREE.Mesh(geo, meshes[0].material);
          mesh.name = 'merged';
          mesh.receiveShadow = meshes[0].receiveShadow;
          mesh.castShadow = meshes[0].castShadow;
          parent.add(mesh);
          for (const o of meshes) o.visible = false;
    // ...
    const moving = new Set([...KEEP_TAGS, ...MAGIC_TARGETS.map((t) => t.tag)]);
      // ...
      if (it.model?.tags.some((t) => moving.has(t))) continue;
```

</details>

**Keep script-moved things out of the merge.**
- A merged copy never moves: falling crates stayed frozen.
- Use a `keepLive` list (regexes) for things a script moves, and a per-scene `noMerge` for scenes that hide their own parts later. *DS: `src/world.js` `canMerge`*

<details><summary>Code: <code>src/world.js</code> mergeStatic / canMerge (Destiny Star)</summary>

```js
mergeStatic(map, look = {}) {
  if (look.noMerge) return; // (a scene that hides parts of itself later: the Dark Lord's Raid)
  // ...
  const canMerge = (o) => o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !Array.isArray(o.material) && !o.material.transparent && !inLanguage(o);
  // ...
  // the rest of the scenery that never moves
  if (look.scroll) return; // the train journey slides its folders' objects one by one
  // ...
  for (const it of map.items) {
    const o = it.object;
    if (!o?.parent || it.model?.humanoid || it.clips?.length || it.animation || it.autoplayed || it.movingBones?.length) continue;
    if (it.model?.tags.some((t) => moving.has(t))) continue;
    if (look.keepLive?.some((re) => new RegExp(re).test(it.name ?? ''))) continue; // (a script moves these: the raid's falling crates)
    // ...
    o.traverse((m) => { if (canMerge(m) && shown(m, o)) add(scenery, o.parent, m); });
  }
  merge(scenery);
}
```

</details>

**3D text that switches language must not be merged.**
- Nodes under `__lang_*` / `lowpolyLang` stay live, so `setLanguage` works at any time, MR included. *R, DS: `mergeStatic`*

**A "Fast" quality mode for weak devices.**
- Bake the current pose of ambient animation (swaying trees, candles) into merged meshes.
- Bake skinned meshes per vertex with `SkinnedMesh.applyBoneTransform`; bake normals by transforming p + 0.01·n and re-normalising.
- Keep players, targets and doors live, and remember the setting in localStorage. *R: `World.setFast`, `freezeAmbient`*

<details><summary>Code: <code>src/world.js</code> World.setFast, freezeAmbient (Rustline)</summary>

```js
setFast(on) {
  this.fast = on;
  for (const r of this.realms ?? []) {
    if (on && !r.fastGroup) r.fastGroup = this.freezeAmbient(r.map, r.look);
    if (!r.fastGroup) continue;
    r.fastGroup.group.visible = on;
    for (const o of r.fastGroup.originals) o.visible = !on;
// ...
freezeAmbient(map, look = {}) {
  // ...
  const keep = new Set([...KEEP_TAGS.filter((t) => !LIVELY_TAGS.includes(t)), ...MAGIC_TARGETS.map((t) => t.tag)]);
      // ...
      if (m.isSkinnedMesh) {
        m.skeleton.update();
        const pos = geo.attributes.position, nor = geo.attributes.normal;
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i);
          if (nor) q.copy(n.fromBufferAttribute(nor, i)).multiplyScalar(0.01).add(p);
          m.applyBoneTransform(i, p);
          pos.setXYZ(i, p.x, p.y, p.z);
          if (nor) { m.applyBoneTransform(i, q); q.sub(p).normalize(); nor.setXYZ(i, q.x, q.y, q.z); }
```

</details>

**Logarithmic depth on phones and tablets only.**
- Layered walls (brick detail a few mm off the wall) z-fought at about 10 m in phone AR.
- Use `logarithmicDepthBuffer: handheld()`, with `?logdepth=0/1` to measure the cost on a device. It's cheap.
- Quest and desktop don't need it. *R: `src/game.js` constructor*

<details><summary>Code: <code>src/game.js</code> Game constructor (Rustline)</summary>

```js
// alpha: a see-through canvas, so phone AR (the camera man on iOS, where the camera picture is behind the page)
// shows the room; desktop still fills it with the scene's sky. Phones / tablets: a logarithmic depth buffer, as
// their AR framebuffers keep little depth precision (layered walls z-fought at ~10 m on an iPad mini 4).
// (?logdepth=0 / 1 overrides it, to measure its cost on a device)
const logDepth = new URLSearchParams(location.search).get('logdepth');
this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, logarithmicDepthBuffer: logDepth ? logDepth === '1' : handheld() });
```

</details>

**Raise the near plane when nothing comes close.**
- AR framebuffers on phones keep less depth precision.
- Near 0.2 m instead of 0.05 m gives 4× the precision everywhere. *R: `src/xr-camera.js` `NEAR`*

**Shadows: cheaper, smaller, steadier.**
- **Handheld AR:** no shadow pass at all, since it flickered and cost a whole pass.
- **MR:** a 1024 shadow map (2048 on desktop). Dispose the old map when the size changes.
- **Shadow camera:** ±35 m, following the viewer, snapped to a 4 m grid so shadows don't shimmer. Bias −0.0004, normalBias 0.03.
- **Distant hills and clouds:** tag them `no-shadow`.
- **Floors:** let them receive shadows, but not cast them. *(A recommendation from the 7-player playtest, not built yet: there, 621 shadow-casting floor tiles made a whole extra pass.)* *R: `src/world.js` `setMixedReality`, `prepareRealm`*

<details><summary>Code: <code>src/world.js</code> setupEnvironment, setMixedReality (Rustline), <code>src/xr-camera.js</code> CameraMan.begin (Rustline)</summary>

*src/world.js*

```js
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -35, right: 35, top: 35, bottom: -35, near: 1, far: 120 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  // ...
  // MR: invisible floor that only shows shadows, so props still sit on your real floor.
  this.shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.35 }));
  this.shadowCatcher.rotation.x = -Math.PI / 2;
  this.shadowCatcher.position.y = 0.005;
  this.shadowCatcher.receiveShadow = true;
// ...
setMixedReality(on) {
  this.mixedReality = on;
  this.updateLook();
  const size = on ? 1024 : 2048;
  if (this.sun.shadow.mapSize.x !== size) {
    this.sun.shadow.mapSize.set(size, size);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
```

*src/xr-camera.js*

```js
// Phones / tablets keep less depth precision than a headset (old iPads especially): with the camera drawing
// from 5 cm, surfaces close together fight and triangles flicker. Nothing comes that close to the lens here, so
// start at 20 cm (4x the precision everywhere), and skip the shadow pass (it flickers on these GPUs and costs a
// whole extra render; over the real room the shadows add little).
game.camera.near = NEAR;
game.camera.updateProjectionMatrix();
game.world.sun.castShadow = false;
```

</details>

**Never stack two ground planes about 1 cm apart.**
- A fallback dirt plane under a scene's own meadow flickered.
- Detect "own ground" (an item at least 300 × 300 m, under 1 m thick, near y = 0) and hide the fallback.
- Hide studio-only reference lines by name. *R: `src/world.js` `load`*

**Assets: no near-coplanar faces.**
- Detail must stand at least 2 cm proud of the surface behind it, and stacked models (a rug on a floor) must be lifted 1–2 cm.
- LowPoly Studio enforces this now. It's the root fix; log depth only hides it. *Guide §3*

**Desktop gun in its own scene.**
- Render the world, `clearDepth()`, then render the viewmodel scene, so the gun never clips into walls.
- In MR, render once, with the gun as a real object in your hand. *R: `Game.frame`*

**Cheap sky and HUD.**
- **Sky:** a 2 × 256 canvas gradient as an equirectangular texture, plus fog, with the camera's far plane at the fog end. Cap the pixel ratio at 2.
- **XR panels:** `MeshBasicMaterial` with `depthTest: false`, `toneMapped: false` and renderOrder 998–999. Redraw a canvas only when a JSON "signature" of its contents changes, at most 10 Hz. *R: `src/world.js` `applyEnvironment`, `src/xr.js` `updateHud`*

**Server data small enough for a Worker.**
- `lowpoly-sync bake --server` (no objects list) shrank one map from 472 KB to 38 KB.
- The Worker bundle went from 888 KB to 162 KB. *R*

## 2. Collision, physics and navigation

**One BVH collider per scene, and a capsule with substeps.**
- `three-mesh-bvh` over the static collision geometry, plus a big floor quad and invisible 30 m walls around the play bounds.
- The capsule (radius 0.35, height 1.75) is pushed out with `shapecast`, in 5 substeps per frame.
- dt is clamped to 0.05 s, and falling below y = −25 respawns you. *R: `src/world.js` `buildCollider`, `resolveCapsule`*

<details><summary>Code: <code>src/world.js</code> buildCollider, resolveCapsule (Rustline), <code>src/game.js</code> Game.move, Game.frame (Rustline)</summary>

*src/world.js*

```js
buildCollider(scene) {
  // ...
  quad([-200, 0, -200], [-200, 0, 200], [200, 0, 200], [200, 0, -200]);
  const H = 30;
  // ...
  this.collider = new MeshBVH(geom);
// ...
resolveCapsule(segment, radius) {
  // ...
  this.collider.shapecast({
    intersectsBounds: (b) => b.intersectsBox(box),
    intersectsTriangle: (tri) => {
      const d = tri.closestPointToSegment(segment, triPoint, capPoint);
      if (d < radius) {
        const depth = radius - d;
        const dir = capPoint.sub(triPoint).normalize();
        segment.start.addScaledVector(dir, depth);
        segment.end.addScaledVector(dir, depth);
```

*src/game.js*

```js
const RADIUS = 0.35, HEIGHT = 1.75, EYE = 1.6;
    // ...
    const steps = 5, h = dt / steps;
    const seg = new THREE.Line3(new THREE.Vector3(), new THREE.Vector3());
    const before = this.pos.clone();
    for (let i = 0; i < steps; i++) {
      this.vel.y += GRAVITY * h;
      this.pos.addScaledVector(this.vel, h);
      this.pos.addScaledVector(wish, speed * h);

      seg.start.set(this.pos.x, this.pos.y + RADIUS, this.pos.z);
      seg.end.set(this.pos.x, this.pos.y + HEIGHT - RADIUS, this.pos.z);
      this.world.resolveCapsule(seg, RADIUS);
    // ...
    if (this.pos.y < -25) this.spawnLocal();
    // ...
    const dt = Math.min(0.05, this.timer.getDelta());
```

</details>

**Animated parts don't collide.**
- Collide only with the loader's static `collisionGeometry()`, minus humanoids, portals and small models holding a portal zone.
- Take play bounds from the floor tiles (centres + 1.5 m), not from every prop. *R: `prepareRealm`*

**Colliders that become solid later.**
- A shuttle that hasn't landed must not be an invisible wall, and a fresh wreck must block.
- Keep `lateSolid` objects out at load. `makeSolid()` appends their triangles and rebuilds the BVH, and `resetSolids()` restores the base on a new run.
- For vehicles whose landing clip moves the hull, collide with all their parts in the rest pose. *DS: `src/world.js` `makeSolid`*

<details><summary>Code: <code>src/world.js</code> makeSolid / resetSolids (Destiny Star)</summary>

```js
// objects that only become solid once they're there (look.lateSolid: the Senate Shuttle once it has landed, the
// wreck once our ship is hit): kept aside, added by makeSolid
const late = (i) => (look.lateSolid ?? []).includes(i.name);
const walkIn = (i) => solid(i) && !late(i) && i.model?.tags.includes('walk-in');
const geos = [map.collisionGeometry({ filter: (i) => solid(i) && !late(i) && !walkIn(i) }), map.collisionGeometry({ filter: walkIn, parts: 'all' })].filter(Boolean);
this.lateGeos = Object.fromEntries((look.lateSolid ?? []).map((name) => [name, map.collisionGeometry({ filter: (i) => solid(i) && i.name === name, parts: 'all' })]).filter(([, g]) => g));
// ...
makeSolid(i, name) {
  const r = this.realms?.[i], add = r?.lateGeos?.[name];
  if (!add || r.solidNow?.has(name)) return;
  (r.solidNow ??= new Set()).add(name);
  const a = r.colliderGeometry.attributes.position.array, b = (add.index ? add.toNonIndexed() : add).attributes.position.array;
  const pos = new Float32Array(a.length + b.length);
  pos.set(a);
  pos.set(b, a.length);
  this.setCollider(i, pos);
}

resetSolids(i) {
  const r = this.realms?.[i];
  if (!r?.solidNow?.size) return;
  r.solidNow.clear();
  this.setCollider(i, r.baseGeometry.attributes.position.array);
}
```

</details>

**Soft keep-out zones when the collider can't change.**
- Clamp the player to a zone face + 0.3 m: after the ship tears apart, or around a wreck. *DS: `src/darkraid.js` `keepSouth`, `src/escort.js` `keepOut`*

**Spawn points by raycast grid plus flood fill.**
- A 2.5 m grid of downward rays. A point needs floor y ≤ 0.6, normal.y ≥ 0.8, and a capsule that fits.
- Flood fill from the road, testing two horizontal rays between neighbours, to drop pockets inside buildings.
- Placed spawn markers win when present. Pick the point furthest from other players. *R: `findSpawns`, `pickSpawn`*

**Swept hit tests for anything fast.**
- At 18 m/s a ball skips past small targets between frames.
- Test the whole segment travelled this frame (`Line3`, a ray against the BVH) and take the nearest hit. *R: `src/magic.js` `update`*

<details><summary>Code: <code>src/magic.js</code> Magic.update (Rustline)</summary>

```js
const prev = b.pos.clone();
b.pos.addScaledVector(b.vel, dt);
// ...
// what this frame's path touches first: a wall, the target object, or (our balls) a player
let end = null, reached = false, hitPlayer = null, hitSky = null, first = Infinity;
const seg = new THREE.Line3(prev, b.pos), q = new THREE.Vector3();
const step = b.pos.clone().sub(prev);
const wall = step.lengthSq() > 0 && this.world.raycast(new THREE.Ray(prev, step.clone().normalize()), step.length());
if (wall) { // blocked, unless what it hit is the target object itself
  first = wall.distance;
  end = wall.point.clone();
  reached = !!b.target && !b.target.player && b.target.box.clone().expandByScalar(0.3).containsPoint(wall.point);
}
if (b.target && !b.target.player && seg.closestPointToPoint(b.target.center, true, q).distanceTo(b.target.center) < b.target.radius && prev.distanceTo(q) < first) {
  first = prev.distanceTo(q);
  end = q.clone();
  reached = true;
}
if (b.mine) for (const t of this.playerTargets()) { // anyone in the way gets hit, locked or not
  if (seg.closestPointToPoint(t.center, true, q).distanceTo(t.center) > PLAYER_RADIUS || prev.distanceTo(q) >= first) continue;
  first = prev.distanceTo(q);
  end = q.clone();
  reached = false;
  hitPlayer = t.player;
```

</details>

**Raycasting posed skinned creatures.**
- Stale bounding spheres make posed skinned meshes miss. Give them a huge bounding sphere, do a cheap sphere test first, then a full mesh test.
- Weak points: a hit counts only if the *first* surface point the ray touches is inside the weak sphere, so a sac on the back can't be hit through the front. *R: `src/rats.js` `hitTest`*

<details><summary>Code: <code>src/rats.js</code> attachWeakPoints, hitTest (Rustline)</summary>

```js
  model.traverse((o) => { if (o.isSkinnedMesh) o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); }); // raycast the posed mesh
// ...
hitTest(ray, maxDistance) {
    // ...
    sphere.radius = r.kind.hitRadius * r.scale;
    sphere.center.copy(r.root.position).y += r.kind.hitHeight * r.scale;
    let d = ray.intersectSphere(sphere, v) ? ray.origin.distanceTo(v) : Infinity;
    let weak = -1;
    const markers = r.weak?.map((marker, i) => sphere.set(marker.getWorldPosition(new THREE.Vector3()), r.kind.weakPoints[i].radius * r.scale).clone());
    if (markers?.some((m) => ray.intersectsSphere(m))) { // near a weak point: find the first bit of the creature the ray touches
      caster.ray.copy(ray);
      caster.far = maxDistance;
      const hit = caster.intersectObject(r.model, true)[0];
      if (hit) {
        d = Math.min(d, hit.distance);
        markers.forEach((m, i) => {
          if (m.containsPoint(hit.point) && (weak < 0 || r.kind.weakPoints[i].mult > r.kind.weakPoints[weak].mult)) weak = i;
        });
      }
    }
    if (d < maxDistance && (!best || d < best.distance)) best = { id: r.id, distance: d, weak };
```

</details>

**Server navigation in plain JS.**
- `lowpoly-sync bake --nav` gives a 0.5 m height grid (bytes in cm, 255 = blocked, max step 25 cm).
- A* is 8-connected with no corner cutting and a node budget (2,500 for a chase, 600 for a wander). If the goal is unreachable, head for the closest cell found.
- Repath every 0.8 s. *R: `shared/nav.js` `NavGrid`*

<details><summary>Code: <code>shared/nav.js</code> NavGrid.path (Rustline), <code>worker/rats.js</code> REPATH, RatHorde tick (Rustline)</summary>

*shared/nav.js*

```js
const BLOCKED = 255;
const MAX_STEP = 25; // cm between neighbouring cells
  // ...
  path(x, z, tx, tz, maxNodes = 4000) {
    // ...
    while (open.size && expanded < maxNodes) {
      // ...
      if (hk < bestH) { bestH = hk; best = k; }
      // ...
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= nx || nj >= this.nz) continue;
        const nk = nj * nx + ni;
        if (h[nk] === BLOCKED || Math.abs(h[nk] - h[k]) > MAX_STEP || closed.has(nk)) continue;
        if (di && dj && (h[j * nx + ni] === BLOCKED || h[nj * nx + i] === BLOCKED)) continue; // no corner cutting
    // ...
    // Unreachable within budget: head for the closest cell found.
    const cells = [];
    for (let k = best; k !== start; k = from.get(k)) cells.push(k);
```

*worker/rats.js*

```js
const REPATH = 0.8; // s
        // ...
        rat.path = this.gridOf(k).path(rat.x, rat.z, target.p[0], target.p[2], 2500);
        rat.repath = REPATH;
          // ...
          rat.path = this.gridOf(k).path(rat.x, rat.z, tx, tz, 600);
```

</details>

**One grid per agent size, and one per linked scene.**
- A 2 m boss squeezed through gaps on the default grid, so she gets her own grid (`stepOver 1.2` m).
- Linked scenes share coordinates, so each has its own grid, and creatures only see players in their scene. *R: `worker/rats.js` `gridOf`; DS: `realmNavs`*

**Height checks on melee reach.**
- Creatures bit players standing on trucks.
- A bite needs the player's feet within `reachUp` above the creature (at least 0.8 m), otherwise it waits underneath. *R: `RatHorde.reaches`*

## 3. MR: lining up with the real arena

**Move the rig, never the map.**
- yaw = angle(map red→blue) − angle(real red→blue). Rotate, then place the rig so the real red mark lands on the map's.
- Map coordinates never change, so the collider, the server and PC players are unaffected.
- While aligned, stick movement and snap turn are off: you walk. *R: `src/xr.js` `alignRig`; SDK: `RoomSetup`*

<details><summary>Code: <code>src/xr.js</code> XrMode.alignRig (Rustline)</summary>

```js
alignRig(realRed, realBlue, set = this.alignSet()) {
  const { origin, direction } = set; // (a raised pair: its height too, so the map's table meets the real one)
  savePlace(set.name);
  const mapDir = direction.clone().sub(origin).setY(0);
  const realDir = realBlue.clone().sub(realRed).setY(0);
  const yaw = Math.atan2(mapDir.x, mapDir.z) - Math.atan2(realDir.x, realDir.z);
  const rig = this.game.rig;
  rig.rotation.set(0, yaw, 0);
  const r = realRed.clone().applyAxisAngle(UP, yaw);
  rig.position.set(origin.x - r.x, origin.y - realRed.y, origin.z - r.z);
  // ...
  const off = realDir.length() - mapDir.length();
  // ...
  this.game.toast(Math.abs(off) > 0.3
```

</details>

**Mark spacing decides accuracy.**
- Floor marks 5 m or more apart. Warn if the real distance differs from the scene by more than 0.3 m.
- Table marks are 0.46 m apart, so 1 cm of error turns the scene about 1.2°: place them carefully. *R*

**Table-height marks (the default).**
- No crouching: the right controller touches red and the left touches blue.
- The floor is derived from the controller height and the table height.
- Use the grip position only, not its tilt. *R: `touchPoint`; SDK: `RoomSetup`*

**Set the real floor by touching it.**
- Floor y = the lower of grip and pointer positions − 3 cm (the controller shell below them).
- Save it per headset in localStorage. *R: `setFloor`*

<details><summary>Code: <code>src/xr.js</code> updateFloor, setFloor (Rustline)</summary>

```js
const CONTROLLER_BELOW = 0.03; // m: a Quest controller's shell below its grip / pointer points when touching the floor
const FLOOR_KEY = 'rustline.mrFloorY';
// ...
function saveFloor(y) {
  try { localStorage.setItem(FLOOR_KEY, String(y)); } catch {}
}
    // ...
    // lowest of the grip and the pointer origin (the ring end), minus how far the shell reaches below them
    const y = Math.min(new THREE.Vector3().setFromMatrixPosition(hand.grip.matrix).y, new THREE.Vector3().setFromMatrixPosition(hand.ray.matrix).y) - CONTROLLER_BELOW;
  // ...
  setFloor(y) {
    const d = y - this.floorY;
    this.floorY = y;
    saveFloor(y);
    this.game.rig.position.y -= d;
    this.game.rig.updateMatrixWorld(true);
```

</details>

**Never hard-code the number of sync places.**
- `map.anchorSets` is a list with the default first. Start from the set used last, and let A cycle through them.
- New places arrive as data. *R; SDK*

**Set up before joining, with the world hidden.**
- Floor, marks, confirm, then show the world and join.
- The confirming trigger pull must not count as a shot (`holdFire`). *R: `setup`; SDK: starter `playMr`*

**MR always needs one tap on the game's own page.**
- Browsers start MR only from a user gesture on that same page. A tap in the launcher (another page or tab) doesn't count.
- WebXR navigation (`sessiongranted`) would carry MR from one page to the next, but on Quest 3 it never fired: tested 2026-10-07, same site and cross-site, even with the browser's flag on.
- So, when launched with `mode=mr`, make the whole screen one "Tap anywhere to enter MR" button and start MR from that tap. Re-check after Quest Browser updates (Fortal OS keeps its /xr-test/ pages for that). *DS: `src/main.js` `tap-mr`*

**Re-align after a Quest view reset.**
- Holding the Meta button resets the reference space and slides the map off the room.
- Listen for `referenceSpace` `reset` and re-run alignment. *R: `onViewReset`; SDK: `mr.onReset`*

<details><summary>Code: <code>src/xr.js</code> onViewReset (Rustline)</summary>

```js
  r.xr.getReferenceSpace()?.addEventListener('reset', () => this.onViewReset());
// ...
/** The headset's view was reset: re-align to the room if the map was pinned to it. */
onViewReset() {
  if (!this.anchored || !this.game.world.map?.anchors) { this.game.toast('View reset'); return; }
  this.game.toast('View reset — mark the floor again to line the map up with the room');
  this.startAlign();
```

</details>

**Passthrough: hide the ground, keep the shadows.**
- In MR, hide sky, fog and `ground`-tagged models.
- A `ShadowMaterial` catcher (opacity 0.35, y = 0.005) lets props sit on the real floor.
- Scenes that are full worlds carry a marker tagged `mr-show-ground`.
- The web can't turn passthrough off mid-session, so "full" scenes simply cover it. *R: `updateLook`*

**Raised stages without physics.**
- Zones tagged `raise-<m>` lift the rig by the highest zone your head is over, eased. *R: `raise`*

<details><summary>Code: <code>src/xr.js</code> XrMode.raise (Rustline)</summary>

```js
raise(dt, head) {
  const g = this.game, realm = g.world.realm ?? 0;
  const map = g.world.realms?.[realm]?.map;
  this.raises ??= new Map();
  if (!this.raises.has(realm)) {
    this.raises.set(realm, (map?.markers ?? []).filter((m) => m.kind === 'zone').map((m) => {
      const tag = m.tags.find((t) => /^raise-[\d.]+$/.test(t));
      return tag ? { zone: m, by: Number(tag.slice(6)) } : null;
    }).filter(Boolean));
  }
  const feet = new THREE.Vector3(head.x, this.game.rig.position.y - (this.lift ?? 0) + this.floorY + 0.5, head.z);
  // nested zones (a stepped dais: lower step, upper step, stage): the highest one you're in
  let to = 0;
  for (const r of this.raises.get(realm)) if (r.by > to && map.inZone(r.zone, feet)) to = r.by;
  this.lift = THREE.MathUtils.damp(this.lift ?? 0, to, 14, dt);
  if (Math.abs(this.lift) < 1e-4 && !to) this.lift = 0;
  g.rig.position.y += this.lift - (this.appliedLift ?? 0);
  this.appliedLift = this.lift;
```

</details>

**Rides move the rig, then put it back.**
- Broom and train rides move the rig along a path from a shared clock.
- The path's turn is eased back to whole turns, and the rig is restored exactly on landing, so the room lines up again.
- Walking, snap turn and re-align are off during the ride. *R: `src/flight.js`*

**Linked scenes in one physical room.**
- Several aligned scenes share the room. A portal zone swaps the visible scene, collider, spawns and environment without moving you.
- Players in another scene show as dark silhouettes.
- Warn with a beep and a buzz within 3 m of someone in another scene, so people don't walk into each other. *R: `setRealm`, `watchPortals`*

## 4. MR: input, hands and physical play

**Hands as a fake gamepad.**
- Map tracked hands onto the same button shape as the controllers, so no other code changes:
  - Pinch is the trigger: on under 18 mm thumb-to-index, off over 35 mm (the gap stops flicker).
  - A fist is the grip: on under 75 mm mean fingertip-to-palm, off over 95 mm.
- Drive the grip pose from the palm, and set `grip.visible = true` (three hides it otherwise).
- Hands have no haptics, and fast movements (flicks, swings) lose tracking. *R: `src/xr-hands.js`; SDK: `XrHands`*

<details><summary>Code: <code>src/xr-hands.js</code> XrHands.update, pad, driveGrip (Rustline)</summary>

```js
const PINCH_ON = 0.018; // m between thumb and index tips: pinched
const PINCH_OFF = 0.035; // ...released (a gap so it doesn't flicker)
const FIST_ON = 0.075; // m: mean fingertip distance from the palm centre: a fist
const FIST_OFF = 0.095;
      // ...
      const pinchD = w(thumb).distanceTo(w(index));
      s.pinch = s.pinch ? pinchD < PINCH_OFF : pinchD < PINCH_ON;
      const palm = w(wrist).lerp(w(mid), 0.55);
      const curl = TIPS.reduce((sum, t) => sum + (j(t) ? w(j(t)).distanceTo(palm) : 0.1), 0) / TIPS.length;
      s.fist = s.fist ? curl < FIST_OFF : curl < FIST_ON;
    // ...
    const b = (pressed) => ({ pressed, value: pressed ? 1 : 0 });
      // ...
      buttons: [b(s.pinch), b(s.fist), b(false), b(false), b(false), b(side === 'left' ? tap && !busy : tap && busy)],
    // ...
    grip.visible = true; // three hides a grip with no controller pose
```

</details>

**Don't use left palm + pinch.**
- That's Quest's own system gesture, so the browser never sees it.
- Instead, a 5 cm MENU button on the back of the left wrist, pressed by the right index tip within 3 cm. It re-arms after the tip moves 7 cm away. *R: `wristButton`*

<details><summary>Code: <code>src/xr-hands.js</code> wristButton, XrHands.update (Rustline)</summary>

```js
const TAP = 0.03; // m: right index fingertip this close to the wrist button presses it
const TAP_REARM = 0.07; // m: ...and has to move this far away before it presses again
      // ...
      // the MENU button: on the back of the left wrist (out of the back of the hand, a little toward the elbow)
      const palmOut = along.clone().cross(across).normalize(); // out of the left palm
      this.button.position.copy(w(wrist)).addScaledVector(palmOut, -0.035).addScaledVector(along.clone().normalize(), -0.02);
    // ...
    // tapped with the right index fingertip?
    const left = this.state.left, tip = this.hands.right?.joints['index-finger-tip'];
    if (left) left.menuTap = false;
    if (this.button.visible && left?.tracked && tip?.visible) {
      const d = tip.getWorldPosition(new THREE.Vector3()).distanceTo(this.button.position);
      if (d > TAP_REARM) this.tapArmed = true;
      if (d < TAP && this.tapArmed) { this.tapArmed = false; left.menuTap = true; }
  // ...
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
```

</details>

**Measure physical speed in room space.**
- Convert with `rig.worldToLocal` before measuring, so stick moves, snap turns and pushes don't count as swings.
- Sweep points along the weapon (every ~12 cm, plus an invisible reach past the tip) and test each point's path since last frame against body spheres.
- Require no wall between the eyes and the contact. *R, DS: `src/xr.js` `physicalSwing`*

<details><summary>Code: <code>src/xr.js</code> XrMode.physicalSwing (Rustline)</summary>

```js
// The hitting part: the tip plus an invisible extension of swing.reach along the wrench (grip -> tip), sampled
// every ~12 cm, so low creatures (crawlers) don't need the tip right on the floor.
const axis = tip.clone().sub(g.gun.getWorldPosition(new THREE.Vector3())).normalize();
const n = Math.max(1, Math.ceil((s.reach ?? 0) / 0.12));
const blade = Array.from({ length: n + 1 }, (_, i) => tip.clone().addScaledVector(axis, ((s.reach ?? 0) * i) / n));
// Measure in the headset's room space, so stick movement, snap turns and physics pushes of the rig
// don't count as swinging: only your real arm (and body) movement does.
const bladeRoom = blade.map((p) => rig.worldToLocal(p.clone()));
const prevBlade = this.prevBlade;
this.prevBlade = bladeRoom;
if (!prevBlade || prevBlade.length !== bladeRoom.length) return;
const tipRoom = bladeRoom[0], prevRoom = prevBlade[0];
const speed = tipRoom.distanceTo(prevRoom) / dt;
// ...
// each blade point's path since last frame (last frame's points placed with the rig as it is now)
const paths = blade.map((p, i) => new THREE.Line3(rig.localToWorld(prevBlade[i].clone()), p));
```

</details>

**Swing numbers that worked.**
- **Wrench:** hits from 8 m/s, up to ×1.5 at 20 m/s, one hit per target per 0.25 s, reach 0.5 m past the tip.
- **Blades:** hit from 4 m/s (damage up to 12 m/s), per target 0.4 s, reach 0.9 m. Whoosh from 7.5 m/s, never while guarding.
- **Fists:** 3–8 m/s, ×1.5.
- **Measure, don't guess:** a first guess of 0.5–1.25 m swing travel was wrong; real swings were 1.5–2.5 m. *R `shared/game.js` `swing`; DS*

**Show tuning numbers on the wrist.**
- The wrist panel shows the last swing's peak speed (colour-coded) and distance.
- That's how the thresholds above were found, in real play. *R: `drawWrist`*

**Flick to cast.**
- A flick starts above 6 m/s at the wand tip. Cast when the speed drops below 85 % of the peak, or after 0.15 s.
- The peak picks the spell: 6+ Stunnis, 11+ Flammora, 16+ Ignivar, 21+ Nox Ultima.
- Re-arm only after the tip slows below 3 m/s. *R: `wandFlick`; SDK: wizard kit `Flick`*

<details><summary>Code: <code>client/kits/wizard/wand.js</code> Flick.update (SDK)</summary>

```js
update(tip, dt) {
  const prev = this.prev;
  this.prev = tip.clone();
  if (!prev || dt <= 0) return null;
  const speed = this.speed = tip.distanceTo(prev) / dt;
  if (speed < this.minSpeed * 0.5 && !this.cur) this.armed = true;
  if (this.cur) {
    this.cur.peak = Math.max(this.cur.peak, speed);
    this.cur.t += dt;
    if (speed < this.cur.peak * 0.85 || this.cur.t > 0.15) { const peak = this.cur.peak; this.cur = null; return peak; }
    return null;
  }
  if (speed >= this.minSpeed && this.armed) { this.armed = false; this.cur = { peak: speed, t: 0 }; }
  return null;
}
```

</details>

**Separate intent with a modifier.**
- Stray flicks fired attack spells, and attacks hit objects.
- Grip held = attack spells at players only. No grip = magic at objects only. *R: `mayCast`; SDK: wizard kit*

**Hold the blade in the grip, aim guns along the ray.**
- A blade on the pointer ray stuck out at the wrong angle.
- Put blades under the controller *grip* (−Z along a rod in the fist), with the hilt's grip point at the palm.
- Guns stay on the pointer ray. *DS: `connectHand`, `bladeRoot`*

**Deliberate gestures for state changes.**
- **Lighting the blade:** click the right thumbstick. With hands: pinch and hold 1 s.
- **Putting it away:** hold grip 1 s. A quick grip mid-fight did it by accident.
- **Taking a weapon away:** hold to confirm (1 s). *DS: `bladeAway`*

**Blade clashes that last.**
- Sample 13 points along blade A against the segment of blade B; they meet under 0.14 m.
- Track contact per pair. The first frame plays a spark, a sound and a 0.8 buzz. While they touch: sparks every 0.04 s, a sizzle every ~0.2 s, a light buzz every 0.1 s.
- Rebuild remote blades from the avatar's hand, so it works for any pair, in any scene. *DS: `src/temple.js` `bladeLock`*

<details><summary>Code: <code>src/temple.js</code> bladeLock / meet (Destiny Star)</summary>

```js
const CLASH = 0.14; // m between two blades: they meet
// ...
for (let i = 0; i < blades.length; i++) for (let j = i + 1; j < blades.length; j++) {
  const a = blades[i], b = blades[j], at = this.meet(a, b);
  if (!at) continue;
  const key = `${a.id}|${b.id}`, mine = a.mine || b.mine;
  touching.add(key);
  let lock = this.locks.get(key);
  if (!lock) { // they just met: the clash
    lock = { spark: 0, hiss: 0.15, buzz: 0 };
    this.locks.set(key, lock);
    // ...
    if (mine) g.xr?.pulse?.('right', 0.8, 60);
  }
  if ((lock.spark -= dt) <= 0) { lock.spark = this.noClashFx ? 0.04 : 0.1; this.sparkShower(at, [a.color, b.color]); } // (studio bursts: fewer, fuller)
  if ((lock.hiss -= dt) <= 0) { lock.hiss = 0.16 + Math.random() * 0.08; sfx.sizzle?.(); }
  if (mine && (lock.buzz -= dt) <= 0) { lock.buzz = 0.1; g.xr?.pulse?.('right', 0.35, 40); }
}
// ...
for (let k = 0; k <= 12; k++) {
  p.lerpVectors(a.grip, a.tip, k / 12);
  line.closestPointToPoint(p, true, q);
  const d = p.distanceTo(q);
  if (d < best) { best = d; at = p.clone().lerp(q, 0.5); }
}
```

</details>

**Deflecting bolts: a band, every frame.**
- The meet zone is 0.8 m to 0.2 m from the chest, checked every frame the bolt is in it.
- A deflect needs the bolt within 0.35 m of the blade.
- **Guard stance (after 3 deflects):** blade within 35° of upright and the grip within 0.7 m of the chest. *DS: `tryDeflect`, `guarding`*

<details><summary>Code: <code>src/temple.js</code> updateBolts / tryDeflect / guarding (Destiny Star)</summary>

```js
const MEET = 0.8; // m from your chest: where a swing / the guard starts meeting the bolt (30 cm in from 1.1: the user)
const MEET_UNTIL = 0.2; // m: a swing still catches it all the way in to here
// ...
const COS_UPRIGHT = Math.cos(THREE.MathUtils.degToRad(35));
// ...
const d = b.mesh.position.distanceTo(this.chest());
if (!b.back && d < MEET && d > MEET_UNTIL) { // (each frame on its way in: a swing a moment late still catches it)
  b.met = true;
  if (this.tryDeflect(b)) continue;
}
// ...
if (g.xr) {
  const seg = this.bladeSegment();
  if (seg && new THREE.Line3(seg.grip, seg.tip).closestPointToPoint(b.mesh.position, true, v3()).distanceTo(b.mesh.position) < 0.35) how = 'swing';
} else if ((g.swingT ?? 0) > 0) how = 'swing';
if (!how && this.guarding()) how = 'guard';
// ...
const seg = this.bladeSegment();
if (!seg) return false;
const dir = seg.tip.clone().sub(seg.grip).normalize();
const chest = this.chest();
return dir.y > COS_UPRIGHT && seg.grip.distanceTo(chest) < 0.7;
```

</details>

**The Force: aim and gestures on hand speed.**
- **Aim:** 20° below the left controller's ray (40° felt like pointing at the ceiling). Cone 0.32 rad in MR, 0.2 rad on PC.
- **Gestures**, measured on hand velocity, with a 0.5 s cooldown each:
  - pull: grip held and hand toward you > 1.4 m/s (was 2.2)
  - push: hand along the aim > 1.1 m/s (was 1.8), no button
- **A reticle** snaps to what you'd take, scaled with distance (×0.03), so it's the same size on screen. *DS: `src/force.js`*

<details><summary>Code: <code>src/force.js</code> aim / mrInput (Destiny Star)</summary>

```js
const CONE = 0.2; // rad around the aim that picks an object
const CONE_MR = 0.32; // rad: wider with the left hand (a hand ray wobbles more than the view)
// ...
const AIM_DOWN = THREE.MathUtils.degToRad(20); // MR: the Force aims this far below the left controller's ray (the user: more forward, less up)
const SNAP_PULL = 1.4; // m/s of the left hand toward you: a pull (MR; was 2.2)
const SNAP_PUSH = 1.1; // m/s of the left hand forward: a push (MR, no button needed: the user; was 1.8 with the trigger)
// ...
return { from: ray.getWorldPosition(v3()), dir: v3().set(0, -Math.sin(AIM_DOWN), -Math.cos(AIM_DOWN)).transformDirection(ray.matrixWorld) };
// ...
// the hand's speed against your head (your body), not the world: running or the thumbstick carries the hand along
// too, and that read as a shove (holding something and running pushed it away: the user)
const rel = at.clone().sub(head);
const vel = this.prevHand && dt > 0 ? rel.clone().sub(this.prevHand).divideScalar(dt) : v3();
this.prevHand = rel;
const toward = head.clone().setY(at.y).sub(at).normalize(); // from the hand to you, level
// ...
if (this.held && this.held.mode !== 'hand' && grip && vel.dot(toward) > SNAP_PULL) { const o = this.held; this.drop(); this.pull(o, true); this.regrip = true; } // (into your hand)
if (!this.pushCd && vel.dot(this.aim().dir) > SNAP_PUSH && (!grip || this.held)) { // (a shove: no trigger needed; with grip only for what you hold)
  const o = this.held ?? this.aimed();
  if (o) { this.push(o); this.pushCd = 0.5; this.regrip = true; }
}
// ...
r.ring.scale.setScalar(d * (locked ? 0.03 : 0.02)); // (the same size on screen at any distance; bigger on a target)
```

</details>

**Don't re-grab what you just threw.**
- With grip still held, the sweep re-lifted the pushed object.
- A `regrip` latch is set after a push or pull and cleared only on grip release. *DS: `mrInput`*

<details><summary>Code: <code>src/force.js</code> mrInput (Destiny Star)</summary>

```js
if (!grip) this.regrip = false;
// grip held: sweep the reticle onto one and it lifts (not one you just threw: let go of grip first; not one in flight)
if (grip && !this.held && !this.regrip) { const o = this.aimed(); if (o && (gripPressed || !o.mode)) this.lift(o); }
if (!grip && this.held) this.drop();
if (this.held && this.held.mode !== 'hand' && grip && vel.dot(toward) > SNAP_PULL) { const o = this.held; this.drop(); this.pull(o, true); this.regrip = true; } // (into your hand)
if (!this.pushCd && vel.dot(this.aim().dir) > SNAP_PUSH && (!grip || this.held)) { // (a shove: no trigger needed; with grip only for what you hold)
  const o = this.held ?? this.aimed();
  if (o) { this.push(o); this.pushCd = 0.5; this.regrip = true; }
}
```

</details>

**Pull into the hand, use it as a shield.**
- A pulled object is held at the palm while grip is down.
- It blocks bolts whose path this frame crosses its sphere (radius `max(0.18, size × 0.6)`), with a spark and a buzz. *DS: `handPoint`, `blocks`*

<details><summary>Code: <code>src/force.js</code> handPoint / blocks (Destiny Star), <code>src/temple.js</code> updateBolts (Destiny Star)</summary>

*src/force.js*

```js
/** Where an object sits in your left hand: just past the palm, along where the hand points. */
handPoint(o) {
  const hand = this.game.xr?.hands?.left?.grip;
  if (!hand) return null;
  return hand.getWorldPosition(v3()).addScaledVector(this.aim().dir, Math.min(0.35, o.size * 0.5 + 0.04));
}

/** A bolt flying from a to b: does the object in your hand stop it? Where it hits, or null. */
blocks(a, b) {
  const o = this.held;
  if (!o || o.mode !== 'hand') return null;
  const r = Math.max(0.18, o.size * 0.6), q = new THREE.Line3(a, b).closestPointToPoint(o.pos, true, v3());
  return q.distanceTo(o.pos) < r ? q : null;
}
```

*src/temple.js*

```js
const was = b.mesh.position.clone();
b.mesh.position.addScaledVector(b.dir, step);
const shield = !b.back && g.force?.blocks?.(was, b.mesh.position); // (a crate in your hand: it stops there)
if (shield) {
  g.spark(shield, '#ffb070');
  sfx.impact(0.5);
  g.xr?.pulse?.('left', 0.6, 50);
  b.mesh.removeFromParent();
  this.bolts.splice(i, 1);
  continue;
}
```

</details>

**Touch, not pointing, for small items.**
- Pointing at closely spaced crystals picked the wrong one.
- MR picks by touch only, with the hand within 8 cm (18 cm, then 12, were too far). A tick buzz plays when the candidate changes. *DS: `aimedCrystal`*

<details><summary>Code: <code>src/journey.js</code> aimedCrystal (Destiny Star)</summary>

```js
const CRYSTAL_REACH = 0.08; // m: MR, your right hand this close to a crystal takes that one (touch it: no pointing from afar)
// ...
aimedCrystal(gt) {
  const hand = this.game.xr?.hands?.right, list = gt.crystals ?? [];
  let best = null, bestD = CRYSTAL_REACH;
  if (hand) {
    const at = hand.grip.getWorldPosition(new THREE.Vector3());
    for (const c of list) { const d = c.at.distanceTo(at); if (d < bestD) { bestD = d; best = c; } }
    return best; // (MR: only by touch)
  }
  // ...
}
// ...
this.crystalPick = this.aimedCrystal(this.atGate);
if (this.crystalPick && this.crystalPick !== this.lastCrystal) g.xr?.pulse?.('right', 0.25, 25); // (a tick as you touch one)
this.lastCrystal = this.crystalPick;
```

</details>

**Pose gestures with explicit numbers.**
- **Duel salute:**
  - the wand tip at or above eye height − 15 cm, at least 8 cm in front of the face
  - the wand within ~50° of upright
  - facing the opponent
- **Eating:** a dish within 14 cm of a "mouth" point 9 cm below and 6 cm in front of the eyes. Re-arm after 24 cm away.
- **Shouting:** the left hand within 16 cm of the mouth. *R: `src/duel.js`, `src/hall.js`; DS*

**Head-aimed crosshair.**
- The headset's forward, 6° down, smoothed with a damping of 4/s (about 0.25 s to catch up).
- Scaled with distance (d × 0.02), so it's ~1.2° at any range.
- Soft-lock cones: 4° on PC, 15° in MR. *R: `aimLook`*

<details><summary>Code: <code>src/xr.js</code> aimLook, updateCrosshair (Rustline), <code>shared/magic.js</code> SPELL (Rustline)</summary>

*src/xr.js*

```js
const AIM_DROP = THREE.MathUtils.degToRad(6); // the attack crosshair sits this far below the headset's forward (~2 m at 20 m)
const AIM_DAMP = 4; // 1/s: how quickly the crosshair follows the head (lower = steadier; 4 = ~0.25 s to catch up)
  // ...
  aimLook() {
    const q = this.game.camera.getWorldQuaternion(new THREE.Quaternion());
    return new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(1, 0, 0), -AIM_DROP).applyQuaternion(q);
    // ...
    const raw = this.aimLook();
    if (!this.gaze) this.gaze = raw;
    else this.gaze.lerp(raw, 1 - Math.exp(-AIM_DAMP * dt)).normalize();
    this.game.aimGaze = this.gaze;
    // ...
    this.crosshair.scale.setScalar(d * 0.02); // ~1.2 degrees across at any distance
```

*shared/magic.js*

```js
export const SPELL = {
  // ...
  lockDesktop: 0.07, // rad (~4 degrees) around the crosshair that soft-locks a target
  lockMr: 0.26, // rad (~15 degrees) around where the headset looks
};
```

</details>

**A button press must be seen by everyone who asks in that frame.**
- A "just pressed" check that remembers the last state answers *true* only to the first reader. Push-to-talk read the left trigger before re-aligning did, so the blue Table mark ignored the left controller from the menu (the first setup worked: no push-to-talk then).
- Cache each button's answer per frame, so every reader gets the same one. *DS, R: `src/xr.js` `button`*

**Every step of an MR flow needs something running it each frame.**
- Destiny Star's frame ran the room setup *or* the game once joined. A new step in between (the character creator, before joining) had nothing reading the controllers or drawing panels, so the player saw the setup's last prompt frozen.
- When you add a step, give it its own per-frame update. Test it by pressing real (emulated) buttons through frames, not by calling its functions: that test passed while the headset was stuck. *DS: `src/xr.js` `updatePreJoin`*

**Menus pause weapons.**
- While a hand menu or alignment is up, triggers don't fire until released.
- A flick with the menu open shows a hint at most every 3 s. *R: `holdFire`, `menuFlick`*

**Comfort.**
- No camera shake or recoil in the headset; use haptics instead.
- Stick speed 3.2 m/s in MR (6.2 on PC).
- Snap turn 45° around the head: triggers above 0.7, re-arms below 0.3. *R: `turn`; DS: `shake`*

## 5. Avatars and animation

**Retarget library clips by world-space deltas.**
- Clips store rotations relative to the T-pose under canonical bone names. `measureRig` records each rig's rest pose and a canonical frame. `bakeClip` samples at 30 fps.
- Flip any quaternion that lands in the opposite hemisphere from the previous key, to avoid spins.
- Scale root motion by hips height. *R: `src/humanoid.js`*

<details><summary>Code: <code>src/humanoid.js</code> bakeClip (Rustline)</summary>

```js
export function bakeClip(rig, data, opts = {}) {
  const fps = opts.fps ?? 30;
      // ...
      if (canon) {
        world = Ci.clone().multiply(canonWorld(canon, t)).multiply(C).multiply(rig.restWorldQ.get(node));
        const local = parentWorld.clone().invert().multiply(world);
        values.get(node).push(local.x, local.y, local.z, local.w);
      // ...
      v.applyQuaternion(Ci).multiplyScalar(rig.hipsHeight);
    // ...
    for (let k = 4; k < arr.length; k += 4) {
      if (arr[k] * arr[k - 4] + arr[k + 1] * arr[k - 3] + arr[k + 2] * arr[k - 2] + arr[k + 3] * arr[k - 1] < 0) {
        for (let n = 0; n < 4; n++) arr[k + n] = -arr[k + n];
```

</details>

**Layer upper and lower body.**
- Bake idle and run for the legs, aim and melee for the upper body.
- Bake each emote twice (full and upper body): standing plays the full emote; running plays its upper half over the run. *R: `src/avatar.js`*

**three.js only writes a bone when its value changed.** This caused two bugs:
- **Hand-posed bones stuck** (IK arms, torso lean) while a clip was paused. Fix: restore them to last frame's clip pose before `mixer.update`.
- **Two mixers on one rig:** a dance over an NPC's own Walk showed the walk for one frame wherever a dance bone held still. Fix: stop the NPC's own clip while the dance plays. *R: `src/avatar.js` `Avatar.update`, `src/magic.js` `dance`*

<details><summary>Code: <code>src/avatar.js</code> Avatar.update (Rustline), <code>src/magic.js</code> Magic.dance (Rustline)</summary>

*src/avatar.js*

```js
// The mixer skips bones whose animated value didn't change (e.g. the paused aim pose), so put back
// the bones we pose by hand (torso lean, MR arms) before it runs, or those poses would stick.
this.posedBones ??= POSED.map((n) => this.bones[n]).filter(Boolean);
if (this.clipPose) this.posedBones.forEach((b, i) => b.quaternion.copy(this.clipPose[i]));
this.mixer.update(dt);
this.clipPose = this.posedBones.map((b) => b.quaternion.clone());
```

*src/magic.js*

```js
// the scene's own loop (e.g. Walk) stops meanwhile: three.js only writes a bone when its value changed, so on
// frames where a dance bone holds still, the scene's clip showed through for a frame (limbs flicking)
const own = t.map.animation(t.id);
if (own?.current) { t.sceneClip ??= own.current; own.stop(); }
```

</details>

**Others see your real MR hands.**
- MR clients send the weapon pose and both hands (relative to the feet, rounded to mm) at 20 Hz.
- Remote avatars solve both arms with an analytic two-bone IK and put the weapon exactly at its real pose, so tracers match.
- After 500 ms with no MR data, fall back to normal animation. *R: `setMrPose`, `solveArm`*

<details><summary>Code: <code>src/avatar.js</code> setMrPose, mrActive, solveArm (Rustline), <code>src/xr.js</code> XrMode.handPose (Rustline)</summary>

*src/avatar.js*

```js
setMrPose(g, l, r) {
  if (!Array.isArray(g) || g.length !== 7) return;
  const m = (this.mr ??= { gunPos: new THREE.Vector3(), gunQ: new THREE.Quaternion(), left: null, fresh: true });
  m.targetPos = new THREE.Vector3(g[0], g[1], g[2]);
  m.targetQ = new THREE.Quaternion(g[3], g[4], g[5], g[6]).normalize();
  // ...
  this.mrAt = performance.now();
// ...
mrActive() {
  return !!this.mr && performance.now() - (this.mrAt ?? 0) < 500;
// ...
solveArm(side, target, handWorldQ) {
  // ...
  const toTarget = target.clone().sub(A);
  const d = THREE.MathUtils.clamp(toTarget.length(), 0.05, l1 + l2 - 1e-3);
  // ...
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const elbow = A.clone().addScaledVector(dir, a).addScaledVector(perp, h);
  aimBone(upper, lower, elbow);
  aimBone(lower, hand, A.clone().addScaledVector(dir, d));
```

*src/xr.js*

```js
const r3 = (n) => Math.round(n * 1000) / 1000;
  // ...
  const p = gun.getWorldPosition(new THREE.Vector3()).sub(feet);
  const q = gun.getWorldQuaternion(new THREE.Quaternion());
  out.g = [p.x, p.y, p.z, q.x, q.y, q.z, q.w].map(r3);
```

</details>

**Skinned outfits on one rig.**
- Every piece carries the full skeleton in the same bind pose. Rebind it to the base's bones by name, and set `frustumCulled = false`.
- Recolour by material name (`skin`, `hair`, `eyes`) on per-avatar clones, setting the colour directly (vertex colours keep the shading).
- Save looks by model ids, not list indices. *R: `src/outfits.js`*

<details><summary>Code: <code>src/outfits.js</code> dress, recolor, hairFor (Rustline)</summary>

```js
return list.find((p) => p.id === h) ?? (/^\d+$/.test(h) ? list[Number(h)] : null) ?? list.find((p) => p.tags.includes('default')) ?? null;
// ...
const bones = new Map();
model.traverse((o) => { if (o.isBone && !bones.has(o.name)) bones.set(o.name, o); });
  // ...
  for (const mesh of meshes) {
    const sk = mesh.skeleton;
    const mapped = sk.bones.map((b) => bones.get(b.name) ?? model);
    mesh.bind(new THREE.Skeleton(mapped, sk.boneInverses), mesh.bindMatrix);
    mesh.frustumCulled = false;
    // ...
    const out = mats.map((m) => {
      if (!(m.name in colors)) return m;
      const own = m.userData.own ? m : Object.assign(m.clone(), { name: m.name });
      own.userData.own = true;
      own.color.set(colors[m.name]);
```

</details>

**Per-avatar material clones for state looks.**
- Models share materials, so dimming "other scene" players or tinting a potion effect needs per-mesh clones. *R: `setDimmed`, `setTint`*

**Make death authoritative.**
- On death: stop every other action, play death at weight 1, and ignore damage.
- A late snapshot may only replace a dying creature if it comes back at full HP (the room restarted).
- **No death clip?** Tip over 90° in 0.6 s, lie there, then sink and remove. *DS: `src/rats.js`*

<details><summary>Code: <code>src/rats.js</code> kill / update / snapshot (Destiny Star)</summary>

```js
// (dying: let it finish; only a fresh one at full health under its id means the room restarted)
if (r && r.kind === kind && r.dying >= 0 && !(hp != null && maxHp && hp >= maxHp)) continue;
// ...
kill(id) {
  const r = this.rats.get(id);
  if (!r || r.dying >= 0) return;
  r.dying = 0;
  if (r.actions.death) { // only its death plays now (nothing blended in: the boss's kneel drops his hips all the way)
    for (const a of Object.values(r.actions)) if (a !== r.actions.death) a.stop();
    r.current = null;
    r.actions.death.reset().setEffectiveWeight(1).play();
  }
  // ...
}
// ...
if (!r.actions.death) { // no death clip: he topples over backwards and lies on the ground
  const k = Math.min(1, r.dying / 0.6), e = k * k; // (falling: faster as he goes)
  r.model.rotation.x = -e * Math.PI / 2;
  // ...
}
const hold = (r.actions.death?.getClip().duration ?? 0.6) + 3.5; // (lying there a while)
if (!r.kind.wreck && r.dying > hold) r.model.position.y -= dt * 0.5 * Math.max(1, r.kind.hitRadius); // then sinks away
```

</details>

**Hide parts of a skinned effect.**
- `visible = false` didn't stick on parts of a skinned FX model. Scale the part's bone to 1e-4 after every mixer update instead. *DS: `hideSmoke`*

<details><summary>Code: <code>src/rats.js</code> hideSmoke (Destiny Star)</summary>

```js
/** The black smoke parts of an FX model, hidden (the user: no black smoke). */
const noSmoke = (root) => { const out = []; root.traverse((o) => { if (/smoke/i.test(o.name)) { o.visible = false; out.push(o); } }); return out; };
const hideSmoke = (bones) => { for (const b of bones ?? []) b.scale.setScalar(1e-4); }; // (skinned: shrink its bone after each update)
// ...
r.mixer.update(dt);
for (const d of r.damage ?? []) { d.mixer.update(dt); hideSmoke(d.smoke); }
if (r.fx) {
  // ...
  r.fx.mixer.update(dt);
  hideSmoke(r.fx.smoke);
}
```

</details>

**Scale in from the moving bone.**
- Scaling a landing shuttle's root pulled it toward its landing spot.
- Scale its hull bone instead (from 0.001, ease-out over 1.2 s). *DS: `src/raid.js` `grower`*

## 6. Multiplayer and netcode

**The room decides; clients ask.** Validate every message:
- **Size:** 4 KB max.
- **Numbers:** finite and clamped.
- **Rates:** firing at 0.7× the weapon's interval, emotes 400 ms, gates 1 s.
- **Hit range:** weapon range + 6 m slack, since positions lag 50–100 ms; melee gets 1.5 m.
- **Melee bonus:** clamped to the weapon's maximum.
- **Spell hits:** must name a real recorded cast, once, within 4 s, in the same scene.
- **Projectile impacts:** must lie on the projectile's path. *R: `worker/index.js`; SDK: `WizardRules`*

<details><summary>Code: <code>worker/index.js</code> webSocketMessage, slack, meleeMult (Rustline)</summary>

```js
/** Allowed distance beyond a weapon's range (positions lag ~50-100 ms; melee stays tight). */
const slack = (weapon) => (weapon.melee ? 1.5 : 6);
/** Melee damage multiplier sent by MR physical swings (swing speed), clamped to the weapon's max. */
const meleeMult = (weapon, hit) => (weapon.melee ? Math.min(weapon.swing?.maxBonus ?? 1, Math.max(1, num(hit.m) || 1)) : 1);
/** A fixed-length number array (MR hand poses), each value clamped to +-lim, else undefined. */
const vec = (a, n, lim) => (Array.isArray(a) && a.length === n ? a.map((v) => Math.max(-lim, Math.min(lim, num(v)))) : undefined);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
    // ...
    if (msg?.t !== 'rtc' && raw.length > 4096) return; // (voice call offers run to a few KB)
        // ...
        if (now - me.lastShot < gap * 1000 * 0.7) return;
        // ...
        const rel = at.map((v, i) => v - shot.o[i]);
        const along = rel[0] * shot.d[0] + rel[1] * shot.d[1] + rel[2] * shot.d[2];
        const off = Math.hypot(...rel.map((v, i) => v - shot.d[i] * along));
        const drop = 0.5 * p.gravity * (t + 0.3) ** 2;
        if (along < -1 || along > p.speed * (t + 0.5) + 2 || off > 1.5 + drop) return; // not on its path
```

</details>

**Relay only fields you know.** The position relay rebuilds each message from known fields. A new state field (a broom flag) that isn't added there never reaches anyone. *R: case `'s'`*

<details><summary>Code: <code>worker/index.js</code> webSocketMessage case 's' (Rustline)</summary>

```js
case 's': {
  // movement state: relay to everyone else
  if (!me.alive || !Array.isArray(msg.p)) return;
  const p = msg.p.slice(0, 3).map(num);
  this.positions.set(me.id, p);
  (this.realmOf ??= new Map()).set(me.id, num(msg.rm) | 0); // which linked scene they're in
  this.broadcast({ t: 's', id: me.id, p, y: num(msg.y), x: num(msg.x), m: num(msg.m) | 0, w: WEAPONS[msg.w] ? msg.w : 'rifle', g: vec(msg.g, 7, 3), l: vec(msg.l, 3, 3), r: vec(msg.r, 3, 3), rm: num(msg.rm) | 0, ct: num(msg.ct) | 0, br: num(msg.br) | 0, ...(msg.br === 2 ? { c: num(msg.c) } : {}) }, ws); // br: broom (src/flight.js), c: the rider's clock (smooth playback)
```

</details>

**Hibernation-safe state.**
- With the WebSocket hibernation API, per-player state that must survive goes in `serializeAttachment`. Positions live in memory, since clients resend them 20× a second.
- Scores and looks are saved by a private per-tab key. *R; SDK: `FortalRoom`*

**Reconnects are normal.**
- **The tab's key:** each tab keeps a private key in sessionStorage. A new socket with the same key takes over the old one; otherwise the room restores saved fields.
- **Client:** pings every 2 s, with a 6 s silence watchdog and backoff `min(8 s, 0.4 s × 2^n)`.
- **Rebuild from every welcome.** The room may have restarted.
- *R bug: outfits reset on reconnect until the look was saved.* *R; SDK: `RoomClient`, `saved`*

<details><summary>Code: <code>src/game.js</code> sessionKey, reconnectSoon, onWelcome (Rustline), <code>worker/index.js</code> fetch (socket takeover) (Rustline)</summary>

*src/game.js*

```js
  const k = sessionStorage.getItem('playerKey') ?? fresh;
  sessionStorage.setItem('playerKey', k);
// ...
reconnectSoon(attempt) {
  // ...
  const delay = Math.min(8000, 400 * 2 ** attempt);
// ...
onWelcome(msg) {
  // ...
  // Rebuild the room from the server's view.
  for (const id of [...this.remotes.keys()]) this.removeRemote(id);
  this.players.clear();
    // ...
    this.pingTimer = setInterval(() => this.send({ t: 'ping', c: performance.now() }), 2000);
    this.watchdog = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN && performance.now() - this.lastMessageAt > 6000) this.ws.close();
    }, 1000);
```

*worker/index.js*

```js
// Reconnect while the old connection is still hanging around: take it over.
let previous = null;
if (key) {
  const ghost = this.ctx.getWebSockets().find((ws) => ws.deserializeAttachment()?.key === key);
  if (ghost) {
    previous = ghost.deserializeAttachment();
    this.leave(ghost, true);
```

</details>

**Drop silent sockets.**
- A sleeping headset keeps its socket open, sits on the scoreboard and keeps the room's simulation running.
- Close sockets silent for 90 s. *R: `dropIdle`; SDK: `FortalRoom`*

<details><summary>Code: <code>worker/index.js</code> dropIdle (Rustline)</summary>

```js
// Clients ping every 2 s (a background tab may slow that to once a minute); silent longer than this = gone.
const IDLE_TIMEOUT = 90 * 1000;
  // ...
  dropIdle(now) {
    for (const ws of this.ctx.getWebSockets()) {
      const id = ws.deserializeAttachment()?.id;
      if (!id) continue;
      const seen = this.lastSeen.get(id);
      if (seen === undefined) this.lastSeen.set(id, now); // room just woke up: give it a full timeout
      else if (now - seen > IDLE_TIMEOUT) {
        try { ws.close(4001, 'idle'); } catch {}
        this.leave(ws);
```

</details>

**One room clock.**
- The welcome carries the room's `now`, and clients keep the offset.
- Group events (trains, broom flights, raids) store only *timestamps*. Every client computes everything from them, with any speed profile stepped identically on every client, so formations hold. *R, DS*

**Timelines that handle late joiners.**
- Each beat runs once via `step(key, when, fn)` and knows how late it is.
- A player who joins late jumps straight to end states (landed, ruined, ramp open) instead of replaying them. *DS: `src/raid.js`, `src/escort.js`*

<details><summary>Code: <code>src/raid.js</code> update (step) (Destiny Star)</summary>

```js
const e = (g.serverNow() - s.t0) / 1000, c = this.cfg;
const step = (key, when, fn) => { if (e >= when && !this.done[key]) { this.done[key] = true; fn(); } };
// the house: its top blows apart as the raid begins (a late arrival finds it already in ruins)
step('boom', 0, () => {
  if (e >= BLAST) { this.house?.play('Ruined'); return; }
  this.house?.play('Explode', { loop: false });
  // ...
});
step('ruined', BLAST, () => this.house?.play('Ruined'));
// ...
// shuttle A: in the sky, then down (a late arrival sees it down already, just opening up)
step('aSky', 0, () => { if (e < sky) { this.a?.play('Land', { loop: false, speed: 0 }); this.appear(this.aObj, this.aGrow); } else this.show(this.aObj, this.aGrow); });
step('aLand', sky, () => { if (e < sky + LAND) this.a?.play('Land', { loop: false }); });
step('aOpen', sky + LAND, () => this.a?.play('Ramp Open', { loop: false }));
```

</details>

**Whoever moves it simulates it.**
- **The mover** runs the physics and sends positions every 0.08 s, plus once when it settles.
- **The room** keeps the last spot for late joiners.
- **Everyone else** eases toward it (lerp 12/s).
- **No snatching:** an object someone moved in the last 600 ms can't be taken. *DS: `src/force.js` `send`, `remote`*

<details><summary>Code: <code>src/force.js</code> update / send / remote / aimed (Destiny Star)</summary>

```js
const SEND_EVERY = 0.08; // s
// ...
if (o.by && o.by !== this.game.myId && performance.now() - (o.byAt ?? 0) < 600) continue; // someone else has it
// ...
if (o.by && o.by !== me) { // someone else moves it: ease toward their last word
  if (o.net) o.pos.lerp(o.net, Math.min(1, dt * 12));
  this.place(o);
  continue;
}
// ...
if (o.vel.lengthSq() < 0.05) { o.vel.set(0, 0, 0); o.mode = null; o.thrown = false; this.sendT = 0; this.send(o); }
// ...
if ((this.sendT -= dt) <= 0) { this.sendT = SEND_EVERY; this.send(o); }
// ...
send(o) {
  this.game.send({ t: 'force', k: o.key, p: o.pos.toArray().map((n) => Math.round(n * 100) / 100), m: o.mode ? 1 : 0 });
}
// ...
remote(msg) {
  // ...
  o.by = msg.id;
  o.byAt = performance.now();
  // ...
  (o.net ??= v3()).fromArray(msg.p);
}
```

</details>

**One-time events decided by the room.**
- A pushed rock deals 100 damage once: the client reports `rockhit`, the room checks it's not already gone, applies the damage and broadcasts `rockshatter`.
- Late joiners get the gone list and shatter those rocks quietly. *DS: case `'rockhit'`*

<details><summary>Code: <code>worker/index.js</code> case 'rockhit' (Destiny Star), <code>src/game.js</code> rocksGone / case 'rockshatter' (Destiny Star)</summary>

*worker/index.js*

```js
const ROCK_DAMAGE = 100; // a Force-pushed rock hitting a droid (Space Saga escort: the user)
// ...
case 'rockhit': { // Space Saga (src/force.js): a Force-pushed rock hit a droid: 100 damage, and the rock shatters (once)
  const rat = this.horde.rats.get(msg.id);
  if (!rat || !me.alive || typeof msg.k !== 'string' || msg.k.length > 40) return;
  if ((this.rocksGone ??= new Set()).has(msg.k)) return;
  if (!/^\d+:/.test(msg.k) || +msg.k.split(':')[0] !== (rat.rm ?? 0)) return; // (a rock in the droid's own scene)
  this.rocksGone.add(msg.k);
  this.hurtCreature(ws, me, rat, ROCK_DAMAGE, false);
  this.broadcast({ t: 'rockshatter', k: msg.k });
  break;
}
```

*src/game.js*

```js
for (const k of msg.rocksGone ?? []) this.force?.shatter(k, true); // (rocks already broken)
// ...
case 'rockshatter': // a Force-pushed rock broke on a droid (src/force.js)
  this.force?.shatter(msg.k);
  break;
```

</details>

**Smooth remote players.**
- **Normal movement:** ease with `1 − exp(−14 dt)`, snap beyond 5 m, turn the shortest way.
- **Fast movers (brooms):** send their own clock. Play back 0.1 s behind between buffered updates, extrapolating at most 0.2 s. *R: `ridePosition`; SDK: `Players`*

<details><summary>Code: <code>src/game.js</code> Game.frame, ridePosition (Rustline)</summary>

```js
const RIDE_DELAY = 0.1; // s: remote broom riders are drawn this far behind their updates (smooth at any speed)
      // ...
      if (!r.snap && r.buf?.length > 1) a.root.position.copy(this.ridePosition(r)); // on a broom: played back
      else if (!r.snap) {
        if (a.root.position.distanceTo(r.target) > 5) a.root.position.copy(r.target);
        else a.root.position.lerp(r.target, 1 - Math.exp(-14 * dt));
      }
      if (!r.snap) {
        const want = r.yaw + Math.PI;
        let d = want - a.root.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        a.root.rotation.y += d * (1 - Math.exp(-14 * dt));
  // ...
  ridePosition(r) {
    const b = r.buf, s = performance.now() / 1000 - r.clockOff - RIDE_DELAY;
    const i = b.findIndex((u) => u.c > s);
    if (i === 0) return b[0].p;
    if (i > 0) return _ahead.lerpVectors(b[i - 1].p, b[i].p, (s - b[i - 1].c) / Math.max(1e-3, b[i].c - b[i - 1].c));
    const u = b[b.length - 1], v = b[b.length - 2]; // updates are late: keep going the way they were, briefly
    return _ahead.copy(u.p).sub(v.p).multiplyScalar(Math.min(0.2, s - u.c) / Math.max(1e-3, u.c - v.c)).add(u.p);
```

</details>

**Server-run creatures.**
- **Simulation:** 10 Hz in the room, only while anyone is connected. Snapshots are compact arrays rounded to cm.
- **Clients:** ease toward snapshots and snap beyond 4 m.
- **An id that comes back as another kind:** replace the creature (the room restarted). *R: `ratTick`*

**Attacks you can dodge.**
- The boss's blow lands 0.84 s into its attack clip, and only if you're still within reach + 0.5 m. *R: `hitDelay`*

<details><summary>Code: <code>worker/rats.js</code> RatHorde tick (hitDelay strike) (Rustline)</summary>

```js
const STRIKE_SLACK = 0.5; // m past biteRange a delayed blow still lands (step back further to dodge it)
    // ...
    // mid-attack (kinds with hitDelay): stand still until the blow lands, then hurt the target if it's still in reach
    if (rat.strike) {
      rat.state = 2;
      if ((rat.strike.t -= TICK) > TICK / 2) return; // lands on the tick nearest hitDelay
      const victim = players.find((p) => p.id === rat.strike.id);
      rat.strike = null;
      if (victim && this.reaches(rat, victim, STRIKE_SLACK)) bite(rat, victim.id, { hit: true });
          // ...
          bite(rat, target.id, { start: true, hit: !k.hitDelay }); // attack animation; damage now or after hitDelay
          if (k.hitDelay) rat.strike = { id: target.id, t: k.hitDelay };
```

</details>

**Seeded cosmetic randomness.** The room picks a seed (frogs, fireworks), so everyone sees the same show. *R: `mulberry32`*

**Scenes reset themselves.** After 15 s with nobody in a scene, the room clears its creatures, rocks and objects, so the next group starts fresh. *DS: `*Tick`*

**Scale bosses with the group.** Boss HP is 1000 + 500 per player in the scene. *DS: `escortTick`*

**Spectators are a server flag.** They can't be damaged or targeted and are hidden from scores. Others see them as a small floating camera. *R*

**Verify identity at the edge.**
- The Worker verifies the launch token before the room sees it.
- It deletes any client-sent identity header and passes verified claims to the room. *R; SDK: `routeRoom`*

## 7. Scripted scenes, NPCs and enemies

**Scripted exits before path-finding.**
- The walk grid doesn't include ship hulls and ramps.
- Troopers spawn inside the bay, walk a scripted ramp path at 0.75× speed, then normal AI takes over.
- The boss's gate dash works the same way. *DS: `worker/rats.js` `think`*

**Still shooters.** A `still` + `shoots` kind turns to the nearest player within range and fires on a timer. *DS*

**Waves on timers *or* when cleared.**
- Each squad has a time, or "after squad n is down".
- A second shuttle arrives at whichever comes first. *DS: `raidSquads`*

**An escort that waits for fights.**
- The room advances the NPC along a path only while no enemies are up, and broadcasts its progress every 0.4 s.
- Clients ease toward it. *DS: `escortTick`*

**Followers walk, they don't slide.**
- A guard waits until the escorted NPC is within 1.5 m of his post, then walks (at least 1.8 m/s) to a fixed shoulder side, so the two guards never cross.
- Walk cycles play at a speed matched to the movement. *DS: `src/escort.js`*

**Enemy fire that misses on purpose.**
- Story-scene troopers aim 0.7–1.4 m to the side and above.
- Only a player with a lit blade gets real bolts to deflect, at 16 m/s, from 0.6 m in front of the muzzle. *DS: `troopShot`*

**Shoot from bones, not static nodes.** Muzzles must have a bone ancestor, or they don't move with the arms. A two-gun boss alternates hands. *DS*

**Warn before hazards.** A banner and an alarm 2 s before a bomber strike. *DS: `escortTick`*

**Spawn rules.** No creature spawns within 5 m of a player. Spawn intervals ramp down over time, with bursts. Each map has a cap on creatures alive at once. *R*

## 8. Effects, sound and game feel

**Particles are cheap boxes.** Trails and bursts are small unlit boxes that spin, drift and fade, a few dozen at most. *R: `src/magic.js` `bit`; SDK: `client/kits/wizard/fx.js` `Fx`*

**Homing you can dodge.**
- Turn rate 1.5 rad/s at 18 m/s gives about a 12 m turning circle.
- A target moving 5 m/s sideways is still hit at 12 m; one at 10 m/s gets away. *R: `SPELL`*

**Soft lock by box, not only angle.**
- If the aim ray goes through a target's box (+0.1 m), that target wins, nearest first. Otherwise take the smallest angle within the cone.
- Models can carry an "Aim" zone, so a lamp is aimed at its head, not its pole. *R: `pick`; SDK: wizard kit*

<details><summary>Code: <code>src/magic.js</code> Magic.pick (Rustline)</summary>

```js
const AIM_MARGIN = 0.1; // m around a target's box that still counts as aiming at it (soft lock)
  // ...
  pick(origin, dir, cone, range, only) {
      // ...
      // aimed at it: the aim ray goes through its box (its real outline: a thin pole, a person's body); the nearest of
      // those wins (an NPC in front of a lamp post). Otherwise: the closest to the aim within the cone (from centres).
      let angle = to.angleTo(dir);
      if (t.box && !t.box.isEmpty()) {
        aimBox.copy(t.box).expandByScalar(AIM_MARGIN);
        if (!aimBox.containsPoint(origin) && ray.intersectBox(aimBox, hit)) angle = -1000 + origin.distanceTo(hit);
      }
      if (angle > bestAngle || !this.inSight(origin, t)) continue;
      best = t;
      bestAngle = angle;
```

</details>

**Hide removals inside explosions.**
- **The warship:** hidden at 2.65 s, inside a fireball bigger than the ship that started at 2.4 s.
- **A white flash only through the windows:** use a white shell just outside the hull, so the walls mask it. *DS: `src/gunrun.js`*

**Shatter.**
- Play the model's own Shatter clip if it has one.
- Add 14 flat-shaded chunks (2–6 m/s, bouncing and shrinking over 1–1.6 s), a dust sphere growing 2.8× over 0.8 s, and a shake within 6 m. *DS: `src/force.js` `shatter`*

<details><summary>Code: <code>src/force.js</code> shatter / chunks / updateRockBits (Destiny Star)</summary>

```js
const at = o.pos.clone().setY(o.pos.y + o.half);
if (o.anim && o.clips.includes('Shatter')) { // its own Shatter (LowPoly), then hidden
  o.anim.play('Shatter', { loop: false });
  setTimeout(() => { if (o.gone) o.holder.visible = false; }, 900);
} else o.holder.visible = false; // (else just our chunks)
this.chunks(at, o.size);
// ...
if (d < 6) g.shake?.(0.25, 0.08);
// ...
this.chunkMats ??= ['#a8957a', '#8c7a62', '#c2ad8c'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, flatShading: true }));
for (let i = 0; i < 14; i++) {
  // ...
  const vel = v3().randomDirection().multiplyScalar(2 + Math.random() * 4);
  vel.y = Math.abs(vel.y) + 1.5;
  (this.rockBits ??= []).push({ m, vel, spin: v3().randomDirection().multiplyScalar(8), t: 0, life: 1 + Math.random() * 0.6, s });
}
const dust = new THREE.Mesh(new THREE.SphereGeometry(size * 0.6, 12, 8), new THREE.MeshBasicMaterial({ color: '#cdb894', transparent: true, opacity: 0.6, depthWrite: false }));
// ...
(this.rockBits ??= []).push({ m: dust, dust: true, t: 0, life: 0.8 });
// ...
if (b.dust) { b.m.scale.setScalar(1 + k * 1.8); b.m.material.opacity = 0.6 * (1 - k); continue; }
```

</details>

**Far backgrounds behind everything.** A drifting torn ship was cut off by the space-void mesh. Clone the void's materials with `depthWrite: false` and `renderOrder = -10`. *DS: `src/darkraid.js`*

<details><summary>Code: <code>src/darkraid.js</code> setup (Destiny Star)</summary>

```js
// the open space where the north half was: drawn first, behind everything (it's far-off space; the torn half sinks
// below floor level as it drifts and must stay in front of it)
obj(cfg.void)?.traverse((o) => {
  if (!o.isMesh) return;
  o.material = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => Object.assign(m.clone(), { depthWrite: false }));
  if (o.material.length === 1) o.material = o.material[0];
  o.renderOrder = -10;
});
```

</details>

**Dramatic timing is a number.** The ship tore 4.5 s after the Dark Lord lit his blade, which felt disconnected. 1.5 s works. Derive such beats from walk length and speed. *DS: `tearAfter`*

**Per-scene signs belong to their scene.** Use `map.root.attach(sign)`, so the sign hides with its scene. *DS: `src/hoops.js`*

**Forgiving triggers.**
- A door button you must stand inside should count within 1.5 m.
- After arriving through a gate, you must step out once before it counts again (no bouncing back). *DS, R: `mustLeave`*

**Synthesised sound.** All SFX (shots, zaps, whooshes, beeps) are generated in code: nothing to download. *R: `src/audio.js`*

**Feedback for everything in MR.**
- A buzz, a sound or a flash for every action: there's no HUD to glance at.
- **Force rings at the hand:** two additive rings 0.09 s apart. *DS: `handFx`*

**Mouse-look glitch filter.**
- Chromium on Windows sometimes reports one huge bogus jump.
- Request `unadjustedMovement`, and drop single events over 300 px that are also 8× the running average. *R: `lockPointer`*

<details><summary>Code: <code>src/game.js</code> bindInput mousemove, lockPointer (Rustline)</summary>

```js
const MOUSE_SPIKE = 300; // px in one mouse event: more than this, out of nowhere, is a browser glitch (see bindInput)
      // ...
      // Chromium on Windows (Edge, Chrome) sometimes reports one huge bogus jump while locked, which snaps the view:
      // drop an event far bigger than the ones around it (real fast turns build up over several events).
      const size = Math.hypot(e.movementX, e.movementY);
      const spike = size > MOUSE_SPIKE && size > this.mouseAvg * 8;
      this.mouseAvg = this.mouseAvg * 0.8 + Math.min(size, MOUSE_SPIKE) * 0.2;
      if (spike) return;
// ...
export function lockPointer(canvas) {
  let req;
  try { req = canvas.requestPointerLock({ unadjustedMovement: true }); } catch { return canvas.requestPointerLock()?.catch?.(() => {}); }
  return req?.catch?.(() => canvas.requestPointerLock()?.catch?.(() => {})); // e.g. NotSupportedError: plain lock
```

</details>

## 9. Voice chat

**P2P through the room.**
- One WebRTC connection per pair. The room relays `rtc` messages, and the newcomer calls everyone.
- ICE candidates are queued until the remote description arrives. Retry after 3 s on failure. *SDK: `Voice`*

**Chrome needs a playing audio element.** WebRTC audio reaches Web Audio only if the stream is attached to a muted, autoplaying `<audio>` element. Then play it through a `PositionalAudio` at the avatar's head. *SDK: `Voice`*

<details><summary>Code: <code>client/voice.js</code> Voice (play) (SDK)</summary>

```js
// Chrome only feeds a remote WebRTC stream into Web Audio while a media element plays it (muted: the sound
// itself comes through the positional audio)
p.el = Object.assign(document.createElement('audio'), { muted: true, autoplay: true });
p.el.srcObject = stream;
p.el.play?.().catch(() => {});
// ...
const audio = new THREE.PositionalAudio(this.listener);
audio.setMediaStreamSource(stream);
```

</details>

**Ranges.**
- Falloff mode: full volume to 2 m, silent past 30 m or in another scene.
- Radius mode: silent at 2 m, or 6 m while "shouting" with a hand at the mouth. *SDK: `Voice` options*

**Talking indicator.**
- RMS over 0.02 counts as talking, held 300 ms past a pause.
- MR is push-to-talk on the left trigger.
- Resume the AudioContext on the first tap, key or XR session start. *SDK: `Voice`*

**No TURN server.** It's STUN only, so strict office or venue networks can fail. If two players can't hear each other, suspect that first. A TURN or SFU service fixes it. *SDK*

## 10. Phones and iPads: the camera man

A phone or iPad can film the arena in AR, lined up with the game, as a spectator.

**Detect handhelds properly.**
- Exclude Quest, Oculus and Pico.
- iPadOS reports itself as a Mac: "Macintosh" plus `maxTouchPoints > 1`. *R: `handheld`*

<details><summary>Code: <code>src/xr-camera.js</code> handheld (Rustline)</summary>

```js
/** A phone / tablet (not a headset)? The camera man is for these; headsets get PLAY IN MR. */
export const handheld = () => {
  const ua = navigator.userAgent;
  if (/OculusBrowser|Quest|Pico/i.test(ua)) return false;
  return /Android|iPhone|iPad/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); // (iPadOS says Mac)
};
```

</details>

**iPhone and iPad need Variant Launch.**
- Their WebXR viewer. Load its SDK without auto-redirect, so normal iPad play isn't bounced, and open it only from the CAMERA button.
- Every domain must be authorised in the Variant dashboard. The free plan allows 3,000 launches a month. *R: `index.html`, `src/xr-camera.js` `cameraSupport`*

**iOS has no `local-floor`.** Use `local` plus hit-test; the two marks give the floor height. *R: `enterCamera`*

**See-through page.**
- On phones, the camera picture sits *behind* the web page.
- Use `alpha: true` on the renderer, clear alpha 0, and make the page background transparent while filming. *R: `.ar-cam`*

<details><summary>Code: <code>src/xr-camera.js</code> CameraMan.begin (Rustline), <code>src/style.css</code> .ar-cam (Rustline)</summary>

*src/xr-camera.js*

```js
await r.xr.setSession(this.session);
this.saved = { autoClear: r.autoClear, alpha: r.getClearAlpha() };
r.setClearColor(0x000000, 0);
document.documentElement.classList.add('ar-cam'); // see-through page: the camera picture shows (style.css)
```

*src/style.css*

```css
/* camera man in AR: the page itself turns see-through (iOS shows the camera picture behind the web page) */
html.ar-cam, html.ar-cam body { background: transparent !important; }
html.ar-cam #lobby, html.ar-cam #hud, html.ar-cam #changelog { display: none !important; }
```

</details>

**Don't ask for the mic inside Variant.** It crashed the iOS viewer: the camera man listens only. *R*

**Measure on the device.**
- An FPS readout plus `?arscale=` (framebuffer scale) and `?logdepth=`.
- Variant renders at a fixed 744 × 1083 on an iPad mini and ignores the scale. *R*

## 11. Testing and tuning

**URL switches** (keep them in the link so they survive reloads):
- `?xr=emulate`: Meta's IWER Quest 3 emulator
- `?debug=1` (or the backquote key): colliders, hitboxes, aim boxes, zones
- `?scene=<name>`: start in a linked scene, so one room can be tested at home
- `?admin=<key>`: a top-view spectator. It can follow players, talk to chosen people and drop beacons.
- `?logdepth=`, `?arscale=`, `?qrtest=1`
- `window.game` in the console. *R*

**Measure draw calls in the emulator.** Draw-call and triangle counts don't depend on the device, so check them before taking the headset. *R*

**Test with a full room.** Problems appeared only with 7 players, the most creatures and the floor on; alone, everything was fine. *R*

**Show the build.** Bake the commit count and hash into the build, so testers can say which build they're on. *R: `vite.config.js`*

**Tune with real players, one number at a time.** Most of our best changes came from playtest notes: thresholds, distances, timings. Keep them as named constants with a comment saying what they were before and who asked. *R, DS*

## 12. Design decisions that worked

- **Physical first in MR:** real swings, flicks, bites and salutes, not buttons.
- **No fades to black between scenes:** doors, ramps, rides and portals do the transitions. *(Portals in R use a quick 0.6 s fade.)*
- **Nobody dies mid-ride or in story scenes:** damage stops at 1 HP, hits show as a red edge and a buzz, and enough hits stun for 3 s.
- **MR players can't be blocked by virtual walls.** The real room has no wall there, so use push-back, a sound or a darkened view instead.
- **Moving vehicles:** the deck stays still and only the view outside moves.
- **Breaches at wall spots only, never the floor:** players physically walk it.
- **Repeat rides are shorter:** 5 s instead of 15 after the first time.
- **The guide is just a player:** no guide-only buttons.
- **A cooldown after each round** (about 5 s), so the winner's moment isn't overwritten by the next round.
- **A "What's new" list players can read,** one line per player-visible feature, because the git log is too long for them.

## 13. The wizard kit (SDK)

The wand and spell system from Rustline, packed as an optional SDK kit. Turn it on with
`node fortal-sdk.mjs add wizard`, or start a game with `create --kit wizard`. These are the decisions built into it,
and what to know when you use it or build your own kit.

**Kits are optional modules.**
- A kit's files sync only into games that list it in `modules` (`fortal-sdk.config.json`), so a game carries only what it uses.
- The browser side and the room side ship together.
- Tables both sides must agree on (spells, magic-object rules) are one shared file, copied into both. *SDK: `shared/kits/wizard/spells.js`*

**Wire it in with three calls.**
- **Browser:** `new Wizard({ scene, camera, arena, net, players })` after `Players` and *before* `net.connect()`, so it hears the welcome. Then `wizard.setup()` after the scenes load, and `wizard.update(dt, { mr })` every frame.
- **Room:** `new WizardRules(this)`, with its `onJoin`, `onMessage` and `welcome` hooked into your room.
- **Reserved messages:** the kit uses `w-cast`, `w-hit`, `w-magic` and `w-hp`, so don't use those names for your own messages. *SDK: wizard kit*

<details><summary>Code: <code>starter-kits/wizard/worker/wizard-room.js</code> wizardRoomKit (SDK), <code>starter-kits/wizard/src/wizard-play.js</code> wizardKit (SDK)</summary>

*starter-kits/wizard/worker/wizard-room.js*

```js
import { WizardRules } from './sdk/kits/wizard/wizard.js';

export function wizardRoomKit(room) {
  const wizard = new WizardRules(room, { duels: true, maxHp: 100, downSeconds: 5 });
  return {
    onJoin: (me, ws) => wizard.onJoin(me, ws),
    onMessage: (ws, me, msg, now) => wizard.onMessage(ws, me, msg, now),
    welcomeExtra: () => wizard.welcome(),
  };
}
```

*starter-kits/wizard/src/wizard-play.js*

```js
export function wizardKit(game) {
  const wizard = new Wizard({ scene: game.scene, camera: game.camera, arena: game.arena, net: game.net, players: game.others });
  wizard.setup();
// ...
    click() { wizard.castPc(spell); return true; },
```

</details>

**The wand: on the pointer in MR, in the corner on PC.**
- In MR the wand sits on the right controller's pointer ray (−Z), so it points where the controller points. That's unlike Destiny Star's blades, which sit in the grip.
- On PC it sits in the lower right of the view, angled toward the crosshair.
- The spell leaves from the wand's tip, flying toward the lock or the crosshair point. *SDK: `Wizard.holdWand`*

**The flick, from Rustline.**
- A flick starts above 6 m/s at the tip, measured in room space.
- It ends below 85 % of its peak, or after 0.15 s, and the peak speed picks the spell.
- It re-arms only after the tip slows below 3 m/s.
- The right trigger casts too. *SDK: `Flick`, `Wizard.updateMr`*

**Grip held = duel, no grip = magic objects.**
- In MR the soft lock picks only players while the right grip is held, and only magic objects otherwise.
- A flick at nothing without grip shows a hint ("Hold grip to cast a duel spell") instead of wasting a cast. *SDK: `updateMr`*

**Magic objects without code.**
- Tag LowPoly models `magic-float`, `magic-banish`, `magic-toggle` (a light needs On / Off clips) or `magic-emote`.
- Spells aim at a model's box zone named "Aim" (tag `aim`), so a lamp is aimed at its head, not its pole.
- Each object picks its own spell: Levitara, Dispersa, Bailary, Umbrel / Lucenta, Stasis / Resolvo.
- Arena never merges `magic-*` models: a merged copy couldn't float or vanish. *SDK: `MagicObjects`*

**Your own objects can be magic too.**
- `wizard.objects.add(object, { id, act, onState })` makes anything magic.
- `float` and `banish` are animated for you. `toggle` and `emote` call your `onState({ playing })` or `onState({ active })`.
- Your own toggles start "on", so the first spell switches them off. *SDK: `starter-kits/wizard/src/wizard-play.js`*

**The room keeps the magic state, with the room's clock.**
- A timed act is stored as `{ until }` in room time, and clients convert it with the welcome's `now`.
- A newcomer sees a crate still floating, for exactly the time left.
- A second spell at an object that's still active is ignored. *SDK: `WizardRules.magicHit`, `MagicObjects.apply`*

**Duel checks in the room.**
- **A hit needs a real cast:** the room records each cast (`id:pid` and the spell). A hit must name one, use it once, within 4 s.
- **Position:** same realm, and within reach (spell range + 6 m).
- **Rate:** casts no faster than 0.7× the 0.35 s cooldown.
- **Stunned players** can't cast.
- **Damage:** Stunnis 10, Flammora 20, Ignivar 30, Nox Ultima 99 % of max HP.
- **Your rules:** `canHurt(me, target)` handles teams or safe zones. *SDK: `WizardRules.hit`*

**0 HP stuns; it doesn't kill.**
- At 0 HP a player is stunned for 5 s, with the wand hidden and no casting, then comes back at full HP.
- Others see a small HP bar over hurt players: green, amber, red, grey while stunned. *SDK: `WizardRules.damage`, `Wizard.updateBars`*

**Trap: timers die when the room sleeps.**
- A Durable Object can sleep, and the `setTimeout` that revives a stunned player goes with it. The player would stay stunned.
- Store `downUntil` on the player, and revive lazily: any later check that finds `downUntil` in the past revives them. *SDK: `WizardRules.isDown`*

<details><summary>Code: <code>server/kits/wizard/wizard.js</code> damage, isDown (SDK)</summary>

```js
  if (target.hp <= 0) {
    target.downUntil = now + this.downSeconds * 1000;
    Object.assign(msg, { until: target.downUntil, now });
    setTimeout(() => this.revive(target.id), this.downSeconds * 1000 + 50);
  }
// ...
isDown(p, now) {
  if ((p.downUntil ?? 0) > now) return true;
  if (p.downUntil) { this.revive(p.id); p.downUntil = 0; p.hp = this.maxHp; } // (its timer was lost: the room slept)
  return false;
}
```

</details>

**Trap: two copies of one player's record.**
- Each `deserializeAttachment()` returns a new copy. Revive updated one copy, then the cast handler saved its *older* copy over it, undoing the revive.
- When a helper changes a player's record, update the copy the caller holds too, or re-read it before saving. *SDK: `WizardRules.isDown`*

**Bolts are blocked by what's visible.**
- The meshes of the shown scene are cached and raycast, skipping hidden ones: a banished object, or the ground in MR passthrough.
- Bolts sweep their whole path each frame, so a fast bolt can't skip a target. *SDK: `Wizard.blockers`, `raycast`*

**Creatures can take spells too.** Give `wizard.creatures = { hitTest(ray, far) }`; the room gets `onCreatureHit(me, npcId, damage, spell)`. *SDK*

**Tested the way we test everything.**
- **PC, two players:** soft lock on each object, all four object spells applied, a late joiner saw the state, duel damage, stun and revive.
- **MR logic with a fake `MrSession`:** a 12 m/s flick with grip held cast Flammora at the locked player; without grip, only objects locked.
- **Not yet tested on a headset:** check the wand's angle in the hand on a real Quest.

---

## 14. Sound, hold buttons and MR space (2026-10)

From the October playtests of Destiny Star: recorded sounds, 3D sound, buttons you hold, and open space in MR. The sound
and the hold buttons are SDK kits now (`add sound`, `add hold`).

**Recordings with a fallback.**
- Load every recording the game uses once audio starts, and have each sound play its recording when it's there, else a synthesized stand-in.
- A missing or late file then never means silence, and new recordings arrive with a re-sync, no code change. *DS: `src/audio.js` `play`; SDK: `client/kits/sound/sound.js` `play`*

**Read the library's list right.**
- `fx/sounds.json` lists the sounds; a game plays the entries with slot `game` (and `library`: files from the studio's library).
- A sound's `volume` there is a gain from 0 to 10, set per recording in the studio. Apply it as a Web Audio gain and don't clamp it to 1: a quiet recording is boosted, not re-encoded. *DS: `src/audio.js` `loadSamples`*

**Audio starts on the first click.**
- Browsers block audio until the page has had a click. Create the AudioContext in the Play / Play in MR handler.
- A scene's looping FX (a campfire, a machine hum) start as you arrive, often before the recordings have loaded: hold those loops and start them once loading is done, if the FX is still going. *DS: `src/game.js` `fxSound`; SDK: `client/kits/sound/sound.js` `bridgeFx`*

**Don't play a sound twice.**
- If the game plays a trooper's shot sound when he fires and then spawns a bolt FX, the FX's own sound slot would play it again.
- Keep a skip-list of the FX whose sound the game plays itself; play every other FX's sound from where the FX is. *DS: `src/game.js` `FX_VOICED`*

**Repeats smear.**
- Two copies of one recording 140 ms apart sound like a phasey mess. Play one bigger sound instead, or pick a random take and shift the pitch ±7 % each time. *DS: `src/raid.js`; `src/audio.js` `explosion`*
- Short, tight blasts (0.7 s, little tail) for anything that fires in quick succession.

**3D sound with HRTF.**
- Each placed sound goes through a `PannerNode` (`HRTF`, `inverse` distance); the listener follows the camera's world matrix every frame, which is the headset in MR.
- Place other players' shots, enemies, impacts, ships and machines. Keep your own gun, your own blade, the ambience and UI ticks unplaced, in your ears. *DS: `src/audio.js` `listen`*
- A loud distant event (fireworks high up, a fighter blowing up 70 m away) needs a longer fade distance (`ref` 40 m) or it's lost.

**A background sound per scene.**
- One loop per scene (desert wind, a starship hum, open space), crossfaded on a scene change. Keep the levels about −20 dB for loops and −14 dB for one-shots, and test them on the headset: playtesters hear "too quiet" and "too loud" right away. *DS: `src/audio.js` `ambience`; `shared/maps.js`*

**Open space in MR showed the room.**
- In passthrough MR the headset clears a plain background colour to the camera feed, so a full space scene seen through a shuttle's windows showed the real room.
- Hang a big black sphere (back faces, no depth test, drawn first) on the camera, only in MR and only in those scenes. *DS: `src/world.js` `spaceDome`*

**Buttons you hold.**
- A button on a wall or a console can't be stood in. In MR count a hand within 35 cm of the button's middle; on PC, within 1.4 m and the crosshair on it (dot > 0.9).
- Show the empty ring on the button as soon as you're there, so players see where to grab; fill it while they hold (3 s); a charging sound while held helps. *DS: `src/journey.js` `handAt`, `lookingAt`, `holdRing`; SDK: `client/kits/hold/hold.js` `HoldButtons`*

**Far hits land when the shot arrives.**
- The room counts a cannon hit at once, but the shell takes a moment to fly. Blow the target up after distance ÷ shell speed (45 m/s), in a fireball big enough to see from far away. Otherwise targets vanish before the shell reaches them. *DS: `src/gunrun.js`*
- A generous hit radius (6 m) made aiming pointless; 3.5 m needs real aim at fighters 60–80 m away.

## 15. Things you pick up (2026-10)

From Dino XR Park's flare guns, meat and keycards; now the pickup kit.

**Grab the thing, not its middle.**
- Measuring from the hand to a thing's pivot felt bad: meat on the bone only grabbed at the bone's tip. Measure to its bounding box (10 cm), and when two are in reach take the one whose middle is nearer. *SDK: `client/kits/pickup/pickup.js` `updateMr`*

**Others must see it in your hand.**
- Hiding a held thing from everyone but its holder reads as a bug ("the flare gun vanished"). Put it in the holder's hand on every screen: the room keeps which hand grabbed it; an MR holder's real grip pose comes with their position updates; a PC holder gets their avatar's right hand bone. *SDK: `client/kits/pickup/pickup.js` `placeInHand`*

**Throws: the room's clock, the same start.**
- Send the start point and velocity once; the room works out where it lands and keeps that, so newcomers see it on the floor. Fly it by the room's clock (`net.now()` − throw time), not by adding frame times, or a tab that hitched lands it late. *SDK: `shared/kits/pickup/flight.js` `landing`; `client/kits/pickup/pickup.js` `fly`*
- An MR throw is the hand's last 0.12 s of movement × 1.35: a real arm's swing feels weak in a big room. PC: 6 m/s along the view plus 2 m/s up. *SDK: `client/kits/pickup/pickup.js`*
- Things land on their bottom, not their middle (a ball sank half into the floor). *SDK: `client/kits/pickup/pickup.js` `add`*

**Some things must never be thrown away.**
- A player threw the only keycard into the bushes and the run was stuck. Let go of a keycard: back on its hook (`afterThrow` 'refuse'), and the room refuses a keycard throw. Guns and tools you carry: `keep`, so letting go of the grip doesn't drop them. *SDK: `server/kits/pickup/pickup.js` `throw`*

## 16. Room checks (2026-10)

**Check moves in the room, not by re-parsing frames.**
- Haunt and Dungeon Sweep (dreamfold) caught teleports by overriding the room's message handler and reading its internals. Since 0.8.1 the room has `onPosition(ws, me, p, msg, now)`: drop a move (false) or send the player back (return the last accepted position: everyone sees them there and they're told `{ t:'pos', p }`). A speed check: within 1.5 s of the last accepted move, no more than 12 m/s × time + 0.5 m across the floor. *SDK: `server/room.js` `onPosition`*
