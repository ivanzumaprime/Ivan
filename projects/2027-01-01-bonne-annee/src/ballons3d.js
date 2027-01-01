// Ballons aluminium en 3D (three.js) : 2026 → 2027, 18, 15 → 16, 999 → 1000, étoiles. Chaque scène = fonction pure du temps ; sortie RGBA.
// Coordonnées des scènes en px d'image (1080×1920), y vers le bas ; z vers la caméra.
import * as T from 'three';
const M = window.M, { P, lerp, clamp, E, kf } = M, D = 2600;
const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setClearColor(0, 0); document.body.appendChild(r.domElement);
r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
const cam = new T.PerspectiveCamera(2 * Math.atan(960 / D) * 180 / Math.PI, 1080 / 1920, 50, 9000); cam.position.set(0, 0, D);
const pos = (o, x, y, z = 0) => o.position.set(x - 540, 960 - y, z);

/* ---------- reflets : une pièce simple (plafonnier, fenêtre, silhouette sombre devant, sol) ---------- */
function envir(o) {
  const s = new T.Scene(), b = (g, c, k, p, rot) => { const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide, toneMapped: false })); m.position.set(...p); if (rot) m.rotation.set(...rot); s.add(m); return m; };
  const box = (w, h, d) => new T.BoxGeometry(w, h, d), pl = (w, h) => new T.PlaneGeometry(w, h);
  b(box(20, 12, 20), o.mur, o.km, [0, 0, 0]);
  b(pl(20, 20), o.sol, o.ks, [0, -5.9, 0], [-Math.PI / 2, 0, 0]);
  b(pl(9, 5), '#fff6e6', o.plaf, [0, 5.8, 4], [Math.PI / 2, 0, 0]);
  b(pl(3.2, 7.5), '#ffffff', o.fen, [-9.6, 1.2, 3], [0, Math.PI / 2, 0]);
  b(pl(1.1, 7), '#ffffff', o.fen * 1.3, [8.8, 1, 5.5], [0, -Math.PI / 2.6, 0]);
  b(pl(7, .5), '#ffffff', o.fen * 1.4, [0, 3.1, 9.7]);
  b(pl(5.5, 5.2), o.silh, 1, [0, -2.2, 8.6]);
  b(pl(20, 2.2), o.bas, o.kb, [0, -4.0, 9.8]);
  return new T.PMREMGenerator(r).fromScene(s, .008).texture;
}
const ENV = envir({ mur: '#cdbfc9', km: .62, sol: '#6b5236', ks: .32, plaf: 8, fen: 3.6, silh: '#0a0a0d', bas: '#2f2016', kb: .5 });

/* ---------- maillages ---------- */
const f32 = s => new Float32Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer), u32 = s => new Uint32Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);
const GEO = {}; for (const k in window.BALLONS) { const b = window.BALLONS[k], g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(f32(b.p), 3)); g.setAttribute('normal', new T.BufferAttribute(f32(b.n), 3)); g.setIndex(new T.BufferAttribute(u32(b.i), 1)); GEO[k] = g; }
const COL = { or: [1.0, .63, .17], rouge: [.86, .035, .05], bleu: [.03, .16, .78], argent: [.9, .9, .94], noir: [.06, .06, .075] };
const mat = (c, ro = .13) => new T.MeshPhysicalMaterial({ color: new T.Color(...COL[c]), metalness: 1, roughness: ro, envMap: ENV, envMapIntensity: 1.25, clearcoat: .35, clearcoatRoughness: .05 });
const MAT = Object.fromEntries(Object.keys(COL).map(k => [k, mat(k)]));
function ballon(c, h, col = 'or') { const g = new T.Group(), m = new T.Mesh(GEO[c], MAT[col]); m.scale.setScalar(h); g.add(m); g.userData.h = h; return g; }
/* ficelle : tube fin qui pend et ondule */
const FIC = new T.MeshPhysicalMaterial({ color: 0xf3ead9, metalness: .1, roughness: .5, envMap: ENV });
function ficelle(sc, g, t, seed, L = 900) { const b = new T.Vector3(0, -g.userData.h * .49, 0).applyMatrix4(g.matrixWorld), pts = []; for (let i = 0; i <= 26; i++) { const k = i / 26; pts.push(new T.Vector3(b.x + Math.sin(k * 5.2 + seed + t * 1.1) * 13 * k + Math.sin(k * 21 + seed * 3) * 4 * k, b.y - k * L, b.z)); } const m = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 60, 1.5, 5), FIC); sc.add(m); return m; }
/* flottement léger, propre à chaque ballon */
const flotte = (g, t, s, a = 1) => { g.rotation.set(.05 * Math.sin(t * 1.3 + s) * a, .16 * Math.sin(t * 1.05 + s * 2.1) * a, .035 * Math.sin(t * 1.5 + s * 1.7) * a); return [5 * Math.sin(t * 1.2 + s * 3) * a, 7 * Math.sin(t * 1.45 + s) * a]; };

