// Cabin Crew: the game screen (greybox pass).
// Boot, pick the session client (?offline=1: the in-tab room; else the online room ?room=, default "lobby"),
// wire the snapshot into the cabin view, the HUD and the interactions, and run the frame loop.
import * as THREE from 'three';
import { createLocalClient } from '../../cabin-crew-core/src/local-client.js';
import { PHASES } from '../../cabin-crew-core/src/flight.js';
import { Players, selfState } from './sdk/players.js';
import { buildCabin, PALETTE } from './cabin/build.js';
import { buildModelCabin, HOLD_MODEL } from './cabin/build-models.js';
import { bigCaseTint, BIG_CASE } from './cabin/bags.js';
import { loadModels, MAT } from './cabin/models.js';
import { initPaxVoice, voiceStats } from './cabin/pax-voice.js';
import { applyToon } from './cabin/toon.js';
import { updatePaxLife, PAX_U } from './cabin/pax-life.js';
import { makeCrewAvatar } from './crew-avatar.js';
import { createView } from './cabin/view.js';
import { createOutside } from './cabin/outside.js';
import { createCrewRoom } from './cabin/crew-room.js';
import { STATION, fireAt, ROOM_SPOT, offCabin, BRIDGE_END, BRIDGE_MOUTH, PLAN } from './cabin/layout.js';
import { createInteract } from './interact.js';
import { createHands, trolleyPose } from './hands.js';
import { createHud } from './hud.js';
import { createMrHud } from './hud-mr.js';
import { createDesktopRig } from './rig-desktop.js';
import { createMrRig, enterMr, mrSupported } from './rig-mr.js';
import { createFloorPlace } from './floor-place.js';
import { createControllerHands } from './controller-hands.js';
import { venueMarks, venueBridge, VENUES, roomInCabin } from './venue.js';
import { createProxFade, PROX_FEATURES } from './prox-fade.js';
import { makeRealReveal } from './real-reveal.js';
import { venueObstacles } from './prox.js';
import { Panel } from './sdk/xr/panel.js';
// Mond's room unless ?venue=happitat or ?venue=home (Mond 2026-11-26: "ตั้งให้เป็นห้อง default เลย"; was Happitat since
// 2026-11-17): in MR the cabin is fitted to its tape.
const VENUE_KEY = new URLSearchParams(location.search).get('venue') ?? 'mondroom';
const VENUE = VENUE_KEY === 'home' ? null : venueMarks(VENUE_KEY);
import { cabinGhost } from './cabin/ghost.js';
import { SavedRoom } from './sdk/xr/saved-room.js';
import { createTv } from './tv.js';
import { mySeat, callsFor, stepWords, flightNow } from './my-hints.js';
import { createGuide } from './guide-mr.js';
import { createBriefGaze } from './brief-gaze.js';
import { nextStep } from './guide-steps.js';
import { objectFor, sitAt, standAt, PAX, CREW_ROOM } from './cabin/layout.js';
import { createDoneFx } from './cabin/done-fx.js';
import { createPathGuide } from './cabin/path-guide.js';
import { createLooker, createLookRing, lookSpots, myLookKeys, LOOK, LAV_INSIDE } from './search-look.js';
import { targetName, t, L, lang } from './i18n.js';

const params = new URLSearchParams(location.search);
const TV = params.get('tv') === '1'; // the TV cast (tv.js): a spectator in the room, a live broadcast
const offline = params.get('offline') === '1' && !TV;
const roomName = params.get('room') || 'lobby';
const playerName = TV ? 'TV' : (params.get('name') || (offline ? (lang === 'th' ? 'คุณ' : 'You') : '')).slice(0, 16) || `Crew ${Math.floor(Math.random() * 90 + 10)}`;

// ------------------------------------------------------------------ three.js
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
app.append(renderer.domElement);
const scene = new THREE.Scene();
const gloves = createControllerHands(scene); // your hands on the controllers in MR (controller-hands.js)
scene.background = new THREE.Color(PALETTE.bg);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.03, 60);
initPaxVoice(camera); // (the passengers' spoken lines, if voice-gen.mjs has made them)
const rig = new THREE.Group();
scene.add(rig);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// The cabin: the low-poly models (loaded before the first frame), or the greybox boxes with ?look=box. If a model
// fails to load or build, the page warns in the console and draws the greybox.
// The models are drawn as a cartoon (two light steps + a dark outline); ?look=flat is the plain look they had before,
// ?outline=0 the cartoon without its outlines (both for comparing the frame rate in a headset), ?tone=0 no tone mapping.
const look = params.get('look') === 'box' ? 'box' : 'model';
const toon = look === 'model' && params.get('look') !== 'flat' ? applyToon(MAT, { outline: params.get('outline') !== '0' }) : null;
if (toon && params.get('tone') !== '0') {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
}
let lib = null;
if (look === 'model') {
  document.getElementById('status').textContent = t('loading');
  try { lib = await loadModels(); } catch (e) { console.warn('[cabin-crew] models did not load, drawing the greybox:', e); }
}
let cabin = null;
if (lib) {
  try { cabin = buildModelCabin(lib); } catch (e) { console.warn('[cabin-crew] model cabin failed, drawing the greybox:', e); lib = null; }
}
cabin ??= buildCabin();
// how much of the jet bridge this venue has room for (venue.json bridge; Mond 2026-11-26): the cabin scene's picture of it,
// the passengers and the ground staff in it (crew-room.js, people.js). The venue is in the URL, so every screen in one room draws the same.
cabin.bridge = VENUE_KEY === 'home' ? null : venueBridge(VENUE_KEY);
scene.add(cabin.root);
cabin.root.updateMatrixWorld(true);
const view = createView(cabin);
view.setClock(() => (client ? flightNow(client.state, client.now()) : 0));
// the world outside the windows, the aircraft's attitude, the engines and the chimes (cabin/outside.js)
const outside = createOutside(cabin, { pulse: (k, ms) => { if (mrRig) for (const side of ['left', 'right']) mrRig.mr.pulse(side, k, ms); } });
/** Every frame: the view, the sound, the seatbelt signs, and the pitch felt in the cabin (the hanging signs swing
 * toward the tail as the nose comes up; a PC tips the view a little; MR never moves the camera). */
let cabinLights = null, dimNow = 0;
function airborne(dt, time) {
  const s = client?.state;
  outside.update(dt, time, s, client && s ? flightNow(s, client.now()) : 0);
  const a = outside.now;
  if (cabin.models) cabin.models.setSigns(a.belts || view.turbulence);
  // the cabin lights dimmed for take-off and landing
  cabinLights ??= (() => { const l = []; cabin.root.traverse((o) => { if (o.isHemisphereLight || o.isDirectionalLight) l.push([o, o.intensity]); }); return l; })();
  dimNow += ((a.dim ?? 0) - dimNow) * Math.min(1, dt * 1.5);
  for (const [l, full] of cabinLights) l.intensity = full * (1 - 0.4 * dimNow);
  for (const sg of cabin.signs ?? []) sg.pivot.rotation.x -= a.pitch; // (gravity keeps them plumb: the cabin turns under them)
  if (!mrRig) camera.rotation.x += a.pitch * 0.35 + (a.shake > 0.15 ? Math.sin(time * 37) * a.shake * 0.0025 : 0) - (a.jolt ?? 0) * 0.035 * Math.cos(time * 40); // (a jolt: the view jars; MR never moves it)
}
const room = createCrewRoom(cabin, lib, scene); // before the flight: the crew room at the gate and the jet bridge
// where a crew member stands before the flight: their spot at the briefing table (or by the door, with no station yet)
const ROOM_DOOR = { x: -8.9, z: -4.2, yaw: Math.PI / 2 };
const roomSpot = (station) => ROOM_SPOT[station] ?? ROOM_DOOR;
room.apply(null, null); // (the screen says "crew room" before the room's first word)

// Two scenes: the crew room with its jet bridge, and the cabin. One is shown at a time, with a fade to black between
// them (a dark shell round the eyes: the same on a PC and in a headset).
let where = 'room';
function show(w) { where = w; cabin.root.visible = w === 'cabin'; room.root.visible = w === 'room'; }
show('room');
// Load everything first: every shader the game will ever draw is compiled now, behind the loading text, rather than
// the moment it is first seen (Mond 2026-11-24: walking into the cabin froze the game while the window view compiled).
// A shader is compiled per place (the crew room and the cabin have their own lights, and the light count is part of
// the shader), with everything in that place shown for the compile (three compiles only what is visible). Each
// material is also compiled on a stand-in drawn plainly and as instances, since a highlight swaps an outline onto
// either kind; and the window view of every scene (Bangkok, en route, Phuket), since the windows wear one at a time.
// compileAsync lets the driver compile in parallel (KHR_parallel_shader_compile) without blocking the page.
await (async function compileEverything() {
  document.getElementById('status').textContent = t('loading');
  const t0 = performance.now();
  const quad = new THREE.PlaneGeometry(0.01, 0.01);
  const standIns = (root, extra = []) => {
    const mats = new Set(extra);
    root.traverse((o) => { for (const m of [o.material].flat()) if (m) mats.add(m); });
    for (const st of Object.values(MAT.outline?.userData?.styles ?? {})) mats.add(st);
    const g = new THREE.Group();
    for (const m of mats) {
      if (!m.isMaterial) continue;
      const a = new THREE.Mesh(quad, m), b = new THREE.InstancedMesh(quad, m, 1);
      a.frustumCulled = b.frustumCulled = false;
      g.add(a, b);
    }
    return g;
  };
  for (const [place, other, extra] of [[room.root, cabin.root, []], [cabin.root, room.root, outside.materials]]) {
    const shown = [place.visible, other.visible], hidden = [];
    place.visible = true; other.visible = false;
    place.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    const g = standIns(place, extra);
    place.add(g);
    try { await renderer.compileAsync(scene, camera); } catch (e) { console.warn('[cabin-crew] precompiling the shaders failed (they will compile on first sight):', e); }
    place.remove(g);
    for (const o of hidden) o.visible = false;
    [place.visible, other.visible] = shown;
  }
  quad.dispose();
  console.info(`[cabin-crew] ${renderer.info.programs.length} shaders compiled in ${Math.round(performance.now() - t0)} ms`);
})();
const fader = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 8), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false }));
fader.renderOrder = 10000;
fader.frustumCulled = false;
fader.visible = false;
camera.add(fader);
const FADE = 0.45; // seconds to black, and the same back
let fade = null; // { t, w, spot, swapped }
/** Fade out, go to the other scene (spot: { x, z, yaw } in the crew room, or { station } in the cabin), fade in. */
function goTo(w, spot) {
  if (fade && !fade.swapped) { fade.w = w; fade.spot = spot; return; }
  fade = { t: 0, w, spot, swapped: false };
}
function stepFade(dt) {
  if (!fade) return;
  fade.t += dt;
  if (!fade.swapped && fade.t >= FADE) { show(fade.w); place(fade.spot); fade.swapped = true; }
  const k = fade.t < FADE ? fade.t / FADE : 1 - (fade.t - FADE - 0.2) / FADE; // (a moment of black in the middle)
  fader.material.opacity = Math.max(0, Math.min(1, k));
  fader.visible = fader.material.opacity > 0;
  if (fade.t > 2 * FADE + 0.2) { fade = null; fader.visible = false; }
}
/** Put me at a spot of the scene I am in (no fade). */
function place(spot) {
  if (spot.station !== undefined) {
    const st = STATION[spot.station ?? 'L1'];
    if (mrRig) mrRig.place(spot.station ?? 'L1'); else desktop.teleport(st.stand.x, st.stand.z, st.stand.yaw);
  } else if (mrRig) mrRig.placeAt(spot);
  else desktop.teleport(spot.x, spot.z, spot.yaw);
}
/** Through the door at the end of the jet bridge: allowed once the Purser has said go (or the checks have begun). */
const canBoard = (s) => s?.phase === 'flight' && (s.flight?.phase?.id !== 'briefing' || !!s.flight.world?.briefing?.go);
let boardNag = 0;

