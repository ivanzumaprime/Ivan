// Pose library + blending. All coordinates are root-local (see character.js).
import { lerp, ease } from './util.js';

export const STAND = {
  root: { pos: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, pivot: 0.9 },
  hips: [0, 0.92, 0], hipsRot: [0, 0, 0], chestRot: [0, 0, 0], headRot: [0, 0, 0],
  handL: [0.25, 0.82, 0.03], handR: [-0.25, 0.82, 0.03],
  footL: [0.11, 0.07, 0], footR: [-0.11, 0.07, 0],
  knife: [0, -0.25, 1],
};
const OPTIONAL = ['elbowL', 'elbowR', 'kneeL', 'kneeR', 'footLDir', 'footRDir', 'skirt'];

// pose = base + overrides (root merged)
export function P(base, o = {}) {
  const out = { ...base, ...o };
  out.root = { ...base.root, ...(o.root || {}) };
  return out;
}
export function mirror(p) {
  const fx = (v) => (v ? [-v[0], v[1], v[2]] : v);
  const fr = (v) => [v[0], -v[1], -v[2]];
  const out = { ...p, root: { ...p.root } };
  out.hips = fx(p.hips); out.hipsRot = fr(p.hipsRot); out.chestRot = fr(p.chestRot); out.headRot = fr(p.headRot);
  out.handL = fx(p.handR); out.handR = fx(p.handL);
  out.footL = fx(p.footR); out.footR = fx(p.footL);
  out.knife = fx(p.knife);
  for (const [a, b] of [['elbowL', 'elbowR'], ['kneeL', 'kneeR'], ['footLDir', 'footRDir']]) {
    out[a] = fx(p[b]); out[b] = fx(p[a]);
    if (!out[a]) delete out[a];
    if (!out[b]) delete out[b];
  }
  if (p.skirt) out.skirt = [-p.skirt[0], p.skirt[1]];
  return out;
}
const la = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
export function blend(a, b, u) {
  if (u <= 0) return a;
  if (u >= 1) return b;
  const out = {
    root: {
      pos: la(a.root.pos, b.root.pos, u), yaw: lerp(a.root.yaw, b.root.yaw, u),
      pitch: lerp(a.root.pitch || 0, b.root.pitch || 0, u), roll: lerp(a.root.roll || 0, b.root.roll || 0, u),
      pivot: lerp(a.root.pivot ?? 0.9, b.root.pivot ?? 0.9, u),
    },
  };
  for (const k of ['hips', 'hipsRot', 'chestRot', 'headRot', 'handL', 'handR', 'footL', 'footR', 'knife']) out[k] = la(a[k], b[k], u);
  for (const k of OPTIONAL) {
    if (a[k] && b[k]) out[k] = la(a[k], b[k], u);
    else if (a[k] || b[k]) { const v = u < 0.5 ? a[k] : b[k]; if (v) out[k] = v; }
  }
  return out;
}
// track = [[time, pose, easeName?], ...]
export function evalTrack(track, t) {
  if (t <= track[0][0]) return track[0][1];
  const last = track[track.length - 1];
  if (t >= last[0]) return last[1];
  for (let i = 0; i < track.length - 1; i++) {
    const a = track[i], b = track[i + 1];
    if (t >= a[0] && t < b[0]) {
      const u = ease[b[2] || 'inOutCubic']((t - a[0]) / (b[0] - a[0]));
      return blend(a[1], b[1], u);
    }
  }
  return last[1];
}

// ============================== pose library ==============================
// Reference skeleton: hips 0.92 high, shoulders ~1.32, arm reach 0.52, leg 0.82, planted ankle y = 0.07.
const S0 = STAND;
export const POSES = {};
const def = (name, o, base = S0) => (POSES[name] = P(base, o));

