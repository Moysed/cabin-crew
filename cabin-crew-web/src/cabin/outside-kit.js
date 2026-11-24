// What stands at a gate, as data for the window shader (outside-shader.js stand()): an A320-sized twin, its jet
// bridge and its ground crew, in the stand's own frame (nose toward -z, the cabin floor's centre over the origin,
// the L1 door at z -4.2 on the -x side). Data rather than code so the shader traces it in one loop and compiles in
// a fraction of the time. ids: 2 bridge, 2.5 its legs, 3 ground vehicles; 10 and up the aircraft (an empty stand
// skips them): 10 fuselage, 11 wing, 12 engine, 13 fin (painted the livery), 14 gear.

const WING = [0.84, 0.85, 0.87];
const box = (a, b, c, id) => ({ a: a.map((v, i) => Math.min(v, b[i])), b: a.map((v, i) => Math.max(v, b[i])), c: [...c, id] });
const mirror = (sd, [x, y, z]) => [sd * x, y, z];

function wingSide(sd) {
  const B = (a, b, id = 11, c = WING) => box(mirror(sd, a), mirror(sd, b), c, id);
  return [
    B([1.9, 2.05, -1.6], [6.5, 2.4, 2.6]), // swept back in three steps, rising toward the tip
    B([6.5, 2.3, 0.6], [11.5, 2.6, 3.7]),
    B([11.5, 2.55, 2.6], [16.8, 2.8, 4.6]),
    B([16.6, 2.7, 3.6], [16.85, 4.6, 4.8]), // the sharklet
    B([5.62, 1.9, -2.6], [5.98, 2.3, 0.9]), // the pylon
    B([0.2, 4.45, 18.6], [6.0, 4.65, 20.9]), // the tailplane
  ];
}

export const KIT = [
  box([-0.16, 5.6, 15.6], [0.16, 9.2, 20.8], [0, 0, 0], 13), // the fin, swept in two steps
  box([-0.16, 9.2, 17.6], [0.16, 11.9, 21.6], [0, 0, 0], 13),
  ...wingSide(1), ...wingSide(-1),
  box([-0.12, 0, -9.4], [0.12, 2.0, -8.9], [0.3, 0.3, 0.3], 14), // nose gear
  box([-2.1, 0, 1.6], [2.1, 1.6, 2.6], [0.25, 0.25, 0.25], 14), // main gear
  // the jet bridge as the crew room scene builds it (crew-room.js, Mond 2026-11-24): the tunnel from door L1 to the
  // gate pod, the pod, the glass fixed link from the pod to the concourse's face at z -16, their legs
  box([-7.7, 3.0, -5.0], [-2.05, 5.4, -3.4], [0.74, 0.75, 0.74], 2),
  box([-13.2, 2.8, -7.0], [-7.5, 6.0, -1.4], [0.85, 0.84, 0.81], 2),
  box([-9.8, 2.8, -16.5], [-7.6, 5.6, -7.0], [0.62, 0.70, 0.76], 2),
  box([-6.1, 0, -4.5], [-5.3, 3.0, -3.9], [0.35, 0.35, 0.35], 2.5),
  box([-8.8, 0, -4.6], [-8.0, 2.8, -3.8], [0.35, 0.35, 0.35], 2.5),
  box([-9.0, 0, -12.6], [-8.4, 2.8, -12.0], [0.35, 0.35, 0.35], 2.5),
  // the ground crew: the tug at the nose, baggage carts, the belt loader, the catering truck
  box([-1.2, 0, -17.2], [1.2, 1.5, -13.4], [0.93, 0.80, 0.20], 3),
  ...[0, 1, 2].map((i) => box([4.2, 0.35, 3.2 + 2.6 * i], [5.7, 1.75, 5.4 + 2.6 * i], i === 1 ? [0.55, 0.57, 0.6] : [0.20, 0.34, 0.55], 3)),
  box([2.0, 0, 1.4], [3.4, 1.0, 6.4], [0.93, 0.80, 0.20], 3),
  box([2.2, 1.0, 1.2], [3.0, 1.35, 6.0], [0.15, 0.15, 0.15], 3),
  box([2.4, 0, 14.2], [4.8, 1.5, 15.4], [0.25, 0.32, 0.45], 3),
  box([2.4, 2.7, 13.6], [4.8, 5.4, 18.4], [0.94, 0.94, 0.94], 3),
  box([2.6, 0, 15.4], [4.6, 2.7, 17.8], [0.3, 0.3, 0.3], 3),
];

/** Capsules: the fuselage and the two engines (a: one end + radius, b: the other end, c: colour + id). */
export const CAPS = [
  { a: [0, 3.9, -9.0, 1.98], b: [0, 4.25, 19.5, 0], c: [0.95, 0.95, 0.94, 10] },
  ...[1, -1].map((sd) => ({ a: [sd * 5.8, 1.65, -4.7, 0.95], b: [sd * 5.8, 1.65, -1.4, 0], c: [0.86, 0.87, 0.88, 12] })),
];