// what I hold, shown in front of me (PC) or in my right hand (MR): the matching model, or a coloured box (greybox)
const held = new THREE.Group();
const heldBox = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.08), new THREE.MeshLambertMaterial({ color: PALETTE.red }));
held.add(heldBox);
held.visible = false;
scene.add(held);
const heldModels = new Map(); // hold -> { mesh, pc: Matrix4, mr: Matrix4 }
if (lib) {
  for (const [h, id] of Object.entries(HOLD_MODEL)) {
    const mesh = lib.mesh(id, { centred: true });
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    // MR: the model's grip (manifest: a thumb-up fist, +Z toward the tip) in the controller's grip space (-Z out of the fist)
    const g = lib.info(id).grip;
    const c = mesh.userData.centre;
    const gripM = g ? new THREE.Matrix4().compose(new THREE.Vector3(...g.position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...g.rotation.map((d) => (d * Math.PI) / 180))), new THREE.Vector3(1, 1, 1)) : new THREE.Matrix4().makeTranslation(c.x, c.y, c.z);
    const mr = new THREE.Matrix4().makeRotationY(Math.PI).multiply(gripM.invert()).multiply(new THREE.Matrix4().makeTranslation(c.x, c.y, c.z));
    held.add(mesh);
    heldModels.set(h, { mesh, pc: new THREE.Matrix4(), mr });
  }
}
// the oversized bag I carry to the door is the big case itself (Mond 2026-11-25: "make a big luggage, realistic"): on a
// PC it rolls along the floor in front of me on its wheels, like my own bag (its handle side toward me)
const bigCase = cabin?.models?.people?.caseMesh?.() ?? null;
if (bigCase) {
  const g = new THREE.Group();
  g.matrixAutoUpdate = false; g.visible = false; g.userData.centre = new THREE.Vector3();
  bigCase.mesh.rotation.y = Math.PI; bigCase.mesh.position.set(0, BIG_CASE.r, BIG_CASE.c - BIG_CASE.d / 2 + 0.03); // (its middle on the spot, its wheels on the floor)
  g.add(bigCase.mesh);
  held.add(g);
  heldModels.set('bag', { mesh: g, pc: new THREE.Matrix4(), mr: new THREE.Matrix4() });
}
const camYaw = new THREE.Euler(0, 0, 0, 'YXZ');
const _crewBagAt = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
// My crew bag dragged by a stand-in hand on a PC (tests: game.bagGrip). In MR the hands take the bag itself (hands.js).
const bagDrag = { w: null, dir: new THREE.Vector3(0, 0, 1) }; // the wheels on the floor (world), and the way from them to the hand
const _bz = new THREE.Vector3(), _bh = new THREE.Vector3();
let testGrip = null; // (game.bagGrip: a stand-in right hand on a PC, for tests of the dragged bag)
const dragCrewBag = (hand, floorY, ahead) => trolleyPose(bagDrag, hand, floorY, ahead, held.position, held.quaternion);

// ------------------------------------------------------------------ the session client
const hudEl = document.getElementById('hud');
const status = document.getElementById('status');
status.textContent = offline ? t('offline') : `${t('connecting')} ${roomName}`;
// Draw one frame before joining the room: building the shaders can freeze the page for seconds on a slow device,
// and the SDK drops a connection that hears nothing for 6 s. With the freeze behind us the join starts clean.
toon?.update(renderer);
renderer.render(scene, camera);

let players = null; // other players (online only): made before the room's welcome, so nobody already there is missed
let client;
try {
  client = offline ? createLocalClient({ name: playerName }) : await connectOnline();
} catch (e) {
  status.innerHTML = `<span class="bad">${t('netFail')}</span>`;
  console.error('[cabin-crew] online room failed:', e);
  document.body.dataset.phase = 'error';
  throw e;
}

async function connectOnline() {
  // net-client.js is written separately (it may not exist yet): import.meta.glob finds it if it is there,
  // and an empty glob keeps this page loading either way.
  const mods = import.meta.glob('./net-client.js');
  const load = mods['./net-client.js'];
  if (!load) throw new Error('src/net-client.js is missing');
  const { connectRoom } = await load();
  return connectRoom({ room: roomName, name: playerName, setup: (net) => { players = new Players(scene, net, lib ? { makeAvatar: makeCrewAvatar(lib) } : {}); } });
}

// ------------------------------------------------------------------ HUD, interactions, rigs
let interact = null;
let mrRig = null;
let simHandsOn = false; // (tests drive simulated controllers: the hands take things, as in MR)
const hud = createHud({ client, onCall: (i) => interact.tap(i), onCloseCalls: () => interact.closeCalls(), onSendCalls: () => interact.sendPicked() });
const mrHud = createMrHud({ scene, client, camera });
// The headset's guide (guide-mr.js): an arrow over my next step, toasts in front of me, a burst and a buzz where I
// did something. On in MR (and ?guide=1 on a PC, for tests). Every mrHud.toast floats in front too: the boards that
// show them hang by the doors, and in a 30 m cabin I am usually not looking at one.
const GUIDE_PC = params.get('guide') === '1';
const guideOn = () => !tv && (!!mrRig || GUIDE_PC);
const guide = createGuide({ scene, camera, pulse: (side, k, ms) => mrRig?.mr.pulse(side, k, ms) });
const doneFx = createDoneFx(scene); // a tick (or a cross) where something was done, for everyone
{
  const boardToast = mrHud.toast;
  mrHud.toast = (text, kind) => { boardToast(text, kind); if (guideOn()) guide.toast(text, kind); };
}
// The safety fade (prox-fade.js, Mond 2026-11-26): in MR, near a real wall or obstacle the cabin fades out to full
// passthrough. MR only, never while placing the cabin on the floor, local to this headset. ?fade=0 switches it off (and
// does not ask for plane detection); ?fade=debug shows the nearest distance, its source and the fade in front of you.
// The toasts, my wrist board and the call panel stay over it (they tell me what to do).
const PROX_ON = params.get('fade') !== '0', PROX_DEBUG = ['debug', 'full-debug'].includes(params.get('fade'));
const proxPanel = PROX_DEBUG ? new Panel(scene, { width: 0.34, height: 0.12, px: 512 }) : null;
const proxKeep = () => [scene.getObjectByName('guide-toast'), mrHud.panels[0]?.mesh, mrHud.panels[1]?.mesh, proxPanel?.mesh];
const prox = createProxFade({ scene, keep: proxKeep });
// Mond 2026-12-01 ("ทำให้เหมือน woodshop ถ้าใกล้กำแพงจะ passthrough"): by default only the real thing near you shows
// through (real-reveal.js: a window on each wall, the car, the furniture, within 1.2 m), as in Woodshop; the whole
// view no longer fades. prox above still measures (the debug panel), its full-view erase only with ?fade=full.
const REVEAL_ON = PROX_ON && !['full', 'full-debug'].includes(params.get('fade'));
const reveal = makeRealReveal({ renderer, rig, camera, keep: proxKeep });
let proxPlace = null, proxSim = null, proxVenue = { floor: null, obs: [] }, proxT = 0;
/** The venue's walls and keep-out boxes in the headset's space, once the cabin is lined up on its tape (cached per placing). */
function proxVenueObs(floor) {
  if (!floor || floor.shared !== 'venue' || !VENUE) return [];
  if (proxVenue.floor !== floor) proxVenue = { floor, obs: venueObstacles(VENUES[VENUE_KEY], fp.rigFor(STATION.L1.stand, floor)) };
  return proxVenue.obs;
}
function proxFrame(dt) {
  const mr = mrRig?.mr, blend = mr?.session?.environmentBlendMode;
  const live = PROX_ON && !!mr && !mr.ended && !fp.running && blend !== 'opaque'; // (an opaque session has no passthrough to fade to)
  if (proxSim && !mr) { // a PC test: the head and hands as given, the venue as lined up by game.floorTest()
    prox.update(dt, { active: !fp.running, head: proxSim.head, hands: proxSim.hands ?? [], venue: proxVenueObs(proxPlace), sim: proxSim.obstacles ?? [] });
    if (REVEAL_ON) reveal.frame(!fp.running, proxVenueObs(proxPlace), proxSim, proxPlace ? fp.rigFor(STATION.L1.stand, proxPlace) : null);
  } else if (!live) {
    if (prox.k || prox.quad.visible) prox.update(dt, { active: false });
    if (reveal.root.visible) reveal.frame(false);
  } else {
    const hands = ['right', 'left'].map((side) => { const g = mr.controllers[side]?.grip; return g?.visible ? g.position.toArray() : null; }); // (a lost controller: not where it was)
    prox.update(dt, { active: true, frame: renderer.xr.getFrame?.(), refSpace: renderer.xr.getReferenceSpace(), session: mr.session, head: camera.position.toArray(), hands, venue: proxVenueObs(mrRig.floor) });
    if (REVEAL_ON) reveal.frame(true, proxVenueObs(mrRig.floor));
  }
  if (REVEAL_ON) prox.quad.visible = false; // (the windows do the showing; prox only measures)
  if (!proxPanel) return;
  proxPanel.mesh.visible = live || !!proxSim;
  if (!proxPanel.mesh.visible) return;
  proxPanel.follow(camera, dt, { dist: 0.8, below: 0.38 });
  if ((proxT -= dt) > 0) return;
  proxT = 0.25;
  const i = prox.info(), c = i.counts;
  proxPanel.lines([
    { text: `${i.d == null ? '-' : i.d.toFixed(2)} m  ${i.source ?? 'none'}${i.name ? ` (${i.name})` : ''}  ${i.from ?? ''}`, size: 30, color: i.k > 0.5 ? '#ff9a8a' : '#c9f5d0' },
    { text: `fade ${i.k.toFixed(2)}  planes ${c.planes} mesh ${c.meshes} venue ${c.venue} bounds ${c.bounds}`, size: 24 },
  ]);
}
const shownItem = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
const _box = new THREE.Box3();
/** The top of an interactable, where the arrow points ([x,y,z]), or null when it is not in view (the other area). */
function itemTop(id) {
  const it = id && cabin.items.get(id);
  if (!it || !shownItem(it.mesh)) return null;
  _box.setFromObject(it.mesh);
  if (_box.isEmpty()) { const p = it.mesh.getWorldPosition(new THREE.Vector3()); return [p.x, p.y, p.z]; }
  return [(_box.min.x + _box.max.x) / 2, _box.max.y, (_box.min.z + _box.max.z) / 2];
}
/**
 * Where an action happened ([x,y,z] in the world), for its tick: the thing itself, or (gone already: a fastened belt,
 * a moved passenger) the seat it was about, at lap height for a belt and over the head for the rest.
 */
