'use strict';
// Global timeline in SECONDS. Scene durations come straight from the brief; nothing here knows about frames.
const DURATIONS = [3.6, 1.6, 2.3, 1.4, 1.9, 4.1, 1.3, 1.8, 1.8, 2.4, 1.4, 2.3, 1.4, 2.2, 3.0];
const STARTS = DURATIONS.reduce((a, d, i) => (a.push(a[i] + d), a), [0]);   // 16 boundaries, last = 32.5
const TOTAL = STARTS[15];
const ASSET_BASE = '../assets';
let ENG = null;
const LOADED = {};

// scene playing at time t (half-open intervals [start, end))
function sceneAt(t) { for (let i = 0; i < 15; i++) if (t < STARTS[i + 1] - 1e-9) return i; return 14; }

// transition window around each cut: [cut - pre, cut + post); progress is eased by the transition's timing curve
function stateAt(t) {
  for (let i = 0; i < 14; i++) {
    const tr = TRANSITIONS[i], c = STARTS[i + 1];
    if (t >= c - tr.pre && t < c + tr.post) {
      const u = (t - (c - tr.pre)) / (tr.pre + tr.post);
      return { a: i, b: i + 1, tr, u, p: (tr.ease ? EASE[tr.ease] || E[tr.ease] : EASE.cine)(u) };
    }
  }
  return { a: sceneAt(t), b: -1 };
}

// Synchronized 3D transitions: each transition can drive BOTH cameras through the cut with matching motion
// (dolly-through, whip, roll continuity, tilt...). Offsets are functions of global time, so the shutter
// samples used for motion blur see the same continuous motion.
function installCameraOffsets(i, sc) {
  sc.camOffset = (tl) => {
    const tg = tl + STARTS[i];
    const out = {};
    const add = (o, w) => { if (!o) return; for (const k in o) out[k] = (out[k] || 0) + o[k] * (w === undefined ? 1 : w); };
    // outgoing side of the next cut
    if (i < 14) {
      const tr = TRANSITIONS[i], c = STARTS[i + 1];
      if (tr.camA && tg > c - tr.pre - 0.6) add(tr.camA(M.clamp((tg - (c - tr.pre)) / (tr.pre + tr.post), -1, 2)));
    }
    // incoming side of the previous cut
    if (i > 0) {
      const tr = TRANSITIONS[i - 1], c = STARTS[i];
      if (tr.camB && tg < c + tr.post + 0.6) add(tr.camB(M.clamp((tg - (c - tr.pre)) / (tr.pre + tr.post), -1, 2)));
    }
    return out;
  };
}

async function ensureLoaded(need) {
  for (const k in LOADED) if (!need.includes(+k)) { ENG.unloadScene(LOADED[k]); delete LOADED[k]; }
  for (const i of need) if (!LOADED[i]) { LOADED[i] = await ENG.loadScene(SCENES[i], ASSET_BASE); installCameraOffsets(i, LOADED[i]); }
}

async function renderAt(t, flip) {
  if (!ENG) ENG = new Engine(document.getElementById('c'));
  t = M.clamp(t, 0, TOTAL - 1e-6);
  const S = stateAt(t);
  await ensureLoaded(S.b >= 0 ? [S.a, S.b] : [S.a]);
  const sa = LOADED[S.a];
  const ra = ENG.renderScene(ENG.slots[0], sa, t - STARTS[S.a]);
  let fx = ra.fx;
  if (S.b >= 0) {
    const sb = LOADED[S.b];
    if (S.tr.portal) ENG.renderPortal(sa, t - STARTS[S.a], S.tr.portal);
    const rb = ENG.renderScene(ENG.slots[1], sb, t - STARTS[S.b]);
    fx = mixFx(ra.fx, rb.fx, S.tr.fxMix ? S.tr.fxMix(S.p) : S.p);
    if (S.tr.fx) Object.assign(fx, S.tr.fx(S.p, fx));
    ENG.compose(ENG.slots[0], ENG.slots[1], S.tr, S.p, fx, flip);
  } else ENG.compose(ENG.slots[0], null, null, 0, fx, flip);
  ENG.gl.finish();
  return S;
}

function mixFx(a, b, p) {
  const o = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const DEF = { exposure: 1, bloom: 0.35, bloomThr: 0.9, grain: 0.012, ca: 0, mbScale: 1, fade: 1, star: [0, 0, 0, 4], rays: [0.5, 0.5, 0, 0.96], grade: [1, 1, 1, 0.25], tint: [1, 1, 1], lift: [0, 0, 0] };
  for (const k of keys) {
    const va = a[k] !== undefined ? a[k] : DEF[k], vb = b[k] !== undefined ? b[k] : DEF[k];
    if (typeof va === 'number' && typeof vb === 'number') o[k] = va + (vb - va) * p;
    else if (Array.isArray(va) && Array.isArray(vb)) o[k] = va.map((x, j) => (k === 'star' && j === 3) ? (p < 0.5 ? x : vb[j]) : x + (vb[j] - x) * p);
    else o[k] = p < 0.5 ? va : vb;
  }
  // light-shaft origin must not slide across the frame: each side keeps its own source
  if (a.rays && b.rays) o.rays = p < 0.5 ? [a.rays[0], a.rays[1], a.rays[2] * (1 - p * 2), a.rays[3]] : [b.rays[0], b.rays[1], b.rays[2] * (p * 2 - 1), b.rays[3]];
  return o;
}

window.renderAt = renderAt;
window.TOTAL = TOTAL;
// render the image at time t (seconds) and hand the pixels to the exporter
window.grab = async (t, tag) => {
  await renderAt(t, true);
  const px = ENG.readPixels();
  const r = await fetch('/frame?tag=' + encodeURIComponent(tag), { method: 'POST', body: px });
  return r.status;
};
