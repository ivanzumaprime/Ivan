// Deux persos 3D (three.js) avec un écusson à la place de la tête : l'OM domine le PSG. Chaque scène = fonction pure du temps.
import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
const M = window.M, { P, lerp, clamp, E } = M, sin = Math.sin, abs = Math.abs, PI = Math.PI;
const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); document.body.appendChild(r.domElement); r.setClearColor(0, 0);
r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
const ENV = new T.PMREMGenerator(r).fromScene(new RoomEnvironment(), .03).texture;
const sp = (t, t0, z = .55, f = 2) => t < t0 ? 0 : M.spring(t - t0, { zeta: z, freq: f }), am = (t, t0, A, f = 3, z = 6) => t < t0 ? 0 : A * Math.exp(-(t - t0) * z) * sin((t - t0) * f * 6.283);
const vin = (c, o = {}) => new T.MeshPhysicalMaterial({ color: c, roughness: .42, clearcoat: .5, clearcoatRoughness: .25, ...o });
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
const LOGO = {}; const charge = async () => { for (const k of ['om', 'psg']) { const t = await new T.TextureLoader().loadAsync(window.LOGOS[k]); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; LOGO[k] = t; } };

/* ---------- perso : tête = écusson épais, corps de figurine ---------- */
function perso(k) {
  const om = k === 'om', bleu = om ? 0x1467b8 : 0x003a68, peau = om ? 0xffffff : 0xffffff, g = new T.Group(), R = {};
  const add = (p, geo, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; }, grp = (p, x, y, z) => { const o = new T.Group(); o.position.set(x, y, z); p.add(o); return o; };
  const maillot = vin(0xffffff, { roughness: .6, clearcoat: .15, map: cv(1024, 512, (c, w, h) => { if (om) { c.fillStyle = '#fbfbf9'; c.fillRect(0, 0, w, h); c.fillStyle = '#1467b8'; c.fillRect(0, h - 70, w, 26); c.fillRect(0, 70, w, 22); c.fillStyle = '#f2cf3a'; c.fillRect(0, 92, w, 16); } else { c.fillStyle = '#0a3f70'; c.fillRect(0, 0, w, h); for (const x of [w * .25, w * .75]) { c.fillStyle = '#fff'; c.fillRect(x - 92, 0, 184, h); c.fillStyle = '#e1122d'; c.fillRect(x - 66, 0, 132, h); } } }) });
  const uni = vin(om ? 0x2b97dc : 0x0a3f70, { roughness: .6, clearcoat: .15 }), sh = vin(om ? 0x1467b8 : 0x0a3f70, { roughness: .6 }), bas = vin(om ? 0xfafaf8 : 0xe1122d, { roughness: .6 }), gant = vin(0xffffff), ch = vin(om ? 0xf2cf3a : 0x15151a);
  R.hanche = grp(g, 0, .98, 0); add(R.hanche, new T.SphereGeometry(.40, 32, 24).scale(1.02, .62, .84), sh, 0, .02);
  R.buste = grp(R.hanche, 0, .08, 0); const b = add(R.buste, new T.CapsuleGeometry(.40, .36, 16, 48).rotateY(PI / 2).scale(1.06, 1, .82), maillot, 0, .42);
  R.cou = grp(R.buste, 0, .98, 0); R.tete = grp(R.cou, 0, .70, 0); add(R.cou, new T.CylinderGeometry(.14, .16, .2, 24), gant, 0, -.02);
  const ray = .76, ep = .30, prof = []; for (let i = 0; i <= 10; i++) { const a = -PI / 2 + PI * i / 10; prof.push(new T.Vector2(ray - .11 + .11 * Math.cos(a), (ep / 2 - .0) * sin(a))); }
  const bord = add(R.tete, new T.LatheGeometry([new T.Vector2(0, -ep / 2), ...prof, new T.Vector2(0, ep / 2)], 72), vin(bleu, { roughness: .3, clearcoat: .8 })); bord.rotation.x = PI / 2;
  const mf = new T.MeshPhysicalMaterial({ map: LOGO[k], roughness: .32, clearcoat: .8, clearcoatRoughness: .12 }); const f1 = add(R.tete, new T.CircleGeometry(ray - .035, 72), mf, 0, 0, ep / 2 + .006), f2 = add(R.tete, new T.CircleGeometry(ray - .035, 72), mf, 0, 0, -ep / 2 - .006); f2.rotation.y = PI; f1.castShadow = f2.castShadow = false;
  if (om) { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = PI / 2 + i * PI / 5, q = i % 2 ? .105 : .25; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, sin(a) * q); } R.etoile = add(R.tete, new T.ExtrudeGeometry(s, { depth: .07, bevelEnabled: true, bevelSize: .025, bevelThickness: .025, bevelSegments: 3 }).translate(0, 0, -.035), vin(0xe9b93a, { metalness: .75, roughness: .25 }), 0, 1.06, 0); }
  for (const [n, s] of [['G', -1], ['D', 1]]) {
    const e = R['ep' + n] = grp(R.buste, s * .45, .70, 0); add(e, new T.SphereGeometry(.185, 24, 18), uni); add(e, new T.CapsuleGeometry(.155, .24, 8, 24), uni, 0, -.2); add(e, new T.TorusGeometry(.14, .03, 10, 28).rotateX(PI / 2), vin(om ? 0xffffff : 0xe1122d), 0, -.36, 0); const c = R['co' + n] = grp(e, 0, -.44, 0); add(c, new T.CapsuleGeometry(.115, .26, 8, 20), gant, 0, -.16); add(c, new T.SphereGeometry(.17, 24, 18), gant, 0, -.42); add(c, new T.CapsuleGeometry(.06, .1, 6, 12), gant, -s * .13, -.36, .08).rotation.z = -s * .7;
    const h = R['ha' + n] = grp(R.hanche, s * .2, -.05, 0); add(h, new T.CapsuleGeometry(.195, .2, 8, 24), sh, 0, -.16); const ge = R['ge' + n] = grp(h, 0, -.44, 0); add(ge, new T.CapsuleGeometry(.135, .28, 8, 20), bas, 0, -.17); add(ge, new T.SphereGeometry(.2, 24, 16).scale(.85, .62, 1.35), ch, 0, -.40, .09);
  }
  g.R = R; g.userData.pose0 = Object.keys(R); return g;
}
/* pose : angles en radians ; bras : lev = écarté du corps, av = vers l'avant, pli = coude */
function pose(g, o) {
  const R = g.R, d = { x: 0, y: 0, z: 0, ry: 0, rz: 0, rx: 0, ec: 1, bx: 0, bz: 0, by: 0, tx: 0, ty: 0, tz: 0, bG: [.25, 0, .2, 0], bD: [.25, 0, .2, 0], jG: [0, .04, 0], jD: [0, .04, 0], hy: 0, ...o };
  g.position.set(d.x, d.y, d.z); g.rotation.set(d.rx, d.ry, d.rz); const q = 1 / Math.sqrt(d.ec); g.scale.set(q, d.ec, q); R.hanche.position.y = .98 + d.hy; R.buste.rotation.set(d.bx, d.by, d.bz); R.cou.rotation.set(d.tx, d.ty, d.tz);
  for (const [n, s, b, j] of [['G', -1, d.bG, d.jG], ['D', 1, d.bD, d.jD]]) { R['ep' + n].rotation.set(-b[1], 0, s * b[0], 'ZXY'); R['co' + n].rotation.set(-b[2], 0, s * (b[3] || 0)); R['ha' + n].rotation.set(-j[0], 0, s * j[1]); R['ge' + n].rotation.set(j[2] || 0, 0, 0); }
}
/* mélange de deux poses */
const mix = (a, b, k) => { const o = {}; for (const q of new Set([...Object.keys(a), ...Object.keys(b)])) { const u = a[q], v = b[q]; const z = Array.isArray(u || v) ? [0, 0, 0, 0] : q === 'ec' ? 1 : 0, A = u ?? z, B = v ?? z; o[q] = Array.isArray(A) ? [0, 1, 2, 3].map(i => lerp(A[i] || 0, B[i] || 0, k)) : lerp(A, B, k); } return o; };

