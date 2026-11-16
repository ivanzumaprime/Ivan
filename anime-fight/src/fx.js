// Stylised action FX. Everything is "immediate mode": each frame the timeline calls fx.begin(),
// then describes the effects alive at this instant as pure functions of their age, then fx.end().
import * as THREE from 'three';
import { toonMat, outlineMat, addOutlineNormals, SH } from './toon.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, clamp, ease, smoothstep, DEG, hash1 } from './util.js';

const Y = new THREE.Vector3(0, 1, 0);

export function buildFX(scene, camera) {
  const group = new THREE.Group();
  scene.add(group);
  const dummy = new THREE.Object3D();
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion();

  // ================= lightning (instanced segments) =================
  const MAXSEG = 900;
  const segGeo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, false);
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.12, 1.4, 1.22) });
  const haloMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.08, 0.6, 0.27), transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
  const boltCore = new THREE.InstancedMesh(segGeo, coreMat, MAXSEG);
  const boltHalo = new THREE.InstancedMesh(segGeo, haloMat, MAXSEG);
  boltCore.frustumCulled = boltHalo.frustumCulled = false;
  boltHalo.renderOrder = 9; boltCore.renderOrder = 10;
  group.add(boltCore, boltHalo);
  let nSeg = 0;
  function segment(a, b, w) {
    if (nSeg >= MAXSEG) return;
    v1.subVectors(b, a);
    const len = v1.length();
    if (len < 1e-4) return;
    dummy.position.copy(a).addScaledVector(v1, 0.5);
    dummy.quaternion.setFromUnitVectors(Y, v1.divideScalar(len));
    dummy.scale.set(w, len + w, w);
    dummy.updateMatrix();
    boltCore.setMatrixAt(nSeg, dummy.matrix);
    dummy.scale.set(w * 3.6, len + w * 2, w * 3.6);
    dummy.updateMatrix();
    boltHalo.setMatrixAt(nSeg, dummy.matrix);
    nSeg++;
  }
  const pA = new THREE.Vector3(), pB = new THREE.Vector3(), pd = new THREE.Vector3(), po = new THREE.Vector3();
  // jagged bolt from a to b
  function bolt(a, b, { seed = 1, jitter = 0.12, segs = 6, width = 0.012, branch = 0.3 } = {}) {
    const r = rng(seed);
    pd.subVectors(b, a);
    const L = pd.length();
    pA.copy(a);
    for (let k = 1; k <= segs; k++) {
      const u = k / segs;
      pB.copy(a).addScaledVector(pd, u);
      if (k < segs) {
        const env = Math.sin(Math.PI * u) * 0.7 + 0.3;
        pB.x += (r() - 0.5) * 2 * jitter * L * env; pB.y += (r() - 0.5) * 2 * jitter * L * env; pB.z += (r() - 0.5) * 2 * jitter * L * env;
      }
      const w = width * (1 - 0.55 * u);
      segment(pA, pB, w);
      if (r() < branch && k < segs) {
        po.set(r() - 0.5, r() - 0.3, r() - 0.5).normalize().multiplyScalar(L * (0.12 + r() * 0.2)).add(pB);
        const mid = v3.copy(pB).lerp(po, 0.5); mid.x += (r() - 0.5) * 0.1 * L; mid.y += (r() - 0.5) * 0.1 * L;
        const keep = pB.clone();
        segment(keep, mid.clone(), w * 0.6); segment(mid.clone(), po.clone(), w * 0.4);
      }
      pA.copy(pB);
    }
  }
  const JOINTS = ['head', 'chest', 'hips', 'shL', 'shR', 'elL', 'elR', 'haL', 'haR', 'knL', 'knR', 'anL', 'anR'];
  const ja = new THREE.Vector3(), jb = new THREE.Vector3();
  // crackling aura around a character. amt 0..1+, step = integer flicker frame
  function aura(char, amt, step, { reach = 1, width = 1 } = {}) {
    if (amt <= 0.01) return;
    const r = rng(step * 131 + 7);
    const n = Math.round(1 + amt * 6);
    for (let i = 0; i < n; i++) {
      const j = JOINTS[(r() * JOINTS.length) | 0];
      char.jointWorld(j, ja);
      ja.x += (r() - 0.5) * 0.16; ja.y += (r() - 0.5) * 0.16; ja.z += (r() - 0.5) * 0.16;
      const len = (0.22 + r() * 0.5) * (0.6 + amt * 0.7) * reach;
      jb.set(r() - 0.5, r() * 0.9 - 0.25, r() - 0.5).normalize().multiplyScalar(len).add(ja);
      bolt(ja, jb, { seed: step * 17 + i * 3 + 1, jitter: 0.2, segs: 5, width: (0.007 + amt * 0.006) * width, branch: 0.35 });
    }
    // arcs hugging the body between joints
    const m = Math.round(amt * 2.5);
    for (let i = 0; i < m; i++) {
      char.jointWorld(JOINTS[(r() * JOINTS.length) | 0], ja);
      char.jointWorld(JOINTS[(r() * JOINTS.length) | 0], jb);
      bolt(ja, jb, { seed: step * 29 + i * 5 + 3, jitter: 0.22, segs: 6, width: 0.008 * width, branch: 0.2 });
    }
  }
  // sparks crawling over the ground around a point
  function groundSparks(pos, amt, step, radius = 2) {
    if (amt <= 0.01) return;
    const r = rng(step * 77 + 5);
    const n = Math.round(amt * 7);
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, d0 = 0.2 + r() * radius * 0.4, d1 = d0 + 0.4 + r() * radius * 0.7;
      ja.set(pos.x + Math.cos(a) * d0, 0.04, pos.z + Math.sin(a) * d0);
      jb.set(pos.x + Math.cos(a + (r() - 0.5) * 0.5) * d1, 0.04 + r() * 0.5 * amt, pos.z + Math.sin(a + (r() - 0.5) * 0.5) * d1);
      bolt(ja, jb, { seed: step * 13 + i, jitter: 0.16, segs: 5, width: 0.009 + 0.005 * amt, branch: 0.3 });
    }
  }
  function pillarBolts(pos, amt, step, radius = 1.2, height = 5) {
    if (amt <= 0.01) return;
    const r = rng(step * 53 + 9);
    const n = Math.round(amt * 5);
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, d = r() * radius;
      ja.set(pos.x + Math.cos(a) * d, 0.05, pos.z + Math.sin(a) * d);
      jb.set(ja.x + (r() - 0.5) * 1.5, height * (0.5 + r() * 0.6), ja.z + (r() - 0.5) * 1.5);
      bolt(ja, jb, { seed: step * 19 + i, jitter: 0.09, segs: 9, width: 0.016 + 0.012 * amt, branch: 0.45 });
    }
  }

  // ================= dust puffs (instanced toon blobs) =================
  const MAXP = 320;
  const puffGeo = (() => {
    // lumpy cloud blob rather than a perfect ball
    let g = new THREE.IcosahedronGeometry(1, 3);
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    g = mergeVertices(g, 1e-4);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = Math.sin(3.3 * x + 1.3) * Math.sin(3.1 * y + 0.7) * Math.sin(3.7 * z + 2.1) + 0.5 * Math.sin(6.1 * x + 2.0 * y + 0.4) * Math.sin(5.3 * z - 1.1 * y);
      const k = 1 + 0.24 * n;
      p.setXYZ(i, x * k, y * k * 0.9, z * k);
    }
    g.computeVertexNormals();
    return addOutlineNormals(g);
  })();
  const puffMat = toonMat({ color: '#d9c2c6', shade: '#8a6f88', rim: 0.6, thresh: 0.05, fog: 0.5 });
  const puffMesh = new THREE.InstancedMesh(puffGeo, puffMat, MAXP);
  const puffOut = new THREE.InstancedMesh(puffGeo, outlineMat(2.5), MAXP);
  puffMesh.frustumCulled = puffOut.frustumCulled = false;
  group.add(puffMesh, puffOut);
  let nPuff = 0;
  const eul = new THREE.Euler();
  function puffs(age, o) {
    const { pos, n = 10, speed = 3, up = 0.6, size = 0.3, life = 1.0, seed = 1, dir = null, spread = Math.PI, drag = 3.5, rise = 0.35 } = o;
    if (age < 0 || age > life) return;
    const r = rng(seed * 97 + 13);
    const base = dir ? Math.atan2(dir[1], dir[0]) : 0;
    for (let i = 0; i < n && nPuff < MAXP; i++) {
      const a = base + (r() - 0.5) * 2 * spread, sp = speed * (0.35 + 0.65 * r()), sz = size * (0.55 + 0.8 * r());
      const lf = life * (0.6 + 0.4 * r()), yb = r();
      if (age > lf) { r(); continue; }
      const dist = (sp * (1 - Math.exp(-drag * age))) / drag;
      const grow = ease.outCubic(clamp(age / 0.12, 0, 1));
      const shrink = 1 - smoothstep(lf * 0.45, lf, age);
      const s = sz * grow * shrink * (1 + Math.min(age, 1.2) * 0.6);
      dummy.position.set(pos[0] + Math.cos(a) * dist, pos[1] + sz * 0.5 + yb * up * (1 - Math.exp(-2.5 * age)) + rise * age, pos[2] + Math.sin(a) * dist);
      eul.set(r() * 6.28, r() * 6.28, r() * 6.28);
      dummy.quaternion.setFromEuler(eul);
      dummy.scale.set(s * (1 + 0.25 * r()), s * 0.9, s);
      dummy.updateMatrix();
      puffMesh.setMatrixAt(nPuff, dummy.matrix); puffOut.setMatrixAt(nPuff, dummy.matrix);
      nPuff++;
    }
  }

  // ================= debris rocks =================
  const MAXD = 260;
  const rockGeo = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(); rockGeo.computeVertexNormals();
  const rockMat = toonMat({ color: '#84707e', shade: '#3a2c40', rim: 0.5, thresh: 0.1, fog: 0.5 });
  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, MAXD);
  rockMesh.frustumCulled = false;
  group.add(rockMesh);
  let nRock = 0;
  function debris(age, o) {
    const { pos, n = 12, speed = 5, up = 5, size = 0.12, seed = 1, g = 14, dir = null, spread = Math.PI, life = 99, float = false, avoid = null } = o;
    if (age < 0 || age > life) return;
    const r = rng(seed * 59 + 3);
    const base = dir ? Math.atan2(dir[1], dir[0]) : 0;
    for (let i = 0; i < n && nRock < MAXD; i++) {
      const a = base + (r() - 0.5) * 2 * spread, sp = speed * (0.3 + 0.7 * r()), vy = up * (0.4 + 0.6 * r()), sz = size * (0.4 + 1.2 * r());
      const spin = (r() - 0.5) * 14, ph = r() * 6.28, d0 = r();
      let x, y, z, tt = age;
      if (float && avoid) { let da = a - avoid[0]; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) < avoid[1]) continue; }
      if (float) {
        // slowly levitating rubble (power-up)
        const rad = o.radius * (0.25 + 0.75 * d0);
        const k = ease.outCubic(clamp(age / (0.5 + d0 * 0.8), 0, 1));
        x = pos[0] + Math.cos(a) * rad; z = pos[2] + Math.sin(a) * rad;
        y = pos[1] + sz * 0.4 + k * vy * 0.35 + Math.sin(age * 2.2 + ph) * 0.05 * k;
        tt = age * 0.35;
      } else {
        const tLand = (vy + Math.sqrt(vy * vy + 2 * g * Math.max(pos[1], 0))) / g;
        tt = Math.min(age, tLand);
        x = pos[0] + Math.cos(a) * sp * tt; z = pos[2] + Math.sin(a) * sp * tt;
        y = Math.max(pos[1] + vy * tt - 0.5 * g * tt * tt, sz * 0.35);
      }
      const fade = 1 - smoothstep(life * 0.8, life, age);
      dummy.position.set(x, y, z);
      eul.set(ph + spin * tt, ph * 2 + spin * 0.7 * tt, 0);
      dummy.quaternion.setFromEuler(eul);
      dummy.scale.set(sz * (1 + 0.6 * d0), sz * 0.75, sz).multiplyScalar(fade);
      dummy.updateMatrix();
      rockMesh.setMatrixAt(nRock++, dummy.matrix);
    }
  }

  // ================= slash crescents =================
  const SL = 8;
  const slashGeo = new THREE.PlaneGeometry(1, 1, 40, 1); // x: -0.5..0.5 -> s, y: -0.5..0.5 -> v
  const slashes = [];
  for (let i = 0; i < SL; i++) {
    const m = new THREE.Mesh(slashGeo, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false,
      uniforms: { uP: { value: 0 }, uR: { value: 1 }, uW: { value: 0.3 }, uA: { value: new THREE.Vector2(0, 2) }, uCol: { value: new THREE.Color(1, 0.4, 0.7) }, uGrade: SH.uGrade },
      vertexShader: /* glsl */ `
        uniform float uP, uR, uW; uniform vec2 uA; varying float vV; varying float vS;
        void main(){
          float sp = position.x + 0.5; float v = position.y + 0.5;
          float head = smoothstep(0.0, 0.42, uP); float tail = smoothstep(0.22, 1.0, uP);
          float s = mix(tail, head, sp);
          float ang = mix(uA.x, uA.y, s);
          float w = uW * pow(max(sin(3.14159 * sp), 0.0), 0.65) * (1.0 - 0.5 * uP);
          float r = uR - v * w;
          vV = v; vS = sp;
          vec3 p = vec3(cos(ang) * r, sin(ang) * r, 0.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `uniform vec3 uCol; uniform vec3 uGrade; uniform float uP; varying float vV; varying float vS;
        void main(){ vec3 c = mix(vec3(1.7, 1.7, 1.7), uCol * 1.3, smoothstep(0.45, 0.8, vV));
          float a = 1.0 - smoothstep(0.75, 1.0, uP);
          gl_FragColor = vec4(c * uGrade, a); }`,
    }));
    m.visible = false; m.frustumCulled = false; m.renderOrder = 11;
    group.add(m); slashes.push(m);
  }
  let nSlash = 0;
  // crescent arc in the local XY plane of (pos, rot). a0->a1 in degrees, swept over dur seconds.
  function slash(age, { pos, rot = [0, 0, 0], radius = 1, a0 = -60, a1 = 60, dur = 0.3, width = 0.35, color = [1, 0.35, 0.7] }) {
    if (age < 0 || age > dur || nSlash >= SL) return;
    const m = slashes[nSlash++];
    m.visible = true;
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG, 'YXZ');
    const u = m.material.uniforms;
    u.uP.value = age / dur; u.uR.value = radius; u.uW.value = width; u.uA.value.set(a0 * DEG, a1 * DEG); u.uCol.value.setRGB(color[0], color[1], color[2]);
  }

  // ================= billboards: impact stars, soft glows =================
  const BB = 10;
  const bbGeo = new THREE.PlaneGeometry(1, 1);
  const bbs = [];
  for (let i = 0; i < BB; i++) {
    const m = new THREE.Mesh(bbGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, depthTest: true,
      uniforms: { uMode: { value: 0 }, uCol: { value: new THREE.Color(1, 1, 1) }, uAmt: { value: 1 }, uN: { value: 8 }, uSeed: { value: 0 }, uSize: { value: 1 }, uGrade: SH.uGrade },
      vertexShader: /* glsl */ `uniform float uSize; varying vec2 vUv;
        void main(){ vUv = position.xy * 2.0; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * uSize; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `uniform float uMode, uAmt, uN, uSeed; uniform vec3 uCol; uniform vec3 uGrade; varying vec2 vUv;
        float h(float n){ return fract(sin(n * 127.1 + uSeed * 31.7) * 43758.5453); }
        void main(){
          float d = length(vUv); float a = atan(vUv.y, vUv.x);
          float v;
          if(uMode < 0.5){ v = pow(max(1.0 - d, 0.0), 2.0); }                 // soft glow
          else {                                                              // spiky star burst
            float seg = a / 6.28318 * uN + uSeed; float id = floor(seg); float f = abs(fract(seg) - 0.5) * 2.0;
            float len = 0.45 + 0.55 * h(id);
            float spike = step(d, len * (1.0 - f) * 1.0 + 0.16);
            v = spike;
          }
          gl_FragColor = vec4(uCol * v * uAmt * uGrade, 1.0);
        }`,
    }));
    m.visible = false; m.frustumCulled = false; m.renderOrder = 12;
    group.add(m); bbs.push(m);
  }
  let nBB = 0;
  function billboard(pos, size, { mode = 0, color = [1, 1, 1], amt = 1, n = 8, seed = 0, depthTest = true } = {}) {
    if (nBB >= BB || amt <= 0.001 || size <= 0.001) return;
    const m = bbs[nBB++];
    m.visible = true; m.position.set(pos[0], pos[1], pos[2]);
    m.material.depthTest = depthTest;
    const u = m.material.uniforms;
    u.uMode.value = mode; u.uCol.value.setRGB(color[0], color[1], color[2]); u.uAmt.value = amt; u.uN.value = n; u.uSeed.value = seed; u.uSize.value = size;
  }
  function glow(pos, size, color, amt) { billboard(pos, size, { mode: 0, color, amt }); }
  // hit spark: quick spiky burst
  function star(age, { pos, size = 1, dur = 0.22, color = [1.25, 1.2, 0.95], n = 9, seed = 1 }) {
    if (age < 0 || age > dur) return;
    const u = age / dur;
    const s = size * (0.5 + 0.9 * ease.outExpo(u)) * (1 - smoothstep(0.6, 1, u));
    billboard(pos, s, { mode: 1, color, amt: 1, n, seed: seed + Math.floor(u * 3), depthTest: false });
    billboard(pos, s * 1.3, { mode: 0, color, amt: 0.3 * (1 - u) });
  }

  // ================= ground shock rings / domes =================
  const RN = 6;
  const ringGeo = new THREE.RingGeometry(0.72, 1, 64, 1); ringGeo.rotateX(-Math.PI / 2);
  const rings = [];
  for (let i = 0; i < RN; i++) {
    const m = new THREE.Mesh(ringGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uCol: { value: new THREE.Color(1, 1, 1) }, uA: { value: 1 }, uThin: { value: 0 }, uGrade: SH.uGrade },
      vertexShader: `varying float vR; uniform float uThin; void main(){ float r = length(position.xz); vR = (r - 0.72) / 0.28; vec3 p = position; float k = mix(1.0, 1.0 / max(r, 0.001), 0.0); p.xz = normalize(position.xz) * mix(r, 1.0, uThin * (1.0 - vR)); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform vec3 uCol; uniform float uA; uniform vec3 uGrade; varying float vR; void main(){ gl_FragColor = vec4(uCol * uGrade, uA); }`,
    }));
    m.visible = false; m.frustumCulled = false; m.renderOrder = 4;
    group.add(m); rings.push(m);
  }
  let nRing = 0;
  function ring(age, { pos, radius = 4, dur = 0.6, color = [1.3, 1.25, 1.2], y = 0.05, tilt = null, thick = 1 }) {
    if (age < 0 || age > dur || nRing >= RN) return;
    const m = rings[nRing++];
    const u = age / dur;
    m.visible = true;
    m.position.set(pos[0], pos[1] + y, pos[2]);
    m.rotation.set(0, 0, 0);
    if (tilt) m.rotation.set(tilt[0] * DEG, tilt[1] * DEG, tilt[2] * DEG, 'YXZ');
    const s = radius * ease.outCubic(u);
    m.scale.set(s, s, s);
    m.material.uniforms.uCol.value.setRGB(color[0], color[1], color[2]);
    m.material.uniforms.uA.value = (1 - smoothstep(0.35, 1, u)) * 0.95;
    m.material.uniforms.uThin.value = clamp(u * 1.1 + (1 - thick), 0, 0.97);
  }
  const DM = 2;
  const domes = [];
  for (let i = 0; i < DM; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
      uniforms: { uCol: { value: new THREE.Color(1, 1, 1) }, uA: { value: 1 }, uGrade: SH.uGrade },
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uCol; uniform float uA; uniform vec3 uGrade; varying vec3 vN; varying vec3 vV; void main(){ float f = 1.0 - max(dot(normalize(vN), normalize(vV)), 0.0); float e = smoothstep(0.55, 0.95, f) + 0.12; gl_FragColor = vec4(uCol * e * uA * uGrade, 1.0); }`,
    }));
    m.visible = false; m.frustumCulled = false; m.renderOrder = 13;
    group.add(m); domes.push(m);
  }
  let nDome = 0;
  function dome(age, { pos, radius = 6, dur = 0.7, color = [0.5, 1.2, 0.8] }) {
    if (age < 0 || age > dur || nDome >= DM) return;
    const m = domes[nDome++];
    const u = age / dur;
    m.visible = true; m.position.set(pos[0], pos[1], pos[2]);
    m.scale.setScalar(radius * ease.outCubic(u) + 0.01);
    m.material.uniforms.uCol.value.setRGB(color[0], color[1], color[2]);
    m.material.uniforms.uA.value = 1 - smoothstep(0.3, 1, u);
  }

  // ================= ground crack decals =================
  const crackTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const g = c.getContext('2d'); const r = rng(444);
    g.translate(512, 512); g.lineCap = 'round'; g.lineJoin = 'round';
    const crack = (x, y, a, len, w, depth) => {
      const pts = [[x, y]];
      const n = 5 + ((r() * 4) | 0);
      for (let k = 0; k < n; k++) { a += (r() - 0.5) * 0.7; const l = (len / n) * (0.7 + r() * 0.6); x += Math.cos(a) * l; y += Math.sin(a) * l; pts.push([x, y]); if (depth < 2 && r() < 0.35) crack(x, y, a + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.6), len * 0.45, w * 0.55, depth + 1); }
      for (const [col, ww, off] of [['rgba(200,170,185,0.5)', w + 3, 3], ['rgba(22,14,26,0.95)', w, 0]]) {
        g.strokeStyle = col;
        for (let k = 0; k < pts.length - 1; k++) { g.lineWidth = ww * (1 - (k / pts.length) * 0.8); g.beginPath(); g.moveTo(pts[k][0] + off, pts[k][1] + off); g.lineTo(pts[k + 1][0] + off, pts[k + 1][1] + off); g.stroke(); }
      }
    };
    for (let i = 0; i < 13; i++) crack(0, 0, (i / 13) * 6.28 + r() * 0.3, 330 + r() * 150, 13, 0);
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, 170);
    rg.addColorStop(0, 'rgba(18,10,22,0.9)'); rg.addColorStop(1, 'rgba(18,10,22,0)');
    g.fillStyle = rg; g.fillRect(-200, -200, 400, 400);
    return new THREE.CanvasTexture(c);
  })();
  const CR = 3, cracks = [];
  for (let i = 0; i < CR; i++) {
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, depthWrite: false, opacity: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.visible = false; m.renderOrder = 1; group.add(m); cracks.push(m);
  }
  let nCrack = 0;
  function crack(pos, size, amt = 1, rot = 0) {
    if (nCrack >= CR || amt <= 0) return;
    const m = cracks[nCrack++];
    m.visible = true; m.position.set(pos[0], 0.015 + nCrack * 0.002, pos[2]); m.rotation.y = rot; m.scale.set(size, 1, size);
    m.material.opacity = clamp(amt, 0, 1);
  }

  // ================= speed-line backdrop (full-screen, behind everything) =================
  const backdropMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: false,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      uMode: { value: 0 }, uAngle: { value: 0 }, uTime: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uC: { value: new THREE.Color() },
      uAlpha: { value: 1 }, uSpeed: { value: 3 }, uAspect: { value: 9 / 16 }, uCenter: { value: new THREE.Vector2(0.5, 0.5) }, uGrade: SH.uGrade, uDens: { value: 60 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uMode, uAngle, uTime, uAlpha, uSpeed, uAspect, uDens; uniform vec3 uA, uB, uC; uniform vec2 uCenter; uniform vec3 uGrade; varying vec2 vUv;
      float h1(float n){ return fract(sin(n * 91.345) * 47453.5453); }
      float vn(float x){ float i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(h1(i), h1(i+1.0), f); }
      void main(){
        vec2 p = (vUv - uCenter) * vec2(uAspect, 1.0);
        vec3 col;
        if(uMode < 0.5){
          float ca = cos(uAngle), sa = sin(uAngle);
          vec2 q = vec2(ca * p.x + sa * p.y, -sa * p.x + ca * p.y);
          float lane = q.y * uDens; float id = floor(lane); float f = fract(lane);
          float rnd = h1(id), rnd2 = h1(id + 31.7);
          float x = q.x * (1.5 + rnd * 3.0) + uTime * uSpeed * (0.6 + rnd2) + rnd * 40.0;
          float dash = smoothstep(0.52, 0.56, vn(x));
          float thick = step(abs(f - 0.5), 0.5 * (0.25 + 0.75 * rnd2));
          col = mix(uA, uB, smoothstep(-0.55, 0.55, q.y + 0.25 * vn(q.y * 3.0 + 4.0)));
          col = mix(col, uC, dash * thick * step(0.35, rnd));
          float wide = smoothstep(0.6, 0.64, vn(q.y * 7.0 + uTime * 1.3)) * 0.22;
          col = mix(col, uC, wide);
        } else {
          float r = length(p), a = atan(p.y, p.x);
          float seg = a / 6.28318 * uDens; float id = floor(seg + floor(uTime * 12.0) * 7.0); float f = fract(seg);
          float rnd = h1(id), rnd2 = h1(id + 13.1);
          float ray = step(abs(f - 0.5), 0.5 * (0.2 + 0.8 * rnd)) * step(0.45, rnd2) * smoothstep(0.05 + 0.25 * rnd, 0.3 + 0.3 * rnd, r);
          col = mix(uA, uB, smoothstep(0.0, 0.9, r));
          col = mix(col, uC, ray);
        }
        gl_FragColor = vec4(col * uGrade, uAlpha);
      }`,
  });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), backdropMat);
  backdrop.frustumCulled = false; backdrop.renderOrder = -15; backdrop.visible = false;
  group.add(backdrop);
  function setBackdrop(o) {
    if (!o) { backdrop.visible = false; return; }
    backdrop.visible = true;
    const u = backdropMat.uniforms;
    u.uMode.value = o.mode || 0; u.uAngle.value = (o.angle || 0) * DEG; u.uTime.value = o.time || 0;
    u.uA.value.set(o.a || '#2a1a50'); u.uB.value.set(o.b || '#7a2a6a'); u.uC.value.set(o.c || '#ffffff');
    u.uAlpha.value = o.alpha ?? 1; u.uSpeed.value = o.speed ?? 3; u.uDens.value = o.dens ?? 60;
    u.uCenter.value.set(...(o.center || [0.5, 0.5]));
  }

  function begin() {
    nSeg = nPuff = nRock = nSlash = nBB = nRing = nDome = nCrack = 0;
    for (const a of [slashes, bbs, rings, domes, cracks]) for (const m of a) m.visible = false;
    backdrop.visible = false;
  }
  function end() {
    boltCore.count = boltHalo.count = nSeg;
    boltCore.instanceMatrix.needsUpdate = boltHalo.instanceMatrix.needsUpdate = true;
    boltCore.visible = boltHalo.visible = nSeg > 0;
    puffMesh.count = puffOut.count = nPuff;
    puffMesh.instanceMatrix.needsUpdate = puffOut.instanceMatrix.needsUpdate = true;
    puffMesh.visible = puffOut.visible = nPuff > 0;
    rockMesh.count = nRock; rockMesh.instanceMatrix.needsUpdate = true; rockMesh.visible = nRock > 0;
  }
  return { group, begin, end, bolt, aura, groundSparks, pillarBolts, puffs, debris, slash, glow, star, billboard, ring, dome, crack, setBackdrop, backdropMat, coreMat, haloMat };
}
