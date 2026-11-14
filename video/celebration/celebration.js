'use strict';
/*
 * Celebration — a 5 s WebGL2 motion piece built from one still image.
 *
 * The still is split offline into layers (see prep/): a matte of the two players, a clean
 * background plate (the stadium re-painted behind them), a depth map per layer and a normal map.
 * Here those layers become real geometry: each one is a mesh pushed back along the original
 * camera rays, so a virtual camera can orbit, dolly and dolly-zoom through the picture.
 * On top: relighting, depth of field, volumetric light shafts shadowed by the players, lens
 * flares, crowd camera flashes, 3D confetti in bullet-time with speed ramps, true motion blur
 * (temporal supersampling) and a film-style finishing pass.
 *
 * Every value is a pure function of time t — no simulation state — so any frame can be
 * rendered on its own, in any order, with any number of motion-blur sub-samples.
 */
(async () => {
const qs = new URLSearchParams(location.search);
const SCALE = +(qs.get('scale') || 1);
const FPS = +(qs.get('fps') || 60);
const DUR = 5;
const W = Math.round(1080 * SCALE / 2) * 2, H = Math.round(1920 * SCALE / 2) * 2;
const PXS = H / 1920;                      // pixel-size scale for screen-space effects
const SHUTTER = 0.62;                      // fraction of the frame interval the shutter stays open
const MAX_SUB = +(qs.get('maxsub') || 14);

const canvas = document.getElementById('c');
canvas.width = W; canvas.height = H;
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
if (!gl) { document.body.textContent = 'WebGL2 is required.'; return; }
gl.getExtension('EXT_color_buffer_float');
gl.getExtension('OES_texture_float_linear');
const ANISO = gl.getExtension('EXT_texture_filter_anisotropic');

// ───────────────────────────────────────────────────────────── maths
const D2R = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, x) => a + (b - a) * x;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function mul4(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}
function inv4(m) {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7],
    a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11,
    b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30,
    b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  return new Float32Array([
    (a11 * b11 - a12 * b10 + a13 * b09) * d, (a02 * b10 - a01 * b11 - a03 * b09) * d, (a31 * b05 - a32 * b04 + a33 * b03) * d, (a22 * b04 - a21 * b05 - a23 * b03) * d,
    (a12 * b08 - a10 * b11 - a13 * b07) * d, (a00 * b11 - a02 * b08 + a03 * b07) * d, (a32 * b02 - a30 * b05 - a33 * b01) * d, (a20 * b05 - a22 * b02 + a23 * b01) * d,
    (a10 * b10 - a11 * b08 + a13 * b06) * d, (a01 * b08 - a00 * b10 - a03 * b06) * d, (a30 * b04 - a31 * b02 + a33 * b00) * d, (a21 * b02 - a20 * b04 - a23 * b00) * d,
    (a11 * b07 - a10 * b09 - a12 * b06) * d, (a00 * b09 - a01 * b07 + a02 * b06) * d, (a31 * b01 - a30 * b03 - a32 * b00) * d, (a20 * b03 - a21 * b01 + a22 * b00) * d]);
}
const xf4 = (m, v) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
  m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14], m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15]];
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash1 = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const noise1 = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return mix(hash1(i), hash1(i + 1), u) * 2 - 1; };

// ───────────────────────────────────────────────────────────── easing + keyframe tracks
const E = {
  lin: x => x,
  in: x => x * x * x,
  out: x => 1 - Math.pow(1 - x, 3),
  io: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2,
  sine: x => .5 - .5 * Math.cos(Math.PI * x),
  expoOut: x => x >= 1 ? 1 : 1 - Math.pow(2, -10 * x),
  expoIn: x => x <= 0 ? 0 : Math.pow(2, 10 * x - 10),
  back: x => { const c = 1.25; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); },
  whip: x => { const e = 1 - Math.pow(2, -9 * x); return e + 0.045 * Math.sin(x * Math.PI * 2.2) * Math.pow(1 - x, 1.5) * (x > .25 ? 1 : x * 4); },
  spring: x => 1 - Math.exp(-6.5 * x) * Math.cos(10 * x) * (1 - x),
};
// keys: [time, value, ease-into-this-key]; two keys at the same time make a hard cut
function track(keys) {
  return t => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (t < keys[i][0]) {
        const a = keys[i - 1], b = keys[i];
        return a[1] + (b[1] - a[1]) * E[b[2] || 'io']((t - a[0]) / (b[0] - a[0]));
      }
    }
    return keys[keys.length - 1][1];
  };
}
const decay = (t, t0, tau) => t >= t0 ? Math.exp(-(t - t0) / tau) : 0;

// ───────────────────────────────────────────────────────────── timeline
const T = { f1: 0.10, f2: 0.32, f3: 0.54, on: 0.80, hit: 1.06, beat: 2.30, sweep: 2.30, punch: 3.25, cut: 3.95 };
const CUTS = [T.f1, T.f2, T.f3, T.cut];

const CAM = {
  //            strobe 1                    strobe 2                   strobe 3                   whip out           bullet-time orbit      vertigo punch        hero settle
  zoom:  track([[0, 2.45], [T.f2, 2.62, 'lin'], [T.f2, 2.70], [T.f3, 2.92, 'lin'], [T.f3, 1.90], [T.on, 2.04, 'lin'], [1.20, 1.06, 'whip'], [T.punch, 1.17, 'sine'], [T.cut, 1.86, 'expoIn'], [T.cut, 1.30], [4.55, 1.035, 'expoOut'], [5, 1.06, 'lin']]),
  cx:    track([[0, -0.60], [T.f2, -0.56, 'lin'], [T.f2, 0.56], [T.f3, 0.52, 'lin'], [T.f3, -0.06], [T.on, -0.04, 'lin'], [1.20, 0, 'expoOut'], [T.punch, 0, 'sine'], [T.cut, -0.02, 'in'], [T.cut, 0], [5, 0]]),
  cy:    track([[0, 0.17], [T.f2, 0.21, 'lin'], [T.f2, 0.60], [T.f3, 0.63, 'lin'], [T.f3, 0.51], [T.on, 0.53, 'lin'], [1.20, 0.03, 'expoOut'], [T.punch, 0.09, 'sine'], [T.cut, 0.47, 'in'], [T.cut, 0.10], [4.55, 0, 'expoOut'], [5, 0]]),
  yaw:   track([[0, -4.0], [T.f2, -3.0, 'lin'], [T.f2, 5.0], [T.f3, 4.0, 'lin'], [T.f3, -2.0], [T.on, -3.4, 'lin'], [1.20, 4.0, 'expoOut'], [T.punch, -4.0, 'sine'], [T.cut, -5.2, 'in'], [T.cut, 1.8], [5, 0, 'out']]),
  pitch: track([[0, 1.0], [T.f2, 1.0], [T.f2, -1.5], [T.f3, -1.2, 'lin'], [T.f3, 0.5], [T.on, 0.8, 'lin'], [1.20, 0.6, 'expoOut'], [T.punch, -0.9, 'sine'], [T.cut, -1.2, 'in'], [T.cut, 0.5], [5, 0, 'out']]),
  dolly: track([[0, 0.3], [T.on, 0.3], [1.20, 0, 'expoOut'], [T.punch, 0.40, 'sine'], [T.cut, 0.40], [T.cut, 0.2], [4.6, 0, 'expoOut'], [5, 0]]),
  vert:  track([[0, 0], [T.punch, 0], [T.cut, 0.72, 'in'], [T.cut, 0], [5, 0]]),
  roll:  track([[0, -5], [T.f2, -4, 'lin'], [T.f2, 6], [T.f3, 5, 'lin'], [T.f3, -2.5], [T.on, -1.5, 'lin'], [1.20, 0, 'back'], [T.punch, 0.6, 'sine'], [T.cut, -5, 'in'], [T.cut, 1.6], [4.6, 0, 'expoOut'], [5, 0]]),
};
// bullet-time: how fast the world (the confetti) runs relative to the film
const simSpeed = track([[0, 1], [T.hit, 1], [T.hit, 1.75], [1.30, 1.75, 'lin'], [1.66, 0.19, 'io'], [T.beat - 0.10, 0.19, 'lin'], [T.beat + 0.03, 1.7, 'in'], [T.beat + 0.30, 0.19, 'out'], [3.10, 0.19, 'lin'], [3.90, 1.05, 'in'], [T.cut, 1.05], [T.cut, 1.6], [4.18, 1.6, 'lin'], [4.55, 0.30, 'io'], [5.2, 0.28, 'lin']]);
const TAU_DT = 1 / 1200, TAU = new Float32Array(Math.ceil((DUR + 0.3) / TAU_DT) + 2);
for (let i = 1; i < TAU.length; i++) TAU[i] = TAU[i - 1] + simSpeed((i - 0.5) * TAU_DT) * TAU_DT;
const tau = t => { const x = clamp(t / TAU_DT, 0, TAU.length - 2), i = Math.floor(x); return mix(TAU[i], TAU[i + 1], x - i); };

