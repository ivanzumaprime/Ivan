'use strict';
/* =====================================================================
   STORY — shot list, camera choreography and transitions, locked to the
   music (129 BPM, 3s→34s of "Hala Madrid"). plan(t) is a pure function.
   ===================================================================== */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const inv = (a, b, x) => clamp((x - a) / (b - a));
const L2 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const E = {
  inOutCubic: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  outCubic: t => 1 - Math.pow(1 - t, 3), inCubic: t => t * t * t, inQuad: t => t * t,
  outExpo: t => t >= 1 ? 1 : 1 - Math.pow(2, -10 * t), inExpo: t => t <= 0 ? 0 : Math.pow(2, 10 * t - 10),
  inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: t => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
};
const PI = Math.PI;

/* ---- music map (librosa analysis of the 31 s excerpt) ---- */
const BEATS = [0.07, 0.49, 0.91, 1.3, 1.76, 2.21, 2.67, 3.13, 3.6, 4.06, 4.5, 4.97, 5.43, 5.9, 6.36, 6.83, 7.29, 7.76, 8.17, 8.64, 9.08, 9.52, 9.96, 10.45, 10.94, 11.45, 11.91, 12.38, 12.84, 13.31, 13.75, 14.21, 14.65, 15.12, 15.58, 16.04, 16.51, 16.97, 17.44, 17.88, 18.34, 18.81, 19.25, 19.71, 20.15, 20.67, 21.13, 21.59, 22.04, 22.48, 22.94, 23.43, 23.87, 24.36, 24.8, 25.26, 25.7, 26.17, 26.66, 27.1, 27.56, 28.05, 28.49, 28.96, 29.42, 29.91, 30.35, 30.77];
const CUT = [0, 3.13, 4.97, 7.04, 9.52, 12.38, 15.58, 17.44, 18.81, 20.15, 21.59, 22.94, 25.26, 28.96, 31];
const ROWPOP = [25.7, 26.17, 26.66, 27.1, 27.56, 28.05, 28.49];
const HITS = [[0.07, .7], [3.13, .7], [4.97, .6], [7.04, 1], [9.52, .4], [12.38, .5], [14.21, .4], [15.58, 1.6], [17.44, .7], [18.81, 1], [20.15, .3], [21.59, .4], [22.94, 1.2], [23.61, 1.5], [25.26, .6], [28.96, 1.2], [30.77, .8], ...ROWPOP.map(t => [t, .35])];
const BREAK = [14.65, 15.58];
function pulse(t) {
  if (t > BREAK[0] && t < BREAK[1]) return 0;
  let b = -1; for (const x of BEATS) { if (x <= t) b = x; else break; }
  return b < 0 ? 0 : Math.exp(-(t - b) * 9);
}
function shake(t) {
  let x = 0, y = 0, r = 0;
  for (const [h, a] of HITS) { if (t < h || t > h + 1) continue; const u = t - h, k = a * Math.exp(-u * 7.5); x += k * Math.sin(u * 61 + h * 3); y += k * Math.cos(u * 53 + h * 7); r += k * Math.sin(u * 41 + h); }
  return [x, y, r];
}

/* ---- per-scene 3D depth range ---- */
window.SCENE_CFG = {
  1: { zn: 2.4, zf: 14 }, 2: { zn: 2.4, zf: 12 }, 3: { zn: 2.6, zf: 6.5 }, 4: { zn: 2.6, zf: 7 }, 5: { zn: 2.4, zf: 8 },
  6: { zn: 2.4, zf: 12 }, 7: { zn: 2.2, zf: 15 }, 8: { zn: 2.0, zf: 15 }, 9: { zn: 2.4, zf: 15 }, 10: { zn: 2.4, zf: 14 },
  11: { zn: 2.4, zf: 7.5 }, 12: { zn: 2.4, zf: 15 }, 13: { zn: 2.6, zf: 10 }, 14: { zn: 2.8, zf: 7 },
};

