// Fortal Airways: the airline's colours, faces, mark and job pictograms, in one place for every screen.
// The PC HUD (hud.js, as inline SVG), the headset boards (board-panel.js) and the crew room screen (crew-room.js)
// draw from the same paths, so a job looks the same on a wall board and on the computer.

export const C = {
  board: '#0f1c33', // the departure board's navy ground
  row: '#162845', // a row lifted off the board
  rowHi: '#1d3356', // a row pointed at or mine
  rule: 'rgba(243, 234, 215, 0.16)', // hairline between rows
  ink: '#f3ead7', // cream: the board's letters
  dim: '#aab6c8', // secondary letters, tinted from the navy
  coral: '#e8674a', // the brand stripe only (the mark is in Fortal's own blue and green: FORTAL)
  amber: '#ffbf2e', // anything on a clock (gate-sign yellow)
  amberInk: '#1a1406', // letters on amber
  red: '#ff5a4a', // critical, or past its deadline
  redGround: '#8f1d16',
  green: '#5fd08f', // done only
};

// Faces shipped with the app (assets/fonts, SIL OFL): "Cabin Board" is Big Shoulders Display for the
// clocks, phase titles and the wordmark; "Cabin Sans" is Noto Sans Thai for the words and station codes (L1 never reads LI).
export const BOARD = '"Cabin Board", "Cabin Sans", system-ui, sans-serif';
export const SANS = '"Cabin Sans", system-ui, "Leelawadee UI", sans-serif';
/** Resolves when the shipped faces are ready for a canvas (a canvas drawn before then uses a fallback face). */
export const fontsReady = (typeof document !== 'undefined' && document.fonts)
  ? Promise.all(['800 32px "Cabin Board"', '600 24px "Cabin Sans"', '600 24px "Cabin Sans" ก'].map((f) => document.fonts.load(f).catch(() => null)))
  : Promise.resolve();

// One 1.75 stroke on a 24 grid, the safety-card way: schematic, no fills.
export const ICON = {
  door: 'M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17 M11 6h2a2 2 0 0 1 0 4h-2a2 2 0 0 1 0-4z M14 13.5h1.5 M3.5 21h17',
  cart: 'M5 4h11v14H5z M5 9h11 M5 13h11 M16 6h3 M6.8 20a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0 M11.8 20a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0',
  cup: 'M6 8h10l-1.2 11.2a1 1 0 0 1-1 .8H8.2a1 1 0 0 1-1-.8z M16 10h1.5a2 2 0 0 1 0 4h-1.9 M9.5 3.5v2 M12.5 3.5v2',
  tray: 'M3 7h18v11H3z M6.5 12.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0 M15 10v5 M17.5 10v5',
  belt: 'M2.5 12H9 M15 12h6.5 M9 9h6v6H9z M12 9v6',
  bag: 'M5 8h14v12H5z M9 8V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V8 M5 13h14',
  person: 'M9 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M5.5 20a6.5 6.5 0 0 1 13 0',
  seat: 'M7 3h3l1 9h6a1 1 0 0 1 1 1v2H8z M9 15v5 M16 15v5',
  mic: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0z M6 11a6 6 0 0 0 12 0 M12 17v4 M9 21h6',
  handset: 'M6.5 3.5 9 3l2 4.5-2 1.5a10 10 0 0 0 6 6l1.5-2 4.5 2-.5 2.5a2 2 0 0 1-2 1.5A15 15 0 0 1 5 5.5a2 2 0 0 1 1.5-2z',
  fire: 'M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-3 4-3 6-1-1-1.5-2-1.5-3C7.5 10 6 12.5 6 15a6 6 0 0 0 6 6z M12 21a2.5 2.5 0 0 0 2.5-2.5c0-1.6-1.2-2.4-2.5-4-1.3 1.6-2.5 2.4-2.5 4A2.5 2.5 0 0 0 12 21z',
  lav: 'M7 4h6v6H7z M5 10h12l-1.5 5a3 3 0 0 1-3 2H10l1 3H8l-1-3',
  blanket: 'M4 5h16v10H4z M4 15c2 0 2 3.5 4 3.5h12V15 M8 5v10',
  wrench: 'M15 4a5 5 0 0 0-4.6 6.9L4 17.3 6.7 20l6.4-6.4A5 5 0 0 0 20 9l-3 3-3-3 3-3a5 5 0 0 0-2-2z',
  clip: 'M5 4h14v17H5z M9 4V2.8h6V4 M8.5 10h7 M8.5 14h7 M8.5 18h4',
  plane: 'M21 12c0-.8-.7-1.5-1.5-1.5H15L10 3H8l2.5 7.5H6L4.5 8.5H3l1 3.5-1 3.5h1.5L6 13.5h4.5L8 21h2l5-7.5h4.5c.8 0 1.5-.7 1.5-1.5z',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  warn: 'M12 3.5 21.5 20h-19z M12 10v4.5 M12 17.2v.3',
  clock: 'M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0 M12 7.5V12l3 2',
  dot: 'M10 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z',
};

