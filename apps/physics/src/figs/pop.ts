/** Box pop-up figures (one renderer per box; params.panel picks the panel). Every number drawn comes from ../model. */
import { col, rangeFrame, graphAxes, curve, type QuizFigureDef, type QuizFigureRegistry, type V2 } from '@study/core';
import { ball, grav, spring, gas, cap, limits, BALL, SPRING, CAP, GAS } from '../model';
import { type G, clear, arrowPx, disc, line, note, tag, springPx, bars, fmt } from './draw';

type P = Record<string, unknown>;
const panel = (p: P) => String(p.panel ?? 'a');
const mini = (draw: QuizFigureDef['draw'], aspect = 1.6, maxWidth = 380): QuizFigureDef => ({ aspect, maxWidth, draw });
const B = ball(), GR = grav(), SP = spring(), GS = gas(), CP = cap(), LM = limits();
const lin = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
const frame = (g: G, w: number, h: number, xr: V2, yr: V2, xl: string, yl: string, L = 44, R = 10, T = 10, Bt = 30) => { const F = rangeFrame(w, h, xr, yr, L, R, T, Bt); graphAxes(g, F, xr, yr, xl, yl); return F; };

/** the ball's arc in a frame (metres): strobe dots every 0.25 s and the landing point */
function arc(g: G, w: number, h: number, opts: { vel?: boolean; acc?: boolean; spin?: boolean } = {}) {
  const F = frame(g, w, h, [0, 44], [0, 13], 'distance (m)', 'height (m)');
  const ts = lin(0, B.tFlight, 120), xs = ts.map((t) => B.pos(t).x), ys = ts.map((t) => B.pos(t).y);
  curve(g, F, xs, ys, col.muted(), 1.2, [4, 3]);
  const sx = F.sx, sy = F.sy, k = 0.32; // velocity arrow: 0.32 s of travel at the picture's scale
  for (let t = 0, i = 0; t <= B.tFlight + 1e-9; t += 0.25, i++) {
    const p = B.pos(t), X = F.X(p.x), Y = F.Y(p.y), vy = B.vy - 9.81 * t;
    if (opts.spin) { disc(g, X, Y, 6.5, col.a()); const a = i * 1.3; disc(g, X + 4 * Math.cos(a), Y + 4 * Math.sin(a), 2.4, '#000'); }
    else disc(g, X, Y, 3.2, col.a());
    if (opts.vel) arrowPx(g, X, Y, X + B.vx * k * sx, Y - vy * k * sy, col.c(), 1.4);
    if (opts.acc && i % 3 === 1) arrowPx(g, X, Y, X, Y + 22, col.b(), 1.8);
  }
  const L = B.pos(B.tFlight); disc(g, F.X(L.x), F.Y(0), 3.2, col.a());
  return F;
}

