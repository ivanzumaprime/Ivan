'use strict';
// Scene direction: camera choreography, layer behaviour, particles, look. Times are scene-local seconds.
// Camera key: {t, T:[px,py,dn] target, d: eye distance (x target depth), yaw/pitch/roll (deg), fov (deg),
//              ap: bokeh size (px), f: focus point [px,py,dn], e: easing of the segment that starts here}
const DEG = Math.PI / 180;
const at = (sc, layer, px, py) => [px, py, sc.dn(layer, px, py)];
const C = (sc, px, py, dn) => [px, py, dn];

// model matrix that moves a layer rigidly: rotate around its own pivot then translate (world units)
function rigid(sc, pivotPx, rot, move) {
  const P = sc.unproj(pivotPx[0], pivotPx[1], pivotPx[2]);
  let m = M.translate(M.mul(P, -1));
  if (rot) m = M.mmul(M.rotZ(rot[2] || 0), M.mmul(M.rotY(rot[1] || 0), M.mmul(M.rotX(rot[0] || 0), m)));
  m = M.mmul(M.translate(move ? M.add(P, move) : P), m);
  return m;
}
const pulse = (t, a, b) => M.smooth(a, (a + b) / 2, t) * (1 - M.smooth((a + b) / 2, b, t));

const BALL13 = { s: (t) => E.io(M.clamp((t - 0.28) / (0.93 - 0.28), 0, 1)) * 0.6 + M.clamp((t - 0.28) / (0.93 - 0.28), 0, 1) * 0.4 };