// The airline's mark: the Fortal swirl (Fortal's own logo, its blue and green) on a swept tail fin in Fortal blue,
// the swirl's blue turned cream so it reads on the fin. A 120 grid; the swirl keeps its own 114 grid, placed by SWIRL_AT.
export const FORTAL = { blue: '#2939DB', green: '#43CE98' };
export const MARK = {
  fin: 'M4 116 L56 10 Q60 4 67 4 H104 L92 116 Z',
  swirl: 'M76,17.3Q89.9,15 92,14.8Q94,14.6 94.2,15.3Q94.4,16 90.4,23.5Q86.5,31 90.4,36Q94.3,41 96.7,47.5Q99.2,54 99.8,59Q100.3,64 99.3,70.5Q98.3,77 95.8,82.5Q93.3,88 89.2,93.2Q85,98.4 80.5,101.9Q76,105.3 70,107.8Q64,110.3 61,110.8Q58,111.4 53.5,111.5Q49,111.7 46,111.5Q43,111.3 38.5,110.2Q34,109.2 28,106.2Q22,103.2 19,100.7Q16,98.2 13.4,95.1Q10.7,92 8.7,88.5Q6.6,85 5.1,81Q3.7,77 2.8,69Q1.9,61 2.4,57.5Q2.8,54 4.2,49.5Q5.6,45 9.7,38.5Q13.8,32 17.4,28.3Q21,24.6 23.6,22.8Q26.2,21 22.9,25.5Q19.7,30 17.7,34.5Q15.7,39 14.7,43.5Q13.6,48 13.6,55Q13.6,62 14.7,66.5Q15.9,71 17.8,74.5Q19.7,78 23.3,81.7Q27,85.4 30,87.2Q33,89 35.5,90.1Q38,91.3 42,92.3Q46,93.3 52,93.3Q58,93.3 63,91.3Q68,89.3 72.1,85.6Q76.2,82 78.7,77.5Q81.3,73 81.8,71Q82.3,69 82.5,65.5Q82.7,62 82.5,60Q82.4,58 81.4,55Q80.4,52 77.5,48.5Q74.7,45 71.3,43.4Q68,41.7 62.5,41.6Q57,41.5 53,43.5Q49,45.5 46.8,48.8Q44.5,52 44,55.5Q43.5,59 44,61.5Q44.6,64 46.3,66.7Q48,69.5 50.5,71Q53,72.4 55.5,72.6Q58,72.7 60,72Q62,71.3 63.2,70.1Q64.3,69 65.4,66.5Q66.5,64 66.5,61.5Q66.4,59 65.4,57Q64.4,55 63.2,54.2Q62,53.4 58.8,52.7Q55.6,52 57.8,51.6Q60,51.2 62,51.5Q64,51.8 65.5,52.7Q67,53.6 68.5,55.4Q70,57.2 70.6,58.6Q71.2,60 71.3,63Q71.4,66 69.9,69.5Q68.5,73 66.8,74.8Q65,76.5 61.5,78Q58,79.5 54.5,79.5Q51,79.5 50.5,79Q50,78.5 48.5,78.5Q47,78.5 43.5,76.5Q40,74.5 38.3,72.8Q36.5,71 34,66.5Q31.5,62 31.5,60Q31.5,58 31,57.5Q30.5,57 31,51.5Q31.5,46 32.5,44.5Q33.5,43 33.5,42Q33.5,41 34.5,40Q35.5,39 36.5,37Q37.5,35 42.8,30.3Q48,25.5 55,22.5Q62,19.5 76,17.3Z',
  leaf: 'M61.8,3.8Q70.7,2 71.2,2.5Q71.8,3 69.2,10.5Q66.5,18 65.8,18.8Q65,19.5 63.5,19.5Q62,19.5 61.5,20Q61,20.5 58.5,21Q56,21.5 52,23.5Q48,25.5 46.5,27Q45,28.5 44.5,28.5Q44,28.5 40.8,31.8Q37.5,35 37.5,35.5Q37.5,36 35.5,38.5Q33.5,41 33.5,42Q33.5,43 32.5,44.5Q31.5,46 31.5,48Q31.5,50 31,50.5Q30.5,51 31,56.5Q31.5,62 33,65Q34.5,68 37.3,71.3Q40,74.5 43.5,76.5Q47,78.5 48.5,78.5Q50,78.5 50.5,79Q51,79.5 54.5,79.5Q58,79.5 58.5,79Q59,78.5 60,78.5Q61,78.5 63,77.5Q65,76.5 66.8,74.8Q68.5,73 69.5,71Q70.5,69 70.5,68Q70.6,67 71,66.5Q71.5,66 71.5,63Q71.5,60 71,58.5Q70.5,57 68.3,54.3Q66,51.6 63.5,50.7Q61,49.8 57.5,50.2Q54,50.6 51.8,52.8Q49.6,55 49,58Q48.3,61 49.2,64.1Q50,67.2 49,66.6Q48,66.1 46.8,64.5Q45.6,63 44.7,60Q43.9,57 44.2,54.5Q44.6,52 46.8,48.8Q49,45.5 52,44Q55,42.5 58,42Q61,41.5 64,42Q67,42.5 70,44.1Q73,45.7 74.7,47.4Q76.4,49 77.4,50.5Q78.3,52 79.3,55Q80.2,58 80.3,61.5Q80.4,65 79.8,67.5Q79.3,70 76.7,74.5Q74.2,79 70.1,82.1Q66,85.3 61,86.8Q56,88.3 52,88.4Q48,88.4 45,87.8Q42,87.3 37.5,85.4Q33,83.4 30.7,81.7Q28.3,80 26,77.5Q23.6,75 21.7,71.5Q19.8,68 18.7,64.5Q17.6,61 17,56.5Q16.5,52 16.7,48.5Q16.8,45 18.2,39.5Q19.6,34 23.2,28Q26.7,22 29.4,19.4Q32,16.7 35.5,14.2Q39,11.8 46,8.7Q53,5.6 61.8,3.8Z',
};
const SWIRL_AT = { x: 30, y: 40, k: 0.56 }; // the swirl's 114 grid inside the fin's 120

