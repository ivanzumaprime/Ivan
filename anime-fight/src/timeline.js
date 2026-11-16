// Storyboard + choreography. The whole film is a pure function of time:
// each shot's update(tau, S, F, t) poses the characters, describes live FX and fills the frame description F.
import { POSES, P, evalTrack } from './poses.js';
import { ease, lerp, ramp, clamp, kf, smoothstep, noise1, stepTime } from './util.js';

export const DURATION = 30;
export const SHOTS = [];
const shot = (id, start, end, update) => SHOTS.push({ id, start, end, update });
export function shotAt(t) {
  for (const s of SHOTS) if (t >= s.start && t < s.end) return s;
  return SHOTS[SHOTS.length - 1];
}

// ---------------- helpers ----------------
const BY = 90, GY = -90; // boy faces +X, girl faces -X
const A = (name, pos, yaw, over = {}) => P(POSES[name], { ...over, root: { pos, yaw, ...(over.root || {}) } });
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const drift = (t, amp = 0.012, seed = 0) => [noise1(t * 0.7, seed + 1) * amp, noise1(t * 0.6, seed + 2) * amp, 0];

function idle(p, t, amt = 1) {
  const s = Math.sin(t * 2.4), c = Math.sin(t * 1.3 + 1);
  return P(p, {
    hips: [p.hips[0], p.hips[1] - 0.006 * amt * (s + 1), p.hips[2]],
    chestRot: [p.chestRot[0] + 1.6 * amt * s, p.chestRot[1], p.chestRot[2] + 0.6 * amt * c],
    handL: [p.handL[0], p.handL[1] + 0.008 * amt * s, p.handL[2]],
    handR: [p.handR[0], p.handR[1] + 0.008 * amt * s, p.handR[2]],
  });
}
function setPose(ch, p) { ch.setPose(p); ch.root.updateMatrixWorld(true); return p; }
// stepped body pose ("on twos") + smooth root trajectory
function play(ch, track, tau, fps = 12, idleAmt = 0) {
  const ts = stepTime(tau, fps);
  let p = evalTrack(track, ts);
  if (idleAmt) p = idle(p, ts, idleAmt);
  return setPose(ch, { ...p, root: evalTrack(track, tau).root });
}
const cycCache = {};
function cyc(k, c) {
  const key = k + c;
  return (cycCache[key] ||= [[0, POSES['runA_' + k], 'linear'], [c * 0.25, POSES['runB_' + k], 'linear'], [c * 0.5, POSES['runC_' + k], 'linear'], [c * 0.75, POSES['runD_' + k], 'linear'], [c, POSES['runA_' + k], 'linear']]);
}
function runPose(k, tau, c, pos, yaw, fps = 20, over = {}) {
  const ts = stepTime(tau, fps);
  const p = evalTrack(cyc(k, c), ((ts % c) + c) % c);
  const bob = Math.abs(Math.sin((ts / c) * Math.PI * 2)) * 0.05;
  return P(p, { ...over, root: { pos: [pos[0], pos[1] + bob, pos[2]], yaw, ...(over.root || {}) } });
}
function face(ch, keys, tau) {
  let name = keys[0][1];
  for (const k of keys) if (tau >= k[0]) name = k[1];
  ch.setFace(name);
}
function boyAura(S, amt, t, o = {}) {
  if (amt <= 0.01) return;
  S.fx.aura(S.boy, amt, Math.floor(t * 15), o);
  S.boy.uniforms.uGlowAmt.value = Math.min(0.55, amt * 0.4);
  const c = S.jw(S.boy, 'chest');
  S.fx.glow([c.x, c.y, c.z], 1.4 + amt * 0.8, [0.1, 0.8, 0.36], 0.1 * Math.min(amt, 1.5));
}
// Hand-drawn style impact frame: flat silhouettes on a blank field, alternating black/white, with focus lines
function impactLook(S, F, i, { center = [0.5, 0.5], light = [1, 1, 1], thr = 0.5 } = {}) {
  const inv = i % 2 === 1, dark = [0.03, 0.01, 0.06];
  const v = F.views[0];
  v.env = false; v.backdrop = { mode: 1, time: i * 0.1, a: '#ffffff', b: '#ffffff', c: '#ffffff', dens: 60, center };
  S.boy.uniforms.uSil.value = 1; S.girl.uniforms.uSil.value = 1;
  S.boy.uniforms.uGlowAmt.value = 0; S.girl.uniforms.uGlowAmt.value = 0;
  F.post.impact = 1; F.post.impThr = thr; F.post.impA = inv ? dark : light; F.post.impB = inv ? light : dark;
  F.post.lines = 1; F.post.linesCol = inv ? light : dark; F.post.linesSeed = i + 3; F.post.linesInner = 0.3; F.post.linesC = center;
  F.post.vig = 0; F.post.chroma = 0;
}
// white flash, then n alternating impact frames. Returns true while active.
function impactFrames(S, F, a, { flashDur = 0.05, n = 3, each = 0.0667, ...look } = {}) {
  if (a < 0) return false;
  if (a < flashDur) { F.post.flash = 1; return true; }
  const i = Math.floor((a - flashDur) / each);
  if (i >= n) return false;
  impactLook(S, F, i, look);
  return true;
}
const LIGHT_BACK = [0.55, 0.45, -0.6];

// =====================================================================================
// S1  0.0 - 3.2   Establishing: crane down from the burning skyline to an over-the-shoulder stand-off
// =====================================================================================
shot('S1', 0, 3.2, (tau, S, F, t) => {
  play(S.boy, [[0, A('standB', [-5, 0, 0], BY)]], tau, 12, 1);
  play(S.girl, [[0, A('standG', [5, 0, 0], GY)]], tau, 12, 1);
  S.boy.setFace('serious'); S.girl.setFace('grin');
  const k = ease.inOutCubic(ramp(0.0, 2.75, tau));
  F.views[0] = {
    pos: mix3([-9.2, 10.5, 4.2], [-6.9, 1.62, 0.5], k), target: mix3([6, 15.5, -18], [5, 1.2, -0.38], k),
    fov: lerp(44, 29, k), shake: drift(t, 0.01),
  };
});