function doneAt(id, target, station) {
  const top = itemTop(objectFor(id, target, station));
  if (top) return top;
  const m = /^(?:(sit|stand):)?(\d+[A-F])$/.exec(target ?? '');
  if (!m) return null;
  const p = m[1] === 'stand' ? standAt(m[2]) : sitAt(m[2]);
  if (!p) return null;
  const y = id === 'fasten_belt' ? 0.62 : (p.standing ? PAX.stand : PAX.sit).headY + 0.2;
  const w = cabin.root.localToWorld(new THREE.Vector3(p.x, y, p.z));
  return [w.x, w.y, w.z];
}
// The briefing in MR: touch my card to sign in, my question opens by itself, look at the screen to start / to go
// (brief-gaze.js; Mond 2026-12-01). A PC clicks as before.
let briefGaze = null;
const _bgHead = new THREE.Vector3(), _bgDir = new THREE.Vector3();
function briefFrame(dt) {
  if (!mrRig || tv) { briefGaze?.reset(); return; }
  briefGaze ??= createBriefGaze({ scene, interact, items: cabin.items });
  camera.getWorldPosition(_bgHead); camera.getWorldDirection(_bgDir);
  const hs = mrRig.inputs().map((i) => (i.pos?.isVector3 ? i.pos : new THREE.Vector3().fromArray(i.pos ?? [0, -9, 0])));
  briefGaze.update(dt, { where, snap: client.state, head: _bgHead, dir: _bgDir, hands: hs, camera });
}
/** The briefing's steps say what to do in a headset (the room's words are the PC's: a click on the card, the screen). */
const MR_BRIEF_WORDS = { 'crew_briefing/sign_in': 'mrSignIn', 'crew_briefing/open': 'mrStartBrief', 'crew_briefing/answer': 'mrAnswer', 'crew_briefing/go': 'mrGoBrief' };
let lastStep = null; // (tests: game.step())
/** Every frame: my next step, and where it is. */
function guideFrame(dt) {
  const s = client.state;
  let st = !tv && s?.phase === 'flight' ? nextStep(s, interact.seat, flightNow(s, client.now()), L) : null;
  if (st?.id?.startsWith('crewbag:') && interact.hold === 'crewbag') st.id = `crewbin:${st.id.slice(8)}`; // (carrying it: to the bin)
  const mrWords = mrRig && st && MR_BRIEF_WORDS[st.key.replace(/:[^/]*$/, '')];
  if (mrWords) st.text = t(mrWords);
  if (mrRig && interact.callsOpen?.quiz) st = null; // (the question is open over my card: its panel says it, no label on top of it)
  const at = st && itemTop(st.id);
  lastStep = st ? { id: st.id, key: st.key, text: st.text, at } : null;
  pathFrame(dt, at);
  const on = guideOn();
  if (on !== guide.on) guide.show(on);
  if (!on) return;
  guide.point(st, at);
  guide.update(dt);
}
// Take-off and landing: in my jump seat once I have sat down (world.seated), until that part of the flight is over
// (Mond 2026-11-25: "a seated view when sitting for take-off; in MR, make them stay standing right there"). On a PC the
// view sits down and walking stops; in the headset nobody can be sat down, so a ring on the floor in front of the seat
// is where I stand, and stepping off it says "back to your jump seat". Take-off: the whole phase; landing: until the
// aircraft is at the gate (the disarm opens). My own seated figure is hidden: I am the one sitting there.
const SEAT_EYE = 1.2, SEAT_STAND = 0.45, SEAT_REACH = 0.55;
let sitLock = null, seatRing = null, seatNag = 0;
function seatLocked(s, st) {
  const f = s?.flight, ph = f?.phase?.id;
  if (!st || !f?.world?.seated?.[st]) return false;
  return ph === 'takeoff' || (ph === 'landing' && !(f.runs ?? []).some((r) => r.id === 'disarm_doors'));
}
function seatFrame(time) {
  const st = interact.seat?.station;
  const on = where === 'cabin' && seatLocked(client.state, st);
  if (on && !sitLock) {
    const js = STATION[st].jumpseat, yaw = js.model.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw); // (the seat's front: +Z at its yaw)
    sitLock = { st, x: js.model.x + fx * SEAT_STAND, z: js.model.z + fz * SEAT_STAND };
    if (mrRig) {
      if (!seatRing) {
        seatRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.27, 40), new THREE.MeshBasicMaterial({ color: '#7fd49a', transparent: true, opacity: 0.8, depthWrite: false }));
        seatRing.rotation.x = -Math.PI / 2;
        cabin.root.add(seatRing);
      }
      seatRing.position.set(sitLock.x, 0.012, sitLock.z);
      seatRing.visible = true;
      hud.toast('seatedMr', 'info');
    } else {
      desktop.sit(js.x + fx * 0.1, js.z + fz * 0.1, yaw + Math.PI, SEAT_EYE); // (the PC rig looks along -Z: turned round)
      hud.toast('seatedNow', 'info');
    }
  } else if (!on && sitLock) {
    if (!mrRig && desktop.seated) desktop.stand(sitLock.x, sitLock.z);
    if (seatRing) seatRing.visible = false;
    if (client.state?.phase === 'flight') hud.toast('seatedFree', 'good');
    sitLock = null;
  }
  if (!sitLock) return;
  cabin.crewMarkers?.[sitLock.st] && (cabin.crewMarkers[sitLock.st].visible = false);
  if (mrRig && seatRing) {
    const me = camera.getWorldPosition(new THREE.Vector3());
    cabin.root.worldToLocal(me);
    const off = Math.hypot(me.x - sitLock.x, me.z - sitLock.z) > SEAT_REACH;
    seatRing.material.color.set(off ? '#e2604f' : '#7fd49a');
    if (off && time > seatNag) { seatNag = time + 4; hud.toast('backToSeat', 'warn'); }
  }
}
// The security search by looking (search-look.js): seat pockets, under the seats (crouched), into each lavatory (open).
const looker = createLooker();
let lookDbg = null;
let lookRing = null;
const _lo = new THREE.Vector3(), _ld = new THREE.Vector3(), _lq = new THREE.Quaternion(), lavIn = {};
const lavPoint = (lav) => {
  const door = cabin.lavDoors?.[lav];
  if (!door) return null;
  return (lavIn[lav] ??= cabin.root.worldToLocal(door.group.localToWorld(new THREE.Vector3(...LAV_INSIDE))).toArray());
};
function lookFrame(dt) {
  lookRing ??= createLookRing(cabin.root);
  const keys = where === 'cabin' ? myLookKeys(client.state, interact.seat?.station) : null;
  if (!keys?.length) { lookRing.show(null); return; }
  camera.getWorldPosition(_lo); cabin.root.worldToLocal(_lo);
  camera.getWorldDirection(_ld).applyQuaternion(cabin.root.getWorldQuaternion(_lq).invert());
  const r = looker.step(dt, _lo, _ld, lookSpots(keys, lavPoint), {
    eyeY: _lo.y,
    // (in the headset the lavatory door has to be pushed open first; a PC has no hand to push lav D's with)
    doorOpen: mrRig ? (lav) => (cabin.lavDoors?.[lav]?.d ?? 0) >= LOOK.lavOpen : null,
  });
  lookDbg = { o: _lo.toArray(), d: _ld.toArray(), r };
  lookRing.show(r?.at ?? null, r?.progress ?? 0, camera);
  if (r?.done) client.send({ t: 'look', key: r.done });
}
// The way to my next job, green on the floor (cabin/path-guide.js): PC and headset alike, in the cabin's frame.
let pathGuide = null;
let testWrist = null; // (game.wrist: the MR wrist board on a PC)
const _pf = new THREE.Vector3(), _pt = new THREE.Vector3();
function pathFrame(dt, at) {
  pathGuide ??= createPathGuide(scene, cabin.root);
  camera.getWorldPosition(_pf); cabin.root.worldToLocal(_pf);
  if (at) { _pt.set(at[0], at[1], at[2]); cabin.root.worldToLocal(_pt); }
  // Off the aircraft (crew room, jet bridge) with my next job on board: the way is out of the room and down the bridge
  // to where it takes me aboard; until boarding is allowed, no way at all (not a line through the wall).
  if (!tv && offCabin(_pf) && (!at || !offCabin(_pt))) {
    if (!canBoard(client.state)) { pathGuide.update(dt, null, null); return; }
    _pt.set(mrRig?.locked ? BRIDGE_MOUTH : BRIDGE_END, 1.0, CREW_ROOM.door.z);
  } else if (!at) { pathGuide.update(dt, null, null); return; }
  pathGuide.update(dt, { x: _pf.x, z: _pf.z }, { x: _pt.x, y: _pt.y, z: _pt.z });
}
interact = createInteract({
  cabin, client, hud,
  autoBag: () => !mrRig && !simHandsOn, // (in MR I take my bag in my own hand: hands.js)
  onHold: (h) => {
    held.visible = !!h;
    for (const [k, m] of heldModels) m.mesh.visible = k === h;
    heldBox.visible = !heldModels.has(h);
    if (h) heldBox.material.color.set({
      extinguisher: PALETTE.red, water: '#7fb6d9', ice: '#c9dde8', kit: '#8a4a2a',
      juice: '#f0a030', coffee: '#6b4423', meal: '#e9ecef', blanket: '#5b7fc0', sickbag: '#f4f4f4', bag: '#7a4f2e',
    }[h] ?? '#999');
    heldBox.scale.setScalar(1);
    if (h === 'bag') heldBox.scale.set(5, 3.4, 3.6); // the oversized bag, carried low
    if (h === 'bag' && bigCase) bigCase.mesh.material.color.set(bigCaseTint(client.state?.flight?.world?.boarding?.bag?.seat)); // (its owner's colour)
    room.carrying?.(h === 'crewbag' ? interact?.seat?.station ?? null : null);
    for (const [st, b] of Object.entries(cabin.crewBins ?? {})) b.spot.visible = h === 'crewbag' && st === interact?.seat?.station; // (the bin takes it only then)
    view.setHold(h);
    client.net?.send({ t: 'set', data: { hold: h } });
    if (h && !(h === 'crewbag' && (mrRig || simHandsOn) && !testGrip)) hud.toast(`${t('holding')}: ${t(`hold_${h}`)}`, 'info'); // (by hand the bag is only handed over at the bin, for a moment)
  },
});
// the service from scratch: the coffee maker and the oven tell the room when they are done (only during the service)
const prepNow = () => { const s = client.state?.flight?.world?.service; return s && !s.over ? s.prep : null; };
if (cabin.galley) cabin.galley.onBrewed = () => { if (prepNow() && !prepNow().brewed) client.send({ t: 'act', id: 'brew_coffee' }); };
if (cabin.service) cabin.service.onHeated = () => { if (prepNow() && !prepNow().heated) client.send({ t: 'act', id: 'heat_meals' }); };
// shared with the others: where I leave a part (seat back, tray, bin, shade, galley door, the meal carrier) and a tap,
// flush or coffee maker I use (PROTOCOL.md 'part', 'fx')
if (cabin.parts) cabin.parts.onMove = (key, u) => { if (client.state?.phase === 'flight') client.send({ t: 'part', key, u }); };
if (cabin.fixtures) cabin.fixtures.onUse = (id) => { if (client.state?.phase === 'flight') client.send({ t: 'fx', id }); };

