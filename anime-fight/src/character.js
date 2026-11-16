// Procedural cel-shaded anime characters (boy / girl) with an IK-driven pose solver.
// Pose targets (hands, feet, hips) are expressed in root-local space: +Z forward, +Y up, +X = character's left.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { toonMat, toonMesh, makeGroupUniforms, addOutlineNormals, outlineMat } from './toon.js';
import { makeFaces } from './faces.js';
import { quatPYR, rng, DEG, clamp } from './util.js';

const Y = new THREE.Vector3(0, 1, 0);

function smooth(geo) {
  geo.deleteAttribute('uv');
  const g = mergeVertices(geo, 1e-4);
  g.computeVertexNormals();
  return g;
}
function ball(rx, ry, rz, seg = 20) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7));
  g.scale(rx, ry, rz);
  return smooth(g);
}
// rounded-box blob (superellipsoid) for fists / hands
function boxy(rx, ry, rz, e = 0.62, seg = 16) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const f = (v) => Math.sign(v) * Math.pow(Math.abs(v), e);
    p.setXYZ(i, f(p.getX(i)) * rx, f(p.getY(i)) * ry, f(p.getZ(i)) * rz);
  }
  return smooth(g);
}
// tapered capsule from y=0 (radius r0) to y=len (radius r1)
function limbGeo(r0, r1, len, seg = 14) {
  const pts = [], n = 6;
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (Math.PI / 2) * (i / n); pts.push(new THREE.Vector2(Math.max(Math.cos(a) * r0, 0.0001), Math.sin(a) * r0)); }
  for (let i = 0; i <= n; i++) { const a = (Math.PI / 2) * (i / n); pts.push(new THREE.Vector2(Math.max(Math.cos(a) * r1, 0.0001), len + Math.sin(a) * r1)); }
  return smooth(new THREE.LatheGeometry(pts, seg));
}
function latheGeo(profile, sx = 1, sz = 1, seg = 24) {
  const g = new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(Math.max(p[0], 0.0001), p[1])), seg);
  g.scale(sx, 1, sz);
  return smooth(g);
}
// curved hair spike: base at origin, grows along +Y, bends toward +Z
function spikeGeo(len, rad, bend = 0.2, flat = 1, seg = 7, leaf = 0) {
  const g = new THREE.ConeGeometry(rad, len, seg, 6);
  g.translate(0, len / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i) / len;
    const k = leaf ? Math.min(1, Math.pow((h + 0.03) / leaf, 0.75)) : 1;
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * flat * k + bend * len * h * h);
  }
  return smooth(g);
}
function placed(geo, pos, dir, bendDir = new THREE.Vector3(0, -1, 0)) {
  const y = dir.clone().normalize();
  let z = bendDir.clone().addScaledVector(y, -bendDir.dot(y));
  if (z.lengthSq() < 1e-6) z.set(1, 0, 0).addScaledVector(y, -y.x);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(pos);
  return geo.clone().applyMatrix4(m);
}
function fib(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996323;
    out.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  return out;
}

function headGeo(r) {
  const g = new THREE.SphereGeometry(r, 40, 30);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ny = y / r;
    if (ny < 0) {
      const t = -ny;
      x *= 1 - 0.40 * Math.pow(t, 1.5);
      if (z > 0) z = z * (1 - 0.16 * Math.pow(t, 1.4)) + 0.05 * r * t * t;
      else z *= 1 - 0.34 * Math.pow(t, 1.3);
      y *= 1 + 0.12 * t;
    }
    if (z > 0) z *= 0.94;
    x *= 1.03;
    p.setXYZ(i, x, y, z);
  }
  return smooth(g);
}