// =====================================================================================
// S2  3.2 - 5.4   Girl close-up: knife raised beside her face, grin widens
// =====================================================================================
shot('S2', 3.2, 5.4, (tau, S, F, t) => {
  const g0 = A('standG', [5, 0, 0], GY, { headRot: [2, -14, 8] });
  const g1 = A('knifeUpG', [5, 0, 0], GY, { headRot: [4, -16, -10] });
  const g2 = A('knifeUpG', [5, 0, 0], GY, { headRot: [8, -18, -14], chestRot: [10, -4, -6] });
  play(S.girl, [[0, g0], [0.3, g0], [0.85, g1, 'outBack'], [1.3, g1], [2.2, g2, 'inOut']], tau, 12, 0.6);
  play(S.boy, [[0, A('standB', [-5, 0, 0], BY)]], tau, 12, 0);
  face(S.girl, [[0, 'neutral'], [0.5, 'grin'], [1.45, 'crazy']], tau);
  const k = ease.out(ramp(0, 2.2, tau));
  F.views[0] = { pos: mix3([3.5, 1.2, -0.7], [3.78, 1.27, -0.58], k), target: mix3([5, 1.33, -0.03], [5, 1.37, -0.03], k), fov: 31, light: [0.55, 0.5, 0.7], shake: drift(t, 0.006), boy: false };
  // knife glint
  const tip = S.knifeTip();
  { const a = tau - 1.0; if (a > 0 && a < 0.4) S.fx.billboard([tip.x, tip.y - 0.05, tip.z], 0.2 * Math.sin((a / 0.4) * Math.PI), { mode: 1, n: 4, seed: 0.5, color: [1.5, 1.5, 1.6], depthTest: false }); }
  F.post.vig = 0.42;
});

// =====================================================================================
// S3  5.4 - 7.6   Boy: clenched fist -> tilt up to the face, lightning starts to crackle
// =====================================================================================
shot('S3', 5.4, 7.6, (tau, S, F, t) => {
  const hr = { headRot: [8, -14, 0] };
  play(S.boy, [[0, A('standB', [-5, 0, 0], BY, hr)], [0.5, A('clenchB', [-5, 0, 0], BY, hr), 'inOut'], [1.45, A('clenchB', [-5, 0, 0], BY, hr)], [1.85, A('guardB', [-5, 0, 0], BY, { headRot: [8, -10, 0] }), 'outBack']], tau, 12, 0.6);
  play(S.girl, [[0, A('knifeUpG', [5, 0, 0], GY)]], tau, 12, 0);
  face(S.boy, [[0, 'serious'], [1.8, 'grit']], tau);
  const amt = ramp(0.3, 1.3, tau) * 0.55 + smoothstep(1.7, 2.0, tau) * 0.35;
  boyAura(S, amt, t);
  const k = ease.inOutCubic(ramp(0.5, 1.45, tau));
  F.views[0] = {
    pos: mix3([-3.2, 1.06, 1.0], [-3.45, 1.26, 0.8], k), target: mix3([-5, 1.02, 0.12], [-5, 1.42, 0.0], k),
    fov: lerp(31, 29, k), light: [0.5, 0.55, 0.65], shake: drift(t, 0.006), girl: false,
  };
  F.post.vig = 0.42;
});

// =====================================================================================
// S4  7.6 - 10.0  The charge: diagonal split screen, both sprint against speed-line backdrops
// =====================================================================================
shot('S4', 7.6, 10.0, (tau, S, F, t) => {
  const D = 2.4, u = tau / D;
  const xb = lerp(-9.5, -1.9, u), xg = lerp(9.5, 1.9, u);
  setPose(S.boy, runPose('B', tau, 0.34, [xb, 0, 0], BY, 20, { headRot: [8, -16, 0] }));
  setPose(S.girl, runPose('G', tau + 0.1, 0.3, [xg, 0, 0], GY, 20, { headRot: [18, 18, 0] }));
  S.boy.setFace('grit'); S.girl.setFace('crazy');
  boyAura(S, 0.7, t);
  for (let i = 0; i < 17; i++) {
    const ts = i * 0.15, a = tau - ts;
    S.fx.puffs(a, { pos: [lerp(-9.5, -1.9, ts / D) - 0.35, 0, 0.1], n: 4, speed: 2.2, size: 0.12, life: 0.42, seed: i + 1, dir: [-1, 0], spread: 0.5 });
    S.fx.puffs(a, { pos: [lerp(9.5, 1.9, ts / D) + 0.35, 0, 0.1], n: 4, speed: 2.2, size: 0.12, life: 0.42, seed: i + 40, dir: [1, 0], spread: 0.5 });
  }
  const st = stepTime(t, 20);
  F.views[0] = {
    pos: [xg - 2.5, 1.1, 3.2], target: [xg - 0.35, 0.22, 0], fov: 36, env: false, light: [-0.4, 0.6, 0.7],
    backdrop: { mode: 0, angle: 0, time: st, speed: -5, a: '#2a0f52', b: '#b02a66', c: '#ffc9dc', dens: 46 },
  };
  F.views[1] = {
    pos: [xb + 2.5, 1.2, 3.2], target: [xb + 0.35, 1.5, 0], fov: 36, env: false, light: [0.4, 0.6, 0.7],
    backdrop: { mode: 0, angle: 0, time: st, speed: 5, a: '#06302e', b: '#11896a', c: '#d2ffe8', dens: 46 },
  };
  F.post.split = 1; F.post.splitP = [0.5, 0.5, -17, 0.011];
  F.post.flash = Math.max(1 - ramp(0, 0.1, tau), ramp(2.28, 2.4, tau));
  F.post.vig = 0.2;
});

