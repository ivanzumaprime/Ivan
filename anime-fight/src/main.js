// Entry point: renderer + deterministic renderFrame(t) + debug views.
import * as THREE from 'three';
import { buildStage } from './stage.js';
import { POSES, P } from './poses.js';
import { SHOTS, shotAt, DURATION } from './timeline.js';

THREE.ColorManagement.enabled = false;
const q = new URLSearchParams(location.search);
const W = +(q.get('w') || 1080), H = +(q.get('h') || 1920);
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, stencil: false, depth: false });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(1);
renderer.setSize(W, H);
document.body.appendChild(renderer.domElement);
const S = buildStage(renderer, W, H);
window.S = S;

// The whole film is a pure function of t (seconds).
function drawFrame(t) {
  t = Math.min(Math.max(t, 0), DURATION - 1e-4);
  const shot = shotAt(t);
  S.reset();
  const F = S.newFrame();
  shot.update(t - shot.start, S, F, t);
  S.render(t, F);
}
window.renderFrame = (t) => { drawFrame(t); return renderer.domElement.toDataURL('image/png'); };
window.renderFrameRaw = (t) => { drawFrame(t); };
window.shots = () => SHOTS.map((s) => ({ id: s.id, start: s.start, end: s.end }));

// Debug: pose sheet / free camera
const VIEWS = { front: [0, 1.0, 4.2], side: [-4.2, 1.0, 0.001], q: [2.6, 1.3, 3.4], back: [-2.4, 1.4, -3.4], top: [0.5, 4.5, 2.5] };
window.debugRender = (o = {}) => {
  S.reset();
  const F = S.newFrame();
  const ch = o.char === 'girl' ? S.girl : S.boy, other = o.char === 'girl' ? S.boy : S.girl;
  if (o.pose) {
    ch.setPose(P(POSES[o.pose], { root: { pos: [0, o.y || 0, 0], yaw: 0 } }));
    other.setPose(P(POSES.standB, { root: { pos: [0, 0, -60], yaw: 0 } }));
  } else {
    S.boy.setPose(P(POSES[o.poseB || 'standB'], { root: { pos: [-0.5, 0, 0], yaw: o.yaw ?? 0 } }));
    S.girl.setPose(P(POSES[o.poseG || 'standG'], { root: { pos: [0.5, 0, 0], yaw: o.yaw ?? 0 } }));
  }
  if (o.faceB) S.boy.setFace(o.faceB);
  if (o.faceG) S.girl.setFace(o.faceG);
  const pos = o.pos || VIEWS[o.view || 'q'];
  F.views[0] = { pos, target: o.target || [0, 0.85, 0], fov: o.fov || 30, light: o.light };
  if (o.post) Object.assign(F.post, o.post);
  S.render(o.t || 0, F);
  return renderer.domElement.toDataURL('image/png');
};
window.ready = true;
