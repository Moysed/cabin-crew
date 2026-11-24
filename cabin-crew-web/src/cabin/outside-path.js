// Where the aircraft is through the flight, on the ground of two real airports (Mond 2026-11-24: "the view outside
// like a real airport, research it"). The flight is Bangkok to Phuket:
//
//   Bangkok Suvarnabhumi (departure): parked nose-in at a glass concourse finger with aircraft at the gates either
//   side; pushed back (the tail swings round), taxis along the apron taxilane and a link taxiway, stops at the runway
//   holding point, lines up on a 60 m wide runway (Suvarnabhumi's are 3,700 and 4,000 x 60 m), rolls and rotates.
//   Phuket (arrival): runway 09/27 is 3,000 x 45 m; landing on 09 the approach comes in over the Andaman Sea and
//   crosses Mai Khao beach low just before the threshold; hills to the east and south. Touchdown on the aiming point,
//   exit to the right (the terminal is on the south side), taxi to a gate nose-in.
//
// The world frame of each airport (metres, y up): BKK: the gate at the origin, the aircraft's nose toward -z, the
// concourse face at z -15, the runway centre line at z 300 running along x (take-off toward -x). HKT: runway 09's
// threshold at the origin, the runway along +x, its centre line at z 0, the terminal on +z.
// yaw: the heading, 0 = nose toward -z, +PI/2 = toward -x, PI = toward +z, -PI/2 = toward +x (a turn about +y).

const DEG = Math.PI / 180;
export const FLOOR_H = 3.0; // the cabin floor above the ground on the gear (the door sill of an A320 is about 3.4 m)
const CRUISE_H = 10500;
const V_ROTATE = 75, V_CRUISE = 230; // m/s
const ROTATE_AT = 26, LIFTOFF_AT = 27.5; // s into the take-off phase (the crew have 20 s to sit: seated(20))
export const CLIMB_S = 45; // s into the cruise phase: levelled off, the seatbelt signs go off
const TOUCHDOWN = 86, AT_GATE = 115; // s into the landing phase (seated by 80, doors disarmed from 95)
const GLIDE = Math.tan(3 * DEG); // the ILS glide path

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const angLerp = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };

/** Along a polyline (straight legs; the heading turns over the last and first R metres of a corner). */
function along(pts, s, R = 18) {
  const legs = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, z0] = pts[i - 1], [x1, z1] = pts[i], len = Math.hypot(x1 - x0, z1 - z0);
    legs.push({ x0, z0, dx: (x1 - x0) / len, dz: (z1 - z0) / len, len, s0: total });
    total += len;
  }
  s = Math.max(0, Math.min(total, s));
  let k = legs.findIndex((l) => s <= l.s0 + l.len);
  if (k < 0) k = legs.length - 1;
  const l = legs[k], q = s - l.s0;
  const yawOf = (g) => Math.atan2(-g.dx, -g.dz);
  let yaw = yawOf(l);
  if (k > 0 && q < R) yaw = angLerp(yawOf(legs[k - 1]), yaw, 0.5 + 0.5 * (q / R)); // coming out of a corner
  if (k < legs.length - 1 && l.len - q < R) yaw = angLerp(yaw, yawOf(legs[k + 1]), 0.5 - 0.5 * ((l.len - q) / R)); // going into one
  return { x: l.x0 + l.dx * q, z: l.z0 + l.dz * q, yaw, total };
}

