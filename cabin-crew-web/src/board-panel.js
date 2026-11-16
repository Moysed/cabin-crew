// A Fortal Airways board in the headset: the SDK's Panel (picking, hovering, placing) drawn as the airline's
// departure board instead of text pills: navy ground, coral top stripe, the mark and a code in a header strip,
// then left-aligned rows with a pictogram and a time chip. Same look as the PC HUD (index.html), same tokens.
//   board.lines([
//     { title: 'Cruise', time: '4:21' },                         a phase head: big title, amber clock
//     { label: 'Your next steps', right: 'Time' },               a column caption over a hairline
//     { text: 'Brake the cart', icon: 'cart', chip: '5 s', tone: 'urgent' },   a row (tone: timed urgent late crit good dim me)
//     { text: 'Take L1', button: 'seat:L1', primary: true },     a button (picked like the SDK's)
//   ])
import { Panel } from './sdk/xr/panel.js';
import { C, BOARD, SANS, drawIcon, fillIcon, drawMark, fontsReady } from './brand.js';

const all = new Set();
fontsReady.then(() => { for (const b of all) { b.sig = ''; b.lines(b.items); } });

/** Fit text into a width: shorten with an ellipsis rather than squash it. */
function fit(ctx, s, max) {
  s = String(s ?? '');
  if (ctx.measureText(s).width <= max) return s;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}
/** Break text into at most n lines no wider than max (at spaces; Thai has few spaces, so it fits per line). */
function wrap(ctx, s, max, n) {
  const words = String(s ?? '').split(' ');
  const out = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && ctx.measureText(next).width > max) { out.push(cur); cur = w; } else cur = next;
  }
  out.push(cur);
  if (out.length > n) { out.length = n; out[n - 1] = fit(ctx, `${out[n - 1]} …`, max); }
  return out.map((x) => fit(ctx, x, max));
}

export class BoardPanel extends Panel {
  constructor(scene, opts = {}) {
    super(scene, opts);
    this.code = opts.code ?? '';
    all.add(this);
  }

