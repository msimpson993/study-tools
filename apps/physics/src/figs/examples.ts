/** The four Example-node drawings (figures.yaml ex-ball, ex-osc, ex-gas, ex-cap; one 'scene' panel each). Numbers from ../model. */
import { col, figureOf } from '@study/core';
import { ball, spring, gas, cap, BALL, SPRING, GAS, CAP } from '../model';
import { type G, clear, arrowPx, disc, line, tag, springPx, fmt } from './draw';

const B = ball(), SP = spring(), GS = gas(), CP = cap();
const scene = (title: string, draw: (g: G, w: number, h: number) => void) => figureOf(() => [{ id: 'scene', title, x: '', y: '', height: 230, draw: (g, w, h) => { clear(g, w, h); draw(g, w, h); } }]);

export const exBall = scene('The thrown ball', (g, w, h) => {
  const L = 34, R = w - 20, base = h - 34, sx = (R - L) / 42, sy = Math.min(sx * 1.6, (base - 30) / 11.5);
  line(g, [[L - 10, base], [R + 6, base]], col.strong(), 2);
  const P = (t: number) => { const p = B.pos(t); return [L + p.x * sx, base - p.y * sy] as [number, number]; };
  for (let t = 0; t <= B.tFlight + 1e-9; t += 0.25) { const [x, y] = P(t); disc(g, x, y, 3.4, col.a()); }
  const [lx] = P(B.tFlight); disc(g, lx, base, 3.4, col.a());
  const [tx, ty] = P(B.tTop); line(g, [[tx, ty], [tx, base]], col.muted(), 1, [3, 3]); tag(g, `${fmt(B.peak, 1)} m`, tx + 6, (ty + base) / 2, col.text(), 'left', 11);
  tag(g, `${fmt(B.range, 1)} m`, (L + lx) / 2, base + 14, col.text(), 'center', 11); line(g, [[L, base + 5], [lx, base + 5]], col.muted(), 1);
  const k = 2.2; arrowPx(g, L, base, L + B.vx * k, base - B.vy * k, col.c(), 2.2); arrowPx(g, L, base, L + B.vx * k, base, col.c(), 1.4, [4, 3]); arrowPx(g, L, base, L, base - B.vy * k, col.c(), 1.4, [4, 3]);
  tag(g, `${BALL.v0} m/s`, L + B.vx * k + 4, base - B.vy * k - 4, col.c(), 'left', 11);
  tag(g, `${fmt(B.vx, 1)} m/s`, L + B.vx * k / 2, base + 14, col.c(), 'center', 10); tag(g, `${fmt(B.vy, 1)} m/s`, L - 4, base - B.vy * k / 2, col.c(), 'right', 10);
  g.strokeStyle = col.e(); g.lineWidth = 1.2; g.beginPath(); g.arc(L, base, 14, -Math.PI / 4, 0); g.stroke(); tag(g, '45°', L + 17, base - 6, col.e(), 'left', 10);
  arrowPx(g, R - 30, 22, R - 30, 52, col.b(), 2); tag(g, '9.81 m/s²', R - 36, 37, col.b(), 'right', 10); tag(g, 'no air', R - 4, 12, col.muted(), 'right', 10);
});

export const exOsc = scene('The mass on a spring', (g, w, h) => {
  const rows = [{ x: 0, lab: 'relaxed (x = 0)' }, { x: SPRING.A, lab: `pulled out ${fmt(SPRING.A, 2)} m` }, { x: SPRING.A, lab: 'released' }];
  const rw = w * 0.66, rh = (h - 12) / 3, wall = 14, s = (rw - 80) * 2.4;
  rows.forEach((r, i) => {
    const y = 8 + rh * (i + 0.62), bx = wall + 60 + r.x * s;
    line(g, [[wall, y - rh * 0.42], [wall, y + 14]], col.strong(), 3); line(g, [[wall, y + 14], [rw, y + 14]], col.strong(), 1.5);
    springPx(g, wall, bx, y, 5, col.muted(), 7); g.fillStyle = col.a(); g.fillRect(bx, y - 12, 26, 26);
    tag(g, r.lab, wall + 4, y - rh * 0.46, col.text(), 'left', 10);
    if (i === 1) { arrowPx(g, bx + 13, y, bx - 22, y, col.b(), 2.2); tag(g, `${fmt(SP.Fmax, 1)} N`, bx + 30, y, col.b(), 'left', 10); }
    if (i === 2) arrowPx(g, bx + 13, y - 20, bx - 30, y - 20, col.c(), 1.4, [4, 3]);
  });
  tag(g, `${SPRING.m.toFixed(2)} kg, ${SPRING.k} N/m`, wall + 4, h - 4, col.muted(), 'left', 10);
  const px = w * 0.84, py = 18, len = h * 0.55, a = 0.25, bx = px + len * Math.sin(a), by = py + len * Math.cos(a);
  line(g, [[px - 18, py], [px + 18, py]], col.strong(), 2.5); line(g, [[px, py], [bx, by]], col.muted(), 1.4); disc(g, bx, by, 8, col.a());
  arrowPx(g, bx, by, bx - 18 * Math.cos(a), by + 18 * Math.sin(a), col.b(), 2); tag(g, 'cousin', px, by + 24, col.text(), 'center', 10); tag(g, `L = ${SPRING.L_pend.toFixed(1)} m`, px, by + 38, col.muted(), 'center', 9);
});