// =====================================================================================
// S5  10.0 - 11.0  First clash: fist against blade, impact frames, shock ring
// =====================================================================================
shot('S5', 10.0, 11.0, (tau, S, F, t) => {
  const HIT = 0.12;
  const hb = { headRot: [6, -18, 0] }, hg = { headRot: [6, 22, 0] };
  // hit-stop: characters freeze for a beat after contact
  play(S.boy, [[0, A('dashB', [-1.4, 0.06, 0], BY, hb)], [HIT, A('hookHitB', [-0.75, 0, 0], BY, hb), 'linear'], [0.44, A('hookHitB', [-0.75, 0, 0], BY, hb)], [0.78, A('guardLowB', [-1.0, 0, 0], BY, hb), 'outCubic'], [1.0, A('guardB', [-1.02, 0, 0], BY, hb)]], tau, 15);
  play(S.girl, [[0, A('slashWindG', [1.4, 0, 0], GY, hg)], [HIT, A('slashMidG', [0.74, 0, 0], GY, hg), 'linear'], [0.44, A('slashMidG', [0.74, 0, 0], GY, hg)], [0.78, A('guardG', [1.0, 0, 0], GY, hg), 'outCubic'], [1.0, A('guardG', [1.02, 0, 0], GY, hg)]], tau, 15);
  face(S.boy, [[0, 'shout'], [0.6, 'grit']], tau); face(S.girl, [[0, 'shout'], [0.6, 'grin']], tau);
  boyAura(S, 0.8, t);
  const C = [0.0, 1.14, 0.0];
  const a = tau - HIT;
  const b = a - 0.25; // colour returns after the impact frames: burst, ring, dust
  S.fx.star(b, { pos: [C[0], C[1], 0.3], size: 1.25, dur: 0.3, n: 11, seed: 5 });
  S.fx.ring(b, { pos: [0, 0, 0], radius: 5.5, dur: 0.55 });
  S.fx.ring(b - 0.06, { pos: [0, 0, 0], radius: 3.4, dur: 0.5, color: [0.6, 1.3, 0.9] });
  S.fx.puffs(b, { pos: [0, 0, -0.3], n: 14, speed: 5.5, size: 0.15, life: 0.75, seed: 3 });
  S.fx.debris(b, { pos: [0, 0.05, 0], n: 14, speed: 4, up: 4.5, size: 0.07, seed: 4 });
  // feet skid dust while they are pushed apart
  S.fx.puffs(tau - 0.5, { pos: [-1.0, 0, 0.1], n: 6, speed: 1.6, size: 0.12, life: 0.5, seed: 8, dir: [1, 0], spread: 0.6 });
  S.fx.puffs(tau - 0.5, { pos: [1.0, 0, 0.1], n: 6, speed: 1.6, size: 0.12, life: 0.5, seed: 9, dir: [-1, 0], spread: 0.6 });
  if (a >= 0 && a < 0.32) { // sparks crawling between fist and blade
    const st = Math.floor(t * 20);
    for (let i = 0; i < 4; i++) S.fx.bolt({ x: C[0], y: C[1], z: 0 }, { x: C[0] + (noise1(st + i, 3) * 0.9), y: C[1] + noise1(st + i, 4) * 0.9, z: noise1(st + i, 5) * 0.5 }, { seed: st * 7 + i, width: 0.012, jitter: 0.2 });
  }
  const punch = ease.outExpo(ramp(HIT, HIT + 0.25, tau));
  F.views[0] = {
    pos: [0.9, 0.95, 4.2 + punch * 0.5], target: [0, 1.1, 0], fov: lerp(36, 42, punch),
    shake: S.shake(tau, HIT + 0.25, 0.14, 0.55), roll: lerp(-4, 0, punch),
  };
  if (tau < HIT) { F.post.lines = 0.85; F.post.linesCol = [1, 1, 1]; F.post.linesSeed = Math.floor(t * 15); F.post.linesInner = 0.34; }
  F.post.chroma = 0.02 * (1 - ramp(0.25, 0.6, a)) * (a > 0 ? 1 : 0);
  impactFrames(S, F, a, { n: 3, center: [0.5, 0.55] });
  F.post.flash = Math.max(F.post.flash, 1 - ramp(0, 0.05, tau));
});