function buildHair(kind, r) {
  const R = r * 1.07, c = new THREE.Vector3(0, 0.014, -0.012);
  const parts = [];
  const rand = rng(kind === 'boy' ? 11 : 23);
  const cap = new THREE.SphereGeometry(R, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
  cap.rotateX(-(kind === 'boy' ? 30 : 27) * DEG);
  cap.translate(c.x, c.y, c.z);
  parts.push(smooth(cap));
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const at = (d, k = 0.86) => c.clone().addScaledVector(d.clone().normalize(), R * k);
  if (kind === 'boy') {
    for (const d of fib(64)) {
      if (d.y < -0.42) continue;
      if (d.z > 0.3 && d.y < 0.5) continue;
      const dir = d.clone().add(V(0, 0.5, -0.12)).add(V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.5)).normalize();
      const len = (0.115 + rand() * 0.075) * (1 + 0.25 * Math.max(d.y, 0));
      const g = spikeGeo(len, 0.052 + rand() * 0.02, 0.28, 1);
      parts.push(placed(g, at(d, 0.8), dir, V(d.x * 0.5, -1, d.z * 0.4)));
    }
    // bangs
    for (const bx of [-0.62, -0.34, -0.06, 0.24, 0.52]) {
      const d = V(bx, 0.64, 0.74);
      const g = spikeGeo(0.105 + rand() * 0.03, 0.044, 0.25, 0.7);
      parts.push(placed(g, at(d, 0.9), V(bx * 0.8 + 0.08, -0.72, 0.6), V(0, -0.2, -1)));
    }
    for (const sx of [-1, 1]) {
      parts.push(placed(spikeGeo(0.13, 0.04, 0.2, 0.8), at(V(sx * 0.9, 0.28, 0.36), 0.9), V(sx * 0.35, -1, 0.28), V(-sx, 0, 0)));
      parts.push(placed(spikeGeo(0.12, 0.045, 0.2, 0.8), at(V(sx * 0.98, 0.2, 0.05), 0.9), V(sx * 0.5, -1, 0.0), V(-sx, 0, 0)));
    }
    for (const bx of [-0.6, -0.2, 0.2, 0.6]) {
      parts.push(placed(spikeGeo(0.12, 0.05, 0.2), at(V(bx, -0.3, -0.9), 0.85), V(bx * 0.6, -0.8, -0.55), V(0, 0, 1)));
    }
  } else {
    // fringe: one curved shell hugging the forehead with a zig-zag hem
    {
      const cols = 28, rows = 6, pos = [], idx = [];
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
        const u = i / cols, az = (u * 2 - 1) * 82 * DEG;
        const tri = Math.abs(((u * 7) % 1) - 0.5) * 2;
        const elLow = (3 + 13 * tri - 9 * Math.pow(Math.abs(u * 2 - 1), 2)) * DEG, el = (64 * DEG) + (elLow - 64 * DEG) * (j / rows);
        const k = 1.055 + 0.02 * Math.sin((j / rows) * Math.PI);
        pos.push(Math.sin(az) * Math.cos(el) * r * 1.03 * k, Math.sin(el) * r * k, Math.cos(az) * Math.cos(el) * r * 0.94 * k + 0.002);
      }
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const a = j * (cols + 1) + i, b = a + 1, c2 = a + cols + 1, d = c2 + 1;
        idx.push(a, c2, b, b, c2, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx); g.computeVertexNormals();
      parts.push(g);
    }
    for (const sx of [-1, 1]) {
      // long side locks framing the face
      parts.push(placed(spikeGeo(0.27, 0.042, 0.1, 0.6, 8, 0.22), at(V(sx * 0.86, 0.4, 0.4), 0.95), V(sx * 0.1, -1, 0.1), V(-sx * 0.4, 0, -1)));
      parts.push(placed(spikeGeo(0.19, 0.042, 0.1, 0.7, 8, 0.22), at(V(sx * 0.98, 0.35, 0.1), 0.95), V(sx * 0.16, -1, 0.0), V(-sx, 0, 0)));
      // messy bun + radiating strands
      const bc = V(sx * r * 1.05, r * 0.62, -r * 0.42);
      const bun = new THREE.SphereGeometry(r * 0.56, 16, 12);
      bun.translate(bc.x, bc.y, bc.z);
      parts.push(smooth(bun));
      for (const d of fib(15)) {
        const out = d.clone().add(V(sx * 0.75, 0.25, -0.35));
        if (out.dot(V(sx, 0.2, -0.3)) < 0.25) continue;
        const g = spikeGeo(0.07 + rand() * 0.06, 0.021, 0.3, 1, 6);
        parts.push(placed(g, bc.clone().addScaledVector(d, r * 0.4), out, V(0, -1, 0)));
      }
    }
    for (const bx of [-0.7, -0.35, 0, 0.35, 0.7]) {
      parts.push(placed(spikeGeo(0.11, 0.05, 0.15, 0.8), at(V(bx, -0.28, -0.9), 0.86), V(bx * 0.4, -1, -0.3), V(0, 0, 1)));
    }
    // a few loose strands on top
    for (const [x, z] of [[-0.25, 0.1], [0.3, -0.1], [0.05, 0.4]]) {
      parts.push(placed(spikeGeo(0.06, 0.02, 0.5, 1, 6), at(V(x, 1, z), 0.95), V(x * 2, 1, z), V(x, -1, z)));
    }
  }
  for (const g of parts) { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); }
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
  return merged;
}

