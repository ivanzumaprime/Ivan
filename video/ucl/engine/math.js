'use strict';
// Small vector / matrix helpers (column-major mat4, like GLSL).
const M = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => a + (b - a) * t,
  clamp: (x, a, b) => Math.min(b, Math.max(a, x)),
  smooth: (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); },
  ident() { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; },
  mmul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s;
    }
    return o;
  },
  persp(fovy, asp, n, f, sx = 0, sy = 0) {
    const t = 1 / Math.tan(fovy / 2);
    return [t / asp, 0, 0, 0, 0, t, 0, 0, sx, sy, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0];
  },
  lookAt(eye, tgt, up) {
    const z = M.norm(M.sub(eye, tgt)), x = M.norm(M.cross(up, z)), y = M.cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -M.dot(x, eye), -M.dot(y, eye), -M.dot(z, eye), 1];
  },
  translate(v) { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, v[0], v[1], v[2], 1]; },
  scale(s) { return [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]; },
  rotX(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; },
  rotY(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; },
  rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; },
  xform(m, p) {
    const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    const z = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14], w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [x, y, z, w];
  },
};

// Easing
const E = {
  lin: (u) => u,
  io: (u) => u * u * (3 - 2 * u),
  io2: (u) => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2,
  in: (u) => u * u,
  in3: (u) => u * u * u,
  out: (u) => 1 - (1 - u) * (1 - u),
  out3: (u) => 1 - Math.pow(1 - u, 3),
  expo: (u) => u <= 0 ? 0 : u >= 1 ? 1 : (u < 0.5 ? Math.pow(2, 20 * u - 10) / 2 : (2 - Math.pow(2, -20 * u + 10)) / 2),
  outExpo: (u) => u >= 1 ? 1 : 1 - Math.pow(2, -10 * u),
  inExpo: (u) => u <= 0 ? 0 : Math.pow(2, 10 * u - 10),
};

// Keyframe track: keys = [{t, ...numericFields | arrays, e:'easeName'}]
// Catmull-Rom through the keys (time-aware tangents); a segment's 'e' remaps its local time.
function track(keys, t) {
  const n = keys.length;
  if (t <= keys[0].t) return extrap(keys, 0, t);
  if (t >= keys[n - 1].t) return extrap(keys, n - 1, t);
  let i = 0; while (i < n - 2 && t > keys[i + 1].t) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
  const ease = E[k1.e || 'lin'];
  const u = ease((t - k1.t) / (k2.t - k1.t));
  const out = {};
  for (const f in k1) {
    if (f === 't' || f === 'e') continue;
    const v1 = k1[f], v2 = k2[f] ?? v1, v0 = k0[f] ?? v1, v3 = k3[f] ?? v2;
    if (Array.isArray(v1)) out[f] = v1.map((_, j) => hermite(v0[j], v1[j], v2[j], v3[j], k0.t, k1.t, k2.t, k3.t, u, k1.e));
    else if (typeof v1 === 'number') out[f] = hermite(v0, v1, v2, v3, k0.t, k1.t, k2.t, k3.t, u, k1.e);
    else out[f] = v1;
  }
  return out;
}
function hermite(p0, p1, p2, p3, t0, t1, t2, t3, u, e) {
  // eased segments: straight interpolation with the easing curve (so 'in' really arrives fast, 'out' leaves fast)
  if (e && e !== 'lin') return p1 + (p2 - p1) * u;
  const dt = t2 - t1;
  const m1 = (t2 - t0) > 1e-6 ? (p2 - p0) / (t2 - t0) * dt : 0;
  const m2 = (t3 - t1) > 1e-6 ? (p3 - p1) / (t3 - t1) * dt : 0;
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2;
}
function extrap(keys, i, t) {
  const o = {};
  for (const f in keys[i]) if (f !== 't' && f !== 'e') o[f] = Array.isArray(keys[i][f]) ? keys[i][f].slice() : keys[i][f];
  return o;
}

// deterministic hash
function hash(n) { let x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