// =====================================================================================
// S6  11.0 - 15.6  The exchange (two camera set-ups over one continuous choreography)
// =====================================================================================
const hb6 = { headRot: [6, -14, 0] }, hg6 = { headRot: [6, 20, 0] };
const B6 = (n, x, y = 0, o = {}) => A(n, [x, y, 0], BY, { ...hb6, ...o });
const G6 = (n, x, y = 0, o = {}) => A(n, [x, y, 0], GY, { ...hg6, ...o });
const boy6 = [
  [0, B6('guardB', -1.02)], [0.2, B6('guardB', -0.7), 'outCubic'], [0.34, B6('guardB', -0.7)],
  [0.46, B6('swayBackB', -0.78), 'outCubic'], [0.6, B6('guardLowB', -0.74)], [0.7, B6('guardLowB', -0.72)],
  [0.8, B6('duckB', -0.7), 'outCubic'], [0.98, B6('hookWindB', -0.68)],
  [1.1, B6('hookHitB', -0.4), 'outExpo'], [1.32, B6('hookHitB', -0.38)],
  [1.5, B6('guardB', -0.34)], [1.6, B6('guardB', -0.34)],
  [1.68, B6('parryB', -0.34), 'outCubic'], [1.88, B6('parryB', -0.34)],
  [2.0, B6('kickWindB', -0.26), 'inOut'], [2.24, B6('kickWindB', -0.2)],
  [2.38, B6('kickHitB', -0.12), 'in'], [2.56, B6('kickHitB', -0.12)], [2.8, B6('kickHoldB', -0.12)],
  [3.25, B6('guardB', -0.2), 'inOut'], [4.6, B6('guardLowB', -0.2)],
];
const girl6 = [
  [0, G6('guardG', 1.02)], [0.2, G6('guardG', 0.7), 'outCubic'],
  [0.27, G6('slashWindG', 0.7), 'out'], [0.36, G6('slashWindG', 0.7)],
  [0.42, G6('slashMidG', 0.64), 'linear'], [0.48, G6('slashEndG', 0.62), 'linear'], [0.6, G6('slashEndG', 0.62)],
  [0.67, G6('slash2WindG', 0.62)], [0.74, G6('slash2MidG', 0.6), 'linear'], [0.8, G6('slash2EndG', 0.6), 'linear'], [0.96, G6('slash2EndG', 0.6)],
  [1.04, G6('guardG', 0.62)],
  [1.13, G6('hopBackG', 0.9, 0.24), 'out'], [1.27, G6('hopBackG', 1.3, 0.28), 'linear'], [1.4, G6('guardG', 1.5, 0), 'in'],
  [1.5, G6('stabWindG', 1.48)], [1.58, G6('stabWindG', 1.48)],
  [1.68, G6('stabG', 1.0), 'outExpo'], [1.9, G6('stabG', 1.0)],
  [2.02, G6('guardG', 1.05)], [2.24, G6('guardG', 1.05)],
  [2.34, G6('blockG', 1.05), 'out'], [2.56, G6('blockG', 1.08)],
  [3.3, G6('skidG', 4.2), 'outCubic'], [3.75, G6('skidG', 4.3, 0, { headRot: [-14, 16, 0] })], [4.1, G6('skidG', 4.3, 0, { headRot: [-18, 16, 0] })],
  [4.6, G6('crouchG', 4.3, 0, { headRot: [-22, 10, 0] }), 'inOut'],
];
function seq6(tau, S, F, t) {
  play(S.boy, boy6, tau, 15); play(S.girl, girl6, tau, 15);
  face(S.boy, [[0, 'serious'], [0.4, 'surprised'], [0.95, 'shout'], [1.4, 'grit'], [2.0, 'shout'], [2.9, 'serious']], tau);
  face(S.girl, [[0, 'grin'], [0.27, 'crazy'], [1.08, 'surprised'], [1.5, 'shout'], [2.0, 'focus'], [2.34, 'surprised'], [3.7, 'grin'], [4.1, 'crazy']], tau);
  boyAura(S, 0.45 + 0.5 * smoothstep(0.95, 1.1, tau) * (1 - smoothstep(1.3, 1.6, tau)) + 0.7 * smoothstep(2.0, 2.38, tau) * (1 - smoothstep(2.7, 3.2, tau)), t);
  const pink = [1.0, 0.3, 0.62], green = [0.3, 1.2, 0.6];
  // girl's two slashes (horizontal, then rising backhand)
  S.fx.slash(tau - 0.39, { pos: [0.66, 1.2, 0], rot: [-90, 0, 0], radius: 1.05, a0: 100, a1: 262, dur: 0.26, width: 0.42, color: pink });
  S.fx.slash(tau - 0.71, { pos: [0.62, 1.12, 0], rot: [-58, 0, 0], radius: 1.08, a0: 262, a1: 96, dur: 0.26, width: 0.42, color: pink });
  // boy's hook
  S.fx.slash(tau - 1.02, { pos: [-0.42, 1.1, 0], rot: [-90, 0, 0], radius: 0.78, a0: 268, a1: 372, dur: 0.22, width: 0.3, color: green });
  // stab streak + parry spark
  S.fx.star(tau - 1.69, { pos: [0.02, 1.2, 0.22], size: 0.7, dur: 0.22, n: 8, seed: 7 });
  S.fx.puffs(tau - 1.4, { pos: [1.5, 0, 0], n: 6, speed: 1.4, size: 0.1, life: 0.4, seed: 21 });
  // roundhouse kick
  S.fx.slash(tau - 2.22, { pos: [-0.14, 1.16, 0], rot: [-90, 0, 0], radius: 1.02, a0: 236, a1: 368, dur: 0.26, width: 0.55, color: green });
  const k = tau - 2.38;
  S.fx.star(k, { pos: [0.74, 1.2, 0.3], size: 0.85, dur: 0.3, n: 10, seed: 9, color: [1.0, 1.3, 1.05] });
  S.fx.ring(k, { pos: [0.74, 1.2, 0], radius: 2.6, dur: 0.4, y: 0, tilt: [0, 0, 90], color: [0.8, 1.4, 1.0] });
  S.fx.puffs(k, { pos: [0.9, 0, 0], n: 10, speed: 3.5, size: 0.15, life: 0.6, seed: 22 });
  // skid dust trail
  for (let i = 0; i < 10; i++) {
    const ts = 2.6 + i * 0.07;
    const x = evalTrack(girl6, ts).root.pos[0];
    S.fx.puffs(tau - ts, { pos: [x - 0.35, 0, 0.05], n: 5, speed: 2.0, size: 0.13, life: 0.6, seed: 30 + i, dir: [-1, 0], spread: 0.8, up: 0.25 });
  }
  return k;
}
shot('S6a', 11.0, 13.3, (tau, S, F, t) => {
  seq6(tau, S, F, t);
  const orbit = ease.inOutCubic(ramp(0.82, 1.42, tau));
  const cx = lerp(0.0, 0.38, ramp(1.0, 1.4, tau));
  F.views[0] = {
    pos: [lerp(-1.9, 1.7, orbit) + cx, lerp(0.95, 0.85, orbit), 4.5], target: [cx, 1.12, 0], fov: 41,
    shake: S.addShake(drift(t, 0.02), S.shake(tau, 1.69, 0.05, 0.3), S.shake(tau, 1.1, 0.04, 0.25)),
  };
});
shot('S6b', 13.3, 15.6, (tb, S, F, t) => {
  const tau = tb + 2.3;
  const k = seq6(tau, S, F, t);
  const k1 = ease.inOutCubic(ramp(0.2, 1.0, tb)), k2 = ease.inOutCubic(ramp(1.45, 2.2, tb));
  const gx = evalTrack(girl6, tau).root.pos[0];
  let pos = mix3([-1.75, 0.82, 1.95], [0.7, 0.7, 2.5], k1), target = [lerp(0.7, gx - 0.75, ramp(0.2, 0.5, tb)), lerp(1.02, 0.8, k1), 0];
  pos = mix3(pos, [2.55, 0.6, 1.45], k2); target = mix3(target, [4.25, 0.74, 0], k2);
  F.views[0] = { pos, target, fov: lerp(44, 34, k2), light: [-0.3, 0.6, 0.7], shake: S.addShake(drift(t, 0.015), S.shake(tau, 2.38, 0.16, 0.5)) };
  if (k >= 0 && k < 0.05) F.post.flash = 0.9;
  F.post.chroma = k >= 0 ? 0.018 * (1 - ramp(0.0, 0.4, k)) : 0;
});

// =====================================================================================
// S7a 15.6 - 17.0  The girl leaps into the dusk sky (backlit)
// =====================================================================================
const girl7a = [
  [0, A('crouchG', [4.3, 0, 0], GY)], [0.14, A('crouchG', [4.3, 0, 0], GY)],
  [0.3, A('jumpUpG', [4.1, 1.3, 0], GY, { root: { pitch: -14 } }), 'linear'],
  [0.95, A('jumpUpG', [2.6, 4.5, 0], GY, { root: { pitch: 2 } }), 'outCubic'],
  [1.4, A('jumpUpG', [2.2, 4.8, 0], GY, { root: { pitch: 14 } }), 'linear'],
];
shot('S7a', 15.6, 17.0, (tau, S, F, t) => {
  play(S.girl, girl7a, tau, 15);
  play(S.boy, [[0, A('lookUpB', [-0.2, 0, 0], BY)]], tau, 12);
  S.girl.setFace('crazy');
  const r = evalTrack(girl7a, tau).root.pos;
  S.fx.puffs(tau - 0.15, { pos: [4.3, 0, 0], n: 18, speed: 4, size: 0.17, life: 0.8, seed: 51 });
  S.fx.ring(tau - 0.15, { pos: [4.3, 0, 0], radius: 3.2, dur: 0.45 });
  S.girl.uniforms.uSil.value = 0.25 * smoothstep(0.3, 1.0, tau);
  const tip = S.knifeTip();
  { const a = tau - 1.0; if (a > 0 && a < 0.36) S.fx.billboard([tip.x, tip.y, tip.z], 0.26 * Math.sin((a / 0.36) * Math.PI), { mode: 1, n: 4, seed: 0.5, color: [1.4, 1.4, 1.5], depthTest: false }); }
  const k = ease.inOutCubic(ramp(0.1, 1.2, tau));
  F.views[0] = {
    pos: [-0.2, 0.35, 7.4], target: [lerp(4.0, r[0] - 0.1, k), lerp(1.0, r[1] + 0.75, ramp(0.1, 0.9, tau)), 0],
    fov: lerp(40, 20, k), light: LIGHT_BACK, boy: false, shake: drift(t, 0.012),
  };
  if (tau > 0.95) { F.post.lines = 0.5; F.post.linesCol = [1, 1, 1]; F.post.linesSeed = Math.floor(t * 12); F.post.linesInner = 0.5; }
});

