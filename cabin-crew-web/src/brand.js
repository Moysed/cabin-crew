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
  coral: '#e8674a', // the brand stripe and mark only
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

// The airline's mark: a tail fin in coral with a cream cap. Filled, not stroked.
export const MARK = { fin: 'M4 21 9.5 3H16l-4.4 11H19l-2.2 7z', cap: 'M9.5 3H16l-1.3 3.3H8.5z' };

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
export const svgMark = (cls = 'mark') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${MARK.fin}" fill="${C.coral}"/><path d="${MARK.cap}" fill="${C.ink}"/></svg>`;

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
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = C.coral;
  ctx.fill(path2d(MARK.fin));
  ctx.fillStyle = C.ink;
  ctx.fill(path2d(MARK.cap));
  ctx.restore();
}