/* ---- camera builder: orbit around an image-anchored target ---- */
function rotX(v, a) { const c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; }
function rotY(v, a) { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; }
function build(i, o, t) {
  const T = wp(i, o.at[0], o.at[1], 's');
  let off = V3.mul(T, -1); off = rotX(off, -(o.pitch || 0) * DEG); off = rotY(off, (o.yaw || 0) * DEG);
  const pan = o.pan || [0, 0, 0];
  const eye = V3.add(V3.add(T, V3.mul(off, o.k ?? 1)), pan);
  let tgt = V3.add(V3.add(T, pan), o.look || [0, 0, 0]);
  const sh = shake(t), dist = V3.len(V3.sub(T, eye));
  tgt = V3.add(tgt, [sh[0] * dist * .014, sh[1] * dist * .014, 0]);
  let fov = (o.fov || FOV0) * (1 - .012 * pulse(t));
  const roll = ((o.roll || 0) + sh[2] * 1.6) * DEG;
  if (!o.free) fov = safeFov(i, eye, tgt, roll, fov);
  return { eye, tgt, roll, fov, T, dist };
}
// keep the 4 frame corners inside the reconstructed scene (no mirrored borders)
function safeFov(i, eye, tgt, roll, fov) {
  const f = V3.norm(V3.sub(tgt, eye)); const up0 = Math.abs(f[1]) > .98 ? [0, 0, -1] : [0, 1, 0];
  const x0 = V3.norm(V3.cross(f, up0)), y0 = V3.cross(x0, f);
  const up = V3.add(V3.mul(y0, Math.cos(roll)), V3.mul(x0, Math.sin(roll))), rt = V3.norm(V3.cross(f, up));
  const Zb = zOf(i, .12), M = .035;
  const ok = fv => { const th = Math.tan(fv * DEG / 2);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const d = V3.add(f, V3.add(V3.mul(rt, sx * th * ASP), V3.mul(up, sy * th)));
      if (d[2] >= -1e-3) return false;
      const sc = (-Zb - eye[2]) / d[2]; const P = V3.add(eye, V3.mul(d, sc));
      const u = P[0] / Zb / (2 * TANH * ASP) + .5, v = .5 - P[1] / Zb / (2 * TANH);
      if (u < -M || u > 1 + M || v < -M || v > 1 + M) return false;
    } return true; };
  if (ok(fov)) return fov;
  let lo = 2, hi = fov; for (let it = 0; it < 24; it++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
  fov = lo;
  return fov;
}
const mixP = (a, b, m) => { const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[k] ?? (k === 'k' ? 1 : k === 'fov' ? FOV0 : k === 'at' ? b[k] : k === 'look' || k === 'pan' ? [0, 0, 0] : 0), y = b[k] ?? (k === 'k' ? 1 : k === 'fov' ? FOV0 : k === 'at' ? a[k] : k === 'look' || k === 'pan' ? [0, 0, 0] : 0); o[k] = Array.isArray(x) ? x.map((v, j) => lerp(v, y[j], m)) : lerp(x, y, m); } return o; };
const dz = (fov0, k0, k) => 2 * Math.atan(Math.tan(fov0 * DEG / 2) * k0 / k) / DEG; // dolly-zoom fov keeping subject size

const TV = [.607, .165, .985, .375], TVC = [(TV[0] + TV[2]) / 2, (TV[1] + TV[3]) / 2], TVK = TV[2] - TV[0];
const CROP10 = [.16, .03, .79, .385], CROP12 = [.1, .2, .9, .65];