const TR = {
  aperture: track([[0, 34], [T.on, 34], [1.25, 20, 'out'], [2.5, 46, 'sine'], [T.cut, 64, 'in'], [T.cut, 34], [4.6, 13, 'out'], [5, 11]]),
  rays: track([[0, 0], [T.on, 0], [1.25, 1.0, 'out'], [T.punch, 1.15], [T.cut, 1.5, 'in'], [T.cut, 1.35], [5, 0.85, 'out']]),
  vig: track([[0, 1.15], [T.on, 1.15], [1.3, 0.8, 'out'], [T.cut, 0.95], [T.cut, 0.7], [5, 0.6]]),
  sweep: track([[0, -0.5], [T.sweep, -0.5], [T.sweep + 0.85, 1.7, 'sine'], [5, 1.7]]),
};

function lightEnv(t, i) {           // floodlight i striking on: flicker, dip, then full with a hot overshoot
  const x = t - (T.on + 0.045 * i);
  if (x < 0) return 0;
  if (x < 0.03) return 0.75;
  if (x < 0.065) return 0.06;
  const y = x - 0.065;
  return (1 - 0.94 * Math.exp(-y / 0.045)) * (1 + 0.35 * Math.exp(-y / 0.18));
}

function state(t) {
  const s = { t };
  const strobe = decay(t, T.f1, .062) + decay(t, T.f2, .062) + decay(t, T.f3, .08);
  const on = (Math.min(lightEnv(t, 0), 1) + Math.min(lightEnv(t, 1), 1) + Math.min(lightEnv(t, 2), 1)) / 3;
  const hit = decay(t, T.hit, 0.09), cut = decay(t, T.cut, 0.09), beat = decay(t, T.beat, 0.11);
  const whip = t > T.on && t < 1.2 ? 1 - sstep(T.on, 1.2, t) : 0;
  const punch = sstep(T.punch + 0.1, T.cut, t) * (t < T.cut ? 1 : 0);
  const hero = t >= T.cut ? 1 : 0;

  const sh = 0.010 * decay(t, T.on, 0.10) + 0.006 * beat + 0.022 * decay(t, T.hit, 0.13) + 0.020 * decay(t, T.cut, 0.14) + 0.004 * punch;
  s.cam = {
    yaw: CAM.yaw(t), pitch: CAM.pitch(t), dolly: CAM.dolly(t), vert: CAM.vert(t), zoom: CAM.zoom(t) * (1 + 0.045 * beat * Math.cos((t - T.beat) * 22)),
    cx: CAM.cx(t), cy: CAM.cy(t), roll: CAM.roll(t) + 0.5 * sh * 60 * noise1(t * 31 + 9),
    shx: sh * noise1(t * 43 + 1.7), shy: sh * noise1(t * 39 + 5.1),
  };
  if (qs.has('yaw')) s.cam.yaw = +qs.get('yaw');            // debug: force an orbit angle
  s.on = on; s.strobe = strobe;
  s.lights = [0, 1, 2].map(i => lightEnv(t, i) * (1 + 0.05 * noise1(t * 9 + i * 7)) * (1 + 0.5 * cut));
  s.fgExp = 0.010 + 0.99 * on * (1 + 0.05 * hero);
  s.fgFlash = 1.05 * strobe;
  s.bgExp = 0.022 + 0.978 * on + 0.05 * strobe;
  s.dark = 1 - on;
  // rim light: glowing silhouettes in the dark, then alive with the crowd's flashes
  const flick = 0.5 + 0.5 * Math.max(0, noise1(t * 17.3)) + decay(t, 1.52, .06) + decay(t, 2.31, .05) + decay(t, 2.93, .06) + decay(t, 4.38, .06);
  s.rim = 0.42 * (1 - on) + 1.3 * strobe + on * (0.20 + 0.16 * flick) + 0.5 * punch + 0.6 * cut + 0.8 * hit + 0.7 * beat;
  s.rimDir = [0.35 - 0.05 * s.cam.yaw, 1.0];
  s.sweep = TR.sweep(t);
  s.sweepAmt = (t > T.sweep && t < T.sweep + 0.9) ? 0.5 * Math.sin((t - T.sweep) / 0.9 * Math.PI) : 0;
  s.crowdRate = mix(0.95, 0.38, on) + 0.3 * punch + 0.10 * hero + 0.5 * beat;
  s.crowdGain = mix(1.7, 1.25, on) * (1 + 1.2 * cut + 0.6 * hit + 1.4 * beat);
  s.aperture = TR.aperture(t); s.focus = 3.0;
  s.rays = TR.rays(t) * (0.92 + 0.08 * noise1(t * 6 + 3));
  s.flash = 0.24 * (decay(t, T.f1, .016) + decay(t, T.f2, .016) + decay(t, T.f3, .016)) + 0.08 * decay(t, T.on + 0.07, .05) + 0.16 * decay(t, T.hit, .05) + 0.95 * decay(t, T.cut, .06);
  // world-space light wave that rolls out from the players across the pitch and up the stands
  const pr = (t0, d) => t < t0 ? [0, 0, 1] : [0.6 + 34 * E.out(clamp((t - t0) / d, 0, 1)), Math.pow(1 - clamp((t - t0) / d, 0, 1), 1.4), 1.6 + 2.6 * clamp((t - t0) / d, 0, 1)];
  s.pulse = [pr(T.hit, 1.5), pr(T.cut, 1.3)];
  // screen-space shock ring (refraction)
  const sr = (t0, d) => t < t0 ? [0, 0] : [1.5 * E.expoOut(clamp((t - t0) / d, 0, 1)), 0.035 * Math.pow(1 - clamp((t - t0) / d, 0, 1), 2)];
  const s1 = sr(T.hit, 0.75), s2 = sr(T.cut, 0.7);
  s.shock = t >= T.cut ? s2 : s1;
  s.pop = 1 + 0.035 * decay(t, T.hit, 0.07) * Math.cos((t - T.hit) * 40) + 0.03 * decay(t, T.cut, 0.08) * Math.cos((t - T.cut) * 36);
  s.tau1 = tau(t) - tau(T.hit); s.tau2 = tau(t) - tau(T.cut);
  s.simSpeed = simSpeed(t);
  s.ca = 0.0011 + 0.007 * whip + 0.010 * punch * punch + 0.006 * cut + 0.004 * hit + 0.004 * beat + 0.004 * decay(t, T.f1, .05) + 0.004 * decay(t, T.f2, .05) + 0.004 * decay(t, T.f3, .05);
  s.zoomBlur = 0.085 * whip * whip + 0.075 * punch * punch * punch + 0.06 * decay(t, T.cut, 0.05);
  s.dist = 0.012 - 0.05 * punch * punch + 0.03 * whip;
  s.vig = TR.vig(t);
  s.exposure = 1 + 0.06 * hero + 0.07 * beat;
  s.sat = 1.0 + 0.06 * hero - 0.25 * (1 - on);
  s.raysAmt = s.rays;
  s.flare = 1.0;
  return s;
}

