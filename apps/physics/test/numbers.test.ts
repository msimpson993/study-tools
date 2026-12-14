/** Physics map numbers (tutor-response §6 table): every value recomputed from src/model.ts, and the rounded forms the
 *  map prints are present in the shipped text. */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ball, grav, spring, gas, cap, limits } from '../src/model';

const app = path.resolve(import.meta.dirname, '..');
const text = fs.readFileSync(path.join(app, 'content', 'graph.yaml'), 'utf8') + fs.readFileSync(path.join(app, 'subject.yaml'), 'utf8');
const near = (v: number, want: number, rel = 0.005) => expect(Math.abs(v - want) / Math.abs(want)).toBeLessThan(rel);

describe('physics numbers match the tutor table', () => {
  it('ball (KIN, NEWTON, ENERGY, MOM, ROT)', () => {
    const b = ball();
    near(b.vx, 14.14); near(b.tTop, 1.44); near(b.tFlight, 2.88); near(b.range, 40.77); near(b.peak, 10.2);
    near(b.weight, 1.47); near(b.K0, 30); near(b.Ktop, 15); near(b.hTop, 10.2); near(b.v5, 17.4);
    near(b.p, 2.12); near(b.vAfter, 0.0353); near(b.KAfter, 0.0374); near(b.I, 8.21e-5); near(b.w, 126); near(b.L, 0.0103); near(b.Krot, 0.649);
  });
  it('gravitation', () => {
    const g = grav();
    near(g.gs, 9.82); near(g.ratio, 60.3); near(g.gMoon, 0.0027, 0.01); near(g.needMoon, 0.00272); near(g.vCirc, 7910);
    near(g.timesBall, 395); near(g.period_min, 84.4); near(g.vEsc, 11190); near(g.at400, 0.885);
  });
  it('spring, pendulum and chain (OSC, WAVE)', () => {
    const s = spring();
    near(s.w, 6.325, 1e-3); near(s.f, 1.007, 1e-3); near(s.T, 0.9935, 1e-3); near(s.vmax, 0.632); near(s.Fmax, 2); near(s.amax, 4); near(s.E, 0.1);
    near(s.Tpend, 2.006, 1e-3); near(s.vWave, 1.26); near(s.lam, 2.53); near(s.lamExact, 2.503, 1e-3);
  });
  it('gas (THERM)', () => {
    const g = gas();
    near(g.n, 0.04062, 1e-3); near(g.N, 2.45e22); near(g.KE, 6.21e-21); near(g.vrms, 517); near(g.P2, 202.7e3); near(g.W, 70.2); near(g.fluct, 6.4e-12, 0.01);
  });
  it('capacitor, RC and LC (ESTAT, CIRC, MAG, MAXW)', () => {
    const c = cap();
    near(c.C, 88.5e-12); near(c.Q, 8.85e-9); near(c.E, 1e5); near(c.U, 0.443e-6); near(c.ratio, 1.2e36, 0.04);
    near(c.tau, 0.885e-6); near(c.I0, 0.01); near(c.Vtau, 36.8);
    near(c.w0, 3.36e7); near(c.f, 5.349e6, 1e-3); near(c.period, 187e-9); near(c.Ipk, 0.298); near(c.UL, 0.443e-6);
    near(c.lam, 56, 0.01); near(c.dipole, 28, 0.01); near(c.cCalc, 2.998e8); near(c.green, 555e-9);
  });
  it('limits', () => {
    const l = limits();
    near(l.b, 6.7e-8, 0.01); near(l.KEcorr, 3.3e-15, 0.02); near(l.b2, 4.5e-15, 0.02); near(l.hw, 6.7e-34, 0.01); near(l.steps, 1.5e32, 0.02);
  });
  it('the map prints the rounded forms (g as ≈ 9.8)', () => {
    for (const s of ['1.44 s', '40.8 m', '10.2 m', '1.47 N', '30 J', '15 J', '17.4 m/s', '2.12 kg', '≈ 9.8', '7.9 km/s', '11.2 km/s',
      '1.26 m/s', '0.0406', '517 m/s', '70 J', '88.5 pF', '8.85 nC', '10 mA', '5.35 MHz', '0.30 A', '56 m', '28 m']) expect(text, s).toContain(s);
  });
});
