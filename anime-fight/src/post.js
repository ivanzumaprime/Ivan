// Post chain: MSAA scene target(s) -> optional split-screen combine -> bloom -> anime overlays (speed lines, impact frames, flash).
import * as THREE from 'three';

const FS_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export const POST_DEFAULTS = {
  split: 0, splitP: [0.5, 0.5, 20, 0.012], offA: [0, 0], offB: [0, 0],
  lines: 0, linesCol: [0, 0, 0], linesC: [0.5, 0.5], linesSeed: 0, linesInner: 0.42, linesDens: 90,
  impact: 0, impA: [1, 1, 1], impB: [0, 0, 0], impThr: 0.42,
  flash: 0, flashCol: [1, 1, 1], fade: 0, bars: 0, chroma: 0, vig: 0.32, sat: 1.06, contrast: 0.22, bloom: 1.0,
  zoomBlur: 0,
};

export function buildPost(renderer, W, H) {
  const mk = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o,
  });
  const rtA = mk(W, H, { samples: 4, depthBuffer: true, stencilBuffer: true });
  let rtB = null;
  const rtC = mk(W, H);
  const q = (d) => [Math.max(2, Math.round(W / d)), Math.max(2, Math.round(H / d))];
  const b1a = mk(...q(4)), b1b = mk(...q(4)), b2a = mk(...q(8)), b2b = mk(...q(8));

  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const fsScene = new THREE.Scene(); fsScene.add(quad);
  const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(fsScene, cam); };

  const combineMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tA: { value: null }, tB: { value: null }, uSplit: { value: 0 }, uSplitP: { value: new THREE.Vector4() }, uOffA: { value: new THREE.Vector2() }, uOffB: { value: new THREE.Vector2() }, uAspect: { value: W / H } },
    vertexShader: FS_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tA, tB; uniform float uSplit, uAspect; uniform vec4 uSplitP; uniform vec2 uOffA, uOffB; varying vec2 vUv;
      void main(){
        vec2 p = (vUv - vec2(0.5)) * vec2(uAspect, 1.0);
        float d;
        if(uSplit < 1.5){ // diagonal: A above the line, B below
          float a = radians(uSplitP.z); vec2 n = vec2(-sin(a), cos(a));
          d = dot(p - (uSplitP.xy - vec2(0.5)) * vec2(uAspect, 1.0), n);
        } else {          // band: B inside a tilted band, A outside
          float a = radians(uSplitP.z); vec2 n = vec2(-sin(a), cos(a));
          d = abs(dot(p - vec2(0.0, uSplitP.x - 0.5), n)) - uSplitP.y;
        }
        vec3 colA = texture2D(tA, vUv + uOffA).rgb;
        vec3 colB = texture2D(tB, vUv + uOffB).rgb;
        vec3 col = d > 0.0 ? colA : colB;
        float g = uSplitP.w;
        float line = 1.0 - smoothstep(g, g + 0.0015, abs(d));
        col = mix(col, vec3(0.03, 0.02, 0.05), line);
        float inner = 1.0 - smoothstep(g * 0.22, g * 0.22 + 0.0012, abs(d));
        col = mix(col, vec3(1.0), inner * 0.95);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const brightMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2(1 / W, 1 / H) } },
    vertexShader: FS_VERT,
    fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; uniform vec2 uTexel; varying vec2 vUv;
      void main(){ vec3 c = vec3(0.0);
        c += texture2D(tDiffuse, vUv + uTexel * vec2(-1.0, -1.0)).rgb; c += texture2D(tDiffuse, vUv + uTexel * vec2(1.0, -1.0)).rgb;
        c += texture2D(tDiffuse, vUv + uTexel * vec2(-1.0, 1.0)).rgb; c += texture2D(tDiffuse, vUv + uTexel * vec2(1.0, 1.0)).rgb;
        c *= 0.25;
        float l = max(c.r, max(c.g, c.b));
        float k = max(l - 1.0, 0.0) / max(l, 0.0001);
        gl_FragColor = vec4(min(c * k, vec3(4.0)), 1.0); }`,
  });
  const blurMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2() } },
    vertexShader: FS_VERT,
    fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; uniform vec2 uDir; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb * 0.227027;
        c += (texture2D(tDiffuse, vUv + uDir * 1.3846).rgb + texture2D(tDiffuse, vUv - uDir * 1.3846).rgb) * 0.316216;
        c += (texture2D(tDiffuse, vUv + uDir * 3.2308).rgb + texture2D(tDiffuse, vUv - uDir * 3.2308).rgb) * 0.070270;
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const finalMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: null }, tBloom1: { value: b1a.texture }, tBloom2: { value: b2a.texture }, uAspect: { value: W / H },
      uLines: { value: 0 }, uLinesCol: { value: new THREE.Vector3() }, uLinesC: { value: new THREE.Vector2(0.5, 0.5) }, uLinesSeed: { value: 0 }, uLinesInner: { value: 0.4 }, uLinesDens: { value: 90 },
      uImpact: { value: 0 }, uImpA: { value: new THREE.Vector3(1, 1, 1) }, uImpB: { value: new THREE.Vector3() }, uImpThr: { value: 0.4 },
      uFlash: { value: 0 }, uFlashCol: { value: new THREE.Vector3(1, 1, 1) }, uFade: { value: 0 }, uBars: { value: 0 }, uChroma: { value: 0 },
      uVig: { value: 0.3 }, uSat: { value: 1 }, uContrast: { value: 0.2 }, uBloom: { value: 1 }, uZoomBlur: { value: 0 },
    },
    vertexShader: FS_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tScene, tBloom1, tBloom2; uniform float uAspect;
      uniform float uLines, uLinesSeed, uLinesInner, uLinesDens; uniform vec3 uLinesCol; uniform vec2 uLinesC;
      uniform float uImpact, uImpThr; uniform vec3 uImpA, uImpB;
      uniform float uFlash, uFade, uBars, uChroma, uVig, uSat, uContrast, uBloom, uZoomBlur; uniform vec3 uFlashCol;
      varying vec2 vUv;
      float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
      vec3 scene(vec2 uv){
        if(uZoomBlur > 0.0){
          vec3 acc = vec3(0.0); vec2 dir = (uv - uLinesC);
          for(int i = 0; i < 8; i++){ acc += texture2D(tScene, uv - dir * uZoomBlur * float(i) / 8.0).rgb; }
          return acc / 8.0;
        }
        return texture2D(tScene, uv).rgb;
      }
      void main(){
        vec2 uv = vUv;
        vec2 cc = uv - 0.5;
        vec3 col;
        if(uChroma > 0.0){
          vec2 off = cc * uChroma;
          col = vec3(scene(uv + off).r, scene(uv).g, scene(uv - off).b);
        } else col = scene(uv);
        col += (texture2D(tBloom1, uv).rgb * 0.6 + texture2D(tBloom2, uv).rgb * 0.55) * uBloom;
        col = min(col, vec3(1.0));
        // grade
        float l = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(vec3(l), col, uSat);
        col = mix(col, col * col * (3.0 - 2.0 * col), uContrast);
        // impact frame (duotone)
        if(uImpact > 0.5){
          float k = smoothstep(uImpThr - 0.03, uImpThr + 0.03, l);
          col = mix(uImpB, uImpA, k);
        }
        // radial focus lines
        if(uLines > 0.0){
          vec2 p = (uv - uLinesC) * vec2(uAspect, 1.0);
          float r = length(p), a = atan(p.y, p.x);
          float seg = a / 6.28318 * uLinesDens; float id = floor(seg); float f = fract(seg);
          float rnd = h1(id + uLinesSeed * 17.0), rnd2 = h1(id * 1.7 + uLinesSeed * 3.1 + 5.0);
          float inner = uLinesInner + rnd2 * 0.22;
          float taper = smoothstep(inner, inner + 0.55, r);
          float w = mix(0.10, 0.62, rnd * rnd);
          float line = step(abs(f - 0.5), 0.5 * w * taper) * step(inner, r) * step(0.3, rnd2 + rnd * 0.4);
          col = mix(col, uLinesCol, line * uLines);
        }
        col *= 1.0 - uVig * smoothstep(0.35, 0.95, length(cc * vec2(0.9, 1.0)) * 1.25);
        float bar = step(uv.y, uBars) + step(1.0 - uBars, uv.y);
        col = mix(col, vec3(0.0), min(bar, 1.0));
        col = mix(col, uFlashCol, uFlash);
        col *= 1.0 - uFade;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });

  // views: [{camera, pre()}] ; first is main, optional second for split
  function render(scene, views, P) {
    renderer.setRenderTarget(rtA);
    renderer.setClearColor(0x000000, 1);
    views[0].pre?.();
    renderer.setRenderTarget(rtA); renderer.clear(); renderer.render(scene, views[0].camera);
    let src = rtA.texture;
    if (P.split > 0 && views[1]) {
      if (!rtB) rtB = mk(W, H, { samples: 4, depthBuffer: true, stencilBuffer: true });
      views[1].pre?.();
      renderer.setRenderTarget(rtB); renderer.clear(); renderer.render(scene, views[1].camera);
      const u = combineMat.uniforms;
      u.tA.value = rtA.texture; u.tB.value = rtB.texture; u.uSplit.value = P.split; u.uSplitP.value.set(...P.splitP);
      u.uOffA.value.set(...P.offA); u.uOffB.value.set(...P.offB);
      pass(combineMat, rtC);
      src = rtC.texture;
    }
    // bloom
    brightMat.uniforms.tDiffuse.value = src; pass(brightMat, b1a);
    const blur = (from, to, dx, dy) => { blurMat.uniforms.tDiffuse.value = from.texture; blurMat.uniforms.uDir.value.set(dx, dy); pass(blurMat, to); };
    blur(b1a, b1b, 1 / b1a.width, 0); blur(b1b, b1a, 0, 1 / b1a.height);
    blur(b1a, b2b, 1 / b2a.width, 0); blur(b2b, b2a, 0, 1 / b2a.height);
    blur(b2a, b2b, 1.8 / b2a.width, 0); blur(b2b, b2a, 0, 1.8 / b2a.height);
    const u = finalMat.uniforms;
    u.tScene.value = src;
    u.uLines.value = P.lines; u.uLinesCol.value.set(...P.linesCol); u.uLinesC.value.set(...P.linesC); u.uLinesSeed.value = P.linesSeed; u.uLinesInner.value = P.linesInner; u.uLinesDens.value = P.linesDens;
    u.uImpact.value = P.impact; u.uImpA.value.set(...P.impA); u.uImpB.value.set(...P.impB); u.uImpThr.value = P.impThr;
    u.uFlash.value = P.flash; u.uFlashCol.value.set(...P.flashCol); u.uFade.value = P.fade; u.uBars.value = P.bars; u.uChroma.value = P.chroma;
    u.uVig.value = P.vig; u.uSat.value = P.sat; u.uContrast.value = P.contrast; u.uBloom.value = P.bloom; u.uZoomBlur.value = P.zoomBlur;
    pass(finalMat, null);
  }
  return { render };
}