// ───────────────────────────────────────────────────────────── GL helpers
function compile(type, src) {
  const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    console.error(log + '\n' + src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n'));
    throw new Error('shader: ' + log);
  }
  return sh;
}
function program(vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
  const cache = {};
  const loc = n => (n in cache) ? cache[n] : (cache[n] = gl.getUniformLocation(p, n));
  let unit = 0;
  const api = {
    p,
    use() { gl.useProgram(p); unit = 0; return api; },
    f(n, ...v) { const l = loc(n); if (l) gl['uniform' + v.length + 'f'](l, ...v); return api; },
    fv(n, size, arr) { const l = loc(n); if (l) gl['uniform' + size + 'fv'](l, arr); return api; },
    m(n, mat) { const l = loc(n); if (l) gl.uniformMatrix4fv(l, false, mat); return api; },
    tex(n, t) { const l = loc(n); if (l) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(l, unit); unit++; } return api; },
  };
  return api;
}
function target(w, h, { n = 1, depth = false, filter = gl.LINEAR } = {}) {
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  const tex = [];
  for (let i = 0; i < n; i++) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
    tex.push(t);
  }
  if (depth) {
    const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  }
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo incomplete');
  const bufs = tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i);
  return { fb, tex, w, h, bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.drawBuffers(bufs); gl.viewport(0, 0, w, h); } };
}
async function loadTexture(url, { srgb = true, wrap = gl.CLAMP_TO_EDGE } = {}) {
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  if (ANISO) gl.texParameterf(gl.TEXTURE_2D, ANISO.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  return t;
}
async function loadDepth(url, w, h, wrap) {
  const u16 = new Uint16Array(await (await fetch(url)).arrayBuffer());
  const f = new Float32Array(u16.length);
  for (let i = 0; i < f.length; i++) f[i] = u16[i] / 65535;
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, w, h, 0, gl.RED, gl.FLOAT, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return { t, data: f };
}
function gridMesh(u0, v0, u1, v1, nx, ny) {
  const vtx = new Float32Array((nx + 1) * (ny + 1) * 2), idx = new Uint32Array(nx * ny * 6);
  let k = 0;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { vtx[k++] = mix(u0, u1, i / nx); vtx[k++] = mix(v0, v1, j / ny); }
  k = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
  }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, vtx, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: idx.length };
}
function instanced(data, stride, attribs, usage = gl.STATIC_DRAW) {   // attribs: [[location, size, offset], ...]
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, usage);
  for (const [l, size, off] of attribs) {
    gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(l, 1);
  }
  gl.bindVertexArray(null);
  return { vao, buf, count: data.length / stride };
}
const emptyVAO = gl.createVertexArray();
function fullscreen() { gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); }

