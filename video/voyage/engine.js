/* VOYAGE — 3 stills → 9 s of 3D cinematography, rendered in WebGL2.
 *
 * Each still is rebuilt as a layered 3D scene:
 *   plate  : AI-inpainted clean background (LaMa), displaced by its own depth
 *   world  : the original picture as a depth-displaced mesh, torn at depth discontinuities
 *   hero   : the boy as a soft-alpha relief layer (keeps face & proportions intact)
 * A real perspective camera (orbit / dolly / dolly-zoom / roll / lens) flies through it.
 * HDR pipeline: water shading with sun glints → thin-lens depth of field with bokeh →
 * 3D particles (light motes, refractive droplets & bubbles) → per-pixel motion blur from
 * 3D reprojection → bloom, anamorphic streaks, god rays, lens ghosts → over/under water
 * split, lens drops, flashes → filmic tone & grade.
 *
 * API: await Voyage.init(canvas, {width, height, lowres}) ; Voyage.render(t)
 */
(function () {
  'use strict';
  const DURATION = 9, FPS = 60, OA = 9 / 16, IA = 941 / 1672, DEG = Math.PI / 180;

  // =========================================================================== math
  const M4 = {
    mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
    persp(fovy, asp, n, f) { const t = 1 / Math.tan(fovy / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; },
    look(e, c, up) {
      let z = norm(sub(e, c)), x = norm(cross(up, z)), y = cross(z, x);
      return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]);
    },
    rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
    trans(x, y, z) { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]); },
    inv(m) {
      const a = m, o = new Float32Array(16);
      const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5],
        b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6], b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12],
        b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
      const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
      o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
      o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
      o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
      o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d;
      return o;
    },
    xf(m, p) { const x = p[0], y = p[1], z = p[2], w = p.length > 3 ? p[3] : 1; return [m[0] * x + m[4] * y + m[8] * z + m[12] * w, m[1] * x + m[5] * y + m[9] * z + m[13] * w, m[2] * x + m[6] * y + m[10] * z + m[14] * w, m[3] * x + m[7] * y + m[11] * z + m[15] * w]; },
  };
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function scl(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function len(a) { return Math.hypot(a[0], a[1], a[2]); }
  function norm(a) { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }
  function smooth(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function mix(a, b, t) { return a + (b - a) * t; }
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // =========================================================================== scenes
  // Camera keys (local time): target (tu,tv,td = image uv + disparity), yaw/pitch orbit (deg) around it,
  // k = distance multiplier (1 = original viewpoint), roll, fov (vertical deg), fd = focus disparity,
  // ap = aperture (blur radius at infinity, fraction of frame height), tm = tangent multiplier.
  const SCENES = [
    {
      id: 1, start: 0, dur: 4, zn: 1.5, zf: 14, fov0: 50, sun: [-0.18, -0.06], boy: [0.03, 1, 0.15, 0.93],
      files: ['img1_x4.png', 'img1.png', 'plate1.jpg', 'geo1.png', 'fx1.png'],
      keys: [
        { t: 0.00, tu: .80, tv: .70, td: .88, yaw: 26, pitch: 2, k: 1.0, roll: -8, fov: 24, fd: .88, ap: .014, tm: 1.25 },
        { t: 0.55, tu: .66, tv: .58, td: .68, yaw: 6, pitch: 1, k: .80, roll: -2, fov: 50, fd: .62, ap: .010 },
        { t: 1.40, tu: .52, tv: .38, td: .56, yaw: -14, pitch: 4, k: .92, roll: 1, fov: 46, fd: .57, ap: .008 },
        { t: 2.45, tu: .51, tv: .36, td: .56, yaw: 14, pitch: 8, k: .92, roll: 3, fov: 44, fd: .57, ap: .008, tm: .6 },
        { t: 3.35, tu: .50, tv: .26, td: .58, yaw: 4, pitch: 3, k: 1.90, roll: 0, fov: 22.5, fd: .58, ap: .012, tm: 1.2 },
        { t: 3.62, tu: .74, tv: .57, td: .10, yaw: 2, pitch: 10, k: .55, roll: 6, fov: 52, fd: .12, ap: .006 },
        { t: 3.96, tu: .77, tv: .62, td: .07, yaw: 0, pitch: 38, k: .12, roll: 12, fov: 66, fd: .07, ap: .004, tm: 1.3 },
      ],
      fx(lt) {
        return {
          expo: 1, glint: 1 + 1.2 * smooth(2.4, 3.3, lt), bloom: [.35, .25], streak: .25 + .3 * smooth(2.4, 3.4, lt),
          rays: .15, flare: .5, mbGain: 1.25 + 1.2 * smooth(3.4, 3.9, lt), motes: 1, tau: lt,
          water: lt > 3.84 ? { line: mix(1.15, -0.2, smooth(3.86, 3.95, lt)), amt: 1, env: .75 * smooth(3.9, 4.0, lt) } : null,
          bubbles: smooth(3.84, 3.9, lt),
        };
      },
    },
    {
      id: 2, start: 4, dur: 2, zn: 1.3, zf: 12, fov0: 50, sun: [0.02, 0.0], boy: [0, 1, 0.11, 0.97],
      files: ['img2_x4.png', 'img2.png', 'plate2.jpg', 'geo2.png', 'fx2.png'],
      keys: [
        { t: -0.12, tu: .46, tv: .90, td: .60, yaw: 18, pitch: 30, k: .42, roll: 11, fov: 62, fd: .60, ap: .006 },
        { t: 0.00, tu: .46, tv: .86, td: .60, yaw: 13, pitch: 26, k: .50, roll: 8, fov: 60, fd: .60, ap: .006 },
        { t: 0.24, tu: .48, tv: .64, td: .55, yaw: 5, pitch: 12, k: .72, roll: 3, fov: 53, fd: .52, ap: .007 },
        { t: 0.45, tu: .46, tv: .42, td: .47, yaw: -8, pitch: 5, k: .88, roll: -1, fov: 48, fd: .50, ap: .007 },
        { t: 1.12, tu: .44, tv: .66, td: .56, yaw: -15, pitch: 15, k: .72, roll: 2, fov: 50, fd: .56, ap: .007 },
        { t: 1.28, tu: .60, tv: .56, td: .55, yaw: -13, pitch: 6, k: .86, roll: -3, fov: 56, fd: .55, ap: .008 },
        { t: 1.64, tu: .60, tv: .56, td: .55, yaw: 12, pitch: 9, k: .82, roll: 4, fov: 54, fd: .55, ap: .009 },
        { t: 1.78, tu: .57, tv: .50, td: .52, yaw: 15, pitch: 10, k: .70, roll: 5, fov: 50, fd: .52, ap: .008 },
        { t: 2.00, tu: .55, tv: .55, td: .48, yaw: 9, pitch: 26, k: 1.30, roll: 9, fov: 52, fd: .50, ap: .005, tm: 1.2 },
        { t: 2.50, tu: .55, tv: .58, td: .48, yaw: 6, pitch: 32, k: 1.70, roll: 13, fov: 52, fd: .50, ap: .003 },
      ],
      fx(lt) {
        let line = 2, amt = 0;
        if (lt < 1.24) {
          amt = 1;
          line = lt < 0.18 ? -0.2 : lt < 0.45 ? mix(-0.15, 0.63, smooth(0.18, 0.45, lt)) : lt < 1.12 ? mix(0.63, 0.42, smooth(0.45, 1.12, lt)) : mix(0.42, 1.25, smooth(1.12, 1.24, lt));
        }
        return {
          expo: 1, glint: 1.1 + 1.0 * smooth(1.6, 2.0, lt), bloom: [.4, .3], streak: .3 + .5 * smooth(1.7, 2.0, lt),
          rays: .35, flare: .8, mbGain: 1.3 + 1.0 * (1 - smooth(0, .35, lt)) + .8 * smooth(1.8, 2.1, lt), motes: 0, tau: tau2(lt),
          water: amt ? { line, amt, env: .75 * (1 - smooth(0.0, 0.22, lt)) + .12 } : null, caustic: 1, bubbles: 1 - smooth(0.25, 0.4, lt),
          paddle: paddleAngle(tau2(lt)),
          star: smooth(1.80, 2.0, lt) * (lt < 2.1 ? 1 : 1 - smooth(2.1, 2.3, lt)),
        };
      },
    },
    {
      id: 3, start: 6, dur: 3, zn: 1.0, zf: 12, fov0: 50, sun: [0.93, 0.19], boy: [0, 0.96, 0.1, 0.69],
      files: ['img3_x4.png', 'img3.png', 'plate3.jpg', 'geo3.png', 'fx3.png'],
      keys: [
        { t: -0.05, tu: .84, tv: .33, td: .35, yaw: 0, pitch: 0, k: 1.0, roll: 0, fov: 21.6, fd: .02, ap: .003 },
        { t: 0.00, tu: .84, tv: .33, td: .35, yaw: 0, pitch: 0, k: 1.0, roll: 0, fov: 22.2, fd: .02, ap: .003 },
        { t: 0.65, tu: .80, tv: .34, td: .35, yaw: 1.5, pitch: .5, k: 1.0, roll: 1.8, fov: 30, fd: .05, ap: .006 },
        { t: 1.55, tu: .56, tv: .40, td: .50, yaw: -3.5, pitch: 2, k: 1.03, roll: -1.2, fov: 52, fd: .57, ap: .010 },
        { t: 2.35, tu: .60, tv: .30, td: .55, yaw: -1.5, pitch: 1, k: .94, roll: 0, fov: 40, fd: .57, ap: .010 },
        { t: 3.00, tu: .61, tv: .31, td: .55, yaw: -.8, pitch: 0, k: .92, roll: 0, fov: 39.5, fd: .57, ap: .010, tm: 0 },
      ],
      fx(lt) {
        return {
          expo: 1 + .05 * smooth(2.3, 3.0, lt), glint: 0, bloom: [.22, .2], streak: .22, rays: .32 + .25 * smooth(2.3, 3, lt), flare: .45,
          mbGain: 1.2, motes: 1, tau: lt,
          clouds: smooth(0.12, 0.25, lt) * (1 - smooth(0.42, 0.6, lt)), t2: 1 - smooth(0.22, 0.36, lt),
          t2over: 1 - smooth(0.0, 0.12, lt), sweep: .5 + .4 * smooth(2.3, 3, lt), drift: .002 + .0025 * lt,
          flash: lt < .2 ? Math.pow(1 - smooth(0, .2, lt), 2) * .38 : 0,
        };
      },
    },
  ];
  // Overlaps: [from, to, slotA scene, slotB scene, final mix mode]
  const T_A = [3.84, 4.06], T_B = [5.98, 6.62];
  const PANO_META = [0.7205, 0.1250, 0.2752, 0.3965];

  // S2 effect time: real time → bullet time (≈0.05×) → snap back
  const TAU2 = (() => {
    const speed = lt => lt < 1.18 ? 1 : lt < 1.30 ? mix(1, .04, smooth(1.18, 1.30, lt)) : lt < 1.62 ? .04 : lt < 1.74 ? mix(.04, 1.5, smooth(1.62, 1.74, lt)) : lt < 1.9 ? mix(1.5, 1, smooth(1.74, 1.9, lt)) : 1;
    const tab = []; let acc = -0.2; const dt = 1 / 600;
    for (let t = -0.2; t <= 2.7; t += dt) { tab.push(acc); acc += speed(t) * dt; }
    return { tab, dt };
  })();
  function tau2(lt) { const i = clamp((lt + 0.2) / TAU2.dt, 0, TAU2.tab.length - 1); const a = Math.floor(i), f = i - a; return mix(TAU2.tab[a], TAU2.tab[Math.min(a + 1, TAU2.tab.length - 1)], f); }
  function paddleAngle(tau) {
    const load = smooth(0.25, 0.95, tau) * (1 - smooth(1.0, 1.16, tau));
    const pull = smooth(1.0, 1.16, tau) * (1 - smooth(1.4, 1.8, tau));
    return (-1.6 * load + 3.2 * pull + 0.4 * Math.sin(tau * 6)) * DEG;
  }

  const PROPS = ['tu', 'tv', 'td', 'yaw', 'pitch', 'k', 'roll', 'fov', 'fd', 'ap'];
  const LOGP = { k: 1, fov: 1 };
  function keyAt(sc, lt) {
    const k = sc.keys, n = k.length, out = {};
    for (const p of PROPS) {
      const val = i => (LOGP[p] ? Math.log(k[i][p]) : k[i][p]);
      const tan = i => {
        let m;
        if (i === 0) m = (val(1) - val(0)) / (k[1].t - k[0].t);
        else if (i === n - 1) m = (val(n - 1) - val(n - 2)) / (k[n - 1].t - k[n - 2].t);
        else m = (val(i + 1) - val(i - 1)) / (k[i + 1].t - k[i - 1].t);
        return m * (k[i].tm ?? 1);
      };
      let v;
      if (lt <= k[0].t) v = val(0) + tan(0) * (lt - k[0].t);
      else if (lt >= k[n - 1].t) v = val(n - 1) + tan(n - 1) * (lt - k[n - 1].t);
      else {
        let i = 0; while (lt > k[i + 1].t) i++;
        const h = k[i + 1].t - k[i].t, u = (lt - k[i].t) / h, u2 = u * u, u3 = u2 * u;
        v = (2 * u3 - 3 * u2 + 1) * val(i) + (u3 - 2 * u2 + u) * h * tan(i) + (-2 * u3 + 3 * u2) * val(i + 1) + (u3 - u2) * h * tan(i + 1);
      }
      out[p] = LOGP[p] ? Math.exp(v) : v;
    }
    return out;
  }
  function d2z(sc, d) { return 1 / (d * (1 / sc.zn - 1 / sc.zf) + 1 / sc.zf); }
  function unproj(sc, u, v, d) { const z = d2z(sc, d), t = Math.tan(sc.fov0 * DEG / 2); return [(2 * u - 1) * t * IA * z, (1 - 2 * v) * t * z, -z]; }

  function camera(sc, lt) {
    const q = keyAt(sc, lt);
    const T = unproj(sc, q.tu, q.tv, q.td);
    const b = norm(scl(T, -1));
    const th = Math.atan2(b[0], b[2]) + q.yaw * DEG, ph = Math.asin(clamp(b[1], -1, 1)) + q.pitch * DEG;
    const dir = [Math.cos(ph) * Math.sin(th), Math.sin(ph), Math.cos(ph) * Math.cos(th)];
    const pos = add(T, scl(dir, len(T) * q.k));
    const V = M4.mul(M4.rotZ(-q.roll * DEG), M4.look(pos, T, [0, 1, 0]));
    const fov = q.fov * DEG;
    const P = M4.persp(fov, OA, 0.03, 400);
    const VP = M4.mul(P, V);
    const F = unproj(sc, q.tu, q.tv, q.fd);
    const fdv = Math.max(0.05, -M4.xf(V, F)[2]);
    return { q, T, pos, V, P, VP, inv: M4.inv(VP), fov, fd: fdv, ap: q.ap, near: 0.03, far: 400, pxs: 0 };
  }
  function toScreen(cam, p) { const c = M4.xf(cam.VP, p); return c[3] <= 0 ? null : [c[0] / c[3] * .5 + .5, 1 - (c[1] / c[3] * .5 + .5), c[3]]; }

  // =========================================================================== GLSL
  const NOISE = `
  float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a*vnoise(p); p = p*2.03 + 17.1; a *= .5; } return s; }`;
  const QUAD_VS = `#version 300 es
  in vec2 aPos; void main(){ gl_Position = vec4(aPos, 0., 1.); }`;

  const MESH_VS = `#version 300 es
  precision highp float; precision highp int;
  in vec2 aPos;
  uniform sampler2D uGeo, uFx;
  uniform mat4 uVP;
  uniform float uZn, uZf, uTanV, uAsp, uTime, uTau;
  uniform int uLayer, uScene;
  uniform vec4 uPad;      // x angle, zw blade dir (world xy)
  uniform vec3 uPivot;
  out vec2 vUV; out vec3 vW; out float vTear;
  float d2z(float d){ return 1./(d*(1./uZn - 1./uZf) + 1./uZf); }
  void main(){
    vec2 uv = aPos, cuv = uLayer == 0 ? vec2(1. - abs(1. - abs(uv.x)), (uv.y > 1. && uScene == 1) ? .9996 : 1. - abs(1. - abs(uv.y))) : clamp(uv, vec2(.0004), vec2(.9996));
    vec4 g = textureLod(uGeo, cuv, 0.), f = textureLod(uFx, cuv, 0.);
    float d = uLayer == 0 ? g.g : uLayer == 1 ? g.r : f.b;
    float z = d2z(d);
    vec3 P = vec3((2.*uv.x - 1.)*uTanV*uAsp*z, (1. - 2.*uv.y)*uTanV*z, -z);
    if (uScene == 1 && uLayer < 2){
      float sw = f.g;
      P.x += sw*z*(sin(uTime*2.3 + uv.y*18.)*.0036 + sin(uTime*3.9 + uv.y*37.)*.0013);
      P.y += sw*z*sin(uTime*1.9 + uv.x*11.)*.0015;
    }
    if (uScene == 2 && uLayer == 2){
      vec3 dl = P - uPivot;
      float L = length(dl.xy);
      float cone = smoothstep(.86, .97, dot(dl.xy/max(L, 1e-4), uPad.zw))*smoothstep(.10, .35, L);
      float a = uPad.x*cone;
      dl.xy = mat2(cos(a), sin(a), -sin(a), cos(a))*dl.xy;
      P = uPivot + dl;
    }
    vUV = uv; vW = P; vTear = g.b;
    gl_Position = uVP*vec4(P, 1.);
  }`;

  const MESH_FS = `#version 300 es
  precision highp float; precision highp int;
  in vec2 vUV; in vec3 vW; in float vTear;
  uniform sampler2D uImg, uPlate, uGeo, uFx, uT2, uPano;
  uniform int uLayer, uScene;
  uniform float uTime, uTau, uExpo, uGlint, uCaus, uTanV, uAsp;
  uniform vec4 uPm;
  uniform vec3 uCam, uSun;
  uniform vec4 uQ;   // scene 3: x clouds, y T2 mix, z light sweep, w drift
  uniform vec4 uR;   // scene 3: T2 rect (centre, size) in image uv
  out vec4 o;
  ${NOISE}
  vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
  float wh(vec2 p, float t){
    return sin(p.x*3.1 + t*1.7 + sin(p.y*2.3 + t*.9))*.5 + sin(p.y*4.7 - t*2.1 + p.x*1.3)*.35
         + vnoise(p*6. + vec2(t*.6, -t*.4))*.7 + vnoise(p*15. - t*.9)*.3;
  }
  void main(){
    vec2 uv = uLayer == 0 ? vec2(1. - abs(1. - abs(vUV.x)), (vUV.y > 1. && uScene == 1) ? .9996 : 1. - abs(1. - abs(vUV.y))) : clamp(vUV, 0., 1.);
    vec4 g = texture(uGeo, uv);
    if (uLayer == 1 && (vTear > .02 || g.a > .5)) discard;
    float alpha = 1.;
    if (uLayer == 2){ alpha = smoothstep(.02, .98, g.a); if (alpha < .004) discard; }
    vec4 f = texture(uFx, uv);
    float w = (uLayer == 2 || uScene == 3) ? 0. : f.r;
    vec2 suv = uv;
    if (uScene == 1) suv.x += f.a*uTime*.004;                    // clouds drifting
    if (uScene == 2){                                            // waterfall flowing
      float fall = smoothstep(.722, .738, uv.x)*smoothstep(.80, .784, uv.x)*smoothstep(.25, .27, uv.y)*smoothstep(.40, .37, uv.y);
      suv.x += fall*(vnoise(vec2(uv.x*400., uv.y*40. - uTime*30.)) - .5)*.0025;
    }
    vec3 n = vec3(0., 1., 0.);
    if (w > .01){
      vec2 p = vW.xz*vec2(1., 1.7);
      float e = .015, h0 = wh(p, uTau), hx = wh(p + vec2(e, 0.), uTau), hz = wh(p + vec2(0., e), uTau);
      n = normalize(vec3(-(hx - h0)/e*.07, 1., -(hz - h0)/e*.07));
      suv += n.xz*.0055*w;
    }
    vec3 col = lin((uLayer == 0 ? texture(uPlate, suv) : texture(uImg, suv)).rgb);
    if (uScene == 2){
      float fall = smoothstep(.722, .738, uv.x)*smoothstep(.80, .784, uv.x)*smoothstep(.25, .27, uv.y)*smoothstep(.40, .37, uv.y);
      float streak = vnoise(vec2(uv.x*260., uv.y*18. - uTime*14.));
      col += fall*col*(streak - .45)*.55;
    }
    if (w > .01){
      vec3 V = normalize(vW - uCam);
      vec3 R = reflect(V, n);
      float s = max(dot(R, uSun), 0.);
      float l = dot(col, vec3(.3, .6, .1));
      col += w*uGlint*(pow(s, 700.)*40. + pow(s, 50.)*.35)*vec3(1., .9, .72)*smoothstep(.02, .3, l);
      col *= 1. + w*.08*(n.x*3. + n.z*2.);
      if (uScene == 2){
        vec2 cp = vW.xz*3.2;
        float c1 = vnoise(cp + vec2(uTau*.8, -uTau*.5)), c2 = vnoise(cp*1.7 - vec2(uTau*.6, uTau*.9));
        col += col*w*smoothstep(.55, .85, uv.y)*pow(1. - abs(c1 - c2)*2.2, 6.)*uCaus*1.4;
      }
    }
    if (uScene == 3){
      float we = f.r;
      if (we > .01 && uLayer < 2){
        vec3 dv = normalize(vW - uCam);
        // landscape on a far virtual plane (z = -7): gentle, believable parallax behind the window frame
        vec3 Q = uCam + dv*((4.2 + uCam.z)/max(-dv.z, .05));
        vec2 du = vec2(.5 + Q.x/(-Q.z)/(2.*uTanV*uAsp), .5 - Q.y/(-Q.z)/(2.*uTanV));
        float top = smoothstep(.34, .24, du.y);
        vec2 pc = uPm.xy + uPm.zw*.5;
        vec2 pu = ((du - pc)/1.45 + pc - uPm.xy)/uPm.zw + vec2(uQ.w*mix(.55, 1., top)/uPm.z, sin(uTime*.7)*.002);
        pu = abs(mod(pu + 1., 2.) - 1.);
        vec3 aer = lin(texture(uPano, pu).rgb);
        vec2 t2 = (du - uR.xy)/uR.zw + .5;
        vec3 c2 = texture(uT2, vec2(t2.x, 1. - t2.y)).rgb;
        aer = mix(aer, c2*.85, uQ.y);
        float cl = fbm(vec2(du.x*6. - uTime*2.2, du.y*9. + uTime*.3));
        aer = mix(aer, vec3(1.5, 1.2, .95), smoothstep(.42, .72, cl)*uQ.x);
        vec2 sd = (du - vec2(.93, .19))*vec2(.5628, 1.);
        aer += vec3(.8, .6, .35)*exp(-dot(sd, sd)*700.)*(1. - uQ.y);
        aer *= .82;
        col = mix(col, aer, we);
      }
      vec2 dd = (uv - vec2(.84, .33))*vec2(.5628, 1.);
      float ang = atan(dd.y, dd.x);
      float rays = .55 + .45*sin(ang*17. + uTime*.55)*sin(ang*7.3 - uTime*.35 + 1.);
      col += col*uQ.z*exp(-length(dd)*3.)*rays*(1. - we)*vec3(1., .68, .38)*.9;
    }
    col *= uExpo;
    o = vec4(col*alpha, alpha);
  }`;

  const LINZ = `float linz(float d){ float n = 2.*d - 1.; return 2.*uNear*uFar/(uFar + uNear - n*(uFar - uNear)); }`;
  const DOF_PREP = `#version 300 es
  precision highp float; precision highp int;
  uniform sampler2D uCol, uDep; uniform vec2 uRes; uniform float uNear, uFar, uFD, uAp, uMaxC;
  out vec4 o; ${LINZ}
  void main(){
    vec2 uv = gl_FragCoord.xy/uRes;
    vec3 c = texture(uCol, uv).rgb;
    float z = linz(texture(uDep, uv).r);
    float coc = clamp(uAp*(1. - uFD/z), -uMaxC, uMaxC)*uRes.y;
    o = vec4(c, coc);
  }`;
  const DOF_GATHER = `#version 300 es
  precision highp float; precision highp int;
  uniform sampler2D uSrc; uniform vec2 uRes; uniform float uMaxR, uBokeh;
  out vec4 o;
  void main(){
    vec2 uv = gl_FragCoord.xy/uRes;
    vec4 c0 = texture(uSrc, uv);
    float cc = c0.a;
    vec3 acc = c0.rgb; float ws = 1., nc = 0., nm = 0.;
    const int N = 44;
    for (int i = 0; i < N; i++){
      float fi = float(i) + .5, r = sqrt(fi/float(N))*uMaxR, th = fi*2.39996;
      vec4 s = texture(uSrc, uv + vec2(cos(th), sin(th))*r/uRes);
      float cs = s.a;
      float w = clamp(abs(cs) - r + 1., 0., 1.);
      if (cs > cc) w = min(w, clamp(abs(cc) - r + 1., 0., 1.));
      float l = dot(s.rgb, vec3(.3, .6, .1));
      w *= 1. + uBokeh*clamp(l - .7, 0., 8.);
      acc += s.rgb*w; ws += w;
      if (cs < cc - 1.){ float cv = clamp(-cs - r + 1., 0., 1.); nc += cv; nm = max(nm, -cs*cv); }
    }
    o = vec4(acc/ws, max(abs(cc), nm*clamp(nc/float(N)*5., 0., 1.)));
  }`;
  const DOF_COMP = `#version 300 es
  precision highp float; precision highp int;
  uniform sampler2D uSharp, uBlur; uniform vec2 uRes;
  out vec4 o;
  void main(){
    vec2 uv = gl_FragCoord.xy/uRes;
    vec3 s = texture(uSharp, uv).rgb;
    vec4 b = texture(uBlur, uv);
    o = vec4(mix(s, b.rgb, smoothstep(.5, 2., b.a)), 1.);
  }`;

  const PART_VS = `#version 300 es
  precision highp float; precision highp int;
  in vec3 aPos; in float aSize; in vec4 aCol;
  uniform mat4 uVP, uV; uniform float uPx, uFD, uAp, uMaxC, uH, uMaxPt;
  out vec4 vC; out float vSoft; out vec2 vCtr; out float vRad; out float vKind;
  void main(){
    vec4 vp = uV*vec4(aPos, 1.);
    float z = -vp.z;
    vec4 cp = uVP*vec4(aPos, 1.);
    gl_Position = z < .04 ? vec4(2., 2., 2., 1.) : cp;
    float core = aSize/max(z, .04)*uPx;
    float coc = abs(clamp(uAp*(1. - uFD/max(z, .04)), -uMaxC, uMaxC))*uH*2.;
    float s = max(core, coc);
    gl_PointSize = clamp(s, 1.5, uMaxPt);
    vSoft = clamp(coc/max(s, 1e-3), 0., 1.);
    vC = vec4(aCol.rgb*min(1., (core*core + 3.)/(s*s + 3.)), aCol.a);
    vCtr = (cp.xy/cp.w)*.5 + .5; vRad = gl_PointSize*.5; vKind = aCol.a;
  }`;
  const MOTE_FS = `#version 300 es
  precision highp float; precision highp int;
  in vec4 vC; in float vSoft; out vec4 o;
  void main(){
    vec2 p = gl_PointCoord*2. - 1.; float r = length(p); if (r > 1.) discard;
    float a = mix(exp(-r*r*5.), smoothstep(1., .82, r)*(.8 + .25*r), vSoft);
    o = vec4(vC.rgb*a, 0.);
  }`;
  const DROP_FS = `#version 300 es
  precision highp float; precision highp int;
  in vec4 vC; in float vSoft; in vec2 vCtr; in float vRad; in float vKind;
  uniform sampler2D uBg; uniform vec2 uRes;
  out vec4 o;
  void main(){
    vec2 p = gl_PointCoord*2. - 1.; p.y = -p.y;
    float r2 = dot(p, p); if (r2 > 1.) discard;
    float nz = sqrt(1. - r2); vec3 n = vec3(p, nz);
    float edge = smoothstep(1., .86 - .5*vSoft, sqrt(r2));
    vec2 R = vec2(vRad)/uRes;
    float spec = pow(max(dot(n, normalize(vec3(-.45, .55, .7))), 0.), 50.);
    vec3 col; float a;
    if (vKind < 1.5){         // water droplet: inverted refraction of the world behind it
      vec3 bg = texture(uBg, vCtr - p*R*2.4).rgb;
      float fr = pow(1. - nz, 3.);
      col = bg*(.9 - .35*fr) + vec3(.75, .92, 1.)*fr*.7 + vec3(1.2, 1.15, 1.)*spec*5.;
      a = edge;
    } else {                  // air bubble: thin refraction, bright fresnel rim
      vec3 bg = texture(uBg, vCtr + p*R*.25).rgb;
      float fr = pow(1. - nz, 1.6);
      float rim = smoothstep(.55, .97, sqrt(r2))*smoothstep(1., .93, sqrt(r2));
      col = bg*(1. + .25*fr) + vec3(.75, 1., 1.)*(fr*.9 + rim*1.6) + vec3(1.2)*spec*5.;
      a = edge*(.18 + .82*max(fr, rim));
    }
    a *= vC.r > -1. ? mix(1., .35, vSoft) : 1.;
    o = vec4(col*a, a);
  }`;

  const MBLUR = `#version 300 es
  precision highp float; precision highp int;
  uniform sampler2D uCol, uDep; uniform mat4 uInv, uPrev, uNext; uniform vec2 uRes; uniform float uMaxV;
  out vec4 o;
  void main(){
    vec2 uv = gl_FragCoord.xy/uRes;
    float d = texture(uDep, uv).r;
    vec4 wp = uInv*vec4(uv*2. - 1., d*2. - 1., 1.); wp /= wp.w;
    vec4 a = uPrev*wp, b = uNext*wp;
    vec2 v = (a.w > 0. && b.w > 0.) ? (b.xy/b.w - a.xy/a.w)*.5 : vec2(0.);
    float L = length(v*uRes);
    if (L > uMaxV) v *= uMaxV/L;
    vec3 acc = vec3(0.);
    if (L < .75){ o = texture(uCol, uv); return; }
    const int K = 18;
    for (int i = 0; i < K; i++){ float f = (float(i) + hash1(gl_FragCoord.xy + float(i)))/float(K) - .5; acc += texture(uCol, uv + v*f).rgb; }
    o = vec4(acc/float(K), 1.);
  }`.replace('out vec4 o;', 'out vec4 o; float hash1(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)))*43758.5453)*.6; }');

  const BRIGHT = `#version 300 es
  precision highp float; precision highp int;
  uniform sampler2D uSrc; uniform vec2 uRes, uTx; uniform float uThr;
  out vec4 o;
  void main(){
    vec2 uv = gl_FragCoord.xy/uRes;
    vec3 c = (texture(uSrc, uv + uTx*vec2(-1., -1.)).rgb + texture(uSrc, uv + uTx*vec2(1., -1.)).rgb
            + texture(uSrc, uv + uTx*vec2(-1., 1.)).rgb + texture(uSrc, uv + uTx*vec2(1., 1.)).rgb)*.25;
    float l = max(c.r, max(c.g, c.b));
    float k = max(l - uThr, 0.); k = k*k/(k + .5);
    o = vec4(c*k/max(l, 1e-4), 1.);
  }`;
  const BLUR = `#version 300 es
  precision highp float; precision highp int;
  uniform sampler2D uSrc; uniform vec2 uRes, uDir; uniform float uGain;
  out vec4 o;
  void main(){
    vec2 uv = gl_FragCoord.xy/uRes;
    float w[5] = float[](.227, .195, .122, .054, .016);
    vec3 a = vec3(0.);
    for (int i = -4; i <= 4; i++) a += texture(uSrc, uv + uDir*float(i)).rgb*w[abs(i)];
    o = vec4(a*uGain, 1.);
  }`;
  const RAYS = `#version 300 es
  precision highp float; precision highp int;
  uniform sampler2D uSrc; uniform vec2 uRes, uSun; uniform float uDecay, uLen;
  out vec4 o;
  void main(){
    vec2 uv = gl_FragCoord.xy/uRes;
    vec2 d = (uSun - uv)*uLen/40.;
    vec3 a = vec3(0.); float w = 1.; vec2 p = uv + d*fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.23)))*437.5);
    for (int i = 0; i < 40; i++){ p += d; a += texture(uSrc, p).rgb*w; w *= uDecay; }
    o = vec4(a/40., 1.);
  }`;

  const COMPOSE = `#version 300 es
  precision highp float; precision highp int;
  uniform sampler2D uMB, uB1, uB2, uStr, uRay, uT2;
  uniform vec2 uRes; uniform float uTime;
  uniform vec4 uAmt;        // bloom1, bloom2, streak, rays
  uniform vec4 uSunS;       // sun screen xy (y down), flare strength, on-screen
  uniform vec4 uWat;        // line, amount, -, -
  uniform vec4 uStar;       // xy, intensity, size
  uniform float uT2Over;
  out vec4 o;
  ${NOISE}
  vec2 tc(vec2 s){ return vec2(s.x, 1. - s.y); }
  void main(){
    vec2 s = vec2(gl_FragCoord.x/uRes.x, 1. - gl_FragCoord.y/uRes.y);
    float asp = uRes.x/uRes.y;
    vec2 ss = s; float uw = 0., e = 9.;
    if (uWat.y > 0.){
      float wave = sin(s.x*7. + uTime*5.)*.012 + sin(s.x*19. - uTime*8.)*.006 + (vnoise(vec2(s.x*9., uTime*3.)) - .5)*.02;
      e = s.y - (uWat.x + wave);
      uw = smoothstep(-.003, .003, e);
      float band = exp(-abs(e)*45.);
      ss.y -= sign(e)*band*.03;
      ss += uw*vec2(sin(s.y*40. + uTime*3.)*.0022, sin(s.x*30. + uTime*2.4)*.0018);
    }
    vec3 c = texture(uMB, tc(ss)).rgb;
    c += texture(uB1, tc(ss)).rgb*uAmt.x + texture(uB2, tc(ss)).rgb*uAmt.y;
    c += texture(uStr, tc(ss)).rgb*uAmt.z*vec3(1., .78, .55);
    c += texture(uRay, tc(ss)).rgb*uAmt.w*vec3(1., .8, .55);
    if (uWat.y > 0.){
      vec3 u = c*vec3(.38, .80, .95) + vec3(0., .03, .05);
      vec3 env = mix(vec3(.22, .80, .86), vec3(.0, .10, .18), smoothstep(-.1, 1.15, s.y));
      vec2 cq = vec2(s.x*asp*11., s.y*7.) + vec2(uTime*.5, -uTime*.3);
      float net = pow(.5 + .5*sin(cq.x + 2.*sin(cq.y*1.3 + uTime*1.7))*sin(cq.y*1.7 + 2.*sin(cq.x*.9 - uTime*1.2)), 5.);
      env += vec3(.7, 1.1, 1.05)*net*smoothstep(.42, .0, s.y)*1.4;
      vec2 dv = s - vec2(.38 + .08*sin(uTime*.4), -.7); float an = atan(dv.x, dv.y);
      float shafts = pow(vnoise(vec2(an*24. + uTime*.5, uTime*.3)), 4.)*1.8 + pow(vnoise(vec2(an*61. - uTime*.7, 3.)), 6.)*.8;
      env += vec3(.55, 1., .95)*shafts*smoothstep(1.35, .0, s.y)*.55;
      u = mix(u, env + u*.4, uWat.z);
      u += vec3(.45, .95, .95)*shafts*smoothstep(1.2, .0, s.y)*.12;
      float sh = pow(vnoise(vec2(s.x*7. + s.y*1.8 - uTime*.25, uTime*.25)), 3.)*smoothstep(1.1, -.2, s.y);
      u += vec3(.3, .75, .8)*sh*.45;
      vec2 cq2 = s*vec2(9., 14.) + vec2(uTime*.4, -uTime*.6);
      float ca = sin(cq2.x + 2.*sin(cq2.y*.8 + uTime*1.3))*sin(cq2.y + 2.*sin(cq2.x*.7 - uTime));
      u += vec3(.3, .7, .7)*pow(.5 + .5*ca, 6.)*.18*smoothstep(1., .1, s.y);
      u *= 1. - .4*smoothstep(.3, 1.2, length((s - .5)*vec2(asp, 1.)));
      c = mix(c, u, uw);
      c += vec3(.9, 1., 1.)*exp(-abs(e)*110.)*.9 + vec3(.4, .8, .9)*exp(-abs(e)*25.)*.15;
    }
    if (uSunS.z > 0.){
      vec2 sp = uSunS.xy, ax = vec2(.5) - sp;
      float gs[6] = float[](.35, .62, 1.05, 1.32, 1.6, 1.9);
      float gr[6] = float[](.035, .06, .02, .09, .045, .14);
      vec3 gc[6] = vec3[](vec3(1., .6, .3), vec3(.4, .8, 1.), vec3(1., .9, .6), vec3(.5, 1., .6), vec3(1., .5, .7), vec3(.5, .7, 1.));
      for (int i = 0; i < 6; i++){
        vec2 gp = sp + ax*gs[i]*2.;
        float r = length((s - gp)*vec2(asp, 1.));
        float disc = smoothstep(gr[i], gr[i]*.8, r)*(.5 + .5*smoothstep(0., gr[i], r));
        c += gc[i]*disc*.05*uSunS.z;
      }
      vec2 d = (s - sp)*vec2(asp, 1.); float r = length(d), an = atan(d.y, d.x);
      float star = pow(abs(cos(an*4.)), 60.)*exp(-r*7.) + pow(abs(cos(an*7. + .3)), 30.)*exp(-r*12.)*.5;
      c += vec3(1., .85, .6)*(star*.8 + exp(-r*5.)*.25)*uSunS.z*uSunS.w;
      float halo = exp(-pow((r - .32)*14., 2.));
      c += vec3(.6, .5, 1.)*halo*.03*uSunS.z*uSunS.w;
    }
    if (uStar.z > 0.){
      vec2 d = (s - uStar.xy)*vec2(asp, 1.); float r = length(d), an = atan(d.y, d.x);
      float sz = uStar.w;
      float sp = pow(abs(cos(an*3.)), 50.)*exp(-r/(sz*.7)) + pow(abs(cos(an*3. + .5236)), 90.)*exp(-r/(sz*.4))*.6;
      c += vec3(1., .9, .72)*uStar.z*(exp(-r*r/(sz*sz*.004))*6. + sp*3. + exp(-r/(sz*.22))*1.2);
    }
    if (uT2Over > 0.) c = mix(c, texture(uT2, tc(s)).rgb, uT2Over);
    o = vec4(c, 1.);
  }`;

  const FINAL = `#version 300 es
  precision highp float; precision highp int;
  uniform sampler2D uA, uB; uniform vec2 uRes; uniform float uTime, uMix, uCA, uSat;
  uniform int uMode; uniform vec4 uFlash;
  uniform vec4 uDrops[10]; uniform float uDropAmt;
  out vec4 o;
  ${NOISE}
  vec2 tc(vec2 s){ return vec2(s.x, 1. - s.y); }
  vec3 samp(sampler2D t, vec2 s){
    vec2 d = (s - .5)*uCA;
    return vec3(texture(t, tc(s + d)).r, texture(t, tc(s)).g, texture(t, tc(s - d)).b);
  }
  float sh(float x){ return x < .8 ? x : .8 + .2*(1. - exp(-(x - .8)/.2)); }
  void main(){
    vec2 s = vec2(gl_FragCoord.x/uRes.x, 1. - gl_FragCoord.y/uRes.y);
    float asp = uRes.x/uRes.y;
    vec2 ss = s; float hi = 0., dk = 0.;
    if (uDropAmt > 0.){
      for (int i = 0; i < 10; i++){
        vec4 D = uDrops[i]; if (D.w <= 0.) continue;
        vec2 q = (s - D.xy)*vec2(asp, 1.); q.y *= .8;
        float r = length(q)/D.z;
        if (r < 1.){
          float k = sqrt(1. - r*r);
          ss = mix(ss, D.xy - (s - D.xy)*.45, D.w*uDropAmt*smoothstep(1., .6, r));
          hi += D.w*uDropAmt*pow(max(0., 1. - length(q/D.z - vec2(-.3, -.35))*3.), 3.)*.35;
          dk += D.w*uDropAmt*smoothstep(.7, 1., r)*smoothstep(1., .95, r)*.12;
        }
      }
    }
    vec3 a = samp(uA, ss);
    if (uMode == 1){
      vec3 b = samp(uB, ss);
      float n = fbm(s*vec2(5., 8.) + uTime*.8);
      a = mix(a, b, smoothstep(n - .12, n + .12, uMix*1.3 - .15));
    }
    a = a*(1. - dk) + hi;
    a += uFlash.rgb*uFlash.a;
    vec3 c = pow(max(a, 0.), vec3(1./2.2));
    c = vec3(sh(c.r), sh(c.g), sh(c.b));
    float l = dot(c, vec3(.299, .587, .114));
    c = mix(vec3(l), c, uSat);
    c += vec3(-.014, .002, .02)*(1. - l)*(1. - l) + vec3(.02, .006, -.018)*l*l;
    vec2 q = (s - .5)*vec2(asp*1.5, 1.);
    c *= 1. - .22*smoothstep(.2, .9, dot(q, q)*2.);
    c += (hash(gl_FragCoord.xy + fract(uTime*37.)*91.) - .5)*(3./255.);
    o = vec4(clamp(c, 0., 1.), 1.);
  }`;

  // =========================================================================== GL plumbing
  let gl, W, H, HDR, maxPt = 512, opts, ANISO = null;
  const P = {};
  let quad, gridPlate, gridWorld, gridsHero = [], partVAO, partBuf;
  const scenesGL = [];
  let slots = [];

  function compile(vs, fs, attribs = ['aPos']) {
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n----\n' + src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n')); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name.replace(/\[0\]$/, '')] = { loc: gl.getUniformLocation(p, info.name), type: info.type }; }
    return { p, u };
  }
  function setU(prog, vals) {
    let unit = 0;
    for (const [k, v] of Object.entries(vals)) {
      const u = prog.u[k]; if (!u) continue;
      switch (u.type) {
        case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(u.loc, unit++); break;
        case gl.FLOAT: gl.uniform1f(u.loc, v); break;
        case gl.INT: gl.uniform1i(u.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
      }
    }
  }
  function tex(w, h, { data = null, fmt = 'rgba8', mip = false, nearest = false } = {}) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    const F = { rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], depth: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT] }[fmt];
    if (data) gl.texImage2D(gl.TEXTURE_2D, 0, F[0], F[1], F[2], data);
    else gl.texImage2D(gl.TEXTURE_2D, 0, F[0], w, h, 0, F[1], F[2], null);
    const fl = nearest ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : fl);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, fl);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (mip) { gl.generateMipmap(gl.TEXTURE_2D); if (ANISO) gl.texParameterf(gl.TEXTURE_2D, ANISO.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
    return t;
  }
  function target(w, h, { depth = null, ownDepth = false, fmt } = {}) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const t = tex(w, h, { fmt: fmt || HDR }), f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    let d = depth;
    if (ownDepth) d = tex(w, h, { fmt: 'depth', nearest: true });
    if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0);
    const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('FBO incomplete ' + st);
    return { f, t, d, w, h };
  }
  function bindT(tg) { gl.bindFramebuffer(gl.FRAMEBUFFER, tg ? tg.f : null); gl.viewport(0, 0, tg ? tg.w : W, tg ? tg.h : H); }
  function pass(prog, tg, vals) { bindT(tg); gl.useProgram(prog.p); setU(prog, { uRes: [tg ? tg.w : W, tg ? tg.h : H], ...vals }); gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  function grid(nx, ny, u0, u1, v0, v1) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const pts = new Float32Array((nx + 1) * (ny + 1) * 2);
    let k = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { pts[k++] = u0 + (u1 - u0) * i / nx; pts[k++] = v0 + (v1 - v0) * j / ny; }
    const idx = new Uint32Array(nx * ny * 6); k = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
    }
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, pts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: idx.length };
  }
  function loadImage(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('load ' + src)); i.src = src; }); }

  async function init(canvas, o = {}) {
    opts = o;
    W = canvas.width = o.width || 2160; H = canvas.height = o.height || 3840;
    gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false, depth: false });
    if (!gl) throw new Error('WebGL2 unavailable');
    HDR = gl.getExtension('EXT_color_buffer_float') ? 'rgba16f' : 'rgba8';
    ANISO = gl.getExtension('EXT_texture_filter_anisotropic');
    maxPt = Math.min(1023, gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1]);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

    P.mesh = compile(MESH_VS, MESH_FS);
    P.prep = compile(QUAD_VS, DOF_PREP); P.gather = compile(QUAD_VS, DOF_GATHER); P.dofc = compile(QUAD_VS, DOF_COMP);
    P.mote = compile(PART_VS, MOTE_FS, ['aPos', 'aSize', 'aCol']); P.drop = compile(PART_VS, DROP_FS, ['aPos', 'aSize', 'aCol']);
    P.mb = compile(QUAD_VS, MBLUR); P.bright = compile(QUAD_VS, BRIGHT); P.blur = compile(QUAD_VS, BLUR); P.rays = compile(QUAD_VS, RAYS);
    P.comp = compile(QUAD_VS, COMPOSE); P.final = compile(QUAD_VS, FINAL);

    quad = gl.createVertexArray(); gl.bindVertexArray(quad);
    const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    partVAO = gl.createVertexArray(); gl.bindVertexArray(partVAO);
    partBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, partBuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.bindVertexArray(null);

    const gs = clamp(W / 2160, 0.35, 1);
    gridPlate = grid(Math.round(300 * gs), Math.round(520 * gs), -0.8, 1.8, -0.6, 1.6);
    gridWorld = grid(Math.round(500 * gs), Math.round(890 * gs), 0, 1, 0, 1);
    for (const sc of SCENES) {
      const [u0, u1, v0, v1] = sc.boy.map(x => clamp(x, 0, 1));
      gridsHero.push(grid(Math.round(420 * gs * (u1 - u0)), Math.round(750 * gs * (v1 - v0)), u0, u1, v0, v1));
    }
    for (const sc of SCENES) {
      const f = sc.files.map(n => 'assets/' + n);
      const [img, plate, geo, fx] = await Promise.all([
        o.lowres ? loadImage(f[1]) : loadImage(f[0]).catch(() => loadImage(f[1])), loadImage(f[2]), loadImage(f[3]), loadImage(f[4])]);
      const pano = sc.id === 3 ? tex(0, 0, { data: await loadImage('assets/pano3.jpg'), mip: true }) : null;
      scenesGL.push({ img: tex(0, 0, { data: img, mip: true }), plate: tex(0, 0, { data: plate, mip: true }), geo: tex(0, 0, { data: geo }), fx: tex(0, 0, { data: fx }), pano });
    }
    for (let i = 0; i < 2; i++) {
      const scene = target(W, H, { ownDepth: true });
      slots.push({
        scene, dof: target(W, H, { depth: scene.d }), copy: target(W, H), mb: target(W, H), comp: target(W, H),
        h0: target(W / 2, H / 2), h1: target(W / 2, H / 2),
        q0: target(W / 4, H / 4), q1: target(W / 4, H / 4), q2: target(W / 4, H / 4), q3: target(W / 4, H / 4), q4: target(W / 4, H / 4), qr: target(W / 4, H / 4),
        e0: target(W / 8, H / 8), e1: target(W / 8, H / 8),
      });
    }
    dummy = tex(1, 1, { data: null });
    buildParticles();
    const DB = window.VOYAGE_DEBUG || {};
    if (DB.key0) Object.assign(SCENES[0].keys[0], DB.key0);
  }
  let dummy;

  // =========================================================================== particles
  const PT = { motes1: [], motes3: [], splash: [], bubbles: [], mist: [] };
  function buildParticles() {
    let r = rng(11);
    const s1 = SCENES[0], s3 = SCENES[2], s2 = SCENES[1];
    const boy1 = unproj(s1, .5, .4, .56), boy3 = unproj(s3, .6, .35, .5);
    for (let i = 0; i < 420; i++) PT.motes1.push({ p: [boy1[0] + (r() - .5) * 4.5, boy1[1] + (r() - .45) * 3.5, boy1[2] + (r() - .5) * 3.6], ph: r() * 6.28, s: .004 + Math.pow(r(), 3) * .012, b: .6 + r() * 1.4 });
    for (let i = 0; i < 520; i++) PT.motes3.push({ p: [boy3[0] + (r() - .3) * 2.6, boy3[1] + (r() - .4) * 2.2, boy3[2] + (r() - .5) * 2.0], ph: r() * 6.28, s: .0025 + Math.pow(r(), 3) * .007, b: .5 + r() * 1.5 });
    // splash: right blade strike (tau≈1.20) + left blade flick, world space
    const blade = unproj(s2, .88, .88, .88), lblade = unproj(s2, .05, .37, .47);
    r = rng(5);
    for (let i = 0; i < 1600; i++) {
      const t0 = 1.02 + r() * .14, th = (r() - .5) * 2.4, up = .9 + r() * 1.9, out = .3 + r() * 1.1;
      PT.splash.push({ o: [blade[0] + (r() - .5) * .2, blade[1] + (r() - .5) * .05, blade[2] + (r() - .5) * .14], v: [Math.sin(th) * out * .7 - .3, up, Math.cos(th) * out * .4 + .1], t0, life: .9 + r() * .9, s: .006 + Math.pow(r(), 3) * .034, k: 1 });
    }
    for (let i = 0; i < 380; i++) {
      const t0 = 1.0 + r() * .3, th = (r() - .5) * 2.0;
      PT.splash.push({ o: [lblade[0] + (r() - .5) * .1, lblade[1] + (r() - .5) * .05, lblade[2]], v: [-.3 + Math.sin(th) * .5, .4 + r() * 1.1, .2 + Math.cos(th) * .4], t0, life: .8 + r() * .7, s: .003 + Math.pow(r(), 4) * .02, k: 1 });
    }
    for (let i = 0; i < 260; i++) {   // steady spray along the blade earlier in the shot
      const t0 = 0.1 + r() * 1.05;
      PT.splash.push({ o: [blade[0] + (r() - .5) * .2, blade[1], blade[2] + (r() - .5) * .1], v: [.2 + (r() - .5) * .5, .5 + r() * .9, .3 + (r() - .5) * .4], t0, life: .45 + r() * .4, s: .003 + Math.pow(r(), 3) * .012, k: 1 });
    }
    // bubbles in camera space: dive burst (global time)
    r = rng(23);
    for (let i = 0; i < 650; i++) {
      { const z = -.3 - Math.pow(r(), 1.3) * 3.2; PT.bubbles.push({ p: [(r() - .5) * 1.4 * -z, (-.9 + r() * 1.1) * -z * .9, z], v: [(r() - .5) * .4, 1.2 + r() * 2.2, .5 + r() * 1.2], t0: 3.84 + r() * .34, s: .008 + Math.pow(r(), 2.5) * .06, w: r() * 6.28 }); }
    }
  }

  function gatherParticles(sc, cam, lt, fx, t) {
    const motes = [], drops = [];
    const tau = fx.tau;
    if (sc.id === 1 && fx.motes) for (const m of PT.motes1) {
      const p = [m.p[0] + Math.sin(tau * .5 + m.ph) * .12 + tau * .05, m.p[1] + Math.sin(tau * .37 + m.ph * 2) * .1 + tau * .04, m.p[2] + Math.cos(tau * .3 + m.ph) * .1];
      const tw = .55 + .45 * Math.sin(tau * 3 + m.ph * 5);
      motes.push(p[0], p[1], p[2], m.s, 1.4 * m.b * tw, 1.05 * m.b * tw, .6 * m.b * tw, 0);
    }
    if (sc.id === 3 && fx.motes) for (const m of PT.motes3) {
      const p = [m.p[0] + Math.sin(tau * .3 + m.ph) * .08 - tau * .02, m.p[1] + Math.sin(tau * .23 + m.ph * 2) * .06 + tau * .015, m.p[2] + Math.cos(tau * .25 + m.ph) * .06];
      // brightest inside the window beam
      const s = toScreen(SCENE_REF[2], p);
      const beam = s ? Math.exp(-Math.pow((s[0] - .72) * 2.2 - (s[1] - .4) * 1.3, 2) * 3) : .3;
      const tw = (.5 + .5 * Math.sin(tau * 2.4 + m.ph * 5)) * (.25 + 1.6 * beam);
      motes.push(p[0], p[1], p[2], m.s, 1.6 * m.b * tw, 1.05 * m.b * tw, .55 * m.b * tw, 0);
    }
    const DBG = window.VOYAGE_DEBUG || {};
    if (sc.id === 2 && !DBG.noSplash) for (const d of PT.splash) {
      const a = tau - d.t0; if (a < 0 || a > d.life) continue;
      const g = 2.6;
      const p = [d.o[0] + d.v[0] * a, d.o[1] + d.v[1] * a - .5 * g * a * a, d.o[2] + d.v[2] * a];
      if (p[1] < d.o[1] - .15 && a > .2) continue;
      drops.push(p[0], p[1], p[2], d.s * Math.min(1, a / .04 + .3), 0, 0, 0, 1);
    }
    if ((sc.id === 1 || sc.id === 2) && fx.bubbles > 0 && !DBG.noBubbles) {
      const iv = M4.inv(cam.V);
      for (const b of PT.bubbles) {
        const a = t - b.t0; if (a < 0 || a > 0.75) continue;
        const vp = [b.p[0] + b.v[0] * a + Math.sin(a * 9 + b.w) * .05, b.p[1] + b.v[1] * a, b.p[2] + b.v[2] * a];
        if (vp[2] > -0.06) continue;
        if (fx.water && fx.water.line > -0.1) { // keep bubbles under the waterline in split shots
          const sy = .5 - (vp[1] / (-vp[2] * Math.tan(cam.fov / 2))) * .5;
          if (sy < fx.water.line) continue;
        }
        const w = M4.xf(iv, vp);
        drops.push(w[0], w[1], w[2], b.s * (1 + a * .6), 0, 0, 0, 2);
      }
    }
    return { motes, drops };
  }
  const SCENE_REF = [null, null, null];

  function drawPoints(prog, tg, data, cam, vals, blend) {
    if (!data.length) return;
    bindT(tg); gl.useProgram(prog.p);
    setU(prog, { uVP: cam.VP, uV: cam.V, uPx: (H / 2) / Math.tan(cam.fov / 2), uFD: cam.fd, uAp: cam.ap, uMaxC: .014, uH: H, uMaxPt: maxPt, uRes: [W, H], ...vals });
    gl.bindVertexArray(partVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, partBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.depthFunc(gl.LESS);
    gl.enable(gl.BLEND); blend();
    gl.drawArrays(gl.POINTS, 0, data.length / 8);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.bindVertexArray(null);
  }

  // =========================================================================== pipeline
  function sceneAt(idx, t) {
    const sc = SCENES[idx], lt = t - sc.start;
    return { sc, lt, fx: sc.fx(lt), cam: camera(sc, lt) };
  }

  function renderSlot(slot, S, t, t2tex) {
    const { sc, lt, fx, cam } = S, G = scenesGL[sc.id - 1];
    SCENE_REF[sc.id - 1] = cam;
    const sunW = unproj(sc, sc.sun[0], sc.sun[1], 0);
    const sunDir = norm(unproj(sc, sc.sun[0], sc.sun[1], 0));

    // ---- 3D layers
    bindT(slot.scene);
    gl.clearColor(0, 0, 0, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.useProgram(P.mesh.p);
    let pad = [0, 0, 1, 0], pivot = [0, 0, 0];
    if (sc.id === 2) {
      pivot = unproj(sc, .52, .585, .486); const bl = unproj(sc, .86, .86, .486);
      const d = [bl[0] - pivot[0], bl[1] - pivot[1]], l = Math.hypot(d[0], d[1]);
      pad = [fx.paddle || 0, 0, d[0] / l, d[1] / l];
    }
    const base = {
      uImg: G.img, uPlate: G.plate, uGeo: G.geo, uFx: G.fx, uT2: t2tex || dummy, uPano: G.pano || dummy, uPm: PANO_META,
      uVP: cam.VP, uZn: sc.zn, uZf: sc.zf, uTanV: Math.tan(sc.fov0 * DEG / 2), uAsp: IA, uTime: t, uTau: fx.tau,
      uScene: sc.id, uPad: pad, uPivot: pivot, uCam: cam.pos, uSun: sunDir, uExpo: fx.expo, uGlint: fx.glint || 0, uCaus: fx.caustic || 0,
      uQ: [fx.clouds || 0, t2tex ? fx.t2 : 0, fx.sweep || 0, fx.drift || 0], uR: [.84, .33, .42, .42],
    };
    const drawLayer = (layer, g) => { setU(P.mesh, { ...base, uLayer: layer }); gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0); };
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 8);
    drawLayer(0, gridPlate);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    drawLayer(1, gridWorld);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    drawLayer(2, gridsHero[sc.id - 1]);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(null);

    // ---- depth of field
    const dofU = { uNear: cam.near, uFar: cam.far, uFD: cam.fd, uAp: cam.ap, uMaxC: .014 };
    pass(P.prep, slot.h0, { uCol: slot.scene.t, uDep: slot.scene.d, ...dofU });
    pass(P.gather, slot.h1, { uSrc: slot.h0.t, uMaxR: (window.VOYAGE_DEBUG || {}).noDOF ? 0.01 : .014 * H / 2, uBokeh: 0.6 });
    pass(P.dofc, slot.dof, { uSharp: slot.scene.t, uBlur: slot.h1.t });

    // ---- particles
    const { motes, drops } = gatherParticles(sc, cam, lt, fx, t);
    drawPoints(P.mote, slot.dof, motes, cam, {}, () => gl.blendFunc(gl.ONE, gl.ONE));
    if (drops.length) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, slot.dof.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, slot.copy.f);
      gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      drawPoints(P.drop, slot.dof, drops, cam, { uBg: slot.copy.t }, () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA));
    }

    // ---- motion blur from 3D reprojection
    const DBG = window.VOYAGE_DEBUG || {};
    const sh = DBG.noMB ? 0 : (0.5 / FPS) * fx.mbGain;
    const c0 = camera(sc, lt - sh / 2), c1 = camera(sc, lt + sh / 2);
    pass(P.mb, slot.mb, { uCol: slot.dof.t, uDep: slot.scene.d, uInv: cam.inv, uPrev: c0.VP, uNext: c1.VP, uMaxV: 0.09 * H });

    // ---- glow: bloom, anamorphic streak, god rays
    const qw = slot.q0.w, qh = slot.q0.h;
    pass(P.bright, slot.q0, { uSrc: slot.mb.t, uTx: [1 / W, 1 / H], uThr: 0.85 });
    pass(P.blur, slot.q1, { uSrc: slot.q0.t, uDir: [1.6 / qw, 0], uGain: 1 });
    pass(P.blur, slot.q2, { uSrc: slot.q1.t, uDir: [0, 1.6 / qh], uGain: 1 });
    pass(P.bright, slot.e0, { uSrc: slot.q2.t, uTx: [1 / qw, 1 / qh], uThr: 0 });
    pass(P.blur, slot.e1, { uSrc: slot.e0.t, uDir: [2.5 / slot.e0.w, 0], uGain: 1 });
    pass(P.blur, slot.e0, { uSrc: slot.e1.t, uDir: [0, 2.5 / slot.e0.h], uGain: 1 });
    pass(P.blur, slot.q1, { uSrc: slot.q0.t, uDir: [3 / qw, 0], uGain: 1 });
    pass(P.blur, slot.q3, { uSrc: slot.q1.t, uDir: [12 / qw, 0], uGain: 1.1 });
    pass(P.blur, slot.q1, { uSrc: slot.q3.t, uDir: [36 / qw, 0], uGain: 1.2 });
    pass(P.blur, slot.q3, { uSrc: slot.q1.t, uDir: [0, .8 / qh], uGain: 1 });
    const ss = toScreen(cam, sunW);
    let sunS = [0.5, 0.5], on = 0;
    if (ss) { sunS = [ss[0], ss[1]]; on = smooth(1.5, 0.95, Math.max(Math.abs(ss[0] - .5), Math.abs(ss[1] - .5)) * 2); }
    pass(P.bright, slot.qr, { uSrc: slot.mb.t, uTx: [1 / W, 1 / H], uThr: 0.62 });
    pass(P.rays, slot.q4, { uSrc: slot.qr.t, uSun: [sunS[0], 1 - sunS[1]], uDecay: .965, uLen: .55 });

    let star = [0, 0, 0, .1];
    if (sc.id === 2 && fx.star > 0) { const sp = toScreen(cam, unproj(sc, .78, .80, .62)); if (sp) star = [sp[0], sp[1], fx.star * .7, .035 + .24 * fx.star * fx.star]; }
    pass(P.comp, slot.comp, {
      uMB: slot.mb.t, uB1: slot.q2.t, uB2: slot.e0.t, uStr: slot.q3.t, uRay: slot.q4.t, uT2: t2tex || dummy, uTime: t,
      uAmt: [fx.bloom[0], fx.bloom[1], fx.streak, fx.rays * on], uSunS: [sunS[0], sunS[1], fx.flare * on, on],
      uWat: fx.water ? [fx.water.line, fx.water.amt, fx.water.env || 0, 0] : [2, 0, 0, 0], uStar: star, uT2Over: t2tex ? (fx.t2over || 0) : 0,
    });
    return slot.comp.t;
  }

  function lensDrops(t) {
    const out = new Float32Array(40); let amt = 0;
    if (t > 4.30 && t < 5.0) {
      amt = .55 * smooth(4.30, 4.34, t) * (1 - smooth(4.8, 5.0, t));
      const r = rng(77);
      for (let i = 0; i < 7; i++) {
        const x = .06 + r() * .88, y0 = r() * .8, sp = .03 + r() * .15, rad = .014 + r() * .03;
        out.set([x + Math.sin(t * 2 + i) * .002, y0 + (t - 4.30) * sp, rad, .5 + r() * .5], i * 4);
      }
    }
    return { out, amt };
  }

  function render(t) {
    t = clamp(t, 0, DURATION - 1e-4);
    let a, b = null, mode = 0, mix_ = 0, flash = [1, .85, .6, 0];
    if (t >= T_A[0] && t < T_A[1]) {
      a = renderSlot(slots[0], sceneAt(0, t), t); b = renderSlot(slots[1], sceneAt(1, t), t);
      mode = 1; mix_ = smooth(3.95, 4.05, t);
    } else if (t >= T_B[0] && t < T_B[1]) {
      const t2 = renderSlot(slots[0], sceneAt(1, t), t);
      const S3 = sceneAt(2, t);
      a = renderSlot(slots[1], S3, t, t2);
      flash[3] = S3.fx.flash || 0;
    } else {
      const idx = t < 4 ? 0 : t < 6 ? 1 : 2, S = sceneAt(idx, t);
      a = renderSlot(slots[0], S, t);
      if (idx === 1) flash[3] = .38 * Math.pow(smooth(5.90, 5.98, t), 2);
      if (idx === 2) flash[3] = S.fx.flash || 0;
    }
    const ld = lensDrops(t);
    pass(P.final, null, {
      uA: a, uB: b || a, uTime: t, uMix: mix_, uMode: mode, uFlash: flash, uCA: .0035 + .006 * smooth(3.5, 3.95, t) * (1 - smooth(4.05, 4.4, t)),
      uSat: 1.06, uDropAmt: ld.amt, uDrops: ld.out,
    });
    gl.finish();
  }

  window.Voyage = { init, render, DURATION, SCENES, camera };
})();
