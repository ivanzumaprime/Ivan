'use strict';
// Global timeline: scene boundaries (exact frame ranges of the brief) + transitions around each cut.
const CUTS = [0, 216, 312, 450, 534, 648, 894, 972, 1080, 1188, 1332, 1416, 1554, 1638, 1770, 1950];
const TOTAL_FRAMES = 1950;
const ASSET_BASE = '../assets';
let ENG = null;
const LOADED = {};

function sceneIndexAt(f) { for (let i = 0; i < 15; i++) if (f < CUTS[i + 1]) return i; return 14; }

// which scenes / transition are active at frame f
function activeAt(f) {
  const t = f / FPS;
  for (let i = 0; i < 14; i++) {
    const tr = TRANSITIONS[i];
    const c = CUTS[i + 1] / FPS;
    if (t >= c - tr.pre && t < c + tr.post) {
      const p = (t - (c - tr.pre)) / (tr.pre + tr.post);
      return { a: i, b: i + 1, tr, p: tr.ease ? E[tr.ease](p) : p };
    }
  }
  return { a: sceneIndexAt(f), b: -1 };
}

async function ensureLoaded(need) {
  for (const k in LOADED) if (!need.includes(+k)) { ENG.unloadScene(LOADED[k]); delete LOADED[k]; }
  for (const i of need) if (!LOADED[i]) LOADED[i] = await ENG.loadScene(SCENES[i], ASSET_BASE);
}

async function renderFrame(f, flip) {
  if (!ENG) ENG = new Engine(document.getElementById('c'));
  const A = activeAt(f);
  const need = A.b >= 0 ? [A.a, A.b] : [A.a];
  // keep the next scene warm near the end of a scene
  await ensureLoaded(need);
  const t = f / FPS;
  const sa = LOADED[A.a];
  const T0 = performance.now();
  const ra = ENG.renderScene(ENG.slots[0], sa, t - CUTS[A.a] / FPS);
  if (window.PROFILE) { ENG.gl.finish(); console.log('scene ms', (performance.now() - T0).toFixed(0)); }
  let fx = ra.fx;
  if (A.b >= 0) {
    const sb = LOADED[A.b];
    if (A.tr.portal) ENG.renderPortal(sa, t - CUTS[A.a] / FPS, A.tr.portal);
    const rb = ENG.renderScene(ENG.slots[1], sb, t - CUTS[A.b] / FPS);
    fx = mixFx(ra.fx, rb.fx, A.tr.fxMix ? A.tr.fxMix(A.p) : A.p);
    if (A.tr.fx) Object.assign(fx, A.tr.fx(A.p, fx));
    ENG.compose(ENG.slots[0], ENG.slots[1], A.tr, A.p, fx, flip);
  } else ENG.compose(ENG.slots[0], null, null, 0, fx, flip);
  ENG.gl.finish();
  if (window.PROFILE) console.log('total ms', (performance.now() - T0).toFixed(0));
  return A;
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
  // light-shaft origin should not slide across the frame: keep each side's own position
  if (a.rays && b.rays) o.rays = p < 0.5 ? [a.rays[0], a.rays[1], a.rays[2] * (1 - p * 2), a.rays[3]] : [b.rays[0], b.rays[1], b.rays[2] * (p * 2 - 1), b.rays[3]];
  return o;
}

window.renderFrame = renderFrame;
window.grab = async (f) => {
  await renderFrame(f, true);
  const px = ENG.readPixels();
  const r = await fetch('/frame?f=' + f, { method: 'POST', body: px });
  return r.status;
};
