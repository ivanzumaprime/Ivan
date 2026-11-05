'use strict';
// Scene direction. Every animation is a continuous function of scene-local time in seconds:
//   camera: a procedural rig (anim.js) - timed spline paths in 3D world space, C1 curves for angles,
//           distance, focal length, aperture and focus, handheld noise, impact shakes;
//   layers: shaders driven by time (metal light sweeps, cloth, net ripples, ball flight, panel hinges);
//   particles: 3D emitters integrated analytically in time; fx: grading/bloom/glare as functions of time.
// Anchors are image-space points [px, py, disparity] taken on the reconstructed layers (at()).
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
  // 0-1 s travelling from the handle that reveals the cup; 1-2.5 s ascending orbit across the front, the
  // camera rising over the lip; 2.5-3.6 s it drops into a low monumental angle while the focal widens.
  camera: (sc) => {
    const hdl = at(sc, 'trophy', 300, 182), cup = at(sc, 'trophy', 472, 330);
    return Rig.orbit(sc, {
      pivot: [[-0.4, [hdl[0] + 10, 150, hdl[2]]], [0, [hdl[0] + 12, 154, hdl[2]]], [1.0, [(hdl[0] + cup[0]) / 2, 240, cup[2]]],
              [1.8, cup], [2.6, [cup[0], 318, cup[2]]], [3.6, [cup[0], 330, cup[2]]], [3.9, [cup[0], 326, cup[2]]]],
      yaw: [[-0.4, -6], [0, -5.5], [1.0, -3.5], [1.8, 3], [2.6, 8], [3.6, 3.5], [3.9, 2.5]],
      pitch: [[-0.4, 1], [0, 1], [1.0, -1], [1.8, 2.5], [2.5, 3.5], [3.1, -4], [3.6, -10], [3.9, -11]],
      dist: [[-0.4, 0.5], [0, 0.47], [1.0, 0.56], [1.8, 0.6], [2.6, 0.55], [3.6, 0.36], [3.9, 0.32]],
      roll: [[-0.4, 7], [0, 6], [1.0, 2], [1.8, -1], [2.6, -3], [3.6, -1]],
      fov: [[-0.4, 40], [0, 40], [2.4, 40.5], [3.6, 50], [3.9, 51]],
      ap: [[0, 12], [1, 10], [1.8, 9], [3.6, 7]],
      focus: [[-0.4, hdl], [0.25, [hdl[0] + 2, 184, hdl[2]]], [1.1, cup], [3.9, [cup[0], 332, cup[2]]]],
      handheld: [0.0035, 0.55, 0.35],
    });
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
  // ground-level travelling between the boots, rise into a low angle on the four players, then the camera
  // accelerates between the two front players toward the stadium light (explicit 3D eye path).
  camera: (sc) => {
    const legs = at(sc, 'bell', 420, 1300), chest = at(sc, 'bell', 420, 560), far = [480, 330, sc.dn('bg', 480, 330)];
    const shoes = at(sc, 'vini', 200, 1460);
    return Rig.fly(sc, {
      eye: [[-0.3, WE(0.04, -0.66, 1.2)], [0, WE(0.04, -0.66, 1.6)], [0.5, WE(-0.02, -0.76, 3.2)], [1.15, WE(0, -0.6, 3.8)],
            [1.6, WE(0.02, 0.15, 4.8)], [1.9, WE(0.02, 0.3, 5.5)]],
      target: [[-0.3, legs], [0, [418, 1290, legs[2]]], [0.5, [440, 1150, legs[2]]], [1.15, chest], [1.6, far], [1.9, [480, 320, far[2]]]],
      focus: [[-0.3, shoes], [0.55, [202, 1450, shoes[2]]], [1.0, chest], [1.9, [420, 540, chest[2]]]],
      roll: [[-0.3, -4], [0, -3], [0.5, 1], [1.15, 2], [1.6, 0]],
      fov: [[-0.3, 56], [0.5, 54], [1.15, 50], [1.6, 48]],
      ap: [[0, 6], [1.15, 5], [1.6, 4]],
      handheld: [0.003, 1.2, 0.6],
    });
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
  // plunge from the lockers onto the circle, then a spiral whose angular speed grows continuously
  // (procedural yaw wobble = orbit around the contact point) while the camera closes in on the hands.
  camera: (sc) => {
    const hands = at(sc, 'hands', 455, 905), hd = hands[2];
    const orbit = (t) => M.smooth(0.45, 0.95, t) * Math.sin(2 * Math.PI * (t - 0.7) / 1.5);
    return Rig.orbit(sc, {
      pivot: [[-0.3, [470, 500, hd]], [0, [470, 540, hd]], [0.7, [460, 860, hd]], [1.15, [456, 900, hd]], [1.6, [455, 905, hd]], [2.6, [455, 912, hd]]],
      roll: [[-0.3, -8], [0, -7], [0.7, 4], [1.15, 28], [1.6, 62], [2.0, 115], [2.3, 172], [2.6, 215]],
      yaw: (t) => 4 * orbit(t),
      pitch: (t) => 2 - 3 * M.smooth(0.6, 1.2, t) * Math.cos(2 * Math.PI * (t - 0.7) / 1.5) + 0.5,
      dist: [[-0.3, 0.9], [0, 0.88], [0.7, 0.8], [1.15, 0.74], [1.6, 0.66], [2.0, 0.53], [2.3, 0.4], [2.6, 0.32]],
      fov: [[0, 48], [0.7, 47], [1.6, 46], [2.3, 48]],
      ap: [[0, 5], [0.7, 6], [1.6, 8], [2.3, 12]],
      focus: [[-0.3, hands], [2.6, [455, 910, hd]]],
      handheld: [0.002, 0.7, 0],
    });
  },
  fx: (t) => ({ bloom: 0.3, bloomThr: 0.9, grade: [1.02, 1.06, 1.05, 0.34 + 0.2 * M.smooth(1.6, 2.3, t)], tint: [1.04, 1.0, 0.95] }),
},
// ------------------------------------------------------------------ 4. LE SILENCE PARISIEN (1.4 s)
{
  id: 4, dir: 's04', F0: 42, zNear: 2.6, zFar: 12, shutter: 0.5,
  layers: { bg: {}, hakimi: { relief: 0.6 }, kvara: { relief: 0.6 }, marq: { relief: 0.6 }, barcola: { relief: 0.6 }, vitinha: { relief: 0.6 }, dembele: { relief: 0.6 }, doue: { relief: 0.6 }, props: { relief: 0.8 } },
  // lateral travelling behind the seated players, rack focus faces -> faces -> PSG crest (the focus point
  // glides along its own path), then the camera retreats into the dark corner.
  camera: (sc) => {
    const vit = at(sc, 'vitinha', 420, 760), kv = at(sc, 'kvara', 585, 455), mq = at(sc, 'marq', 840, 340), logo = [750, 170, sc.dn('bg', 750, 170)];
    const dark = at(sc, 'props', 840, 1600);
    return Rig.orbit(sc, {
      pivot: [[-0.3, [230, 760, vit[2]]], [0, [270, 750, vit[2]]], [0.5, [540, 620, kv[2]]], [0.8, [620, 520, kv[2]]], [1.1, [680, 430, kv[2]]],
              [1.4, [800, 1250, dark[2]]], [1.6, [830, 1420, dark[2]]]],
      yaw: [[-0.3, -7], [0, -6], [0.5, 3], [0.8, 5], [1.1, 6], [1.4, 4], [1.6, 4]],
      pitch: [[0, 0], [0.8, 1], [1.1, 1], [1.4, 5], [1.6, 6]],
      dist: [[-0.3, 0.66], [0, 0.64], [0.5, 0.66], [0.8, 0.64], [1.1, 0.66], [1.4, 0.55], [1.6, 0.45]],
      roll: [[0, 1], [0.5, 0], [1.1, 0], [1.4, 4], [1.6, 5]],
      fov: [[0, 46], [0.5, 44], [0.8, 43], [1.1, 43], [1.4, 46]],
      ap: [[0, 9], [0.5, 10], [1.1, 11], [1.4, 9]],
      focus: [[-0.3, vit], [0.3, [420, 762, vit[2]]], [0.55, kv], [0.78, mq], [1.0, logo], [1.3, dark], [1.6, [835, 1610, dark[2]]]],
      handheld: [0.002, 0.5, 0.2],
    });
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
  // immersive travelling through the Paris rows, acceleration across the split between the two groups
  // (longer path segment in the same time = continuous speed-up), reveal of the Madrid stand and flag.
  camera: (sc) => {
    const p1 = at(sc, 'psgMid', 230, 820), r1 = at(sc, 'rmMid', 660, 760), flag = at(sc, 'flagBig', 700, 230);
    return Rig.orbit(sc, {
      pivot: [[-0.3, [200, 820, p1[2]]], [0, [215, 815, p1[2]]], [0.6, [300, 800, p1[2]]], [1.4, [680, 740, r1[2]]], [1.9, [690, 450, flag[2]]], [2.15, [680, 300, flag[2]]]],
      yaw: [[-0.3, -5], [0, -4.5], [0.6, -4], [1.4, 6], [1.9, 4], [2.15, 3]],
      pitch: [[0, 1], [0.6, 0], [1.4, -2], [1.9, -7], [2.15, -9]],
      dist: [[0, 0.58], [0.6, 0.55], [1.4, 0.6], [1.9, 0.68], [2.15, 0.64]],
      roll: [[0, 1.5], [0.6, 1], [1.4, -2], [1.9, -2]],
      fov: [[0, 45], [0.6, 46], [1.4, 45], [1.9, 45]],
      ap: [[0, 8], [1.4, 8], [1.9, 6]],
      focus: [[-0.3, p1], [0.6, [232, 818, p1[2]]], [1.3, r1], [1.9, flag], [2.15, [700, 240, flag[2]]]],
      handheld: [0.003, 0.9, 0.4],
    });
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
  // behind the handle -> around the metal -> 3D rotation around the cup -> rapid focus pulls on the three
  // faces -> dive into the reflection of the pitch at the bottom of the cup.
  camera: (sc) => {
    const hdl = at(sc, 'trophy', 262, 860), cup = at(sc, 'trophy', 470, 1080), fL = at(sc, 'pL', 225, 500), fC = at(sc, 'pC', 470, 470), fR = at(sc, 'pR', 690, 460);
    const refl = at(sc, 'trophy', 468, 1235);
    return Rig.orbit(sc, {
      pivot: [[-0.3, [258, 862, hdl[2]]], [0, hdl], [1.0, [400, 960, cup[2]]], [1.6, cup], [2.2, [470, 1000, cup[2]]], [2.5, fL], [2.8, fC], [3.1, fR],
              [3.35, [500, 950, refl[2]]], [4.1, refl], [4.3, [468, 1237, refl[2]]]],
      yaw: [[-0.3, 9], [0, 8], [1.0, 5], [1.6, -2], [2.2, -8], [2.5, -5], [2.8, 0], [3.1, 4], [3.35, 2], [4.1, 0]],
      pitch: [[0, 2], [1, 1], [1.6, 2], [2.2, 3], [2.5, -1], [2.8, -2], [3.1, -2], [3.35, 3], [4.1, 4]],
      dist: [[-0.3, 0.42], [0, 0.42], [1.0, 0.55], [1.6, 0.6], [2.2, 0.6], [2.5, 0.55], [2.8, 0.52], [3.1, 0.55], [3.35, 0.62], [4.1, 0.12], [4.3, 0.06]],
      roll: [[0, -4], [1, -1], [1.6, 0], [2.2, 2], [2.5, 3], [2.8, 0], [3.1, -3], [3.35, -2], [4.1, 0]],
      fov: [[0, 42], [1, 41], [1.6, 40], [2.2, 40], [2.5, 34], [2.8, 31], [3.1, 34], [3.35, 40], [4.1, 42]],
      ap: [[0, 13], [1, 9], [1.6, 8], [2.5, 9], [3.1, 9], [3.35, 7], [4.1, 6]],
      focus: [[-0.3, cup], [2.2, [470, 1060, cup[2]]], [2.5, fL], [2.8, fC], [3.1, fR], [3.35, refl], [4.3, [468, 1238, refl[2]]]],
      handheld: [0.003, 0.6, 0.3],
    });
  },
  particles: [{ type: 0, n: 1200, c: [470, 500, 0.5], size: [7, 7, 7], fall: 0.6, sway: 0.2, sz: 0.035, spin: 7 }],
  fx: (t) => ({ bloom: 0.4, bloomThr: 0.85, star: [0.6, 70, 0.35 + t * 0.04, 4], grade: [1.02, 1.06, 1.05, 0.28], ca: 0.15 }),
},
// ------------------------------------------------------------------ 7. VINICIUS DECLENCHE L'ACCELERATION (1.3 s)
{
  id: 7, dir: 's07', F0: 42, zNear: 2.4, zFar: 36, shutter: 0.7,
  layers: { bg: {}, hakimi: { relief: 0.6 }, vini: { relief: 0.65 }, ball: { relief: 1.0 } },
  // start at ball height, fast rise to Vinicius, accelerating lateral travelling, FPV skim over the turf
  // across the white line (strong handheld energy).
  camera: (sc) => {
    const ball = at(sc, 'ball', 575, 1372), face = at(sc, 'vini', 640, 330), chest = at(sc, 'vini', 560, 560), line = [160, 1520, sc.dn('bg', 160, 1520)];
    return Rig.orbit(sc, {
      pivot: [[-0.3, [575, 1420, ball[2]]], [0, [575, 1390, ball[2]]], [0.35, chest], [0.9, [480, 820, chest[2]]], [1.3, [260, 1400, line[2]]], [1.5, [180, 1480, line[2]]]],
      yaw: [[-0.3, -4], [0, -4], [0.35, -6], [0.9, 8], [1.3, 12], [1.5, 13]],
      pitch: [[0, 0], [0.35, -6], [0.9, -3], [1.3, 4], [1.5, 4]],
      dist: [[-0.3, 0.4], [0, 0.4], [0.35, 0.6], [0.9, 0.62], [1.3, 0.42], [1.5, 0.38]],
      roll: [[0, 4], [0.35, 2], [0.9, -4], [1.3, -8], [1.5, -9]],
      fov: [[0, 48], [0.35, 46], [0.9, 46], [1.3, 50]],
      ap: [[0, 7], [1.3, 8]],
      focus: [[-0.3, ball], [0.1, [575, 1370, ball[2]]], [0.35, face], [0.9, [642, 332, face[2]]], [1.2, ball], [1.5, [576, 1374, ball[2]]]],
      handheld: [0.005, 1.6, 0.8],
    });
  },
  particles: [{ type: 1, n: 260, c: [420, 1300, 0.62], size: [0.2, 0.05, 0.2], fall: 1.4, sway: 0.5, sz: 0.012, t0: 0.15, wind: [-0.6, 0, 0.3] }],
  fx: (t) => ({ bloom: 0.38, bloomThr: 0.85, star: [0.45, 60, 0.1, 4], grade: [1.03, 1.07, 1.06, 0.28], ca: 0.35 * M.smooth(0.8, 1.3, t) }),
},
// ------------------------------------------------------------------ 8. LA DEFENSE PARISIENNE DEPASSEE (1.8 s)
{
  id: 8, dir: 's08', F0: 42, zNear: 1.6, zFar: 34, shutter: 0.6,
  layers: { bg: {}, keeper: { relief: 0.5 }, vini: { relief: 0.65 }, ball: { relief: 1 }, defender: { relief: 0.55 } },
  // behind the defender, a real orbit around him (yaw -6 -> +12) that uncovers Vinicius, then a dive on the
  // ball with the keeper appearing in depth.
  camera: (sc) => {
    const def = at(sc, 'defender', 250, 420), vini = at(sc, 'vini', 640, 560), ball = at(sc, 'ball', 520, 1210);
    return Rig.orbit(sc, {
      pivot: [[-0.3, [230, 560, def[2]]], [0, [250, 560, def[2]]], [0.5, [360, 600, def[2]]], [1.2, [600, 640, vini[2]]], [1.8, ball], [2.0, [520, 1205, ball[2]]]],
      yaw: [[-0.3, -7], [0, -6], [0.5, 0], [1.2, 12], [1.8, 7], [2.0, 6]],
      pitch: [[0, 0], [0.5, 0], [1.2, 1], [1.8, 8], [2.0, 9]],
      dist: [[-0.3, 0.66], [0, 0.64], [0.5, 0.66], [1.2, 0.7], [1.8, 0.38], [2.0, 0.28]],
      roll: [[0, 2], [0.5, 0], [1.2, -3], [1.8, -1]],
      fov: [[0, 48], [0.5, 47], [1.2, 45], [1.8, 48], [2.0, 49]],
      ap: [[0, 9], [0.5, 10], [1.2, 10], [1.8, 9]],
      focus: [[-0.3, def], [0.25, [252, 422, def[2]]], [0.6, vini], [1.3, [642, 562, vini[2]]], [1.75, ball], [2.0, [521, 1211, ball[2]]]],
      handheld: [0.004, 1.3, 0.6],
    });
  },
  fx: (t) => ({ bloom: 0.38, bloomThr: 0.85, star: [0.4, 60, 0.2, 4], grade: [1.03, 1.06, 1.05, 0.3] }),
},
// ------------------------------------------------------------------ 9. LA CELEBRATION DE VINICIUS (1.8 s)
{
  id: 9, dir: 's09', F0: 42, zNear: 2.2, zFar: 40, shutter: 0.55,
  layers: { bg: { relief: 0.4 }, mbap: { relief: 0.6 }, vini: { relief: 0.65 }, corner: { relief: 0.8, cloth: { p: [0.035, 90, 150, 3], pole: [110, 512, 36, 1650] } } },
  // from the turf up the boots to a heroic low angle, slight perspective orbit with the corner flag in the
  // foreground, then the move reveals Mbappe arriving behind.
  camera: (sc) => {
    const boots = at(sc, 'vini', 170, 1480), chest = at(sc, 'vini', 410, 560), face = at(sc, 'vini', 400, 270), mb = at(sc, 'mbap', 750, 820);
    return Rig.orbit(sc, {
      pivot: [[-0.3, [230, 1330, boots[2]]], [0, [235, 1300, boots[2]]], [0.5, chest], [1.3, [420, 520, chest[2]]], [1.8, mb], [2.0, [790, 800, mb[2]]]],
      yaw: [[-0.3, -4], [0, -4], [0.5, -6], [1.3, 4], [1.8, 8], [2.0, 9]],
      pitch: [[0, 0], [0.5, -5], [1.3, -4], [1.8, -2]],
      dist: [[0, 0.6], [0.5, 0.68], [1.3, 0.66], [1.8, 0.62], [2.0, 0.58]],
      roll: [[0, 3], [0.5, 2], [1.3, -2], [1.8, -4], [2.0, -5]],
      fov: [[0, 48], [0.5, 50], [1.3, 49], [1.8, 46]],
      ap: [[0, 8], [1.8, 8]],
      focus: [[-0.3, boots], [0.15, [172, 1478, boots[2]]], [0.5, face], [1.35, [402, 272, face[2]]], [1.8, mb], [2.0, [752, 822, mb[2]]]],
      handheld: [0.003, 0.8, 0.4],
    });
  },
  particles: [{ type: 0, n: 900, c: [470, 400, 0.4], size: [9, 7, 8], fall: 0.6, sway: 0.25, sz: 0.04, spin: 6 }],
  fx: (t) => ({ bloom: 0.42, bloomThr: 0.82, star: [0.6, 75, 0.25 + t * 0.06, 4], grade: [1.03, 1.06, 1.06, 0.28], ca: 0.25 * M.smooth(1.4, 1.8, t) }),
},
// ------------------------------------------------------------------ 10. LE DUO (2.4 s)
{
  id: 10, dir: 's10', F0: 42, zNear: 2.8, zFar: 40, shutter: 0.5,
  layers: { bg: {}, duo: { relief: 0.55, step: 2 } },
  // circular move around the pair: the orbit swings across (yaw +10 -> -7) while the camera dips below and
  // climbs back (pitch), then a heroic framing on Mbappe's raised fist and a tilt into the floodlights.
  camera: (sc) => {
    const ctr = at(sc, 'duo', 470, 560), fist = at(sc, 'duo', 760, 225), mbf = at(sc, 'duo', 570, 300), lights = [550, 140, ctr[2]];   // tilt up at the duo's depth
    return Rig.orbit(sc, {
      pivot: [[-0.3, [590, 620, ctr[2]]], [0, [560, 600, ctr[2]]], [0.7, ctr], [1.15, [470, 650, ctr[2]]], [1.6, [500, 520, ctr[2]]], [2.1, fist], [2.4, lights], [2.65, [550, 110, lights[2]]]],
      yaw: [[-0.3, 12], [0, 10], [0.7, 4], [1.15, -2], [1.6, -7], [2.1, -4], [2.4, -3]],
      pitch: [[0, -2], [0.7, 3], [1.15, -7], [1.6, -4], [2.1, -7], [2.4, -4]],
      dist: [[0, 0.54], [0.7, 0.6], [1.15, 0.62], [1.6, 0.62], [2.1, 0.56], [2.4, 0.6]],
      roll: [[0, -6], [0.7, -2], [1.15, 2], [1.6, 3], [2.1, 2], [2.4, 0]],
      fov: [[0, 44], [1.15, 45], [1.6, 45], [2.1, 44], [2.4, 45]],
      ap: [[0, 8], [2.1, 9], [2.4, 7]],
      focus: [[-0.3, ctr], [0.3, [471, 561, ctr[2]]], [0.7, mbf], [1.7, [571, 301, mbf[2]]], [2.1, fist], [2.65, [761, 226, fist[2]]]],
      handheld: [0.0025, 0.6, 0.3],
    });
  },
  fx: (t) => ({ bloom: 0.4 + 0.25 * M.smooth(2.0, 2.4, t), bloomThr: 0.82, star: [0.6 + 0.4 * M.smooth(1.9, 2.4, t), 80, 0.2 + t * 0.05, 4], grade: [1.03, 1.06, 1.06, 0.28] }),
},
// ------------------------------------------------------------------ 11. LES QUATRE GUERRIERS (1.4 s)
{
  id: 11, dir: 's11', F0: 44, zNear: 1.8, zFar: 30, shutter: 0.65, bgDamp: 0.9,
  layers: { bg: { flat: 0.0 }, tunnel: { relief: 1 }, valv: { relief: 0.6 }, bell: { relief: 0.6 }, mbap: { relief: 0.6 }, vini: { relief: 0.6 } },
  // very low behind the studs, between the legs, then an accelerating flight toward the tunnel mouth.
  camera: (sc) => {
    const legs = at(sc, 'bell', 380, 1150), back = at(sc, 'bell', 420, 880), far = [480, 520, sc.dn('bg', 480, 520)];
    return Rig.fly(sc, {
      eye: [[-0.3, WE(0.02, -0.5, 0.3)], [0, WE(0.02, -0.5, 0.6)], [0.4, WE(0.03, -0.42, 1.9)], [1.0, WE(0.04, -0.15, 4.6)], [1.4, WE(0.05, 0.85, 7.0)], [1.65, WE(0.05, 1.0, 8.0)]],
      target: [[-0.3, legs], [0, [380, 1140, legs[2]]], [0.4, [440, 1000, legs[2]]], [1.0, [470, 850, back[2]]], [1.4, far], [1.65, [480, 500, far[2]]]],
      focus: [[-0.3, legs], [0.2, [381, 1149, legs[2]]], [0.5, back], [1.2, [421, 881, back[2]]], [1.65, far]],
      roll: [[0, 2], [0.4, 0], [1.0, -1], [1.4, 0]],
      fov: [[0, 56], [0.4, 54], [1.0, 52], [1.4, 50]],
      ap: [[0, 6], [1.0, 5], [1.4, 4]],
      handheld: [0.003, 1.4, 0.5],
    });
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
  // low along the bench behind the kit, reveal of the Bayern players and the screen, focus transfer from the
  // room to the broadcast image, then the camera flies into the screen.
  camera: (sc) => {
    const mus = at(sc, 'musiala', 510, 690), kane = at(sc, 'kane', 750, 880), scr = at(sc, 'screen', 755, 395);
    return Rig.orbit(sc, {
      pivot: [[-0.3, [220, 1300, mus[2]]], [0, [240, 1270, mus[2]]], [0.6, [380, 1050, mus[2]]], [1.5, [560, 700, mus[2]]], [2.0, [700, 520, scr[2]]], [2.3, scr], [2.5, [755, 397, scr[2]]]],
      yaw: [[0, -6], [0.6, -3], [1.5, 4], [2.0, 6], [2.3, 3], [2.5, 2]],
      pitch: [[0, 3], [0.6, 0], [1.5, -1], [2.0, -1], [2.3, 0]],
      dist: [[-0.3, 0.72], [0, 0.72], [0.6, 0.64], [1.5, 0.78], [2.0, 0.66], [2.3, 0.14], [2.5, 0.07]],
      roll: [[0, 2], [0.6, 0], [2.3, 0]],
      fov: [[0, 48], [0.6, 46], [1.5, 44], [2.3, 44]],
      ap: [[0, 9], [1.5, 10], [2.0, 10], [2.3, 6]],
      focus: [[-0.3, mus], [0.7, [511, 691, mus[2]]], [1.4, kane], [1.6, [752, 882, kane[2]]], [2.0, scr], [2.5, [756, 396, scr[2]]]],
      handheld: [0.0025, 0.6, 0.25],
    });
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
  // close to the strike, the camera follows the ball (focus locked on the ball's own trajectory) to the top
  // corner; impact -> damped camera shake + net ripples; then through the net.
  camera: (sc) => {
    const foot = at(sc, 'mbap', 540, 905), ball = at(sc, 'ball', 887, 421);
    const dA = sc.dn('mbap', 545, 905), dB = sc.dn('ball', 887, 421);
    return Rig.orbit(sc, {
      pivot: [[-0.3, [500, 980, foot[2]]], [0, [520, 940, foot[2]]], [0.35, [580, 860, foot[2]]], [0.95, [860, 450, ball[2]]], [1.4, ball], [1.6, [888, 420, ball[2]]]],
      yaw: [[0, 7], [0.35, 4], [0.95, -2], [1.4, -1]],
      pitch: [[0, 2], [0.35, 1], [0.95, -1], [1.4, -0.5]],
      dist: [[-0.3, 0.55], [0, 0.52], [0.35, 0.55], [0.95, 0.5], [1.4, 0.16], [1.6, 0.08]],
      roll: [[0, -3], [0.35, -1], [0.95, 2], [1.4, 2]],
      fov: [[0, 46], [0.95, 44], [1.4, 46]],
      ap: [[0, 8], [0.95, 6], [1.4, 5]],
      focusFn: (t) => { const s = BALL13.s(t); return sc.unproj(M.lerp(562, 887, s), M.lerp(892, 421, s), M.lerp(dA, dB, s)); },
      shake: (t) => ({
        eye: [shake(t, 0.28, 0.003, 13, 9) + shake(t, 0.93, 0.008, 9, 6.5), shake(t, 0.93, 0.006, 11, 6.5), 0],
        roll: shake(t, 0.93, 1.6, 7, 6) + shake(t, 0.28, 0.6, 10, 9),
      }),
      handheld: [0.003, 1.2, 0.4],
    });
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
  // from the panels to Mourinho, whip back to the top panel, vertical travelling down the hinged score
  // corridor, return to the pointing finger and slide in its direction (toward the centre of the poster).
  camera: (sc) => {
    const p1 = at(sc, 'panel1', 707, 217), p7 = at(sc, 'panel7', 707, 1109), face = at(sc, 'mourinho', 260, 400), finger = at(sc, 'mourinho', 520, 455);
    return Rig.orbit(sc, {
      pivot: [[-0.3, [720, 600, p1[2]]], [0, [690, 560, p1[2]]], [0.55, [420, 430, face[2]]], [0.8, [707, 250, p1[2]]], [1.5, [707, 1050, p7[2]]],
              [1.95, finger], [2.2, [700, 470, finger[2]]], [2.45, [860, 480, finger[2]]]],
      yaw: [[-0.3, 18], [0, 16], [0.55, 7], [0.8, 12], [1.5, 12], [1.95, 4], [2.2, -6], [2.45, -9]],
      pitch: [[0, 2], [0.55, 0], [0.8, 3], [1.5, -4], [1.95, 0], [2.2, 0]],
      dist: [[0, 0.52], [0.55, 0.7], [0.8, 0.64], [1.5, 0.64], [1.95, 0.58], [2.2, 0.46], [2.45, 0.4]],
      roll: [[0, -3], [0.55, 0], [0.8, -2], [1.5, -2], [1.95, 0]],
      fov: [[0, 46], [0.55, 44], [1.5, 44], [1.95, 42], [2.2, 40]],
      ap: [[0, 6], [0.55, 7], [0.8, 5], [1.5, 5], [1.95, 8]],
      focus: [[-0.3, p1], [0.2, [708, 218, p1[2]]], [0.5, face], [0.75, [706, 216, p1[2]]], [1.5, p7], [1.9, finger], [2.45, [521, 456, finger[2]]]],
      handheld: [0.0025, 0.7, 0.3],
    });
  },
  fx: (t) => ({ bloom: 0.42, bloomThr: 0.8, grade: [1.02, 1.07, 1.06, 0.32], ca: 0.25 * M.smooth(1.95, 2.2, t) }),
},
// ------------------------------------------------------------------ 15. THE UCL AWAITS (3 s)
{
  id: 15, dir: 's15', F0: 42, zNear: 2.6, zFar: 9, shutter: 0.5,
  layers: { bg: { relief: 0 }, tl: { relief: 0.6 }, tc: { relief: 0.6 }, tr: { relief: 0.6 }, rU: { relief: 0.6 }, lU: { relief: 0.6 }, lM: { relief: 0.6 }, rM: { relief: 0.6 }, bR: { relief: 0.6 }, bL: { relief: 0.6 }, bC: { relief: 0.6 } },
  // inside the circle: tight on the light, the ring of players turning around the lens while the focal
  // widens (tele -> normal) and the camera rises; decelerates to rest exactly on the original poster.
  camera: (sc) => {
    const bgd = sc.dn('bg', 470, 836), ctr = [470.5, 836, bgd];
    return Rig.orbit(sc, {
      pivot: [[-0.3, [470, 610, bgd]], [0, [470, 615, bgd]], [0.8, [470, 650, bgd]], [1.8, [470, 760, bgd]], [2.5, [470.5, 822, bgd]], [3.0, ctr], [3.4, ctr]],
      roll: [[-0.3, -42], [0, -36], [0.8, -21], [1.8, -5], [2.5, -0.6], [3.0, 0], [3.4, 0]],
      fov: [[-0.3, 15], [0, 16], [0.8, 23], [1.8, 35], [2.5, 41.3], [3.0, 42], [3.4, 42]],
      yaw: [[0, 0], [0.8, 3], [1.8, -3], [2.5, -0.5], [3.0, 0], [3.4, 0]],
      pitch: [[0, 0], [0.8, -2], [1.8, 2], [2.5, 0.3], [3.0, 0], [3.4, 0]],
      dist: [[0, 1], [0.8, 0.97], [1.8, 0.95], [2.5, 0.99], [3.0, 1], [3.4, 1]],
      ap: 0,
    });
  },
  fx: (t) => ({ bloom: 0.32 + 0.12 * M.smooth(2.2, 3.0, t), bloomThr: 0.88, grade: [1.0, 1.04, 1.04, 0.22] }),
},
];

// ------------------------------------------------------------------ synchronized transitions
// Window [cut - pre, cut + post] in seconds. The image blend (mode) is driven by the content of the shots:
//   1 light-driven reveal, 2 shadow-driven reveal, 3 portal cut out by scene A's own geometry,
//   4 directional whip, 5 radial burst.
// camA / camB move BOTH cameras through the cut with one continuous gesture (u = window progress):
//   push (dolly along the view axis, x depth), dyaw / dpitch / droll (deg), dfov (deg), lift.
const inA = (u) => EASE.push(M.clamp(u, 0, 1));          // outgoing camera: gesture builds up to the cut
const outB = (u) => 1 - EASE.land(M.clamp(u, 0, 1));     // incoming camera: same gesture, settling
const WHIP = (p) => ({ mbScale: 1 + 1.4 * Math.sin(Math.PI * p) });
const TRANSITIONS = [
  // 1->2 the blue-white reflection on the metal floods the frame; both cameras dolly through it
  { pre: 0.22, post: 0.2, mode: 1, par: [0.34, 2.2, 1.0, 3.0], ease: 'io',
    camA: (u) => ({ push: 0.22 * inA(u), dpitch: 3 * inA(u) }), camB: (u) => ({ push: -0.32 * outB(u), dfov: 10 * outB(u) }) },
  // 2->3 into the stadium light, then the camera tips down into the plunge over the huddle
  { pre: 0.16, post: 0.2, mode: 1, par: [0.34, 1.8, 2.0, 1.0], ease: 'io',
    camA: (u) => ({ push: 0.25 * inA(u), dpitch: 6 * inA(u) }), camB: (u) => ({ dpitch: 12 * outB(u), push: -0.22 * outB(u) }) },
  // 3->4 the spiral keeps turning through the cut (roll continuity) into the dark PSG room
  { pre: 0.2, post: 0.2, mode: 2, par: [0.34, 0, 3.0, 2.0], ease: 'io',
    camA: (u) => ({ droll: 40 * inA(u), push: 0.18 * inA(u) }), camB: (u) => ({ droll: -32 * outB(u) }) },
  // 4->5 backing into the dark corner, emerging forward into the stands
  { pre: 0.16, post: 0.2, mode: 2, par: [0.34, 0, 5.0, 1.0], ease: 'io',
    camA: (u) => ({ push: -0.25 * inA(u), dpitch: -4 * inA(u) }), camB: (u) => ({ push: -0.25 * outB(u) }) },
  // 5->6 the travelling keeps panning right through the floodlight flare onto the Paris trophy
  { pre: 0.2, post: 0.22, mode: 1, par: [0.34, 2.0, 4.0, 4.0], ease: 'io',
    camA: (u) => ({ dyaw: 8 * inA(u) }), camB: (u) => ({ dyaw: -8 * outB(u), push: -0.18 * outB(u) }) },
  // 6->7 dive into the pitch reflected in the cup; the real pitch opens around the camera
  { pre: 0.42, post: 0.12, mode: 3, par: [1.0, 0.8, 0, 0], ease: 'in', portal: { layer: 'trophy', shape: 1, ellipse: [468, 1238, 132, 70], feather: 0.35 },
    camB: (u) => ({ push: -0.32 * outB(u), dfov: 8 * outB(u) }) },
  // 7->8 one whip pan in the direction of the run: A whips out, B lands from the same rotation
  { pre: 0.12, post: 0.12, mode: 4, par: [-1, 0.2, 2.0, 7.0], ease: 'io', fx: WHIP,
    camA: (u) => ({ dyaw: 18 * inA(u) }), camB: (u) => ({ dyaw: -18 * outB(u) }) },
  // 8->9 into the ball, out of the burst into the celebration
  { pre: 0.12, post: 0.14, mode: 5, par: [0.5, 0.45, 3.0, 1.0], ease: 'io',
    camA: (u) => ({ push: 0.35 * inA(u) }), camB: (u) => ({ push: -0.3 * outB(u), droll: -10 * outB(u) }) },
  // 9->10 the camera keeps travelling from Vinicius to Mbappe across the cut
  { pre: 0.12, post: 0.14, mode: 4, par: [-1, 0.1, 5.0, 2.0], ease: 'io', fx: WHIP,
    camA: (u) => ({ dyaw: 12 * inA(u) }), camB: (u) => ({ dyaw: -12 * outB(u) }) },
  // 10->11 floodlights become the tunnel lights
  { pre: 0.18, post: 0.2, mode: 1, par: [0.34, 2.2, 6.0, 1.0], ease: 'io',
    camA: (u) => ({ dpitch: 6 * inA(u), push: 0.08 * inA(u) }), camB: (u) => ({ push: -0.3 * outB(u) }) },
  // 11->12 out of the tunnel light onto the Bayern ceiling light, tilting down into the room
  { pre: 0.16, post: 0.2, mode: 1, par: [0.34, 2.0, 7.0, 3.0], ease: 'io',
    camA: (u) => ({ push: 0.35 * inA(u) }), camB: (u) => ({ dpitch: 16 * outB(u), push: -0.15 * outB(u) }) },
  // 12->13 through the screen: the goal scene keeps the forward momentum
  { pre: 0.26, post: 0.12, mode: 3, par: [1.0, 0.6, 0, 0], ease: 'in', portal: { layer: 'screen', shape: 0 },
    camB: (u) => ({ push: -0.25 * outB(u) }) },
  // 13->14 through the meshes of the net onto the score panels
  { pre: 0.2, post: 0.14, mode: 3, par: [1.0, 0.3, 0, 0], ease: 'in', portal: { layer: 'net', shape: 2 },
    camB: (u) => ({ push: -0.3 * outB(u) }) },
  // 14->15 following the finger's direction into the centre of the poster
  { pre: 0.14, post: 0.22, mode: 5, par: [0.5, 0.5, 8.0, 1.0], ease: 'io',
    camA: (u) => ({ dyaw: 10 * inA(u), push: 0.25 * inA(u) }), camB: (u) => ({ push: -0.2 * outB(u), dfov: 6 * outB(u) }) },
];