// =====================================================================================
// S7b 17.0 - 18.6  Dive stab: the boy leaps clear, the blade cracks the ground
// =====================================================================================
const girl7b = [
  [0, A('jumpUpG', [2.0, 4.5, 0], GY, { root: { pitch: 16 } })],
  [0.14, A('diveG', [1.6, 3.8, 0], GY, { root: { pitch: 34 } }), 'in'],
  [0.46, A('diveG', [0.1, 0.5, 0], GY, { root: { pitch: 30 } }), 'in'],
  [0.5, A('landStabG', [-0.05, 0, 0], GY), 'linear'], [1.6, A('landStabG', [-0.05, 0, 0], GY)],
];
const boy7b = [
  [0, A('lookUpB', [-0.5, 0, 0], BY)], [0.3, A('lookUpB', [-0.5, 0, 0], BY)],
  [0.4, A('hopBackB', [-1.1, 0.34, 0], BY), 'out'], [0.6, A('hopBackB', [-2.3, 0.38, 0], BY), 'linear'],
  [0.76, A('skidB', [-2.9, 0, 0], BY), 'in'], [1.3, A('skidB', [-3.3, 0, 0], BY), 'outCubic'], [1.6, A('skidB', [-3.32, 0, 0], BY)],
];
shot('S7b', 17.0, 18.6, (tau, S, F, t) => {
  play(S.girl, girl7b, tau, 20); play(S.boy, boy7b, tau, 15);
  face(S.girl, [[0, 'shout'], [0.75, 'focus']], tau); face(S.boy, [[0, 'surprised'], [0.8, 'grit']], tau);
  boyAura(S, 0.4, t);
  const a = tau - 0.5, I = [-0.46, 0, 0];
  S.fx.crack(I, 5.2, a >= 0 ? 1 : 0, 0.4);
  S.fx.star(a - 0.12, { pos: [I[0], 0.3, 0.3], size: 1.6, dur: 0.3, n: 12, seed: 4 });
  S.fx.ring(a, { pos: I, radius: 6, dur: 0.6 });
  S.fx.puffs(a - 0.12, { pos: I, n: 34, speed: 6, size: 0.22, life: 1.25, seed: 61, up: 1.0 });
  S.fx.puffs(a - 0.15, { pos: I, n: 20, speed: 2.5, size: 0.28, life: 1.3, seed: 62, up: 1.5 });
  S.fx.debris(a, { pos: [I[0], 0.05, 0], n: 26, speed: 5.5, up: 7, size: 0.1, seed: 63 });
  for (let i = 0; i < 6; i++) { const ts = 0.8 + i * 0.08; S.fx.puffs(tau - ts, { pos: [evalTrack(boy7b, ts).root.pos[0] + 0.4, 0, 0.05], n: 5, speed: 2, size: 0.13, life: 0.6, seed: 70 + i, dir: [1, 0], spread: 0.8, up: 0.25 }); }
  // falling streak behind the diving girl
  if (tau < 0.5) { F.post.lines = 0.55; F.post.linesCol = [1, 1, 1]; F.post.linesSeed = Math.floor(t * 15); F.post.linesInner = 0.4; }
  const pan = ease.inOutCubic(ramp(0.5, 1.15, tau));
  F.views[0] = {
    pos: [lerp(-0.6, -1.7, pan), 1.1, lerp(6.3, 8.6, pan)], target: [lerp(-0.1, -1.68, pan), lerp(1.8, 1.25, ease.inOut(ramp(0.1, 0.55, tau))), 0], fov: 46,
    shake: S.addShake(drift(t, 0.015), S.shake(tau, 0.5, 0.22, 0.7)),
  };
  F.post.chroma = a >= 0 ? 0.02 * (1 - ramp(0.1, 0.5, a)) : 0;
  impactFrames(S, F, a, { flashDur: 0.05, n: 1, each: 0.07, center: [0.42, 0.3] });
});