/* ---- camera paths (defined beyond their shot so transitions can borrow them) ---- */
const CAM = {
  1(t) { const p = inv(0, 3.13, t), e = E.inOutCubic(p);
    let o = { at: [.5, lerp(.24, .45, e)], k: lerp(.5, .97, E.outCubic(p)), pitch: lerp(13, 3, e), yaw: lerp(-12, 5, e), roll: lerp(7, 0, e) };
    const q = E.inExpo(inv(2.9, 3.13, t)); // FPV dive into the cup
    return mixP(o, { at: [.5, .2], k: .1, pitch: 0, yaw: 0, roll: -10, fov: 84 }, q); },
  2(t) { const s = t - 3.13, p = inv(0, 1.84, s);
    let o = { at: [.5, .42], k: lerp(.66, 1.0, E.inOutSine(p)), pitch: -7, yaw: lerp(6, -4, p), roll: lerp(-3, 2, p) };
    const q = E.outExpo(inv(3.13, 3.5, t)); o = mixP({ at: [.5, .2], k: .22, pitch: 0, yaw: 0, roll: 12, fov: 82 }, o, q);
    const w = E.inExpo(inv(4.8, 4.97, t)); o.look = [0, w * 7, 0]; o.roll = lerp(o.roll, -25, w); return o; },
  3(t) { const s = t - 4.97, p = inv(0, 2.07, s);
    const o = { at: [.48, .56], k: lerp(.98, .66, E.inOutSine(p)), pitch: 5 * Math.sin(p * PI), yaw: lerp(-4, 4, p), roll: lerp(-30, 0, E.outCubic(p)) };
    const w = 1 - E.outExpo(inv(4.97, 5.17, t)); o.look = [0, -7 * w, 0]; return o; },
  4(t) { const s = t - 7.04, p = inv(0, 2.48, s), e = E.inOutSine(p), k = lerp(.6, 1.28, e);
    return { at: [.46, .5], k, fov: dz(52, .6, k), yaw: lerp(-3, 3, p), pitch: lerp(1, -1, p) }; },
  5(t) { const s = t - 9.52, p = inv(0, 2.86, s);
    return { at: [.5, .47], k: .95, fov: 40, pan: [lerp(-.42, .42, E.inOutSine(p)), 0, 0], yaw: lerp(5, -5, p), pitch: -2 }; },
  6(t) { const s = t - 12.38, p = inv(0, 1.83, s), e = E.inOutSine(p);
    const bh = inv(14.21, 15.58, t);
    return { at: [.5, .6], k: lerp(.9, .72, e) * lerp(1, .82, bh), yaw: lerp(-13, 9, e), pitch: lerp(-5, 2, e), roll: lerp(0, 14, E.inCubic(bh)) }; },
  7(t) { const s = t - 15.58, p = inv(0, 1.86, s), e = E.outCubic(p);
    const o = { at: [.55, .55], k: lerp(.6, .88, e), pitch: -9, roll: lerp(11, -4, e), yaw: lerp(10, -5, p) };
    const w = E.inExpo(inv(17.27, 17.44, t)); o.yaw += 17 * w; o.look = [w * 3.5, 0, 0]; return o; },
  8(t) { const s = t - 17.44, p = inv(0, 1.37, s), k0 = lerp(.95, .62, E.inQuad(p));
    const o = { at: [.62, .5], k: k0, fov: dz(46, .95, k0), yaw: lerp(-6, 3, p), pitch: -2 };
    const w = 1 - E.outExpo(inv(17.44, 17.64, t)); o.yaw -= 17 * w; o.look = [-3.5 * w, 0, 0];
    const z = E.inExpo(inv(18.68, 18.81, t)); o.k = lerp(o.k, .3, z); o.fov = lerp(o.fov, 80, z); return o; },
  9(t) { const s = t - 18.81, p = inv(0, 1.34, s), e = E.outCubic(p);
    const o = { at: [.42, .33], pitch: lerp(-14, 2, e), k: lerp(.7, .95, e), yaw: lerp(10, -5, p), roll: lerp(-6, 0, e) };
    const z = 1 - E.outExpo(inv(18.81, 19.05, t)); o.k = lerp(o.k, .4, z); o.fov = lerp(FOV0, 74, z); return o; },
  10(t) { const s = t - 20.15, p = inv(0, 1.44, s), e = E.inOutSine(p);
    const o = { at: [.47, .3], yaw: lerp(-11, 5, e), k: lerp(.86, .72, e), pitch: -2 };
    const m = E.inOutCubic(inv(21.22, 21.59, t));
    return mixP(o, { at: [(CROP10[0] + CROP10[2]) / 2, (CROP10[1] + CROP10[3]) / 2], k: CROP10[2] - CROP10[0], yaw: 0, pitch: 0 }, m); },
  11(t) { const q = E.inOutCubic(inv(21.64, 22.36, t));
    let o = { at: L2(TVC, [.52, .52], q), k: lerp(TVK, 1.0, q), yaw: lerp(0, -7, q) + 2.5 * inv(22.32, 22.6, t), pitch: lerp(0, -3, q) };
    const r = E.inExpo(inv(22.56, 22.94, t));
    return mixP(o, { at: TVC, k: TVK, yaw: 0, pitch: 0, roll: 0 }, r); },
  12(t) { const b = E.inOutSine(inv(22.94, 23.56, t));
    let o = { at: L2([.5, .425], [.45, .48], b), k: lerp(.8, .78, b), yaw: lerp(0, -5.5, b), pitch: lerp(0, -2, b), roll: lerp(0, 4, b) };
    const w = E.outExpo(inv(23.56, 23.86, t));
    o = mixP(o, { at: [.88, .28], k: .62, yaw: 2, pitch: 0, roll: -6 }, w);
    const d2 = E.inOutCubic(inv(23.8, 24.45, t));
    return mixP(o, { at: [.55, .44], k: 1.0, yaw: -1.5 * (1 - inv(24.45, 25.26, t)), pitch: -1, roll: 0 }, d2); },
  13(t) { const s = t - 25.26, p = inv(0, 3.7, s), e = E.inOutSine(p);
    const o = { at: [.52, .42], yaw: lerp(5, -5, e), k: lerp(.98, .88, e), pitch: lerp(-3, 2, e) };
    const z = E.inExpo(inv(28.74, 28.96, t)); return mixP(o, { at: [.76, .4], k: .12, fov: 86, yaw: 0, pitch: 0 }, z); },
  14(t) { const s = t - 28.96, e = E.outExpo(inv(0, 1.35, s)), late = E.inOutSine(inv(1.2, 2.04, s));
    return { at: [.5, .46], k: lerp(1.22, 1.0, e) * lerp(1, .86, late), roll: 175 * Math.pow(1 - e, 2) - 4 * late, fov: lerp(43, 50, e), pitch: 4 * late, yaw: 5 * late }; },
};
const camOf = (i, t) => build(i, CAM[i](t), t);

