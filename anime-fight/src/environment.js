// Ruined city at dusk: painted sky, cracked ground, ruins, skeletal frames, rubble, fires, smoke, embers.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toonMat, SH } from './toon.js';
import { rng, DEG } from './util.js';

export const SUN_DIR = new THREE.Vector3(0.42, 0.075, -0.9).normalize();

const NOISE_GLSL = /* glsl */ `
float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<5;i++){ s += a*vnoise(p); p = p*2.03 + vec2(17.3, 9.1); a *= 0.5; } return s; }
`;

// ---------- canvas-painted textures ----------
function canvasTex(size, paint, repeat = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  paint(g, size);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
function wrapDraw(g, S, x, y, margin, fn) {
  for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
    const px = x + dx, py = y + dy;
    if (px < -margin || px > S + margin || py < -margin || py > S + margin) continue;
    g.save(); g.translate(px, py); fn(); g.restore();
  }
}
function paintGround(g, S) {
  const r = rng(7);
  g.fillStyle = '#5b4857'; g.fillRect(0, 0, S, S);
  const pal = ['#6d5866', '#4a3a4a', '#766370', '#3f303f', '#63505f', '#80687a'];
  for (let i = 0; i < 260; i++) {
    const x = r() * S, y = r() * S, rad = 60 + r() * 240, col = pal[(r() * pal.length) | 0];
    wrapDraw(g, S, x, y, rad, () => {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, rad);
      gr.addColorStop(0, col + '66'); gr.addColorStop(1, col + '00');
      g.fillStyle = gr; g.fillRect(-rad, -rad, 2 * rad, 2 * rad);
    });
  }
  // painterly strokes
  for (let i = 0; i < 2600; i++) {
    const x = r() * S, y = r() * S, w = 24 + r() * 130, h = 4 + r() * 14, a = (r() - 0.5) * 0.7, col = pal[(r() * pal.length) | 0];
    const al = 0.1 + r() * 0.22;
    wrapDraw(g, S, x, y, 160, () => { g.rotate(a); g.globalAlpha = al; g.fillStyle = col; g.fillRect(-w / 2, -h / 2, w, h); g.globalAlpha = 1; });
  }
  // cracks
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < 46; i++) {
    let x = r() * S, y = r() * S, a = r() * 6.28;
    const n = 6 + ((r() * 14) | 0), lw = 1.5 + r() * 4;
    const pts = [[0, 0]];
    for (let k = 0; k < n; k++) { a += (r() - 0.5) * 1.3; const l = 20 + r() * 60; pts.push([pts[k][0] + Math.cos(a) * l, pts[k][1] + Math.sin(a) * l]); }
    wrapDraw(g, S, x, y, 700, () => {
      g.strokeStyle = 'rgba(160,130,150,0.35)'; g.lineWidth = lw + 2;
      g.beginPath(); pts.forEach((p, k) => (k ? g.lineTo(p[0] + 2, p[1] + 3) : g.moveTo(p[0] + 2, p[1] + 3))); g.stroke();
      g.strokeStyle = 'rgba(30,20,34,0.9)'; g.lineWidth = lw;
      g.beginPath(); pts.forEach((p, k) => (k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
    });
  }
  // pebbles / chips
  for (let i = 0; i < 1500; i++) {
    const x = r() * S, y = r() * S, s = 1.5 + r() * 5;
    g.fillStyle = r() < 0.5 ? 'rgba(36,26,40,0.7)' : 'rgba(150,125,140,0.6)';
    g.beginPath(); g.ellipse(x, y, s, s * (0.5 + r() * 0.5), r() * 3, 0, 7); g.fill();
  }
}
function paintWall(g, S) {
  const r = rng(19);
  g.fillStyle = '#6e5a68'; g.fillRect(0, 0, S, S);
  const pal = ['#7d6876', '#5c4a5a', '#8a7482', '#4e3e4e', '#685463'];
  for (let i = 0; i < 1400; i++) {
    const x = r() * S, y = r() * S, w = 10 + r() * 40, h = 30 + r() * 160, col = pal[(r() * pal.length) | 0];
    const al = 0.12 + r() * 0.2;
    wrapDraw(g, S, x, y, 200, () => { g.rotate((r() - 0.5) * 0.12); g.globalAlpha = al; g.fillStyle = col; g.fillRect(-w / 2, -h / 2, w, h); g.globalAlpha = 1; });
  }
  // soot streaks
  for (let i = 0; i < 60; i++) {
    const x = r() * S, y = r() * S, w = 20 + r() * 70, h = 120 + r() * 300;
    wrapDraw(g, S, x, y, 420, () => {
      const gr = g.createLinearGradient(0, -h / 2, 0, h / 2);
      gr.addColorStop(0, 'rgba(24,16,28,0)'); gr.addColorStop(0.5, 'rgba(24,16,28,0.5)'); gr.addColorStop(1, 'rgba(24,16,28,0)');
      g.fillStyle = gr; g.fillRect(-w / 2, -h / 2, w, h);
    });
  }
  g.strokeStyle = 'rgba(28,18,32,0.8)'; g.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    let x = r() * S, y = r() * S, a = r() * 6.28; g.lineWidth = 1 + r() * 3;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 8; k++) { a += (r() - 0.5) * 1.2; x += Math.cos(a) * 40; y += Math.sin(a) * 40; g.lineTo(x, y); }
    g.stroke();
  }
}
function paintSkyline(g, S, seed, H) {
  const r = rng(seed);
  g.clearRect(0, 0, S, H);
  g.fillStyle = '#ffffff';
  let x = 0;
  while (x < S) {
    const w = 30 + r() * 110, h = H * (0.2 + r() * 0.75);
    const type = r();
    g.beginPath();
    g.moveTo(x, H); g.lineTo(x, H - h * (0.6 + r() * 0.4));
    const steps = 2 + ((r() * 4) | 0);
    for (let k = 1; k <= steps; k++) g.lineTo(x + (w * k) / steps - r() * 6, H - h * (0.55 + r() * 0.45));
    g.lineTo(x + w, H); g.closePath(); g.fill();
    if (type < 0.45) { // skeletal top
      g.strokeStyle = '#ffffff'; g.lineWidth = 2.2;
      const top = H - h;
      for (let k = 0; k <= 4; k++) { const xx = x + (w * k) / 4; g.beginPath(); g.moveTo(xx, H - h * 0.5); g.lineTo(xx + (r() - 0.5) * 6, top - r() * 26); g.stroke(); }
      for (let k = 0; k < 3; k++) { const yy = top - 4 - k * 9 + r() * 4; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + w * (0.4 + r() * 0.6), yy + (r() - 0.5) * 6); g.stroke(); }
    }
    // window holes
    g.globalCompositeOperation = 'destination-out';
    for (let wy = H - h * 0.5; wy < H - 8; wy += 11) for (let wx = x + 5; wx < x + w - 6; wx += 9) if (r() < 0.3) g.fillRect(wx, wy, 4, 6);
    g.globalCompositeOperation = 'source-over';
    x += w * (0.75 + r() * 0.7);
  }
}

