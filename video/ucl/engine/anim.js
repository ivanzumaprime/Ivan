'use strict';
// Procedural animation toolkit. Everything is a pure function of time in seconds (deterministic):
// the same t always produces the same value, whatever the output frame rate.

// ---------------------------------------------------------------- easing
// CSS-style cubic-bezier timing function (x1,y1,x2,y2), solved by Newton + bisection.
function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (u) => ((ax * u + bx) * u + cx) * u, sy = (u) => ((ay * u + by) * u + cy) * u;
  const dsx = (u) => (3 * ax * u + 2 * bx) * u + cx;
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let u = x;
    for (let i = 0; i < 8; i++) { const e = sx(u) - x, d = dsx(u); if (Math.abs(e) < 1e-6) return sy(u); if (Math.abs(d) < 1e-6) break; u -= e / d; }
    let lo = 0, hi = 1; u = x;
    for (let i = 0; i < 40; i++) { const v = sx(u); if (Math.abs(v - x) < 1e-6) break; if (v < x) lo = u; else hi = u; u = (lo + hi) / 2; }
    return sy(u);
  };
}
const EASE = {
  cine: cubicBezier(0.65, 0, 0.35, 1),        // symmetric cinematic ease
  whip: cubicBezier(0.7, 0, 0.84, 0),         // late, violent acceleration
  land: cubicBezier(0.16, 1, 0.3, 1),         // fast start, long settle
  push: cubicBezier(0.55, 0.06, 0.68, 0.19),  // accelerate into something
  glide: cubicBezier(0.25, 0.1, 0.25, 1),
};

