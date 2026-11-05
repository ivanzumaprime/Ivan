'use strict';
// WebGL2 2.5D scene renderer: depth-displaced layer meshes + DOF + motion blur + particles + transitions + glare.
const OUT_W = 1080, OUT_H = 1920, FPS = 60;

class Engine {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: true, premultipliedAlpha: false });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no EXT_color_buffer_float');
    gl.getExtension('OES_texture_float_linear');
    gl.getExtension('EXT_float_blend');
    const P = (vs, fs) => this.program(vs, fs);
    this.p = {
      layer: P(SH.layerVS, SH.layerFS), dofPrep: P(SH.fsVS, SH.dofPrep), dofBlur: P(SH.fsVS, SH.dofBlur), dofComp: P(SH.fsVS, SH.dofComp),
      mblur: P(SH.fsVS, SH.mblur), fill: P(SH.fsVS, SH.fill), part: P(SH.partVS, SH.partFS), combine: P(SH.fsVS, SH.combine), portal: P(SH.portalVS, SH.portal),
      bright: P(SH.fsVS, SH.bright), down: P(SH.fsVS, SH.down), up: P(SH.fsVS, SH.up), glare: P(SH.fsVS, SH.glare),
      final: P(SH.fsVS, SH.final), copy: P(SH.fsVS, SH.copy),
    };
    this.vaoEmpty = gl.createVertexArray();
    this.slots = [this.makeSlot(), this.makeSlot()];
    this.comb = this.target(OUT_W, OUT_H, gl.RGBA16F, true);
    this.mask = this.target(OUT_W, OUT_H, gl.RGBA8, false);
    this.bloom = [];
    let w = OUT_W >> 1, h = OUT_H >> 1;
    for (let i = 0; i < 6; i++) { this.bloom.push(this.target(w, h, gl.RGBA16F, false)); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); }
    this.bloomUp = this.bloom.map(b => this.target(b.w, b.h, gl.RGBA16F, false));
    this.glareT = this.target(OUT_W >> 2, OUT_H >> 2, gl.RGBA16F, false);
    this.black = this.texFromData(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    this.initParticles();
    this.pixels = new Uint8Array(OUT_W * OUT_H * 4);
  }

  // ---------------------------------------------------------------- GL helpers
  program(vs, fs) {
    const gl = this.gl;
    const mk = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n'));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, info.name); }
    return { p, u };
  }
  texFromData(w, h, ifmt, fmt, type, data, filter) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter || gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  target(w, h, ifmt, mip, withAux, withDepth) {
    const gl = this.gl;
    const mkTex = (f) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      const levels = mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
      gl.texStorage2D(gl.TEXTURE_2D, levels, f, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    const tex = mkTex(ifmt);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const o = { w, h, tex, fb, mip };
    if (withAux) {
      o.aux = mkTex(gl.RGBA16F);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, o.aux, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    }
    if (withDepth) {
      const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo incomplete ' + st);
    // a second FBO on the colour texture alone (for compositing on top without touching aux)
    if (withAux) {
      o.fbColor = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, o.fbColor);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return o;
  }
  makeSlot() {
    const gl = this.gl;
    return {
      scene: this.target(OUT_W, OUT_H, gl.RGBA16F, true, true, true),
      fill: this.target(OUT_W, OUT_H, gl.RGBA16F, false),
      half0: this.target(OUT_W >> 1, OUT_H >> 1, gl.RGBA16F, false),
      half1: this.target(OUT_W >> 1, OUT_H >> 1, gl.RGBA16F, false),
      dof: this.target(OUT_W, OUT_H, gl.RGBA16F, false),
      result: this.target(OUT_W, OUT_H, gl.RGBA16F, true),
    };
  }
  bindTex(unit, tex) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); }
  fullscreen(prog, dst, uniforms, texs) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fb : null);
    gl.viewport(0, 0, dst ? dst.w : OUT_W, dst ? dst.h : OUT_H);
    gl.useProgram(prog.p);
    let unit = 0;
    for (const k in texs || {}) { this.bindTex(unit, texs[k]); gl.uniform1i(prog.u[k], unit); unit++; }
    this.setU(prog, uniforms);
    gl.bindVertexArray(this.vaoEmpty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  setU(prog, uniforms) {
    const gl = this.gl;
    for (const k in uniforms || {}) {
      const loc = prog.u[k]; if (loc === undefined || loc === null) continue;
      const v = uniforms[k];
      if (typeof v === 'number') { if (k === 'uMode' || k === 'uShape') gl.uniform1i(loc, v); else gl.uniform1f(loc, v); }
      else if (v.length === 2) gl.uniform2fv(loc, v);
      else if (v.length === 3) gl.uniform3fv(loc, v);
      else if (v.length === 4) gl.uniform4fv(loc, v);
      else if (v.length === 16) gl.uniformMatrix4fv(loc, false, v);
    }
  }

  // ---------------------------------------------------------------- particles
  initParticles() {
    const gl = this.gl, N = 4000;
    this.partVAO = gl.createVertexArray();
    gl.bindVertexArray(this.partVAO);
    const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const seeds = new Float32Array(N * 4);
    for (let i = 0; i < N * 4; i++) seeds[i] = hash(i * 1.618 + 0.5);
    const sb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, sb);
    gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);
    gl.bindVertexArray(null);
    this.partMax = N;
  }

  // ---------------------------------------------------------------- scene loading
  async loadScene(def, base) {
    const gl = this.gl;
    const meta = await (await fetch(`${base}/${def.dir}/meta.json`)).json();
    const sc = new SceneRT(def, meta);
    const jobs = meta.layers.map(async (L) => {
      const opt = (def.layers && def.layers[L.name]) || {};
      const blob = await (await fetch(`${base}/${def.dir}/${L.img}`)).blob();
      const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' });
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      bmp.close && bmp.close();
      const disp = new Float32Array(await (await fetch(`${base}/${def.dir}/${L.disp}`)).arrayBuffer());
      const dtex = this.texFromData(L.dw, L.dh, gl.R16F, gl.RED, gl.FLOAT, disp);
      const step = opt.step || (L.name === 'bg' ? 4 : 3);
      const mesh = this.grid(Math.max(2, Math.ceil(L.dw / step) + 1), Math.max(2, Math.ceil(L.dh / step) + 1));
      return { L, opt, tex, dtex, disp, mesh };
    });
    sc.layers = await Promise.all(jobs);
    sc.env = sc.layers[0].tex;
    return sc;
  }
  unloadScene(sc) {
    const gl = this.gl;
    for (const l of sc.layers) { gl.deleteTexture(l.tex); gl.deleteTexture(l.dtex); gl.deleteVertexArray(l.mesh.vao); gl.deleteBuffer(l.mesh.vb); gl.deleteBuffer(l.mesh.ib); }
    sc.layers = [];
  }
  grid(cols, rows) {
    const gl = this.gl;
    const v = new Float32Array(cols * rows * 2);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { v[(y * cols + x) * 2] = x / (cols - 1); v[(y * cols + x) * 2 + 1] = y / (rows - 1); }
    const idx = new Uint32Array((cols - 1) * (rows - 1) * 6);
    let k = 0;
    for (let y = 0; y < rows - 1; y++) for (let x = 0; x < cols - 1; x++) {
      const a = y * cols + x, b = a + 1, c = a + cols, d = c + 1;
      // alternate the diagonal to avoid directional bias
      if ((x + y) & 1) { idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; }
      else { idx[k++] = a; idx[k++] = c; idx[k++] = d; idx[k++] = a; idx[k++] = d; idx[k++] = b; }
    }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vb, ib, count: idx.length };
  }

  // ---------------------------------------------------------------- per scene rendering
  renderScene(slot, sc, t) {
    const gl = this.gl, def = sc.def;
    window.PT0 = performance.now();
    const sh = (def.shutter !== undefined ? def.shutter : 0.5) / FPS / 2;
    const P = sc.camAt(t), Pp = sc.camAt(t - sh), Pn = sc.camAt(t + sh);
    const C = sc.cam(P), Cp = sc.cam(Pp), Cn = sc.cam(Pn);
    sc.lastCam = C;
    const fx = sc.fxAt(t);
    // ---- layers
    gl.bindFramebuffer(gl.FRAMEBUFFER, slot.scene.fb);
    gl.viewport(0, 0, OUT_W, OUT_H);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
    gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]);
    gl.clearBufferfv(gl.DEPTH, 0, [1]);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const pr = this.p.layer;
    gl.useProgram(pr.p);
    gl.uniform1i(pr.u.uTex, 0); gl.uniform1i(pr.u.uDisp, 1); gl.uniform1i(pr.u.uEnv, 2);
    this.bindTex(2, sc.env);
    const nL = sc.layers.length;
    const common = {
      uSrc: [sc.W, sc.H], uTan: [sc.tanX, sc.tanY], uZab: [sc.za, sc.zb], uVP: C.VP, uVPp: Cp.VP, uVPn: Cn.VP,
      uTime: [t, t - sh, t + sh], uRes: [OUT_W, OUT_H], uEye: C.eye,
    };
    this.setU(pr, common);
    sc.layers.forEach((ly, k) => {
      const o = ly.opt, L = ly.L;
      const st = o.anim ? o.anim(t, sc) : {};
      if (o.hide || st.hide) return;
      const al = st.alpha !== undefined ? st.alpha : 1;
      if (al <= 0.001) return;
      gl.depthRange(1 - (k + 1) / (nL + 1), 1 - k / (nL + 1));
      const mod = o.xf ? o.xf(t, sc) : M.ident();
      const modp = o.xf ? o.xf(t - sh, sc) : mod, modn = o.xf ? o.xf(t + sh, sc) : mod;
      const g = st.gain || o.gain || 1;
      const gain = Array.isArray(g) ? g : [g, g, g];
      const sw = st.sweep || [1, 0, 9, 0.1, 0, 0, 1, 40];
      const sky = o.sky !== undefined ? o.sky : L.name === 'bg';
      this.setU(pr, sky ? { uVP: C.VPbg, uVPp: Cp.VPbg, uVPn: Cn.VPbg } : { uVP: C.VP, uVPp: Cp.VP, uVPn: Cn.VP });
      this.setU(pr, {
        uRect: L.rect, uRel: o.flat !== undefined ? [o.flat, 0, 0] : [L.median, o.relief !== undefined ? o.relief : 1, o.offset || 0],
        uMod: mod, uModp: modp, uModn: modn,
        uCloth: o.cloth ? o.cloth.p : [0, 1, 0, 0], uPole: o.cloth ? o.cloth.pole : [0, 0, 1, 1],
        uRip: st.rip || [0, 0, 0, 0], uRip2: st.rip2 || [1, 1, 0, 1],
        uNormals: o.metal ? 1 : 0,
        uAlpha: al, uGain: gain.map(x => x * (fx.exposure || 1)), uMetal: o.metal || 0,
        uSweep: sw.slice(0, 4), uSweep2: sw.slice(4, 8), uGlow: st.glow || [0, 0, 0, 0], uScan: st.scan || [0, 0, 0, 0],
        uRevL: st.revL || [0, 0, 1, 1], uRevP: st.revP || [-1, 0.05],
      });
      this.bindTex(0, ly.tex); this.bindTex(1, ly.dtex);
      gl.bindVertexArray(ly.mesh.vao);
      gl.drawElements(gl.TRIANGLES, ly.mesh.count, gl.UNSIGNED_INT, 0);
    });
    gl.depthRange(0, 1);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    if (window.PROFILE) { gl.finish(); console.log(' layers ms', (performance.now() - window.PT0).toFixed(0)); }
    // ---- fill pixels not covered by any layer from their surroundings (mip push-pull), never black
    gl.bindTexture(gl.TEXTURE_2D, slot.scene.tex); gl.generateMipmap(gl.TEXTURE_2D);
    this.fullscreen(this.p.fill, slot.fill, {}, { uCol: slot.scene.tex });
    // ---- depth of field
    const ap = P.ap || 0;
    let src = slot.fill.tex;
    if (ap > 0.3) {
      const focus = C.focus;
      const maxC = Math.min(30, ap * 2.2);
      this.fullscreen(this.p.dofPrep, slot.half0, { uFocus: [focus, ap, maxC, 0] }, { uCol: slot.fill.tex, uAux: slot.scene.aux });
      this.fullscreen(this.p.dofBlur, slot.half1, { uPx: [1 / slot.half0.w, 1 / slot.half0.h], uMax: maxC * 0.5 }, { uSrc: slot.half0.tex });
      this.fullscreen(this.p.dofComp, slot.dof, {}, { uCol: slot.fill.tex, uBlur: slot.half1.tex });
      src = slot.dof.tex;
    }
    if (window.PROFILE) { gl.finish(); console.log(' dof ms', (performance.now() - window.PT0).toFixed(0)); }
    // ---- motion blur
    this.fullscreen(this.p.mblur, slot.result, { uPx: [1 / OUT_W, 1 / OUT_H], uScale: fx.mbScale !== undefined ? fx.mbScale : 1 }, { uCol: src, uAux: slot.scene.aux });
    // ---- particles on top (depth-tested against the scene, self-blurred)
    if (def.particles) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, slot.result.fb);
      gl.viewport(0, 0, OUT_W, OUT_H);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const pp = this.p.part;
      gl.useProgram(pp.p);
      this.bindTex(0, slot.scene.aux); gl.uniform1i(pp.u.uAux, 0);
      gl.bindVertexArray(this.partVAO);
      for (const em of def.particles) {
        const e = typeof em === 'function' ? em(t, sc) : em;
        if (!e || e.alpha <= 0) continue;
        const ctr = sc.unproj(e.c[0], e.c[1], e.c[2]);
        const n = Math.min(this.partMax, e.n);
        this.setU(pp, {
          uVP: C.VP, uVPp: Cp.VP, uVPn: Cn.VP, uTime: [t + (e.t0 || 0), t - sh + (e.t0 || 0), t + sh + (e.t0 || 0)], uC: ctr, uSz: e.size,
          uP: [e.fall || 0, e.sway || 0, e.sz || 0.02, e.spin || 6], uF: [C.focus, ap, Math.min(30, ap * 2.2), e.type || 0],
          uWind: e.wind || [0, 0, 0], uRes: [OUT_W, OUT_H], uCount: n, uAlpha: e.alpha !== undefined ? e.alpha : 1, uBright: e.bright || 1,
        });
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
      }
      gl.disable(gl.BLEND);
    }
    return { C, fx };
  }

  renderPortal(sc, t, portal) {
    const gl = this.gl;
    const C = sc.cam(sc.camAt(t));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mask.fb);
    gl.viewport(0, 0, OUT_W, OUT_H);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
    const pr = this.p.portal;
    gl.useProgram(pr.p);
    const ly = sc.layers.find(l => l.L.name === portal.layer);
    const L = ly.L, o = ly.opt;
    this.setU(pr, {
      uRect: L.rect, uSrc: [sc.W, sc.H], uTan: [sc.tanX, sc.tanY], uZab: [sc.za, sc.zb], uRel: o.flat !== undefined ? [o.flat, 0, 0] : [L.median, o.relief !== undefined ? o.relief : 1, o.offset || 0],
      uVP: C.VP, uMod: o.xf ? o.xf(t, sc) : M.ident(), uShape: portal.shape || 0, uRectE: portal.ellipse || [0, 0, 1, 1], uFeather: portal.feather || 0.2,
    });
    this.bindTex(0, ly.tex); gl.uniform1i(pr.u.uTex, 0);
    this.bindTex(1, ly.dtex); gl.uniform1i(pr.u.uDisp, 1);
    gl.bindVertexArray(ly.mesh.vao);
    gl.drawElements(gl.TRIANGLES, ly.mesh.count, gl.UNSIGNED_INT, 0);
    gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
  }

  // ---------------------------------------------------------------- frame composition
  compose(aSlot, bSlot, tr, p, fx, flip) {
    const gl = this.gl;
    let mode = 0, par = [0, 0, 0, 0];
    if (bSlot) { mode = tr.mode; par = tr.par || [0.25, 1.5, 0, 0]; }
    if (mode === 1 || mode === 2) { gl.bindTexture(gl.TEXTURE_2D, aSlot.result.tex); gl.generateMipmap(gl.TEXTURE_2D); }
    this.fullscreen(this.p.combine, this.comb, { uMode: mode, uP: p, uPar: par, uPar2: tr && tr.par2 || [0, 0, 0, 0] },
      { uA: aSlot.result.tex, uB: bSlot ? bSlot.result.tex : this.black, uMask: this.mask.tex });
    // bloom
    const b = this.bloom, bu = this.bloomUp;
    this.fullscreen(this.p.bright, b[0], { uThr: fx.bloomThr !== undefined ? fx.bloomThr : 0.9, uPx: [0.5 / OUT_W, 0.5 / OUT_H] }, { uSrc: this.comb.tex });
    for (let i = 1; i < b.length; i++) this.fullscreen(this.p.down, b[i], { uPx: [1 / b[i - 1].w, 1 / b[i - 1].h] }, { uSrc: b[i - 1].tex });
    let cur = b[b.length - 1];
    for (let i = b.length - 2; i >= 0; i--) {
      this.fullscreen(this.p.up, bu[i], { uPx: [1 / cur.w, 1 / cur.h], uW: 1.0 }, { uSrc: cur.tex, uBase: b[i].tex });
      cur = bu[i];
    }
    // glare (star streaks + light shafts) from the quarter-res bright pass
    const star = fx.star || [0, 0, 0, 4], rays = fx.rays || [0.5, 0.5, 0, 0.96];
    if (star[0] > 0 || rays[2] > 0) this.fullscreen(this.p.glare, this.glareT, { uPx: [1 / this.glareT.w, 1 / this.glareT.h], uStar: star, uRays: rays }, { uSrc: b[1].tex });
    else { gl.bindFramebuffer(gl.FRAMEBUFFER, this.glareT.fb); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    const gr = fx.grade || [1, 1, 1, 0.25];
    this.fullscreen(this.p.final, null, {
      uBloomW: fx.bloom !== undefined ? fx.bloom : 0.35, uGlareW: 1, uGrade: gr, uTint: fx.tint || [1, 1, 1], uLift: fx.lift || [0, 0, 0],
      uLens: [fx.ca || 0, fx.grain !== undefined ? fx.grain : 0.012, fx.frame || 0, flip ? 1 : 0], uRes: [OUT_W, OUT_H], uFade: fx.fade !== undefined ? fx.fade : 1,
    }, { uSrc: this.comb.tex, uBloom: bu[0].tex, uGlare: this.glareT.tex });
  }

  readPixels() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, OUT_W, OUT_H, gl.RGBA, gl.UNSIGNED_BYTE, this.pixels);
    return this.pixels;
  }
}

