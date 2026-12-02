/* ivanzuma-motion-design — lib/effects.js
 * Compositions prêtes à l'emploi pour le moteur seek(t). Nécessite lib/motion.js (objet M) chargé avant.
 * Chaque effet : const fx = FX.nom(parent, {t0, t1, ...options}) puis, dans window.seek(t) : fx.update(t)
 *   t0 = instant d'apparition (calé sur le mot), t1 = instant de sortie. Hors [t0, t1+sortie] l'effet est invisible.
 * Un mouvement différent par composition (règle Ivanzuma 2026-11-29) : varie `enter` et `idle` d'un effet à l'autre.
 * Recettes détaillées et quand les utiliser : references/12-catalogue-effets.md
 */
(function (G) {
  'use strict';
  const M = G.M; if (!M) throw new Error('charger lib/motion.js avant lib/effects.js');
  const { P, lerp, clamp, E, on } = M;
  const FX = {};
  const W = 1080, H = 1920;
  const mk = (parent, html, css = '') => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;left:0;top:0;' + css; d.innerHTML = html; parent.appendChild(d); return d; };

  /* ---- entrées / sorties génériques d'un calque plein cadre ----
     enter : 'iris' | 'wipe' | 'whip' | 'cut' | 'blur' | 'rise'   exit : 'whip' | 'blurUp' | 'cut' | 'wipe' */
  FX.frameIn = (el, t, t0, { enter = 'iris', from = [540, 960], dir = [1, 0], d } = {}) => {
    const k = P(t, t0, d || (enter === 'whip' ? 0.24 : 0.22));
    el.style.clipPath = ''; el.style.filter = ''; let tr = '';
    if (enter === 'iris') el.style.clipPath = M.iris(t, t0, { cx: from[0], cy: from[1], d: d || 0.22 });
    else if (enter === 'wipe') el.style.clipPath = M.wipe(E.enter(k), dir[0] > 0 ? 'left' : dir[0] < 0 ? 'right' : dir[1] > 0 ? 'up' : 'down');
    else if (enter === 'whip') { const e = E.outExpo(k); tr = `translate(${dir[0] * W * (1 - e)}px,${dir[1] * H * (1 - e)}px)`; if (k < 1) el.style.filter = `blur(${28 * (1 - e)}px)`; }
    else if (enter === 'blur') { if (k < 1) el.style.filter = `blur(${14 * (1 - E.enter(k))}px)`; el.style.opacity = E.enter(k); }
    else if (enter === 'rise') { const e = E.enter(k); tr = `translateY(${(1 - e) * 220}px)`; el.style.opacity = clamp(k * 3); }
    return tr;
  };
  FX.frameOut = (el, t, t1, { exit = 'whip', dir = [-1, 0], d = 0.18 } = {}) => {
    const k = P(t, t1, d); if (k <= 0) return '';
    if (exit === 'cut') { el.style.opacity = 0; return ''; }
    if (exit === 'blurUp') { const e = E.inCubic(k); el.style.filter = `blur(${16 * e}px)`; el.style.opacity = 1 - e; return `translateY(${-160 * e}px)`; }
    if (exit === 'wipe') { el.style.clipPath = M.wipe(1 - E.inCubic(k), dir[0] < 0 ? 'right' : 'left'); return ''; }
    const e = E.inExpo(k); el.style.filter = `blur(${26 * e}px)`; return `translate(${dir[0] * W * e}px,${dir[1] * H * e}px)`;
  };

  /* ---- mouvements de maintien « bonbon pétillant » (1–3 %, un différent par image) ---- */
  FX.idle = (t, t0, kind = 'float', seed = 1) => {
    const u = t - t0;
    switch (kind) {
      case 'kenburns': return `scale(${1.01 + u * 0.012}) translate(${-u * 6}px,${-u * 3}px)`;
      case 'float': return `translate(${M.noise(u * 0.7, seed) * 6}px,${Math.sin(u * 1.6) * 5}px)`;
      case 'sway': return `rotate(${Math.sin(u * 1.3) * 0.8}deg) scale(${1.01 + Math.sin(u * 0.9) * 0.006})`;
      case 'drift': return `translate(${u * 10}px,0) scale(1.02)`;
      case 'bounce': { const s = M.spring(u, { zeta: 0.5, freq: 2.4 }); return `scale(${lerp(0.985, 1, s)})`; }
      default: return '';
    }
  };

  /* ===== 1. Insert plein écran (image d'Ivan) : entrée au choix + maintien discret ===== */
  FX.insert = (parent, { src, t0, t1, enter = 'iris', exit = 'whip', idle = 'kenburns', from, dir, fit = 'cover', bg = '#000', z = 30 }) => {
    const el = mk(parent, `<div style="position:absolute;inset:0;background:${bg}"></div><img src="${src}" style="position:absolute;inset:0;width:${W}px;height:${H}px;object-fit:${fit};transform-origin:50% 45%">`, `width:${W}px;height:${H}px;overflow:hidden;z-index:${z};opacity:0`);
    const img = el.querySelector('img');
    return { el, update(t) {
      if (!on(t, t0, t1 + 0.4)) { el.style.opacity = 0; return; }
      el.style.opacity = 1;
      const a = FX.frameIn(el, t, t0, { enter, from, dir }), b = FX.frameOut(el, t, t1, { exit });
      el.style.transform = a + ' ' + b; img.style.transform = FX.idle(t, t0, idle, 3);
    } };
  };

  /* ===== 2. Carte joueur détouré : fond flouté de la même image, détourage avec contour lumineux,
     balayage de lumière, nom, particules. src = PNG détouré fourni par Ivan. ===== */
  FX.playerCard = (parent, { src, bgSrc, name = '', accent = '#ffd400', t0, t1, z = 30, enter = 'iris', from }) => {
    const el = mk(parent, `
      <div class="bg" style="position:absolute;inset:-60px;background:${bgSrc ? `url(${bgSrc}) center/cover` : `radial-gradient(circle at 50% 38%,${accent}55,#0a0d16 70%)`};filter:blur(${bgSrc ? 18 : 0}px) brightness(.55)"></div>
      <div class="rays" style="position:absolute;left:-660px;top:-420px;width:2400px;height:2400px;border-radius:50%;background:repeating-conic-gradient(${accent}22 0 6deg,transparent 6deg 18deg);-webkit-mask:radial-gradient(circle,#000 8%,transparent 60%)"></div>
      <img class="pl" src="${src}" style="position:absolute;left:90px;top:260px;width:900px;transform-origin:50% 100%;filter:drop-shadow(0 0 0 ${accent}) drop-shadow(0 30px 40px rgba(0,0,0,.6))">
      <div class="sweep" style="position:absolute;inset:0;mix-blend-mode:overlay;-webkit-mask:url(${src}) 90px 260px/900px auto no-repeat"></div>
      <svg class="pt" width="${W}" height="${H}" style="position:absolute;inset:0"></svg>
      <div class="nm" style="position:absolute;left:0;width:${W}px;top:1520px;text-align:center;font:400 150px/1 Anton;color:#fff;-webkit-text-stroke:10px #000;paint-order:stroke fill">${name}</div>`,
      `width:${W}px;height:${H}px;overflow:hidden;z-index:${z};opacity:0;background:#0a0d16`);
    const pl = el.querySelector('.pl'), sw = el.querySelector('.sweep'), rays = el.querySelector('.rays'), nm = el.querySelector('.nm'), pt = el.querySelector('.pt');
    return { el, update(t) {
      if (!on(t, t0, t1 + 0.3)) { el.style.opacity = 0; return; }
      el.style.opacity = 1;
      const a = FX.frameIn(el, t, t0, { enter, from }), b = FX.frameOut(el, t, t1, { exit: 'blurUp' });
      el.style.transform = a + ' ' + b;
      const k = M.spring(t - t0 - 0.05, { zeta: 0.62, freq: 2.0 });
      pl.style.transform = `translateY(${(1 - k) * 260}px) scale(${lerp(0.9, 1, k) + (t - t0) * 0.01})`;
      const glow = 6 + 4 * Math.sin((t - t0) * 3);
      pl.style.filter = `drop-shadow(0 0 ${glow}px ${'#fff'}) drop-shadow(0 0 ${glow * 3}px ${'#fff'}) drop-shadow(0 30px 40px rgba(0,0,0,.6))`;
      const ks = P(t, t0 + 0.35, 0.7);
      sw.style.background = `linear-gradient(115deg,transparent ${lerp(-30, 130, ks) - 12}%,rgba(255,255,255,.9) ${lerp(-30, 130, ks)}%,transparent ${lerp(-30, 130, ks) + 12}%)`;
      rays.style.transform = `rotate(${(t - t0) * 14}deg)`;
      const kn = E.enter(P(t, t0 + 0.25, 0.35));
      nm.style.opacity = kn; nm.style.transform = `translateY(${(1 - kn) * 60}px) scale(${lerp(1.25, 1, kn)})`; nm.style.letterSpacing = `${lerp(30, 2, kn)}px`;
      pt.innerHTML = M.particles(t, t0 + 0.15, { n: 40, seed: 11, x: 540, y: 1300, spread: 700, up: 1300, g: 1500, life: 1.4, colors: [accent, '#fff'] });
    } };
  };

  /* ===== 3. Logos 3D en duel au-dessus de la tête (zone y 40–460) — « VS » qui claque ===== */
  FX.logoDuel = (parent, { a, b, t0, tb, t1, size = 240, y = 120, z = 22, vs = 'VS' }) => {
    const el = mk(parent, `<div class="vs" style="position:absolute;width:300px;text-align:center;font:400 120px/1 Anton;color:#ffd400;-webkit-text-stroke:9px #000;paint-order:stroke fill">${vs}</div>`, `width:${W}px;height:600px;z-index:${z};perspective:1100px;opacity:0`);
    const la = M.logo3d(a, size, size, el), lb = M.logo3d(b, size, size, el), v = el.querySelector('.vs');
    tb = tb ?? t0 + 0.35;
    return { el, update(t) {
      if (!on(t, t0, t1 + 0.3)) { el.style.opacity = 0; return; }
      el.style.opacity = 1;
      const out = E.inCubic(P(t, t1, 0.28));
      const ka = E.outBack(1.6)(P(t, t0, 0.45)), kb = E.outBack(1.6)(P(t, tb, 0.45));
      M.setLogo(la, { x: 130 - out * 600, y: y + Math.sin(t * 2.2) * 6, s: ka * 0.95, ry: lerp(-90, 0, E.enter(P(t, t0, 0.5))) + Math.sin(t * 1.6) * 14, rx: 4, o: ka > 0.01 ? 1 : 0, sheen: lerp(-20, 130, P(t, t0 + 0.2, 0.9)) });
      M.setLogo(lb, { x: W - 130 - size + out * 600, y: y + Math.sin(t * 2 + 1) * 6, s: kb * 0.95, ry: lerp(90, 0, E.enter(P(t, tb, 0.5))) + Math.sin(t * 1.7) * 14, rx: 4, o: kb > 0.01 ? 1 : 0, sheen: lerp(-20, 130, P(t, tb + 0.2, 0.9)) });
      const kv = E.outBack(2.2)(P(t, Math.max(t0, tb) + 0.12, 0.3)), sh = M.shake(t, Math.max(t0, tb) + 0.12, 0.3, 10);
      v.style.opacity = kv > 0.01 ? 1 - out : 0; v.style.textShadow = M.extrude(8, 0, 3, '#6b5600');
      v.style.transform = `translate(${390 + sh[0]}px,${y + size / 2 - 60 + sh[1]}px) scale(${kv}) rotate(${-6 + sh[2]}deg)`;
    } };
  };

  /* ===== 4. Carte 3D qui se retourne (A → B), au-dessus de la tête ===== */
  FX.flipCard = (parent, { front, back, tFlip, t0, t1, label = '', ring = '#ffd400', y = 70, z = 22 }) => {
    const face = (src, rot, col) => `<div style="position:absolute;inset:0;border-radius:50%;overflow:hidden;backface-visibility:hidden;border:9px solid ${col};background:radial-gradient(#3b4a66,#0c1220);transform:rotateY(${rot}deg)"><img src="${src}" style="position:absolute;inset:-4%;width:108%;height:108%;object-fit:cover"></div>`;
    const el = mk(parent, `<div class="c" style="position:absolute;width:380px;height:380px;transform-style:preserve-3d">${face(front, 0, '#e42c2c')}${face(back, 180, ring)}</div>
      <div class="tg" style="position:absolute;height:84px;padding:0 30px;border-radius:18px;background:#fff;font:900 48px/84px Montserrat;color:#0d1424;white-space:nowrap;box-shadow:0 14px 40px rgba(0,0,0,.5)">${label}</div>`, `width:${W}px;height:600px;z-index:${z};perspective:1400px;opacity:0`);
    const c = el.querySelector('.c'), tg = el.querySelector('.tg');
    return { el, update(t) {
      if (!on(t, t0, t1 + 0.2)) { el.style.opacity = 0; return; }
      el.style.opacity = 1;
      const k = E.outBack(1.7)(P(t, t0, 0.35)), out = E.inCubic(P(t, t1, 0.16)), f = E.inOutCubic(P(t, tFlip, 0.32)) * 180;
      c.style.transform = `translate(${W / 2 - 190}px,${y + Math.sin(t * 3) * 6}px) rotateY(${f + Math.sin(t * 2) * 6}deg) scale(${k * (1 - out)})`;
      const kt = E.enter(P(t, tFlip + 0.05, 0.22));
      tg.style.opacity = label ? kt * (1 - out) : 0; tg.style.transform = `translate(${W / 2 - tg.offsetWidth / 2}px,${lerp(y + 400, y + 330, kt)}px) skewX(-8deg)`;
    } };
  };

  /* ===== 5. Tampon / mot choc qui claque (avec secousse) — pour un verdict (« ABSURDE », « VIRÉ ») ===== */
  FX.stamp = (parent, { text, t0, t1, color = '#ff2a2a', x = W / 2, y = 300, rot = -10, size = 130, z = 40 }) => {
    const el = mk(parent, `<div style="font:400 ${size}px/1 Anton;color:${color};border:12px solid ${color};border-radius:20px;padding:10px 34px 4px;letter-spacing:4px;white-space:nowrap;background:rgba(255,255,255,.06);-webkit-mask:repeating-radial-gradient(circle at 30% 40%,#000 0 7px,rgba(0,0,0,.82) 8px 9px)">${text}</div>`, `z-index:${z};opacity:0`);
    const box = el.firstChild;
    return { el, update(t) {
      if (!on(t, t0, t1 + 0.2)) { el.style.opacity = 0; return; }
      const k = E.outCubic(P(t, t0, 0.11)), out = P(t, t1, 0.15), sh = M.shake(t, t0 + 0.08, 0.35, 14);
      el.style.opacity = t >= t0 ? 1 - out : 0;
      el.style.transform = `translate(${x - box.offsetWidth / 2 + sh[0]}px,${y - box.offsetHeight / 2 + sh[1]}px) rotate(${rot}deg) scale(${lerp(2.4, 1, k)})`;
    } };
  };

  /* ===== 6. Statistique qui roule (chiffre fourni par Ivan uniquement) ===== */
  FX.stat = (parent, { value, dec = 0, suffix = '', label = '', t0, t1, tLand, accent = '#26fa0b', y = 150, z = 24 }) => {
    const el = mk(parent, `<div class="n" style="position:absolute;width:${W}px;text-align:center;font:400 230px/1 Anton;color:#fff;-webkit-text-stroke:12px #000;paint-order:stroke fill"></div>
      <div class="l" style="position:absolute;width:${W}px;text-align:center;font:900 54px/1 Montserrat;color:${accent};-webkit-text-stroke:8px #000;paint-order:stroke fill;letter-spacing:2px">${label}</div>`, `width:${W}px;height:700px;z-index:${z};opacity:0`);
    const n = el.querySelector('.n'), l = el.querySelector('.l'); tLand = tLand ?? t0 + 0.6;
    return { el, update(t) {
      if (!on(t, t0, t1 + 0.2)) { el.style.opacity = 0; return; }
      const out = E.inCubic(P(t, t1, 0.18)); el.style.opacity = 1 - out;
      n.textContent = M.countUp(t, t0, tLand - t0, value, { dec }) + suffix;
      const land = P(t, tLand, 0.25), pop = land > 0 && land < 1 ? 1 + 0.12 * Math.sin(land * Math.PI) : 1;
      n.style.transform = `translateY(${y + (1 - E.enter(P(t, t0, 0.3))) * 80}px) scale(${pop})`;
      n.style.color = t >= tLand ? accent : '#fff';
      const kl = E.enter(P(t, tLand, 0.25)); l.style.opacity = kl; l.style.transform = `translateY(${y + 250 + (1 - kl) * 30}px)`;
    } };
  };

  /* ===== 7. Panneaux d'une image partagée (avant/après, deux époques) avec parallaxe ===== */
  FX.splitPanels = (parent, { src, split = 0.47, t0, t2, t1, z = 30 }) => {
    const sy = Math.round(H * split);
    const el = mk(parent, `<div class="p1" style="position:absolute;width:${W}px;height:${sy}px;overflow:hidden"><img class="i1" src="${src}" style="position:absolute;width:${W}px;height:${H}px;object-fit:cover"></div>
      <div class="p2" style="position:absolute;top:${sy}px;width:${W}px;height:${H - sy}px;overflow:hidden"><img class="i2" src="${src}" style="position:absolute;top:${-sy}px;width:${W}px;height:${H}px;object-fit:cover"></div>
      <div class="bar" style="position:absolute;top:${sy - 6}px;width:${W}px;height:12px;background:#ffd400;box-shadow:0 0 30px #ffd400;transform-origin:0 50%"></div>`, `width:${W}px;height:${H}px;overflow:hidden;z-index:${z};opacity:0;background:radial-gradient(circle,#1b2233,#05070c 75%)`);
    const p1 = el.querySelector('.p1'), p2 = el.querySelector('.p2'), i1 = el.querySelector('.i1'), i2 = el.querySelector('.i2'), bar = el.querySelector('.bar');
    return { el, update(t) {
      if (!on(t, t0, t1 + 0.25)) { el.style.opacity = 0; return; }
      el.style.opacity = 1;
      const k1 = E.enter(P(t, t0, 0.24)), k2 = E.enter(P(t, t2, 0.24)), out = E.inCubic(P(t, t1, 0.2));
      p1.style.transform = `translate(${(1 - k1) * -W - out * W}px,${lerp((H - sy) / 2, 0, k2)}px)`;
      p2.style.transform = `translateX(${(1 - k2) * W + out * W}px)`;
      p1.style.filter = k1 < 1 || out > 0 ? `blur(${(1 - k1 + out) * 12}px)` : '';
      p2.style.filter = k2 < 1 || out > 0 ? `blur(${(1 - k2 + out) * 12}px)` : '';
      i1.style.transform = `translate(${-(t - t0) * 6}px,0) scale(1.03)`; i2.style.transform = `translate(${(t - t2) * 6}px,0) scale(1.03)`;
      bar.style.transform = `scaleX(${E.enter(P(t, t2, 0.3))})`; bar.style.opacity = 1 - out;
    } };
  };

  /* ===== 8. Flèche / annotation qui se dessine (tactique, désigner un joueur) ===== */
  FX.drawArrow = (parent, { d, t0, t1, dur = 0.45, color = '#ffd400', width = 14, z = 35, head = true }) => {
    const el = mk(parent, `<svg width="${W}" height="${H}"><defs><marker id="ah${t0}" markerWidth="5" markerHeight="5" refX="2.5" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 z" fill="${color}"/></marker></defs>
      <path d="${d}" fill="none" stroke="#000" stroke-width="${width + 10}" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1" opacity=".55"/>
      <path class="p" d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1" ${head ? `marker-end="url(#ah${t0})"` : ''} style="filter:drop-shadow(0 0 10px ${color})"/></svg>`, `z-index:${z};opacity:0`);
    const ps = el.querySelectorAll('path[pathLength]');
    return { el, update(t) {
      if (!on(t, t0, t1 + 0.2)) { el.style.opacity = 0; return; }
      el.style.opacity = 1 - P(t, t1, 0.15);
      const k = E.inOutCubic(P(t, t0, dur)); ps.forEach(p => p.style.strokeDashoffset = 1 - k);
      el.querySelector('.p').setAttribute('marker-end', k > 0.97 && head ? `url(#ah${t0})` : '');
    } };
  };

  /* ===== 9. Projecteur : assombrit une image sauf un cercle (désigner un joueur dans une photo d'équipe) ===== */
  FX.spotlight = (parent, { t0, t1, cx, cy, r = 160, z = 31 }) => {
    const el = mk(parent, '', `width:${W}px;height:${H}px;z-index:${z};opacity:0`);
    return { el, update(t) {
      if (!on(t, t0, t1 + 0.2)) { el.style.opacity = 0; return; }
      const k = E.enter(P(t, t0, 0.35)); el.style.opacity = k * (1 - P(t, t1, 0.15));
      const rr = lerp(r * 3, r, k);
      el.style.background = `radial-gradient(circle ${rr}px at ${cx}px ${cy}px,transparent 0 ${rr * 0.92}px,rgba(255,212,0,.9) ${rr * 0.94}px ${rr}px,rgba(0,0,0,.72) ${rr + 2}px)`;
    } };
  };

  /* ===== 10. Flash + secousse caméra sur impact (à combiner avec un insert en coupe sèche) ===== */
  FX.impact = (t, t0, flashEl, { flash = 0.55, d = 0.1 } = {}) => { if (flashEl) flashEl.style.opacity = on(t, t0, t0 + d) ? flash * (1 - P(t, t0, d)) : 0; return M.shake(t, t0, 0.4, 18); };

  /* ===== 11. Titre d'accroche cinétique (mots qui entrent un par un, flou → net) ===== */
  FX.kineticTitle = (parent, { lines, t0, t1, y = 110, size = 118, colors = ['#fff', '#ffd400'], gap = 0.09, z = 60, enter = 'blur' }) => {
    const el = mk(parent, lines.map((ln, i) => `<div style="text-align:center;font:400 ${size}px/1.04 Anton;color:${colors[i % colors.length]};-webkit-text-stroke:10px #000;paint-order:stroke fill">${ln.split(' ').map(w => `<span style="display:inline-block;margin:0 .12em">${w}</span>`).join('')}</div>`).join(''), `width:${W}px;top:${y}px;z-index:${z};opacity:0`);
    const spans = [...el.querySelectorAll('span')];
    return { el, update(t) {
      if (!on(t, t0, t1 + 0.3)) { el.style.opacity = 0; return; }
      el.style.opacity = 1; const out = P(t, t1, 0.25);
      spans.forEach((s, i) => {
        const k = E.enter(P(t, t0 + i * gap, 0.2));
        s.style.opacity = k * (1 - E.inCubic(clamp(out * 1.6 - i * 0.08)));
        s.style.filter = k < 1 || out > 0 ? `blur(${(1 - k) * 10 + out * 10}px)` : '';
        s.style.transform = enter === 'slam' ? `scale(${lerp(2.2, 1, k)})` : `translateY(${(1 - k) * 30 - out * 60}px)`;
      });
    } };
  };

  G.FX = FX;
})(typeof window !== 'undefined' ? window : globalThis);