// ---------- geometry builders ----------
function flat(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  return g;
}
function ruinWall(w, h, seed) {
  const r = rng(seed);
  const bayW = 2.7, flH = 3.3;
  const bays = Math.max(2, Math.round(w / bayW)), W = bays * bayW;
  const tops = [];
  let cur = h * (0.55 + r() * 0.45);
  for (let i = 0; i <= bays; i++) {
    cur += (r() - 0.5) * flH * 2.4;
    cur = Math.min(h, Math.max(flH * 1.2, cur));
    tops.push(cur);
  }
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(W, 0); s.lineTo(W, tops[bays]);
  for (let i = bays - 1; i >= 0; i--) {
    const x1 = (i + 1) * bayW, x0 = i * bayW;
    s.lineTo(x1 - r() * 0.9, tops[i + 1] - r() * 1.2);
    s.lineTo(x0 + bayW * (0.35 + r() * 0.3), Math.max(tops[i], tops[i + 1]) + (r() - 0.6) * 1.6);
    s.lineTo(x0 + r() * 0.5, tops[i]);
  }
  s.lineTo(0, 0);
  for (let b = 0; b < bays; b++) {
    const top = Math.min(tops[b], tops[b + 1]);
    for (let f = 0; (f + 1) * flH + 0.3 < top - 1.0; f++) {
      if (r() < 0.14) continue;
      const hx = b * bayW + 0.65, hy = f * flH + 1.05, hw = bayW - 1.3, hh = flH - 1.5;
      const p = new THREE.Path();
      p.moveTo(hx, hy); p.lineTo(hx + hw, hy); p.lineTo(hx + hw + (r() - 0.5) * 0.3, hy + hh); p.lineTo(hx + (r() - 0.5) * 0.3, hy + hh); p.closePath();
      s.holes.push(p);
    }
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.7 + r() * 0.5, bevelEnabled: false });
  g.translate(-W / 2, 0, 0);
  return { geo: g, W, minTop: Math.min(...tops) };
}
function frameRuin(nx, ny, nz, cell, flH, seed) {
  const r = rng(seed), parts = [];
  const box = (sx, sy, sz, x, y, z, rot) => {
    const b = new THREE.BoxGeometry(sx, sy, sz);
    if (rot) b.rotateZ(rot[0]), b.rotateX(rot[1]);
    b.translate(x, y, z);
    parts.push(b);
  };
  const ox = (-(nx - 1) * cell) / 2, oz = (-(nz - 1) * cell) / 2;
  const colH = [];
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const hgt = Math.max(1, Math.round(ny * (0.35 + r() * 0.65)));
    colH.push(hgt);
    const lean = r() < 0.15 ? [(r() - 0.5) * 0.25, (r() - 0.5) * 0.25] : null;
    box(0.42, hgt * flH, 0.42, ox + i * cell, (hgt * flH) / 2, oz + k * cell, lean);
  }
  const H = (i, k) => colH[i * nz + k];
  for (let f = 1; f <= ny; f++) {
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      if (i < nx - 1 && H(i, k) >= f && H(i + 1, k) >= f && r() > 0.12)
        box(cell, 0.36, 0.3, ox + (i + 0.5) * cell, f * flH, oz + k * cell, r() < 0.1 ? [(r() - 0.5) * 0.5, 0] : null);
      if (k < nz - 1 && H(i, k) >= f && H(i, k + 1) >= f && r() > 0.12)
        box(0.3, 0.36, cell, ox + i * cell, f * flH, oz + (k + 0.5) * cell, r() < 0.1 ? [0, (r() - 0.5) * 0.5] : null);
      // dangling broken beam
      if (H(i, k) >= f && r() < 0.16) box(cell * 0.6, 0.3, 0.26, ox + i * cell + cell * 0.25, f * flH - cell * 0.18, oz + k * cell, [-0.6 - r() * 0.5, 0]);
    }
    // partial floor slabs
    for (let i = 0; i < nx - 1; i++) for (let k = 0; k < nz - 1; k++)
      if (H(i, k) >= f && H(i + 1, k + 1) >= f && r() < 0.3) box(cell, 0.22, cell, ox + (i + 0.5) * cell, f * flH + 0.2, oz + (k + 0.5) * cell);
  }
  return flat(mergeGeometries(parts.map((p) => p.toNonIndexed())));
}
function rubbleGeo(radius, height, count, seed) {
  const r = rng(seed), parts = [];
  for (let i = 0; i < count; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * radius;
    const hgt = height * Math.max(0, 1 - d / radius);
    let g;
    if (r() < 0.6) { g = new THREE.IcosahedronGeometry(0.35 + r() * 0.9, 0); g.scale(1 + r() * 0.8, 0.5 + r() * 0.6, 1 + r() * 0.6); }
    else { g = new THREE.BoxGeometry(0.8 + r() * 2.4, 0.18 + r() * 0.3, 0.6 + r() * 1.6); }
    g.rotateX((r() - 0.5) * 1.2); g.rotateZ((r() - 0.5) * 1.2); g.rotateY(r() * 6.28);
    g.translate(Math.cos(a) * d, hgt * (0.3 + r() * 0.7) + 0.1, Math.sin(a) * d);
    g.deleteAttribute('uv');
    parts.push(g.index ? g.toNonIndexed() : g);
  }
  // rebar
  for (let i = 0; i < Math.round(count / 6); i++) {
    const g = new THREE.CylinderGeometry(0.03, 0.03, 1.5 + r() * 2.5, 5);
    g.rotateZ((r() - 0.5) * 1.4); g.rotateX((r() - 0.5) * 1.0);
    const a = r() * 6.28, d = r() * radius * 0.7;
    g.translate(Math.cos(a) * d, height * 0.6 + r() * 1.0, Math.sin(a) * d);
    g.deleteAttribute('uv');
    parts.push(g.toNonIndexed());
  }
  return flat(mergeGeometries(parts));
}