// ------------------------------------------------------------------ scene runtime
class SceneRT {
  constructor(def, meta) {
    this.def = def; this.meta = meta; this.W = meta.W; this.H = meta.H;
    const F0 = def.F0 * Math.PI / 180;
    this.tanY = Math.tan(F0 / 2); this.tanX = this.tanY * meta.W / meta.H;
    this.za = 1 / def.zNear - 1 / def.zFar; this.zb = 1 / def.zFar;
    this._keys = null;
  }
  layer(name) { return this.layers.find(l => l.L.name === name); }
  // disparity (relief-adjusted) of a layer at a source pixel
  dn(name, px, py) {
    const ly = this.layer(name); const L = ly.L, o = ly.opt;
    const x = Math.round(M.clamp(px - L.rect[0], 0, L.dw - 1)), y = Math.round(M.clamp(py - L.rect[1], 0, L.dh - 1));
    const d = ly.disp[y * L.dw + x];
    if (o.flat !== undefined) return o.flat;
    const rel = o.relief !== undefined ? o.relief : 1;
    return L.median + rel * (d - L.median) + (o.offset || 0);
  }
  z(dn) { return 1 / Math.max(dn * this.za + this.zb, 1e-4); }
  unproj(px, py, dn) {
    const z = this.z(dn);
    return [(px / this.W - 0.5) * 2 * this.tanX * z, (0.5 - py / this.H) * 2 * this.tanY * z, -z];
  }
  // continuous camera: the scene's procedural rig evaluated at time t, plus the synchronized transition
  // offsets injected by the timeline (both are pure functions of time -> motion blur sees the true motion)
  camAt(t) {
    if (!this._rig) this._rig = this.def.camera(this);
    const k = this._rig(t);
    const o = this.camOffset ? this.camOffset(t) : null;
    if (o) k.off = o;
    return k;
  }
  fxAt(t) { return this.def.fx ? this.def.fx(t, this) : {}; }
  // rig output -> matrices. p: {eyeW, tgtW, roll, fov, ap, fW, off: {push, dyaw, dpitch, droll, dfov, lift}}
  cam(p) {
    const T = p.tgtW;
    let eye = p.eyeW.slice();
    const off = p.off || {};
    let fwd = M.norm(M.sub(T, eye));
    const zT = Math.max(0.5, -T[2]);
    // transition offsets: dolly along the view axis, then rotate the view about the eye
    if (off.push) eye = M.add(eye, M.mul(fwd, off.push * zT));
    if (off.lift) eye = M.add(eye, [0, off.lift * zT, 0]);
    if (off.dyaw || off.dpitch) {
      const yw = Math.atan2(fwd[0], -fwd[2]) + (off.dyaw || 0) * DEG;
      const pt = Math.asin(M.clamp(fwd[1], -1, 1)) + (off.dpitch || 0) * DEG;
      fwd = [Math.sin(yw) * Math.cos(pt), Math.sin(pt), -Math.cos(yw) * Math.cos(pt)];
    }
    const tgt = M.add(eye, fwd);
    const roll = ((p.roll || 0) + (off.droll || 0)) * DEG;
    const right = M.norm(M.cross(fwd, [0, 1, 0]));
    const up0 = M.cross(right, fwd);
    const up = M.add(M.mul(up0, Math.cos(roll)), M.mul(right, Math.sin(roll)));
    const view = M.lookAt(eye, tgt, up);
    const fov = M.clamp((p.fov || this.def.F0) + (off.dfov || 0), 8, 120) * DEG;
    const proj = M.persp(fov, OUT_W / OUT_H, 0.02, 2000);
    const VP = M.mmul(proj, view);
    // background camera: identical eye position, rotation damped toward the source view (distant plate)
    const k = this.def.bgDamp !== undefined ? this.def.bgDamp : 0.45;
    const fy = Math.atan2(fwd[0], -fwd[2]) * k, fp = Math.asin(M.clamp(fwd[1], -1, 1)) * k;
    const fwdB = [Math.sin(fy) * Math.cos(fp), Math.sin(fp), -Math.cos(fy) * Math.cos(fp)];
    const rightB = M.norm(M.cross(fwdB, [0, 1, 0])), upB0 = M.cross(rightB, fwdB);
    const upB = M.add(M.mul(upB0, Math.cos(roll)), M.mul(rightB, Math.sin(roll)));
    const viewB = M.lookAt(eye, M.add(eye, fwdB), upB);
    const VPbg = M.mmul(M.persp(fov, OUT_W / OUT_H, 0.02, 2000), viewB);
    const F = p.fW || T;
    const focus = Math.max(0.05, -M.xform(view, F)[2]);
    return { VP, VPbg, view, eye, focus, T };
  }
  project(px, py, dn, C) {
    const w = this.unproj(px, py, dn);
    const c = M.xform(C.VP, w);
    return [c[0] / c[3] * 0.5 + 0.5, c[1] / c[3] * 0.5 + 0.5, c[3]];
  }
}
