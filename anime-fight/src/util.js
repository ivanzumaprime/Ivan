// Small math / easing / deterministic-random helpers shared by every module.
import * as THREE from 'three';

export const DEG = Math.PI / 180;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sat = (x) => clamp(x, 0, 1);
export const smoothstep = (a, b, x) => {
  const t = sat((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
// 0 before a, ramps to 1 at b
export const ramp = (a, b, x) => sat((x - a) / (b - a));
// 1 between a and b with linear attack / release
export const pulse = (x, a, b, att = 0.0001, rel = 0.0001) =>
  sat((x - a) / att) * sat((b - x) / rel);

export const ease = {
  linear: (t) => t,
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outQuart: (t) => 1 - Math.pow(1 - t, 4),
  inQuart: (t) => t * t * t * t,
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inExpo: (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
  outBack: (t) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  hold: () => 0, // stay on the previous key until the next one
  snap: (t) => (t > 0 ? 1 : 0),
};

// Deterministic PRNG
export function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
// smooth 1D value noise in [-1,1]
export function noise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash1(i + seed * 57.3), hash1(i + 1 + seed * 57.3), u) * 2 - 1;
}

// Step time to a lower frame rate ("on twos / threes" anime timing)
export const stepTime = (t, fps) => (fps > 0 ? Math.floor(t * fps + 1e-6) / fps : t);

// Interpolate keyframed numeric arrays: keys = [[time, value(number|array), easeName?], ...]
export function kf(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (t >= last[0]) return last[1];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t >= a[0] && t < b[0]) {
      const e = ease[b[2] || 'inOutCubic'];
      const u = e((t - a[0]) / (b[0] - a[0]));
      if (typeof a[1] === 'number') return lerp(a[1], b[1], u);
      return a[1].map((v, k) => lerp(v, b[1][k], u));
    }
  }
  return last[1];
}

export const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

// Quaternion from pitch (lean forward +), yaw (turn to own left +), roll (lean to own right +), degrees
const _e = new THREE.Euler();
export function quatPYR(pyr, out = new THREE.Quaternion()) {
  _e.set(pyr[0] * DEG, pyr[1] * DEG, pyr[2] * DEG, 'YXZ');
  return out.setFromEuler(_e);
}
