/* ivanzuma-motion-design — lib/motion.js
 * Boîte à outils du moteur Ivanzuma (une composition = une fonction pure du temps : window.seek(t)).
 * Aucune dépendance. À charger dans comp.html :  <script src="motion.js"></script>  → objet global M.
 * Tout est déterministe : pas de Math.random, pas de Date, pas de requestAnimationFrame.
 * Sources des valeurs : voir ../references/sources.md (HyperFrames, iart-ai, charlie947, VisualxIntelligence).
 */
(function (G) {
  'use strict';
  const M = {};

  /* ---------- bases ---------- */
  M.clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  M.lerp = (a, b, k) => a + (b - a) * k;
  M.inv = (a, b, v) => (b === a ? 0 : (v - a) / (b - a));
  /** progression 0→1 de t entre t0 et t0+d (bornée) */
  M.P = (t, t0, d) => M.clamp((t - t0) / d);
  /** remap d'une plage vers une autre, borné */
  M.map = (v, a, b, c, d, ease) => { const k = M.clamp(M.inv(a, b, v)); return M.lerp(c, d, ease ? ease(k) : k); };
  /** fenêtre active ? */
  M.on = (t, a, b) => t >= a && t < b;

  /* ---------- courbes d'accélération ---------- */
  const E = {};
  E.linear = x => x;
  E.inQuad = x => x * x; E.outQuad = x => 1 - (1 - x) * (1 - x);
  E.inCubic = x => x * x * x; E.outCubic = x => 1 - Math.pow(1 - x, 3);
  E.inOutCubic = x => (x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  E.inQuart = x => x ** 4; E.outQuart = x => 1 - Math.pow(1 - x, 4);
  E.inOutQuart = x => (x < .5 ? 8 * x ** 4 : 1 - Math.pow(-2 * x + 2, 4) / 2);
  E.inQuint = x => x ** 5; E.outQuint = x => 1 - Math.pow(1 - x, 5);
  E.inExpo = x => (x === 0 ? 0 : Math.pow(2, 10 * x - 10));
  E.outExpo = x => (x === 1 ? 1 : 1 - Math.pow(2, -10 * x));
  E.inOutExpo = x => (x === 0 ? 0 : x === 1 ? 1 : x < .5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2);
  E.inOutSine = x => -(Math.cos(Math.PI * x) - 1) / 2;
  /** dépassement réglable (back.out) : s=1.4 premium, 1.7 marqué, 2.2 cartoon */
  E.outBack = (s = 1.7) => x => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
  E.inBack = (s = 1.7) => x => (s + 1) * x * x * x - s * x * x;
  /** cubic-bezier CSS exact (résolution Newton + dichotomie) */
  E.bezier = (x1, y1, x2, y2) => {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const sx = u => ((ax * u + bx) * u + cx) * u, sy = u => ((ay * u + by) * u + cy) * u;
    const dx = u => (3 * ax * u + 2 * bx) * u + cx;
    return x => {
      if (x <= 0) return 0; if (x >= 1) return 1;
      let u = x;
      for (let i = 0; i < 8; i++) { const e = sx(u) - x; if (Math.abs(e) < 1e-6) return sy(u); const d = dx(u); if (Math.abs(d) < 1e-6) break; u -= e / d; }
      let lo = 0, hi = 1; u = x;
      for (let i = 0; i < 30; i++) { const v = sx(u); if (Math.abs(v - x) < 1e-6) break; if (v < x) lo = u; else hi = u; u = (lo + hi) / 2; }
      return sy(u);
    };
  };
  /* bibliothèque nommée (valeurs : references/02-timing-easing.md) */
  E.enter = E.bezier(0.16, 1, 0.3, 1);      // arrivée : rapide puis longue traîne
  E.exit = E.bezier(0.7, 0, 0.84, 0);       // sortie : accélère et part
  E.move = E.bezier(0.65, 0, 0.35, 1);      // déplacement qui reste à l'écran / caméra
  E.pop = E.bezier(0.34, 1.56, 0.64, 1);    // pop de marque avec léger dépassement
  E.premium = E.bezier(0.4, 0, 0.2, 1);
  E.snap = E.bezier(0.22, 1, 0.36, 1);
  M.E = E;

  /** ressort amorti en forme fermée (déterministe, calculable à n'importe quel t)
   *  zeta : 1 = sans rebond · 0.7–0.85 premium · 0.4–0.6 joueur · <0.3 cartoon
   *  freq : oscillations par seconde (≈ 1.5–3). Retourne 0→1 (peut dépasser 1). */
  M.spring = (t, { zeta = 0.75, freq = 2.2 } = {}) => {
    if (t <= 0) return 0;
    const w = 2 * Math.PI * freq;
    if (zeta >= 1) return 1 - (1 + w * t) * Math.exp(-w * t);
    const wd = w * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + (zeta * w / wd) * Math.sin(wd * t));
  };

  /** keyframes : kf(t, [[t0,v0],[t1,v1],...], ease|[eases par segment]) */
  M.kf = (t, K, ease = E.inOutCubic) => {
    if (t <= K[0][0]) return K[0][1];
    for (let i = 0; i < K.length - 1; i++) {
      if (t < K[i + 1][0]) {
        const e = Array.isArray(ease) ? (ease[i] || E.linear) : ease;
        return M.lerp(K[i][1], K[i + 1][1], e((t - K[i][0]) / (K[i + 1][0] - K[i][0])));
      }
    }
    return K[K.length - 1][1];
  };
  /** « nudge curve » : glissé lent-rapide-lent d'un groupe (3 phases chaînées) */
  M.nudge = (k) => {
    k = M.clamp(k);
    if (k < 0.2) return 0.10 * E.inCubic(k / 0.2);
    if (k < 0.38) return 0.10 + 0.65 * ((k - 0.2) / 0.18);
    return 0.75 + 0.25 * E.outQuart((k - 0.38) / 0.62);
  };

  /** décalage en cascade : délai de l'élément i (gaps qui rétrécissent ×decay) */
  M.stagger = (i, gap = 0.06, decay = 1) => {
    if (decay === 1) return i * gap;
    let s = 0, g = gap; for (let j = 0; j < i; j++) { s += g; g *= decay; } return s;
  };

  /* ---------- hasard déterministe ---------- */
  M.rng = (seed = 1) => { let s = (seed * 16807) % 2147483647 || 1; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };
  /** bruit 1D lisse (value noise) — pour dérives organiques sans boucle visible */
  M.noise = (x, seed = 0) => {
    const h = n => { const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); };
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return M.lerp(h(i), h(i + 1), u) * 2 - 1;
  };

  /* ---------- effets de temps ---------- */
  /** secousse qui s'amortit : [dx, dy, rot] */
  M.shake = (t, t0, dur = 0.35, amp = 16, seed = 3) => {
    const k = M.P(t, t0, dur); if (k <= 0 || k >= 1) return [0, 0, 0];
    const m = amp * Math.pow(1 - k, 2), x = (t - t0) * 38;
    return [M.noise(x, seed) * m, M.noise(x, seed + 9) * m, M.noise(x, seed + 4) * m * 0.08];
  };
  /** flou de mouvement simulé : px de flou proportionnel à la vitesse de f(t) (px/s) */
  M.velocity = (f, t, h = 1 / 60) => (f(t + h) - f(t - h)) / (2 * h);
  M.motionBlur = (f, t, k = 0.012, max = 22) => Math.min(max, Math.abs(M.velocity(f, t)) * k);
  /** grille de beat : temps du beat n (jamais additionner des beats arrondis) */
  M.beat = (n, bpm, offset = 0) => offset + n * 60 / bpm;
  M.frame = (t, fps = 30) => Math.round(t * fps);

  /* ---------- transitions (retournent des valeurs à appliquer) ---------- */
  /** cut-the-curve : sortie/entrée partielles à vitesse égale, coupe en plein mouvement.
   *  cut = instant de coupe, d = durée de chaque moitié, dist = ~12 % du cadre (230 px en 1920, 130 px en 1080 de large)
   *  dir = [-1,0] gauche, [1,0] droite, [0,-1] haut, [0,1] bas.
   *  side 'out' (scène sortante) ou 'in'. Renvoie {x,y,o,blur,visible} */
  M.cutTheCurve = (t, cut, side, { d = 0.32, dist = 130, dir = [-1, 0], blur = 9 } = {}) => {
    if (side === 'out') {
      if (t >= cut) return { visible: false, x: 0, y: 0, o: 0, blur: 0 };
      const k = M.P(t, cut - d, d), e = E.inQuart(k);
      return { visible: true, x: dir[0] * dist * e, y: dir[1] * dist * e, o: 1 - M.clamp(k / 0.85), blur: blur * e };
    }
    if (t < cut) return { visible: false, x: 0, y: 0, o: 0, blur: 0 };
    const k = M.P(t, cut, d), e = E.outQuart(k);
    return { visible: true, x: -dir[0] * dist * (1 - e), y: -dir[1] * dist * (1 - e), o: M.lerp(0.35, 1, M.clamp(k / 0.5)), blur: blur * (1 - e) };
  };
  /** zoom-through (avant : tout grandit) ou inverse (arrivée : tout rétrécit) — titres et phrases courtes */
  M.zoomThrough = (t, cut, side, { inverse = false, blur = 10 } = {}) => {
    const a = inverse ? [1, 0.8, 1.25] : [1, 1.2, 0.75];
    if (side === 'out') {
      if (t >= cut) return { visible: false, s: 1, o: 0, blur: 0 };
      const k = M.P(t, cut - 0.2, 0.2);
      return { visible: true, s: M.lerp(a[0], a[1], E.inCubic(k)), o: M.lerp(1, 0.15, k), blur: blur * E.inCubic(k) };
    }
    if (t < cut) return { visible: false, s: a[2], o: 0, blur };
    const k = E.outExpo(M.P(t, cut, inverse ? 0.5 : 0.5));
    return { visible: true, s: M.lerp(a[2], 1, k), o: M.lerp(0.15, 1, k), blur: blur * (1 - k) };
  };
  /** whip : coup de fouet horizontal/vertical, l'arrivée atterrit floue et se nettoie */
  M.whip = (t, cut, side, { d = 0.18, dist = 1080, dir = [-1, 0], blur = 28 } = {}) => {
    if (side === 'out') {
      if (t >= cut) return { visible: false, x: 0, y: 0, blur: 0 };
      const e = E.inExpo(M.P(t, cut - d, d));
      return { visible: true, x: dir[0] * dist * e, y: dir[1] * dist * e, blur: blur * e };
    }
    if (t < cut) return { visible: false, x: 0, y: 0, blur: 0 };
    const e = E.outExpo(M.P(t, cut, d * 1.3));
    return { visible: true, x: -dir[0] * dist * (1 - e), y: -dir[1] * dist * (1 - e), blur: blur * (1 - e) };
  };
  /** iris : rayon de clip-path circle() depuis un point (cx,cy) jusqu'à couvrir le cadre */
  M.iris = (t, t0, { d = 0.22, cx = 540, cy = 960, W = 1080, H = 1920, from = 0, ease = E.enter } = {}) => {
    const R = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 4;
    return `circle(${M.lerp(from, R, ease(M.P(t, t0, d)))}px at ${cx}px ${cy}px)`;
  };
  /** volet directionnel (clip-path inset) avec bord adouci possible via mask */
  M.wipe = (k, dir = 'left') => {
    const p = (1 - M.clamp(k)) * 100;
    return dir === 'left' ? `inset(0 0 0 ${p}%)` : dir === 'right' ? `inset(0 ${p}% 0 0)` : dir === 'up' ? `inset(${p}% 0 0 0)` : `inset(0 0 ${p}% 0)`;
  };
  /** dip cut : assombrit la sortie ~40 % sur 3 images avant une coupe franche */
  M.dip = (t, cut, fps = 30) => (M.on(t, cut - 3 / fps, cut) ? 0.4 : 0);

  /* ---------- caméra virtuelle 2.5D ----------
   * rig({x,y,s,rot}) + calques avec profondeur z (0 = fond lointain, 1 = plan du sujet, >1 = premier plan)
   * parallaxe : déplacement × z, échelle 1+(s-1)×z. Voir references/04-camera-parallaxe-3d.md */
  M.layerTransform = (cam, z = 1, origin = [540, 960]) => {
    const s = 1 + (cam.s - 1) * z;
    const tx = -cam.x * z + origin[0] * (1 - s), ty = -cam.y * z + origin[1] * (1 - s);
    return `translate(${tx}px,${ty}px) scale(${s}) rotate(${(cam.rot || 0) * z}deg)`;
  };
  /** facecam : cadre stable + dérive lente (règle Ivanzuma 2026-11-23), zoom d'accent optionnel */
  /* face = position MESURÉE du visage dans le rush ; target = où il doit apparaître.
     Règle Ivanzuma 2026-12-02 : tête toujours recadrée au centre horizontal (x = 540). */
  M.faceDrift = (t, { base = 1.10, face = [525, 760], target, accents = [], extra = 0 } = {}) => {
    let s = base + 0.012 * Math.sin(t * 0.5) + extra;
    const dx = 7 * Math.sin(t * 0.37), dy = 5 * Math.cos(t * 0.29);
    for (const a of accents) if (t >= a.t0 && t < a.t1) s += M.kf(t, [[a.t0, 0], [a.t0 + (a.ramp || 0.6), a.amp || 0.13], [a.t1, (a.amp || 0.13) * 1.12]], E.inOutCubic);
    const tg = target || [540, face[1]];
    return { s, tx: tg[0] - face[0] * s + dx, ty: tg[1] - face[1] * s + dy };
  };

  /* ---------- rendu / styles ---------- */
  /** ombre portée empilée (extrusion type 3D pour un titre) */
  M.extrude = (n, dx, dy, col, soft = 'rgba(0,0,0,.55)') => {
    const s = []; for (let i = 1; i <= n; i++) s.push(`${i * dx}px ${i * dy}px 0 ${col}`);
    s.push(`${n * dx}px ${n * dy + 10}px 30px ${soft}`); return s.join(',');
  };
  /** applique un objet style à un élément */
  M.css = (el, o) => { for (const k in o) el.style[k] = o[k]; return el; };
  M.$ = id => document.getElementById(id);

  /** logo 3D par empilement de copies (profondeur, lumière, reflet balayé) */
  M.logo3d = (src, w, h, parent, { depth = 14, step = 2.2, z = 1 } = {}) => {
    const d = document.createElement('div');
    d.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px;transform-style:preserve-3d;z-index:${z}`;
    let html = '';
    for (let i = depth; i >= 1; i--) html += `<img src="${src}" style="position:absolute;inset:0;width:100%;height:100%;transform:translateZ(${-i * step}px);filter:brightness(${0.25 + 0.02 * (depth - i)})">`;
    html += `<img src="${src}" style="position:absolute;inset:0;width:100%;height:100%"><div class="sheen" style="position:absolute;inset:0;-webkit-mask:url(${src}) 0 0/100% 100%;mask:url(${src}) 0 0/100% 100%"></div>`;
    d.innerHTML = html; (parent || document.body).appendChild(d); return d;
  };
  M.setLogo = (d, { x = 0, y = 0, s = 1, rx = 0, ry = 0, o = 1, sheen = -50 } = {}) => {
    d.style.opacity = o; d.style.transform = `translate(${x}px,${y}px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${s})`;
    d.querySelector('.sheen').style.background = `linear-gradient(110deg,transparent ${sheen - 18}%,rgba(255,255,255,.75) ${sheen}%,transparent ${sheen + 18}%)`;
  };

  /** particules déterministes (confettis, étincelles, poussière) → chaîne SVG */
  M.particles = (t, t0, { n = 60, seed = 7, x = 540, y = 960, spread = 900, up = 900, g = 1800, life = 1.6, size = [8, 18], colors = ['#ffd400', '#fff'], shape = 'rect' } = {}) => {
    const k = t - t0; if (k < 0 || k > life) return '';
    const r = M.rng(seed); let s = '';
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, v = 0.35 + r() * 0.65, sz = M.lerp(size[0], size[1], r()), c = colors[Math.floor(r() * colors.length)], spin = (r() - .5) * 900;
      const px = x + Math.cos(a) * spread * v * k, py = y - Math.sin(a) * up * v * k + 0.5 * g * k * k;
      const o = 1 - M.clamp((k - life * 0.6) / (life * 0.4));
      s += shape === 'circle' ? `<circle cx="${px}" cy="${py}" r="${sz / 2}" fill="${c}" opacity="${o}"/>` :
        `<rect x="${px}" y="${py}" width="${sz}" height="${sz * 1.6}" fill="${c}" opacity="${o}" transform="rotate(${spin * k} ${px} ${py})"/>`;
    }
    return s;
  };

  /** compteur qui « roule » vers une valeur (ease out) */
  M.countUp = (t, t0, d, to, { from = 0, dec = 0, ease = E.outExpo } = {}) => (M.lerp(from, to, ease(M.P(t, t0, d)))).toFixed(dec);

  G.M = M;
  if (typeof module !== 'undefined') module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis);
