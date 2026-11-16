// Stage: scene assembly (characters, environment, FX, projected shadows) and per-frame view setup.
import * as THREE from 'three';
import { buildCharacter } from './character.js';
import { buildEnvironment, SUN_DIR } from './environment.js';
import { buildFX } from './fx.js';
import { buildPost, POST_DEFAULTS } from './post.js';
import { SH } from './toon.js';
import { evalTrack } from './poses.js';
import { DEG, stepTime, noise1 } from './util.js';

export function buildStage(renderer, W, H) {
  const scene = new THREE.Scene();
  const cams = [new THREE.PerspectiveCamera(35, W / H, 0.05, 3000), new THREE.PerspectiveCamera(35, W / H, 0.05, 3000)];
  const boy = buildCharacter('boy'), girl = buildCharacter('girl');
  scene.add(boy.root, girl.root);
  const env = buildEnvironment();
  scene.add(env.group);
  const fx = buildFX(scene);
  const post = buildPost(renderer, W, H);
  SH.uRimDir.value.copy(SUN_DIR);

  // ---- planar projected shadows (stencil keeps overlapping parts from double-darkening) ----
  const shadowGroup = new THREE.Group(); scene.add(shadowGroup);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x1c1026, transparent: true, opacity: 0.46, depthWrite: false,
    stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 0, stencilZPass: THREE.IncrementStencilOp,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, side: THREE.DoubleSide,
  });
  const shadows = [];
  for (const ch of [boy, girl]) for (const src of ch.cast) {
    const m = new THREE.Mesh(src.geometry, shadowMat);
    m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 2;
    shadowGroup.add(m); shadows.push({ m, src, ch });
  }
  const shadowDir = new THREE.Vector3(0.3, 0.72, -0.63).normalize();
  const sm = new THREE.Matrix4();
  function updateShadows() {
    const lx = shadowDir.x / shadowDir.y, lz = shadowDir.z / shadowDir.y, h = 0.012;
    sm.set(1, -lx, 0, lx * h, 0, 0, 0, h, 0, -lz, 1, lz * h, 0, 0, 0, 1);
    for (const s of shadows) {
      s.m.visible = s.ch.root.visible;
      s.m.matrix.multiplyMatrices(sm, s.src.matrixWorld);
      s.m.matrixWorldNeedsUpdate = true;
    }
  }

  // ---- camera ----
  const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _b = new THREE.Vector3();
  function applyCam(cam, c) {
    cam.position.set(c.pos[0], c.pos[1], c.pos[2]);
    cam.fov = c.fov ?? 35; cam.updateProjectionMatrix();
    cam.up.set(0, 1, 0);
    cam.lookAt(c.target[0], c.target[1], c.target[2]);
    if (c.roll) cam.rotateZ(c.roll * DEG);
    if (c.shake) { cam.translateX(c.shake[0]); cam.translateY(c.shake[1]); cam.rotateZ((c.shake[2] || 0) * DEG); }
    cam.updateMatrixWorld(true);
  }
  function applyView(cam, v) {
    // camera-relative key light keeps faces readable on every cut
    const l = v.light || [-0.5, 0.62, 0.6];
    cam.matrixWorld.extractBasis(_r, _u, _b);
    SH.uLightDir.value.set(0, 0, 0).addScaledVector(_r, l[0]).addScaledVector(_u, l[1]).addScaledVector(_b, l[2]).normalize();
    SH.uPxScale.value = (2 * Math.tan((cam.fov * DEG) / 2)) / 1920;
    env.group.visible = v.env !== false;
    shadowGroup.visible = v.env !== false && v.shadows !== false;
    env.skyMat.uniforms.uDim.value = v.skyDim ?? 1;
    env.groundMat.uniforms.uTint.value.setScalar(v.groundDim ?? 1);
    fx.setBackdrop(v.backdrop || null);
    boy.root.visible = v.boy !== false; girl.root.visible = v.girl !== false;
  }

  // ---- animation helpers used by the timeline ----
  function play(ch, track, tau, fps = 12, smoothRoot = true) {
    let p = evalTrack(track, stepTime(tau, fps));
    if (smoothRoot) p = { ...p, root: evalTrack(track, tau).root };
    ch.setPose(p);
    return p;
  }
  function face(ch, keys, tau) {
    let name = keys[0][1];
    for (const k of keys) if (tau >= k[0]) name = k[1];
    ch.setFace(name);
  }
  // decaying camera shake -> [dx, dy, rollDeg]
  function shake(tau, t0, amp, dur, freq = 30) {
    const a = tau - t0;
    if (a < 0 || a > dur) return [0, 0, 0];
    const k = amp * Math.pow(1 - a / dur, 2);
    const q = stepTime(a, 30) * freq;
    return [noise1(q, 1) * k, noise1(q, 2) * k, noise1(q, 3) * k * 12];
  }
  const addShake = (...s) => s.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]);

  // ---- frame ----
  function newFrame() {
    return { views: [{ pos: [0, 1.3, 6], target: [0, 1, 0], fov: 35 }], post: JSON.parse(JSON.stringify(POST_DEFAULTS)) };
  }
  function render(t, F) {
    env.update(t);
    fx.end();
    scene.updateMatrixWorld(true);
    updateShadows();
    const views = F.views.slice(0, 2).map((v, i) => ({
      camera: cams[i],
      pre: () => { applyCam(cams[i], v); applyView(cams[i], v); },
    }));
    post.render(scene, views, F.post);
  }
  function reset() {
    fx.begin();
    for (const ch of [boy, girl]) { ch.uniforms.uGlowAmt.value = 0; ch.uniforms.uSil.value = 0; ch.root.visible = true; if (ch.knife) { ch.knife.visible = true; ch.knife.userData.blade.scale.set(1, 1, 1); } }
    env.emberMat.uniforms.uBoost.value = 1; env.emberMat.uniforms.uBlow.value.set(0, 0, 0);
    SH.uGrade.value.setRGB(1, 1, 1);
  }
  function knifeTip(out = new THREE.Vector3()) {
    girl.root.updateMatrixWorld(true);
    return girl.knife.localToWorld(out.set(0, 0.27, 0));
  }
  function jw(ch, name, out = new THREE.Vector3()) { ch.root.updateMatrixWorld(true); return ch.jointWorld(name, out); }
  return { scene, cams, boy, girl, env, fx, post, play, face, shake, addShake, newFrame, render, reset, shadowDir, applyCam, knifeTip, jw };
}