// what the others are moving right now, from their pose stream ('e', hands.shared()): a part in their hand follows
// it, a lav door they push folds, a thing they carry is drawn in their hand (and not on its shelf as well)
const ghosts = new Map(); // `${player}/${item}` -> { mesh, item, to, seen }
const lavTheirs = { D: null, E: null };
const _gv = new THREE.Vector3(), _gq = new THREE.Quaternion();
function theirHands(dt) {
  if (!cabin.parts) return;
  const now = performance.now(), k = 1 - Math.exp(-16 * dt);
  for (const r of players?.remotes.values() ?? []) {
    const e = r.extra;
    if (!e || typeof e !== 'object') continue;
    if (Array.isArray(e.m)) for (const x of e.m.slice(0, 4)) if (Array.isArray(x) && typeof x[0] === 'string') cabin.parts.follow(x[0], Number(x[1]));
    if (e.d && typeof e.d === 'object') for (const s of ['D', 'E']) if (Number.isFinite(e.d[s])) lavTheirs[s] = { d: e.d[s], at: now };
    if (Array.isArray(e.k)) for (const x of e.k.slice(0, 4)) {
      if (!Array.isArray(x) || x.length !== 8 || typeof x[0] !== 'string' || !x.slice(1).every(Number.isFinite)) continue;
      const item = cabin.items.get(x[0]);
      if (!item || hands.holding('left') === x[0] || hands.holding('right') === x[0]) continue;
      const key = `${r.id}/${x[0]}`;
      let g = ghosts.get(key);
      if (!g) {
        const saved = []; // (three's clone copies userData through JSON: ours points back at itself, so it is set aside)
        item.mesh.traverse((o) => { saved.push([o, o.userData]); o.userData = {}; });
        const mesh = item.mesh.clone(true);
        for (const [o, u] of saved) o.userData = u;
        mesh.position.fromArray(x, 1); mesh.quaternion.fromArray(x, 4);
        mesh.visible = true;
        cabin.root.add(mesh);
        g = { mesh, item };
        ghosts.set(key, g);
      }
      g.to = x; g.seen = now;
    }
  }
  for (const [key, g] of ghosts) {
    const one = g.item.kind !== 'pickup'; // (a pickup is a stock: the galley still has water; anything else is the one thing)
    if (now - g.seen > 300) { g.mesh.removeFromParent(); ghosts.delete(key); if (one) g.item.mesh.visible = true; continue; }
    g.mesh.position.lerp(_gv.fromArray(g.to, 1), k);
    g.mesh.quaternion.slerp(_gq.fromArray(g.to, 4), k);
    if (one) g.item.mesh.visible = false;
  }
  for (const s of ['D', 'E']) {
    const t = lavTheirs[s], door = cabin.lavDoors?.[s];
    if (!t || !door) continue;
    const to = now - t.at < 400 ? t.d : 0; // (let go: it folds shut, as it does for me)
    door.set(door.d + (to - door.d) * k);
    if (to === 0 && door.d < 0.002) { door.set(0); lavTheirs[s] = null; }
  }
}

// things set down: what I put down or pick up goes to the room (a 'put' intent); what the others did lies here too
let lastPlaced = {}, placeT = 0;
const sentPut = new Map(); // id -> { at, t }: told the room, not heard back yet
const samePlace = (a, b) => (a == null || b == null ? a == null && b == null : a.every((v, i) => Math.abs(v - b[i]) < 0.015));
function syncPlaced(dt) {
  placeT -= dt;
  if (placeT > 0) return;
  placeT = 0.1;
  if (client.state?.phase !== 'flight') { lastPlaced = {}; sentPut.clear(); return; }
  const room = client.state.flight?.world?.down ?? {}, now = performance.now();
  for (const [id, s] of sentPut) if (samePlace(s.at, room[id] ?? null) || now - s.t > 3000) sentPut.delete(id);
  const mine = hands.placed(); // (what I did first: told, so the room's older word does not undo it)
  for (const id of new Set([...Object.keys(mine), ...Object.keys(lastPlaced)])) {
    const a = mine[id] ?? null;
    if (samePlace(a, lastPlaced[id] ?? null) || samePlace(a, room[id] ?? null)) continue;
    if (a === null && hands.holding('left') !== id && hands.holding('right') !== id && !(id in room)) continue;
    client.send({ t: 'put', id, at: a });
    sentPut.set(id, { at: a, t: now });
  }
  hands.placeFrom(room, (id) => sentPut.has(id));
  lastPlaced = hands.placed(); // (what the room just placed here is not mine to send back)
}

// things you take in your hand (the handset to your ear, a card up to your eyes): MR, or a simulated hand in tests
const hands = createHands({ cabin, interact, camera, lib, hud, state: () => client.state, pulse: (side, k, ms) => mrRig?.mr.pulse(side, k, ms) });
const simHands = new Map(); // side -> { pos, quat, grip: bool } (window.game.hand: tests drive the hands on a PC)
let simGripWas = {};
function simInputs() {
  const out = [];
  for (const [side, h] of simHands) {
    const was = !!simGripWas[side];
    out.push({ side, pos: h.pos, quat: h.quat, grip: { held: h.grip, pressed: h.grip && !was, released: !h.grip && was }, trigger: { held: !!h.trigger } });
    simGripWas[side] = h.grip;
  }
  return out;
}
interact.onCalls((c) => {
  hud.calls(c);
  mrHud.calls(c);
  if (c && document.pointerLockElement) document.exitPointerLock();
});

const desktop = createDesktopRig({
  rig, camera, dom: renderer.domElement,
  onTrigger: () => {
    const id = interact.hoveredBy('pc');
    if (id) interact.trigger(id);
    else if (client.state?.phase === 'flight') cabin.parts?.click(desktop.ray()); // any seat back, tray, bin, shade
  },
  onKey: (e) => {
    if (!interact.callsOpen) return;
    if (e.code === 'Escape') interact.closeCalls();
    if (e.code === 'Enter' || e.code === 'NumpadEnter') interact.sendPicked();
    const n = Number(e.key);
    if (n >= 1 && n <= 9) interact.tap(n - 1);
  },
  onSticks: (on) => hud.toast(on ? 'sticksOn' : 'sticksOff', on ? 'good' : 'info'),
});
desktop.teleport(ROOM_DOOR.x, ROOM_DOOR.z, ROOM_DOOR.yaw); // everyone starts in the crew room
desktop.look(ROOM_DOOR.yaw, -0.12);
interact.mePos = () => {
  const me = mrRig ? camera.getWorldPosition(new THREE.Vector3()) : rig.position;
  return { x: me.x, z: me.z };
};
interact.nearFire = () => {
  const f = fireAt(client.state?.flight?.world?.fire);
  if (!f) return false;
  const me = mrRig ? camera.getWorldPosition(new THREE.Vector3()) : rig.position;
  return Math.hypot(me.x - f.x, me.z - f.z) < 1.5;
};

async function startMrFromClick() {
  let mr;
  try {
    mr = await enterMr({ renderer, scene, rig, camera, features: PROX_ON ? PROX_FEATURES : [] }); // first await inside the click (the room's planes: the safety fade)
  } catch (e) {
    hud.toast(String(e?.message ?? e), 'bad');
    return;
  }
  desktop.enabled = false;
  if (document.pointerLockElement) document.exitPointerLock();
  hands.reset();
  mrRig = createMrRig({ mr, rig, camera, scene, interact, hands, mrHud, onPanelButton: panelButton });
  mrRig.room = VENUE_KEY === 'home' ? null : roomInCabin(VENUES[VENUE_KEY], ROOM_SPOT.L1.yaw); // (Mond's room: the crew room on the cabin's floor)
  place(where === 'room' ? roomSpot(interact.seat?.station) : { station: interact.seat?.station ?? 'L1' });
  startFloorPlace(mr, VENUE ? null : new SavedRoom(mr, 'cabin-crew.savedFloor'));
  // the cabin's walls see-through (30%) only with the old whole-view fade: with the local windows (real-reveal.js) the
  // cabin stays as solid as on a PC and only the real thing near me shows (Mond 2026-12-01: the walls took the room's
  // colours through them while the seats and bins did not, "สี material ไม่สม่ำเสมอ")
  cabin.seeThrough(!REVEAL_ON);
  mrHud.show(true);
  hudEl.classList.add('in-mr');
  gloves.load();
  gloves.show(true);
  mr.onEnd = () => {
    if (fp.running) endFloorPlace(null);
    prox.reset();
    reveal.reset();
    hands.reset();
    gloves.show(false);
    mrRig.dispose();
    mrRig = null;
    mrHud.show(false);
    cabin.seeThrough(false);
    hudEl.classList.remove('in-mr');
    desktop.enabled = true;
    camera.position.set(0, 1.6, 0);
    place(where === 'room' ? roomSpot(interact.seat?.station) : { station: interact.seat?.station ?? 'L1' });
  };
}