// ---------------------------------------------------------------- Bangkok: gate, pushback, taxi, line-up
const PUSH = 70; // m straight back from the gate
const BKK_TAXI = [[0, PUSH], [-150, PUSH], [-150, 300], [-172, 300]]; // the taxilane, the link, onto the runway
const BKK_HOLD = PUSH + 150 + 150; // the runway holding point on the link (z 220): stop for the take-off clearance
const BKK_ALL = PUSH + 150 + 230 + 22;
// ground time T: seconds into the doors phase (0..120), then 120 + seconds into the take-off phase
const BKK_KEYS = [[0, 0], [75, 0], [95, PUSH], [98, PUSH], [126, BKK_HOLD], [129, BKK_HOLD], [137, BKK_ALL]];
function bkkS(T) {
  for (let i = 1; i < BKK_KEYS.length; i++) {
    const [t0, s0] = BKK_KEYS[i - 1], [t1, s1] = BKK_KEYS[i];
    if (T <= t1) return s0 + (s1 - s0) * smooth(t0, t1, T);
  }
  return BKK_ALL;
}
function bkkGround(T) {
  const s = bkkS(T), v = (bkkS(T + 0.25) - bkkS(T - 0.25)) / 0.5;
  if (s <= PUSH) return { x: 0, z: s, yaw: (Math.PI / 2) * smooth(PUSH * 0.25, PUSH, s), v, push: s > 0.01 && s < PUSH - 0.01 };
  return { ...along(BKK_TAXI, s - PUSH), v };
}
const LINEUP_X = -172;
const rollS = (u) => (u <= 20 ? 0 : 5.25 * (Math.min(u, 30) - 20) ** 2 + (u > 30 ? 105 * (u - 30) : 0)); // 10.5 m/s2, then 105 m/s
const climbH = (t) => FLOOR_H + 1.5 * t * t + V_ROTATE * Math.sin(10 * DEG) * t * 0.3; // t: s since lift-off

// ---------------------------------------------------------------- the cruise speed and distance
const cruiseV = (u) => lerp(V_ROTATE + 10, V_CRUISE, smooth(0, CLIMB_S, u));
function cruiseDist(u) {
  if (u >= CLIMB_S) return CLIMB_S * (V_ROTATE + 10 + V_CRUISE) / 2 + V_CRUISE * (u - CLIMB_S);
  let s = 0; for (let x = 0; x < u; x += 0.5) s += cruiseV(x) * Math.min(0.5, u - x);
  return s;
}

// ---------------------------------------------------------------- Phuket: approach, touchdown, roll-out, taxi in
const landV = (u) => {
  if (u < TOUCHDOWN) return lerp(V_CRUISE, V_ROTATE, smooth(0, TOUCHDOWN - 10, u));
  if (u < TOUCHDOWN + 9) return lerp(V_ROTATE, 9, (u - TOUCHDOWN) / 9);
  return 9 * (1 - smooth(AT_GATE - 8, AT_GATE, u));
};
const integ = (f, a, b) => { let s = 0; for (let x = a; x < b; x += 0.5) s += f(x) * Math.min(0.5, b - x); return s; };
const TD_X = 400; // the aiming point
const HKT_IN = [[TD_X, 0], [780, 0], [780, 150]]; // roll-out, the exit to the right, the lead-in line to the gate

/**
 * The aircraft now: { scene (0 Bangkok, 1 en route, 2 Phuket), x, z, yaw (its place and heading in that scene's
 * frame), h (the cabin floor above the ground, m), pitch, roll (rad, nose up / right wing down), v (m/s), thrust (0..1,
 * the sound), belts (the seatbelt signs on), shake (0..1, the runway's rumble), dim (0..1, the cabin lights down),
 * push (being pushed back) }. phase: the flight phase id, u: seconds into it; opts.turb: turbulence now.
 */