const SCENES = [
// ------------------------------------------------------------------ 1. LE TROPHEE DES ROIS (3.6 s)
{
  id: 1, dir: 's01', F0: 40, zNear: 3.2, zFar: 42, shutter: 0.5, bgDamp: 0.35,
  layers: {
    bg: { relief: 1 },
    trophy: { metal: 1, relief: 1.0, step: 2,
      anim: (t) => {
        // light sweep: a slow pass during the orbit, then the blue-white flare that hands over to the tunnel
        const s1 = M.smooth(0.6, 2.6, t), s2 = M.smooth(3.05, 3.62, t);
        const pos = t < 2.9 ? -0.7 + 1.4 * s1 : -0.6 + 1.3 * s2;
        const inten = t < 2.9 ? 1.1 * pulse(t, 0.5, 2.8) : 2.6 * pulse(t, 2.95, 3.75);
        return { sweep: [0.8, 1, pos, 0.11, inten, t < 2.9 ? 0.25 : 0.85, 0.55, 60] };
      } },
    ribbons: { relief: 1 },
    pL: { relief: 0.7 }, pR: { relief: 0.7 }, pC: { relief: 0.7 },
  },
  keys: (sc) => {
    const hdl = at(sc, 'trophy', 300, 182), cup = at(sc, 'trophy', 472, 330), base = at(sc, 'trophy', 470, 520);
    return [
      { t: -0.4, T: [hdl[0] + 10, 150, hdl[2]], d: 0.5, yaw: -5, pitch: 1, roll: 7, fov: 40, ap: 12, f: hdl, e: 'lin' },
      { t: 0.0, T: [hdl[0] + 10, 150, hdl[2]], d: 0.47, yaw: -5, pitch: 1, roll: 6, fov: 40, ap: 12, f: hdl },
      { t: 1.0, T: [(hdl[0] + cup[0]) / 2, 240, cup[2]], d: 0.56, yaw: -4, pitch: -2, roll: 2, fov: 40, ap: 10, f: cup },
      { t: 1.8, T: cup, d: 0.6, yaw: 3, pitch: -4, roll: -1, fov: 40, ap: 9, f: cup },
      { t: 2.5, T: cup, d: 0.58, yaw: 8, pitch: -1, roll: -3, fov: 41, ap: 9, f: cup, e: 'io' },
      { t: 3.6, T: [cup[0], 330, cup[2]], d: 0.36, yaw: 3, pitch: -10, roll: -1, fov: 50, ap: 7, f: cup },
      { t: 3.9, T: [cup[0], 325, cup[2]], d: 0.32, yaw: 2, pitch: -11, roll: -1, fov: 51, ap: 7, f: cup },
    ];
  },
  particles: [
    { type: 0, n: 1400, c: [470, 330, 0.55], size: [7, 6, 7], fall: 0.55, sway: 0.18, sz: 0.035, spin: 7, bright: 1.1 },
  ],
  fx: (t) => ({ bloom: 0.42 + 0.3 * M.smooth(2.6, 3.6, t), bloomThr: 0.85, star: [0.55, 70, 0.4 + t * 0.05, 4], grade: [1.03, 1.05, 1.06, 0.28], ca: 0.2 }),
},
// ------------------------------------------------------------------ 2. L'ENTREE DES CONQUERANTS (1.6 s)
{
  id: 2, dir: 's02', F0: 42, zNear: 2.6, zFar: 30, shutter: 0.6, bgDamp: 0.6,
  layers: { bg: { flat: 0.0 }, tunnel: { relief: 1 }, valv: { relief: 0.6 }, bell: { relief: 0.6 }, vini: { relief: 0.6 }, mbap: { relief: 0.6 } },
  keys: (sc) => {
    // explicit eye positions (world units, z = distance in front of the source camera)
    const legs = at(sc, 'bell', 420, 1300), chest = at(sc, 'bell', 420, 560), far = [480, 250, sc.dn('bg', 480, 250)];
    const shoes = at(sc, 'vini', 200, 1460);
    return [
      { t: -0.3, E: [0.04, -0.66, 1.2], T: legs, roll: -4, fov: 56, ap: 6, f: shoes, e: 'lin' },
      { t: 0.0, E: [0.04, -0.66, 1.6], T: legs, roll: -3, fov: 56, ap: 6, f: shoes },
      { t: 0.5, E: [-0.02, -0.78, 3.4], T: [440, 1150, legs[2]], roll: 1, fov: 54, ap: 6, f: shoes, e: 'lin' },
      { t: 1.15, E: [0.0, -0.62, 3.6], T: chest, roll: 2, fov: 50, ap: 5, f: chest, e: 'in' },
      { t: 1.6, E: [0.0, 0.2, 4.6], T: [480, 330, far[2]], roll: 0, fov: 48, ap: 4, f: chest },
      { t: 1.85, E: [0.0, 0.3, 5.3], T: [480, 330, far[2]], roll: 0, fov: 48, ap: 4, f: far },
    ];
  },
  particles: [{ type: 2, n: 500, c: [480, 600, 0.35], size: [3, 4, 6], sway: 0.15, sz: 0.008, wind: [0, 0.05, 0.4], bright: 1.4 }],
  fx: (t, sc) => {
    const C2 = sc.lastCam;
    let rays = [0.5, 0.5, 0, 0.96];
    if (C2) { const p = sc.project(480, 200, sc.dn('bg', 480, 200), C2); rays = [p[0], p[1], 0.65, 0.965]; }
    return { bloom: 0.45, bloomThr: 0.8, rays, star: [0.3, 50, 0.2, 4], grade: [1.02, 1.06, 1.04, 0.32], ca: 0.3 * M.smooth(1.1, 1.6, t), tint: [0.97, 1.0, 1.05] };
  },
},
// ------------------------------------------------------------------ 3. LE PACTE MADRILENE (2.3 s)
{
  id: 3, dir: 's03', F0: 46, zNear: 2.4, zFar: 9, shutter: 0.6, bgDamp: 0.6,
  layers: { bg: {}, hands: { relief: 0.55 }, mbap: { relief: 0.55 }, vini: { relief: 0.55 }, bell: { relief: 0.55 }, brahim: { relief: 0.55 }, rudi: { relief: 0.55 }, valv: { relief: 0.55 }, arda: { relief: 0.55 } },
  keys: (sc) => {
    const top = [470, 230, sc.dn('bg', 470, 230)], hands = at(sc, 'hands', 455, 905);
    const hd = hands[2];
    return [
      { t: -0.3, T: [470, 500, hd], d: 0.9, yaw: 0, pitch: 2, roll: -8, fov: 48, ap: 5, f: hands, e: 'lin' },
      { t: 0.0, T: [470, 540, hd], d: 0.88, yaw: 0, pitch: 2, roll: -7, fov: 48, ap: 5, f: hands },
      { t: 0.7, T: [460, 860, hd], d: 0.8, yaw: 2, pitch: 1, roll: 4, fov: 47, ap: 6, f: hands },
      { t: 1.15, T: [455, 900, hd], d: 0.74, yaw: 4, pitch: -2, roll: 28, fov: 46, ap: 7, f: hands },
      { t: 1.6, T: [455, 905, hd], d: 0.66, yaw: -3, pitch: -2, roll: 62, fov: 46, ap: 8, f: hands, e: 'in' },
      { t: 2.3, T: [455, 910, hd], d: 0.4, yaw: 1, pitch: 1, roll: 172, fov: 48, ap: 12, f: hands },
      { t: 2.6, T: [455, 912, hd], d: 0.32, yaw: 1, pitch: 1, roll: 205, fov: 48, ap: 12, f: hands },
    ];
  },
  fx: (t) => ({ bloom: 0.3, bloomThr: 0.9, grade: [1.02, 1.06, 1.05, 0.34 + 0.2 * M.smooth(1.6, 2.3, t)], tint: [1.04, 1.0, 0.95] }),
},
// ------------------------------------------------------------------ 4. LE SILENCE PARISIEN (1.4 s)
{
  id: 4, dir: 's04', F0: 42, zNear: 2.6, zFar: 12, shutter: 0.5,
  layers: { bg: {}, hakimi: { relief: 0.6 }, kvara: { relief: 0.6 }, marq: { relief: 0.6 }, barcola: { relief: 0.6 }, vitinha: { relief: 0.6 }, dembele: { relief: 0.6 }, doue: { relief: 0.6 }, props: { relief: 0.8 } },
  keys: (sc) => {
    const vit = at(sc, 'vitinha', 420, 760), kv = at(sc, 'kvara', 585, 455), mq = at(sc, 'marq', 840, 340), logo = [750, 170, sc.dn('bg', 750, 170)];
    const dark = at(sc, 'props', 840, 1600);
    return [
      { t: -0.3, T: [230, 760, vit[2]], d: 0.66, yaw: -7, pitch: 0, roll: 1, fov: 46, ap: 9, f: vit, e: 'lin' },
      { t: 0.0, T: [270, 750, vit[2]], d: 0.64, yaw: -6, pitch: 0, roll: 1, fov: 46, ap: 9, f: vit },
      { t: 0.5, T: [540, 620, kv[2]], d: 0.66, yaw: 3, pitch: 0, roll: 0, fov: 44, ap: 10, f: kv, e: 'io' },
      { t: 0.8, T: [620, 520, kv[2]], d: 0.64, yaw: 5, pitch: 1, roll: 0, fov: 43, ap: 10, f: mq, e: 'io' },
      { t: 1.1, T: [680, 430, kv[2]], d: 0.66, yaw: 6, pitch: 1, roll: 0, fov: 43, ap: 11, f: logo, e: 'in' },
      { t: 1.4, T: [800, 1250, dark[2]], d: 0.55, yaw: 4, pitch: 5, roll: 4, fov: 46, ap: 9, f: dark },
      { t: 1.6, T: [830, 1420, dark[2]], d: 0.45, yaw: 4, pitch: 6, roll: 5, fov: 47, ap: 9, f: dark },
    ];
  },
  fx: (t) => ({ bloom: 0.25, bloomThr: 0.95, grade: [0.98, 1.08, 0.9, 0.42], tint: [0.9, 0.97, 1.12], lift: [0.0, 0.002, 0.008] }),
},
// ------------------------------------------------------------------ 5. DEUX MONDES DANS LES TRIBUNES (1.9 s)
{
  id: 5, dir: 's05', F0: 42, zNear: 2.4, zFar: 30, shutter: 0.55,
  layers: {
    bg: {}, flagSmall: { relief: 0.5, cloth: { p: [0.05, 70, 160, 3], pole: [425, 300, 440, 400] } },
    rmBack: { relief: 0.6 }, psgBack: { relief: 0.6 },
    flagBig: { relief: 0.4, step: 2, cloth: { p: [0.07, 190, 330, 7], pole: [492, 90, 612, 400] } },
    psgMid: { relief: 0.6 }, rmMid: { relief: 0.6 }, psgFront: { relief: 0.6 }, rmFront: { relief: 0.6 }, rail: { relief: 0.8 },
  },
  keys: (sc) => {
    const p1 = at(sc, 'psgMid', 230, 820), r1 = at(sc, 'rmMid', 660, 760), flag = at(sc, 'flagBig', 700, 230);
    return [
      { t: -0.3, T: [200, 820, p1[2]], d: 0.6, yaw: -5, pitch: 1, roll: 1.5, fov: 45, ap: 8, f: p1, e: 'lin' },
      { t: 0.0, T: [215, 815, p1[2]], d: 0.58, yaw: -4.5, pitch: 1, roll: 1.5, fov: 45, ap: 8, f: p1 },
      { t: 0.6, T: [300, 800, p1[2]], d: 0.55, yaw: -4, pitch: 0, roll: 1, fov: 46, ap: 8, f: p1, e: 'in' },
      { t: 1.4, T: [680, 740, r1[2]], d: 0.6, yaw: 6, pitch: -2, roll: -2, fov: 45, ap: 8, f: r1, e: 'out' },
      { t: 1.9, T: [690, 450, flag[2]], d: 0.68, yaw: 4, pitch: -7, roll: -2, fov: 45, ap: 6, f: flag },
      { t: 2.15, T: [680, 300, flag[2]], d: 0.64, yaw: 3, pitch: -9, roll: -2, fov: 45, ap: 6, f: flag },
    ];
  },
  fx: (t) => {
    const w = M.smooth(0.7, 1.5, t);   // cold Paris -> warm Madrid
    return { bloom: 0.3 + 0.2 * w, bloomThr: 0.88, star: [0.35 * w, 50, 0.3, 4],
      grade: [0.97 + 0.08 * w, 1.05, 0.88 + 0.2 * w, 0.32], tint: [0.9 + 0.13 * w, 0.97 + 0.03 * w, 1.12 - 0.14 * w] };
  },
},
// ------------------------------------------------------------------ 6. PARIS SOULEVE LA COUPE (4.1 s)
{
  id: 6, dir: 's06', F0: 40, zNear: 2.6, zFar: 40, shutter: 0.5,
  layers: {
    bg: {}, pL: { relief: 0.65 }, pR: { relief: 0.65 }, pC: { relief: 0.65 },
    trophy: { metal: 1, relief: 1.3, step: 2,
      anim: (t) => ({ sweep: [1, 0.35, -0.8 + 1.6 * M.smooth(0.9, 2.5, t), 0.12, 1.2 * pulse(t, 0.8, 2.7), 0.2, 0.6, 50] }) },
    hands: { relief: 0.6 },
  },
  keys: (sc) => {
    const hdl = at(sc, 'trophy', 262, 860), cup = at(sc, 'trophy', 470, 1080), fL = at(sc, 'pL', 225, 500), fC = at(sc, 'pC', 470, 470), fR = at(sc, 'pR', 690, 460);
    const refl = at(sc, 'trophy', 468, 1235);
    return [
      { t: -0.3, T: hdl, d: 0.42, yaw: 9, pitch: 2, roll: -5, fov: 42, ap: 13, f: cup, e: 'lin' },
      { t: 0.0, T: hdl, d: 0.42, yaw: 8, pitch: 2, roll: -4, fov: 42, ap: 13, f: cup },
      { t: 1.0, T: [400, 960, cup[2]], d: 0.55, yaw: 5, pitch: 1, roll: -1, fov: 41, ap: 9, f: cup },
      { t: 1.6, T: cup, d: 0.6, yaw: -2, pitch: 2, roll: 0, fov: 40, ap: 8, f: cup },
      { t: 2.2, T: [470, 1000, cup[2]], d: 0.6, yaw: -8, pitch: 3, roll: 2, fov: 40, ap: 8, f: cup, e: 'in' },
      { t: 2.5, T: fL, d: 0.55, yaw: -5, pitch: -1, roll: 3, fov: 34, ap: 9, f: fL, e: 'io' },
      { t: 2.8, T: fC, d: 0.52, yaw: 0, pitch: -2, roll: 0, fov: 31, ap: 9, f: fC, e: 'io' },
      { t: 3.1, T: fR, d: 0.55, yaw: 4, pitch: -2, roll: -3, fov: 34, ap: 9, f: fR, e: 'io' },
      { t: 3.35, T: [500, 950, refl[2]], d: 0.62, yaw: 2, pitch: 3, roll: -2, fov: 40, ap: 7, f: refl, e: 'in' },
      { t: 4.1, T: refl, d: 0.12, yaw: 0, pitch: 4, roll: 0, fov: 42, ap: 6, f: refl },
      { t: 4.3, T: refl, d: 0.06, yaw: 0, pitch: 4, roll: 0, fov: 42, ap: 6, f: refl },
    ];
  },
  particles: [{ type: 0, n: 1200, c: [470, 500, 0.5], size: [7, 7, 7], fall: 0.6, sway: 0.2, sz: 0.035, spin: 7 }],
  fx: (t) => ({ bloom: 0.4, bloomThr: 0.85, star: [0.6, 70, 0.35 + t * 0.04, 4], grade: [1.02, 1.06, 1.05, 0.28], ca: 0.15 }),
},
// ------------------------------------------------------------------ 7. VINICIUS DECLENCHE L'ACCELERATION (1.3 s)
{
  id: 7, dir: 's07', F0: 42, zNear: 2.4, zFar: 36, shutter: 0.7,
  layers: { bg: {}, hakimi: { relief: 0.6 }, vini: { relief: 0.65 }, ball: { relief: 1.0 } },
  keys: (sc) => {
    const ball = at(sc, 'ball', 575, 1372), face = at(sc, 'vini', 640, 330), chest = at(sc, 'vini', 560, 560), line = [160, 1520, sc.dn('bg', 160, 1520)];
    return [
      { t: -0.3, T: [ball[0], 1420, ball[2]], d: 0.4, yaw: -4, pitch: 1, roll: 4, fov: 48, ap: 7, f: ball, e: 'lin' },
      { t: 0.0, T: [ball[0], 1390, ball[2]], d: 0.4, yaw: -4, pitch: 0, roll: 4, fov: 48, ap: 7, f: ball, e: 'out' },
      { t: 0.35, T: chest, d: 0.6, yaw: -6, pitch: -6, roll: 2, fov: 46, ap: 7, f: face, e: 'in' },
      { t: 0.9, T: [480, 820, chest[2]], d: 0.62, yaw: 8, pitch: -3, roll: -4, fov: 46, ap: 7, f: face, e: 'in' },
      { t: 1.3, T: [260, 1400, line[2]], d: 0.42, yaw: 12, pitch: 4, roll: -8, fov: 50, ap: 8, f: ball },
      { t: 1.5, T: [180, 1480, line[2]], d: 0.38, yaw: 13, pitch: 4, roll: -9, fov: 51, ap: 8, f: ball },
    ];
  },
  particles: [{ type: 1, n: 260, c: [420, 1300, 0.62], size: [0.2, 0.05, 0.2], fall: 1.4, sway: 0.5, sz: 0.012, t0: 0.15, wind: [-0.6, 0, 0.3] }],
  fx: (t) => ({ bloom: 0.38, bloomThr: 0.85, star: [0.45, 60, 0.1, 4], grade: [1.03, 1.07, 1.06, 0.28], ca: 0.35 * M.smooth(0.8, 1.3, t) }),
},
// ------------------------------------------------------------------ 8. LA DEFENSE PARISIENNE DEPASSEE (1.8 s)
{
  id: 8, dir: 's08', F0: 42, zNear: 1.6, zFar: 34, shutter: 0.6,
  layers: { bg: {}, keeper: { relief: 0.5 }, vini: { relief: 0.65 }, ball: { relief: 1 }, defender: { relief: 0.55 } },
  keys: (sc) => {
    const def = at(sc, 'defender', 250, 420), vini = at(sc, 'vini', 640, 560), ball = at(sc, 'ball', 520, 1210), keeper = at(sc, 'keeper', 850, 980);
    return [
      { t: -0.3, T: [230, 560, def[2]], d: 0.66, yaw: -7, pitch: 0, roll: 2, fov: 48, ap: 9, f: def, e: 'lin' },
      { t: 0.0, T: [250, 560, def[2]], d: 0.64, yaw: -6, pitch: 0, roll: 2, fov: 48, ap: 9, f: def },
      { t: 0.5, T: [360, 600, def[2]], d: 0.66, yaw: 0, pitch: 0, roll: 0, fov: 47, ap: 10, f: vini, e: 'in' },
      { t: 1.2, T: [600, 640, vini[2]], d: 0.7, yaw: 12, pitch: 1, roll: -3, fov: 45, ap: 10, f: vini, e: 'io' },
      { t: 1.8, T: ball, d: 0.38, yaw: 7, pitch: 8, roll: -1, fov: 48, ap: 9, f: ball },
      { t: 2.0, T: ball, d: 0.28, yaw: 6, pitch: 9, roll: -1, fov: 49, ap: 9, f: ball },
    ];
  },
  fx: (t) => ({ bloom: 0.38, bloomThr: 0.85, star: [0.4, 60, 0.2, 4], grade: [1.03, 1.06, 1.05, 0.3] }),
},
// ------------------------------------------------------------------ 9. LA CELEBRATION DE VINICIUS (1.8 s)
{
  id: 9, dir: 's09', F0: 42, zNear: 2.2, zFar: 40, shutter: 0.55,
  layers: { bg: { relief: 0.4 }, mbap: { relief: 0.6 }, vini: { relief: 0.65 }, corner: { relief: 0.8, cloth: { p: [0.035, 90, 150, 3], pole: [110, 512, 36, 1650] } } },
  keys: (sc) => {
    const boots = at(sc, 'vini', 170, 1480), chest = at(sc, 'vini', 410, 560), face = at(sc, 'vini', 400, 270), mb = at(sc, 'mbap', 750, 820);
    return [
      { t: -0.3, T: [230, 1330, boots[2]], d: 0.6, yaw: -4, pitch: 1, roll: 3, fov: 48, ap: 8, f: boots, e: 'lin' },
      { t: 0.0, T: [235, 1300, boots[2]], d: 0.6, yaw: -4, pitch: 0, roll: 3, fov: 48, ap: 8, f: boots, e: 'in' },
      { t: 0.5, T: chest, d: 0.68, yaw: -6, pitch: -5, roll: 2, fov: 50, ap: 8, f: face },
      { t: 1.3, T: [420, 520, chest[2]], d: 0.66, yaw: 4, pitch: -4, roll: -2, fov: 49, ap: 8, f: face, e: 'in' },
      { t: 1.8, T: mb, d: 0.62, yaw: 8, pitch: -2, roll: -4, fov: 46, ap: 8, f: mb },
      { t: 2.0, T: [790, 800, mb[2]], d: 0.58, yaw: 9, pitch: -2, roll: -5, fov: 46, ap: 8, f: mb },
    ];
  },
  particles: [{ type: 0, n: 900, c: [470, 400, 0.4], size: [9, 7, 8], fall: 0.6, sway: 0.25, sz: 0.04, spin: 6 }],
  fx: (t) => ({ bloom: 0.42, bloomThr: 0.82, star: [0.6, 75, 0.25 + t * 0.06, 4], grade: [1.03, 1.06, 1.06, 0.28], ca: 0.25 * M.smooth(1.4, 1.8, t) }),
},
// ------------------------------------------------------------------ 10. LE DUO (2.4 s)
{
  id: 10, dir: 's10', F0: 42, zNear: 2.8, zFar: 40, shutter: 0.5,
  layers: { bg: {}, duo: { relief: 0.55, step: 2 } },
  keys: (sc) => {
    const ctr = at(sc, 'duo', 470, 560), fist = at(sc, 'duo', 760, 225), mbf = at(sc, 'duo', 570, 300), lights = [550, 140, sc.dn('bg', 550, 140)];
    return [
      { t: -0.3, T: [590, 620, ctr[2]], d: 0.55, yaw: 12, pitch: -2, roll: -7, fov: 44, ap: 8, f: ctr, e: 'lin' },
      { t: 0.0, T: [560, 600, ctr[2]], d: 0.54, yaw: 10, pitch: -2, roll: -6, fov: 44, ap: 8, f: ctr },
      { t: 0.7, T: ctr, d: 0.6, yaw: 4, pitch: 3, roll: -2, fov: 44, ap: 8, f: mbf },
      { t: 1.15, T: [470, 650, ctr[2]], d: 0.62, yaw: -2, pitch: -7, roll: 2, fov: 45, ap: 8, f: mbf },
      { t: 1.6, T: [500, 520, ctr[2]], d: 0.62, yaw: -7, pitch: -4, roll: 3, fov: 45, ap: 8, f: mbf, e: 'io' },
      { t: 2.1, T: fist, d: 0.56, yaw: -4, pitch: -7, roll: 2, fov: 44, ap: 9, f: fist, e: 'in' },
      { t: 2.4, T: lights, d: 0.6, yaw: -3, pitch: -4, roll: 0, fov: 45, ap: 7, f: fist },
      { t: 2.65, T: [550, 110, lights[2]], d: 0.52, yaw: -3, pitch: -4, roll: 0, fov: 45, ap: 7, f: fist },
    ];
  },
  fx: (t) => ({ bloom: 0.4 + 0.25 * M.smooth(2.0, 2.4, t), bloomThr: 0.82, star: [0.6 + 0.4 * M.smooth(1.9, 2.4, t), 80, 0.2 + t * 0.05, 4], grade: [1.03, 1.06, 1.06, 0.28] }),
},
// ------------------------------------------------------------------ 11. LES QUATRE GUERRIERS (1.4 s)
{
  id: 11, dir: 's11', F0: 44, zNear: 1.8, zFar: 30, shutter: 0.65, bgDamp: 0.9,
  layers: { bg: { flat: 0.0 }, tunnel: { relief: 1 }, valv: { relief: 0.6 }, bell: { relief: 0.6 }, mbap: { relief: 0.6 }, vini: { relief: 0.6 } },
  keys: (sc) => {
    const legs = at(sc, 'bell', 380, 1150), back = at(sc, 'bell', 420, 880), far = [480, 520, sc.dn('bg', 480, 520)];
    return [
      { t: -0.3, E: [0.02, -0.5, 0.3], T: legs, roll: 2, fov: 56, ap: 6, f: legs, e: 'lin' },
      { t: 0.0, E: [0.02, -0.5, 0.6], T: legs, roll: 2, fov: 56, ap: 6, f: legs },
      { t: 0.4, E: [0.03, -0.42, 1.9], T: [440, 1000, legs[2]], roll: 0, fov: 54, ap: 6, f: back, e: 'in' },
      { t: 1.0, E: [0.04, -0.15, 4.6], T: [470, 850, back[2]], roll: -1, fov: 52, ap: 5, f: back, e: 'in' },
      { t: 1.4, E: [0.05, 0.85, 7.0], T: far, roll: 0, fov: 50, ap: 4, f: back },
      { t: 1.65, E: [0.05, 1.0, 8.0], T: [480, 500, far[2]], roll: 0, fov: 50, ap: 4, f: far },
    ];
  },
  particles: [{ type: 2, n: 500, c: [480, 1000, 0.3], size: [3, 4, 6], sway: 0.15, sz: 0.008, wind: [0, 0.05, 0.4], bright: 1.4 }],
  fx: (t, sc) => {
    let rays = [0.5, 0.5, 0, 0.96];
    if (sc.lastCam) { const p = sc.project(480, 560, sc.dn('bg', 480, 560), sc.lastCam); rays = [p[0], p[1], 0.7, 0.965]; }
    return { bloom: 0.42, bloomThr: 0.8, rays, grade: [1.02, 1.06, 1.05, 0.32], ca: 0.3 * M.smooth(1.0, 1.4, t) };
  },
},
// ------------------------------------------------------------------ 12. LE BAYERN FACE A LA MENACE (2.3 s)
{
  id: 12, dir: 's12', F0: 42, zNear: 1.6, zFar: 10, shutter: 0.5,
  layers: {
    bg: {}, screen: { relief: 1, step: 2,
      anim: (t) => ({ gain: 1 + 0.06 * Math.sin(t * 40) * M.smooth(1.9, 2.2, t), scan: [0.85 * M.smooth(1.95, 2.25, t), 0.9, 0, 0] }) },
    leaning: { relief: 0.6 }, laughing: { relief: 0.6 }, musiala: { relief: 0.6 }, sane: { relief: 0.6 }, kane: { relief: 0.6 }, front: { relief: 0.8 },
  },
  keys: (sc) => {
    const bench = at(sc, 'front', 330, 1500), mus = at(sc, 'musiala', 510, 690), kane = at(sc, 'kane', 750, 880), scr = at(sc, 'screen', 755, 395);
    return [
      { t: -0.3, T: [220, 1300, mus[2]], d: 0.72, yaw: -7, pitch: 3, roll: 2, fov: 48, ap: 9, f: mus, e: 'lin' },
      { t: 0.0, T: [240, 1270, mus[2]], d: 0.72, yaw: -6, pitch: 3, roll: 2, fov: 48, ap: 9, f: mus },
      { t: 0.6, T: [380, 1050, mus[2]], d: 0.64, yaw: -3, pitch: 0, roll: 0, fov: 46, ap: 9, f: mus, e: 'out' },
      { t: 1.5, T: [560, 700, mus[2]], d: 0.78, yaw: 4, pitch: -1, roll: 0, fov: 44, ap: 10, f: kane, e: 'io' },
      { t: 2.0, T: [700, 520, scr[2]], d: 0.66, yaw: 6, pitch: -1, roll: 0, fov: 44, ap: 10, f: scr, e: 'in' },
      { t: 2.3, T: scr, d: 0.14, yaw: 3, pitch: 0, roll: 0, fov: 44, ap: 6, f: scr },
      { t: 2.5, T: scr, d: 0.07, yaw: 2, pitch: 0, roll: 0, fov: 44, ap: 6, f: scr },
    ];
  },
  fx: (t) => ({ bloom: 0.3, bloomThr: 0.9, grade: [1.0, 1.07, 1.0, 0.36], tint: [0.96, 0.98, 1.06] }),
},
// ------------------------------------------------------------------ 13. LE BUT IMPOSSIBLE A ARRETER (1.4 s)
{
  id: 13, dir: 's13', F0: 42, zNear: 2.0, zFar: 40, shutter: 0.6,
  layers: {
    bg: { relief: 0.6 }, goal: { relief: 0.25 }, net: { relief: 0.4, step: 2,
      anim: (t) => ({ rip: [887, 421, 0.93, 0.13], rip2: [190, 85, 560, 2.2] }) },
    keeper: { relief: 0.5 },
    trail: { relief: 1, anim: (t) => ({ revL: [562, 892, 880, 428], revP: [BALL13.s(t) * 0.985, 0.05], alpha: 1 - 0.7 * M.smooth(1.0, 1.4, t) }) },
    ball: { relief: 1, xf: (t, sc) => {
      // the strike: ball travels along its visible trail from the boot to the top corner, spinning
      const s = BALL13.s(t);
      const A = [562, 892], B = [887, 421];
      const dA = sc.dn('mbap', 545, 905), dB = sc.dn('ball', 887, 421);
      const px = [M.lerp(A[0], B[0], s), M.lerp(A[1], B[1], s) - 60 * Math.sin(Math.PI * s) * 0.0];
      const w = sc.unproj(px[0], px[1], M.lerp(dA, dB, s)), w0 = sc.unproj(B[0], B[1], dB);
      const sc0 = 1 + 0.5 * (1 - s);
      const P = w0;
      let m = M.translate(M.mul(P, -1));
      m = M.mmul(M.rotZ(-t * 14), m);
      m = M.mmul(M.scale(sc0), m);
      return M.mmul(M.translate(w), m);
    } },
    vini: { relief: 0.6 }, mbap: { relief: 0.6 }, defender: { relief: 0.55 },
  },
  keys: (sc) => {
    const foot = at(sc, 'mbap', 540, 905), ball = at(sc, 'ball', 887, 421), mid = [720, 660, (foot[2] + ball[2]) / 2];
    return [
      { t: -0.3, T: [500, 980, foot[2]], d: 0.55, yaw: 8, pitch: 3, roll: -3, fov: 46, ap: 8, f: foot, e: 'lin' },
      { t: 0.0, T: [520, 940, foot[2]], d: 0.52, yaw: 7, pitch: 2, roll: -3, fov: 46, ap: 8, f: foot },
      { t: 0.35, T: [580, 860, foot[2]], d: 0.55, yaw: 4, pitch: 1, roll: -1, fov: 46, ap: 8, f: foot, e: 'in' },
      { t: 0.95, T: [860, 450, ball[2]], d: 0.5, yaw: -2, pitch: -1, roll: 2, fov: 44, ap: 6, f: ball, e: 'out' },
      { t: 1.4, T: ball, d: 0.16, yaw: -1, pitch: -0.5, roll: 2, fov: 46, ap: 5, f: ball },
      { t: 1.6, T: ball, d: 0.08, yaw: -1, pitch: -0.5, roll: 2, fov: 46, ap: 5, f: ball },
    ];
  },
  particles: [{ type: 1, n: 220, c: [560, 920, 0.55], size: [0.1, 0.05, 0.1], fall: 1.2, sway: 0.5, sz: 0.01, t0: 0.05, wind: [0.4, 0, 0.2] }],
  fx: (t) => ({ bloom: 0.4, bloomThr: 0.82, star: [0.55, 70, 0.3, 4], grade: [1.03, 1.06, 1.06, 0.3], ca: 0.3 * M.smooth(1.0, 1.4, t) }),
},
// ------------------------------------------------------------------ 14. LA DEMONSTRATION DE MOURINHO (2.2 s)
{
  id: 14, dir: 's14', F0: 42, zNear: 2.2, zFar: 14, shutter: 0.5,
  layers: (() => {
    const L = { bg: {}, mourinho: { relief: 0.32 } };
    const ys = [217, 365, 513, 661, 809, 959, 1109];
    for (let k = 0; k < 7; k++) {
      L['panel' + (k + 1)] = { relief: 0,
        xf: (t, sc) => {
          // corridor: panels hinge out of the wall one after another as the camera travels down
          const c = M.smooth(0.35 + k * 0.08, 0.75 + k * 0.08, t) * (1 - M.smooth(1.55, 2.0, t));
          return rigid(sc, [707, ys[k], sc.dn('panel' + (k + 1), 707, ys[k])], [0, -0.42 * c, 0], [0, 0, 0.55 * c * (k % 2 ? 1 : 0.8)]);
        },
        anim: (t) => {
          const pos = M.smooth(0.6, 1.5, t) * 6;
          const near = Math.exp(-Math.pow(pos - k, 2) * 1.2);
          return { glow: [0.25 + 1.1 * near, 0, 0, 0] };
        } };
    }
    return L;
  })(),
  keys: (sc) => {
    const p1 = at(sc, 'panel1', 707, 217), p7 = at(sc, 'panel7', 707, 1109), face = at(sc, 'mourinho', 260, 400), finger = at(sc, 'mourinho', 520, 455);
    return [
      { t: -0.3, T: [720, 600, p1[2]], d: 0.5, yaw: 18, pitch: 2, roll: -4, fov: 46, ap: 6, f: p1, e: 'lin' },
      { t: 0.0, T: [690, 560, p1[2]], d: 0.52, yaw: 16, pitch: 2, roll: -3, fov: 46, ap: 6, f: p1 },
      { t: 0.55, T: [420, 430, face[2]], d: 0.7, yaw: 7, pitch: 0, roll: 0, fov: 44, ap: 7, f: face, e: 'io' },
      { t: 0.8, T: [707, 250, p1[2]], d: 0.64, yaw: 12, pitch: 3, roll: -2, fov: 44, ap: 5, f: p1, e: 'lin' },
      { t: 1.5, T: [707, 1050, p7[2]], d: 0.64, yaw: 12, pitch: -4, roll: -2, fov: 44, ap: 5, f: p7, e: 'io' },
      { t: 1.95, T: finger, d: 0.58, yaw: 4, pitch: 0, roll: 0, fov: 42, ap: 8, f: finger, e: 'in' },
      { t: 2.2, T: [700, 470, finger[2]], d: 0.46, yaw: -6, pitch: 0, roll: 0, fov: 40, ap: 8, f: finger },
      { t: 2.45, T: [860, 480, finger[2]], d: 0.4, yaw: -9, pitch: 0, roll: 0, fov: 40, ap: 8, f: finger },
    ];
  },
  fx: (t) => ({ bloom: 0.42, bloomThr: 0.8, grade: [1.02, 1.07, 1.06, 0.32], ca: 0.25 * M.smooth(1.95, 2.2, t) }),
},
// ------------------------------------------------------------------ 15. THE UCL AWAITS (3 s)
{
  id: 15, dir: 's15', F0: 42, zNear: 2.6, zFar: 9, shutter: 0.5,
  layers: { bg: { relief: 0 }, tl: { relief: 0.6 }, tc: { relief: 0.6 }, tr: { relief: 0.6 }, rU: { relief: 0.6 }, lU: { relief: 0.6 }, lM: { relief: 0.6 }, rM: { relief: 0.6 }, bR: { relief: 0.6 }, bL: { relief: 0.6 }, bC: { relief: 0.6 } },
  keys: (sc) => {
    const bgd = sc.dn('bg', 470, 836), light = [470, 470, bgd], ctr = [470.5, 836, bgd];
    return [
      { t: -0.3, T: [470, 610, bgd], d: 1.0, yaw: 0, pitch: 0, roll: -42, fov: 15, ap: 0, e: 'lin' },
      { t: 0.0, T: [470, 615, bgd], d: 1.0, yaw: 0, pitch: 0, roll: -36, fov: 16, ap: 0, e: 'out' },
      { t: 0.8, T: [470, 650, bgd], d: 0.97, yaw: 3, pitch: -2, roll: -21, fov: 23, ap: 0, e: 'lin' },
      { t: 1.8, T: [470, 760, bgd], d: 0.95, yaw: -3, pitch: 2, roll: -5, fov: 35, ap: 0, e: 'io' },
      { t: 2.5, T: [470.5, 822, bgd], d: 0.99, yaw: -0.5, pitch: 0.3, roll: -0.6, fov: 41.3, ap: 0, e: 'out' },
      { t: 3.0, T: ctr, d: 1.0, yaw: 0, pitch: 0, roll: 0, fov: 42, ap: 0 },
    ];
  },
  fx: (t) => ({ bloom: 0.32 + 0.12 * M.smooth(2.2, 3.0, t), bloomThr: 0.88, grade: [1.0, 1.04, 1.04, 0.22] }),
},
];