/* ---------- stade miniature ---------- */
function stade(s) {
  s.background = new T.Color(0x0c3f78); s.fog = new T.Fog(0x0c3f78, 13, 34);
  const pel = cv(1024, 1024, (c, w, h) => { for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#3f9c45' : '#57b457'; c.fillRect(0, i * 64, w, 64); } const a = M.rng(3); for (let i = 0; i < 26000; i++) { c.fillStyle = `rgba(${a() > .5 ? '255,255,200' : '0,40,0'},.07)`; c.fillRect(a() * w, a() * h, 2, 5); } }); pel.wrapS = pel.wrapT = T.RepeatWrapping; pel.repeat.set(1, 1);
  const sol = new T.Mesh(new T.PlaneGeometry(44, 44), new T.MeshStandardMaterial({ map: pel, roughness: .95 })); sol.rotation.x = -PI / 2; sol.receiveShadow = true; s.add(sol);
  const l = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .9 }), li = new T.Mesh(new T.PlaneGeometry(44, .16), l); li.rotation.x = -PI / 2; li.position.set(0, .006, -2.2); li.receiveShadow = true; s.add(li); const an = new T.Mesh(new T.RingGeometry(3.3, 3.46, 90), l); an.rotation.x = -PI / 2; an.position.y = .006; an.receiveShadow = true; s.add(an);
  const N = 2400, im = new T.InstancedMesh(new T.CapsuleGeometry(.24, .34, 4, 10), new T.MeshStandardMaterial({ roughness: .8 }), N), a = M.rng(9), m = new T.Matrix4(), col = [0xffffff, 0x2f9fe0, 0x1467b8, 0xffffff, 0xf2cf3a, 0x0b4a8c]; im.userData.b = []; for (let i = 0; i < N; i++) { const ra = i % 20, k = Math.floor(i / 20), x = (k - 60) * .42 + (ra % 2) * .2 + (a() - .5) * .1; im.userData.b.push([x, .9 + ra * .5, -9 - ra * .55, a() * 6.28, a()]); im.setColorAt(i, new T.Color(col[Math.floor(a() * 6)])); } s.add(im); s.userData.foule = im;
  const mur = new T.Mesh(new T.BoxGeometry(60, 1.1, .3), new T.MeshStandardMaterial({ color: 0xffffff, roughness: .6 })); mur.position.set(0, .55, -8.4); s.add(mur); const mb = new T.Mesh(new T.BoxGeometry(60, .35, .32), new T.MeshStandardMaterial({ color: 0x1467b8 })); mb.position.set(0, .55, -8.39); s.add(mb);
}
const foule = (s, t, j = 0) => { const im = s.userData.foule, m = new T.Matrix4(); im.userData.b.forEach(([x, y, z, p, q], i) => { m.makeTranslation(x, y + (.05 + (.05 + .42 * q) * j) * abs(sin(t * 9 + p)), z); im.setMatrixAt(i, m); }); im.instanceMatrix.needsUpdate = true; };
function lumiere(s, x = -4, y = 9, z = 7, T_ = 6, i = 2.6) { const d = new T.DirectionalLight(0xfff4e2, i); d.position.set(x, y, z); d.castShadow = true; d.shadow.mapSize.set(2048, 2048); Object.assign(d.shadow.camera, { left: -T_, right: T_, top: T_, bottom: -T_, near: 1, far: 30 }); d.shadow.bias = -.0004; d.shadow.normalBias = .02; d.shadow.radius = 5; s.add(d, new T.HemisphereLight(0xdcecff, 0x4a7a3c, .85)); s.environment = ENV; s.environmentIntensity = .42; }
const cam = new T.PerspectiveCamera(30, 1080 / 1920, .1, 80), vise = (x, y, z, a, b, c, f = 30) => { cam.fov = f; cam.position.set(x, y, z); cam.lookAt(a, b, c); cam.updateProjectionMatrix(); };
/* touffes d'herbe et poussière à l'impact */
function impact(s, t, t0, x, z, seed, n = 26) { const k = t - t0; if (k < 0 || k > .75) return; const a = M.rng(seed); for (let i = 0; i < n; i++) { const an = a() * 6.28, v = 1.5 + 3.2 * a(), q = new T.Mesh(new T.BoxGeometry(.05, .17, .05), new T.MeshStandardMaterial({ color: a() > .4 ? 0x4fae4c : 0x7a5a34 })); q.position.set(x + Math.cos(an) * v * k, Math.max(.03, (2.5 + 3 * a()) * k - 7.5 * k * k), z + sin(an) * v * k * .7); q.rotation.set(a() * 6 + k * 12, a() * 6, k * 9); q.scale.setScalar(1 - E.inQuad(clamp(k / .75))); q.castShadow = true; q.userData.tmp = 1; s.add(q); }
  const e = E.outCubic(clamp(k / .45)), o = new T.Mesh(new T.RingGeometry(.5 + 2.1 * e, .62 + 2.5 * e, 60), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .75 * (1 - e), depthWrite: false })); o.rotation.x = -PI / 2; o.position.set(x, .02, z); o.userData.tmp = 1; s.add(o); }

