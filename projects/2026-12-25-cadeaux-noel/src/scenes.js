// Scènes 3D (three.js) de « Mes cadeaux de Noël » : A = pile de cadeaux au pied du sapin, B = deux cadeaux qui disparaissent
import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
const M = window.M, { P, lerp, clamp, E } = M, W = 1080, H = 1920;
const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); document.body.appendChild(r.domElement);
r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.NeutralToneMapping;
const BG = 0x17307a, sc = new T.Scene(); sc.background = new T.Color(BG); sc.fog = new T.Fog(BG, 19, 40);
sc.environment = new T.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = 0.5;
const cam = new T.PerspectiveCamera(32, W / H, 0.1, 80);
const key = new T.DirectionalLight(0xffedd2, 3.0); key.position.set(-6, 12, 9); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -8, right: 8, top: 10, bottom: -6 }); key.shadow.radius = 6; key.shadow.bias = -0.0004; sc.add(key);
const rim = new T.DirectionalLight(0x8fb4ff, 1.4); rim.position.set(6, 5, -6); sc.add(rim);
const floor = new T.Mesh(new T.PlaneGeometry(120, 120), new T.MeshStandardMaterial({ color: 0x1d3a92, roughness: 0.95, envMapIntensity: 0.4 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
const tex = (bg, fg, kind) => { const cv = document.createElement('canvas'); cv.width = cv.height = 512; const c = cv.getContext('2d'); c.fillStyle = bg; c.fillRect(0, 0, 512, 512); c.fillStyle = c.strokeStyle = fg;
  if (kind === 'pois') for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.beginPath(); c.arc(x * 128 + (y % 2 ? 96 : 32), y * 128 + 64, 16, 0, 7); c.fill(); }
  if (kind === 'raies') for (let x = 0; x < 8; x++) c.fillRect(x * 64 + 18, 0, 26, 512);
  if (kind === 'sapin') for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { const X = x * 170 + (y % 2 ? 130 : 45), Y = y * 170 + 30; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(X, Y + k * 24); c.lineTo(X + 22 + k * 9, Y + 40 + k * 24); c.lineTo(X - 22 - k * 9, Y + 40 + k * 24); c.fill(); } }
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
const mesh = (g, m, p, par) => { const o = new T.Mesh(g, m); o.position.set(...p); o.castShadow = o.receiveShadow = true; par.add(o); return o; };
function strip(pts, w, side) { const pos = [], idx = []; pts.forEach((p, i) => { const k = w * (0.45 + 0.55 * Math.sin(Math.PI * i / (pts.length - 1))); pos.push(p.x - side.x * k, p.y - side.y * k, p.z - side.z * k, p.x + side.x * k, p.y + side.y * k, p.z + side.z * k); if (i) { const a = i * 2 - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
function gift(w, h, d, bg, fg, kind, rib, bs = 1) {
  const g = new T.Group(), mp = new T.MeshPhysicalMaterial({ map: tex(bg, fg, kind), roughness: 0.42, clearcoat: 0.35 }), mr = new T.MeshPhysicalMaterial({ color: rib, roughness: 0.32, metalness: 0.15, clearcoat: 0.5, side: T.DoubleSide });
  const lh = Math.min(0.45, h * 0.28), rw = 0.36 * Math.min(1, w / 1.8);
  mesh(new RoundedBoxGeometry(w, h - lh, d, 3, 0.04), mp, [0, (h - lh) / 2, 0], g); mesh(new RoundedBoxGeometry(w + .14, lh, d + .14, 3, 0.05), mp, [0, h - lh / 2, 0], g);
  for (const [e, y, k] of [[0.03, (h - lh) / 2, h - lh], [0.17, h - lh / 2, lh + .03]]) { mesh(new RoundedBoxGeometry(rw, k, d + e, 2, .01), mr, [0, y, 0], g); mesh(new RoundedBoxGeometry(w + e, k, rw, 2, .01), mr, [0, y, 0], g); }
  const b = new T.Group(); b.position.y = h; b.scale.setScalar(bs); g.add(b);
  for (const [n, len, hi, off] of [[4, 0.85, 0.55, 0.4], [4, 0.6, 0.85, 1.18]]) for (let i = 0; i < n; i++) { const pts = []; for (let k = 0; k <= 36; k++) { const a = k / 36 * Math.PI * 2, rr = Math.sin(a / 2); pts.push(new T.Vector3(len * rr * rr, hi * .275 * (1 - Math.cos(a)) + .42 * hi * Math.sin(a) * rr, 0)); } mesh(strip(pts, 0.17, new T.Vector3(0, 0, 1)), mr, [0, .02, 0], b).rotation.y = off + i * Math.PI * 2 / n; }
  mesh(new T.SphereGeometry(.16, 24, 18), mr, [0, .16, 0], b); g.userData.bow = b; sc.add(g); return g;
}
const sp = document.createElement('canvas'); sp.width = sp.height = 128; { const q = sp.getContext('2d'), g = q.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.45, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = g; q.fillRect(0, 0, 128, 128); }
const st = new T.CanvasTexture(sp), rnd = M.rng(33), spr = (op, col = 0xffffff) => { const o = new T.Sprite(new T.SpriteMaterial({ map: st, transparent: true, opacity: op, depthWrite: false, fog: false, color: col })); sc.add(o); return o; };
const snow = []; for (let i = 0; i < 130; i++) { const near = i < 9, o = spr(near ? .3 : .85), s = near ? .4 + rnd() * .35 : .06 + rnd() * .09; o.scale.set(s, s, 1); o.userData = { x: (rnd() - .5) * (near ? 5 : 17), y: rnd() * 13, z: near ? 9 + rnd() * 2 : -9 + rnd() * 15, v: .9 + rnd(), ph: rnd() * 6 }; snow.push(o); }
// sapin
const tree = new T.Group(); sc.add(tree); tree.position.set(0, 0, -3.2);
{ const mt = new T.MeshStandardMaterial({ color: 0x1d7a4c, roughness: .7, flatShading: true }); for (let i = 0; i < 5; i++) mesh(new T.ConeGeometry(3.1 - i * .55, 2.7, 14, 1), mt, [0, 2.1 + i * 1.45, 0], tree).rotation.y = i * .5; mesh(new T.CylinderGeometry(.45, .55, 1.4, 14), new T.MeshStandardMaterial({ color: 0x6b4326 }), [0, .6, 0], tree); }
const lights = []; for (let i = 0; i < 46; i++) { const k = (i + .5) / 46, lv = Math.floor(k * 5), f = k * 5 - lv, y = .85 + lv * 1.45 + f * 1.25, R = (3.1 - lv * .55) * (1 - f * 1.25 / 2.7) + .06, a = i * 2.39996, col = [0xffd45a, 0xff4a4a, 0xffffff, 0x5ab4ff][i % 4]; const m = new T.Mesh(new T.SphereGeometry(.13, 16, 12), new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: .8 })); m.position.set(Math.cos(a) * R, y, Math.sin(a) * R); tree.add(m); const h = spr(.5, col); h.scale.set(.9, .9, 1); tree.add(h); h.position.copy(m.position).multiplyScalar(1.02); lights.push([m, h, i]); }
{ const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, q = i % 2 ? .3 : .72; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } mesh(new T.ExtrudeGeometry(s, { depth: .16, bevelSize: .05, bevelThickness: .05 }), new T.MeshStandardMaterial({ color: 0xffc93c, emissive: 0xffa800, emissiveIntensity: .5 }), [0, 9.6, 0], tree); }
const RED = '#c4202c', CR = '#f6ead3', GR = '#0f6a47', GOLD = 0xf0ae2e;
const A = [ // [cadeau, x, y, z, rot, départ]
  [gift(2.3, 1.9, 2.0, RED, CR, 'pois', GOLD), -.95, 0, .2, .35, 0],
  [gift(1.9, 1.5, 1.7, CR, RED, 'raies', 0xc4202c), 1.25, 0, .5, -.4, .10],
  [gift(1.5, 1.15, 1.4, GR, CR, 'sapin', GOLD, .85), 1.15, 1.5, .4, .25, .27],
  [gift(1.25, .95, 1.2, '#f0ae2e', '#fff3d6', 'pois', 0xc4202c, .75), -.15, 0, 2.0, .6, .36],
  [gift(1.35, 1.0, 1.25, '#3f7be0', '#ffffff', 'raies', 0xffffff, .8), -1.0, 1.9, .2, -.3, .44]];
const B = [[gift(1.7, 1.55, 1.7, CR, GR, 'sapin', 0xc4202c, .95), -1.25, 0, 0, .45, 0, .52], [gift(2.5, 1.1, 1.6, RED, CR, 'raies', GOLD, .9), 1.05, 0, .5, -.35, .12, 1.10]];
const puffs = B.map(() => Array.from({ length: 34 }, () => { const o = spr(0); o.userData = { a: rnd() * 6.28, e: rnd() * 2 - .7, d: .6 + rnd() * 1.4, s: .35 + rnd() * .75 }; return o; }));
const drop = (g, x, y, z, rot, d, u) => { const v = u - d, f = P(v, 0, .24), q = v - .24, sq = q > 0 ? -.17 * Math.exp(-q * 10) * Math.cos(q * 27) : .08 * f; g.visible = v > 0; g.position.set(x, y + lerp(8, 0, E.inQuad(f)), z); g.rotation.set(0, rot + (1 - E.outCubic(P(v, 0, .4))) * -1.1, 0); g.scale.set(1 - sq * .5, 1 + sq, 1 - sq * .5); g.userData.bow.rotation.z = q > 0 ? .14 * Math.exp(-q * 6) * Math.sin(q * 24) : 0; };
window.seek = (sc_, u) => {
  const isA = sc_ === 'A'; tree.visible = isA; A.forEach(a => a[0].visible = false); B.forEach(b => b[0].visible = false); puffs.flat().forEach(p => p.visible = false);
  snow.forEach(s => { const d = s.userData; s.position.set(d.x + Math.sin(u * 1.4 + d.ph) * .3, ((d.y - u * d.v) % 13 + 13) % 13, d.z); });
  if (isA) {
    A.forEach(([g, x, y, z, rot, d]) => drop(g, x, y, z, rot, d, u));
    lights.forEach(([m, h, i]) => { const k = .45 + .55 * Math.max(0, Math.sin(u * 9 + i * 1.7)); m.material.emissiveIntensity = .4 + k; h.material.opacity = .22 + .4 * k; });
    const k = E.outCubic(P(u, 0, 1.25)), a = lerp(-.32, .12, k); cam.position.set(Math.sin(a) * 21.6, lerp(3.4, 5.8, k), Math.cos(a) * lerp(24, 21.6, k)); cam.lookAt(0, 3.7, 0);
  } else {
    B.forEach(([g, x, y, z, rot, d, t], i) => { drop(g, x, y, z, rot, d, u); const k = P(u, t - .13, .13); if (k > 0) { const s = 1 + .18 * Math.sin(k * Math.PI * .6) - (k > .75 ? (k - .75) * 4.7 : 0); g.scale.multiplyScalar(Math.max(.001, s)); g.rotation.z = Math.sin(u * 70) * .05; } if (u >= t) g.visible = false;
      puffs[i].forEach(p => { const v = p.userData, q = P(u, t - .02, .55), e = E.outCubic(q); p.visible = q > 0 && q < 1; p.position.set(x + Math.cos(v.a) * v.d * e * 1.7, .8 + v.e * e * 1.4 + e * .5, z + .9 + Math.sin(v.a) * v.d * e); const s = v.s * (.7 + e * 1.3); p.scale.set(s, s, 1); p.material.opacity = .95 * (1 - q * q); }); });
    cam.position.set(lerp(-.6, .5, u / 1.5), 5.6, lerp(18.6, 16.8, E.outCubic(P(u, 0, 1.5)))); cam.lookAt(0, .75, 0);
  }
  r.render(sc, cam);
};