// =====================================================================================
// S8  18.6 - 21.3  Power-up: lightning storm, floating rubble, eye cut-in band
// =====================================================================================
const BX = -5.5;
const boy8 = [
  [0, A('skidB', [BX + 0.5, 0, 0], BY)], [0.3, A('skidB', [BX, 0, 0], BY), 'outCubic'],
  [0.7, A('chargeB', [BX, 0, 0], BY, { headRot: [-2, -12, 0] }), 'inOut'], [1.6, A('chargeB', [BX, 0, 0], BY, { headRot: [-2, -12, 0] })],
  [1.92, A('chargeMaxB', [BX, 0, 0], BY, { headRot: [-20, -10, 0] }), 'outBack'], [2.7, A('chargeMaxB', [BX, 0, 0], BY, { headRot: [-20, -10, 0] })],
];
function powerFX(tau, S, F, t, x = BX) {
  const amt = 0.35 + ramp(0.4, 1.9, tau) * 0.95;
  boyAura(S, amt, t, { reach: 1 + amt * 0.5, width: 1 + amt * 0.2 });
  S.boy.uniforms.uGlowAmt.value = Math.min(0.6, 0.2 + amt * 0.3);
  const st = Math.floor(t * 15);
  S.fx.groundSparks({ x, z: 0 }, ramp(0.5, 1.6, tau) * 0.8, st, 2.6);
  S.fx.pillarBolts({ x: x - 0.6, z: -0.7 }, ramp(1.5, 2.0, tau) * 0.45, st, 1.2, 6);
  S.fx.crack([x, 0, 0], 2 + 3.2 * ease.outCubic(ramp(0.6, 1.9, tau)), ramp(0.6, 0.75, tau), 1.1);
  S.fx.debris(tau - 0.7, { pos: [x - 0.3, 0, -0.3], n: 34, up: 6, size: 0.055, seed: 81, float: true, radius: 1.9, avoid: [0.35, 1.0] });
  for (const [ts, rad] of [[0.7, 3.2], [1.2, 4.0], [1.62, 4.6], [1.92, 6.5], [2.3, 5.0]]) S.fx.ring(tau - ts, { pos: [x, 0, 0], radius: rad, dur: 0.5, color: [0.55, 1.35, 0.85] });
  S.fx.puffs(tau - 1.92, { pos: [x - 0.5, 0, -0.6], n: 18, speed: 5, size: 0.11, life: 0.8, seed: 82 });
  S.fx.glow([x, 0.9, 0], 3.2 + 1.5 * ramp(1.5, 2.0, tau), [0.1, 0.8, 0.38], 0.1 + 0.14 * ramp(0.6, 2.0, tau));
  S.env.emberMat.uniforms.uBoost.value = 1 + 1.5 * ramp(1.0, 2.0, tau);
  return amt;
}
shot('S8', 18.6, 21.3, (tau, S, F, t) => {
  play(S.boy, boy8, tau, 12, 0.5);
  play(S.girl, [[0, A('landStabG', [-0.05, 0, 0], GY)]], tau, 12);
  face(S.boy, [[0, 'grit'], [1.7, 'glow']], tau);
  powerFX(tau, S, F, t);
  const dark = ramp(0.6, 1.9, tau);
  const k = ease.inOut(ramp(0, 2.7, tau));
  const grow = S.shake(tau, 1.92, 0.12, 0.8);
  const rumble = [noise1(t * 28, 5) * 0.012 * dark, noise1(t * 28, 6) * 0.012 * dark, 0];
  F.views[0] = {
    pos: mix3([-2.75, 0.42, 1.75], [-3.3, 0.55, 1.3], k), target: mix3([BX, 0.86, 0], [BX, 0.98, 0], k), fov: 44,
    light: [0.1, 0.25, 0.9], skyDim: lerp(1, 0.5, dark), groundDim: lerp(1, 0.62, dark), shake: S.addShake(grow, rumble),
    backdrop: tau > 1.9 ? { mode: 1, time: t, a: '#0c3a2a', b: '#04120f', c: '#5dffb0', alpha: 0.5 * ramp(1.9, 2.05, tau), dens: 70, center: [0.5, 0.42] } : null,
  };
  // anime eye cut-in
  if (tau > 1.72) {
    const h = S.jw(S.boy, 'head');
    const open = ease.outBack(ramp(1.72, 1.92, tau));
    F.views[1] = { pos: [h.x + 0.62, h.y + 0.2, h.z + 0.13], target: [h.x + 0.05, h.y - 0.005, h.z + 0.01], fov: 33, light: [0.2, 0.3, 0.9], skyDim: 0.4, girl: false };
    F.post.split = 2; F.post.splitP = [0.6, 0.085 * open, -8, 0.005]; F.post.offB = [0, -0.1];
  }
  if (tau > 1.92 && tau < 1.97) F.post.flash = 0.8;
  F.post.vig = 0.3 + 0.25 * dark;
});

// =====================================================================================
// S8c 21.3 - 22.4  The girl tears her knife out of the ground and coils for the last dash
// =====================================================================================
shot('S8c', 21.3, 22.4, (tau, S, F, t) => {
  const hg = { headRot: [4, 22, -6] };
  play(S.girl, [[0, A('landStabG', [-0.05, 0, 0], GY, { headRot: [8, 16, 0] })], [0.18, A('landStabG', [-0.05, 0, 0], GY, { headRot: [-4, 18, 0] })], [0.42, A('riseG', [-0.05, 0, 0], GY, hg), 'outBack'], [0.7, A('riseG', [-0.05, 0, 0], GY, hg)], [0.98, A('dashReadyG', [-0.05, 0, 0], GY, { headRot: [-6, 20, 0] }), 'inOut']], tau, 12);
  play(S.boy, [[0, A('chargeMaxB', [BX, 0, 0], BY)]], tau, 12);
  face(S.girl, [[0, 'focus'], [0.42, 'crazy']], tau); S.boy.setFace('glow');
  powerFX(2.7 + tau, S, F, t);
  S.fx.debris(tau - 0.24, { pos: [-0.46, 0.05, 0], n: 9, speed: 2.2, up: 3.5, size: 0.07, seed: 91 });
  S.fx.puffs(tau - 0.24, { pos: [-0.46, 0, 0], n: 9, speed: 2, size: 0.11, life: 0.5, seed: 92 });
  S.fx.crack([-0.46, 0, 0], 5.2, 1, 0.4);
  const fl = 0.16 + 0.1 * noise1(t * 14, 9);
  S.girl.uniforms.uGlowAmt.value = fl;
  const k = ease.out(ramp(0, 1.1, tau));
  F.views[0] = {
    pos: mix3([-1.95, 0.92, 1.2], [-1.7, 0.86, 1.0], k), target: mix3([-0.12, 0.72, 0], [-0.15, 0.8, 0], k), fov: 40,
    light: [-0.7, 0.3, 0.6], skyDim: 0.55, groundDim: 0.7, boy: false, shake: [noise1(t * 28, 5) * 0.008, noise1(t * 28, 6) * 0.008, 0],
  };
  F.post.vig = 0.5;
});