/** A button on an MR board or the MR call panel. */
function panelButton(id) {
  const [what, arg] = id.split(':');
  if (what === 'seat') client.send({ t: 'seat', station: arg });
  if (what === 'start') client.send({ t: 'start', cabin: PLAN.key }); // (the venue's cabin: layout.js PLAN)
  if (what === 'again') client.send({ t: 'again' });
  if (what === 'call') interact.tap(Number(arg));
  if (what === 'sendcalls') interact.sendPicked();
  if (what === 'closecalls') interact.closeCalls();
  if (what === 'floor' && mrRig) startFloorPlace(mrRig.mr, VENUE ? null : new SavedRoom(mrRig.mr, 'cabin-crew.savedFloor'));
}

// status bar: where I am, language, the MR button
const other = new URLSearchParams(location.search);
other.set('lang', lang === 'th' ? 'en' : 'th');
status.innerHTML = `<span>${offline ? t('offline') : `${t('online')} <b>${roomName}</b>`}</span>
  <a href="?${other}" class="lang">${lang === 'th' ? 'EN' : 'ไทย'}</a>
  <button id="mr-btn" hidden>${t('enterMr')}</button>`;
const mrBtn = document.getElementById('mr-btn');
mrBtn.addEventListener('click', () => { startMrFromClick(); });
mrSupported().then((ok) => { mrBtn.hidden = !ok; });

// ------------------------------------------------------------------ the room's words
const hintText = new Map(); // "run/step" -> words, so a 'did' toast can say what was done after the hint is gone
const runTitle = new Map(); // run key -> title, for the toast when it closes (closed runs leave the snapshot)
const PASSENGER_RUNS = /^(exit_row|seat_mixup|giant_bag|cart_service|call_\d+|turbulence)$/;
let lastPhase = null, lastSeat = null, lastGo = false;
const replies = [];
/** Put me at a spot in the crew room: straight there if I am in it, else with a fade. */
function putMe(spot) {
  if (where === 'room' && !fade) place(spot);
  else goTo('room', spot);
}

client.on('state', (s) => {
  for (const h of s.flight?.hints ?? []) hintText.set(`${h.run}/${h.key}`, h.text);
  for (const r of s.flight?.runs ?? []) runTitle.set(r.key, r.title);
  view.apply(s);
  room.apply(s, client.id);
  for (const [st, b] of Object.entries(cabin.crewBins ?? {})) b.bag.visible = s?.flight?.world?.crewBags?.[st] === 'stowed'; // (in its bin, behind the door)
  interact.setSnapshot(s);
  mrHud.setSnapshot(s);
  hud.render(s);
  const seatNow = mySeat(s, client.id)?.station ?? null;
  if (s.phase !== lastPhase) {
    // the flight begins in the crew room: everyone goes to their own spot at the briefing table
    if (s.phase === 'flight' && lastPhase === 'lobby') putMe(roomSpot(seatNow));
    if (s.phase === 'lobby') { hintText.clear(); putMe(roomSpot(seatNow)); hands.reset(); cabin.parts?.reset(); } // (the first word, or after the debrief: the crew room)
    lastPhase = s.phase;
  } else if (s.phase === 'lobby' && seatNow !== lastSeat && seatNow) putMe(roomSpot(seatNow)); // a new station: its spot at the table
  lastSeat = seatNow;
  const go = !!s.flight?.world?.briefing?.go;
  if (go && !lastGo && s.flight?.phase?.id === 'briefing') { hud.toast('goAircraft', 'good'); mrHud.toast(t('goAircraft'), 'good'); }
  lastGo = go;
});

client.on('events', (events) => {
  const me = interact.seat?.station;
  for (const e of events) {
    if (e.type === 'fx' && e.player !== client.id) cabin.fixtures?.play(e.id); // someone else's tap, flush or coffee
    if (e.type === 'aside') { hud.toast('askedAside', 'good'); mrHud.toast(t('askedAside'), 'good'); } // (whoever asked: the queue starts moving on every screen)
    if (e.type === 'phase') { const title = L(PHASES.find((p) => p.id === e.id)?.title) || e.id; hud.phaseCard(title); if (mrRig) mrHud.toast(title, 'info'); } // (in the headset: the phase's name floats in front, like the PC's card)
    if (e.type === 'phase' && e.id === 'preflight' && where === 'room' && !(fade?.w === 'cabin')) { // anyone still on the way is taken on board
      goTo('cabin', { station: interact.seat?.station ?? 'L1' });
      hud.toast('atStation', 'info');
    }
    if (e.type === 'warn' && e.run === 'turbulence' && interact.seat?.role === 'purser') { // the Captain calls the Purser, and nobody else
      const msg = `${t('captainCalls')}: ${t('captain_turbulence_soon').replace('{n}', Math.round(e.opensAt - e.t))}`;
      hud.toast(msg, 'warn');
      mrHud.toast(msg, 'warn');
    }
    if (e.type === 'open') {
      const run = client.state?.flight?.runs?.find((r) => r.key === e.run);
      if (run) hud.toast(L(run.title), 'info');
    }
    if (e.type === 'close' && PASSENGER_RUNS.test(e.run) && runTitle.has(e.run)) {
      const msg = `${L(runTitle.get(e.run))} ${e.complete ? '✓' : `(${t('runEnded')})`}`;
      hud.toast(msg, e.complete ? 'good' : 'warn');
      mrHud.toast(msg, e.complete ? 'good' : 'warn');
    }
    if (e.type === 'did' && e.kind === 'violation' && e.id === 'reseat_passenger' && /^(sit|stand):/.test(e.target ?? '')) view.markUpset(e.target);
    if (e.type === 'did' && (e.kind === 'step' || e.kind === 'violation')) {
      const words = L(hintText.get(`${e.run}/${e.step}`) ?? stepWords(e.run, e.step, e.violation)) || e.id;
      const who = e.crew === me ? t('youCap') : e.crew === 'ground' ? t('ground') : e.crew;
      const flags = (e.flags ?? []).map((f) => t(`flag_${f}`)).join(' ');
      const msg = `${who}: ${words}${e.kind === 'step' ? ' ✓' : ''}${flags ? ` (${flags})` : ''}`;
      const kind = e.kind === 'violation' || e.critical ? 'bad' : flags ? 'warn' : 'good';
      hud.toast(msg, kind);
      mrHud.toast(msg, kind);
      const at = doneAt(e.id, e.target, e.crew === me ? me : e.crew);
      doneFx.pop(at, { kind: e.kind === 'step' ? 'good' : 'bad', mine: e.crew === me });
      if (e.crew === me && guideOn()) guide.result(null, e.kind === 'step' ? 'good' : 'bad'); // (its chime and buzz; the tick is doneFx's)
    }
    if (e.type === 'critical') {
      hud.alarm(L(e.violation?.text), L(e.violation?.why));
      mrHud.alarm(L(e.violation?.text));
    }
  }
});

client.on('reply', (r) => {
  replies.push(r);
  if (replies.length > 50) replies.shift();
  interact.onReply(r);
  const id = r.intent?.id ?? '';
  // the room's "no" in the words of the moment: a wrong drink or thing, a move before asking
  const say = !r.ok && r.reason === 'not_now' && /^(serve_|give_)/.test(id) ? 'wrongDrink'
    : r.kind === 'rejected' && id === 'reseat_passenger' ? 'askFirst' : null;
  if (say) { hud.toast(say, 'warn'); mrHud.toast(t(say), 'warn'); return; }
  if (!r.ok) { hud.toast(r.reason, 'warn'); mrHud.toast(t(r.reason), 'warn'); return; }
  if (r.kind === 'rejected' || r.kind === 'repeat') { hud.toast(r.kind, 'warn'); mrHud.toast(t(r.kind), 'warn'); }
});


// ------------------------------------------------------------------ aim label
const NAME = {
  lever: (it) => `${t('lever')} ${it.target}`, window: (it) => `${t('window')} ${it.target}`, handle: (it) => `${t('handle')} ${it.target}`,
  jumpseat: (it) => `${t('jumpseat')} ${it.target}`, card: (it) => `${t('card')} ${it.target}`, handset: (it) => `${t('handset')} ${it.target}`,
  item: (it) => `${t('item')} ${it.target}`, fault: (it) => `${t('fault')} ${it.target}`, galley: () => t('galley'), lav: () => t('lav'),
  demo: (it) => `${t('demo')}: ${it.target}`, pickup: (it) => `${t('pickup')} ${t(`hold_${it.target}`)}`, fire: () => t('fire'), passenger: () => t('passenger'),
  pax: (it) => `${t('passenger')} ${it.target.replace(/^(sit|stand):/, '')}`, talk: (it) => `${t('talk')} ${it.target}`, pass: (it) => `${t('pass')} ${it.target.replace(/^(sit|stand):/, '')}`,
  crewbag: (it) => `${t('crewBag')} ${it.target}`, crewbin: () => t('crewBin'),
  briefscreen: () => t('briefScreen'), briefcard: (it) => `${t('briefCard')} ${it.target}`, search: (it) => `${t('searchSpot')}: ${targetName(it.target)}`,
  belt: (it) => `${t('belt')} ${it.target}`, bag: () => t('bag'), handover: () => t('handover'), cart: () => t('cart'), brake: () => t('brake'), bay: () => t('bay'),
};

// ------------------------------------------------------------------ placing the cabin on your real floor by hand (floor-place.js)
// In MR at the start: the cabin's plan lies as a ghost on the real floor; point and pull the trigger to put it, a stick
// turns it, "Start here". Your door's spot lands there; every move to a station puts you back on that real spot.
const fp = createFloorPlace({
  scene, camera, key: 'cabin-crew.floorPlace',
  ghost: cabinGhost({ front: t('fpFront'), aisle: t('fpAisle'), rear: t('fpRear') }),
  spot: () => STATION.L1.stand,
  onMove: (at) => { if (mrRig && !fp.running) { mrRig.floor = { p: at.p, th: at.th, y: at.y ?? 0, shared: at.shared }; place(where === 'room' ? roomSpot(interact.seat?.station) : { station: interact.seat?.station ?? 'L1' }); } }, // (a new layout from the room)
  words: { title: t('fpTitle'), aim: t('fpAim'), turn: t('fpTurn'), ok: t('fpOk'), here: t('fpHere'), saved: t('fpSaved'), levelTitle: t('fpLevelTitle'), levelAim: t('fpLevelAim'), levelHold: t('fpLevelHold'), levelKeep: t('fpLevelKeep'), levelQuest: t('fpLevelQuest'), levelAgain: t('fpLevelAgain'), marksTitle: t('fpMarksTitle'), markRed: t('fpMarkRed'), markBlue: t('fpMarkBlue'), marksHost: t('fpMarksHost'), marksJoin: t('fpMarksJoin'), marksClose: t('fpMarksClose'), marksRedo: t('fpMarksRedo'), marksSolo: t('fpMarksSolo'), marksBeHost: t('fpMarksBeHost'), venueTitle: t('fpVenueTitle'), venueRed: t('fpVenueRed'), venueBlue: t('fpVenueBlue') },
});
client.on('layout', (l) => fp.setLayout(l)); // the room's tape marks (worker/layout.js)
let fpHidden = null, fpSavedRoom = null;
function startFloorPlace(input, saved = null) {
  if (fp.running) return;
  fpSavedRoom?.dispose?.();
  fpSavedRoom = saved;
  const mine = new Set(fp.objects());
  fpHidden = scene.children.filter((o) => o !== rig && !mine.has(o)).map((o) => [o, o.visible]);
  for (const [o] of fpHidden) o.visible = false;
  if (mrRig) mrRig.floor = null;
  rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); rig.updateMatrixWorld(true); // (the headset's own floor while placing)
  fp.start(input, saved, { layout: client.layout ?? null, share: client.net ? (l) => client.net.send({ t: 'layout', layout: l }) : null, venue: VENUE ? { name: VENUE.title, layout: { id: `venue-${VENUE.venue}`, red: [VENUE.red[0], 0, VENUE.red[1]], blue: [VENUE.blue[0], 0, VENUE.blue[1]] } } : null }).then((at) => endFloorPlace(at));
}
function endFloorPlace(at) {
  if (fp.running) fp.stop();
  proxPlace = at ?? null; // (where the cabin was lined up: the safety fade's venue walls, prox-fade.js)
  if (fpHidden) for (const [o, v] of fpHidden) o.visible = v;
  fpHidden = null;
  if (mrRig) {
    mrRig.floor = at ? { p: at.p, th: at.th, y: at.y ?? 0, shared: at.shared ?? null } : null;
    place(where === 'room' ? roomSpot(interact.seat?.station) : { station: interact.seat?.station ?? 'L1' });
  }
}