export const exGas = scene('The gas in a piston', (g, w, h) => {
  g.fillStyle = col.a(); g.globalAlpha = 0.1; g.fillRect(6, h * 0.25, w - 12, h * 0.75 - 6); g.globalAlpha = 1; tag(g, `bath, ${GAS.T} K`, 10, h * 0.25 + 10, col.muted(), 'left', 10);
  const frame = (x0: number, cw: number, frac: number, lab: string, seed: number) => {
    const bot = h - 18, full = h * 0.62, top = bot - full * frac;
    line(g, [[x0, h * 0.1], [x0, bot], [x0 + cw, bot], [x0 + cw, h * 0.1]], col.strong(), 2.4);
    g.fillStyle = col.muted(); g.fillRect(x0 + 2, top - 8, cw - 4, 8); line(g, [[x0 + cw / 2, top - 8], [x0 + cw / 2, 4]], col.muted(), 3);
    let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const n = 16; for (let i = 0; i < n; i++) { const x = x0 + 6 + rnd() * (cw - 12), y = top + 6 + rnd() * (bot - top - 12), a = rnd() * 6.283; disc(g, x, y, 2.2, col.a()); arrowPx(g, x, y, x + 8 * Math.cos(a), y + 8 * Math.sin(a), col.a(), 1); }
    tag(g, lab, x0 + cw / 2, bot + 10, col.text(), 'center', 10);
    const gx = x0 + cw + 12, gy = top + 10, P = GS.P(GAS.V * frac) / 1000; disc(g, gx, gy, 9, 'transparent', col.text()); const ang = -Math.PI * 0.9 + (P / 250) * Math.PI * 0.8; line(g, [[gx, gy], [gx + 7 * Math.cos(ang), gy + 7 * Math.sin(ang)]], col.b(), 1.6);
    tag(g, `${fmt(P, 1)} kPa`, gx + 12, gy, col.b(), 'left', 9);
  };
  const cw = w * 0.2; frame(w * 0.1, cw, 1, '1.0 L', 11); frame(w * 0.55, cw, 0.5, '0.50 L', 23);
  arrowPx(g, w * 0.55 + cw / 2 - 24, 8, w * 0.55 + cw / 2 - 24, h * 0.3, col.c(), 2); tag(g, 'work in', w * 0.55 + cw / 2 - 28, 14, col.c(), 'right', 10);
  arrowPx(g, w * 0.55 + cw + 4, h - 30, w - 8, h - 30, col.bad(), 2); tag(g, 'heat out', w - 8, h - 42, col.bad(), 'right', 10);
});

export const exCap = scene('The charged capacitor', (g, w, h) => {
  const L = w * 0.18, R = w * 0.72, top = h * 0.28, bot = h * 0.66;
  g.fillStyle = col.bad(); g.fillRect(L, top - 8, R - L, 8); g.fillStyle = col.a(); g.fillRect(L, bot, R - L, 8);
  for (let i = 0; i < 9; i++) { const x = L + ((R - L) * (i + 0.5)) / 9; tag(g, '+', x, top - 16, col.bad(), 'center', 12); tag(g, '−', x, bot + 18, col.a(), 'center', 12); arrowPx(g, x, top + 4, x, bot - 4, col.muted(), 1.2); }
  arrowPx(g, R + 22, (top + bot) / 2, R + 22, top + 2, col.text(), 1.2); arrowPx(g, R + 22, (top + bot) / 2, R + 22, bot - 2, col.text(), 1.2);
  tag(g, '1.0 mm (exaggerated)', R + 30, (top + bot) / 2, col.text(), 'left', 10);
  tag(g, `${CAP.V} V across the plates`, (L + R) / 2, 12, col.text(), 'center', 11);
  tag(g, `plates ${Math.round(Math.sqrt(CAP.A) * 100)} cm square`, (L + R) / 2, h - 10, col.muted(), 'center', 10);
  void CP;
});
