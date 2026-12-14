/** Physics page model: every number the map prints, computed from the tutor's inputs and constants (CODATA 2018 / SI 2019).
 *  Pinned by test/numbers.test.ts. g = 9.81 m/s² is used throughout for the ball (the text prints GM/R² only as ≈ 9.8). */
export const K = {
  g: 9.81, G: 6.674e-11, M_E: 5.972e24, R_E: 6.371e6, r_moon: 3.844e8, month_d: 27.32,
  c: 299792458, eps0: 8.8541878128e-12, mu0: 1.25663706212e-6, kB: 1.380649e-23, R: 8.314462618, NA: 6.02214076e23,
  hbar: 1.054571817e-34, e: 1.602176634e-19, m_p: 1.67262192369e-27, u: 1.6605390666e-27, atm: 101325,
};

/** the thrown ball: 20 m/s at 45°, 0.15 kg, radius 3.7 cm, no air */
export const BALL = { v0: 20, deg: 45, m: 0.15, r: 0.037, spin_rps: 20, skater: 60 };
export function ball(b = BALL) {
  const th = (b.deg * Math.PI) / 180, vx = b.v0 * Math.cos(th), vy = b.v0 * Math.sin(th), g = K.g;
  const tTop = vy / g, tFlight = 2 * tTop, range = vx * tFlight, peak = (vy * vy) / (2 * g);
  const weight = b.m * g, K0 = 0.5 * b.m * b.v0 ** 2, Ktop = 0.5 * b.m * vx * vx, hTop = (K0 - Ktop) / (b.m * g);
  const v5 = Math.sqrt(b.v0 ** 2 - 2 * g * 5);
  const p = b.m * vx, vAfter = p / (b.m + b.skater), KAfter = 0.5 * (b.m + b.skater) * vAfter ** 2;
  const I = 0.4 * b.m * b.r ** 2, w = 2 * Math.PI * b.spin_rps, L = I * w, Krot = 0.5 * I * w * w;
  const pos = (t: number) => ({ x: vx * t, y: vy * t - 0.5 * g * t * t });
  return { vx, vy, tTop, tFlight, range, peak, weight, K0, Ktop, hTop, v5, p, vAfter, KAfter, I, w, L, Krot, pos };
}

/** gravitation: Earth's pull at the surface, the Moon test, orbit and escape speeds */
export function grav() {
  const gs = (K.G * K.M_E) / K.R_E ** 2, ratio = K.r_moon / K.R_E, gMoon = (K.G * K.M_E) / K.r_moon ** 2;
  const T = K.month_d * 86400, needMoon = (4 * Math.PI ** 2 * K.r_moon) / T ** 2;
  const vCirc = Math.sqrt((K.G * K.M_E) / K.R_E), period_min = (2 * Math.PI * K.R_E) / vCirc / 60, vEsc = Math.sqrt((2 * K.G * K.M_E) / K.R_E);
  const at400 = (K.R_E / (K.R_E + 4e5)) ** 2;
  return { gs, ratio, gMoon, needMoon, vCirc, timesBall: vCirc / BALL.v0, period_min, vEsc, at400 };
}

/** the mass on a spring (and its pendulum cousin) */
export const SPRING = { m: 0.5, k: 20, A: 0.1, L_pend: 1.0, spacing: 0.2, fWave: 0.5 };
export function spring(s = SPRING) {
  const w = Math.sqrt(s.k / s.m), f = w / (2 * Math.PI), T = 1 / f, vmax = w * s.A, Fmax = s.k * s.A, amax = Fmax / s.m, E = 0.5 * s.k * s.A ** 2;
  const Tpend = 2 * Math.PI * Math.sqrt(s.L_pend / K.g);
  const vWave = s.spacing * w, lam = vWave / s.fWave;
  const kExact = (2 * Math.asin((2 * Math.PI * s.fWave) / (2 * w))) / s.spacing, lamExact = (2 * Math.PI) / kExact;
  return { w, f, T, vmax, Fmax, amax, E, Tpend, vWave, lam, lamExact, x: (t: number) => s.A * Math.cos(w * t) };
}

/** the gas in a piston: 1.00 L of air (as N₂) at 300 K and 1 atm, squeezed to 0.50 L at constant temperature */
export const GAS = { V: 1e-3, T: 300, P: K.atm, mN2_u: 28.014 };
export function gas(s = GAS) {
  const n = (s.P * s.V) / (K.R * s.T), N = n * K.NA, KE = 1.5 * K.kB * s.T, m = s.mN2_u * K.u, vrms = Math.sqrt((3 * K.kB * s.T) / m);
  const P2 = 2 * s.P, W = n * K.R * s.T * Math.log(2), fluct = 1 / Math.sqrt(N);
  return { n, N, KE, vrms, P2, W, fluct, P: (V: number) => (n * K.R * s.T) / V };
}

/** the charged capacitor, its RC discharge and the LC circuit */
export const CAP = { A: 0.01, d: 1e-3, V: 100, R: 1e4, L: 10e-6 };
export function cap(s = CAP) {
  const C = (K.eps0 * s.A) / s.d, Q = C * s.V, E = s.V / s.d, U = 0.5 * C * s.V ** 2;
  const ratio = K.e ** 2 / (4 * Math.PI * K.eps0) / (K.G * K.m_p ** 2);
  const tau = s.R * C, I0 = s.V / s.R, Vtau = s.V * Math.exp(-1);
  const w0 = 1 / Math.sqrt(s.L * C), f = w0 / (2 * Math.PI), period = 1 / f, Ipk = s.V * Math.sqrt(C / s.L), UL = 0.5 * s.L * Ipk ** 2;
  const lam = K.c / f, dipole = lam / 2, cCalc = 1 / Math.sqrt(K.eps0 * K.mu0), green = K.c / 540e12;
  return { C, Q, E, U, ratio, tau, I0, Vtau, w0, f, period, Ipk, UL, lam, dipole, cCalc, green };
}

/** where classical physics stops: how classical the examples are */
export function limits() {
  const b = BALL.v0 / K.c, sp = spring(), hw = K.hbar * sp.w;
  return { b, KEcorr: 0.75 * b * b, b2: b * b, hw, steps: sp.E / hw };
}