export function buildEnvironment() {
  const group = new THREE.Group();
  const U = { uTime: { value: 0 }, uTimeStep: { value: 0 } };
  const R = rng(101);

  // ---------- sky ----------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { uSunDir: { value: SUN_DIR }, uTime: U.uTime, uGrade: SH.uGrade, uDim: { value: 1 } },
    vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = position; vec4 mv = viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir; uniform vec3 uSunDir; uniform float uTime; uniform vec3 uGrade; uniform float uDim;
      ${NOISE_GLSL}
      void main(){
        vec3 d = normalize(vDir);
        float e = d.y;
        float az = max(dot(normalize(d.xz), normalize(uSunDir.xz)), 0.0);
        float sunAmt = pow(az, 2.5);
        vec3 top = vec3(0.11, 0.09, 0.30);
        vec3 mid = vec3(0.46, 0.19, 0.50);
        vec3 low = mix(vec3(0.90, 0.36, 0.42), vec3(1.0, 0.68, 0.30), sunAmt);
        float h = clamp(e, 0.0, 1.0);
        vec3 col = mix(low, mix(mid, vec3(0.78,0.30,0.42), sunAmt*0.5), smoothstep(0.0, 0.30, h));
        col = mix(col, top, smoothstep(0.2, 0.8, h));
        float sd = dot(d, uSunDir);
        col += vec3(1.0, 0.62, 0.25) * pow(max(sd, 0.0), 14.0) * 0.55;
        col += vec3(1.0, 0.85, 0.55) * pow(max(sd, 0.0), 160.0) * 0.8;
        col = mix(col, vec3(1.55, 1.35, 0.95), smoothstep(0.99945, 0.9996, sd));
        // stylised cloud deck
        vec2 cp = d.xz / (max(e, 0.0) + 0.16);
        cp += vec2(uTime * 0.012, uTime * 0.004);
        float n = fbm(cp * vec2(0.55, 1.15) + 3.1);
        float n2 = fbm(cp * vec2(1.6, 3.0) + 11.7);
        float dens = n * 1.3 + n2 * 0.28 - 0.80;
        float c0 = smoothstep(0.0, 0.015, dens);
        float c1 = smoothstep(0.045, 0.06, dens);
        float c2 = smoothstep(0.12, 0.14, dens);
        vec3 edgeCol = mix(vec3(1.0, 0.52, 0.50), vec3(1.15, 0.86, 0.50), sunAmt);
        vec3 midCol = mix(vec3(0.58, 0.25, 0.50), vec3(0.92, 0.42, 0.36), sunAmt * 0.8);
        vec3 coreCol = mix(vec3(0.27, 0.15, 0.40), vec3(0.50, 0.22, 0.36), sunAmt * 0.6);
        vec3 cc = mix(edgeCol, midCol, c1); cc = mix(cc, coreCol, c2);
        float fade = smoothstep(0.015, 0.10, e);
        col = mix(col, cc, c0 * fade);
        // horizon haze
        col = mix(col, low * 1.02, smoothstep(0.07, 0.0, e) * 0.85);
        gl_FragColor = vec4(col * uGrade * uDim, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), skyMat);
  sky.renderOrder = -20; sky.frustumCulled = false;
  group.add(sky);

  // ---------- far skyline rings ----------
  const fogC = SH.uFogColor.value;
  [[330, 70, 31, 0.80], [240, 56, 47, 0.62], [165, 44, 59, 0.42]].forEach(([rad, hgt, seed, haze], i) => {
    const c = document.createElement('canvas'); c.width = 4096; c.height = 256;
    paintSkyline(c.getContext('2d'), 4096, seed, 256);
    const tex = new THREE.CanvasTexture(c); tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 4;
    const col = new THREE.Color('#2a1a30').lerp(new THREE.Color(0.80, 0.36, 0.40), haze);
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(rad, rad, hgt, 64, 1, true),
      new THREE.MeshBasicMaterial({ map: tex, color: col, alphaTest: 0.5, side: THREE.BackSide, fog: false })
    );
    m.position.y = hgt / 2 - 1.5; m.rotation.y = i * 1.3;
    m.renderOrder = -10 + i;
    group.add(m);
  });

  // ---------- ground ----------
  const NF = 8;
  const firePos = [], fireInt = [];
  const groundTex = canvasTex(2048, paintGround);
  const groundMat = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: groundTex }, uFirePos: { value: firePos }, uFireInt: { value: fireInt }, uTime: U.uTimeStep,
      uFogColor: SH.uFogColor, uFogDensity: SH.uFogDensity, uGrade: SH.uGrade, uSunDir: { value: SUN_DIR },
      uTint: { value: new THREE.Color(1, 1, 1) },
    },
    vertexShader: /* glsl */ `varying vec3 vW; varying vec3 vV; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vV = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map; uniform vec3 uFirePos[${NF}]; uniform float uFireInt[${NF}]; uniform float uTime;
      uniform vec3 uFogColor; uniform float uFogDensity; uniform vec3 uGrade; uniform vec3 uSunDir; uniform vec3 uTint;
      varying vec3 vW; varying vec3 vV;
      void main(){
        vec2 uv = vW.xz / 13.0;
        vec3 t1 = texture2D(map, uv).rgb;
        vec3 t2 = texture2D(map, uv * 0.11 + 0.37).rgb;
        vec3 col = t1 * (0.62 + 0.9 * t2.g);
        // long warm light path toward the sun
        float sp = max(dot(normalize(vW.xz + vec2(0.001)), normalize(uSunDir.xz)), 0.0);
        col *= mix(vec3(0.78, 0.72, 0.95), vec3(1.25, 0.95, 0.80), pow(sp, 3.0));
        for(int i=0;i<${NF};i++){
          vec2 dd = vW.xz - uFirePos[i].xz;
          float rr = uFirePos[i].y;
          col += vec3(1.0, 0.42, 0.13) * uFireInt[i] * exp(-dot(dd,dd)/(rr*rr)) * 0.55;
        }
        col *= uTint;
        float depth = length(vV);
        float fog = 1.0 - exp(-uFogDensity*uFogDensity*depth*depth);
        col = mix(col, uFogColor, fog);
        gl_FragColor = vec4(col * uGrade, 1.0);
      }`,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), groundMat);
  ground.rotation.x = -Math.PI / 2;
  group.add(ground);

  // ---------- ruins ----------
  const wallTex = canvasTex(1024, paintWall);
  const wallMat = toonMat({ color: '#8b7384', shade: '#3b2a40', map: wallTex, mapScale: new THREE.Vector2(0.09, 0.09), rim: 0.0, heat: 0.5, thresh: 0.1 });
  const wallMatB = toonMat({ color: '#7a6070', shade: '#33243a', map: wallTex, mapScale: new THREE.Vector2(0.07, 0.07), rim: 0.0, heat: 0.5, thresh: 0.1 });
  const frameMat = toonMat({ color: '#4a3848', shade: '#1f1626', rim: 0.0, heat: 0.45, thresh: 0.2 });
  const rubbleMat = toonMat({ color: '#7c6676', shade: '#352839', rim: 0.25, heat: 0.4, thresh: 0.15 });
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTimeStep, uGrade: SH.uGrade },
    vertexShader: `varying vec2 vUv; varying float vH; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vH = w.y; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying float vH; uniform float uTime; uniform vec3 uGrade; ${NOISE_GLSL}
      void main(){ float f = exp(-vH*0.10) * (0.75 + 0.35*vnoise(vec2(vUv.x*9.0, uTime*2.2)));
        vec3 col = mix(vec3(0.20,0.06,0.10), vec3(1.25,0.55,0.16), clamp(f,0.0,1.0));
        gl_FragColor = vec4(col*uGrade, 1.0); }`,
  });
  const sites = []; // fire sites
  const N = 20;
  for (let i = 0; i < N; i++) {
    const ang = (i / N) * Math.PI * 2 + (R() - 0.5) * 0.18;
    const dirx = Math.sin(ang), dirz = -Math.cos(ang);
    // keep the sunward gap lower
    const sunward = Math.max(0, dirx * SUN_DIR.x + dirz * SUN_DIR.z);
    const rad = 30 + R() * 34 + (i % 2) * 14;
    const x = dirx * rad, z = dirz * rad;
    const face = Math.atan2(-x, -z) + (R() - 0.5) * 0.7;
    const tall = (16 + R() * 26) * (1 - 0.55 * Math.pow(sunward, 6));
    if (i % 3 === 1) {
      const g = frameRuin(3 + ((R() * 3) | 0), Math.round(tall / 3.6), 2 + ((R() * 2) | 0), 4.2, 3.6, 300 + i);
      const m = new THREE.Mesh(g, frameMat);
      m.position.set(x, 0, z); m.rotation.y = face;
      group.add(m);
    } else {
      const { geo, W, minTop } = ruinWall(12 + R() * 16, tall, 200 + i);
      const m = new THREE.Mesh(geo, i % 2 ? wallMat : wallMatB);
      m.position.set(x, 0, z); m.rotation.y = face;
      group.add(m);
      if (R() < 0.75) {
        const gh = Math.max(2, minTop - 1.6);
        const gp = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.94, gh), glowMat);
        gp.position.set(0, gh / 2, -0.9); m.add(gp);
      }
      // side return wall for volume
      if (R() < 0.6) {
        const { geo: g2 } = ruinWall(7 + R() * 6, tall * 0.8, 500 + i);
        const m2 = new THREE.Mesh(g2, wallMatB);
        m2.position.set(W / 2, 0, -4); m2.rotation.y = Math.PI / 2 + (R() - 0.5) * 0.2; m.add(m2);
      }
    }
    const rb = new THREE.Mesh(rubbleGeo(5 + R() * 5, 1.5 + R() * 2.5, 26, 700 + i), rubbleMat);
    const rr = rad - 6 - R() * 5;
    rb.position.set(dirx * rr + (R() - 0.5) * 6, 0, dirz * rr + (R() - 0.5) * 6);
    group.add(rb);
    if (i % 2 === 0 || R() < 0.35) sites.push({ x: rb.position.x, z: rb.position.z, s: 2.2 + R() * 3.2, far: true });
  }
  // mid-ground rubble and props around the arena (centre kept clear)
  const props = [[-13, -9, 2.6], [12, -11, 3.2], [16, 5, 2.4], [-17, 4, 3.0], [3, -16, 3.4], [-6, 14, 2.6], [9, 15, 2.2], [-11, -17, 3.2], [20, -6, 2.8], [-21, -5, 2.6]];
  props.forEach(([x, z, s], i) => {
    const rb = new THREE.Mesh(rubbleGeo(s, s * 0.45, 16, 900 + i), rubbleMat);
    rb.position.set(x, 0, z); group.add(rb);
    if (i % 3 === 0) sites.push({ x: x + 1.0, z: z - 0.5, s: 1.3 + R() * 0.8, far: false });
  });
  // scattered small debris on the arena floor
  {
    const parts = [];
    const r2 = rng(55);
    for (let i = 0; i < 150; i++) {
      const a = r2() * 6.28, d = 2.5 + r2() * 24;
      const g = new THREE.IcosahedronGeometry(0.05 + r2() * 0.16, 0);
      g.scale(1 + r2(), 0.4 + r2() * 0.4, 1 + r2()); g.rotateY(r2() * 6);
      g.translate(Math.cos(a) * d, 0.03, Math.sin(a) * d); g.deleteAttribute('uv');
      parts.push(g.toNonIndexed());
    }
    group.add(new THREE.Mesh(flat(mergeGeometries(parts)), rubbleMat));
  }
  // leaning lamp posts / poles
  {
    const parts = [];
    [[-9, -6, 0.2, 0.5], [10, -7.5, -0.28, 2.2], [-15, 9, 0.5, 4.0], [14, 10, -0.12, 1.0], [6, -22, 0.3, 3.0]].forEach(([x, z, lean, ry]) => {
      const pole = new THREE.CylinderGeometry(0.09, 0.13, 7.5, 6); pole.translate(0, 3.75, 0);
      const arm = new THREE.CylinderGeometry(0.06, 0.06, 1.8, 5); arm.rotateZ(Math.PI / 2); arm.translate(0.9, 7.4, 0);
      const lampH = new THREE.BoxGeometry(0.6, 0.14, 0.26); lampH.translate(1.8, 7.34, 0);
      for (const g of [pole, arm, lampH]) { g.rotateZ(lean); g.rotateY(ry); g.translate(x, 0, z); g.deleteAttribute('uv'); parts.push(g.toNonIndexed()); }
    });
    group.add(new THREE.Mesh(flat(mergeGeometries(parts)), frameMat));
  }

  // ---------- fires ----------
  const flames = [];
  const fr = rng(303);
  sites.forEach((s, i) => {
    const n = 3 + ((fr() * 3) | 0);
    for (let k = 0; k < n; k++) {
      const w = s.s * (0.6 + fr() * 0.55), h = w * (1.15 + fr() * 0.85);
      flames.push({ x: s.x + (fr() - 0.5) * s.s * 1.6, y: 0.2 + fr() * 0.8, z: s.z + (fr() - 0.5) * s.s * 1.6, w, h, seed: fr() });
    }
  });
  // closest sites drive the ground light pools
  const sorted = [...sites].sort((a, b) => a.x * a.x + a.z * a.z - (b.x * b.x + b.z * b.z)).slice(0, NF);
  for (let i = 0; i < NF; i++) {
    const s = sorted[i] || { x: 999, z: 999, s: 1 };
    firePos.push(new THREE.Vector3(s.x, 5 + s.s * 2.6, s.z)); fireInt.push(1);
  }
  const quad = new THREE.PlaneGeometry(1, 1);
  const mkInst = (count, attrs) => {
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
    for (const [name, arr, size] of attrs) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(arr), size));
    g.instanceCount = count;
    return g;
  };
  const flameGeo = mkInst(flames.length, [
    ['aBase', flames.flatMap((f) => [f.x, f.y, f.z]), 3],
    ['aSize', flames.flatMap((f) => [f.w, f.h, f.seed]), 3],
  ]);
  const flameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: U.uTimeStep, uGrade: SH.uGrade },
    vertexShader: /* glsl */ `
      attribute vec3 aBase; attribute vec3 aSize; varying vec2 vUv; varying float vSeed; varying float vDist;
      void main(){
        vUv = vec2(position.x * 2.0, position.y + 0.5); vSeed = aSize.z; vDist = distance(cameraPosition, aBase);
        vec3 toCam = cameraPosition - aBase; toCam.y = 0.0;
        vec3 right = normalize(cross(vec3(0,1,0), toCam));
        vec3 wp = aBase + right * position.x * aSize.x + vec3(0, (position.y + 0.5) * aSize.y, 0);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying float vSeed; varying float vDist; uniform float uTime; uniform vec3 uGrade; ${NOISE_GLSL}
      void main(){
        vec2 p = vUv;
        float n = fbm(vec2(p.x * 1.7 + vSeed * 10.0, p.y * 2.0 - uTime * 1.7 + vSeed * 31.0));
        float n2 = vnoise(vec2(p.x * 4.0 + vSeed * 3.0, p.y * 4.5 - uTime * 3.0));
        float shape = 1.0 - p.y;
        float wob = (n - 0.5) * 0.7 * (0.25 + p.y);
        float w = abs(p.x + wob) / (0.22 + 0.78 * pow(shape, 0.75));
        float f = shape * 1.2 - w * w * 1.05 + (n2 - 0.5) * 0.5 * p.y;
        float outer = smoothstep(0.16, 0.19, f), mid = smoothstep(0.48, 0.51, f), inner = smoothstep(0.82, 0.85, f);
        if(outer < 0.02) discard;
        vec3 col = mix(vec3(0.80, 0.16, 0.07), vec3(0.98, 0.40, 0.09), mid);
        col = mix(col, vec3(1.10, 0.74, 0.28), inner);
        col = mix(col, vec3(0.62, 0.3, 0.4), clamp(vDist * 0.006, 0.0, 0.45));
        gl_FragColor = vec4(col * uGrade, outer);
      }`,
  });
  const flameMesh = new THREE.Mesh(flameGeo, flameMat); flameMesh.frustumCulled = false; flameMesh.renderOrder = 6;
  group.add(flameMesh);

  // soft additive glow per site
  const glowGeo = mkInst(sites.length, [['aBase', sites.flatMap((s) => [s.x, s.s * 1.1, s.z]), 3], ['aSize', sites.flatMap((s) => [s.s * 7.5, s.s * 7.5, R()]), 3]]);
  const softMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTimeStep, uGrade: SH.uGrade },
    vertexShader: /* glsl */ `
      attribute vec3 aBase; attribute vec3 aSize; varying vec2 vUv; varying float vSeed;
      void main(){ vUv = position.xy * 2.0; vSeed = aSize.z;
        vec4 mv = viewMatrix * vec4(aBase, 1.0); mv.xy += position.xy * aSize.xy;
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying float vSeed; uniform float uTime; uniform vec3 uGrade;
      void main(){ float d = length(vUv); float a = pow(max(1.0 - d, 0.0), 2.2) * (0.26 + 0.06 * sin(uTime * 9.0 + vSeed * 40.0));
        gl_FragColor = vec4(vec3(1.0, 0.42, 0.14) * a * uGrade, 1.0); }`,
  });
  const glowMesh = new THREE.Mesh(glowGeo, softMat); glowMesh.frustumCulled = false; glowMesh.renderOrder = 7;
  group.add(glowMesh);

  // smoke columns
  const smoke = [];
  sites.forEach((s) => { const n = s.far ? 7 : 0; for (let k = 0; k < n; k++) smoke.push([s.x, s.z, s.s * (s.far ? 1 : 0.6), R(), R(), R()]); });
  const smokeGeo = mkInst(smoke.length, [['aA', smoke.flatMap((s) => [s[0], s[1], s[2]]), 3], ['aB', smoke.flatMap((s) => [s[3], s[4], s[5]]), 3]]);
  const smokeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: U.uTime, uGrade: SH.uGrade },
    vertexShader: /* glsl */ `
      attribute vec3 aA; attribute vec3 aB; uniform float uTime; varying vec2 vUv; varying float vLife; varying float vSeed;
      void main(){
        float life = fract(aB.x + uTime * (0.035 + aB.y * 0.02));
        vLife = life; vSeed = aB.z; vUv = position.xy * 2.0;
        float hgt = life * (26.0 + aB.y * 22.0);
        vec3 wp = vec3(aA.x + hgt * 0.35 + sin(aB.z * 40.0 + hgt * 0.2) * 1.6, 2.0 + hgt, aA.y + hgt * 0.12 + cos(aB.z * 31.0 + hgt * 0.17) * 1.6);
        float size = aA.z * (1.3 + life * 4.2);
        vec4 mv = viewMatrix * vec4(wp, 1.0); mv.xy += position.xy * size;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying float vLife; varying float vSeed; uniform vec3 uGrade; ${NOISE_GLSL}
      void main(){
        float d = length(vUv);
        float edge = 0.78 + 0.22 * vnoise(vec2(atan(vUv.y, vUv.x) * 2.2 + vSeed * 20.0, vSeed * 7.0));
        float a = smoothstep(edge, edge - 0.45, d) * smoothstep(0.0, 0.08, vLife) * smoothstep(1.0, 0.45, vLife) * 0.5;
        vec3 col = mix(vec3(0.42, 0.17, 0.2), vec3(0.15, 0.09, 0.19), smoothstep(0.0, 0.35, vLife));
        col = mix(col, col * 1.6 + vec3(0.12, 0.03, 0.0), smoothstep(0.1, -0.7, vUv.y) * 0.5);
        gl_FragColor = vec4(col * uGrade, a);
      }`,
  });
  const smokeMesh = new THREE.Mesh(smokeGeo, smokeMat); smokeMesh.frustumCulled = false; smokeMesh.renderOrder = 5;
  group.add(smokeMesh);

  // embers
  const NE = 900, er = rng(909), ed = [];
  for (let i = 0; i < NE; i++) ed.push(er(), er(), er(), er());
  const emberGeo = mkInst(NE, [['aSeed', ed, 4]]);
  const emberMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uGrade: SH.uGrade, uBoost: { value: 1 }, uBlow: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime; uniform vec3 uBlow; varying vec2 vUv; varying float vA;
      void main(){
        vUv = position.xy * 2.0;
        float sp = 0.5 + aSeed.w * 1.3;
        float y = mod(aSeed.y * 22.0 + uTime * sp, 22.0);
        vec3 wp = vec3(
          mod(aSeed.x * 70.0 + uTime * 0.9 + sin(uTime * 0.8 + aSeed.w * 30.0) * 0.6, 70.0) - 35.0,
          y,
          mod(aSeed.z * 70.0 + uTime * 0.3 + cos(uTime * 0.6 + aSeed.x * 30.0) * 0.6, 70.0) - 35.0);
        wp += uBlow * (0.4 + aSeed.w);
        vA = smoothstep(0.0, 1.0, y) * smoothstep(22.0, 12.0, y) * (0.55 + 0.45 * sin(uTime * (5.0 + aSeed.x * 9.0) + aSeed.z * 50.0));
        float size = 0.035 + aSeed.w * 0.06;
        vec4 mv = viewMatrix * vec4(wp, 1.0); mv.xy += position.xy * size * vec2(1.0, 1.6);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying float vA; uniform vec3 uGrade; uniform float uBoost;
      void main(){ float d = length(vUv); if(d > 1.0) discard; float a = smoothstep(1.0, 0.3, d) * vA;
        gl_FragColor = vec4(vec3(1.6, 0.62, 0.16) * a * uBoost * uGrade, 1.0); }`,
  });
  const emberMesh = new THREE.Mesh(emberGeo, emberMat); emberMesh.frustumCulled = false; emberMesh.renderOrder = 8;
  group.add(emberMesh);

  function update(t) {
    U.uTime.value = t;
    U.uTimeStep.value = Math.floor(t * 12) / 12;
    for (let i = 0; i < NF; i++) fireInt[i] = 0.85 + 0.25 * Math.sin(U.uTimeStep.value * (7 + i * 1.3) + i * 2.1);
  }
  return { group, update, sky, skyMat, ground, groundMat, emberMat, sites, U };
}