// =====================================================================================
// S9a 22.4 - 23.5  Launch: the ground bursts, chase camera behind the boy
// =====================================================================================
const boy9a = [
  [0, A('crouchStartB', [-9.5, 0, 0], BY)], [0.2, A('crouchStartB', [-9.5, 0, 0], BY)],
  [0.27, A('dashB', [-9.0, 0.16, 0], BY), 'out'], [1.1, A('dashB', [-3.4, 0.22, 0], BY), 'linear'],
];
shot('S9a', 22.4, 23.5, (tau, S, F, t) => {
  const pb = play(S.boy, boy9a, tau, 15);
  const xg = lerp(1.9, -0.55, ramp(0.25, 1.1, tau));
  if (tau < 0.25) play(S.girl, [[0, A('dashReadyG', [1.9, 0, 0], GY)]], tau, 12);
  else setPose(S.girl, runPose('G', tau, 0.3, [xg, 0, 0], GY, 20));
  S.boy.setFace('shoutGlow'); S.girl.setFace('crazy');
  boyAura(S, 1.0, t, { reach: 1.4, width: 1.1 });
  const xb = pb.root.pos[0];
  const a = tau - 0.22, L = [-9.5, 0, 0];
  S.fx.crack(L, 6, a >= 0 ? 1 : 0, 2.0);
  S.fx.ring(a, { pos: L, radius: 7, dur: 0.6, color: [0.6, 1.35, 0.9] });
  S.fx.ring(a - 0.05, { pos: L, radius: 4.5, dur: 0.5 });
  S.fx.puffs(a, { pos: [L[0] - 0.4, 0, -0.3], n: 30, speed: 5, size: 0.18, life: 1.0, seed: 101, up: 0.7 });
  S.fx.debris(a, { pos: [L[0] - 0.3, 0.05, -0.4], n: 20, speed: 4, up: 4.5, size: 0.08, seed: 102, dir: [-0.6, -1], spread: 1.5 });
  // lightning wake along the path
  if (a > 0) {
    const st = Math.floor(t * 15);
    for (let i = 0; i < 5; i++) {
      const x0 = xb - 0.4 - i * 0.9, x1 = x0 - 0.9;
      if (x1 < -9.6) break;
      S.fx.bolt({ x: x0, y: 0.9 + noise1(st + i, 1) * 0.5, z: noise1(st + i, 2) * 0.4 }, { x: x1, y: 0.9 + noise1(st + i + 1, 1) * 0.5, z: noise1(st + i + 1, 2) * 0.4 }, { seed: st * 9 + i, width: 0.014, jitter: 0.25, segs: 5, branch: 0.15 });
    }
    S.fx.groundSparks({ x: xb - 1, z: 0 }, 0.6, st, 2.2);
  }
  const k = ease.outExpo(ramp(0.2, 0.6, tau));
  const cm = ramp(0.2, 0.8, tau);
  const camX = lerp(-12.6, xb - 3.4, cm);
  F.views[0] = {
    pos: [camX, 0.75 + 1.3 * Math.sin(cm * Math.PI), 1.0 + 1.7 * Math.sin(cm * Math.PI)], target: [xb + 3.5, 1.05, -0.1], fov: lerp(40, 62, k), light: [0.2, 0.4, 0.9],
    skyDim: 0.7, shake: S.addShake(S.shake(tau, 0.22, 0.2, 0.7), drift(t * 6, 0.02)),
  };
  if (a > 0) { F.post.lines = 0.85; F.post.linesCol = [1, 1, 1]; F.post.linesSeed = Math.floor(t * 20); F.post.linesInner = 0.32; F.post.zoomBlur = 0.05 * (1 - ramp(0.2, 0.9, a)); }
  if (a >= 0 && a < 0.05) F.post.flash = 0.9;
  F.post.chroma = a >= 0 ? 0.008 : 0;
});

// =====================================================================================
// S9b 23.5 - 25.6  Slow-motion crossing on a rolled (dutch) camera: fist vs blade
// =====================================================================================
const MX = -2.0; // meeting point
function crossing(tau, S, slowEnd = 1.7) {
  // root gap shrinks slowly (slow motion) then time snaps back
  const gap = tau < slowEnd ? lerp(2.35, 1.7, ease.out(tau / slowEnd)) : lerp(1.7, 0.5, ease.inCubic(ramp(slowEnd, 2.1, tau)));
  const xb = MX - gap / 2, xg = MX + gap / 2;
  const hb = { headRot: [8, -10, 0] }, hg = { headRot: [12, 14, 0] };
  play(S.boy, [[0, A('dashB', [xb, 0.1, 0.22], BY, hb)], [1.1, A('punchB', [xb, 0.1, 0.22], BY, hb), 'inOut'], [2.1, A('punchB', [xb, 0.1, 0.22], BY, hb)]], tau, 15);
  // root x must follow the gap every frame (track roots above only carry pose timing)
  S.boy.root.position.x = xb; S.boy.root.updateMatrixWorld(true);
  play(S.girl, [[0, A('lungeWindG', [xg, 0.42, -0.22], GY, hg)], [1.1, A('lungeG', [xg, 0.42, -0.22], GY, hg), 'inOut'], [2.1, A('lungeG', [xg, 0.42, -0.22], GY, hg)]], tau, 15);
  S.girl.root.position.x = xg; S.girl.root.updateMatrixWorld(true);
  return { xb, xg, gap };
}
function clashView(tau, t, S) {
  const k = ease.inOut(ramp(0, 2.1, tau));
  return {
    pos: [MX + lerp(-0.25, 0.2, k), 1.2, lerp(4.9, 3.9, k)], target: [MX, 1.25, 0], fov: 38, roll: lerp(-46, -52, k),
    env: false, light: [0, 0.5, 0.85], shake: drift(t * 4, 0.01),
  };
}
shot('S9b', 23.5, 25.6, (tau, S, F, t) => {
  crossing(tau, S);
  S.boy.setFace('shoutGlow'); S.girl.setFace('shout');
  boyAura(S, 0.9, t, { reach: 1.2, width: 1.1 });
  const st = stepTime(t, 20);
  const v = clashView(tau, t, S);
  v.backdrop = { mode: 0, angle: 52, time: st, speed: 2.2, a: '#120a36', b: '#3a1466', c: '#f4e9ff', dens: 40 };
  F.views[0] = v;
  // blade / fist tips grazing: sparks
  const tip = S.knifeTip(), fist = S.jw(S.boy, 'haR');
  const near = 1 - clamp(tip.distanceTo(fist) / 0.9, 0, 1);
  if (near > 0) {
    const mid = tip.clone().lerp(fist, 0.5);
    S.fx.star(0.05, { pos: [mid.x, mid.y, mid.z + 0.2], size: 0.25 + near * 0.4, dur: 0.3, n: 7, seed: Math.floor(t * 15), color: [1.5, 1.6, 1.2] });
  }
  F.post.bars = 0.0;
  F.post.vig = 0.4;
  F.post.flash = ramp(1.96, 2.1, tau);
  F.post.chroma = 0.006 + 0.02 * ramp(1.7, 2.1, tau);
});