export function attitude(phase, u, { turb = false, time = 0 } = {}) {
  const a = { scene: 0, x: 0, z: 0, yaw: 0, h: FLOOR_H, pitch: 0, roll: 0, v: 0, thrust: 0.08, belts: false, shake: 0, dim: 0, push: false };
  if (phase === 'doors') {
    const g = bkkGround(u);
    Object.assign(a, { x: g.x, z: g.z, yaw: g.yaw, v: Math.abs(g.v), push: g.push });
    a.belts = u >= 60; // on once the doors are shut and armed
    a.thrust = u < 80 ? 0.08 : 0.2; // (the engines start during the pushback)
    a.shake = a.v > 1 ? 0.04 : 0;
  } else if (phase === 'takeoff') {
    a.belts = true;
    a.dim = 1; // the cabin lights go down for take-off (eyes ready for the dark if they have to get out)
    if (u < 20) {
      const g = bkkGround(120 + u);
      Object.assign(a, { x: g.x, z: g.z, yaw: g.yaw, v: g.v });
      a.thrust = 0.2; a.shake = g.v > 1 ? 0.05 : 0;
    } else {
      const s = rollS(u);
      Object.assign(a, { x: LINEUP_X - s, z: 300, yaw: Math.PI / 2, v: Math.min(V_ROTATE + 10, (u - 20) * 10.5) });
      a.thrust = 0.95;
      a.shake = u < LIFTOFF_AT ? 0.25 + 0.6 * smooth(20, LIFTOFF_AT, u) : 0.1;
      a.pitch = 10 * DEG * smooth(ROTATE_AT, ROTATE_AT + 3, u);
      if (u > LIFTOFF_AT) a.h = climbH(u - LIFTOFF_AT);
    }
  } else if (phase === 'cruise') {
    const h0 = climbH(30 - LIFTOFF_AT);
    a.h = lerp(h0, CRUISE_H, smooth(0, CLIMB_S, u) ** 1.4);
    a.scene = a.h < 2600 ? 0 : 1; // climbing away from Bangkok, then en route (the clouds hide the change)
    a.x = LINEUP_X - rollS(30) - cruiseDist(u); a.z = 300; a.yaw = Math.PI / 2;
    a.v = cruiseV(u);
    a.pitch = 10 * DEG * (1 - smooth(4, CLIMB_S, u));
    a.belts = u < CLIMB_S || turb;
    a.dim = 1 - smooth(8, 14, u); // up again once climbing away
    a.thrust = lerp(0.8, 0.45, smooth(0, CLIMB_S, u));
  } else if (phase === 'landing') {
    a.scene = 2; a.v = landV(u); a.belts = u >= 30;
    a.dim = smooth(38, 42, u) * (1 - smooth(TOUCHDOWN + 10, TOUCHDOWN + 14, u)); // down for landing, up after the roll-out
    if (u < TOUCHDOWN) {
      const rem = integ(landV, u, TOUCHDOWN); // to the aiming point, along runway 09's centre line from the west
      Object.assign(a, { x: TD_X - rem, z: 0, yaw: -Math.PI / 2 });
      const descent = lerp(CRUISE_H, 600, smooth(0, 62, u)), glide = FLOOR_H + rem * GLIDE;
      a.h = lerp(descent, Math.min(glide, descent), smooth(50, 72, u));
      a.pitch = (u < TOUCHDOWN - 3 ? lerp(-1.5, 2.5, smooth(40, 70, u)) : lerp(2.5, 5, smooth(TOUCHDOWN - 3, TOUCHDOWN, u))) * DEG; // the flare
      a.thrust = 0.35;
    } else {
      const p = along(HKT_IN, integ(landV, TOUCHDOWN, u), 22);
      Object.assign(a, { x: p.x, z: p.z, yaw: p.yaw });
      a.pitch = 5 * DEG * (1 - smooth(TOUCHDOWN, TOUCHDOWN + 2.5, u)); // the nose wheel comes down
      a.thrust = u < TOUCHDOWN + 7 ? 0.9 : 0.15; // (reverse thrust just after touchdown)
      a.shake = u < TOUCHDOWN + 9 ? 0.7 * (1 - (u - TOUCHDOWN) / 9) : 0.04 * (a.v > 1);
    }
  } else if (phase === 'debrief') {
    a.scene = 2; const p = along(HKT_IN, 1e9); Object.assign(a, { x: p.x, z: p.z, yaw: p.yaw }); a.thrust = 0;
  }
  if (turb && phase === 'cruise') {
    a.roll = Math.sin(time * 0.9) * 2.2 * DEG + Math.sin(time * 2.3) * 0.8 * DEG;
    a.pitch += Math.sin(time * 1.3) * 0.7 * DEG;
    a.shake = 0.35;
  }
  return a;
}

/** The moments that sound a chime (s into the phase): seats for take-off, the signs off after the climb, seats for landing. */
export const CHIMES = { takeoff: [0.2], cruise: [CLIMB_S], landing: [30, 40] };
/** One-off sounds: the gear coming up after lift-off, and the touchdown. */
export const THUMPS = { cruise: [3], landing: [TOUCHDOWN] };