// ---------- boy ----------
def('standB', { hips: [0, 0.91, 0], footL: [0.17, 0.07, 0.02], footR: [-0.17, 0.07, -0.02], handL: [0.29, 0.84, 0.04], handR: [-0.29, 0.84, 0.04], headRot: [6, 0, 0], chestRot: [2, 0, 0] });
def('clenchB', { hips: [0, 0.89, 0], footL: [0.18, 0.07, 0.03], footR: [-0.18, 0.07, -0.03], handL: [0.3, 0.92, 0.1], handR: [-0.3, 0.92, 0.1], headRot: [10, 0, 0], chestRot: [6, 0, 0] });
def('guardB', {
  hips: [0, 0.8, 0], hipsRot: [4, -28, 0], chestRot: [14, -38, 0], headRot: [8, 0, 0],
  footL: [0.14, 0.07, 0.3], footR: [-0.18, 0.07, -0.3], handL: [0.1, 1.2, 0.42], handR: [-0.1, 1.18, 0.2],
});
def('guardLowB', { hips: [0, 0.74, 0.02], chestRot: [18, -38, 0], handL: [0.1, 1.14, 0.44], handR: [-0.1, 1.12, 0.22] }, POSES.guardB);
def('swayBackB', { hips: [0, 0.8, -0.14], hipsRot: [-6, -24, 0], chestRot: [-30, -24, 0], headRot: [-16, 0, 0], handL: [0.14, 1.2, 0.16], handR: [-0.14, 1.14, -0.02] }, POSES.guardB);
def('duckB', {
  hips: [0, 0.5, 0.02], hipsRot: [16, -22, 0], chestRot: [42, -26, 0], headRot: [6, 0, 0],
  footL: [0.18, 0.07, 0.36], footR: [-0.2, 0.07, -0.3], handL: [0.14, 0.86, 0.42], handR: [-0.16, 0.8, 0.26],
});
def('hookWindB', { hips: [0, 0.56, 0.02], hipsRot: [14, -40, 0], chestRot: [34, -58, 0], headRot: [6, 0, 0], handL: [0.12, 0.96, 0.36], handR: [-0.36, 0.8, -0.16] }, POSES.duckB);
def('hookHitB', {
  hips: [0, 0.74, 0.14], hipsRot: [6, 30, 0], chestRot: [14, 52, 0], headRot: [6, 0, 0],
  footL: [0.16, 0.07, 0.4], footR: [-0.16, 0.12, -0.24], handL: [0.26, 1.12, 0.06], handR: [0.1, 1.12, 0.66], elbowR: [-0.9, 0.1, -0.2],
});
def('parryB', { hips: [0, 0.78, -0.02], chestRot: [8, -14, 0], handL: [0.26, 1.3, 0.36], elbowL: [0.5, -0.9, 0.2], handR: [-0.22, 1.08, 0.04] }, POSES.guardB);
def('kickWindB', {
  hips: [0.04, 0.9, 0], hipsRot: [0, 38, -8], chestRot: [-4, 22, -16], headRot: [4, 0, 0],
  footL: [0.05, 0.07, 0], footLDir: [0.6, 0, 0.8], footR: [-0.36, 0.72, -0.12], kneeR: [-0.8, 0.5, 0.5],
  handL: [0.26, 1.22, 0.26], handR: [-0.32, 1.02, -0.1],
});
def('kickHitB', {
  hips: [0.02, 0.93, 0.06], hipsRot: [-6, 78, -18], chestRot: [-16, 52, -26], headRot: [2, 0, 0],
  footL: [0.03, 0.07, -0.02], footLDir: [0.92, 0, 0.3], footR: [0.1, 1.2, 0.84], kneeR: [-0.5, 0.6, 0.2], footRDir: [0.5, 0.25, 1],
  handL: [0.3, 1.24, 0.1], handR: [-0.3, 0.96, -0.22],
});
def('kickHoldB', { footR: [0.06, 1.05, 0.72], chestRot: [-10, 48, -20] }, POSES.kickHitB);
def('lookUpB', { hips: [0, 0.78, -0.04], chestRot: [-14, -24, 0], headRot: [-38, 0, 0], handL: [0.14, 1.26, 0.3], handR: [-0.14, 1.2, 0.1] }, POSES.guardB);
def('hopBackB', {
  hips: [0, 0.86, 0], hipsRot: [-6, -10, 0], chestRot: [10, -14, 0], headRot: [4, 0, 0],
  footL: [0.14, 0.34, 0.22], footR: [-0.14, 0.42, -0.06], handL: [0.36, 1.12, 0.2], handR: [-0.36, 1.06, 0.1],
});
def('skidB', {
  hips: [0, 0.58, -0.06], hipsRot: [12, -20, 0], chestRot: [32, -24, 0], headRot: [-2, 0, 0],
  footL: [0.16, 0.07, 0.5], footR: [-0.2, 0.07, -0.38], handL: [0.34, 0.9, -0.2], handR: [-0.3, 0.1, 0.22],
});
def('chargeB', {
  hips: [0, 0.62, 0], hipsRot: [10, 0, 0], chestRot: [22, 0, 0], headRot: [-2, 0, 0],
  footL: [0.32, 0.07, 0.1], footR: [-0.32, 0.07, -0.1], handL: [0.36, 0.8, 0.14], handR: [-0.36, 0.8, 0.14], elbowL: [0.8, -0.1, -0.6], elbowR: [-0.8, -0.1, -0.6],
});
def('chargeMaxB', { hips: [0, 0.68, 0], chestRot: [2, 0, 0], headRot: [-22, 0, 0], handL: [0.4, 0.92, 0.1], handR: [-0.4, 0.92, 0.1] }, POSES.chargeB);
def('crouchStartB', {
  hips: [0, 0.5, 0.04], hipsRot: [24, -16, 0], chestRot: [52, -22, 0], headRot: [8, 0, 0],
  footL: [0.14, 0.07, 0.34], footR: [-0.16, 0.07, -0.44], handL: [0.16, 0.2, 0.46], handR: [-0.36, 0.84, -0.3],
});
def('runA_B', {
  hips: [0, 0.8, 0], hipsRot: [22, 10, 0], chestRot: [38, -14, 0], headRot: [8, 0, 0],
  footL: [0.08, 0.1, 0.52], footR: [-0.08, 0.44, -0.62], handR: [-0.2, 1.12, 0.38], handL: [0.26, 0.86, -0.32],
});
def('runB_B', {
  hips: [0, 0.85, 0], hipsRot: [22, 0, 0], chestRot: [38, 0, 0], headRot: [8, 0, 0],
  footL: [0.08, 0.07, -0.06], footR: [-0.08, 0.4, -0.08], handR: [-0.25, 0.98, 0.12], handL: [0.25, 0.98, 0.02],
});
POSES.runC_B = mirror(POSES.runA_B); POSES.runD_B = mirror(POSES.runB_B);
def('dashB', {
  hips: [0, 0.74, 0], hipsRot: [40, -20, 0], chestRot: [60, -36, 0], headRot: [12, 0, 0],
  footL: [0.1, 0.26, -0.16], footR: [-0.1, 0.52, -0.78], handR: [-0.36, 0.96, -0.3], handL: [0.12, 1.0, 0.62],
});
def('punchB', {
  hips: [0, 0.76, 0.06], hipsRot: [30, 26, 0], chestRot: [44, 42, 0], headRot: [8, 0, 0],
  footL: [0.1, 0.2, 0.12], footR: [-0.1, 0.34, -0.78], handR: [0.03, 1.08, 1.0], handL: [0.32, 0.96, -0.26],
});
def('afterB', {
  hips: [0, 0.56, 0.04], hipsRot: [14, 24, 0], chestRot: [30, 34, 0], headRot: [14, 0, 0],
  footL: [0.12, 0.07, 0.48], footR: [-0.12, 0.07, -0.56], handR: [0.02, 0.98, 0.82], handL: [0.32, 0.8, -0.24],
});
def('kneelB', {
  hips: [0, 0.45, 0], hipsRot: [6, 0, 0], chestRot: [22, 0, 0], headRot: [-6, 0, 0],
  footL: [0.14, 0.07, 0.3], footR: [-0.14, 0.07, -0.32], kneeR: [-0.1, -1, 0.3], handL: [0.17, 0.56, 0.3], handR: [-0.3, 0.1, 0.1],
});