  lines(items) {
    const sig = JSON.stringify([items, this.hovered, this.code]);
    if (sig === this.sig) return;
    this.sig = sig;
    this.items = items;
    const { ctx, canvas } = this;
    const W = canvas.width, H = canvas.height, pad = Math.round(W * 0.04);
    ctx.clearRect(0, 0, W, H);
    this.mesh.visible = items.length > 0;
    this.buttons = [];
    if (!items.length) { this.tex.needsUpdate = true; return; }
    ctx.textBaseline = 'middle';
    // (the board's ground goes in behind at the end, only as tall as what is on it)
    ctx.fillStyle = C.coral;
    ctx.fillRect(0, 0, W, Math.round(W * 0.008) + 3);
    // the header strip: mark, airline, code
    const hh = Math.round(W * 0.075), hy = 6 + hh / 2;
    drawMark(ctx, pad, hy - hh * 0.32, hh * 0.64);
    ctx.font = `800 ${Math.round(hh * 0.42)}px ${BOARD}`;
    ctx.fillStyle = C.ink;
    ctx.textAlign = 'left';
    ctx.letterSpacing = '4px';
    ctx.fillText('FORTAL AIRWAYS', pad + hh * 0.8, hy);
    ctx.letterSpacing = '0px';
    ctx.textAlign = 'right';
    ctx.fillStyle = C.dim;
    ctx.font = `700 ${Math.round(hh * 0.4)}px ${SANS}`;
    ctx.fillText(this.code, W - pad, hy);
    ctx.fillStyle = C.rule;
    ctx.fillRect(0, 6 + hh, W, 2);
    let y = 6 + hh + Math.round(W * 0.025);

    for (const it of items) {
      if (y > H - 20) break;
      const size = it.size ?? 26;
      if (it.title != null) { // the phase head
        const big = Math.round(size * 1.35);
        ctx.font = `800 ${big}px ${BOARD}`;
        ctx.textAlign = 'right';
        ctx.fillStyle = C.amber;
        const tw = it.time ? ctx.measureText(it.time).width : 0;
        if (it.time) ctx.fillText(it.time, W - pad, y + big * 0.55);
        ctx.textAlign = 'left';
        ctx.fillStyle = it.color ?? C.ink;
        ctx.fillText(fit(ctx, it.title, W - pad * 2 - tw - 20), pad, y + big * 0.55);
        y += big * 1.25;
        continue;
      }
      if (it.label != null) { // a column caption
        y += size * 0.35;
        ctx.font = `700 ${Math.round(size * 0.68)}px ${SANS}`; // (codes in a caption: L1 must never read LI)
        ctx.letterSpacing = /[฀-๿]/.test(it.label) ? '0px' : '3px'; // (Thai is never tracked)
        ctx.fillStyle = it.color ?? C.dim;
        ctx.textAlign = 'left';
        ctx.fillText(fit(ctx, String(it.label).toUpperCase(), W * 0.7), pad, y + size * 0.4);
        if (it.right) { ctx.textAlign = 'right'; ctx.fillText(String(it.right).toUpperCase(), W - pad, y + size * 0.4); }
        ctx.letterSpacing = '0px';
        y += size * 0.9;
        ctx.fillStyle = C.rule;
        ctx.fillRect(pad, y, W - pad * 2, 2);
        y += 6;
        continue;
      }
      if (it.button) { // a button: a full-width row, cream when it is the one to press, lit when pointed at
        const h = Math.round(size * 1.9), x0 = pad, w = W - pad * 2, y0 = y + 4, on = this.hovered === it.button;
        ctx.beginPath(); ctx.roundRect(x0, y0, w, h, 4);
        ctx.fillStyle = it.primary ? (on ? '#fffaf0' : C.ink) : on ? C.rowHi : C.row;
        ctx.fill();
        if (!it.primary || on) { ctx.lineWidth = on ? 4 : 2; ctx.strokeStyle = on ? (it.primary ? C.amberInk : C.ink) : 'rgba(243, 234, 215, 0.35)'; ctx.stroke(); }
        const ink = it.primary ? C.board : C.ink;
        let tx = x0 + size * 0.7;
        if (it.key != null) {
          ctx.lineWidth = 2; ctx.strokeStyle = ink;
          ctx.strokeRect(tx - size * 0.2, y0 + h * 0.2, h * 0.6, h * 0.6);
          ctx.font = `800 ${Math.round(size * 0.9)}px ${BOARD}`;
          ctx.fillStyle = ink; ctx.textAlign = 'center';
          ctx.fillText(String(it.key), tx - size * 0.2 + h * 0.3, y0 + h / 2 + 1);
          tx += h * 0.6 + size * 0.2;
        } else if (it.icon) { drawIcon(ctx, it.icon, tx - size * 0.2, y0 + (h - size) / 2, size, ink); tx += size * 1.1; }
        ctx.font = `700 ${size}px ${SANS}`;
        ctx.fillStyle = ink; ctx.textAlign = 'left';
        ctx.fillText(fit(ctx, it.text, x0 + w - tx - size * 0.6), tx, y0 + h / 2 + 1);
        this.buttons.push({ id: it.button, x0, y0, x1: x0 + w, y1: y0 + h });
        y += h + 10;
        continue;
      }
      // a row: [pictogram] text ......... [chip]
      const tone = it.tone ?? '';
      ctx.font = `600 ${size}px ${SANS}`;
      const iconW = it.icon ? size * 1.25 : 0;
      ctx.font = `800 ${Math.round(size * 0.95)}px ${BOARD}`;
      const chipW = it.chip ? ctx.measureText(it.chip).width + size * 0.7 : 0;
      ctx.font = `${it.weight ?? 600} ${size}px ${SANS}`;
      const rows = wrap(ctx, it.text, W - pad * 2 - iconW - chipW - 24, it.lines ?? 1);
      const rh = Math.round(size * 1.55) + (rows.length - 1) * Math.round(size * 1.25);
      if (tone === 'urgent' || tone === 'crit' || tone === 'me') {
        ctx.fillStyle = tone === 'urgent' ? C.amber : tone === 'crit' ? C.redGround : C.row;
        ctx.beginPath(); ctx.roundRect(pad - 10, y, W - pad * 2 + 20, rh, 4); ctx.fill();
      }
      const ink = tone === 'urgent' ? C.amberInk : tone === 'crit' ? '#fff1ee' : tone === 'dim' ? C.dim : (it.color ?? C.ink);
      const iconInk = tone === 'urgent' ? C.amberInk : tone === 'timed' ? C.amber : tone === 'late' || tone === 'crit' ? C.red : tone === 'good' ? C.green : C.dim;
      if (it.icon) (it.fill ? fillIcon : drawIcon)(ctx, it.icon, pad, y + (Math.round(size * 1.55) - size) / 2, size, iconInk);
      ctx.fillStyle = ink; ctx.textAlign = 'left';
      rows.forEach((r, i) => ctx.fillText(r, pad + iconW, y + Math.round(size * 1.55) / 2 + i * Math.round(size * 1.25)));
      if (it.chip) {
        const cx1 = W - pad, ch = size * 1.15, cy = y + (Math.round(size * 1.55) - ch) / 2;
        ctx.fillStyle = tone === 'late' ? C.red : tone === 'urgent' ? C.amberInk : C.amber;
        ctx.beginPath(); ctx.roundRect(cx1 - chipW, cy, chipW, ch, 3); ctx.fill();
        ctx.font = `800 ${Math.round(size * 0.95)}px ${BOARD}`;
        ctx.fillStyle = tone === 'late' ? '#1c0503' : tone === 'urgent' ? C.amber : C.amberInk;
        ctx.textAlign = 'center';
        ctx.fillText(it.chip, cx1 - chipW / 2, cy + ch / 2 + 1);
      }
      y += rh;
      if (it.rule !== false && tone !== 'urgent' && tone !== 'crit' && tone !== 'me') { ctx.fillStyle = C.rule; ctx.fillRect(pad, y, W - pad * 2, 1); }
      y += 4;
    }
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = C.board;
    ctx.beginPath(); ctx.roundRect(0, 0, W, Math.min(H, y + pad * 0.8), 8); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    this.tex.needsUpdate = true;
  }

  dispose() { all.delete(this); super.dispose(); }
}