const SC = {};
/* ---------- 1. l'OM continue d'humilier le PSG (2,55 → 5,13 s) ---------- */
SC.domine = { dim: [1080, 1920], init(s) { stade(s); lumiere(s); this.o = perso('om'); this.p = perso('psg'); s.add(this.o, this.p);
    const dr = this.d = new T.Group(), ba = new T.Mesh(new T.CylinderGeometry(.025, .025, 1.0, 10), vin(0xb98a4e)); ba.position.y = .5; this.tissu = new T.Mesh(new T.PlaneGeometry(.66, .44, 14, 6), new T.MeshStandardMaterial({ color: 0xffffff, side: T.DoubleSide, roughness: .8 })); this.tissu.position.set(.34, .78, 0); dr.add(ba, this.tissu); dr.traverse(m => m.castShadow = true); s.add(dr); },
  seek(t, s) { const I = 3.30, S1 = 3.86, S2 = 4.20, FI = 4.52;
    /* PSG : frime, lève la tête, se fait écraser, couché, tape le sol, drapeau blanc */
    const fr = { x: -.1, ry: -.18 + .12 * sin(t * 5), hy: .03 * abs(sin(t * 9)) - .03, bz: .05 * sin(t * 9), bG: [.75, -.25, .2, -1.75], bD: [.75, -.25, .2, -1.75], jG: [0, .16, 0], jD: [0, .16, 0], tz: .07 * sin(t * 9) };
    const reg = { ...fr, ry: 0, tx: -.55, bx: -.12, bG: [1.5, .3, .9, .3], bD: [1.5, .3, .9, .3], hy: -.05 };
    const k0 = E.outBack(1.4)(P(t, 2.96, .16)), cr = P(t, I, .09);
    const tap = t > 3.7 ? abs(sin((t - 3.7) * 15)) : 0, ja = t > 3.6 ? sin((t - 3.6) * 17) : 0;
    const q1 = am(t, 3.64, 1, 2.4, 8), q2 = am(t, S1, 1, 2.4, 8), q3 = am(t, S2, 1, 2.4, 8), qq = q1 + q2 + q3, dr_ = E.outBack(1.5)(P(t, 4.50, .2)), ag = sin((t - 4.5) * 15);
    const cou = { x: 1.42, y: .46 - .07 * abs(qq), z: -.25, rz: PI / 2, ry: .46, tx: -.46, tz: -.46 + .14 * qq + .04 * ja, bz: -.10 * qq, ec: 1 + .05 * qq, bG: [.5 + .4 * tap, .9, .5], bD: lrp([.5 + .9 * abs(qq), .7, .7], [1.35 + .22 * ag, .25, .05 + .1 * ag], dr_), jG: [.25 + .45 * ja + .5 * abs(qq), .05, .5], jD: [.2 - .45 * ja + .5 * abs(qq), .10 + .5 * abs(qq), .6] };
    let pp = mix(fr, reg, k0); if (t < I) pose(this.p, pp); else if (t < I + .13) pose(this.p, { ...reg, tx: 0, ec: lerp(1, .36, E.outCubic(cr)), jG: [.2, .5, .5], jD: [.2, .5, .5] });
    else { const k = E.outCubic(P(t, I + .13, .2)), c = { ...cou }; c.y += .5 * sin(PI * k) * (k < 1 ? 1 : 0); pose(this.p, mix({ ...reg, ec: .6, x: 0 }, c, k)); }
    /* OM : tombe du ciel à pieds joints, rebondit, retombe debout SUR le PSG, deux sauts, puis muscles */
    const air = { jG: [.9, .12, 1.3], jD: [.9, .12, 1.3], bG: [2.3, 0, .5], bD: [2.3, 0, .5] }, X = .36, Y = .80, Z = -.12;
    if (t < I) { const u = P(t, 2.86, I - 2.86); pose(this.o, { ...air, y: lerp(9, 2.65, u * u) }); this.o.visible = t > 2.86; }
    else { const fl = E.outBack(1.6)(P(t, FI, .22)), pu = fl * (.5 + .5 * sin((t - FI) * 17)), u = P(t, I, 3.64 - I), vol = t < 3.64 ? u : t < S1 ? P(t, 3.68, S1 - 3.68) : t < S2 ? P(t, S1 + .05, S2 - S1 - .05) : 1, hh = t < 3.64 ? 1.5 * 4 * u * (1 - u) * .72 : (t < S1 ? .42 : .62) * 4 * vol * (1 - vol), en = t < 3.64 ? 1 - .5 * u : sin(PI * vol), y = (t < 3.64 ? lerp(1.0, Y, u) : Y) + hh - .07 * abs(qq), l = 1 - .13 * abs(qq) - .05 * (t > I && t < I + .1 ? 1 : 0);
      const st = { bG: [.72, -.2, .2, -1.75], bD: [.72, -.2, .2, -1.75], jG: [0, .12, 0], jD: [0, .12, 0], tx: .16, tz: .05 * sin(t * 7), bx: .05 }, sa = { ...air, jG: [.75, .10, 1.15], jD: [.75, .10, 1.15], tx: .2 }, mus = { jG: [0, .14, 0], jD: [0, .14, 0], bx: -.05, tx: .02, tz: .09 * sin((t - FI) * 9), ry: .14 * sin((t - FI) * 4), bG: [1.62, 0, 0, 1.95 + .22 * pu], bD: [1.62, 0, 0, 1.95 + .22 * pu] };
      pose(this.o, { ...mix(mix(st, sa, clamp(en)), mus, fl), ec: l, x: lerp(0, X, t < 3.64 ? u : 1), y, z: lerp(0, Z, t < 3.64 ? u : 1) }); this.o.visible = true; }
    const d = this.d, kd = E.outBack(1.8)(P(t, 4.50, .2)); d.visible = t > 4.50; d.scale.setScalar(Math.max(.01, kd) * 1.0); { const h = new T.Vector3(0, -.42, 0), R = this.p.R; this.p.updateMatrixWorld(true); R.coD.localToWorld(h); d.position.copy(h); d.position.y -= .12; d.position.z += .05; } d.rotation.set(0, PI, -.1 - .25 * ag); const a = this.tissu.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, .08 * sin(a.getX(i) * 9 + t * 22)); a.needsUpdate = true; this.tissu.geometry.computeVertexNormals();
    impact(s, t, I, 0, .1, 5, 34); impact(s, t, 3.64, .2, .6, 8, 16); impact(s, t, S1, .1, .6, 9, 20); impact(s, t, S2, .1, .6, 12, 20); foule(s, t, P(t, I, .25));
    const z = E.inOutCubic(P(t, 3.25, .55)), q = E.inOutCubic(P(t, 4.44, .6)), sh = Math.exp(-abs(t - I) * 9) * (t > I ? 1 : 0) + .6 * Math.exp(-abs(t - S1) * 11) * (t > S1 ? 1 : 0) + .5 * Math.exp(-abs(t - S2) * 11) * (t > S2 ? 1 : 0);
    vise(.5 * sin(t * .9) + .16 * sh * sin(t * 120) - .1 * q, lerp(2.0, 2.3, z) + .14 * sh * sin(t * 97), lerp(11.2, 12.9, z) - .55 * q, lerp(-.05, -.08, z), lerp(2.28, 2.62, z) - .10 * q + .05 * sh * sin(t * 83), 0, 30); } };