/* ---- scene contents ---- */
function lightAt(i, u, v, fwd = 1.5, extra = [0, 0, 0]) { const p = wp(i, u, v); return V3.add(V3.add(p, V3.mul(V3.norm(p), -fwd)), extra); }
function layers(i, cam, o = {}) {
  const base = { scene: i, cam, light: o.light, expo: o.expo, ball: o.ball, def: o.def, off: o.off, rows: o.rows };
  const k = o.kp || '';
  const d = [{ type: 'layer', key: `L${i}b${k}`, layer: 0, ...base }, { type: 'layer', key: `L${i}f${k}`, layer: 1, ...base }];
  if (i === 13) d.push({ type: 'layer', key: `L13r${k}`, layer: 2, ...base });
  return d;
}
function rowsAt(t) { return ROWPOP.map(p => E.outCubic(inv(p, p + .42, t))); }
const flashes = (i, cam, t, region, count, extra = {}) => ({ type: 'parts', key: `F${i}${extra.k || ''}`, kind: 'flash', scene: i, cam, t, region, count, seed: i * 7, size: 1, ...extra });

function sceneDraws(i, t, cam, opt = {}) {
  const d = []; let focus = cam.dist, ap = 9, comp = {};
  const ray = (w, amt) => { const p = project(cam, w); if (p[2] > 0) { comp.rays = amt; comp.rayPos = [p[0], p[1]]; } };
  switch (i) {
    case 1: {
      const T = wp(1, .5, .3), p = inv(0, 3.13, t);
      d.push(...layers(1, cam, { light: { pos: V3.add(T, [lerp(-3, 3, p), 1.6, 2.2]), col: [1, .95, .85], amt: .9, spec: 3, rim: .35 }, def: opt.def }));
      d.push({ type: 'parts', key: 'C1', kind: 'confetti', cam, t: t + 2, boxC: V3.add(T, [0, 0, 1.0]), boxS: [5, 8, 4.5], count: 700, speed: 1.1, size: 1.5, seed: 3 });
      d.push(flashes(1, cam, t, [0, .02, 1, .5], 220));
      ray(wp(1, .5, .02, 'bg'), .45); comp.streak = .9;
      focus = V3.len(V3.sub(V3.lerp(T, wp(1, .5, .6), E.inOutCubic(inv(.4, 2.6, t))), cam.eye)); ap = 11; break;
    }
    case 2: {
      const T = wp(2, .5, .45);
      d.push(...layers(2, cam, { light: { pos: wp(2, .5, .1, 'bg'), col: [.75, .85, 1], amt: .45, rim: 1.1, spec: 1.5 } }));
      d.push({ type: 'parts', key: 'D2', kind: 'dust', cam, t, boxC: V3.add(T, [0, .3, 1.2]), boxS: [3.5, 5, 4], count: 700, size: 1.2, seed: 5 });
      ray(wp(2, .5, .12, 'bg'), .95); comp.streak = 1; ap = 8; break;
    }
    case 3: {
      const T = wp(3, .48, .56);
      d.push(...layers(3, cam, { light: { pos: V3.add(T, [0, 0, 2.2]), col: [1, .9, .8], amt: .35 + .7 * pulse(t), rim: .4, spec: 1.5 } }));
      d.push({ type: 'parts', key: 'S3', kind: 'sparks', cam, t: t - 6.83, orig: V3.add(T, [0, 0, .3]), count: 260, speed: 2.4, size: 1.2, seed: 9 });
      d.push({ type: 'parts', key: 'S3b', kind: 'sparks', cam, t: t - 5.0, orig: V3.add(T, [0, 0, .3]), count: 120, speed: 1.6, size: 1, seed: 19 });
      ap = 10; break;
    }
    case 4: {
      const fl = .55 + .25 * Math.sin(t * 37) * Math.sin(t * 13.3) + .3 * pulse(t);
      d.push(...layers(4, cam, { light: { pos: lightAt(4, .5, .05, 1.2, [0, .6, 0]), col: [.7, .85, 1.1], amt: fl, rim: .5, spec: 1.2 } }));
      d.push({ type: 'parts', key: 'D4', kind: 'dust', cam, t, boxC: wp(4, .5, .4), boxS: [3, 4, 3], count: 400, size: 1, seed: 21 });
      ray(wp(4, .55, .01, 'bg'), .35); comp.tint = [.9, .97, 1.1]; comp.sat = .92; ap = 13; break;
    }
    case 5: {
      d.push(...layers(5, cam, { light: { pos: V3.add(wp(5, .5, .4), [lerp(-3, 3, inv(9.5, 12.4, t)), 2, 2]), col: [1, .95, .9], amt: .5, rim: .3 }, off: opt.off, kp: opt.kp }));
      d.push(flashes(5, cam, t, [0, 0, 1, .55], 320, { fg: true, k: opt.kp }));
      ap = 9; break;
    }
    case 6: {
      const T = wp(6, .5, .62);
      d.push(...layers(6, cam, { light: { pos: V3.add(T, [lerp(-2.5, 2.5, inv(12.3, 14.3, t)), 1.2, 1.8]), col: [1, .97, .9], amt: .85, spec: 3.5, rim: .3 }, def: opt.def, off: opt.off, kp: opt.kp }));
      if (t < 14.5) d.push(flashes(6, cam, t, [.33, .45, .67, .8], 70, { fg: true, size: 1.3, seed: 66, k: opt.kp }));
      if (t < 14.4) d.push(flashes(6, cam, t, [0, 0, 1, .3], 120, { seed: 61, k: 'c' + (opt.kp || '') }));
      ap = 10; break;
    }
    case 7: {
      d.push(...layers(7, cam, { ball: [.61, .82, .109, -t * 11], def: opt.def, light: { pos: lightAt(7, .4, .1, 1, [0, 2, 0]), col: [1, 1, 1], amt: .4, rim: .5 } }));
      d.push({ type: 'parts', key: 'G7', kind: 'grass', cam, t: t - 15.62, orig: wp(7, .6, .86), count: 220, speed: 1.6, size: 1, seed: 71 });
      d.push({ type: 'parts', key: 'S7', kind: 'sparks', cam, t: t - 15.58, orig: wp(7, .5, .5), count: 400, speed: 5, size: 1.6, seed: 72 });
      d.push(flashes(7, cam, t, [0, 0, 1, .48], 180));
      ray(wp(7, .38, .01, 'bg'), .4); ap = 10; break;
    }
    case 8: {
      d.push(...layers(8, cam, { ball: [.555, .72, .068, -t * 14], light: { pos: lightAt(8, .7, .1, 1, [0, 2, 0]), amt: .35, rim: .4 } }));
      d.push(flashes(8, cam, t, [.3, 0, 1, .45], 160));
      d.push({ type: 'parts', key: 'D8', kind: 'dust', cam, t, boxC: wp(8, .6, .5), boxS: [3, 4, 5], count: 300, size: 1, seed: 81 });
      focus = V3.len(V3.sub(wp(8, .72, .35), cam.eye)); ap = 12; break;
    }
    case 9: {
      const T = wp(9, .42, .33);
      d.push(...layers(9, cam, { light: { pos: wp(9, .18, .05, 'bg'), col: [1, .92, .8], amt: .5, rim: .9, spec: 1.5 } }));
      d.push({ type: 'parts', key: 'C9', kind: 'confetti', cam, t: t - 17, boxC: V3.add(T, [0, 0, 1.2]), boxS: [5, 8, 5], count: 600, speed: 1, size: 1.5, seed: 91 });
      d.push(flashes(9, cam, t, [0, 0, 1, .5], 220));
      ray(wp(9, .18, .04, 'bg'), .65); comp.streak = 1; ap = 10; break;
    }
    case 10: {
      d.push(...layers(10, cam, { light: { pos: V3.add(wp(10, .47, .25), [lerp(2.5, -2.5, inv(20, 21.6, t)), 1, 1.5]), col: [1, .85, .9], amt: .55, rim: .7, spec: 1.5 } }));
      d.push({ type: 'parts', key: 'D10', kind: 'dust', cam, t, boxC: V3.add(wp(10, .5, .3), [0, 0, 1]), boxS: [4, 5, 3], count: 400, size: 1.3, seed: 101 });
      d.push(flashes(10, cam, t, [0, 0, 1, .5], 200));
      focus = V3.len(V3.sub(wp(10, .33, .17), cam.eye)); ap = 10; break;
    }
    case 11: {
      d.push(...layers(11, cam, { light: { pos: lightAt(11, .3, .04, 1, [0, .5, 0]), col: [.8, .9, 1.1], amt: .5, rim: .5 } }));
      const corners = [[TV[0], TV[1]], [TV[2], TV[1]], [TV[2], TV[3]], [TV[0], TV[3]]].map(([u, v]) => V3.mul(wp(11, u, v, 'bg'), .985));
      const show12 = t > 22.5, stat = t > 22.42 && t < 22.6 ? .85 : 0;
      d.push({ type: 'quad', key: 'TV', cam, corners, img: show12 ? 12 : 10, crop: show12 ? CROP12 : CROP10, bright: 1.05, stat, t });
      d.push({ type: 'parts', key: 'D11', kind: 'dust', cam, t, boxC: wp(11, .4, .4), boxS: [3, 4, 3], count: 350, size: 1, seed: 111 });
      ray(wp(11, .3, .03, 'bg'), .4); comp.tint = [.94, .98, 1.08];
      focus = V3.len(V3.sub(V3.lerp(wp(11, TVC[0], TVC[1], 'bg'), wp(11, .5, .6), E.inOutSine(inv(21.7, 22.3, t)) * (1 - inv(22.56, 22.8, t))), cam.eye)); ap = 10; break;
    }
    case 12: {
      const foot = wp(12, .575, .54), ball = wp(12, .93, .25, 'bg');
      const bt = t < 23.61 ? .12 + (t - 22.94) * .06 : .16 + (t - 23.61);
      d.push(...layers(12, cam, { light: { pos: V3.add(foot, [1.5, 2, 1.5]), amt: .45, rim: .12, spec: 1.5 } }));
      d.push({ type: 'parts', key: 'S12a', kind: 'sparks', cam, t: bt, orig: foot, count: 260, speed: 2.2, size: 1.2, seed: 121 });
      d.push({ type: 'parts', key: 'S12b', kind: 'sparks', cam, t: t - 23.61, orig: ball, count: 500, speed: 5, size: 1.8, seed: 122 });
      d.push(flashes(12, cam, t, [0, 0, 1, .45], t > 23.6 ? 400 : 220));
      const bp = project(cam, ball);
      if (t > 23.61) { comp.shock = [bp[0], bp[1]]; comp.shockR = (t - 23.61) * 1.4; comp.shockA = clamp(1 - (t - 23.61) / .7); }
      focus = V3.len(V3.sub(t < 23.6 ? wp(12, .42, .5) : ball, cam.eye)); ap = 12; break;
    }
    case 13: {
      d.push(...layers(13, cam, { rows: rowsAt(t), light: { pos: V3.add(wp(13, .75, .4), [0, 0, 2]), col: [.6, 1, .7], amt: .5, rim: .8, spec: 1.5 } }));
      d.push(flashes(13, cam, t, [0, 0, 1, 1], 120));
      focus = V3.len(V3.sub(wp(13, .55, .35), cam.eye)); ap = 5; break;
    }
    case 14: {
      const C = wp(14, .5, .5, 'bg');
      d.push(...layers(14, cam, { light: { pos: V3.add(C, [lerp(-3, 3, inv(29.5, 31, t)), 1, 2]), col: [1, .9, .95], amt: .45, rim: .9, spec: 1.2 } }));
      d.push({ type: 'parts', key: 'C14', kind: 'confetti', cam, t: t - 27.5, boxC: V3.add(C, [0, 0, 2]), boxS: [5, 8, 4], count: 700, speed: 1, size: 1.4, seed: 141 });
      d.push({ type: 'parts', key: 'S14', kind: 'sparks', cam, t: t - 29.25, orig: V3.add(C, [0, 0, .4]), count: 500, speed: 3.5, size: 1.5, seed: 142 });
      d.push(flashes(14, cam, t, [0, 0, 1, 1], 120));
      ray(C, .25 + .3 * inv(29.4, 30.2, t)); ap = 7; break;
    }
  }
  return { draws: d, focus, ap, comp };
}