const SC = {};
/* ---------- test d'un groupe de chiffres immobiles ---------- */
SC.test = { vue: [0, 0, 1080, 1920], init(s, q) { this.g = (q.txt || '2027').split('').map((c, i) => { const b = ballon(c, q.h || 360, q.col || 'or'); pos(b, q.x[i], q.y[i], 0); s.add(b); return b; }); }, seek(t, s) { this.g.forEach((b, i) => { flotte(b, t, i * 1.3); b.updateMatrixWorld(true); ficelle(s, b, t, i); }); } };

/* ---------- éclats d'un ballon qui éclate ---------- */
const MAT2 = Object.fromEntries(Object.keys(MAT).map(k => { const m = MAT[k].clone(); m.side = T.DoubleSide; return [k, m]; }));
function eclats(sc, x, y, t, t0, h, col = 'or', seed = 5, n = 16) {
  const k = t - t0; if (k < 0 || k > .55) return; const R = M.rng(seed);
  for (let i = 0; i < n; i++) { const a = R() * 6.283, v = (.5 + R()) * h * 2.3, sz = h * (.05 + .09 * R()), g = new T.BufferGeometry(), c = (R() - .5) * .9;
    g.setAttribute('position', new T.Float32BufferAttribute([-.5, -.3, 0, .5, -.45 * R(), .2, .35 * R(), .5, c * .5, -.6, .35 * R(), .25], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
    const m = new T.Mesh(g, MAT2[col]); m.scale.setScalar(sz * (1 - E.inQuad(clamp((k - .3) / .25)))); pos(m, x + Math.cos(a) * v * (1 - Math.exp(-k * 7)) / 2.6, y + Math.sin(a) * v * (1 - Math.exp(-k * 7)) / 2.6 + 1500 * k * k, (R() - .3) * 120 * k); m.rotation.set(R() * 6 + k * 22 * (R() - .5), R() * 6 + k * 26 * (R() - .5), R() * 6); sc.add(m); } }
const amorti = (t, t0, A, f = 2.2, z = 3.2) => t < t0 ? 0 : A * Math.exp(-(t - t0) * z) * Math.sin((t - t0) * f * 6.283);
const ressort = (t, t0, z = .5, f = 1.9) => M.spring(t - t0, { zeta: z, freq: f });

/* ---------- pages de calendrier ---------- */
const MOIS = ['JANVIER', 'FÉVRIER', 'MARS', 'AVRIL', 'MAI', 'JUIN', 'JUILLET', 'AOÛT', 'SEPTEMBRE', 'OCTOBRE', 'NOVEMBRE', 'DÉCEMBRE'], J1 = [3, 6, 6, 2, 4, 0, 2, 5, 1, 3, 6, 1], NJ = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function texPage(i) { const c = document.createElement('canvas'); c.width = 560; c.height = 700; const g = c.getContext('2d'); g.fillStyle = '#fbf8f2'; g.fillRect(0, 0, 560, 700); g.fillStyle = '#d81f2a'; g.fillRect(0, 0, 560, 176);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; let f = 128; do { g.font = `${f}px Anton`; f -= 4; } while (g.measureText(MOIS[i]).width > 480); g.fillText(MOIS[i], 280, 96);
  g.font = '900 44px Montserrat'; for (let d = 0; d < NJ[i]; d++) { const k = d + J1[i]; g.fillStyle = k % 7 > 4 ? '#d81f2a' : '#2b2b33'; g.fillText(d + 1, 52 + (k % 7) * 76, 240 + Math.floor(k / 7) * 82); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
function page(i) { const g = new T.PlaneGeometry(290, 363, 10, 12), m = new T.Mesh(g, new T.MeshStandardMaterial({ map: texPage(i), roughness: .85, side: T.FrontSide })), b = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0xf6f2ea, roughness: .9, side: T.BackSide })), o = new T.Group(); o.add(m, b); o.userData.base = g.attributes.position.array.slice(); o.userData.g = g; return o; }
function plie(o, a, b) { const g = o.userData.g, B = o.userData.base, p = g.attributes.position.array; for (let i = 0; i < p.length; i += 3) { const u = B[i] / 145, v = B[i + 1] / 181; p[i + 2] = 40 * (a * (u * u - .4) + b * (u + v) * (u + v) * .4 + .25 * Math.sin(3 * v + a * 4)); } g.attributes.position.needsUpdate = true; g.computeVertexNormals(); }
const lum = s => { const d = new T.DirectionalLight(0xffffff, 2.1); d.position.set(-400, 900, 1400); s.add(d, new T.AmbientLight(0xffffff, 1.25)); };

/* ---------- 1. ouverture : 2026, le 6 éclate, le 7 monte ; puis l'année défile (12 pages) ---------- */
const TH = [200, -20, 165, 15, 222, -42, 180, 3, 150, 28, 212, -30].map(d => d * Math.PI / 180);
SC.ouverture = { vue: [0, 150, 1080, 1500], sub: 7,
  init(s) { lum(s); this.X = [150, 322, 672, 840, 836]; this.Y = [592, 430, 430, 592, 592]; this.g = ['2', '0', '2', '6', '7'].map(c => { const b = ballon(c, 300); s.add(b); return b; }); this.p = MOIS.map((_, i) => { const o = page(i); s.add(o); return o; }); },
  seek(t, s, q, dev) { const PO = 1.56, VE = 2.72;
    this.g.forEach((b, i) => { const [fx, fy] = flotte(b, t, i * 1.4); let x = this.X[i] + fx, y = this.Y[i] + fy, z = -40 + i * 6, v = i === 3 ? (t < PO) : i === 4 ? t > PO + .06 : true;
      b.scale.setScalar(1); if (i === 3) b.scale.setScalar(1 + .17 * E.inQuad(P(t, PO - .13, .13)));
      if (i < 3) { const d = [.25, .5, 1][i]; x -= amorti(t, PO, 46 * d, 2.1, 3.6); b.rotation.z += amorti(t, PO, .17 * d, 2.1, 3.4); y -= amorti(t, PO + .03, 20 * d, 2.4, 3.6); }
      if (i === 4) { const k = ressort(t, PO + .06, .46, 1.75); y += 760 * (1 - k); x += 50 * (1 - k); b.rotation.z += -.5 * (1 - k); b.rotation.y += 1.1 * (1 - k); }
      const w = clamp((t - VE - .07 * Math.abs(i - 1.8)) / 1.0); if (w > 0) { const e = w * w * (1.4 - .4 * w), c = i < 2 ? -1 : 1; x += c * 760 * e; y -= 420 * e * (i % 2 ? .6 : 1.1); z += 260 * e; b.rotation.z -= c * 1.1 * e; b.rotation.y += c * 1.3 * e; }
      pos(b, x, y, z); b.visible = v && w < 1 && !dev; b.updateMatrixWorld(true); if (b.visible) ficelle(s, b, t, i * 1.7); });
    if (!dev) eclats(s, this.X[3], this.Y[3], t, PO, 300);
    this.p.forEach((o, i) => { const u = (t - 2.62 - i * .088) / .72; if (u < 0 || u > 1) { o.visible = false; return; } const a = TH[i], R = lerp(60, 760, Math.pow(u, .8)), z = lerp(-900, 1500, Math.pow(u, 2.1)); o.visible = dev ? z > 0 : z <= 0; pos(o, 540 + Math.cos(a) * R, 690 + Math.sin(a) * R * .95, z); const h = i * 1.9, qq = u * u; o.rotation.set(.25 * Math.sin(h) + qq * 2.0 * Math.cos(h), .35 * Math.cos(h * 1.3) + qq * 1.8 * Math.sin(h * 1.7), (i % 2 ? .22 : -.22) + qq * 1.3 * Math.sin(h * 2.3)); plie(o, .8 * Math.sin(h + u * 7), .7 * Math.cos(h * 1.4 + u * 6)); }); } };

/* ---------- 2. 18 ans ---------- */
SC.dixhuit = { vue: [0, 250, 1080, 1400], init(s) { this.g = ['1', '8'].map(c => { const b = ballon(c, 330); s.add(b); return b; }); },
  seek(t, s) { this.g.forEach((b, i) => { const t0 = 13.70 + i * .13, k = ressort(t, t0, .66, 1.75), [fx, fy] = flotte(b, t, i * 2.2 + 1); b.visible = t > t0; b.rotation.y += (i ? -.9 : .9) * (1 - k); b.rotation.z += (i ? .4 : -.4) * (1 - k) + (i ? .06 : -.06); pos(b, [200, 803][i] + fx, [588, 578][i] + fy + 820 * (1 - k), -30); b.updateMatrixWorld(true); if (b.visible) ficelle(s, b, t, i * 2.4 + .6); }); } };

/* ---------- 3. fin : 2027 ---------- */
SC.fin = { vue: [0, 250, 1080, 1400], init(s) { this.g = ['2', '0', '2', '7'].map(c => { const b = ballon(c, 272); s.add(b); return b; }); },
  seek(t, s) { const X = [166, 322, 652, 814], Y = [655, 508, 508, 655]; this.g.forEach((b, i) => { const t0 = 88.20 + [.10, 0, .05, .16][i], k = ressort(t, t0, .66, 1.9), [fx, fy] = flotte(b, t, i * 1.4); b.visible = t > t0; b.rotation.y += (i < 2 ? .9 : -.9) * (1 - k); b.rotation.z += (i < 2 ? -.3 : .3) * (1 - k); pos(b, X[i] + fx, Y[i] + fy + 760 * (1 - k), -40 + i * 6); b.updateMatrixWorld(true); if (b.visible) ficelle(s, b, t, i * 1.7); }); } };

/* ---------- 4. Real : 15 → 16 (insert, coordonnées finales) ---------- */
SC.seize = { vue: [0, 0, 1080, 760], init(s) { this.g = ['1', '5', '6'].map(c => { const b = ballon(c, 400); s.add(b); return b; }); },
  seek(t, s) { const PO = 66.06, X = [170, 900, 900]; this.g.forEach((b, i) => { const [fx, fy] = flotte(b, t, i * 2 + .5); let y = 350 + fy, x = X[i] + fx, k = ressort(t, 64.72 + i * .1, .55, 1.9); if (i < 2) { y -= 760 * (1 - k); b.rotation.z += (i ? .4 : -.4) * (1 - k); } b.visible = i === 0 ? t > 64.7 : i === 1 ? t > 64.8 && t < PO : t > PO + .03; b.scale.setScalar(1);
      if (i === 1) b.scale.setScalar(1 + .17 * E.inQuad(P(t, PO - .13, .13))); if (i === 0) { x -= amorti(t, PO, 24, 2.1, 3.4); b.rotation.z += amorti(t, PO, .14, 2.1, 3.2); }
      if (i === 2) { const q = ressort(t, PO + .03, .42, 2.3); b.scale.setScalar(Math.max(.001, lerp(.25, 1, q))); b.rotation.y += 1.2 * (1 - q); }
      pos(b, x, y, 0); }); eclats(s, X[1], 350, t, PO, 400, 'or', 9, 18); } };

/* ---------- 5. Ronaldo : 999 → 1000 (insert) ---------- */
SC.mille = { vue: [0, 1180, 1080, 740], init(s) { this.a = [0, 1, 2].map(() => { const b = ballon('9', 330); s.add(b); return b; }); this.b = ['1', '0', '0', '0'].map(c => { const b = ballon(c, 330); s.add(b); return b; }); },
  seek(t, s) { const Y = 1505; this.a.forEach((b, i) => { const po = 68.18 + i * .055, [fx, fy] = flotte(b, t, i * 1.9), k = ressort(t, 67.42 + i * .07, .6, 2.1); b.visible = t > 67.42 + i * .07 && t < po; b.scale.setScalar(1 + .15 * E.inQuad(P(t, po - .1, .1))); pos(b, 270 + i * 270 + fx, Y + fy + 620 * (1 - k), 0); eclats(s, 270 + i * 270, Y, t, po, 330, 'or', 21 + i * 4, 13); });
    this.b.forEach((b, i) => { const t0 = 68.22 + i * .055, q = ressort(t, t0, .45, 2.3), [fx, fy] = flotte(b, t, i * 1.6 + 2, .8); b.visible = t > t0; b.scale.setScalar(Math.max(.001, lerp(.3, 1, q))); b.rotation.y += 1.1 * (1 - q); pos(b, [128, 352, 612, 872][i] + fx, Y + fy + 190 * (1 - q), i * 4); }); } };

/* ---------- 6. Espagne : la deuxième étoile ---------- */
SC.etoiles = { vue: [0, 0, 1080, 1920], sub: 3, init(s) { this.g = [0, 1].map(() => { const b = ballon('etoile', 345); s.add(b); return b; }); },
  seek(t, s) { const Y = 1492, LA = 31.98; this.g.forEach((b, i) => { const [fx, fy] = flotte(b, t, i * 2.3); let x = [350, 730][i] + fx, y = Y + fy; b.scale.set(1, 1, 1);
      if (i === 0) { const k = ressort(t, 31.02, .6, 2); b.visible = t > 31.0; y += 620 * (1 - k); x -= amorti(t, LA, 40, 2.2, 3.4); b.rotation.z += amorti(t, LA, .2, 2.2, 3.2); }
      else { const u = P(t, 31.32, LA - 31.32), e = u * u; b.visible = t > 31.3; if (t < LA) { y = lerp(-260, Y, e); x = lerp(880, 712, u); b.rotation.z += -.9 * (1 - u); b.rotation.y += 2.6 * (1 - u); } else { y -= Math.abs(amorti(t, LA, 105, 1.25, 3.6)); x += amorti(t, LA, 26, 2, 3.4); b.rotation.z += amorti(t, LA, -.2, 2.1, 3.2); const z = 1 - .13 * Math.exp(-(t - LA) * 16); b.scale.set(1 / z, z, 1); } }
      pos(b, x, y, 30 + i * 10); }); } };

let cur = null, scene = null; const cv2 = document.createElement('canvas'), c2 = cv2.getContext('2d');
window.scene3 = async (nom, q = {}) => { await Promise.all(['60px Anton', '900 40px Montserrat'].map(f => document.fonts.load(f, 'JANVIERÉÛ123'))); cur = SC[nom]; scene = new T.Scene(); scene.environment = ENV; scene.environmentIntensity = .35; cur.init(scene, q); cur.q = q; };
/* dev = calque devant Ivan ; sub = nombre de sous-images pour le flou de mouvement */
window.rendre3 = (t, dpr = 1, dev = 0) => { const [x, y, w, h] = cur.vue, n = cur.q.sub || cur.sub || 1; r.setPixelRatio(dpr); r.setSize(w, h); cam.setViewOffset(1080, 1920, x, y, w, h); cv2.width = w * dpr; cv2.height = h * dpr; c2.globalCompositeOperation = 'lighter'; c2.globalAlpha = 1 / n;
  for (let k = 0; k < n; k++) { const av = new Set(scene.children); cur.seek(t + (n > 1 ? (k / (n - 1) - .5) / 78 : 0), scene, cur.q, dev); r.render(scene, cam); c2.drawImage(r.domElement, 0, 0); for (const c of [...scene.children]) if (!av.has(c)) { scene.remove(c); c.geometry?.dispose(); } }
  return cv2.toDataURL('image/webp', .93); };