function shoeGeo(len = 0.25, w = 0.052, h = 0.07) {
  const g = new THREE.SphereGeometry(1, 18, 12);
  g.scale(w, h * 0.95, len * 0.5);
  g.translate(0, 0, len * 0.5 - 0.075);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let y = p.getY(i);
    const z = p.getZ(i);
    if (y < -h * 0.55) y = -h * 0.55 - (y + h * 0.55) * -0.25; // flatten sole
    if (z > 0.06) y -= (z - 0.06) * 0.18; // toe slopes down
    p.setY(i, y - h * 0.38);
  }
  return smooth(g);
}

function knifeGeo() {
  const s = new THREE.Shape();
  s.moveTo(-0.014, 0.0);
  s.lineTo(-0.016, 0.17);
  s.quadraticCurveTo(-0.012, 0.215, 0.006, 0.245);
  s.quadraticCurveTo(0.022, 0.19, 0.024, 0.11);
  s.lineTo(0.022, 0.0);
  s.closePath();
  const blade = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false, curveSegments: 6 });
  blade.translate(0, 0.045, -0.004);
  blade.rotateY(-Math.PI / 2);
  const guard = new THREE.BoxGeometry(0.02, 0.014, 0.07); guard.translate(0, 0.04, 0.004);
  const handle = new THREE.CylinderGeometry(0.016, 0.018, 0.08, 10); handle.translate(0, -0.005, 0);
  for (const g of [blade, guard, handle]) g.deleteAttribute('uv');
  return {
    blade: addOutlineNormals(blade.toNonIndexed ? blade.toNonIndexed() : blade),
    handle: mergeGeometries([guard.toNonIndexed(), handle.toNonIndexed()]),
  };
}

const DIMS = {
  boy: { scale: 1.0, hipH: 0.92, waistUp: 0.10, shX: 0.185, shY: 0.295, neckY: 0.365, headUp: 0.135, headR: 0.122, upper: 0.27, fore: 0.25, hipX: 0.092, hipY: -0.05, thigh: 0.42, shin: 0.40 },
  girl: { scale: 0.94, hipH: 0.92, waistUp: 0.10, shX: 0.158, shY: 0.29, neckY: 0.36, headUp: 0.135, headR: 0.124, upper: 0.265, fore: 0.25, hipX: 0.085, hipY: -0.05, thigh: 0.42, shin: 0.40 },
};