/* ---- frame planner ---- */
function base(t) {
  const pl = pulse(t);
  return { expo: 1 + .05 * pl, ab: .0022 + .006 * pl, flash: 0, bloom: .5, streak: .5 };
}
function single(i, t, opt) { const cam = opt && opt.cam || camOf(i, t); const s = sceneDraws(i, t, cam, opt || {}); return { tg: { draws: s.draws, focus: s.focus, ap: s.ap, clear: [0, 0, 0] }, comp: s.comp, cam }; }
function shotAt(t) { let i = 1; while (i < 14 && t >= CUT[i]) i++; return i; }

window.STORY = {
  plan(t) {
    t = clamp(t, 0, 30.999);
    let comp = base(t), targets;
    const i = shotAt(t);
    if (t >= 6.83 && t < 7.8) { // ---- glass shatter 3 -> 4
      const c3 = camOf(3, Math.min(t, 7.04)), r = [];
      let foc = c3.dist, ap = 9;
      if (t >= 7.04) { const s4 = single(4, t); r.push(...s4.tg.draws); foc = s4.tg.focus; ap = 13; Object.assign(comp, s4.comp); }
      const s3 = sceneDraws(3, t, c3);
      r.push(Object.assign({ type: 'shards', key: 'SH', scene: 3, cam: c3, p: t < 7.04 ? 0 : (t - 7.04) / .72, imp: [.48, .56], crack: inv(6.83, 7.04, t), clearDepth: t >= 7.04 }));
      r.push(...s3.draws.filter(d => d.type === 'parts'));
      targets = [{ draws: r, focus: foc, ap }];
      comp.flash = t >= 7.04 ? Math.exp(-(t - 7.04) * 10) * .55 : 0;
    } else if (t >= 9.22 && t < 9.84) { // ---- particle disintegration 4 -> 5
      const e = inv(9.24, 9.82, t);
      targets = [{ draws: [{ type: 'points', key: 'PT', a: 4, b: 5, camA: camOf(4, Math.min(t, 9.52)), camB: camOf(5, Math.max(t, 9.52)), e }], focus: 4, ap: 4, clear: [.005, .01, .03] }];
      comp.bloom = 1.1; comp.streak = 1;
    } else if (t >= 12.08 && t < 12.7) { // ---- continuous truck 5 -> 6 (one world)
      const GAP = 2.75, m = E.inOutCubic(inv(12.08, 12.7, t));
      const c5 = camOf(5, t), c6 = camOf(6, t), sh = [GAP, 0, 0];
      const cam = { eye: V3.lerp(c5.eye, V3.add(c6.eye, sh), m), tgt: V3.lerp(c5.tgt, V3.add(c6.tgt, sh), m), roll: lerp(c5.roll, c6.roll, m), fov: lerp(c5.fov, c6.fov, m) };
      const a = sceneDraws(5, t, cam, { kp: 'T' }), b = sceneDraws(6, t, cam, { off: sh, kp: 'T' });
      targets = [{ draws: [...a.draws, ...b.draws], focus: lerp(c5.dist, c6.dist, m), ap: 9 }];
    } else if (t >= 19.92 && t < 20.4) { // ---- rack-focus dissolve 9 -> 10
      const m = E.inOutSine(inv(19.92, 20.4, t));
      const a = single(9, t), b = single(10, t);
      targets = [{ ...a.tg, focus: lerp(a.tg.focus, a.tg.focus * .35, m), ap: lerp(10, 26, m), maxc: 34 }, { ...b.tg, focus: lerp(b.tg.focus * .35, b.tg.focus, m), ap: lerp(26, 15, m), maxc: 34 }];
      comp.mode = 1; comp.mix = m; comp.leak = Math.sin(m * PI) * .9; comp.rays = 0;
    } else if (t >= 25.02 && t < 25.64) { // ---- split-flap 12 -> 13
      const a = single(12, t), b = single(13, t);
      targets = [a.tg, b.tg]; comp.mode = 2; comp.slab = inv(25.04, 25.62, t); comp.streak = .3;
    } else {
      let opt = {};
      if (i === 6 && t >= 14.21) { // gravitational collapse
        opt.def = { mode: 1, p: E.inCubic(inv(14.21, 15.1, t)), c: wp(6, .5, .62), r: 4.2, ax: [0, 0, 1] };
      }
      if (i === 7 && t < 16.1) opt.def = { mode: 1, p: 1 - E.outExpo(inv(15.58, 16.05, t)), c: wp(7, .52, .5), r: 4.8, ax: [0, 0, -1] };
      const s = single(i, t, opt);
      targets = [s.tg]; Object.assign(comp, s.comp);
      if (i === 6 && t >= 14.21) {
        const p = inv(14.21, 15.1, t), sp = project(s.cam, wp(6, .5, .62));
        comp.bh = [sp[0], sp[1]]; comp.bhs = E.inCubic(p) * 1.2 + (t > 15.1 ? .6 : 0);
        comp.bhr = t < 15.1 ? .004 + .05 * Math.sin(Math.min(p, 1) * PI * .5) : lerp(.054, .006, E.inCubic(inv(15.1, 15.56, t)));
        comp.bhglow = .6 + .6 * p + .4 * Math.sin(t * 40) * inv(15.1, 15.5, t);
        comp.expo *= lerp(1, .55, inv(14.6, 15.2, t)); comp.rays = 0; comp.streak = 1.4;
      }
    }
    // ---- global punctuation ----
    const imp = (t0, dur, inv0) => { if (t >= t0 && t < t0 + dur) { comp.impact = 1; comp.impInv = t < t0 + inv0 ? 1 : 0; comp.flash = 0; comp.expo = 1.15; } };
    comp.flash += t < .35 ? Math.pow(1 - t / .35, 2) : 0;                               // open from white on the first hit
    comp.flash += Math.exp(-Math.abs(t - 3.13) * 14) * .85; comp.zoomBlur = Math.exp(-Math.abs(t - 3.13) * 10) * .35;
    if (t >= 15.58) { const u = t - 15.58; comp.flash += Math.exp(-u * 7) * .9; comp.zoomBlur += Math.exp(-u * 5) * .4;
      if (u < .8) { comp.shock = [.5, .5]; comp.shockR = u * 1.7; comp.shockA = clamp(1 - u / .8) * 1.3; } }
    imp(18.81, .085, .035); comp.flash += t >= 18.895 ? Math.exp(-(t - 18.895) * 12) * .5 : 0;
    comp.flash += Math.exp(-Math.abs(t - 21.59) * 16) * .7;
    comp.flash += Math.exp(-Math.abs(t - 22.94) * 13) * .95; comp.zoomBlur += Math.exp(-Math.abs(t - 22.94) * 9) * .45;
    imp(23.61, .07, .0); if (t >= 23.68) { comp.flash += Math.exp(-(t - 23.68) * 9) * .4; comp.ab += .04 * Math.exp(-(t - 23.61) * 5); }
    comp.flash += Math.exp(-Math.abs(t - 28.96) * 11) * 1.0; comp.zoomBlur += Math.exp(-Math.abs(t - 28.96) * 8) * .4;
    comp.flash += t >= 30.77 ? Math.exp(-(t - 30.77) * 8) * .6 : 0;
    comp.fade = 1 - E.inQuad(inv(30.8, 31, t));
    for (const r of ROWPOP) comp.expo += .07 * Math.exp(-Math.max(0, t - r) * 10) * (t >= r ? 1 : 0);
    comp.zoomC = [.5, .5];
    return { targets, comp };
  },
};
