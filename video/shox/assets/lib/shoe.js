/* Shared engine for the SHOX film.
   Every draw is a pure function of scene time: no clocks, no unseeded randomness. */
(function () {
  const S = (window.SHOE = window.SHOE || {});
  S.W = 1920;
  S.H = 1080;

  S.clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  S.lerp = (a, b, t) => a + (b - a) * t;
  S.inv = (a, b, v) => S.clamp((v - a) / (b - a));
  S.ease = {
    lin: (t) => t,
    p2in: (t) => t * t,
    p3in: (t) => t * t * t,
    p2out: (t) => 1 - (1 - t) * (1 - t),
    p3out: (t) => 1 - Math.pow(1 - t, 3),
    p4out: (t) => 1 - Math.pow(1 - t, 4),
    expoOut: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
    expoIn: (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
    inOut2: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    inOut3: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  };
  /* closed-form damped spring step response 0 -> 1 */
  S.spring = (t, zeta = 0.5, f = 3) => {
    if (t <= 0) return 0;
    const w = 2 * Math.PI * f;
    const wd = w * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + ((zeta * w) / wd) * Math.sin(wd * t));
  };
  S.rng = (seed) => () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  S.canvas = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  function scaled(src, w) {
    const h = Math.round((w * src.height) / src.width);
    const c = S.canvas(w, h);
    const x = c.getContext("2d");
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = "high";
    x.drawImage(src, 0, 0, w, h);
    return c;
  }
  function tinted(src, color, amount) {
    const c = S.canvas(src.width, src.height);
    const x = c.getContext("2d");
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = "source-atop";
    x.globalAlpha = amount;
    x.fillStyle = color;
    x.fillRect(0, 0, c.width, c.height);
    return c;
  }
  function filtered(src, filter) {
    const c = S.canvas(src.width, src.height);
    const x = c.getContext("2d");
    x.filter = filter;
    x.drawImage(src, 0, 0);
    return c;
  }

  function build(img) {
    S.img = img;
    S.IW = img.naturalWidth;
    S.IH = img.naturalHeight;
    S.AR = S.IW / S.IH;
    S.mid = scaled(img, 1176);
    S.small = scaled(S.mid, 392);
    S.tiny = scaled(S.small, 128);
    S.samp = scaled(S.mid, 588);
    S.sampData = S.samp.getContext("2d").getImageData(0, 0, S.samp.width, S.samp.height);
    S.orange = tinted(S.mid, "#ff4b14", 0.92);
    S.ink = tinted(S.mid, "#0f0f0f", 1);
    /* six brightness levels for the mosaic, two sizes each */
    S.levels = [];
    for (let k = 0; k < 6; k++) {
      const b = (0.5 + k * 0.13).toFixed(2);
      const f = `brightness(${b}) contrast(1.15)`;
      S.levels.push({ s: filtered(S.small, f), t: filtered(S.tiny, f) });
    }
    return S;
  }

  S.load = function () {
    if (S._p) return S._p;
    S._p = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const done = () => resolve(build(img));
        if (img.decode) img.decode().then(done, done);
        else done();
      };
      img.onerror = () => reject(new Error("shoe.png failed to load"));
      img.src = "assets/img/shoe.png";
    });
    return S._p;
  };

  S.ready = function (key, fn) {
    window.__hf = window.__hf || {};
    window.__hf.buildReady = window.__hf.buildReady || {};
    window.__hf.buildReady[key] = S.load().then(fn);
  };

  /* Shoe drawn with its spring columns compressed by c (0 = rest, 0.4 = crushed, <0 = stretched).
     cx: centre x, by: bottom y, w: width. The upper body rides down on the columns. */
  S.CUT = 0.6;
  S.drawSquash = function (ctx, src, cx, by, w, c, rot = 0, alpha = 1) {
    const h = w / (src.width / src.height);
    const cut = S.CUT;
    const lowH = h * (1 - cut);
    const lowHc = lowH * (1 - c);
    const bulge = 1 + 0.1 * Math.max(0, c);
    const sw = src.width,
      sh = src.height,
      scut = sh * cut;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, by);
    if (rot) ctx.rotate(rot);
    /* lower: columns */
    const lw = w * bulge;
    ctx.drawImage(src, 0, scut, sw, sh - scut, -lw / 2, -lowHc, lw, lowHc);
    /* upper: body, overlap 1px to hide the seam */
    ctx.drawImage(src, 0, 0, sw, scut + 2, -w / 2, -lowHc - h * cut, w, h * cut + 2 * (h / sh));
    ctx.restore();
    return h * cut + lowHc;
  };

  S.drawCentered = function (ctx, src, cx, cy, w, rot = 0, alpha = 1, sx = 1, sy = 1) {
    const h = w / (src.width / src.height);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    if (rot) ctx.rotate(rot);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    ctx.drawImage(src, -w / 2, -h / 2, w, h);
    ctx.restore();
  };

  /* Accumulation motion blur: average N sub-frame samples across the shutter.
     drawAt(ctx, t) draws onto a transparent canvas. Additive premultiplied sum = true average. */
  S.motionBlur = function (ctx, t, shutter, N, drawAt) {
    if (N <= 1 || shutter <= 0) {
      drawAt(ctx, t);
      return;
    }
    const W = ctx.canvas.width,
      H = ctx.canvas.height;
    if (!S._tmp || S._tmp.width !== W) {
      S._tmp = S.canvas(W, H);
      S._acc = S.canvas(W, H);
    }
    const tx = S._tmp.getContext("2d"),
      ax = S._acc.getContext("2d");
    ax.globalCompositeOperation = "source-over";
    ax.globalAlpha = 1;
    ax.clearRect(0, 0, W, H);
    ax.globalCompositeOperation = "lighter";
    ax.globalAlpha = 1 / N;
    for (let k = 0; k < N; k++) {
      tx.setTransform(1, 0, 0, 1, 0, 0);
      tx.globalAlpha = 1;
      tx.clearRect(0, 0, W, H);
      drawAt(tx, t - shutter * (k / (N - 1)));
      ax.drawImage(S._tmp, 0, 0);
    }
    ax.globalCompositeOperation = "source-over";
    ax.globalAlpha = 1;
    ctx.drawImage(S._acc, 0, 0);
  };

  /* soft contact shadow on the floor */
  S.shadow = function (ctx, cx, fy, w, lift, strength = 0.38) {
    const k = S.clamp(1 - lift / 520);
    if (k <= 0) return;
    const rw = w * (0.42 + 0.12 * k),
      rh = 26 + 10 * k;
    ctx.save();
    ctx.translate(cx, fy);
    ctx.scale(1, rh / rw);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rw);
    g.addColorStop(0, `rgba(0,0,0,${strength * k})`);
    g.addColorStop(0.55, `rgba(0,0,0,${strength * 0.45 * k})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rw, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  /* drive a scene from its own paused timeline */
  S.scene = function (id, duration, render) {
    const tl = gsap.timeline({ paused: true });
    const st = { t: 0 };
    let ok = false;
    const draw = () => {
      if (ok) render(st.t);
    };
    tl.to(st, { t: duration, duration, ease: "none", onUpdate: draw }, 0);
    S.ready(id, () => {
      ok = true;
      st.t = tl.time();
      render(st.t);
    });
    return tl;
  };
})();