export function buildCharacter(kind) {
  const girl = kind === 'girl';
  const D = DIMS[kind];
  const G = makeGroupUniforms();
  const root = new THREE.Group(), tilt = new THREE.Group(), rig = new THREE.Group();
  root.add(tilt); tilt.add(rig);
  rig.scale.setScalar(D.scale);
  const cast = [];
  const M = (color, o = {}) => toonMat({ color, group: G, ...o });
  const add = (parent, geo, mat, o = {}) => {
    const m = toonMesh(geo, mat, { outline: o.outline ?? 3, group: G, maxW: o.maxW });
    parent.add(m);
    if (o.pos) m.position.set(...o.pos);
    if (o.cast !== false) cast.push(m);
    return m;
  };

  // palette
  const C = girl
    ? { skin: '#ffe3d0', skinSh: '#eda69b', top: '#efd9a8', topSh: '#bf9a7c', bottom: '#27305e', acc: '#d8324a', leg: '#1e1c30', shoe: '#6a4030', hair: '#f6e39a', hairSh: '#d3a368', glove: '#ffe3d0' }
    : { skin: '#ffd9bd', skinSh: '#e09a86', top: '#1f8a78', topSh: '#12504f', bottom: '#1f8a78', acc: '#d63a3a', leg: '#23232e', shoe: '#d83a35', hair: '#22573f', hairSh: '#102e2c', glove: '#f4f1ea' };
  const skinM = M(C.skin, { shade: C.skinSh });
  const topM = M(C.top, { shade: C.topSh });
  const botM = girl ? M(C.bottom) : topM;
  const accM = M(C.acc);
  const legM = M(C.leg, { shade: '#0f0e18' });
  const shoeM = M(C.shoe);
  const gloveM = girl ? skinM : M(C.glove, { shade: '#a9a8c4' });
  const tanM = M('#d9c08a', { shade: '#8f7460' });

  // ---- torso ----
  const pelvis = add(rig, ball(girl ? 0.138 : 0.142, 0.118, girl ? 0.112 : 0.108), botM);
  const abdomen = add(rig, ball(girl ? 0.132 : 0.122, girl ? 0.15 : 0.13, girl ? 0.108 : 0.094), topM);
  const chest = new THREE.Group(); rig.add(chest);
  const chestProfile = girl
    ? [[0, -0.07], [0.118, -0.06], [0.128, 0.02], [0.142, 0.10], [0.152, 0.19], [0.154, 0.245], [0.135, 0.30], [0.085, 0.34], [0.05, 0.36], [0, 0.365]]
    : [[0, -0.06], [0.106, -0.05], [0.118, 0.02], [0.142, 0.10], [0.166, 0.19], [0.174, 0.25], [0.152, 0.305], [0.092, 0.345], [0.052, 0.365], [0, 0.37]];
  add(chest, latheGeo(chestProfile, 1, girl ? 0.7 : 0.66), topM);
  add(chest, limbGeo(0.04, 0.038, 0.09, 10), M(C.skinSh, { shade: C.skinSh, rim: 0.4 }), { pos: [0, D.neckY - 0.03, 0], outline: 2 });
  if (girl) {
    // sailor collar + scarf
    const collar = latheGeo([[0.05, 0.374], [0.095, 0.352], [0.14, 0.312], [0.146, 0.298], [0.095, 0.338], [0.05, 0.364]], 1, 0.74);
    add(chest, collar, M(C.bottom, { side: THREE.DoubleSide }), { outline: 2.5 });
    add(chest, ball(0.03, 0.026, 0.02), accM, { pos: [0, 0.265, 0.105], outline: 2.5 });
    for (const sx of [-1, 1]) {
      const tail = add(chest, spikeGeo(0.1, 0.022, 0.1, 0.5, 6), accM, { pos: [sx * 0.012, 0.255, 0.108], outline: 2.5 });
      tail.rotation.set(0.15, 0, Math.PI + sx * 0.32);
    }
  } else {
    const collar = new THREE.TorusGeometry(0.062, 0.022, 8, 18); collar.rotateX(Math.PI / 2); collar.scale(1, 1, 0.9);
    add(chest, smooth(collar), M('#f4f1ea', { shade: '#a9a8c4' }), { pos: [0, 0.35, 0.004], outline: 2.5 });
    // chest stripes / emblem bar
    add(chest, ball(0.05, 0.016, 0.02), M('#f4f1ea', { shade: '#a9a8c4' }), { pos: [0, 0.2, 0.108], outline: 0 });
    const belt = new THREE.TorusGeometry(0.128, 0.024, 8, 22); belt.rotateX(Math.PI / 2); belt.scale(1, 1, 0.78);
    add(pelvis, smooth(belt), accM, { pos: [0, 0.07, 0] });
    for (const sx of [-1, 1]) add(pelvis, ball(0.036, 0.042, 0.03, 10), tanM, { pos: [sx * 0.118, 0.035, 0.05], outline: 2.5 });
    add(pelvis, ball(0.03, 0.026, 0.018, 10), M('#f1c94a'), { pos: [0, 0.07, 0.1], outline: 2.5 });
  }
  for (const sx of [-1, 1]) add(chest, ball(0.062, 0.06, 0.06, 14), topM, { pos: [sx * (D.shX - 0.008), D.shY - 0.005, 0], outline: 3 });

  // ---- head ----
  const head = new THREE.Group(); rig.add(head);
  const faces = makeFaces(kind);
  const r = D.headR;
  const faceRect = new THREE.Vector4(-r, -1.1 * r, 2 * r, 2 * r);
  const headMat = M(C.skin, { shade: C.skinSh, face: faces.neutral, faceRect, thresh: -0.05 });
  const headMesh = add(head, headGeo(r), headMat, { pos: [0, D.headUp, 0.012] });
  const hairMat = M(C.hair, { shade: C.hairSh, spec: girl ? 0.5 : 0.0, specColor: girl ? '#fff7d6' : '#4f9a70', side: THREE.DoubleSide });
  const hair = add(headMesh, buildHair(kind, r), hairMat, { outline: 2.6 });
  for (const sx of [-1, 1]) add(headMesh, ball(0.012, 0.028, 0.02, 10), skinM, { pos: [sx * r * 0.99, -r * 0.16, -r * 0.08], outline: 2 });

  // ---- limbs ----
  const limb = {};
  for (const [side, sx] of [['L', 1], ['R', -1]]) {
    limb['upper' + side] = add(rig, limbGeo(girl ? 0.056 : 0.054, girl ? 0.052 : 0.046, D.upper), topM);
    limb['fore' + side] = add(rig, limbGeo(girl ? 0.052 : 0.047, girl ? 0.06 : 0.043, D.fore), girl ? topM : gloveM);
    limb['hand' + side] = add(rig, girl ? boxy(0.033, 0.044, 0.03, 0.7) : boxy(0.046, 0.052, 0.042, 0.6), gloveM, { outline: 2.6 });
    add(limb['hand' + side], girl ? ball(0.013, 0.022, 0.014, 8) : ball(0.018, 0.028, 0.02, 8), gloveM, { pos: [0, girl ? -0.004 : -0.006, girl ? 0.03 : 0.042], outline: 2, cast: false });
    if (!girl) limb['elbow' + side] = add(rig, ball(0.056, 0.056, 0.056, 12), tanM, { outline: 2.5 });
    limb['thigh' + side] = add(rig, limbGeo(girl ? 0.078 : 0.084, girl ? 0.056 : 0.064, D.thigh), girl ? skinM : topM);
    limb['shin' + side] = add(rig, limbGeo(girl ? 0.062 : 0.066, girl ? 0.043 : 0.05, D.shin), legM);
    if (!girl) limb['knee' + side] = add(rig, ball(0.072, 0.075, 0.072, 12), M('#2c2c3a', { shade: '#14141e' }), { outline: 2.5 });
    limb['foot' + side] = add(rig, shoeGeo(girl ? 0.235 : 0.26, girl ? 0.046 : 0.056, girl ? 0.062 : 0.074), shoeM);
  }

  // ---- skirt (girl) ----
  let skirt = null;
  if (girl) {
    const cols = 32, rows = 6;
    const rest = [];
    const idx = [];
    for (let j = 0; j < rows; j++) {
      const v = j / (rows - 1);
      const pleat = 1;
      for (let i = 0; i < cols; i++) {
        const a = (i / cols) * Math.PI * 2;
        const zig = 1 + (i % 2 ? 0.07 : -0.03) * v;
        const rx = (0.128 + 0.135 * Math.pow(v, 0.8)) * zig * pleat, rz = (0.108 + 0.125 * Math.pow(v, 0.8)) * zig;
        rest.push(new THREE.Vector3(Math.cos(a) * rx, 0.06 - 0.33 * v, Math.sin(a) * rz));
      }
    }
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols; i++) {
      const a = j * cols + i, b = j * cols + ((i + 1) % cols), c = a + cols, d = b + cols;
      idx.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rest.length * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(rest.length * 3), 3));
    geo.setAttribute('onormal', new THREE.BufferAttribute(new Float32Array(rest.length * 3), 3));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, M(C.bottom, { side: THREE.DoubleSide }));
    const ol = new THREE.Mesh(geo, outlineMat(3, G));
    mesh.add(ol);
    mesh.frustumCulled = false; ol.frustumCulled = false;
    rig.add(mesh); cast.push(mesh);
    skirt = { rest, geo, cols, rows, mesh };
  }

  // ---- knife (girl, right hand) ----
  let knife = null;
  if (girl) {
    knife = new THREE.Group(); rig.add(knife);
    const kg = knifeGeo();
    const blade = toonMesh(kg.blade, M('#d3dcea', { shade: '#7c86ad', spec: 0.0, thresh: 0.0 }), { outline: 2.4, group: G });
    const handle = toonMesh(kg.handle, M('#2a2630', { shade: '#141218' }), { outline: 2.4, group: G });
    knife.add(blade, handle);
    knife.scale.setScalar(1.55);
    cast.push(blade, handle);
    knife.userData.blade = blade;
  }

  // ---- solver ----
  const hipsPos = new THREE.Vector3(), W = new THREE.Vector3(), qH = new THREE.Quaternion(), qC = new THREE.Quaternion(), qT = new THREE.Quaternion();
  const S = new THREE.Vector3(), T = new THREE.Vector3(), E = new THREE.Vector3(), d = new THREE.Vector3(), perp = new THREE.Vector3(), pole = new THREE.Vector3();
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), m4 = new THREE.Matrix4();
  const joints = {}; // rig-local joint positions, exposed for FX (lightning anchors etc.)
  for (const k of ['shL', 'shR', 'elL', 'elR', 'haL', 'haR', 'hipL', 'hipR', 'knL', 'knR', 'anL', 'anR', 'head', 'chest', 'hips']) joints[k] = new THREE.Vector3();

  function ik(a, b, poleDir) {
    d.subVectors(T, S);
    let L = d.length();
    const maxL = (a + b) * 0.999, minL = Math.abs(a - b) + 0.01;
    if (L > maxL) { d.multiplyScalar(maxL / L); L = maxL; T.addVectors(S, d); }
    if (L < minL) { if (L < 1e-5) d.set(0, -1, 0); d.setLength(minL); L = minL; T.addVectors(S, d); }
    d.divideScalar(L);
    const x = (a * a - b * b + L * L) / (2 * L);
    const h = Math.sqrt(Math.max(a * a - x * x, 0));
    perp.copy(poleDir).addScaledVector(d, -poleDir.dot(d));
    if (perp.lengthSq() < 1e-8) perp.set(0, 0, 1).addScaledVector(d, -d.z);
    perp.normalize();
    E.copy(S).addScaledVector(d, x).addScaledVector(perp, h);
  }
  function seg(mesh, A, B) {
    mesh.position.copy(A);
    v1.subVectors(B, A).normalize();
    mesh.quaternion.setFromUnitVectors(Y, v1);
  }

  function setPose(p) {
    // root
    const rt = p.root;
    root.position.set(rt.pos[0], rt.pos[1], rt.pos[2]);
    root.rotation.set(0, rt.yaw * DEG, 0);
    const pv = (rt.pivot ?? 0.9) * D.scale;
    tilt.position.set(0, pv, 0);
    quatPYR([rt.pitch || 0, 0, rt.roll || 0], tilt.quaternion);
    rig.position.set(0, -pv, 0);

    hipsPos.fromArray(p.hips);
    quatPYR(p.hipsRot, qH); quatPYR(p.chestRot, qC);
    pelvis.position.copy(hipsPos); pelvis.quaternion.copy(qH);
    W.set(0, D.waistUp, 0).applyQuaternion(qH).add(hipsPos);
    abdomen.position.copy(W).addScaledVector(v1.set(0, -0.01, 0), 1);
    abdomen.quaternion.copy(qH).slerp(qC, 0.5);
    chest.position.copy(W); chest.quaternion.copy(qC);
    head.position.set(0, D.neckY, 0).applyQuaternion(qC).add(W);
    quatPYR(p.headRot, head.quaternion);
    joints.hips.copy(hipsPos); joints.chest.set(0, 0.2, 0).applyQuaternion(qC).add(W);
    joints.head.set(0, D.headUp, 0).applyQuaternion(head.quaternion).add(head.position);

    for (const [side, sx] of [['L', 1], ['R', -1]]) {
      // arm
      S.set(sx * D.shX, D.shY, 0).applyQuaternion(qC).add(W);
      T.fromArray(p['hand' + side]);
      const ep = p['elbow' + side];
      if (ep) pole.fromArray(ep); else pole.set(sx * 0.45, -0.65, -0.6).applyQuaternion(qC);
      ik(D.upper, D.fore, pole);
      seg(limb['upper' + side], S, E);
      seg(limb['fore' + side], E, T);
      if (limb['elbow' + side]) limb['elbow' + side].position.copy(E);
      const hand = limb['hand' + side];
      v2.subVectors(T, E).normalize();
      hand.position.copy(T).addScaledVector(v2, girl ? 0.032 : 0.05);
      hand.quaternion.setFromUnitVectors(Y, v2);
      joints['sh' + side].copy(S); joints['el' + side].copy(E); joints['ha' + side].copy(hand.position);
      if (knife && side === 'R') {
        const k = v3.fromArray(p.knife || [0, 1, 0]).normalize();
        const x = v1.crossVectors(k, v2);
        if (x.lengthSq() < 1e-4) x.crossVectors(k, Y);
        if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
        x.normalize();
        const z = new THREE.Vector3().crossVectors(x, k);
        m4.makeBasis(x, k, z);
        knife.quaternion.setFromRotationMatrix(m4);
        knife.position.copy(hand.position);
      }
      // leg
      S.set(sx * D.hipX, D.hipY, 0).applyQuaternion(qH).add(hipsPos);
      T.fromArray(p['foot' + side]);
      const kp = p['knee' + side];
      if (kp) pole.fromArray(kp); else pole.set(sx * 0.14, 0.05, 1).applyQuaternion(qH);
      ik(D.thigh, D.shin, pole);
      seg(limb['thigh' + side], S, E);
      seg(limb['shin' + side], E, T);
      if (limb['knee' + side]) limb['knee' + side].position.copy(E);
      joints['hip' + side].copy(S); joints['kn' + side].copy(E); joints['an' + side].copy(T);
      // foot
      const foot = limb['foot' + side];
      foot.position.copy(T);
      const fd = p['foot' + side + 'Dir'];
      const toe = v1;
      if (fd) toe.fromArray(fd).normalize();
      else {
        const air = clamp((T.y - 0.075) / 0.22, 0, 1) * 0.85;
        const yaw = sx * 12 * DEG;
        toe.set(Math.sin(yaw), 0, Math.cos(yaw)).applyQuaternion(qT.setFromAxisAngle(Y, (p.hipsRot[1] || 0) * DEG * 0.6));
        v2.subVectors(T, E).normalize().addScaledVector(toe, 0.55).normalize();
        toe.lerp(v2, air).normalize();
      }
      let up = v2.set(0, 1, 0).addScaledVector(toe, -toe.y);
      if (up.lengthSq() < 1e-4) up.set(0, 0, -1);
      up.normalize();
      const xax = v3.crossVectors(up, toe).normalize();
      m4.makeBasis(xax, up, toe);
      foot.quaternion.setFromRotationMatrix(m4);
    }

    if (skirt) updateSkirt(p);
  }

  const cA = new THREE.Vector3(), cB = new THREE.Vector3(), cp = new THREE.Vector3();
  const sk = skirt ? skirt.rest.map(() => new THREE.Vector3()) : [], sk2 = sk.map(() => new THREE.Vector3());
  function collideSkirt(margin) {
    for (let i = skirt.cols; i < sk.length; i++) {
      const row = Math.floor(i / skirt.cols), w = row / (skirt.rows - 1);
      const v = sk[i];
      for (const side of ['L', 'R']) {
        cA.copy(joints['hip' + side]); cB.copy(joints['kn' + side]);
        cB.sub(cA);
        const t = clamp(cp.subVectors(v, cA).dot(cB) / cB.lengthSq(), 0, 1.0);
        cp.copy(cA).addScaledVector(cB, t);
        const rad = (0.09 - 0.02 * t) * (0.4 + 0.6 * w) + margin;
        const dd = v2.subVectors(v, cp);
        const dl = dd.length();
        if (dl < rad) v.copy(cp).addScaledVector(dd.normalize(), rad);
      }
    }
  }
  function updateSkirt(p) {
    const pos = skirt.geo.attributes.position;
    const sw = p.skirt || [0, 0]; // extra sway (x,z) at hem
    const C = skirt.cols;
    for (let i = 0; i < sk.length; i++) {
      const row = Math.floor(i / C), w = row / (skirt.rows - 1);
      v1.copy(skirt.rest[i]);
      v1.x += sw[0] * w * w; v1.z += sw[1] * w * w;
      sk[i].copy(v1.applyQuaternion(qH).add(hipsPos));
    }
    for (let pass = 0; pass < 3; pass++) {
      collideSkirt(0.05);
      // relax along each ring so the push spreads into a smooth drape
      for (let i = C; i < sk.length; i++) {
        const row = Math.floor(i / C), c = i % C;
        const a = sk[row * C + ((c + C - 1) % C)], b = sk[row * C + ((c + 1) % C)];
        sk2[i].copy(a).add(b).multiplyScalar(0.25).addScaledVector(sk[i], 0.5);
      }
      for (let i = C; i < sk.length; i++) sk[i].copy(sk2[i]);
    }
    collideSkirt(0.028);
    for (let i = 0; i < sk.length; i++) pos.setXYZ(i, sk[i].x, sk[i].y, sk[i].z);
    pos.needsUpdate = true;
    skirt.geo.computeVertexNormals();
    skirt.geo.attributes.onormal.array.set(skirt.geo.attributes.normal.array);
    skirt.geo.attributes.onormal.needsUpdate = true;
  }

  let curFace = 'neutral';
  function setFace(name) {
    if (name === curFace || !faces[name]) return;
    curFace = name;
    headMat.uniforms.uFace.value = faces[name];
  }
  // world position of a rig-local joint
  function jointWorld(name, out = new THREE.Vector3()) {
    return out.copy(joints[name]).applyMatrix4(rig.matrixWorld);
  }

  return { kind, root, rig, head, headMesh, hair, knife, uniforms: G, cast, setPose, setFace, joints, jointWorld, dims: D, faces };
}