export const popFigures: QuizFigureRegistry = {
  'pop-kin': mini((g, w, h, p) => {
    clear(g, w, h);
    if (panel(p) === 'a') {
      const F = arc(g, w, h, { vel: true });
      note(g, `peak ${fmt(B.peak, 1)} m`, F.X(B.vx * B.tTop), F.Y(B.peak) - 12, col.text(), 'center', 10);
      note(g, `${fmt(B.range, 1)} m`, F.X(B.range) - 4, F.Y(0) - 12, col.text(), 'right', 10);
      g.strokeStyle = col.e(); g.lineWidth = 1.2; g.beginPath(); g.arc(F.X(0), F.Y(0), 22, -Math.PI / 4, 0); g.stroke();
      note(g, `${BALL.deg}°`, F.X(0) + 26, F.Y(0) - 8, col.e(), 'left', 10);
      return;
    }
    const half = h / 2, xr: V2 = [0, 3];
    g.save(); const F1 = rangeFrame(w, half, xr, [0, 16], 44, 10, 8, 18); graphAxes(g, F1, xr, [0, 16], '', 'vₓ (m/s)');
    tag(g, '1.5', F1.X(1.5), F1.box.b + 9, col.muted(), 'center', 10);
    curve(g, F1, [0, B.tFlight], [B.vx, B.vx], col.c(), 2.2); note(g, `${fmt(B.vx, 1)} m/s, steady`, F1.X(1.5), F1.Y(B.vx) - 10, col.c(), 'center', 10); g.restore();
    g.save(); g.translate(0, half); const F2 = rangeFrame(w, half, xr, [-16, 16], 44, 10, 6, 28); graphAxes(g, F2, xr, [-16, 16], 'time (s)', 'v_y (m/s)');
    curve(g, F2, [0, B.tFlight], [B.vy, -B.vy], col.b(), 2.2); curve(g, F2, [0, 3], [0, 0], col.muted(), 1, [3, 3]);
    disc(g, F2.X(B.tTop), F2.Y(0), 3.5, col.b()); note(g, `zero at the top, ${fmt(B.tTop, 2)} s`, F2.X(B.tTop) + 8, F2.Y(0) - 22, col.b(), 'left', 10); g.restore();
  }, 1.5),

  'pop-newton': mini((g, w, h, p) => {
    clear(g, w, h);
    if (panel(p) === 'a') {
      const cx = w * 0.42, cy = h * 0.4; disc(g, cx, cy, 14, col.a());
      arrowPx(g, cx, cy, cx, cy + h * 0.42, col.b(), 3); tag(g, `mg = ${fmt(B.weight, 2)} N`, cx + 10, cy + h * 0.34, col.b(), 'left', 12);
      arrowPx(g, cx, cy, cx + w * 0.3, cy - h * 0.12, col.c(), 2, [5, 4]); tag(g, 'velocity, not a force', cx + w * 0.3, cy - h * 0.22, col.c(), 'center', 11);
      tag(g, 'the only force: weight', w * 0.04, h * 0.08, col.muted(), 'left', 11);
      return;
    }
    const F = arc(g, w, h, { vel: true, acc: true });
    note(g, 'a = 9.81 m/s² down, everywhere', F.X(22), F.Y(2.2), col.b(), 'center', 10);
  }, 1.5),

  'pop-energy': mini((g, w, h) => {
    clear(g, w, h);
    const m = BALL.m, pts = [{ name: 'launch', hgt: 0 }, { name: 'halfway up', hgt: B.peak / 2 }, { name: 'top', hgt: B.peak }];
    const gw = (w - 30) / 3, narrowE = w < 330;
    pts.forEach((q, i) => {
      const U = m * 9.81 * q.hgt, Kk = B.K0 - U, x0 = 18 + i * gw;
      bars(g, x0, h - 34, 26, gw - 22, [
        { v: Kk, label: 'K', color: col.a(), value: `${fmt(Kk, 1)} J` }, { v: U, label: 'U', color: col.b(), dy: narrowE && Math.abs(Kk - U) < 0.05 ? 9 : 0, value: `${fmt(U, 1)} J` }, { v: B.K0, label: 'total', color: col.c(), value: `${fmt(B.K0, 0)} J` },
      ], B.K0 * 1.05, 5, narrowE ? 8 : 10);
      // at 320 px shorter group labels and smaller value text keep neighbours apart (PHYS-40)
      const short = ['launch', 'half', 'top'][i];
      tag(g, narrowE ? `${short} (h = ${fmt(q.hgt, 1)} m)` : `${q.name} (h = ${fmt(q.hgt, 1)} m)`, x0 + (gw - 22) / 2, h - 10, col.text(), 'center', narrowE ? 8.5 : 10);
    });
  }, 1.9, 440),

  'pop-mom': mini((g, w, h, p) => {
    clear(g, w, h);
    const half = (w - 24) / 2;
    if (panel(p) === 'a') {
      bars(g, 14, h - 40, 30, half - 10, [{ v: B.p, label: 'ball', color: col.a(), value: `${fmt(B.p, 2)}` }, { v: 0, label: 'skater', color: col.b(), value: '0' }], B.p * 1.15);
      bars(g, 24 + half, h - 40, 30, half - 10, [{ v: B.p, label: 'together', color: col.c(), value: `${fmt(B.p, 2)}` }], B.p * 1.15);
      tag(g, 'before', 14 + (half - 10) / 2, h - 14, col.text(), 'center', 11); tag(g, 'after', 24 + half + (half - 10) / 2, h - 14, col.text(), 'center', 11);
      tag(g, 'momentum (kg·m/s)', 14, 12, col.muted(), 'left', 10);
      return;
    }
    bars(g, 24, h - 40, 30, w - 48, [{ v: B.Ktop, label: 'before', color: col.a(), value: `${fmt(B.Ktop, 0)} J` }, { v: B.KAfter, label: 'after', color: col.c(), value: `${fmt(B.KAfter, 3)} J` }], B.Ktop * 1.15, 40);
    tag(g, 'kinetic energy', 24, 12, col.muted(), 'left', 10);
  }, 1.3, 300),

  'pop-rot': mini((g, w, h, p) => {
    clear(g, w, h);
    if (panel(p) === 'a') { const F = arc(g, w, h, { spin: true }); note(g, 'same arc as without spin', F.X(22), F.Y(3), col.muted(), 'center', 10); return; }
    bars(g, 24, h - 40, 30, w - 48, [{ v: B.K0, label: 'centre moving', color: col.a(), value: `${fmt(B.K0, 0)} J` }, { v: B.Krot, label: 'spin', color: col.b(), value: `${fmt(B.Krot, 2)} J` }], B.K0 * 1.15, 40);
    tag(g, `kinetic energy at launch, ${BALL.spin_rps} turns/s`, 4, 12, col.muted(), 'left', 10);
  }, 1.5),

  'pop-grav': mini((g, w, h, p) => {
    clear(g, w, h);
    if (panel(p) === 'a') {
      // Newton's cannon: launches from a mountaintop (height exaggerated) at fractions of the circular speed, inverse-square gravity
      // colour key sits below the drawing, clear of the orbit curves (PHYS-38)
      const keyH = 4 * 14 + 6, R = Math.min(w * 0.8, h - keyH) * 0.26, cx = w * 0.5, cy = 14 + (h - keyH - 14) * 0.5, h0 = 1.3;
      g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fillStyle = col.grid(); g.fill(); g.strokeStyle = col.strong(); g.stroke();
      line(g, [[cx - 8, cy - R + 2], [cx, cy - R * h0], [cx + 8, cy - R + 2]], col.muted(), 2);
      const speeds = [0.6, 0.85, 0.975, 1].map((s) => s / Math.sqrt(h0)), cols = [col.a(), col.e(), col.d(), col.c()];
      speeds.forEach((s, i) => {
        let x = 0, y = h0, vx = s, vy = 0; const pts: [number, number][] = [[cx, cy - R * y]], dt = 0.004;
        for (let k = 0; k < 4000; k++) { const r = Math.hypot(x, y), a = -1 / (r * r * r); vx += a * x * dt; vy += a * y * dt; x += vx * dt; y += vy * dt; pts.push([cx + R * x, cy - R * y]); if (Math.hypot(x, y) < 1 || (i === 3 && k > 50 && Math.abs(x) < 0.01 && y > 0)) break; }
        line(g, pts, cols[i], 2);
      });
      const key: [string, string][] = [['short throw: lands', cols[0]], ['longer throw: lands farther', cols[1]], ['faster: misses, loops round', cols[2]], ['circle: all the way round', cols[3]]];
      g.font = '9px system-ui, sans-serif'; const kw = Math.max(...key.map(([t]) => g.measureText(t).width)) + 20, kx = (w - kw) / 2;
      key.forEach(([t, c], k) => { const y = h - keyH + 8 + k * 14; line(g, [[kx, y], [kx + 12, y]], c, 2.4); tag(g, t, kx + 16, y, c, 'left', 9); });
      tag(g, 'Earth (mountain exaggerated)', 6, 12, col.muted(), 'left', 10);
      return;
    }
    const ey = h * 0.58, ex = w * 0.14, R = h * 0.2; disc(g, ex, ey, R, col.grid(), col.strong());
    disc(g, ex, ey - R - 5, 4, col.bad()); arrowPx(g, ex, ey - R - 2, ex, ey - R + 18, col.b(), 2);
    tag(g, `falling object: g = ${fmt(9.81, 2)} m/s²`, 6, ey - R - 22, col.b(), 'left', 10);
    const mx = w * 0.78; disc(g, mx, ey, 9, col.muted()); tag(g, 'Moon', mx, ey + 18, col.muted(), 'center', 10);
    arrowPx(g, mx - 10, ey, mx - 34, ey, col.b(), 2); tag(g, `${fmt(GR.gMoon, 4)} m/s²`, mx - 12, ey - 14, col.b(), 'right', 10);
    arrowPx(g, mx, ey - 10, mx, ey - 44, col.c(), 2); tag(g, 'sideways', mx + 6, ey - 40, col.c(), 'left', 10);
    line(g, [[ex + R + 4, ey + R + 6], [mx, ey + R + 6]], col.muted(), 1, [4, 3]);
    tag(g, `${Math.round(GR.ratio)} Earth radii (not to scale)`, (ex + mx) / 2, ey + R + 18, col.muted(), 'center', 10);
  }, 1.5),

  'pop-osc': mini((g, w, h, p) => {
    clear(g, w, h);
    if (panel(p) === 'a') {
      const rows = [-1, 0, 1, 0, -1], rh = (h - 10) / 5, wall = 16, centre = w * 0.55, A = w * 0.2;
      rows.forEach((s, i) => {
        const y = 8 + rh * (i + 0.5), bx = centre + s * A;
        line(g, [[wall, y - rh * 0.4], [wall, y + rh * 0.4]], col.strong(), 3);
        springPx(g, wall, bx - 10, y, Math.min(5, rh * 0.25), col.muted(), 7);
        g.fillStyle = col.a(); g.fillRect(bx - 10, y - rh * 0.3, 20, rh * 0.6);
        if (s !== 0) arrowPx(g, bx, y, bx - s * A * 0.75, y, col.b(), 2.2);
      });
      line(g, [[centre, 4], [centre, h - 4]], col.muted(), 1, [3, 3]);
      tag(g, 'rest', centre + 4, h - 6, col.muted(), 'left', 9);
      return;
    }
    const top = h * 0.58, xr: V2 = [0, 2 * SP.T];
    g.save(); const F = rangeFrame(w, top, xr, [-0.12, 0.12], 44, 10, 8, 34); graphAxes(g, F, xr, [-0.12, 0.12], 'time (s)', 'x (m)');
    const ts = lin(0, 2 * SP.T, 200); curve(g, F, ts, ts.map(SP.x), col.a(), 2); g.restore();
    const n = 5, bw = (w - 60) / n;
    for (let i = 0; i < n; i++) {
      const t = (i * SP.T) / 4, x = SP.x(t), U = 10 * x * x, Kk = SP.E - U, x0 = 50 + i * bw;
      bars(g, x0, h - 16, top + 18, bw - 14, [{ v: U, label: 'U', color: col.b() }, { v: Kk, label: 'K', color: col.c() }], SP.E * 1.05, 3);
    }
    tag(g, `total ${fmt(SP.E, 2)} J`, 4, top + 22, col.muted(), 'left', 9);
  }, 1.5),

  'pop-wave': mini((g, w, h, p) => {
    clear(g, w, h);
    const N = 22, x0 = 14, dx = (w - 28) / (N - 1);
    const pulse = (x: number, c: number, s = 1) => s * Math.exp(-(((x - c) / 2.2) ** 2));
    const row = (y: number, amp: number, f: (i: number) => number, hi = -1) => {
      const pts: [number, number][] = []; for (let i = 0; i < N; i++) pts.push([x0 + i * dx, y - amp * f(i)]);
      line(g, pts, col.muted(), 1.2); pts.forEach(([X, Y], i) => disc(g, X, Y, i === hi ? 4.5 : 3, i === hi ? col.b() : col.a()));
    };
    const rh = h / 3, amp = rh * 0.32;
    if (panel(p) === 'a') {
      [4, 10, 16].forEach((c, k) => row(rh * (k + 0.62), amp, (i) => pulse(i, c), 10));
      tag(g, 'later ↓', w - 6, 10, col.muted(), 'right', 9);
      arrowPx(g, w * 0.3, rh * 2.95, w * 0.7, rh * 2.95, col.c(), 1.6);
      return;
    }
    const sets = [[5, 16], [10.5, 10.5], [16, 5]];
    sets.forEach(([a, b], k) => row(rh * (k + 0.62), amp * 0.6, (i) => pulse(i, a) + pulse(i, b)));
    tag(g, 'meeting: heights add', w - 6, rh * 2.15, col.muted(), 'right', 9);
  }, 1.5),

  'pop-therm': mini((g, w, h, p) => {
    clear(g, w, h);
    if (panel(p) === 'a') {
      const F = frame(g, w, h, [0.4, 1.1], [0, 230], 'volume (L)', 'pressure (kPa)');
      const vs = lin(0.5, 1.0, 60), ps = vs.map((v) => GS.P(v * 1e-3) / 1000);
      g.beginPath(); g.moveTo(F.X(0.5), F.Y(0)); vs.forEach((v, i) => g.lineTo(F.X(v), F.Y(ps[i]))); g.lineTo(F.X(1.0), F.Y(0)); g.closePath(); g.fillStyle = col.b(); g.globalAlpha = 0.25; g.fill(); g.globalAlpha = 1;
      curve(g, F, vs, ps, col.a(), 2.2);
      note(g, `work done on it: ${fmt(GS.W, 0)} J`, F.X(0.75), F.Y(55), col.b(), 'center', 10);
      note(g, `${fmt(GS.P2 / 1000, 1)} kPa`, F.X(0.5) + 6, F.Y(GS.P2 / 1000) - 8, col.text(), 'left', 10);
      return;
    }
    const cx = w * 0.3, cw = w * 0.4, top = h * 0.3, bot = h - 10;
    line(g, [[cx, top - 14], [cx, bot], [cx + cw, bot], [cx + cw, top - 14]], col.strong(), 2.5);
    g.fillStyle = col.muted(); g.fillRect(cx + 2, top - 6, cw - 4, 8); line(g, [[cx + cw / 2, top - 6], [cx + cw / 2, 6]], col.muted(), 3);
    let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 26; i++) { const x = cx + 8 + rnd() * (cw - 16), y = top + 10 + rnd() * (bot - top - 18), a = rnd() * Math.PI * 2; disc(g, x, y, 2.4, col.a()); arrowPx(g, x, y, x + 11 * Math.cos(a), y + 11 * Math.sin(a), col.a(), 1); }
    tag(g, `${GAS.T} K: about ${Math.round(GS.vrms / 10) * 10} m/s`, cx + cw + 8, top + 20, col.text(), 'left', 10);
    tag(g, 'hits push the piston', cx + cw + 8, top + 38, col.muted(), 'left', 10);
  }, 1.5),

  'pop-estat': mini((g, w, h, p) => {
    clear(g, w, h);
    if (panel(p) === 'a') {
      const q = [{ x: w * 0.33, y: h / 2, s: 1 }, { x: w * 0.67, y: h / 2, s: -1 }];
      for (let gy = 12; gy < h; gy += 20) for (let gx = 12; gx < w; gx += 20) {
        let ex = 0, ey = 0, near = false;
        for (const c of q) { const dx = gx - c.x, dy = gy - c.y, r2 = dx * dx + dy * dy; if (r2 < 220) near = true; const r3 = Math.pow(r2, 1.5); ex += (c.s * dx) / r3; ey += (c.s * dy) / r3; }
        if (near) continue; const m = Math.hypot(ex, ey), L = Math.max(5, Math.min(12, 4 + 4000 * m));
        arrowPx(g, gx - (L * ex) / m / 2, gy - (L * ey) / m / 2, gx + (L * ex) / m / 2, gy + (L * ey) / m / 2, col.text(), 1.2);
      }
      disc(g, q[0].x, q[0].y, 9, col.bad()); tag(g, '+', q[0].x, q[0].y, '#000', 'center', 13);
      disc(g, q[1].x, q[1].y, 9, col.a()); tag(g, '−', q[1].x, q[1].y, '#000', 'center', 13);
      return;
    }
    const L = w * 0.08, Rt = w * 0.5, top = 18, bot = h - 30;
    g.fillStyle = col.bad(); g.fillRect(L, top, 8, bot - top); g.fillStyle = col.a(); g.fillRect(Rt - 8, top, 8, bot - top);
    for (let y = top + 14; y < bot - 6; y += 18) arrowPx(g, L + 12, y, Rt - 12, y, col.muted(), 1.2);
    tag(g, `+${CAP.V} V`, L + 4, bot + 12, col.bad(), 'center', 10); tag(g, '0 V', Rt - 4, bot + 12, col.a(), 'center', 10);
    tag(g, '1.0 mm (drawn wide)', (L + Rt) / 2, top - 8, col.muted(), 'center', 10);
    g.save(); g.translate(Rt + 14, 0); const F = frame(g, w - Rt - 14, h, [0, 1], [0, 110], 'gap (mm)', 'V'); curve(g, F, [0, 1], [CAP.V, 0], col.c(), 2.2); g.restore();
  }, 1.6),

  'pop-circ': mini((g, w, h, p) => {
    clear(g, w, h);
    if (panel(p) === 'a') {
      const l = w * 0.2, r = w * 0.8, t = h * 0.22, b = h * 0.8, my = (t + b) / 2;
      line(g, [[l, my - 8], [l, t], [r, t], [r, b], [l, b], [l, my + 8]], col.text(), 1.8);
      line(g, [[l - 14, my - 8], [l + 14, my - 8]], col.text(), 3); line(g, [[l - 14, my + 8], [l + 14, my + 8]], col.text(), 3);
      tag(g, `C, ${CAP.V} V`, l - 20, my, col.text(), 'right', 11);
      g.clearRect(r - 7, my - 22, 14, 44); g.strokeStyle = col.b(); g.lineWidth = 2; g.strokeRect(r - 7, my - 22, 14, 44);
      tag(g, `R = ${CAP.R / 1000} kΩ`, r + 12, my, col.b(), 'left', 11);
      const sx = w / 2; g.clearRect(sx - 14, t - 3, 28, 6); line(g, [[sx - 14, t], [sx + 10, t - 10]], col.text(), 1.8); disc(g, sx - 14, t, 2.5, col.text()); disc(g, sx + 14, t, 2.5, col.text());
      tag(g, 'switch', sx, t - 18, col.muted(), 'center', 10);
      arrowPx(g, w * 0.32, b + 10, w * 0.46, b + 10, col.c(), 1.8); arrowPx(g, r + 10, t + 40, r + 10, t + 16, col.c(), 1.8); tag(g, 'current', w * 0.39, b + 22, col.c(), 'center', 10);
      return;
    }
    const tus = CP.tau * 1e6, xr: V2 = [0, 5 * tus], F = frame(g, w, h, xr, [0, 110], 'time (µs)', 'V (volts)', 44, 40);
    const ts = lin(0, 5 * tus, 120); curve(g, F, ts, ts.map((t) => CAP.V * Math.exp(-t / tus)), col.a(), 2.4);
    // current on its own right-hand axis, 0 to 11 mA
    const YI = (mA: number) => F.Y((mA / 11) * 110);
    g.save(); g.strokeStyle = col.b(); g.lineWidth = 1.4; g.setLineDash([5, 4]); g.beginPath();
    ts.forEach((t, k) => { const X = F.X(t), Y = YI(CP.I0 * 1000 * Math.exp(-t / tus)); if (k) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.stroke(); g.restore();
    const rx = F.box.r; line(g, [[rx, F.box.t], [rx, F.box.b]], col.strong(), 1);
    for (const mA of [0, 2, 4, 6, 8, 10]) { line(g, [[rx, YI(mA)], [rx + 4, YI(mA)]], col.strong(), 1); tag(g, String(mA), rx + 6, YI(mA), col.b(), 'left', 9); }
    g.save(); g.translate(w - 8, (F.box.t + F.box.b) / 2); g.rotate(-Math.PI / 2); tag(g, 'I (mA)', 0, 0, col.b(), 'center', 10); g.restore();
    disc(g, F.X(tus), F.Y(CP.Vtau), 4, col.c()); curve(g, F, [tus, tus], [0, CP.Vtau], col.c(), 1, [3, 3]);
    note(g, `τ = ${fmt(tus, 2)} µs: ${fmt(CP.Vtau, 0)} V`, F.X(tus) + 8, F.Y(CP.Vtau) - 10, col.c(), 'left', 10);
    note(g, `starts at ${CAP.V} V and ${fmt(CP.I0 * 1000, 0)} mA`, F.X(1.6 * tus), F.Y(96), col.text(), 'left', 10);
    // at 320 px the full legend runs over the right-axis ticks, so use short words there (PHYS-39)
    const narrow = w < 330, lx = F.X((narrow ? 2.9 : 2.6) * tus);
    line(g, [[lx, F.Y(70)], [lx + 18, F.Y(70)]], col.a(), 2.4); tag(g, narrow ? 'voltage' : 'voltage (left axis)', lx + 22, F.Y(70), col.a(), 'left', 9);
    g.save(); g.setLineDash([5, 4]); line(g, [[lx, F.Y(60)], [lx + 18, F.Y(60)]], col.b(), 1.6); g.restore(); tag(g, narrow ? 'current' : 'current (right axis)', lx + 22, F.Y(60), col.b(), 'left', 9);
  }, 1.6),

  'pop-mag': mini((g, w, h, p) => {
    clear(g, w, h);
    if (panel(p) === 'a') {
      const cx = w * 0.32, cy = h / 2;
      for (const r of [16, 32, 50]) { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.strokeStyle = col.d(); g.lineWidth = 1.2; g.stroke(); arrowPx(g, cx + r, cy + 2, cx + r, cy - 4, col.d(), 1.4); }
      disc(g, cx, cy, 6, col.b()); tag(g, '⊙', cx, cy, '#000', 'center', 11); tag(g, 'current out of page', cx, cy + 64, col.b(), 'center', 10);
      const qx = w * 0.7, qy = cy; disc(g, qx, qy, 5, col.bad());
      arrowPx(g, qx, qy, qx + 40, qy, col.c(), 2); tag(g, 'v', qx + 46, qy, col.c(), 'left', 11);
      arrowPx(g, qx, qy, qx, qy - 40, col.d(), 2); tag(g, 'B', qx + 6, qy - 42, col.d(), 'left', 11);
      tag(g, '⊙', qx - 14, qy + 14, col.b(), 'center', 12); tag(g, 'F: out of the page,', w - 6, qy + 34, col.b(), 'right', 10); tag(g, 'at right angles to v and B', w - 6, qy + 48, col.b(), 'right', 10);
      return;
    }
    const names = ['start', 'quarter', 'half', 'three-quarters'], gw = (w - 20) / 4;
    names.forEach((nm, i) => {
      const th = (i * Math.PI) / 2, UE = CP.U * Math.cos(th) ** 2, UB = CP.U * Math.sin(th) ** 2, x0 = 14 + i * gw;
      bars(g, x0, h - 40, w < 340 ? 36 : 24, gw - 16, [{ v: UE, label: '', color: col.a() }, { v: UB, label: '', color: col.d() }], CP.U * 1.1, 4);
      tag(g, nm, x0 + (gw - 16) / 2, h - 14, col.text(), 'center', 10);
    });
    tag(g, `sum ${fmt(CP.U * 1e6, 2)} µJ at every instant`, 14, 10, col.muted(), 'left', 10);
    const ly = w < 340 ? 24 : 10, lx = w < 340 ? 14 : w - 150;
    g.fillStyle = col.a(); g.fillRect(lx, ly - 5, 9, 9); tag(g, 'elec.', lx + 12, ly, col.a(), 'left', 9);
    g.fillStyle = col.d(); g.fillRect(lx + 46, ly - 5, 9, 9); tag(g, 'mag.', lx + 58, ly, col.d(), 'left', 9);
  }, 1.6),

  'pop-maxw': mini((g, w, h, p) => {
    clear(g, w, h);
    if (panel(p) === 'a') {
      const y0 = h / 2, n = 26, L = w - 40, amp = h * 0.34;
      line(g, [[10, y0], [w - 10, y0]], col.muted(), 1);
      for (let i = 0; i <= n; i++) { const x = 14 + (L * i) / n, s = Math.sin((2 * Math.PI * i) / (n / 2)); arrowPx(g, x, y0, x, y0 - amp * s, col.a(), 1.4); if (Math.abs(s) > 0.3) tag(g, s > 0 ? '⊙' : '⊗', x, y0 + (s > 0 ? 14 : -14), col.d(), 'center', 8 + 4 * Math.abs(s)); }
      arrowPx(g, w - 36, 12, w - 8, 12, col.c(), 2); tag(g, 'c', w - 40, 12, col.c(), 'right', 11);
      tag(g, 'E (arrows)  ·  B: ⊙ out, ⊗ into the page', 8, h - 8, col.muted(), 'left', 10);
      return;
    }
    const half = w / 2; const ts = lin(0, 2, 120);
    g.save(); const F1 = rangeFrame(half, h, [0, 2], [0, 1.15], 30, 8, 18, 28); graphAxes(g, F1, [0, 2], [0, 1.15], 'cycles', 'energy');
    curve(g, F1, ts, ts.map((t) => Math.cos(Math.PI * t) ** 2), col.a(), 2); curve(g, F1, ts, ts.map((t) => Math.sin(Math.PI * t) ** 2), col.d(), 2, [5, 3]);
    tag(g, 'LC circuit: alternate', half / 2 + 10, 8, col.text(), 'center', 10); g.restore();
    g.save(); g.translate(half, 0); const F2 = rangeFrame(half, h, [0, 2], [0, 1.15], 30, 8, 18, 28); graphAxes(g, F2, [0, 2], [0, 1.15], 'solid: electric · dashed: magnetic', '');
    curve(g, F2, ts, ts.map((t) => Math.sin(Math.PI * t) ** 2), col.a(), 2); curve(g, F2, ts, ts.map((t) => Math.sin(Math.PI * t) ** 2), col.d(), 2, [5, 3]);
    tag(g, 'travelling wave: together', half / 2 + 10, 8, col.text(), 'center', 10); g.restore();
  }, 1.8, 420),

  'pop-limits': mini((g, w, h) => {
    clear(g, w, h);
    const xr: V2 = [-11, 22], yr: V2 = [-10, 0], F = frame(g, w, h, xr, yr, 'size (log₁₀ metres): atoms → galaxies', 'speed (log₁₀ of v/c)', 44, 10, 10, 30);
    g.fillStyle = col.c(); g.globalAlpha = 0.14; g.fillRect(F.X(-8), F.Y(-1), F.X(22) - F.X(-8), F.Y(-10) - F.Y(-1)); g.globalAlpha = 1;
    g.fillStyle = col.d(); g.globalAlpha = 0.18; g.fillRect(F.X(-11), F.Y(0), F.X(-8) - F.X(-11), F.Y(-10) - F.Y(0)); g.fillStyle = col.b(); g.fillRect(F.X(-8), F.Y(0), F.X(22) - F.X(-8), F.Y(-1) - F.Y(0)); g.globalAlpha = 1;
    tag(g, 'quantum', F.X(-9.5), F.Y(-5), col.d(), 'center', 10); tag(g, 'relativity', F.X(7), F.Y(-0.5), col.b(), 'center', 10); tag(g, 'classical', F.X(12), F.Y(-6), col.c(), 'center', 11);
    const marks = [{ s: 'ball', x: Math.log10(2 * BALL.r), y: Math.log10(LM.b) }, { s: 'spring', x: Math.log10(SPRING.A), y: Math.log10(SP.vmax / 299792458) }, { s: 'air', x: Math.log10(0.1), y: Math.log10(GS.vrms / 299792458) }];
    for (const m of marks) { disc(g, F.X(m.x), F.Y(m.y), 3.5, col.text()); note(g, m.s, F.X(m.x) + 6, F.Y(m.y), col.text(), 'left', 10); }
  }, 1.6, 440),
};