// ---------------------------------------------------------------- C1 curves of time
// Monotone cubic Hermite (Fritsch–Carlson): smooth, continuous velocity, never overshoots between knots.
// pts: [[t, v], ...] sorted by t. Values outside the range continue with the end slope (no freeze).
function Curve(pts) {
  const n = pts.length, T = pts.map(p => p[0]), V = pts.map(p => p[1]);
  if (n === 1) return () => V[0];
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((V[i + 1] - V[i]) / (T[i + 1] - T[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  const f = (t) => {
    if (t <= T[0]) return V[0] + m[0] * (t - T[0]);
    if (t >= T[n - 1]) return V[n - 1] + m[n - 1] * (t - T[n - 1]);
    let i = 0; while (t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * V[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * V[i + 1] + (u3 - u2) * h * m[i + 1];
  };
  f.knots = pts;
  return f;
}
// eased transition between two values over [t0, t1] with a timing function
const Ramp = (v0, v1, t0, t1, ease) => (t) => v0 + (v1 - v0) * (ease || EASE.cine)(M.clamp((t - t0) / (t1 - t0), 0, 1));

// ---------------------------------------------------------------- 3D Bézier paths
// Centripetal Catmull-Rom through the points, converted to cubic Bézier segments, re-parameterised by arc
// length so that progress p in [0,1] maps to constant speed along the path; speed comes from the progress
// curve (time -> p), which is C1 so the camera never stops between control points.
function Path(points) {
  const P = points.map(p => p.slice());
  const n = P.length;
  if (n === 1) { const f = () => P[0].slice(); f.len = 0; return f; }
  const ext = [M.sub(M.mul(P[0], 2), P[1]), ...P, M.sub(M.mul(P[n - 1], 2), P[n - 2])];
  const segs = [];
  for (let i = 1; i < ext.length - 2; i++) {
    const p0 = ext[i - 1], p1 = ext[i], p2 = ext[i + 1], p3 = ext[i + 2];
    const a = 0.5;
    const t01 = Math.pow(M.len(M.sub(p1, p0)) + 1e-9, a), t12 = Math.pow(M.len(M.sub(p2, p1)) + 1e-9, a), t23 = Math.pow(M.len(M.sub(p3, p2)) + 1e-9, a);
    // tangents of the centripetal Catmull-Rom (Barry–Goldman form), then Bézier handles
    const m1 = M.mul(M.add(M.sub(M.mul(M.sub(p1, p0), 1 / t01), M.mul(M.sub(p2, p0), 1 / (t01 + t12))), M.mul(M.sub(p2, p1), 1 / t12)), t12);
    const m2 = M.mul(M.add(M.sub(M.mul(M.sub(p2, p1), 1 / t12), M.mul(M.sub(p3, p1), 1 / (t12 + t23))), M.mul(M.sub(p3, p2), 1 / t23)), t12);
    segs.push([p1, M.add(p1, M.mul(m1, 1 / 3)), M.sub(p2, M.mul(m2, 1 / 3)), p2]);
  }
  const bez = (s, u) => {
    const v = 1 - u;
    return [0, 1, 2].map(k => v * v * v * s[0][k] + 3 * v * v * u * s[1][k] + 3 * v * u * u * s[2][k] + u * u * u * s[3][k]);
  };
  // arc-length table
  const N = 64, table = [[0, 0, 0]];
  let L = 0, prev = bez(segs[0], 0);
  segs.forEach((s, si) => {
    for (let j = 1; j <= N; j++) { const q = bez(s, j / N); L += M.len(M.sub(q, prev)); prev = q; table.push([L, si, j / N]); }
  });
  const g = (p) => {
    const target = M.clamp(p, 0, 1) * L;
    let lo = 0, hi = table.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (table[mid][0] < target) lo = mid; else hi = mid; }
    const A = table[lo], B = table[hi];
    const w = B[0] > A[0] ? (target - A[0]) / (B[0] - A[0]) : 0;
    if (A[1] === B[1]) return bez(segs[A[1]], A[2] + (B[2] - A[2]) * w);
    return bez(segs[B[1]], B[2] * w);
  };
  // beyond the ends the path continues along its end tangent: motion never freezes through a cut
  const e = 1e-3;
  const t0 = M.mul(M.sub(g(e), g(0)), 1 / e), t1 = M.mul(M.sub(g(1), g(1 - e)), 1 / e);
  const f = (p) => p < 0 ? M.add(g(0), M.mul(t0, p)) : p > 1 ? M.add(g(1), M.mul(t1, p - 1)) : g(p);
  f.len = L;
  return f;
}

// Timed 3D path: smooth spline through waypoints [[t, point], ...]; the progress along the curve is a C1
// function of time whose knots follow the chord lengths, so the camera passes each waypoint at its time
// without ever stopping there.
function TimedPath(stations, map) {
  const all = stations.map(s => map ? map(s[1]) : s[1]);
  const pts = [all[0]];
  let acc = 0;
  const knots = [[stations[0][0], 0]];
  for (let i = 1; i < all.length; i++) {
    const d = M.len(M.sub(all[i], pts[pts.length - 1]));
    if (d > 1e-6) { pts.push(all[i]); acc += d; }      // a repeated waypoint = hold (progress flat, C1)
    knots.push([stations[i][0], acc]);
  }
  const P = Path(pts);
  const prog = Curve(knots.map(([t, s]) => [t, acc > 1e-9 ? s / acc : 0]));
  const f = (t) => P(prog(t));
  f.progress = prog;
  return f;
}
// accept a constant, a function of time, or [[t, v], ...] knots
const asCurve = (c, d) => typeof c === 'function' ? c : Array.isArray(c) ? Curve(c) : (c === undefined ? () => d : () => c);

// ---------------------------------------------------------------- procedural motion
// smooth deterministic 1D value noise (quintic), fbm, and 3D handheld drift
function vnoise(x, seed) {
  const i = Math.floor(x), f = x - i, u = f * f * f * (f * (f * 6 - 15) + 10);
  const h = (k) => { const s = Math.sin((k + seed * 57.13) * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return h(i) * (1 - u) + h(i + 1) * u;
}
function fbm(x, seed) { return vnoise(x, seed) * 0.6 + vnoise(x * 2.07, seed + 3.1) * 0.28 + vnoise(x * 4.33, seed + 7.7) * 0.12; }
const Noise = {
  drift: (t, freq, seed) => [fbm(t * freq, seed), fbm(t * freq, seed + 11), fbm(t * freq, seed + 23)],
};
// damped oscillation triggered at t0 (impacts, landings)
function shake(t, t0, amp, freq, decay) {
  if (t < t0) return 0;
  const x = t - t0;
  return amp * Math.exp(-x * decay) * Math.sin(2 * Math.PI * freq * x) * M.smooth(0, 0.015, x);
}

// ---------------------------------------------------------------- camera rigs
// A rig returns, for any time t (seconds, scene-local), a camera description consumed by SceneRT.cam():
//   { eyeW, tgtW: world points, roll, fov (deg), ap (bokeh px), fW: focus world point }
// Coordinates helpers: image-space anchors [px, py, disparity] are converted with sc.unproj().
const Rig = {
  // orbit: eye = pivot + dist * depth(pivot) * dir(yaw, pitch); the pivot glides along a timed spline
  orbit(sc, o) {
    const W = (q) => sc.unproj(q[0], q[1], q[2]);
    const pivot = TimedPath(o.pivot, W);
    const focus = o.focus ? TimedPath(o.focus, W) : null;
    const yaw = asCurve(o.yaw, 0), pitch = asCurve(o.pitch, 0), dist = asCurve(o.dist, 1), roll = asCurve(o.roll, 0);
    const fov = asCurve(o.fov, sc.def.F0), ap = asCurve(o.ap, 0);
    const hh = o.handheld || [0, 1, 0];          // [amplitude (fraction of depth), frequency (Hz), roll (deg)]
    return (t) => {
      const P = pivot(t), zP = -P[2];
      const y = yaw(t) * DEG, p = pitch(t) * DEG;
      const dir = [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)];
      let eye = M.add(P, M.mul(dir, dist(t) * zP)), tgt = P;
      if (hh[0]) {
        eye = M.add(eye, M.mul(Noise.drift(t, hh[1], 1.7), hh[0] * zP));
        tgt = M.add(tgt, M.mul(Noise.drift(t, hh[1] * 0.8, 5.3), hh[0] * zP * 0.6));
      }
      let r = roll(t) + (hh[2] ? fbm(t * hh[1] * 0.7, 9.1) * hh[2] : 0);
      if (o.shake) { const s = o.shake(t); eye = M.add(eye, M.mul(s.eye || [0, 0, 0], zP)); r += s.roll || 0; }
      return { eyeW: eye, tgtW: tgt, roll: r, fov: fov(t), ap: ap(t), fW: o.focusFn ? o.focusFn(t) : focus ? focus(t) : tgt };
    };
  },
  // free flight: explicit eye path (world, see WE) and look-at path (image anchors)
  fly(sc, o) {
    const W = (q) => sc.unproj(q[0], q[1], q[2]);
    const eye = TimedPath(o.eye), target = TimedPath(o.target, W), focus = o.focus ? TimedPath(o.focus, W) : null;
    const roll = asCurve(o.roll, 0), fov = asCurve(o.fov, sc.def.F0), ap = asCurve(o.ap, 0);
    const hh = o.handheld || [0, 1, 0];
    return (t) => {
      let e = eye(t), g = target(t);
      if (hh[0]) {
        const z = Math.max(1, -g[2]);
        e = M.add(e, M.mul(Noise.drift(t, hh[1], 2.9), hh[0] * z));
        g = M.add(g, M.mul(Noise.drift(t, hh[1] * 0.8, 6.1), hh[0] * z * 0.6));
      }
      return { eyeW: e, tgtW: g, roll: roll(t) + (hh[2] ? fbm(t * hh[1] * 0.7, 4.4) * hh[2] : 0), fov: fov(t), ap: ap(t), fW: focus ? focus(t) : g };
    };
  },
};
// world eye position expressed like the old explicit-eye notation: [x, y, z-in-front-of-source-camera]
const WE = (x, y, z) => [x, y, -z];
