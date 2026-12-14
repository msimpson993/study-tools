/** Small drawing helpers for the physics pictures (pixel coordinates; colours from the theme). */
import { col, text, withLabelRole } from '@study/core';

export type G = CanvasRenderingContext2D;
export const clear = (g: G, w: number, h: number) => { g.setLineDash([]); g.clearRect(0, 0, w, h); };

/** an arrow from (x1, y1) to (x2, y2) in pixels */
export function arrowPx(g: G, x1: number, y1: number, x2: number, y2: number, color: string, wd = 2, dash: number[] = []) {
  const L = Math.hypot(x2 - x1, y2 - y1); if (L < 1.5) return;
  g.save(); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = wd; g.lineCap = 'round'; g.setLineDash(dash);
  const a = Math.atan2(y2 - y1, x2 - x1), hl = Math.min(8, L * 0.5);
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2 - Math.cos(a) * hl * 0.6, y2 - Math.sin(a) * hl * 0.6); g.stroke(); g.setLineDash([]);
  g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - hl * Math.cos(a - 0.42), y2 - hl * Math.sin(a - 0.42)); g.lineTo(x2 - hl * Math.cos(a + 0.42), y2 - hl * Math.sin(a + 0.42)); g.closePath(); g.fill();
  g.restore();
}
export function disc(g: G, x: number, y: number, r: number, fill: string, stroke?: string) {
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.5; g.stroke(); }
}
export function line(g: G, pts: [number, number][], color: string, wd = 1.5, dash: number[] = []) {
  if (pts.length < 2) return; g.save(); g.strokeStyle = color; g.lineWidth = wd; g.setLineDash(dash); g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.stroke(); g.restore();
}
/** a label (note role: slides clear of others) */
export const note = (g: G, s: string, x: number, y: number, c = col.text(), align: CanvasTextAlign = 'left', size = 11) => withLabelRole('note', () => text(g, s, x, y, c, align, size));
/** a fixed label (axis role: stays where it is put) */
export const tag = (g: G, s: string, x: number, y: number, c = col.text(), align: CanvasTextAlign = 'left', size = 11) => withLabelRole('axis', () => text(g, s, x, y, c, align, size));

/** a zig-zag spring from (x1, y) to (x2, y) */
export function springPx(g: G, x1: number, x2: number, y: number, amp: number, color: string, coils = 8) {
  const pts: [number, number][] = [[x1, y]], lead = Math.min(8, (x2 - x1) * 0.12), a = x1 + lead, b = x2 - lead, n = coils * 2;
  pts.push([a, y]); for (let i = 1; i < n; i++) pts.push([a + ((b - a) * i) / n, y + (i % 2 ? -amp : amp)]); pts.push([b, y], [x2, y]);
  line(g, pts, color, 1.6);
}
/** labelled vertical bars on a shared baseline: value / max of the available height */
export function bars(g: G, x0: number, base: number, top: number, w: number, items: { v: number; label: string; color: string; value?: string; dy?: number }[], max: number, gap = 8, valueSize = 10) {
  const bw = (w - gap * (items.length - 1)) / items.length;
  items.forEach((it, i) => {
    const x = x0 + i * (bw + gap), hh = Math.max(0, ((base - top) * it.v) / max);
    g.fillStyle = it.color; g.globalAlpha = 0.85; g.fillRect(x, base - hh, bw, hh); g.globalAlpha = 1;
    tag(g, it.label, x + bw / 2, base + 10, col.muted(), 'center', 10);
    if (it.value) tag(g, it.value, x + bw / 2, base - hh - 8 - (it.dy ?? 0), col.text(), 'center', valueSize);
  });
  line(g, [[x0 - 2, base], [x0 + w + 2, base]], col.strong(), 1);
}
export const fmt = (v: number, d: number) => v.toFixed(d);
