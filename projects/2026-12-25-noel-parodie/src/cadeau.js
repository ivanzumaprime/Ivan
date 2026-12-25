// Scène 3D « cadeau vide » (three.js) — fonction pure du temps local u (s). u=0 ↔ t=2.3333 dans le montage.
import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
const M = window.M, { P, lerp, clamp, E } = M;
const W = 1080, H = 1920;
const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H); document.body.appendChild(r.domElement);
r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1.0;
const RED = 0xb3121f;
const sc = new T.Scene(); sc.background = new T.Color(RED); sc.fog = new T.Fog(RED, 13, 26);
sc.environment = new T.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = 0.45;
const cam = new T.PerspectiveCamera(32, W / H, 0.1, 60);
const key = new T.DirectionalLight(0xfff1dc, 3.0); key.position.set(-4, 9, 5); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -5, right: 5, top: 6, bottom: -5 }); key.shadow.radius = 6; key.shadow.bias = -0.0004; sc.add(key);
const rim = new T.DirectionalLight(0xffb0a0, 1.2); rim.position.set(5, 4, -5); sc.add(rim);
const floor = new T.Mesh(new T.PlaneGeometry(80, 80), new T.MeshStandardMaterial({ color: RED, roughness: 0.95, envMapIntensity: 0.4 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);

// papier cadeau : vert sapin à pois crème
const cv = document.createElement('canvas'); cv.width = cv.height = 512; const c = cv.getContext('2d');
c.fillStyle = '#0f5a3c'; c.fillRect(0, 0, 512, 512); c.fillStyle = '#f5e9d2';
for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.beginPath(); c.arc(x * 128 + (y % 2 ? 96 : 32), y * 128 + 64, 15, 0, 7); c.fill(); }
const paper = new T.CanvasTexture(cv); paper.colorSpace = T.SRGBColorSpace; paper.anisotropy = 8;
const mPaper = new T.MeshPhysicalMaterial({ map: paper, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3 });
const mIn = new T.MeshStandardMaterial({ color: 0xe9d5b5, roughness: 0.9 });
const mGold = new T.MeshPhysicalMaterial({ color: 0xe9ab2c, roughness: 0.32, metalness: 0.25, clearcoat: 0.5, emissive: 0x5a3a00, emissiveIntensity: 0.55, side: T.DoubleSide });
const box = new T.Group(); sc.add(box);
const S = 2.3, HH = 1.9, th = 0.06;
const add = (g, m, p, par = box) => { const o = new T.Mesh(g, m); o.position.set(...p); o.castShadow = o.receiveShadow = true; par.add(o); return o; };
for (const [x, z, a] of [[0, S / 2, 0], [0, -S / 2, Math.PI], [S / 2, 0, Math.PI / 2], [-S / 2, 0, -Math.PI / 2]]) {
  const g = new T.Group(); g.position.set(x, HH / 2, z); g.rotation.y = a; box.add(g);
  add(new T.BoxGeometry(S, HH, th), [mPaper, mPaper, mIn, mPaper, mPaper, mIn], [0, 0, 0], g);   // face avant = papier, arrière = intérieur carton
  add(new T.BoxGeometry(0.42, HH, 0.02), mGold, [0, 0, th / 2 + 0.012], g);
}
add(new T.BoxGeometry(S, th, S), mIn, [0, th / 2, 0]);
const lid = new T.Group(); sc.add(lid);
const LS = S + 0.2, LH = 0.5;
add(new RoundedBoxGeometry(LS, LH, LS, 4, 0.05), mPaper, [0, 0, 0], lid);
add(new RoundedBoxGeometry(0.44, LH + 0.03, LS + 0.03, 3, 0.02), mGold, [0, 0, 0], lid);
add(new RoundedBoxGeometry(LS + 0.03, LH + 0.03, 0.44, 3, 0.02), mGold, [0, 0, 0], lid);
// nœud : boucles de ruban
function strip(pts, w, side) { const pos = [], idx = []; pts.forEach((p, i) => { const k = w * (0.45 + 0.55 * Math.sin(Math.PI * i / (pts.length - 1))); pos.push(p.x - side.x * k, p.y - side.y * k, p.z - side.z * k, p.x + side.x * k, p.y + side.y * k, p.z + side.z * k); if (i) { const a = i * 2 - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
const bow = new T.Group(); bow.position.y = LH / 2; lid.add(bow);
for (const [n, len, hi, off] of [[4, 1.0, 0.62, 0.4], [4, 0.72, 0.95, 1.18]]) for (let i = 0; i < n; i++) {
  const pts = []; for (let k = 0; k <= 40; k++) { const a = k / 40 * Math.PI * 2, rr = Math.sin(a / 2); pts.push(new T.Vector3(len * rr * rr, hi * 0.5 * (1 - Math.cos(a)) * 0.55 + 0.42 * hi * Math.sin(a) * rr, 0)); }
  const o = add(strip(pts, 0.21, new T.Vector3(0, 0, 1)), mGold, [0, 0.02, 0], bow); o.rotation.y = off + i * Math.PI * 2 / n;
}
add(new T.SphereGeometry(0.19, 32, 24), mGold, [0, 0.2, 0], bow);
// papillon de nuit qui sort de la boîte vide
const moth = new T.Group(); sc.add(moth);
const mW = new T.MeshStandardMaterial({ color: 0xf3ead9, roughness: 0.8, side: T.DoubleSide });
const wing = new T.Shape(); wing.moveTo(0, 0); wing.bezierCurveTo(0.08, 0.3, 0.42, 0.34, 0.4, 0.1); wing.bezierCurveTo(0.42, -0.04, 0.24, -0.06, 0.2, -0.08); wing.bezierCurveTo(0.26, -0.26, 0.06, -0.3, 0, 0);
const wg = new T.ShapeGeometry(wing, 16), wl = new T.Group(), wr = new T.Group();
{ const a = new T.Mesh(wg, mW); a.castShadow = true; wr.add(a); const b = new T.Mesh(wg, mW); b.scale.x = -1; b.castShadow = true; wl.add(b); moth.add(wl, wr); const bd = new T.Mesh(new T.CapsuleGeometry(0.035, 0.2, 6, 12), new T.MeshStandardMaterial({ color: 0x5a4636 })); moth.add(bd); }
// flocons flous (profondeur)
const sp = document.createElement('canvas'); sp.width = sp.height = 128; { const q = sp.getContext('2d'), g = q.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = g; q.fillRect(0, 0, 128, 128); }
const st = new T.CanvasTexture(sp), rnd = M.rng(21), snow = [];
for (let i = 0; i < 90; i++) { const near = i < 9, o = new T.Sprite(new T.SpriteMaterial({ map: st, transparent: true, opacity: near ? 0.35 : 0.85, depthWrite: false, fog: false })); const s = near ? 0.35 + rnd() * 0.3 : 0.05 + rnd() * 0.07; o.scale.set(s, s, 1); o.userData = { x: (rnd() - .5) * (near ? 4 : 11), y: rnd() * 9, z: near ? 5 + rnd() * 1.5 : -5 + rnd() * 8, v: 0.8 + rnd() * 0.9, ph: rnd() * 6 }; snow.push(o); sc.add(o); }
// poussière à l'atterrissage
const puff = []; for (let i = 0; i < 26; i++) { const o = new T.Sprite(new T.SpriteMaterial({ map: st, transparent: true, depthWrite: false, fog: false })); o.userData = { a: i / 26 * Math.PI * 2 + rnd() * .2, d: 0.7 + rnd() * 0.9, s: 0.18 + rnd() * 0.3 }; puff.push(o); sc.add(o); }

const LAND = 0.30, OPEN = 1.05;
window.seek = u => {
  // chute puis écrasement
  const f = E.inQuad(P(u, 0, LAND)), y = u < LAND ? lerp(6.5, 0, f) : 0;
  const q = u - LAND, sq = q > 0 ? -0.16 * Math.exp(-q * 9) * Math.cos(q * 26) : 0.07 * f;
  const ant = -0.07 * Math.sin(Math.PI * P(u, OPEN - 0.16, 0.18));          // s'écrase avant de s'ouvrir
  const sy = 1 + sq + ant, sx = 1 - (sq + ant) * 0.5, rot = lerp(-0.9, 0.55, E.outCubic(P(u, 0, 0.6))) + (u - 0.6) * 0.07;
  const jig = u > 0.62 && u < OPEN - 0.1 ? 0.03 * Math.sin((u - 0.62) * 60) * Math.sin(Math.PI * P(u, 0.62, OPEN - 0.72)) : 0;
  box.position.y = y; box.scale.set(sx, sy, sx); box.rotation.set(0, rot, jig);
  const o = Math.max(0, u - OPEN), fly = E.outCubic(P(u, OPEN, 0.5));
  lid.position.set(fly * 2.9 * 1, y + (HH + 0.02) * sy + fly * 3.4 - o * o * 1.2, -fly * 2.6); lid.scale.set(sx, sy, sx);
  lid.rotation.set(-fly * 1.5, rot + fly * 1.2, jig - fly * 1.7);
  bow.scale.setScalar(1 + (q > 0 ? 0.18 * Math.exp(-q * 6) * Math.sin(q * 30) : 0));
  const m = u - OPEN - 0.10; moth.visible = m > 0;
  if (m > 0) { const k = E.outCubic(clamp(m / 0.75)); moth.position.set(Math.sin(m * 9) * 0.38 - 0.35 * k, 0.6 + k * 3.0, 0.3 + k * 0.9); const fl = Math.sin(m * 48) * 0.95; wl.rotation.y = fl; wr.rotation.y = -fl; moth.rotation.set(-0.5, 0.2, Math.sin(m * 9) * 0.35); moth.scale.setScalar(lerp(0.7, 1.25, k)); }
  // caméra : de face un peu au-dessus, puis monte pour montrer le vide
  const k = E.inOutCubic(P(u, OPEN - 0.12, 0.55)), sh = M.shake(u, LAND, 0.35, 0.16);
  cam.position.set(sh[0], lerp(4.4, 10.0, k) + sh[1], lerp(11.9, 8.4, k) - u * 0.15); cam.lookAt(sh[0] * .5, lerp(1.0, 0.75, k), 0);
  snow.forEach(s => { const d = s.userData; s.position.set(d.x + Math.sin(u * 1.4 + d.ph) * 0.25, ((d.y - u * d.v) % 9 + 9) % 9, d.z); });
  puff.forEach(s => { const d = s.userData, k = P(u, LAND, 0.55), e = E.outCubic(k); s.visible = k > 0 && k < 1; s.position.set(Math.cos(d.a) * (1.3 + d.d * e * 1.6), 0.12 + e * 0.35, Math.sin(d.a) * (1.3 + d.d * e * 1.6)); const z = d.s * (0.5 + e); s.scale.set(z, z, 1); s.material.opacity = 0.8 * (1 - k); });
  r.render(sc, cam);
};