// ------------------------------------------------------------------ transitions at each cut (seconds before / after the cut)
// modes: 1 light-driven reveal, 2 shadow-driven reveal, 3 portal (mask from scene A geometry), 4 directional whip, 5 radial burst
const TRANSITIONS = [
  { pre: 0.22, post: 0.2, mode: 1, par: [0.34, 2.2, 1.0, 3.0], ease: 'io' },                  // 1->2 metal reflection -> tunnel light
  { pre: 0.16, post: 0.2, mode: 1, par: [0.34, 1.8, 2.0, 1.0], ease: 'io' },                  // 2->3 stadium light -> locker plunge
  { pre: 0.2, post: 0.2, mode: 2, par: [0.34, 0, 3.0, 2.0], ease: 'io' },                     // 3->4 huddle shadows -> dark PSG room
  { pre: 0.16, post: 0.2, mode: 2, par: [0.34, 0, 5.0, 1.0], ease: 'io' },                    // 4->5 dark corner -> stands
  { pre: 0.2, post: 0.22, mode: 1, par: [0.34, 2.0, 4.0, 4.0], ease: 'io' },                  // 5->6 floodlights -> trophy
  { pre: 0.42, post: 0.12, mode: 3, par: [1.0, 0.8, 0, 0], ease: 'in',
    portal: { layer: 'trophy', shape: 1, ellipse: [468, 1238, 132, 70], feather: 0.35 } },   // 6->7 grass reflection -> pitch
  { pre: 0.12, post: 0.12, mode: 4, par: [-1, 0.2, 2.0, 7.0], ease: 'io' },                    // 7->8 run continuity
  { pre: 0.12, post: 0.14, mode: 5, par: [0.5, 0.45, 3.0, 1.0], ease: 'io' },                  // 8->9 ball match
  { pre: 0.12, post: 0.14, mode: 4, par: [-1, 0.1, 5.0, 2.0], ease: 'io' },                    // 9->10 camera continuity
  { pre: 0.18, post: 0.2, mode: 1, par: [0.34, 2.2, 6.0, 1.0], ease: 'io' },                  // 10->11 projectors -> tunnel lights
  { pre: 0.16, post: 0.2, mode: 1, par: [0.34, 2.0, 7.0, 3.0], ease: 'io' },                  // 11->12 tunnel exit -> locker ceiling light
  { pre: 0.26, post: 0.12, mode: 3, par: [1.0, 0.6, 0, 0], ease: 'in', portal: { layer: 'screen', shape: 0 } },   // 12->13 through the screen
  { pre: 0.2, post: 0.14, mode: 3, par: [1.0, 0.3, 0, 0], ease: 'in', portal: { layer: 'net', shape: 2 } },       // 13->14 through the net
  { pre: 0.14, post: 0.22, mode: 5, par: [0.5, 0.5, 8.0, 1.0], ease: 'io' },                   // 14->15 finger -> poster centre
];