// =====================================================================================
// S10 25.6 - 27.2  Impact frames -> wide shot of the shock dome
// =====================================================================================
shot('S10', 25.6, 27.2, (tau, S, F, t) => {
  const CUT = 0.36;
  if (tau < CUT) {
    crossing(2.1, S);
    S.boy.setFace('shoutGlow'); S.girl.setFace('shout');
    S.boy.uniforms.uSil.value = 1; S.girl.uniforms.uSil.value = 1;
    const v = clashView(2.1, t, S);
    v.backdrop = { mode: 1, time: t, a: '#ffffff', b: '#fff4c8', c: '#ffffff', dens: 60, center: [0.5, 0.5] };
    F.views[0] = v;
    if (tau < 0.07) F.post.flash = 1;
    else {
      const i = Math.floor((tau - 0.07) / 0.0725);
      const inv = i % 2 === 1;
      F.post.impact = 1; F.post.impThr = 0.5;
      const light = i === 2 ? [0.75, 1, 0.85] : [1, 1, 1], dark = [0.03, 0.01, 0.06];
      F.post.impA = inv ? dark : light; F.post.impB = inv ? light : dark;
      F.post.lines = 1; F.post.linesCol = inv ? light : dark; F.post.linesSeed = i + 11; F.post.linesInner = 0.3; F.post.linesDens = 70;
    }
    F.post.vig = 0;
    return;
  }
  const a = tau - CUT;
  // fighters fly past each other inside the blast
  play(S.boy, [[0, A('punchB', [MX + 0.4, 0.1, 0.22], BY)], [0.5, A('afterB', [1.8, 0, 0], BY), 'outCubic']], a, 15);
  play(S.girl, [[0, A('lungeG', [MX - 0.4, 0.3, -0.22], GY)], [0.5, A('afterG', [-6.0, 0, 0], GY), 'outCubic']], a, 15);
  const C = [MX, 0, 0];
  S.fx.dome(a, { pos: [MX, 0.6, 0], radius: 11, dur: 0.95, color: [0.5, 1.25, 0.8] });
  S.fx.dome(a - 0.1, { pos: [MX, 0.6, 0], radius: 7, dur: 0.8, color: [1.2, 1.1, 0.9] });
  S.fx.ring(a, { pos: C, radius: 16, dur: 0.9 });
  S.fx.ring(a - 0.12, { pos: C, radius: 11, dur: 0.8, color: [0.6, 1.35, 0.9] });
  S.fx.ring(a - 0.3, { pos: C, radius: 8, dur: 0.7 });
  S.fx.crack(C, 10, 1, 0.9);
  S.fx.puffs(a, { pos: C, n: 70, speed: 11, size: 0.6, life: 1.6, seed: 111, up: 2.0, drag: 3 });
  S.fx.puffs(a - 0.06, { pos: C, n: 40, speed: 5, size: 0.7, life: 1.6, seed: 112, up: 3.2 });
  S.fx.debris(a, { pos: [MX, 0.1, 0], n: 60, speed: 10, up: 11, size: 0.16, seed: 113 });
  S.fx.glow([MX, 1.2, 0], 16 * (1 - ramp(0, 0.7, a)) + 0.01, [1.0, 1.1, 0.9], 0.9 * (1 - ramp(0.0, 0.7, a)));
  S.fx.pillarBolts({ x: MX, z: 0 }, 1.4 * (1 - ramp(0.1, 0.7, a)), Math.floor(t * 15), 3.5, 9);
  S.env.emberMat.uniforms.uBoost.value = 3; S.env.emberMat.uniforms.uBlow.value.set(0, 3 * ease.outCubic(ramp(0, 1, a)), 2 * ease.outCubic(ramp(0, 1, a)));
  const k = ease.outCubic(ramp(0, 1.24, a));
  F.views[0] = {
    pos: mix3([2.5, 4.4, 10.5], [4.6, 6.8, 15.5], k), target: mix3([MX, 1.6, 0], [MX, 2.2, 0], k), fov: 42,
    shake: S.addShake(S.shake(a, 0, 0.5, 1.1), drift(t, 0.02)),
  };
  F.post.flash = 0.85 * (1 - ramp(0, 0.22, a));
  F.post.chroma = 0.03 * (1 - ramp(0, 0.8, a));
});

// =====================================================================================
// S11 27.2 - 30.0  Aftermath: back to back in the settling dust
// =====================================================================================
shot('S11', 27.2, 30.0, (tau, S, F, t) => {
  const SNAP = 0.8;
  const g0 = A('afterG', [-6, 0, 0], GY, { headRot: [16, -6, 0] });
  const g1 = A('relaxG', [-6, 0, 0], GY, { headRot: [8, -22, 6] });
  const g2 = A('relaxG', [-6, 0, 0], GY, { headRot: [-8, -10, 10], chestRot: [-8, -4, 6] });
  play(S.girl, [[0, g0], [SNAP + 0.15, g0], [SNAP + 0.65, g1, 'inOut'], [1.95, g1], [2.3, g2, 'outBack']], tau, 12, 0.7);
  play(S.boy, [[0, A('afterB', [1.8, 0, 0], BY)], [1.15, A('afterB', [1.8, 0, 0], BY)], [1.75, A('kneelB', [1.8, 0, 0], BY), 'inOut']], tau, 12, 0.7);
  face(S.girl, [[0, 'focus'], [SNAP + 0.5, 'surprised'], [2.0, 'happy']], tau);
  face(S.boy, [[0, 'grit'], [1.6, 'smile']], tau);
  boyAura(S, 0.7 * (1 - ramp(0.2, 1.5, tau)), t);
  // the blade snaps: a shard drops, she lifts the stump to look at it
  if (tau < SNAP) F.snapTip = S.knifeTip().toArray();
  else {
    const g = evalTrack([[0, g0]], 0); // tip position at the instant of the snap (pose is still held then)
    S.girl.knife.userData.blade.scale.set(1, 0.42, 1);
    const tp = S.knifeTip();
    S.fx.star(tau - SNAP, { pos: [tp.x, tp.y, tp.z], size: 0.42, dur: 0.22, n: 6, seed: 6, color: [1.3, 1.3, 1.4] });
    S.fx.debris(tau - SNAP, { pos: [-6.25, 0.4, -0.52], n: 2, speed: 0.6, up: 1.6, size: 0.05, seed: 131 });
  }
  // lingering dust from the blast, drifting between the two
  S.fx.crack([MX, 0, 0], 10, 1, 0.9);
  S.fx.puffs(tau + 1.0, { pos: [MX, 0, 0.5], n: 70, speed: 4.2, size: 0.2, life: 4.4, seed: 121, up: 1.3, drag: 2.2, rise: 0.2 });
  S.fx.puffs(tau + 0.5, { pos: [-0.5, 0, 2.2], n: 20, speed: 2, size: 0.2, life: 3.8, seed: 122, up: 0.8, rise: 0.18 });
  S.env.emberMat.uniforms.uBoost.value = 1.8;
  const k = ease.inOut(ramp(0.0, 2.8, tau));
  F.views[0] = {
    pos: mix3([-8.5, 0.8, -0.62], [-8.35, 1.12, -0.56], k), target: mix3([-2.5, 1.2, 0.3], [-2.5, 1.5, 0.3], k), fov: 36,
    light: [-0.55, 0.5, 0.7], shake: drift(t, 0.008),
  };
  F.post.flash = 0.5 * (1 - ramp(0, 0.25, tau));
  F.post.vig = 0.38;
});