// ---------- girl ----------
def('standG', { hips: [0.03, 0.91, 0], hipsRot: [0, 0, 4], chestRot: [-2, 0, -3], headRot: [0, 0, 8], handL: [0.26, 0.82, 0], handR: [-0.27, 0.8, 0.03], knife: [0.05, -1, 0.25] });
def('knifeUpG', {
  hips: [0.03, 0.91, 0], hipsRot: [0, 0, 4], chestRot: [6, 0, -4], headRot: [4, 0, -12],
  handR: [-0.25, 1.36, 0.22], elbowR: [-0.6, -0.8, 0.1], knife: [0.06, 1, 0.04], handL: [0.14, 1.27, 0.18], elbowL: [0.7, -0.7, 0.1],
});
def('guardG', {
  hips: [0, 0.78, 0], hipsRot: [6, 28, 0], chestRot: [18, 36, 0], headRot: [5, 0, -6],
  footR: [-0.14, 0.07, 0.3], footL: [0.18, 0.07, -0.3], handR: [-0.12, 1.06, 0.46], knife: [0.05, 0.35, 1], handL: [0.16, 1.12, 0.1],
});
def('slashWindG', {
  hips: [0, 0.8, 0.04], hipsRot: [4, -14, 0], chestRot: [10, -42, 0], headRot: [5, 0, 0],
  footR: [-0.12, 0.07, 0.38], footL: [0.16, 0.07, -0.26], handR: [-0.48, 1.26, 0.04], knife: [-1, 0.25, 0.25], handL: [0.24, 1.06, 0.22],
});
def('slashMidG', { hipsRot: [5, 6, 0], chestRot: [12, 6, 0], handR: [-0.04, 1.26, 0.64], knife: [0.3, 0.2, 1], handL: [0.3, 1.0, 0.0] }, POSES.slashWindG);
def('slashEndG', { hips: [0, 0.77, 0.1], hipsRot: [5, 24, 0], chestRot: [14, 48, 0], handR: [0.44, 1.18, 0.34], knife: [1, 0.1, 0.4], handL: [0.3, 0.96, -0.2] }, POSES.slashWindG);
def('slash2WindG', { chestRot: [18, 44, 0], handR: [0.4, 0.92, 0.3], knife: [0.9, -0.4, 0.3] }, POSES.slashEndG);
def('slash2MidG', { hipsRot: [5, 6, 0], chestRot: [8, 0, 0], handR: [0.0, 1.22, 0.64], knife: [-0.2, 0.5, 1], handL: [0.3, 1.0, 0.0] }, POSES.slashEndG);
def('slash2EndG', { hipsRot: [2, -14, 0], chestRot: [2, -38, 0], headRot: [0, 0, 0], handR: [-0.44, 1.5, 0.26], knife: [-0.8, 0.7, 0.2], handL: [0.26, 1.02, 0.2] }, POSES.slashEndG);
def('stabWindG', {
  hips: [0, 0.76, -0.04], hipsRot: [6, -18, 0], chestRot: [12, -34, 0], headRot: [5, 0, 0],
  footR: [-0.14, 0.07, 0.26], footL: [0.18, 0.07, -0.3], handR: [-0.26, 1.08, -0.12], knife: [0, 0.05, 1], handL: [0.14, 1.1, 0.36],
});
def('stabG', {
  hips: [0, 0.68, 0.24], hipsRot: [12, 16, 0], chestRot: [26, 32, 0], headRot: [8, 0, 0],
  footR: [-0.1, 0.07, 0.66], footL: [0.14, 0.07, -0.42], handR: [-0.04, 1.14, 0.98], knife: [0, 0.02, 1], handL: [0.32, 0.9, -0.3],
});
def('hopBackG', {
  hips: [0, 0.86, 0], hipsRot: [-8, 10, 0], chestRot: [14, 14, 0], headRot: [6, 0, 0],
  footL: [0.13, 0.46, 0.14], footR: [-0.13, 0.36, 0.26], handR: [-0.38, 1.14, 0.26], knife: [0.3, 0.5, 0.8], handL: [0.38, 1.2, 0.1],
});
def('blockG', {
  hips: [0, 0.74, -0.06], hipsRot: [4, 10, 0], chestRot: [16, 8, 0], headRot: [12, 0, 0],
  footL: [0.16, 0.07, 0.2], footR: [-0.16, 0.07, -0.34], handL: [-0.07, 1.28, 0.3], handR: [0.07, 1.22, 0.34], knife: [0.7, 0.7, 0.1],
  elbowL: [0.6, -0.8, 0.1], elbowR: [-0.6, -0.8, 0.1],
});
def('skidG', {
  hips: [0, 0.58, -0.1], hipsRot: [10, 20, 0], chestRot: [30, 26, 0], headRot: [-2, 0, 0],
  footR: [-0.15, 0.07, 0.48], footL: [0.2, 0.07, -0.36], handL: [0.32, 0.1, 0.24], handR: [-0.36, 0.86, -0.26], knife: [-0.5, 0.5, -0.6],
});
def('crouchG', {
  hips: [0, 0.48, 0], hipsRot: [14, 0, 0], chestRot: [38, 0, 0], headRot: [-4, 0, 0],
  footL: [0.14, 0.07, 0.06], footR: [-0.14, 0.07, -0.06], handL: [0.32, 0.5, -0.3], handR: [-0.32, 0.5, -0.3], knife: [0, 0.3, -1],
});
def('jumpUpG', {
  hips: [0, 0.92, 0], hipsRot: [-10, 0, 0], chestRot: [-16, 0, 0], headRot: [8, 0, 0],
  footL: [0.1, 0.14, -0.14], footR: [-0.1, 0.36, 0.18], handR: [-0.05, 1.86, -0.06], handL: [0.05, 1.8, -0.04], knife: [0, -0.5, 0.85],
  elbowL: [1, 0.2, 0.3], elbowR: [-1, 0.2, 0.3],
});
def('diveG', {
  hips: [0, 0.9, 0], hipsRot: [20, 0, 0], chestRot: [46, 0, 0], headRot: [30, 0, 0],
  footL: [0.15, 0.78, -0.46], footR: [-0.15, 0.62, -0.36], handR: [-0.03, 0.74, 0.48], handL: [0.04, 0.8, 0.46], knife: [0, -1, 0.3],
});
def('landStabG', {
  hips: [0, 0.42, 0], hipsRot: [10, 0, 0], chestRot: [42, 0, 0], headRot: [22, 0, 0],
  footR: [-0.15, 0.07, 0.3], footL: [0.15, 0.07, -0.36], kneeL: [0.1, -1, 0.3], handR: [-0.02, 0.2, 0.44], handL: [0.05, 0.27, 0.42], knife: [0, -1, 0.12],
});
def('riseG', {
  hips: [0, 0.7, 0], hipsRot: [6, 10, 0], chestRot: [16, 14, 0], headRot: [0, 0, -8],
  footR: [-0.15, 0.07, 0.26], footL: [0.16, 0.07, -0.3], handR: [-0.3, 0.9, 0.3], knife: [-0.2, 0.9, 0.4], handL: [0.26, 0.9, 0.0],
});
def('dashReadyG', {
  hips: [0, 0.52, 0.02], hipsRot: [22, 18, 0], chestRot: [50, 24, 0], headRot: [6, 0, 0],
  footR: [-0.14, 0.07, 0.36], footL: [0.16, 0.07, -0.46], handL: [0.2, 0.16, 0.42], handR: [-0.42, 0.9, -0.36], knife: [-0.3, 0.3, -1],
});
def('runA_G', {
  hips: [0, 0.74, 0], hipsRot: [34, 8, 0], chestRot: [58, -6, 0], headRot: [20, 0, 0],
  footL: [0.07, 0.09, 0.52], footR: [-0.07, 0.46, -0.6], handL: [0.3, 0.96, -0.5], handR: [-0.3, 0.98, -0.5], knife: [-0.2, 0.25, -1],
});
def('runB_G', {
  hips: [0, 0.79, 0], hipsRot: [34, 0, 0], chestRot: [58, 0, 0], headRot: [20, 0, 0],
  footL: [0.07, 0.07, -0.05], footR: [-0.07, 0.38, -0.05], handL: [0.3, 0.99, -0.46], handR: [-0.3, 0.94, -0.52], knife: [-0.2, 0.25, -1],
});
POSES.runC_G = P(mirror(POSES.runA_G), { knife: [-0.2, 0.25, -1] }); POSES.runD_G = P(mirror(POSES.runB_G), { knife: [-0.2, 0.25, -1] });
def('lungeG', {
  hips: [0, 0.74, 0.1], hipsRot: [30, 14, 0], chestRot: [48, 30, 0], headRot: [12, 0, 0],
  footR: [-0.1, 0.3, 0.3], footL: [0.12, 0.42, -0.74], handR: [-0.06, 1.08, 1.0], knife: [0, 0.05, 1], handL: [0.34, 0.98, -0.34],
});
def('lungeWindG', { chestRot: [44, -20, 0], handR: [-0.36, 1.0, -0.2], knife: [0, 0.1, 1], handL: [0.2, 1.0, 0.4] }, POSES.lungeG);
def('afterG', {
  hips: [0, 0.62, 0.04], hipsRot: [8, -10, 0], chestRot: [24, -18, 0], headRot: [16, 0, 0],
  footR: [-0.12, 0.07, 0.46], footL: [0.12, 0.07, -0.52], handR: [-0.52, 0.74, 0.14], knife: [-0.5, -0.6, 0.45], handL: [0.3, 0.86, -0.2],
});
def('relaxG', {
  hips: [-0.02, 0.9, 0], hipsRot: [0, 6, -4], chestRot: [-4, 10, 4], headRot: [-6, 0, 10],
  footR: [-0.13, 0.07, 0.06], footL: [0.12, 0.07, -0.04], handR: [-0.32, 1.12, 0.24], knife: [-0.12, 1, 0.15], elbowR: [-0.7, -0.7, 0], handL: [0.26, 0.84, 0.0],
});