// ───────────────────────────────────────────────────────────── shaders
const GLSL = `#version 300 es
precision highp float;
precision highp sampler2D;
// smoothstep that is also well defined when the edges are reversed
float ss(float a, float b, float x){ float t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
vec2 ss(vec2 a, vec2 b, vec2 x){ vec2 t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
`;
const VS_FULL = GLSL + `
out vec2 vUV;
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vUV = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

// A layer of the picture as geometry: every vertex slides along its original camera ray to its depth.
const VS_MESH = GLSL + `
layout(location=0) in vec2 aUV;
uniform sampler2D tDepth;
uniform mat4 uVP, uModel;
uniform vec4 uCam;      // aspect/f, 1/f, 1/zn-1/zf, 1/zf
uniform vec2 uRelief;   // reference plane, relief amount
out vec2 vUV; out float vZ;
void main(){
  float d = textureLod(tDepth, aUV, 0.).r;
  float z = 1. / (d * uCam.z + uCam.w);
  z = mix(uRelief.x, z, uRelief.y);
  vec3 P = vec3((2. * aUV.x - 1.) * uCam.x, (1. - 2. * aUV.y) * uCam.y, -1.) * z;
  gl_Position = uVP * uModel * vec4(P, 1.);
  vUV = aUV; vZ = gl_Position.w;
}`;

const FS_BG = GLSL + `
in vec2 vUV; in float vZ;
uniform sampler2D tPlate;
uniform float uExp, uDark, uAspectSrc;
uniform vec4 uLights[8];   // u, v, radius, on
out vec4 o;
void main(){
  vec3 c = texture(tPlate, vUV).rgb;
  float l = dot(c, vec3(.2126, .7152, .0722));
  float hot = ss(.45, .92, l);
  // night grade while the floodlights are off
  vec3 base = c * uExp * mix(vec3(1.), vec3(.55, .72, 1.25), uDark);
  base *= 1. + 1.6 * pow(l, 5.) * (1. - uDark);                // LED boards carry a little extra energy
  // floodlight heads: switchable, and far brighter than the 8-bit picture could store
  float src = 0., lit = 0.;
  for (int i = 0; i < 8; i++) {
    vec2 d = (vUV - uLights[i].xy) * vec2(uAspectSrc, 1.);
    float m = ss(uLights[i].z * 2.4, uLights[i].z * 0.8, length(d));
    src = max(src, m); lit = max(lit, m * uLights[i].w);
  }
  vec3 head = c * (1. + 3.0 * hot) * lit;
  o = vec4(mix(base, head, src * hot), vZ);
}`;

// Crowd camera flashes: tiny HDR points living on the stands' surface (they defocus into bokeh).
const VS_FLASH = GLSL + `
layout(location=0) in vec4 aP;   // u, v, depth, rnd
layout(location=1) in vec4 aR;   // period, phase, gain, rnd
uniform mat4 uVP; uniform vec4 uCam; uniform vec2 uRes;
uniform float uTime, uRate, uSize, uGain;
out vec2 vL; out float vI;
void main(){
  vec2 q = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2. - 1.;
  float z = 0.985 / (aP.z * uCam.z + uCam.w);
  vec3 P = vec3((2. * aP.x - 1.) * uCam.x, (1. - 2. * aP.y) * uCam.y, -1.) * z;
  vec4 c = uVP * vec4(P, 1.);
  float age = fract(uTime / aR.x + aR.y) * aR.x;
  float env = exp(-age / 0.055) * step(aP.w, uRate);
  vI = env * aR.z * uGain;
  float s = uSize * (0.75 + 0.6 * aR.w) * step(0.004, env);
  c.xy += q * s * 2. / uRes * c.w;
  vL = q; gl_Position = c;
}`;
const FS_FLASH = GLSL + `
in vec2 vL; in float vI; out vec4 o;
void main(){
  float r = length(vL);
  float core = exp(-r * r * 11.);
  float star = exp(-abs(vL.x) * 16.) * exp(-abs(vL.y) * 2.6) + exp(-abs(vL.y) * 16.) * exp(-abs(vL.x) * 2.6);
  o = vec4(vec3(.82, .92, 1.) * (core + star * .4) * vI, 0.);
}`;

// The players: relit from the normal map (flash, travelling key light, rim light).
const FS_FG = GLSL + `
in vec2 vUV; in float vZ;
uniform sampler2D tFg, tMatte, tNormal;
uniform float uExp, uFlash, uDark;
uniform vec3 uRim;        // dir.xy, amount
uniform vec3 uSweep;      // position, amount, unused
layout(location=0) out vec4 oCol;
layout(location=1) out vec4 oAux;
void main(){
  vec4 M = texture(tMatte, vUV);                       // r matte, g inner distance, b wide halo
  float inb = step(0., vUV.x) * step(vUV.x, 1.) * step(0., vUV.y) * step(vUV.y, 1.);
  float a = M.r * inb;
  vec3 c = texture(tFg, vUV).rgb;
  vec3 N = normalize(texture(tNormal, vUV).xyz * 2. - 1.);
  float lum = dot(c, vec3(.2126, .7152, .0722));
  float nf = max(N.z, 0.);
  vec3 col = c * uExp * mix(vec3(1.), vec3(.6, .75, 1.2), uDark);
  // on-camera flash: hard, frontal, burns the whites
  col += uFlash * (c * (0.30 + 1.0 * pow(nf, 1.6)) + 0.22 * pow(nf, 26.) * (0.3 + lum));
  // key light raking across the kits
  float band = exp(-pow((vUV.x + 0.22 * vUV.y - uSweep.x) / 0.13, 2.));
  vec3 L = normalize(vec3(0.75 * sign(vUV.x + 0.22 * vUV.y - uSweep.x), 0.25, 0.62));
  vec3 Hh = normalize(L + vec3(0., 0., 1.));
  float nd = max(dot(N, L), 0.), sp = pow(max(dot(N, Hh), 0.), 22.);
  col += uSweep.y * band * vec3(.85, .93, 1.) * (c * (0.55 * nd + 0.25) + sp * (0.12 + 0.75 * lum));
  // rim light from the floodlights behind
  float edge = 1. - M.g;
  float facing = clamp(dot(normalize(N.xy + vec2(1e-4)), normalize(uRim.xy)) * .5 + .5, 0., 1.);
  float rim = pow(edge, 2.4) * (0.22 + 0.78 * facing) + 0.22 * pow(1. - nf, 3.) * facing * (1. - uDark);
  col += vec3(.72, .86, 1.) * uRim.z * rim * (0.55 + 0.6 * lum);
  oCol = vec4(col * a, a);
  oAux = vec4(vZ, M.b * inb, vUV.y, 1.);
  gl_FragDepth = a < 0.02 ? 0.9999995 : gl_FragCoord.z;
}`;

// Depth of field for the stadium (half resolution, highlight-weighted so points bloom into discs).
const FS_DOF = GLSL + `
in vec2 vUV; uniform sampler2D tBg; uniform vec2 uPx; uniform float uAperture, uFocus, uMaxR; out vec4 o;
void main(){
  vec4 c0 = texture(tBg, vUV);
  float r = min(uAperture * abs(1. / c0.a - 1. / uFocus), uMaxR);
  vec3 acc = c0.rgb; float ws = 1.;
  const int N = 26;
  for (int i = 1; i <= N; i++) {
    float f = float(i), rr = sqrt(f / float(N)) * r, th = f * 2.39996323;
    vec3 s = texture(tBg, vUV + vec2(cos(th), sin(th)) * rr * uPx).rgb;
    float w = 1. + 1.5 * max(max(s.r, s.g), s.b);
    acc += s * w; ws += w;
  }
  o = vec4(acc / ws, r);
}`;

const FS_COMP = GLSL + `
in vec2 vUV;
uniform sampler2D tBg, tBgBlur, tFgCol, tFgAux;
uniform mat4 uInvVP; uniform vec2 uProjZ; uniform float uAspect, uPxs;
uniform vec3 uPulseC; uniform vec3 uPulse[2];
uniform vec4 uShock;      // centre uv, radius, amplitude
uniform float uSep, uHaze;
out vec4 o;
void main(){
  vec4 fg = texture(tFgCol, vUV); vec4 aux = texture(tFgAux, vUV);
  // shock ring bends the air behind the players
  vec2 dd = (vUV - uShock.xy) * vec2(uAspect, 1.);
  float rr = length(dd), x = (rr - uShock.z) / 0.075;
  float ring = exp(-x * x);
  vec2 buv = vUV + (dd / max(rr, 1e-4)) * x * ring * uShock.w / vec2(uAspect, 1.);
  vec4 bs = texture(tBg, buv); vec4 bb = texture(tBgBlur, buv);
  float z = bs.a;
  vec3 bg = mix(bs.rgb, bb.rgb, ss(0.5, 2.6, bb.a / uPxs));
  // where is this stadium pixel in the world? -> light wave rolling out from the players
  vec2 ndc = buv * 2. - 1.;
  vec3 Pw = (uInvVP * vec4(ndc * z, uProjZ.x * (-z) + uProjZ.y, z)).xyz;
  float dR = length(Pw - uPulseC), gain = 0.;
  for (int i = 0; i < 2; i++) {
    float q = (dR - uPulse[i].x) / uPulse[i].z;
    gain += uPulse[i].y * (exp(-q * q) + (q < 0. ? 0.35 * exp(q * 0.4) : 0.));
  }
  bg *= 1. + 1.25 * gain; bg += vec3(.22, .45, 1.) * gain * 0.04;
  bg += vec3(.6, .8, 1.) * ring * uShock.w * 5.;
  // air: far things lift slightly, and the players cast a soft halo of separation
  bg = mix(bg, vec3(.10, .16, .30) * uHaze, uHaze * 0.10 * (1. - exp(-z * 0.035)));
  bg *= 1. - uSep * aux.y * (1. - fg.a);
  o = vec4(fg.rgb + bg * (1. - fg.a), fg.a);
}`;

// Confetti: every flake is a real rotating rectangle with its own trajectory, analytic edges and defocus.
const VS_CONF = GLSL + `
layout(location=0) in vec4 aA;
layout(location=1) in vec4 aB;
uniform mat4 uVP; uniform vec2 uRes;
uniform float uTau1, uTau2, uFocus, uAperture, uLit, uPxs;
uniform vec3 uCannonL, uCannonR, uEye;
out vec2 vD; out vec4 vAx; out vec2 vHh; out vec3 vCol; out float vBlur, vZ, vAlpha;
vec3 pal(float r, float gold){
  if (gold > .5) return r < .58 ? vec3(1., .62, .12) : (r < .84 ? vec3(.95, .95, .95) : vec3(1., .22, .48));
  return r < .40 ? vec3(.95, .96, .98) : (r < .62 ? vec3(1., .22, .50) : (r < .80 ? vec3(.0, .36, .25) : vec3(.62, .74, 1.)));
}
void main(){
  int id = gl_VertexID;
  vec2 q = vec2((id == 0 || id == 3 || id == 5) ? -1. : 1., (id == 0 || id == 1 || id == 3) ? -1. : 1.);
  float kind = aB.w, gold = 0., tau;
  float side = aA.x < .5 ? -1. : 1.;
  float k = 1.5 + 1.3 * aA.y, vt = 0.5 + 0.55 * aA.z;
  vec3 p;
  if (kind < .46 || kind >= .64) {                       // cannons: burst 1 / burst 2
    bool b2 = kind >= .64; gold = b2 ? 1. : 0.;
    tau = (b2 ? uTau2 : uTau1) - aA.w * (b2 ? .20 : .30);
    float zo = fract(aA.y * 9.1) < .22 ? .9 - 1.0 * aB.y : -1.1 - 3.3 * aB.y;      // most fly behind the players, a few right past the lens
    vec3 p0 = (side < 0. ? uCannonL : uCannonR) + vec3(side * .22 * aB.x, 0., zo);
    vec3 v0 = vec3(-side * (.3 + 2.7 * aB.z * aB.z), 2.8 + 7.2 * fract(aA.w * 7.31), (fract(aB.x * 5.7) - .5) * 2.8);
    float e = (1. - exp(-k * tau)) / k;
    p = p0 + v0 * e + vec3(0., -vt * (tau - e), 0.);
  } else {                                               // drifting flakes that fill the air afterwards
    tau = uTau1 - .30 - aA.w * .35;
    p = vec3((aB.x - .5) * 4.6, 3.1 - mod(vt * .8 * tau + aB.y * 5.4, 5.4), aB.z < .2 ? -(.9 + 6.5 * aB.z) : -(2.6 + 5. * aB.z));
  }
  float s = 1. - exp(-k * max(tau, 0.));
  float fl = .05 + .09 * aB.z;
  p.x += fl * sin(tau * (2.2 + 2. * aA.z) + aA.x * 40.) * s;
  p.z += fl * cos(tau * (1.7 + 2. * aA.y) + aA.w * 40.) * s;
  // tumbling
  float th = aA.w * 6.283 + tau * (5. + 13. * aB.x), ps = aB.y * 6.283 + tau * .9;
  vec3 ax = normalize(vec3(cos(ps), .35 * sin(ps * 1.7 + aA.z * 6.), sin(ps)));
  vec3 e1 = normalize(cross(ax, vec3(0., 1., 0.)));
  vec3 e1r = e1 * cos(th) + cross(ax, e1) * sin(th);
  vec3 nrm = cross(e1r, ax);
  float sz = .015 + .02 * aB.z;
  vec3 A1w = e1r * sz * (.55 + .45 * aA.y), A2w = ax * sz * (1. + .7 * aA.x);
  vec4 c0 = uVP * vec4(p, 1.), c1 = uVP * vec4(p + A1w, 1.), c2 = uVP * vec4(p + A2w, 1.);
  vec2 s0 = c0.xy / c0.w;
  vec2 A1 = (c1.xy / c1.w - s0) * uRes * .5, A2 = (c2.xy / c2.w - s0) * uRes * .5;
  float l2 = max(length(A2), 1e-3);
  float det = A1.x * A2.y - A1.y * A2.x;
  if (abs(det) < .7 * l2) {                              // edge-on: keep a hairline of thickness
    A1 = vec2(-A2.y, A2.x) / l2 * .7 * (det < 0. ? -1. : 1.);
    det = A1.x * A2.y - A1.y * A2.x;
  }
  float zv = c0.w;
  float blur = min(uAperture * abs(1. / zv - 1. / uFocus) * .85, 70.) * uPxs;
  vec2 ext = abs(A1) + abs(A2) + blur + 1.5;
  vec2 d = q * ext;
  vD = d; vAx = vec4(A2.y, -A2.x, -A1.y, A1.x) / det;
  vHh = vec2(abs(det) / l2, abs(det) / max(length(A1), 1e-3));
  vBlur = blur; vZ = zv;
  float area = 4. * abs(det);
  vAlpha = pow(clamp(area / ((2. * vHh.x + 2. * blur) * (2. * vHh.y + 2. * blur)), 0., 1.), .55);
  // paper lit from behind and above; foil throws hard glints
  vec3 L = normalize(vec3(.15, .75, -.55));
  float ndl = dot(nrm, L);
  vec3 base = pal(fract(aA.x * 13.7 + aB.y * 3.1), gold);
  vec3 V = normalize(uEye - p), Hh = normalize(L + V);
  float sp = pow(abs(dot(nrm, Hh)), 42.) + .5 * pow(abs(dot(nrm, normalize(vec3(-.4, .6, .7) + V))), 30.);
  vCol = (base * (.38 + .62 * abs(ndl)) + (gold > .5 ? vec3(1., .78, .35) : vec3(.9, .95, 1.)) * sp * 5.) * uLit;
  gl_Position = vec4(c0.xy + d * 2. / uRes * c0.w, c0.z, c0.w);
  if (tau < 0. || zv < .3) gl_Position = vec4(2., 2., 2., 1.);
}`;
const FS_CONF = GLSL + `
in vec2 vD; in vec4 vAx; in vec2 vHh; in vec3 vCol; in float vBlur, vZ, vAlpha;
uniform sampler2D tFgCol, tFgAux; uniform vec2 uRes;
out vec4 o;
void main(){
  float u = dot(vAx.xy, vD), v = dot(vAx.zw, vD);
  float sd = max((abs(u) - 1.) * vHh.x, (abs(v) - 1.) * vHh.y);
  float b = vBlur + .75;
  float a = ss(b, -b, sd) * vAlpha;
  vec2 suv = gl_FragCoord.xy / uRes;
  vec4 fa = texture(tFgAux, suv);
  float behind = ss(.02, .14, vZ - fa.x);                 // behind a player?
  float near = clamp(fa.y * 1.7, 0., 1.);                 // soft halo around the players
  a *= 1. - max(behind * texture(tFgCol, suv).a, (1. - behind) * near);   // nothing ever sits on a face or a kit
  o = vec4(vCol * a, a);
}`;

const FS_ADD = GLSL + `in vec2 vUV; uniform sampler2D tSrc; uniform float uW; out vec4 o; void main(){ o = texture(tSrc, vUV) * uW; }`;

// Bloom chain (dual filtering)
const FS_PREF = GLSL + `
in vec2 vUV; uniform sampler2D tSrc; uniform vec2 uPx; out vec4 o;
void main(){
  vec4 c = texture(tSrc, vUV + uPx * vec2(-.5, -.5)) + texture(tSrc, vUV + uPx * vec2(.5, -.5)) + texture(tSrc, vUV + uPx * vec2(-.5, .5)) + texture(tSrc, vUV + uPx * vec2(.5, .5));
  c *= .25;
  float m = max(max(c.r, c.g), c.b);
  vec3 hi = min(c.rgb, vec3(40.)) * ss(1.0, 2.2, m);      // only true HDR blooms: lamps, flashes, glints
  o = vec4(hi + c.rgb * .012, c.a);
}`;
const FS_DOWN = GLSL + `
in vec2 vUV; uniform sampler2D tSrc; uniform vec2 uPx; out vec4 o;
void main(){
  vec4 c = texture(tSrc, vUV) * 4.;
  c += texture(tSrc, vUV + uPx * vec2(-1., -1.)) + texture(tSrc, vUV + uPx * vec2(1., -1.)) + texture(tSrc, vUV + uPx * vec2(-1., 1.)) + texture(tSrc, vUV + uPx * vec2(1., 1.));
  o = c / 8.;
}`;
const FS_UP = GLSL + `
in vec2 vUV; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uW; out vec4 o;
void main(){
  vec4 c = texture(tSrc, vUV + uPx * vec2(-2., 0.)) + texture(tSrc, vUV + uPx * vec2(2., 0.)) + texture(tSrc, vUV + uPx * vec2(0., -2.)) + texture(tSrc, vUV + uPx * vec2(0., 2.));
  c += 2. * (texture(tSrc, vUV + uPx * vec2(-1., 1.)) + texture(tSrc, vUV + uPx * vec2(1., 1.)) + texture(tSrc, vUV + uPx * vec2(-1., -1.)) + texture(tSrc, vUV + uPx * vec2(1., -1.)));
  o = c / 12. * uW;
}`;

// Volumetric light shafts: each floodlight scatters in the haze, and the players cut shadows into it.
const FS_RAYS = GLSL + `
in vec2 vUV; uniform sampler2D tCov; uniform vec4 uLight[3]; uniform float uAspect, uTime; out vec4 o;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){
  vec3 acc = vec3(0.);
  float j = ign(gl_FragCoord.xy);
  for (int l = 0; l < 3; l++) {
    float I = uLight[l].z; if (I < .002) continue;
    vec2 d = uLight[l].xy - vUV;
    vec2 da = d * vec2(uAspect, 1.);
    float dist = length(da), ang = atan(da.y, da.x);
    float pat = .52 + .48 * sin(ang * 13. + uTime * .55 + float(l) * 2.1) * sin(ang * 31. - uTime * .38 + float(l));
    pat *= .7 + .3 * sin(ang * 71. + uTime * .9);
    float occ = 0.;
    const int N = 22;
    for (int i = 0; i < N; i++) occ += texture(tCov, vUV + d * (float(i) + j) / float(N)).a;
    float vis = exp(-occ * 1.25);
    float fall = exp(-dist * 1.9) + .25 * exp(-dist * 9.);
    acc += mix(vec3(.50, .68, 1.), vec3(.9, .95, 1.), exp(-dist * 5.)) * I * pat * pat * vis * fall;
  }
  o = vec4(acc, 1.);
}`;
const FS_BLUR9 = GLSL + `
in vec2 vUV; uniform sampler2D tSrc; uniform vec2 uPx; out vec4 o;
void main(){ vec4 c = vec4(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture(tSrc, vUV + vec2(float(x), float(y)) * uPx * 1.25); o = c / 9.; }`;

// Lens flares: sprites anchored to the floodlights, dimmed when a player passes in front of the source.
const VS_FLARE = GLSL + `
layout(location=0) in vec4 aPS;   // centre ndc, half size ndc
layout(location=1) in vec4 aC;    // rgb, intensity
layout(location=2) in vec4 aM;    // rotation, type, light uv
uniform sampler2D tCov; uniform float uAR;
out vec2 vQ; out vec4 vCol; flat out float vType;
void main(){
  vec2 q = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2. - 1.;
  float vis = 0.;
  for (int i = 0; i < 5; i++) {
    vec2 off = i == 0 ? vec2(0.) : .012 * vec2(cos(float(i) * 1.5708), sin(float(i) * 1.5708) * uAR);
    vec2 uv = aM.zw + off;
    float inside = step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.);
    vis += 1. - textureLod(tCov, uv, 0.).a * inside;
  }
  vis /= 5.;
  vec2 edge = ss(vec2(1.35), vec2(1.0), abs(aM.zw * 2. - 1.));
  vis *= edge.x * edge.y;
  float cr = cos(aM.x), sr = sin(aM.x);
  vec2 p = q * aPS.zw; p.y /= uAR;                    // work in square space
  p = vec2(cr * p.x - sr * p.y, sr * p.x + cr * p.y); p.y *= uAR;
  vQ = q; vCol = vec4(aC.rgb, aC.a * vis); vType = aM.y;
  gl_Position = vec4(aPS.xy + p, 0., 1.);
}`;
const FS_FLARE = GLSL + `
in vec2 vQ; in vec4 vCol; flat in float vType; out vec4 o;
void main(){
  float r = length(vQ), v;
  if (vType < .5) v = (exp(-r * r * 6.) * .55 + .45 / (1. + r * r * 60.)) * ss(1., .55, r);
  else if (vType < 1.5) v = exp(-vQ.y * vQ.y * 5.) * pow(max(1. - abs(vQ.x), 0.), 3.2);
  else if (vType < 2.5) v = ss(.07, 0., abs(r - .84)) * .8 + ss(1., .3, r) * .06;
  else v = ss(1., .55, r) * (.35 + .65 * r * r);
  o = vec4(vCol.rgb * v * vCol.a, 0.);
}`;

// Finishing: lens distortion, chromatic aberration, zoom blur, bloom, shafts, tone curve, grade, vignette, grain.
const FS_FINAL = GLSL + `
in vec2 vUV;
uniform sampler2D tScene, tBloom, tRays;
uniform vec2 uRes, uZoomC;
uniform float uTime, uCA, uDist, uZoomBlur, uVig, uFlash, uExposure, uBloom, uRaysAmt, uSat, uGrain;
out vec4 o;
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 shoulder(vec3 x){ x = clamp(x, 0., 4.); return mix(x, .74 + .26 * tanh((x - .74) / .26), step(.74, x)); }
vec3 enc(vec3 c){ return mix(12.92 * c, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main(){
  vec2 p = vUV * 2. - 1.; p.x *= uRes.x / uRes.y;
  float r2 = dot(p, p);
  vec2 uv = .5 + (vUV - .5) * (1. + uDist * (r2 - 1.6));
  vec2 dir = uv - .5;
  float ca = uCA * (.35 + r2);
  int n = uZoomBlur > .002 ? 12 : 1;
  float jit = h12(gl_FragCoord.xy + uTime * 61.);
  vec3 acc = vec3(0.); float cov = 0.;
  for (int i = 0; i < n; i++) {
    float f = n > 1 ? (float(i) + jit) / float(n) : 0.;
    vec2 q = uZoomC + (uv - uZoomC) * (1. - uZoomBlur * f);
    vec2 g = texture(tScene, q).ga;
    acc += vec3(texture(tScene, q + dir * ca).r, g.x, texture(tScene, q - dir * ca).b); cov += g.y;
  }
  vec3 col = acc / float(n); cov /= float(n);
  col += texture(tBloom, uv).rgb * uBloom;
  col += texture(tRays, uv).rgb * uRaysAmt * (1. - .78 * cov);
  col = col * uExposure + uFlash * vec3(.92, .96, 1.);
  col = shoulder(col);
  float l = dot(col, vec3(.2126, .7152, .0722));
  col = mix(vec3(l), col, uSat);
  col = mix(col, col * col * (3. - 2. * col), .22);                       // gentle contrast
  col *= mix(vec3(1.), vec3(.96, .99, 1.05), ss(.5, 0., l));        // cool shadows
  col *= 1. - uVig * ss(.35, 1.9, r2) * .62;
  col = enc(clamp(col, 0., 1.));
  float g = h12(gl_FragCoord.xy + fract(uTime * 7.13) * 917.) + h12(gl_FragCoord.xy * 1.37 + fract(uTime * 3.71) * 431.) - 1.;
  col += g * uGrain * (.55 + .45 * (1. - l));
  o = vec4(col, 1.);
}`;

// ───────────────────────────────────────────────────────────── assets
const meta = await (await fetch('assets/meta.json')).json();
const [tFgTex, tPlate, tMatte, tNormal, dFg, dBg] = await Promise.all([
  loadTexture('assets/fg.jpg'), loadTexture('assets/plate.jpg', { wrap: gl.MIRRORED_REPEAT }),
  loadTexture('assets/matte.png', { srgb: false }), loadTexture('assets/normal.jpg', { srgb: false }),
  loadDepth('assets/depth_fg.bin', meta.depthW, meta.depthH, gl.CLAMP_TO_EDGE),
  loadDepth('assets/depth_bg.bin', meta.depthW, meta.depthH, gl.MIRRORED_REPEAT),
]);

const F0 = 1 / Math.tan(meta.fovy * D2R / 2), ASRC = meta.w / meta.h, AR = H / W;
const UCAM = [ASRC / F0, 1 / F0, 1 / meta.zn - 1 / meta.zf, 1 / meta.zf];
const ZPLANE = 2.35, RELIEF = 0.62;        // players keep 62 % of their depth relief around the feet plane
const depthToZ = d => 1 / (d * UCAM[2] + UCAM[3]);
function sampleDepth(D, u, v) {
  const x = clamp(Math.round(u * meta.depthW - .5), 0, meta.depthW - 1), y = clamp(Math.round(v * meta.depthH - .5), 0, meta.depthH - 1);
  return D.data[y * meta.depthW + x];
}
const unproject = (u, v, z) => [(2 * u - 1) * UCAM[0] * z, (1 - 2 * v) * UCAM[1] * z, -z];
const bgPoint = (u, v) => unproject(u, v, depthToZ(sampleDepth(dBg, u, v)));
const fgZ = (u, v) => mix(ZPLANE, depthToZ(sampleDepth(dFg, u, v)), RELIEF);
const PIVOT = unproject(0.50, 0.40, fgZ(0.44, 0.40));           // the players' chests: the camera orbits this point
const PIVOT_DIST = Math.hypot(...PIVOT);
const LIGHTS = meta.lights.slice(0, 3).map(l => ({ ...l, P: unproject(l.u, l.v, depthToZ(l.d)) }));
const GROUND = bgPoint(0.47, 0.935);                            // the turf between the players' feet
const CANNON_L = bgPoint(0.0, 0.90), CANNON_R = bgPoint(1.0, 0.90);
CANNON_L[0] -= 0.28; CANNON_R[0] += 0.28; CANNON_L[2] = CANNON_R[2] = -2.3;

const bgMesh = gridMesh(-0.32, -0.24, 1.32, 1.24, 180, 300);
const fgMesh = gridMesh(0, 0.05, 1, 0.985, 376, 626);

// instance data
const rnd = rng(20261114);
const flashData = new Float32Array(meta.flashes.length * 8);
meta.flashes.forEach((f, i) => flashData.set([f[0], f[1], f[2], rnd(), 0.55 + 1.9 * rnd(), rnd(), 5 + 16 * rnd() * rnd(), rnd()], i * 8));
const flashes = instanced(flashData, 8, [[0, 4, 0], [1, 4, 4]]);
const NCONF = 1500, confData = new Float32Array(NCONF * 8); for (let i = 0; i < confData.length; i++) confData[i] = rnd();
const confetti = instanced(confData, 8, [[0, 4, 0], [1, 4, 4]]);
const MAXFLARE = 96, flareData = new Float32Array(MAXFLARE * 12);
const flares = instanced(flareData, 12, [[0, 4, 0], [1, 4, 4], [2, 4, 8]], gl.DYNAMIC_DRAW);

// programs
const P = {
  bg: program(VS_MESH, FS_BG), flash: program(VS_FLASH, FS_FLASH), fg: program(VS_MESH, FS_FG), dof: program(VS_FULL, FS_DOF),
  comp: program(VS_FULL, FS_COMP), conf: program(VS_CONF, FS_CONF), add: program(VS_FULL, FS_ADD),
  pref: program(VS_FULL, FS_PREF), down: program(VS_FULL, FS_DOWN), up: program(VS_FULL, FS_UP), rays: program(VS_FULL, FS_RAYS),
  blur9: program(VS_FULL, FS_BLUR9), flare: program(VS_FLARE, FS_FLARE), final: program(VS_FULL, FS_FINAL),
};

// render targets
const RT = {
  bg: target(W, H, { depth: true }), fg: target(W, H, { n: 2, depth: true }), bgBlur: target(W / 2, H / 2),
  scene: target(W, H), accum: target(W, H), cov: target(W >> 2, H >> 2), rays: target(W >> 2, H >> 2), rays2: target(W >> 2, H >> 2),
  bloom: [],
};
for (let i = 1, w = W, h = H; i <= 6; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); RT.bloom.push(target(w, h)); }

// ───────────────────────────────────────────────────────────── camera
const IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const NEAR = 0.15, FAR = 300;
function buildCamera(c, jx = 0, jy = 0) {
  const ya = c.yaw * D2R, pi = c.pitch * D2R, cy = Math.cos(ya), sy = Math.sin(ya), cp = Math.cos(pi), sp = Math.sin(pi);
  const right = [cy, 0, -sy], up = [sy * sp, cp, cy * sp], back = [sy * cp, -sp, cy * cp];
  // orbit: the reference offset (-PIVOT) rotated about the pivot, then pushed in/out
  const k = (PIVOT_DIST * (1 + c.vert) - c.dolly) / PIVOT_DIST;
  const v = [-PIVOT[0] * k, -PIVOT[1] * k, -PIVOT[2] * k];
  const pos = [PIVOT[0] + right[0] * v[0] + up[0] * v[1] + back[0] * v[2], PIVOT[1] + right[1] * v[0] + up[1] * v[1] + back[1] * v[2], PIVOT[2] + right[2] * v[0] + up[2] * v[1] + back[2] * v[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const V = new Float32Array([right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0, -dot(right, pos), -dot(up, pos), -dot(back, pos), 1]);
  const f = F0 * (1 + c.vert);                                  // dolly-zoom: lens tightens exactly as the camera retreats
  const Pm = new Float32Array([f / (W / H), 0, 0, 0, 0, f, 0, 0, 0, 0, (FAR + NEAR) / (NEAR - FAR), -1, 0, 0, 2 * FAR * NEAR / (NEAR - FAR), 0]);
  // 2D lens shift / punch-in / roll, applied after projection
  const z = c.zoom, r = c.roll * D2R, cr = Math.cos(r), sr = Math.sin(r);
  const M2 = new Float32Array([z * cr, z * sr / AR, 0, 0, -z * sr * AR, z * cr, 0, 0, 0, 0, 1, 0,
  -z * (cr * c.cx - sr * AR * c.cy) + c.shx + jx, -z * (sr / AR * c.cx + cr * c.cy) + c.shy + jy, 0, 1]);
  // clip' = M2 * clip, with the 2D translation riding on w so it stays a screen-space shift
  const PV = mul4(Pm, V), VP = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    const x = PV[col * 4], y = PV[col * 4 + 1], zc = PV[col * 4 + 2], w = PV[col * 4 + 3];
    VP[col * 4] = M2[0] * x + M2[4] * y + M2[12] * w;
    VP[col * 4 + 1] = M2[1] * x + M2[5] * y + M2[13] * w;
    VP[col * 4 + 2] = zc; VP[col * 4 + 3] = w;
  }
  return { VP, inv: inv4(VP), pos, projZ: [Pm[10], Pm[14]] };
}
const project = (VP, p) => { const c = xf4(VP, [p[0], p[1], p[2]]); return [c[0] / c[3], c[1] / c[3], c[3]]; };

// how far does the picture travel during the shutter? -> number of motion-blur samples
const PROBES = [PIVOT, [0.7, 1.0, -3.0], [-0.7, -0.9, -2.4], [7, 5, -22], [-7, 5, -22], [6, -3, -14], [-6, -3, -14]];
function subSamples(t0, t1) {
  const A = buildCamera(state(t0).cam).VP, B = buildCamera(state(t1).cam).VP;
  let m = 0;
  for (const p of PROBES) { const a = project(A, p), b = project(B, p); m = Math.max(m, Math.hypot((a[0] - b[0]) * W / 2, (a[1] - b[1]) * H / 2)); }
  const st = state((t0 + t1) / 2);
  const burst = (st.tau1 > 0 && st.simSpeed > 0.6) ? 4 : 1;
  return clamp(Math.ceil(m / (2.4 * PXS + 0.6)), burst, MAX_SUB);
}
const HALTON = Array.from({ length: 16 }, (_, i) => { const h = (n, b) => { let f = 1, r = 0; while (n > 0) { f /= b; r += f * (n % b); n = Math.floor(n / b); } return r; }; return [h(i + 1, 2) - .5, h(i + 1, 3) - .5]; });

// ───────────────────────────────────────────────────────────── drawing
function modelPop(s) { const m = new Float32Array(IDENT); m[0] = m[5] = m[10] = s; m[12] = PIVOT[0] * (1 - s); m[13] = PIVOT[1] * (1 - s); m[14] = PIVOT[2] * (1 - s); return m; }
const lightUniform = new Float32Array(32);

function drawScene(S, weight, k) {
  const j = HALTON[k % 16];
  const cam = buildCamera(S.cam, j[0] * 1.2 / W, j[1] * 1.2 / H);

  // 1 · stadium
  RT.bg.bind();
  gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
  gl.clearColor(0, 0, 0, 1000); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  lightUniform.fill(0);
  meta.lights.slice(0, 8).forEach((l, i) => lightUniform.set([l.u, l.v, l.r, i < 3 ? S.lights[i] : Math.min(S.lights[i % 3], 1)], i * 4));
  P.bg.use().m('uVP', cam.VP).m('uModel', IDENT).fv('uCam', 4, UCAM).f('uRelief', 0, 1).tex('tDepth', dBg.t).tex('tPlate', tPlate)
    .f('uExp', S.bgExp).f('uDark', S.dark).f('uAspectSrc', ASRC).fv('uLights', 4, lightUniform);
  gl.bindVertexArray(bgMesh.vao); gl.drawElements(gl.TRIANGLES, bgMesh.count, gl.UNSIGNED_INT, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
  P.flash.use().m('uVP', cam.VP).fv('uCam', 4, UCAM).f('uRes', W, H).f('uTime', S.t).f('uRate', S.crowdRate).f('uGain', S.crowdGain).f('uSize', 15 * PXS * (0.7 + 0.3 * S.cam.zoom));
  gl.bindVertexArray(flashes.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, flashes.count);
  gl.depthMask(true);

  // 2 · players
  RT.fg.bind();
  gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 1, [1000, 0, 0, 0]); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  P.fg.use().m('uVP', cam.VP).m('uModel', modelPop(S.pop)).fv('uCam', 4, UCAM).f('uRelief', ZPLANE, RELIEF).tex('tDepth', dFg.t)
    .tex('tFg', tFgTex).tex('tMatte', tMatte).tex('tNormal', tNormal)
    .f('uExp', S.fgExp).f('uFlash', S.fgFlash).f('uDark', S.dark).f('uRim', S.rimDir[0], S.rimDir[1], S.rim).f('uSweep', S.sweep, S.sweepAmt, 0);
  gl.bindVertexArray(fgMesh.vao); gl.drawElements(gl.TRIANGLES, fgMesh.count, gl.UNSIGNED_INT, 0);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);

  // 3 · depth of field on the stadium
  RT.bgBlur.bind();
  P.dof.use().tex('tBg', RT.bg.tex[0]).f('uPx', 1 / W, 1 / H).f('uAperture', S.aperture * PXS).f('uFocus', S.focus).f('uMaxR', 26 * PXS);
  fullscreen();

  // 4 · composite
  const pc = project(cam.VP, PIVOT);
  RT.scene.bind();
  P.comp.use().tex('tBg', RT.bg.tex[0]).tex('tBgBlur', RT.bgBlur.tex[0]).tex('tFgCol', RT.fg.tex[0]).tex('tFgAux', RT.fg.tex[1])
    .m('uInvVP', cam.inv).f('uProjZ', cam.projZ[0], cam.projZ[1]).f('uAspect', W / H).f('uPxs', PXS)
    .f('uPulseC', ...GROUND).fv('uPulse', 3, new Float32Array([...S.pulse[0], ...S.pulse[1]]))
    .f('uShock', pc[0] * .5 + .5, pc[1] * .5 + .5 - 0.12, S.shock[0], S.shock[1]).f('uSep', 0.30 * S.on).f('uHaze', S.on);
  fullscreen();

  // 5 · particles, depth-tested against the players by hand
  if (S.tau1 > 0) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    P.conf.use().m('uVP', cam.VP).f('uRes', W, H).f('uTau1', S.tau1).f('uTau2', S.tau2).f('uFocus', S.focus).f('uAperture', S.aperture).f('uLit', 0.25 + 0.75 * S.on)
      .f('uPxs', PXS).f('uCannonL', ...CANNON_L).f('uCannonR', ...CANNON_R).f('uEye', ...cam.pos).tex('tFgCol', RT.fg.tex[0]).tex('tFgAux', RT.fg.tex[1]);
    gl.bindVertexArray(confetti.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, confetti.count);
    gl.disable(gl.BLEND);
  }

  // 6 · into the shutter accumulation
  RT.accum.bind();
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  P.add.use().tex('tSrc', RT.scene.tex[0]).f('uW', weight);
  fullscreen();
  gl.disable(gl.BLEND);
  return cam;
}

function buildFlares(S, cam) {
  let n = 0;
  const put = (x, y, sx, sy, r, g, b, I, rot, type, lu, lv) => { if (n < MAXFLARE) flareData.set([x, y, sx, sy, r, g, b, I, rot, type, lu, lv], n++ * 12); };
  const lightU = [];
  LIGHTS.forEach((L, i) => {
    const p = project(cam.VP, L.P), I = S.lights[i] * S.flare * (i === 2 ? 0.8 : 1);
    lightU.push(p[0] * .5 + .5, p[1] * .5 + .5, p[2] > 0 ? S.lights[i] * (i === 2 ? 0.8 : 1) : 0, 0);
    if (p[2] <= 0 || I < 0.003) return;
    const [x, y] = p, u = x * .5 + .5, v = y * .5 + .5, br = 1 + 0.06 * noise1(S.t * 11 + i * 3);
    put(x, y, 0.50, 0.50 / AR, .42, .60, 1.0, 0.15 * I * br, 0, 0, u, v);                    // wide veil
    put(x, y, 0.085, 0.085 / AR, 1.0, 1.0, 1.0, 0.75 * I * br, 0, 0, u, v);                    // hot core
    put(x, y, 2.3, 0.0095, .30, .52, 1.0, 0.80 * I * br, 0, 1, u, v);                        // anamorphic streak
    put(x, y, 1.0, 0.0038, .85, .92, 1.0, 0.9 * I * br, 0, 1, u, v);
    put(x, y, 0.36, 0.0034, .7, .82, 1.0, 0.42 * I, 1.02, 1, u, v);                          // iris spikes
    put(x, y, 0.36, 0.0034, .7, .82, 1.0, 0.42 * I, -1.02, 1, u, v);
    const ghosts = [[-0.32, .045, [.3, .9, .8], 3, .07], [0.28, .028, [1, .55, .2], 3, .09], [0.55, .075, [.5, .35, 1], 3, .05], [0.92, .11, [.2, .6, 1], 3, .035], [1.38, .055, [1, .4, .7], 3, .06]];
    for (const [kk, sz, c, ty, gi] of ghosts) put(-x * kk, -y * kk, sz, sz / AR, c[0], c[1], c[2], gi * I, 0, ty, u, v);
  });
  return { n, lightU };
}

function post(S, cam) {
  // coverage (who is in front of the lights?) at quarter res
  RT.cov.bind(); P.down.use().tex('tSrc', RT.accum.tex[0]).f('uPx', 2 / W, 2 / H); fullscreen();
  const { n, lightU } = buildFlares(S, cam);
  // light shafts
  RT.rays.bind(); P.rays.use().tex('tCov', RT.cov.tex[0]).fv('uLight', 4, new Float32Array(lightU)).f('uAspect', W / H).f('uTime', S.t); fullscreen();
  RT.rays2.bind(); P.blur9.use().tex('tSrc', RT.rays.tex[0]).f('uPx', 4 / W, 4 / H); fullscreen();
  // flares straight into the HDR frame
  RT.accum.bind(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  gl.bindVertexArray(flares.vao); gl.bindBuffer(gl.ARRAY_BUFFER, flares.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, flareData.subarray(0, n * 12));
  P.flare.use().tex('tCov', RT.cov.tex[0]).f('uAR', AR);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  gl.disable(gl.BLEND);
  // bloom
  const B = RT.bloom;
  B[0].bind(); P.pref.use().tex('tSrc', RT.accum.tex[0]).f('uPx', 1 / W, 1 / H); fullscreen();
  for (let i = 1; i < B.length; i++) { B[i].bind(); P.down.use().tex('tSrc', B[i - 1].tex[0]).f('uPx', 1 / B[i - 1].w, 1 / B[i - 1].h); fullscreen(); }
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  for (let i = B.length - 1; i > 0; i--) { B[i - 1].bind(); P.up.use().tex('tSrc', B[i].tex[0]).f('uPx', 1 / B[i].w, 1 / B[i].h).f('uW', 0.92); fullscreen(); }
  gl.disable(gl.BLEND);
  // finishing
  const pc = project(cam.VP, PIVOT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.drawBuffers([gl.BACK]); gl.viewport(0, 0, W, H);
  P.final.use().tex('tScene', RT.accum.tex[0]).tex('tBloom', B[0].tex[0]).tex('tRays', RT.rays2.tex[0])
    .f('uRes', W, H).f('uZoomC', pc[0] * .5 + .5, pc[1] * .5 + .5 + 0.1).f('uTime', S.t).f('uCA', S.ca).f('uDist', S.dist).f('uZoomBlur', S.zoomBlur)
    .f('uVig', S.vig).f('uFlash', S.flash).f('uExposure', S.exposure).f('uBloom', 0.50).f('uRaysAmt', S.raysAmt * 0.68).f('uSat', S.sat).f('uGrain', 0.032);
  fullscreen();
}

function renderTime(t) {
  const h = SHUTTER / FPS / 2;
  let t0 = t - h, t1 = t + h;
  for (const c of CUTS) { if (t0 < c && t1 > c) { if (t >= c) t0 = c; else t1 = c - 1e-4; } }   // the shutter never straddles a cut
  t0 = Math.max(t0, 0);
  const K = subSamples(t0, t1);
  RT.accum.bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  let cam;
  for (let k = 0; k < K; k++) cam = drawScene(state(t0 + (k + .5) / K * (t1 - t0)), 1 / K, k);
  const S = state(clamp(t, t0, t1));
  post(S, buildCamera(S.cam));
  return K;
}

// ───────────────────────────────────────────────────────────── API (render.js) + live playback
window.CELEBRATION = { W, H, FPS, DUR, frames: Math.round(DUR * FPS) };
window.renderFrame = i => renderTime((i + 0.5) / FPS);
window.renderAt = t => renderTime(t);
window.grab = () => canvas.toDataURL('image/png');
window.READY = true;

if (qs.has('t')) renderTime(+qs.get('t'));
else if (!qs.has('offline')) {                 // live playback: loop the shot, holding the last frame for a beat
  const start = performance.now();
  const loop = () => { renderTime(Math.min(((performance.now() - start) / 1000) % (DUR + 0.6), DUR - 1e-3)); requestAnimationFrame(loop); };
  loop();
}
})().catch(e => { console.error(e); window.ERROR = String(e && e.stack || e); });