// ------------------------------------------------------------------ the TV cast (?tv=1)
let tv = null;
if (TV && client.net) {
  client.net.send({ t: 'spectate' }); // (the room drops me from the crew: no avatar, no say)
  desktop.enabled = false;
  camera.removeFromParent(); scene.add(camera); // (the director moves the camera itself)
  tv = createTv({
    camera, players, state: () => client.state, show,
    phaseLeft: (s) => { const f = s.flight; if (!f?.phase) return ''; const left = Math.max(0, Math.round(f.phase.endsAt - flightNow(s, client.now()))); return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; },
    phaseTitle: (id) => L(PHASES.find((p) => p.id === id)?.title) || id,
    stepWords: (e) => L(hintText.get(`${e.run}/${e.step}`) ?? stepWords(e.run, e.step, e.violation)) || '',
  });
  client.on('state', (s) => tv.state(s));
  client.on('events', (evs) => { for (const e of evs) tv.event(e); });
}

// ------------------------------------------------------------------ frame loop
const timer = new THREE.Timer();
const eyesAt = new THREE.Vector3();
let hudT = 0;
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.1), time = timer.getElapsed();
  if (fp.running) { // (placing the cabin: nothing else moves)
    if (guide.on) guide.show(false);
    mrRig?.mr.update(dt);
    fp.update(dt);
    if (mrRig) { rig.updateMatrixWorld(true); gloves.update(mrRig.mr, dt); }
    proxFrame(dt); // (off while placing: it lets go at once)
    toon?.update(renderer);
    renderer.render(scene, camera);
    return;
  }
  if (tv) {
    tv.frame(dt);
    players?.update(dt);
    theirHands(dt);
    view.update(dt, time);
    airborne(dt, time);
    toon?.update(renderer);
    renderer.render(scene, camera);
    return;
  }
  let sources;
  if (mrRig) {
    mrRig.update(dt);
    rig.updateMatrixWorld(true);
    gloves.update(mrRig.mr, dt);
    sources = mrRig.sources();
  } else {
    desktop.update(dt);
    sources = client.state?.phase === 'flight' ? [{ key: 'pc', ray: desktop.ray() }] : [];
  }
  // the cart I push stays in front of me
  if (interact.cart.pushing && !hands.onCart()) { // (hands on its handle push it themselves: hands.js)
    const me = interact.mePos(), dir = camera.getWorldDirection(new THREE.Vector3());
    const n = Math.hypot(dir.x, dir.z) || 1;
    interact.moveCart(me.x + (dir.x / n) * 0.8, me.z + (dir.z / n) * 0.8);
  } else if (interact.cart.holder) { // someone else pushes it: it rides in front of them
    const pid = client.state?.seats?.find((s) => s.station === interact.cart.holder)?.player;
    const av = pid ? players?.remotes.get(pid)?.avatar.root : null;
    if (av) interact.followCart(av.position.x - Math.sin(av.rotation.y) * 0.8, av.position.z - Math.cos(av.rotation.y) * 0.8);
  }
  view.placeCart(interact.cart);
  if (!fade) {
    const me = interact.mePos(), inRoom = offCabin(me);
    const boardAt = mrRig?.locked ? BRIDGE_MOUTH : BRIDGE_END; // (lined up on a court: the bridge's end lies off it, so its mouth)
    if (where === 'room' && inRoom && me.x > boardAt) { // the end of the jet bridge: through the aircraft door, and on board
      if (canBoard(client.state)) goTo('cabin', { station: interact.seat?.station ?? 'L1' });
      else {
        // (not yet: a step back; lined up on the tape the room stays on it, so only the word: moving the rig would slide
        // the whole room off the real floor)
        if (!mrRig?.locked) { if (mrRig) rig.position.x -= 0.15; else desktop.move(-0.15, 0); }
        if (time > boardNag) { boardNag = time + 3; hud.toast(client.state?.phase === 'flight' ? 'waitGo' : 'waitStart', 'info'); }
      }
    } else if (inRoom !== (where === 'room') && !mrRig?.locked) show(inRoom ? 'room' : 'cabin'); // (put somewhere else at once: the scene follows)
    // Lined up on the tape the crew room and the cabin share one real floor (each placed on it by its own rig), so where
    // I stand cannot say which scene I am in: only boarding swaps it. Mond 2026-12-01: stepping out of door L1 (clear of
    // the car since the short cabin) read as "off the cabin, so the room", where the same spot is past the bridge mouth,
    // so on board again: room, cabin, room, every frame ("เดินเข้าประตูวาปแล้วมันวาปรัวๆ").
  }
  stepFade(dt);
  // light turbulence: on a PC the camera sways a little (in MR the camera and the rig never move: the signs sway)
  if (!mrRig && view.turbulence) camera.rotation.z = Math.sin(time * 1.7) * 0.012 + Math.sin(time * 4.3) * 0.005;
  interact.update(dt, time, sources);
  lookFrame(dt);
  guideFrame(dt);
  briefFrame(dt);
  seatFrame(time);
  doneFx.update(dt); // (PC and headset alike)
  hands.update(dt, time, mrRig ? mrRig.inputs() : simInputs());
  view.update(dt, time);
  airborne(dt, time);
  view.offer(camera.getWorldPosition(eyesAt), dt, new Set(Object.entries(hands.state()).filter(([, v]) => v.startsWith('held')).map(([id]) => id))); // (the boarding pass held out to me)
  updatePaxLife(time, camera.getWorldPosition(eyesAt), !!view.turbulence, dt, view.speakers(), outside.now.jolt ?? 0); // passengers breathe, blink, look at me

  const aimed = interact.hoveredBy('pc');
  const it = aimed && cabin.items.get(aimed);
  hud.aim(it ? NAME[it.kind]?.(it) ?? it.id : null);
  hud.help(!mrRig && !desktop.locked && client.state?.phase === 'flight' && !interact.callsOpen);

  if (held.visible && (hands.carries(interact.hold) || ((mrRig || simHandsOn) && interact.hold === 'crewbag' && !testGrip))) held.visible = false; // the real thing is in my hand (hands.js)
  if (held.visible) {
    const hand = mrRig?.mr.controllers.right?.grip;
    const hm = heldModels.get(interact.hold);
    const floorY = camera.parent ? camera.parent.getWorldPosition(_bh).y : 0;
    if (interact.hold === 'crewbag' && hm && testGrip) { // (tests on a PC: dragged by its handle, its wheels on the floor)
      camYaw.setFromQuaternion(camera.getWorldQuaternion(held.quaternion), 'YXZ');
      dragCrewBag((hand ?? testGrip).getWorldPosition(_crewBagAt), floorY, _bz.set(-Math.sin(camYaw.y), 0, -Math.cos(camYaw.y)));
      hm.mesh.matrix.makeTranslation(hm.mesh.userData.centre.x, hm.mesh.userData.centre.y, hm.mesh.userData.centre.z); // (placed by the model's own origin)
    } else if (hand) {
      hand.getWorldPosition(held.position);
      if (hm) { hand.getWorldQuaternion(held.quaternion); hm.mesh.matrix.copy(hm.mr); } // in the fist
    } else if ((interact.hold === 'crewbag' || (interact.hold === 'bag' && bigCase)) && hm) {
      // PC: it rolls along on the floor at my right, a step ahead, its handle up toward me: far enough ahead that I
      // see it when I look straight on (at my side it was out of the picture: Mond never saw it). Placed by where I
      // face, not where I look: looking up or down does not move it.
      camYaw.setFromQuaternion(camera.getWorldQuaternion(held.quaternion), 'YXZ');
      camera.getWorldPosition(held.position).add(_crewBagAt.set(0.3, 0, -1.25).applyAxisAngle(_up, camYaw.y));
      held.position.y = floorY;
      held.quaternion.setFromEuler(camYaw.set(0, camYaw.y + Math.PI - 0.35, 0)); // (its back, the handle, to me; turned a little)
      hm.mesh.matrix.makeTranslation(hm.mesh.userData.centre.x, hm.mesh.userData.centre.y, hm.mesh.userData.centre.z);
    } else {
      held.position.copy(camera.localToWorld(interact.hold === 'bag' ? new THREE.Vector3(0.35, -0.8, -0.6) : new THREE.Vector3(0.25, -0.25, -0.5)));
      if (hm) { camYaw.setFromQuaternion(camera.getWorldQuaternion(held.quaternion), 'YXZ'); held.quaternion.setFromEuler(camYaw.set(0, camYaw.y + 0.5, 0)); hm.mesh.matrix.copy(hm.pc); } // upright, turned a little
    }
    if (interact.hold !== 'crewbag') bagDrag.w = null; // (the next time I take it, it starts behind me again)
    if (!hm) held.quaternion.identity();
  }

  hudT -= dt;
  if (hudT <= 0) { hudT = 0.25; hud.tick(); mrHud.update(); }
  mrHud.wristFrame(mrRig ? mrRig.mr.controllers.left?.grip : testWrist, camera);

  players?.update(dt);
  theirHands(dt);
  syncPlaced(dt);
  cabin.parts?.tick(dt);
  room.tick?.(camera.getWorldPosition(eyesAt));
  if (client.net) { const sh = hands.shared(); client.net.sendState({ ...selfState({ camera, mr: mrRig?.mr ?? null }), ...(sh ? { e: sh } : {}) }, dt); }
  proxFrame(dt);
  toon?.update(renderer);
  renderer.render(scene, camera);
});