/* ---------- 2. une différence de niveau (8,45 → 10,37 s) ---------- */
SC.niveau = { dim: [1080, 1920], init(s) { stade(s); lumiere(s, -4, 12, 8, 8); this.o = perso('om'); this.p = perso('psg'); s.add(this.o, this.p); const col = (c, c2) => { const g = new T.Group(), a = new T.Mesh(new T.CylinderGeometry(.92, .92, 8, 56), vin(c, { roughness: .5 })); a.position.y = -4.1; const b = new T.Mesh(new T.CylinderGeometry(1.02, 1.02, .22, 56), vin(c2)); b.position.y = -.11; g.add(a, b); g.traverse(m => m.castShadow = m.receiveShadow = true); s.add(g); return g; }; this.a = col(0x1467b8, 0xffffff); this.b = col(0x8f1024, 0x0a3f70); },
  seek(t, s) { const k = sp(t, 8.84, .62, 1.15), b = E.inOutCubic(P(t, 8.84, .7)), yo = lerp(.9, 2.35, k), yp = lerp(.9, .16, b), v = E.outBack(1.5)(P(t, 9.62, .25)); this.a.position.set(-1.12, yo, 0); this.b.position.set(1.12, yp, 0); const sa = t > 9.6 ? abs(sin((t - 9.6) * 8.5)) * .34 : 0;
    const n = { ry: .25, bG: [.72, -.2, .2, -1.75], bD: [.72, -.2, .2, -1.75], jG: [0, .12, 0], jD: [0, .12, 0], tz: .05 * sin(t * 7) }, w = { ry: .1, bG: [2.75, 0, .1, .1 + .1 * sin(t * 17)], bD: [2.75, 0, .1, .1 - .1 * sin(t * 17)], jG: [.25 * sa * 3, .15, .5 * sa * 3], jD: [.25 * sa * 3, .15, .5 * sa * 3] };
    pose(this.o, { ...mix(n, w, v), x: -1.12, y: yo + sa }); const q = E.inOutCubic(P(t, 9.0, .4)), e = E.outCubic(P(t, 9.7, .3));
    pose(this.p, { ...mix({ ry: -.25, bG: [.72, -.2, .2, -1.75], bD: [.72, -.2, .2, -1.75], jG: [0, .12, 0], jD: [0, .12, 0] }, { ry: -.42, tx: lerp(-.62, .42, e), tz: .25 * (1 - e), bx: lerp(-.1, .25, e), hy: -.03, bG: [.14, .1, .1], bD: [.14, .1, .1], jG: [0, .05, 0], jD: [0, .05, 0] }, q), x: 1.12, y: yp }); foule(s, t, P(t, 9.5, .3));
    const c = E.inOutCubic(P(t, 8.8, .8)); vise(lerp(-.3, .35, P(t, 8.4, 2)), lerp(2.6, 2.4, c), lerp(13.2, 15, c), 0, lerp(2.35, 2.55, c), 0, 30); } };