const ACTION_ICON = [
  [/door/, 'door'], [/^pa_/, 'mic'], [/cart|galley/, 'cart'], [/water|coffee|ice/, 'cup'], [/meal/, 'tray'],
  [/belt/, 'belt'], [/bag_device|device|fire|extinguish/, 'fire'], [/bag|sickbag/, 'bag'], [/blanket/, 'blanket'],
  [/passenger|boarding_pass|exit_row/, 'person'], [/jumpseat|silent/, 'seat'], [/lav/, 'lav'], [/fault|defect|backup/, 'wrench'],
  [/call|answer_call|report|help/, 'handset'], [/aircraft|ground/, 'plane'], [/briefing|answer|check_item/, 'clip'],
];
/** The pictogram for a hint's action (core procedure action ids). */
export const iconFor = (action) => ACTION_ICON.find(([re]) => re.test(action ?? ''))?.[1] ?? 'dot';

/** Inline SVG of a pictogram, for the HTML HUD. */
export const svgIcon = (name, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[name] ?? ICON.dot}"/></svg>`;
export const svgMark = (cls = 'mark') => `<svg class="${cls}" viewBox="0 0 120 120" aria-hidden="true"><path d="${MARK.fin}" fill="${FORTAL.blue}"/>`
  + `<g transform="translate(${SWIRL_AT.x} ${SWIRL_AT.y}) scale(${SWIRL_AT.k})"><path fill-rule="evenodd" d="${MARK.swirl}" fill="${C.ink}"/>`
  + `<path fill-rule="evenodd" d="${MARK.leaf}" fill="${FORTAL.green}"/></g></svg>`;

const paths = new Map();
const path2d = (d) => { let p = paths.get(d); if (!p) { p = new Path2D(d); paths.set(d, p); } return p; };
/** Stroke a pictogram on a canvas, size px square, top-left at (x, y). */
export function drawIcon(ctx, name, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(path2d(ICON[name] ?? ICON.dot));
  ctx.restore();
}
/** Fill a filled pictogram (a star) on a canvas. */
export function fillIcon(ctx, name, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = color;
  ctx.fill(path2d(ICON[name] ?? ICON.dot));
  ctx.restore();
}
/** The mark on a canvas, size px square. */
export function drawMark(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 120, size / 120);
  ctx.fillStyle = FORTAL.blue;
  ctx.fill(path2d(MARK.fin));
  ctx.translate(SWIRL_AT.x, SWIRL_AT.y);
  ctx.scale(SWIRL_AT.k, SWIRL_AT.k);
  ctx.fillStyle = C.ink;
  ctx.fill(path2d(MARK.swirl), 'evenodd');
  ctx.fillStyle = FORTAL.green;
  ctx.fill(path2d(MARK.leaf), 'evenodd');
  ctx.restore();
}