// ------------------------------------------------------------------ debug handle for tests
window.game = {
  get renderer() { return renderer; },
  get scene() { return scene; },
  /** Surfaces that z-fight (same plane, overlapping): see src/debug/zfight.js. */
  zfight: async (o) => (await import('./debug/zfight.js')).findZFighting(scene, o),
  facesAt: async (p, o) => (await import('./debug/zfight.js')).facesAt(scene, p, o),
  /** Pixels that flicker as the camera moves a hair (z-fighting as seen): see src/debug/flicker.js. */
  flicker: async (o) => (await import('./debug/flicker.js')).findFlicker(renderer, scene, camera, o),
  /** A passenger look's instanced mesh (debug). */
  paxMesh: (look) => view.paxMesh(look),
  /** The hands as the GPU draws them, read back ([{ look, i }] from game.grips()): debug/gpugrip.js. */
  gpuHands: async (which) => (await import('./debug/gpugrip.js')).gpuHands(renderer, which, (look) => view.paxMesh(look)),
  /** The phone or book in a seated passenger's hand as the GPU draws it (debug/gpugrip.js gpuProp): key (a seat) -> its size against its rest size. */
  gpuProp: async (key) => { const d = view.people().drawnAt?.[key]; return d ? (await import('./debug/gpugrip.js')).gpuProp(renderer, (look) => view.paxMesh(look), d.look, d.i) : null; },
  /** The earbuds of a seated passenger as the GPU draws them (debug/gpugrip.js gpuBuds): key -> per side the bud, its ear, the distance. */
  gpuBuds: async (key) => { const d = view.people().drawnAt?.[key]; return d ? (await import('./debug/gpugrip.js')).gpuBuds(renderer, (look) => view.paxMesh(look), d.look, d.i) : null; },
  /** The book's fit between the hands (pax-props.js bookPlacement): how far each hand ends from its half's edge (m). */
  paxBook: () => view.paxMesh('passenger-seated-b')?.geometry.userData.paxBook ?? null,
  client,
  /** The other players the SDK is drawing (online only). */
  others: () => (players ? [...players.remotes.values()].map((r) => ({ id: r.id, name: r.name, seen: r.seen, shown: r.avatar.root.visible })) : null),
  get state() { return client.state; },
  get snapshot() { return client.state; },
  get interactables() { return [...cabin.items.keys()]; },
  item: (id) => { const it = cabin.items.get(id); return it && { id: it.id, kind: it.kind, target: it.target, pos: it.pos.toArray() }; },
  /** Straight to the room, no object involved. */
  act: (id, target) => client.send({ t: 'act', id, ...(target != null ? { target } : {}) }),
  send: (msg) => client.send(msg),
  tv: () => tv?.info() ?? null,
  /** The controller hands on a PC: pretend controllers in front of the camera, the trigger / grip / thumb as given
   *  ([0..1] each); the gloves drawn there. Returns gloves.info(). */
  async gloveTest(curl = [0, 0, 0]) {
    await gloves.load();
    const mk = (side, x) => {
      const grip = new THREE.Object3D(), ray = new THREE.Object3D();
      camera.updateMatrixWorld(true); // (in front of the camera, a bit low, the controllers pointing ahead and down)
      grip.position.set(x * 1.4, -0.1, -0.45).applyMatrix4(camera.matrixWorld);
      ray.position.copy(grip.position);
      ray.quaternion.copy(camera.getWorldQuaternion(new THREE.Quaternion())).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, 0, 0)));
      scene.add(grip, ray);
      return { grip, ray };
    };
    window.__gloveMr ??= { controllers: { right: mk('right', 0.14), left: mk('left', -0.14) }, usingHands: false, session: { inputSources: [] } };
    const b = (v, touched = false) => ({ value: v, pressed: v > 0.5, touched });
    window.__gloveMr.session.inputSources = ['right', 'left'].map((handedness) => ({ handedness, gamepad: { buttons: [b(curl[0]), b(curl[1]), b(0), b(0), b(0, curl[2] > 0.5), b(0)] } }));
    gloves.show(true);
    for (let i = 0; i < 20; i++) gloves.update(window.__gloveMr, 0.05);
    return gloves.info();
  },
  /** Placing the cabin on a PC with a pretend controller (see Woodshop's offline-floor test). */
  /** The MR briefing's look at the screen (brief-gaze.js): { looking, progress, last }. */
  briefGaze: () => briefGaze?.state ?? null,
  /** My next step as the guide has it: { id, key, text, at } or null. */
  step: () => lastStep,
  /** The call / talk / quiz panel open now (interact.callsOpen), or null. */
  callsOpen: () => interact.callsOpen ?? null,
  floorTest() {
    const f = { ray: null, trig: false, stick: [0, 0], yaw: 0, hit: null, low: null };
    window.__fp = f;
    startFloorPlace({
      ray: () => (f.ray ? { origin: new THREE.Vector3(...f.ray.o), dir: new THREE.Vector3(...f.ray.d).normalize() } : null),
      stick: () => f.stick,
      btn: () => { const pr = f.trig; f.trig = false; return { pressed: pr, held: pr, released: false }; },
      headYaw: () => f.yaw,
      lowPoint: () => f.low ?? null, // ([x, y, z]: the controller's lowest point, resting on the floor)
    });
    return true;
  },
  floorButton: (id) => fp.button(id),
  floorInfo: () => fp.info(),
  /** Walking on (the sticks in MR, WASD on a PC): hold A + B a second to switch it. */
  sticks: () => (mrRig ?? desktop).sticks,
  /** Where I stand (the rig, [x, z]). */
  where: () => [rig.position.x, rig.position.z],
  /** MR tests (an emulated headset): a game-world floor point [x, z] in the headset's floor space (the rig's local), and the MR rig's state. */
  headsetAt: (x, z) => { rig.updateMatrixWorld(true); const v = rig.worldToLocal(new THREE.Vector3(x, 0, z)); return [v.x, v.z]; },
  mrInfo: () => (mrRig ? { locked: mrRig.locked, floor: mrRig.floor, where, fading: !!fade } : null),
  /** The look search (search-look.js): which scene I am in, my station, my look keys still to see. */
  seatState: () => ({ lock: sitLock, seated: desktop.seated, eye: camera.position.y, ring: seatRing?.visible ?? false }),
  lookState: () => ({ where, station: interact.seat?.station ?? null, keys: myLookKeys(client.state, interact.seat?.station), eye: camera.position.y, dbg: lookDbg }),
  /** The headset's guide now (guide-mr.js): { on, step, toast, bursts }. */
  guide: () => guide.info(),
  floorRig: (at) => fp.rigFor(STATION.L1.stand, at),
  teleport: (x, z, yaw) => desktop.teleport(x, z, yaw),
  look: (yaw, pitch) => desktop.look(yaw, pitch),
  /** Test pictures: a narrower view (degrees) for close-ups; no argument puts it back. */
  zoom: (fov = 70) => { camera.fov = fov; camera.updateProjectionMatrix(); },
  /**
   * A simulated controller on a PC (tests): side 'left' | 'right'; pos [x, y, z] in the world, or { head: [x, y, z] }
   * (metres from my eyes, in my view: +x right, +y up, -z ahead); quat [x, y, z, w] or none (the way I look); grip: the
   * grip button. null takes the hand away. Returns what the hands hold and where things are.
   */
  hand: (side, h) => {
    simHandsOn = true;
    if (h === null) simHands.delete(side);
    else {
      const pos = h.head ? camera.localToWorld(new THREE.Vector3(...h.head)) : new THREE.Vector3(...h.pos);
      const quat = h.quat ? new THREE.Quaternion(...h.quat) : camera.getWorldQuaternion(new THREE.Quaternion());
      simHands.set(side, { pos, quat, grip: !!h.grip, trigger: !!h.trigger });
    }
    return window.game.hands();
  },
  /** Where an object's mesh is now, in the world (a held or hanging handset is not at its home). */
  itemNow: (id) => cabin.items.get(id)?.mesh.getWorldPosition(new THREE.Vector3()).toArray() ?? null,
  /** An object's mesh rotation now, in the world ([x, y, z, w]): for the sway of a thing in the hand (jiggle.js). */
  itemQuat: (id) => cabin.items.get(id)?.mesh.getWorldQuaternion(new THREE.Quaternion()).toArray() ?? null,
  /** The middle of a thing's box (world), where a hand takes a long thing. */
  itemMid: (id) => { const m = cabin.items.get(id)?.mesh; return m ? new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()).toArray() : null; },
  /** The hands: what each holds, the handset at my ear, the card I am reading, and things away from home. */
  hands: () => ({ left: hands.holding('left'), right: hands.holding('right'), ear: hands.ear, reading: hands.reading, looking: hands.looking, things: hands.state(), calls: interact.callsOpen }),
  /** A door's lever angle now (radians about its turning axis), its handle tilt, for tests. */
  door: (id) => { const d = cabin.doors[id]; return { lever: d.leverPivot.rotation[d.leverAxis ?? 'x'], armedAt: d.leverArmed ?? null, handle: cabin.items.get(`${id}:handle`).mesh.quaternion.angleTo(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0))) }; },
  /** The fire tools in my hands: pin out, seconds sprayed on the fire, seconds poured, spraying or pouring now. */
  fireHands: () => hands.tools(),
  /** The cup off the cart: what is in it, and the brake pedal pressed (metres), for tests. */
  service: () => ({ cup: hands.cup(), pedal: hands.pedal(), onCart: hands.onCart() }),
  /** The oversized bag: how many hands hold it, and whether it is lifted (in both arms). */
  bagHands: () => hands.bag(),
  /** A safety demo prop in my hand: seconds held up where the passengers can see it, and whether it is now. */
  demoHands: () => hands.demo(),
  /** The demo belt by hand: { step, done }. */
  beltHands: () => hands.belt(),
  /** The demo exits pointed out: { done, group, t }. */
  exitsHands: () => hands.exits(),
  /** Where a tag goes on the oversized bag (world). */
  bagHandle: () => hands.bagHandle(),
  /** Things set down somewhere (not at home): { id: [x, y, z] }. */
  downThings: () => hands.down(),
  /** Turn a simulated hand so the thing it holds points its own axis (nozzle +Z; a bottle's top +Y) at a world point. */
  aimHand: (side, at, axis = [0, 0, 1]) => {
    const h = simHands.get(side), hold = hands.holdOf(side);
    if (!h || !hold) return null;
    const local = new THREE.Vector3(...axis).applyQuaternion(new THREE.Quaternion().setFromRotationMatrix(hold)).normalize();
    h.quat = new THREE.Quaternion().setFromUnitVectors(local, new THREE.Vector3(...at).sub(h.pos).normalize());
    return h.quat.toArray();
  },
  /** The galley latch's turn (radians) and how far the lavatory door is pushed in (metres), for tests. */
  galleyLav: () => ({ latch: cabin.latch?.rotation.z ?? null, lav: cabin.lavDoor?.d ?? null }),
  /** Pictures: push the lavatory door in by d metres (no hand). */
  debugLav: (d) => cabin.lavDoor?.set(d),
  /** The service from scratch: what the room knows (prep) and where the meal carrier is. */
  ovenIn: (i) => cabin.service?.ovenIn(i) ?? null,
  /** Tests about serving (not about the galley): tell the room the cart is made (brewed, poured, loaded, heated). */
  prepAll: () => ['brew_coffee', 'fill_pot', 'load_cart', 'heat_meals', 'load_meals'].map((id) => client.send({ t: 'act', id })),
  cartTop: () => cabin.service?.cartTop() ?? null,
  prep: () => ({ prep: client.state?.flight?.world?.service?.prep ?? null, ...(cabin.service?.state() ?? {}) }),
  /** Both galleys: tap running, brewing, coffee in the jug (0 to 1). */
  galleys: () => Object.fromEntries(['F', 'A'].map((g) => { const x = cabin.galley?.[g]; return [g, x ? { tap: x.running, brewing: x.brewing, coffee: x.coffee } : null]; })),
  /** Both lavatories: door (how far pushed in), tap running, flushing. */
  lavs: () => Object.fromEntries(['D', 'E'].map((k) => [k, { door: cabin.lavDoors?.[k]?.d ?? null, tap: cabin.lavFx?.[k]?.running ?? null, flush: cabin.lavFx?.[k]?.flushing ?? null }])),
  /** Where the middle of a cabin fault's part goes as a hand puts it right (n + 1 world points, u 0 to 1), or null. */
  faultPath: (id, n = 12) => {
    const f = client.state?.flight?.world?.secure?.faults?.find((x) => x.id === id);
    const m = f && cabin.models?.faultMotion?.(f);
    if (m?.mode !== 'path') return null;
    const out = [];
    for (let i = 0; i <= n; i++) out.push(new THREE.Vector3().applyMatrix4(m.pose(i / n)).applyMatrix4(cabin.root.matrixWorld).toArray());
    m.pose(0); // (what rides on the part goes back where the part is)
    return out;
  },
  /** World point of a door's lever knob with the lever turned to angle a (a test hand follows the arc with it). */
  knobAt: (id, a) => {
    const d = cabin.doors[id], ax = d.leverAxis ?? 'x';
    const k = cabin.look === 'model' ? (lib?.sockets('door-lever')?.knob ?? [0, -0.16, 0.07]) : [0, -0.16, 0];
    const v = new THREE.Vector3(...k).applyAxisAngle(new THREE.Vector3(ax === 'x' ? 1 : 0, 0, ax === 'z' ? 1 : 0), a).add(d.leverPivot.position);
    return d.leverPivot.parent.localToWorld(v).toArray();
  },
  /** The same path as a real trigger on that object. */
  clickOn: (id) => interact.trigger(id),
  /** What the PC look ray is on now (tests). */
  aimed: () => interact.hoveredBy('pc'),
  /** What a hand at p (world [x, y, z]) would be on (interact.pick, the hand rule). */
  pickHand: (p) => interact.pick({ pos: new THREE.Vector3(...p) }),
  /** The passengers' spoken lines so far: { played, missing, lastMissing }. */
  voice: () => voiceStats,
  /** How many done ticks are showing (cabin/done-fx.js). */
  doneFx: () => doneFx.count,
  /** The green way to my next job: { on, chevrons, arrow }. */
  pathGuide: () => pathGuide?.info() ?? null,
  /** Cabin parts (any seat back, tray, bin door, shade): where one is (0 to 1), where a hand takes it at u. */
  part: (key) => cabin.parts?.u(key) ?? null,
  /** Is a part moving by itself here: 'easing', 'theirs' (another player's hand), or null. */
  partMoving: (key) => cabin.parts?.moving(key) ?? null,
  /** What my hands share with the others right now (hands.shared()). */
  shared: () => hands.shared(),
  /** Things drawn in the other players' hands: [{ key, at: [x, y, z] (cabin frame) }]. */
  ghosts: () => [...ghosts.entries()].map(([key, g]) => ({ key, at: g.mesh.position.toArray().map((v) => +v.toFixed(3)), hidden: !g.item.mesh.visible })),
  /** The lav doors as this screen draws them. */
  lavDoorsNow: () => ({ D: cabin.lavDoors?.D?.d ?? null, E: cabin.lavDoors?.E?.d ?? null }),
  partGrip: (key, u) => cabin.parts?.grip(key, u) ?? null,
  /** PC: click a part along a ray from (x y z) toward (x y z). */
  partClick: (o, d) => cabin.parts?.click({ origin: new THREE.Vector3(...o), dir: new THREE.Vector3(...d).normalize() }) ?? null,
  calls: () => (interact.callsOpen?.talk ? interact.talkList() : callsFor(client.state, interact.seat)),
  /** The passenger whose talk menu is open, or null. */
  get talkOpen() { return interact.callsOpen?.talk ?? null; },
  call: (which) => interact.call(which),
  /** A stand-in right hand for my dragged crew bag on a PC (tests): [x, y, z] from my feet (the rig's frame), or null. */
  bagGrip: (at) => {
    if (!at) { testGrip?.removeFromParent(); testGrip = null; bagDrag.w = null; return null; }
    testGrip ??= new THREE.Object3D();
    camera.parent.add(testGrip);
    testGrip.position.set(at[0], at[1], at[2]);
    return true;
  },
  /** A stand-in left hand for the MR wrist board on a PC (tests): [x, y, z] in front of my eyes (camera frame), or null. */
  wrist: (at) => {
    if (!at) { testWrist?.removeFromParent(); testWrist = null; mrHud.show(!!mrRig); return null; }
    testWrist ??= new THREE.Object3D();
    camera.add(testWrist);
    testWrist.position.set(at[0], at[1], at[2]);
    mrHud.show(true);
    return true;
  },
  wristUp: () => mrHud.wristUp,
  /** The handset as a person uses it: tick line i (tap), then make the ticked calls (sendCalls). */
  tapCall: (i) => interact.tap(i),
  sendCalls: () => interact.sendPicked(),
  glowing: () => [...interact.glowing()],
  get hold() { return interact.hold; },
  /** What I carry as drawn: shown, where, how big (world box), for tests. */
  heldNow: () => { const b = new THREE.Box3().setFromObject(held); return { visible: held.visible, at: held.position.toArray(), min: b.min.toArray(), max: b.max.toArray(), models: [...heldModels].filter(([, m]) => m.mesh.visible).map(([k]) => k), box: heldBox.visible }; },
  replies,
  drawCalls: () => renderer.info.render.calls,
  /** Triangles drawn in the last frame. */
  triangles: () => renderer.info.render.triangles,
  /** 'model' (the low-poly models) or 'box' (the greybox, ?look=box or a model that failed). */
  cabinLook: cabin.look ?? 'box',
  /** How the models are shaded: 'toon', 'toon-no-outline', 'flat' (?look=flat) or null (the greybox). */
  shading: cabin.look === 'model' ? (MAT.toon ? (MAT.outline ? 'toon' : 'toon-no-outline') : 'flat') : null,
  /** Passengers on screen: { drawn, seated, standing, at: { key: seat | 'aisle' }, labels: { key: words }, lights, bag }. */
  passengers: () => view.people(),
  grips: () => view.grips(), // (the grip check: how far each carried bag's handle is from the hand drawn holding it)
  get cart() { return { ...interact.cart }; },
  hudText: () => hudEl.innerText,
  /** The crew room: which helpers stand at the table, are the arrows to the aircraft on, and where am I. */
  room: () => ({ ...room.info(), where, fading: !!fade, me: interact.mePos(), offCabin: offCabin(interact.mePos()) }),
  /** Walk on the PC toward (x, z) in steps of 5 cm, as WASD would (walls and a shut door stop you). Returns where you ended. */
  walkTo: (x, z, maxSteps = 600) => {
    for (let i = 0; i < maxSteps; i++) {
      const p = desktop.feet(), dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d < 0.06) break;
      const q = desktop.move((dx / d) * 0.05, (dz / d) * 0.05);
      if (Math.hypot(q.x - p.x, q.z - p.z) < 0.001) break; // stuck
    }
    const f = desktop.feet();
    return { x: f.x, z: f.z };
  },
  /** For pictures and checks: the three.js scene, the camera, and the two scenes' roots. */
  three: { scene, camera, cabin: cabin.root, room: room.root, fader },
  /** Dev: hold the window view at a moment, e.g. sky('takeoff', 28); sky() follows the flight again. */
  sky: (ph, u) => { outside.pin(ph, u); return outside.now; },
  /** Everyone does one thing (pax-life.js paxForce), for pictures: 0 = their own routine. */
  paxForce: (n) => { PAX_U.paxForce.value = n; },
  /** Everyone who sits down starts with the same thing (pax-life.js paxSettlePick: 2 doze, 3 window, 4 talk, 5 earphones), for pictures: 0 = their own. */
  settlePick: (n) => { PAX_U.paxSettlePick.value = n; },
  /** The safety fade (prox-fade.js): info() { k, target, d, from, source, name, counts, on, sim }; on a PC sim({ head, hands,
   *  obstacles }) (the headset's floor space, after game.floorTest() lined the venue up) drives it as MR would, sim(null)
   *  stops; force(k) sets the fade itself; shot(o) the frame as the headset would composite it over a stand-in room. */
  prox: {
    info: () => ({ ...prox.info(), on: PROX_ON, sim: !!proxSim, placed: proxPlace?.shared ?? null, venue: proxVenueObs(proxPlace).length, reveal: REVEAL_ON ? reveal.info() : null }),
    sim: (o) => { proxSim = o ?? null; if (!o) { prox.reset(); reveal.reset(); } return true; },
    force: (k) => prox.force(k),
    obstacles: () => proxVenueObs(proxPlace),
    /** The cabin point (game frame [x, z]) over a headset floor point, as lined up (for putting the PC camera there). */
    toGame: (h) => { const r = fp.rigFor(STATION.L1.stand, proxPlace), c = Math.cos(r.yaw), s = Math.sin(r.yaw); return [h[0] * c + h[1] * s + r.x, -h[0] * s + h[1] * c + r.z]; },
    shot: async (o) => (await import('./debug/proxshot.js')).proxShot(renderer, scene, camera, o),
  },
};