/* ---------- 3. « Quand tu passes par l'OM, tu joues » (10,83 → 12,13 s) : jongles puis volée vers la caméra ---------- */
const ballon = () => { const tb = cv(1024, 512, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#16181d'; for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const x = (i + (j % 2) / 2) * w / 5 + 50, y = h * (.2 + j * .3); c.beginPath(); for (let a = 0; a < 5; a++) c.lineTo(x + 44 * Math.cos(a * 1.257) / Math.max(.5, sin(y / h * PI)), y + 44 * sin(a * 1.257)); c.fill(); } }); const b = new T.Mesh(new T.SphereGeometry(.27, 48, 32), vin(0xffffff, { map: tb })); b.castShadow = true; return b; };
SC.joue = { dim: [1080, 1920], init(s) { stade(s); lumiere(s); this.o = perso('om'); this.b = ballon(); s.add(this.o, this.b); },
  seek(t, s) { const T0 = 10.74, per = .30, V = T0 + 3 * per, u = (t - T0) / per, n = Math.min(2, Math.max(0, Math.floor(u))), f = clamp(u - n), h = 1.15 * 4 * f * (1 - f), sx = n % 2 ? 1 : -1, c0 = .2 * sx;
    /* V = volée (≈ « joues ») : le ballon part vers nous et remplit l'écran */
    const v = clamp((t - V) / .44), x = t < V ? lerp(c0, n === 2 ? .2 : -c0, f) : lerp(.2, .19, v), y = t < V ? .80 + h : lerp(.80, 1.93, E.outCubic(v)), z = t < V ? .62 : lerp(.62, 11.12, E.inQuad(v)); this.b.position.set(x, y, z); this.b.rotation.set(t * 11, t * 4, 0);
    const pied = (i, q) => { const d = abs(t - (T0 + i * per)); return q === i % 2 ? Math.max(0, 1 - d / .13) : 0; }, g = Math.max(pied(0, 0), pied(2, 0)), d = Math.max(pied(1, 1)), vo = t > V - .12 ? (t < V ? E.inQuad((t - V + .12) / .12) : 1 - E.inOutCubic(P(t, V + .1, .3))) : 0, ar = t > V - .22 && t < V ? sin(PI * P(t, V - .22, .22)) : 0;
    pose(this.o, { ry: -.12 * vo, hy: -.03 + .05 * Math.max(g, d), y: .22 * sin(PI * P(t, V - .08, .3)), tz: .06 * sin(t * 9), tx: .14 - .2 * vo, bx: -.16 * vo + .05, bG: [.9 + .5 * vo, .2, .5], bD: [.9 + .5 * vo, .2 - .5 * vo, .5], jG: [1.05 * g, .08, .35 * g + .06], jD: [1.05 * d + 1.55 * vo - .7 * ar, .08, .35 * d + .06 + .9 * ar] }); foule(s, t, .5); impact(s, t, V, .2, .5, 21, 16);
    const z_ = E.outCubic(P(t, 10.8, .8)); vise(lerp(1.5, .2, z_), lerp(1.3, 1.9, z_), lerp(10.2, 11.6, z_), 0, 2.15, 0, 30); } };

/* ---------- 4. « quand tu passes par Paris, tu regardes » (12,9 → 13,67 s) : sur le banc, il suit le ballon de la tête ---------- */
SC.regarde = { dim: [1080, 1920], init(s) { stade(s); lumiere(s); this.p = perso('psg'); this.b = ballon(); s.add(this.p, this.b); const g = new T.Group(), ad = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; }, al = new T.MeshStandardMaterial({ color: 0xe8edf0, roughness: .35, metalness: .4 }), bl = vin(0x0a3f70);
    ad(new T.BoxGeometry(4.2, .12, .8), bl, 0, .78, 0); ad(new T.BoxGeometry(4.2, .7, .1), bl, 0, 1.35, -.42); for (const x of [-1.8, 0, 1.8]) ad(new T.BoxGeometry(.1, .78, .7), al, x, .39, 0); for (const x of [-2.15, 2.15]) { ad(new T.BoxGeometry(.1, 4.4, .1), al, x, 2.2, -.9); ad(new T.BoxGeometry(.1, .1, 1.9), al, x, 4.38, 0); } const vi = new T.MeshPhysicalMaterial({ color: 0xbfe4ff, transparent: true, opacity: .28, roughness: .05, clearcoat: 1 }); const d = ad(new T.BoxGeometry(4.3, 4.2, .05), vi, 0, 2.2, -.92); d.castShadow = false; const e = ad(new T.BoxGeometry(4.4, .06, 2), vi, 0, 4.42, .05); e.castShadow = false; ad(new T.BoxGeometry(4.4, .3, .08), bl, 0, 4.38, 1.02); s.add(g); },
  seek(t, s) { const k = P(t, 12.86, .78), x = lerp(-2.6, 2.6, k); this.b.position.set(x, .27 + .55 * abs(sin(k * PI * 2.5)) * (1 - .4 * k), 2.6); this.b.rotation.set(0, 0, -t * 10); const ty = lerp(-.55, .55, E.inOutCubic(clamp(k * 1.15 - .05))), so = am(t, 13.2, .10, 1, 3);
    pose(this.p, { hy: -.10 + so * .3, z: .12, tx: .20 + so, ty, tz: -.10 * ty, bx: .26, by: ty * .25, bG: [.10, .95, 1.55], bD: [.10, .95, 1.55], jG: [1.45, .16, 1.42 + .12 * sin(t * 9)], jD: [1.45, .16, 1.42 - .12 * sin(t * 9)] }); foule(s, t, .3);
    const z = E.outCubic(P(t, 12.86, .8)); vise(lerp(-.7, .3, z), 2.2, lerp(11.6, 10.2, z), 0, lerp(2.05, 2.0, z), 0, 30); } };
const lrp = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

let cur, scene; window.scene3 = async n => { await charge(); cur = SC[n]; scene = new T.Scene(); cur.init(scene); };
window.rendre3 = (t, dpr = 1) => { const [w, h] = cur.dim; r.setPixelRatio(dpr); r.setSize(w, h); cam.aspect = 1080 / 1920; if (cur.raw !== undefined) { cam.setViewOffset(1080, 1920, 0, cur.raw, w, h); } cur.seek(t, scene); r.render(scene, cam); const d = r.domElement.toDataURL('image/webp', .94); for (const c of [...scene.children]) if (c.userData.tmp) { scene.remove(c); c.geometry.dispose(); c.material.dispose(); } return d; };
