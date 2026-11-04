/* Voyage — 3 images → 9 s cinematic animation (WebGL2).
 *
 * Each still becomes a 2.5D scene: a Depth-Anything depth map drives a ray-marched
 * parallax (orbit + dolly), the rembg subject mask keeps the boy rigid & sharp, and
 * per-scene masks animate water, palms, ribbons, the paddle and the window view.
 * A post pass adds camera-derived motion blur, bloom, transitions and light flashes.
 *
 * API:  await Voyage.init(canvas, {width, height})  ->  Voyage.render(tSeconds)
 */
(function () {
  'use strict';

  const DURATION = 9;
  const IMG_ASPECT = 941 / 1672;          // source stills
  const DEG = Math.PI / 180;

  // ------------------------------------------------------------------ timeline
  // Camera keys are in each scene's local time. cx/cy = view centre in image UV,
  // z = zoom (1 = full frame), roll in degrees, ox/oy = parallax orbit offset,
  // dolly = depth-dependent scale, focus = depth that stays locked, tm = tangent mult.
  const SCENES = [
    {
      img: 'assets/img1_x4.png', map: 'assets/map1.png', start: 0, dur: 4, id: 1,
      keys: [
        { t: 0.00, cx: .74, cy: .80, z: 2.15, roll: -3.5, ox: -.060, oy: .012, dolly: .00, focus: .72, barrel: 0, tm: 1.3 },
        { t: 0.55, cx: .61, cy: .63, z: 1.68, roll: -1.6, ox: -.034, oy: .004, dolly: .10, focus: .62, barrel: 0 },
        { t: 1.40, cx: .52, cy: .43, z: 1.30, roll: -.2, ox: -.018, oy: 0, dolly: .05, focus: .56, barrel: 0 },
        { t: 2.45, cx: .495, cy: .39, z: 1.36, roll: 2.2, ox: .046, oy: -.010, dolly: .06, focus: .56, barrel: 0 },
        { t: 3.35, cx: .50, cy: .31, z: 1.86, roll: .2, ox: .022, oy: -.004, dolly: .24, focus: .56, barrel: .02, tm: .6 },
        { t: 3.72, cx: .36, cy: .64, z: 2.30, roll: -4.5, ox: -.010, oy: .030, dolly: .22, focus: .50, barrel: .22 },
        { t: 4.00, cx: .17, cy: .885, z: 3.30, roll: -9.0, ox: -.010, oy: .045, dolly: .28, focus: .60, barrel: .45, tm: 1.5 },
      ],
      fx(lt) {
        return {
          ripple: 1.0 + 1.6 * smooth(3.3, 4.0, lt),
          glint: 0.9 + 0.8 * smooth(2.45, 3.35, lt),
          protect: lt < 3.42 ? 1 : 1 - smooth(3.42, 3.7, lt),
          blurGain: 1 + 1.6 * smooth(3.4, 4.0, lt) + 0.6 * (1 - smooth(0, 0.5, lt)),
          tint: smooth(3.55, 4.05, lt),           // aquatic tint during the dive
          ca: 0.0025 * smooth(3.45, 4.0, lt),
          bloom: 0.35 + 0.35 * smooth(2.45, 3.35, lt),
        };
      },
    },
    {
      img: 'assets/img2_x4.png', map: 'assets/map2.png', start: 4, dur: 2, id: 2,
      keys: [
        { t: -0.20, cx: .29, cy: .66, z: 2.05, roll: -8.0, ox: -.070, oy: -.050, dolly: .30, focus: .50, barrel: .38 },
        { t: 0.00, cx: .35, cy: .60, z: 1.70, roll: -5.2, ox: -.050, oy: -.030, dolly: .22, focus: .50, barrel: .22 },
        { t: 0.45, cx: .50, cy: .50, z: 1.28, roll: -1.0, ox: .010, oy: 0, dolly: .06, focus: .50, barrel: 0 },
        { t: 1.15, cx: .42, cy: .74, z: 1.62, roll: 1.2, ox: -.004, oy: .038, dolly: .16, focus: .45, barrel: 0 },
        { t: 1.75, cx: .55, cy: .47, z: 1.44, roll: 3.6, ox: .036, oy: -.010, dolly: .20, focus: .50, barrel: .02, tm: .8 },
        { t: 2.00, cx: .74, cy: .76, z: 2.35, roll: 5.5, ox: .020, oy: .020, dolly: .30, focus: .60, barrel: .12, tm: 1.6 },
      ],
      fx(lt) {
        return {
          ripple: 0.75 + 0.7 * smooth(0.45, 1.15, lt) - 0.45 * smooth(1.2, 1.6, lt),
          glint: 1.0 + 1.5 * smooth(1.6, 2.0, lt),
          protect: 1 - 0.6 * smooth(1.8, 2.0, lt),
          blurGain: 1 + 1.4 * (1 - smooth(-0.15, 0.35, lt)) + 0.7 * smooth(1.2, 1.5, lt) * (1 - smooth(1.6, 1.75, lt)) + 0.8 * smooth(1.8, 2.0, lt),
          tint: 0.55 * (1 - smooth(-0.1, 0.3, lt)),
          ca: 0.0022 * (1 - smooth(-0.1, 0.3, lt)) + 0.0012 * smooth(1.85, 2.0, lt),
          bloom: 0.40 + 0.6 * smooth(1.6, 2.0, lt),
          paddle: paddleAngle(lt),
          caustic: 0.7 + 0.8 * smooth(0.45, 1.15, lt),
        };
      },
    },
    {
      img: 'assets/img3_x4.png', map: 'assets/map3.png', start: 6, dur: 3, id: 3,
      keys: [
        { t: -0.10, cx: .835, cy: .33, z: 2.60, roll: 2.4, ox: .022, oy: 0, dolly: .02, focus: .22, barrel: .05 },
        { t: 0.65, cx: .826, cy: .345, z: 2.30, roll: 1.6, ox: .004, oy: 0, dolly: .02, focus: .26, barrel: 0, tm: .9 },
        { t: 1.55, cx: .565, cy: .44, z: 1.19, roll: -1.2, ox: -.032, oy: .006, dolly: .05, focus: .60, barrel: 0 },
        { t: 2.35, cx: .64, cy: .305, z: 1.60, roll: -.2, ox: -.012, oy: .002, dolly: .09, focus: .62, barrel: 0 },
        { t: 3.00, cx: .635, cy: .312, z: 1.67, roll: 0, ox: 0, oy: 0, dolly: .10, focus: .62, barrel: 0, tm: 0 },
      ],
      fx(lt) {
        return {
          drift: 0.004 + 0.0075 * lt,             // slow travel of the landscape outside
          glow: 0.45 + 0.12 * Math.sin(lt * 1.3) + 0.45 * smooth(2.3, 3.0, lt),
          protect: 1,
          blurGain: 1,
          tint: 0, ca: 0, bloom: 0.22 + 0.22 * smooth(2.3, 3.0, lt),
          exposure: 1 + 0.07 * smooth(2.35, 3.0, lt),
        };
      },
    },
  ];

  // Scene-overlap windows for transitions (global time).
  const T1 = [3.86, 4.05];   // dive into the water -> kayak
  const T2 = [5.90, 6.02];   // water glint -> window light

  function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function paddleAngle(lt) {
    // Stroke: slow load, quick pull through the climax, then recover.
    const s = smooth(0.3, 1.1, lt) * (1 - smooth(1.15, 1.7, lt));
    const pull = smooth(1.15, 1.55, lt) * (1 - smooth(1.6, 2.0, lt));
    return (-1.2 * s + 2.6 * pull + 0.35 * Math.sin(lt * 7)) * DEG;
  }

  // Cubic Hermite (Catmull-Rom tangents) over non-uniform keys; zoom in log space.
  const PROPS = ['cx', 'cy', 'z', 'roll', 'ox', 'oy', 'dolly', 'focus', 'barrel'];
  function camAt(scene, lt) {
    const k = scene.keys, n = k.length, out = {};
    for (const p of PROPS) {
      const val = i => (p === 'z' ? Math.log(k[i][p]) : k[i][p]);
      const tan = i => {
        let m;
        if (i === 0) m = (val(1) - val(0)) / (k[1].t - k[0].t);
        else if (i === n - 1) m = (val(n - 1) - val(n - 2)) / (k[n - 1].t - k[n - 2].t);
        else m = (val(i + 1) - val(i - 1)) / (k[i + 1].t - k[i - 1].t);
        return m * (k[i].tm ?? 1);
      };
      let v;
      if (lt <= k[0].t) v = val(0) + tan(0) * (lt - k[0].t);
      else if (lt >= k[n - 1].t) v = val(n - 1) + tan(n - 1) * (lt - k[n - 1].t);
      else {
        let i = 0; while (lt > k[i + 1].t) i++;
        const h = k[i + 1].t - k[i].t, u = (lt - k[i].t) / h;
        const u2 = u * u, u3 = u2 * u;
        v = (2 * u3 - 3 * u2 + 1) * val(i) + (u3 - 2 * u2 + u) * h * tan(i)
          + (-2 * u3 + 3 * u2) * val(i + 1) + (u3 - u2) * h * tan(i + 1);
      }
      out[p] = p === 'z' ? Math.exp(v) : v;
    }
    out.roll *= DEG;
    out.barrel = Math.max(0, out.barrel);
    clampCam(out);
    return out;
  }

  // Keep the (rotated, barrel-distorted, parallaxed) view inside the picture.
  function clampCam(c, outAspect = 9 / 16) {
    const cs = Math.abs(Math.cos(c.roll)), sn = Math.abs(Math.sin(c.roll));
    const grow = 1 + c.barrel * ((0.5 * outAspect) ** 2 + 0.25);
    const ex = (0.5 * outAspect * cs + 0.5 * sn) * grow, ey = (0.5 * outAspect * sn + 0.5 * cs) * grow;
    const par = Math.hypot(c.ox, c.oy) * 0.75 + 0.012;
    const hx = n => ex / IMG_ASPECT / n + par, hy = n => ey / n + par;
    const zMin = Math.max(ex / IMG_ASPECT / (0.5 - par), ey / (0.5 - par));
    c.z = Math.max(c.z, zMin * 1.005);
    c.cx = Math.min(1 - hx(c.z), Math.max(hx(c.z), c.cx));
    c.cy = Math.min(1 - hy(c.z), Math.max(hy(c.z), c.cy));
  }

  // Screen (0..1, y down) <-> image UV, without barrel/parallax (used for blur & particles).
  function toUV(c, sx, sy, oa) {
    let px = (sx - 0.5) * oa, py = sy - 0.5;
    const cs = Math.cos(c.roll), sn = Math.sin(c.roll);
    const rx = cs * px - sn * py, ry = sn * px + cs * py;
    return [c.cx + rx / c.z / IMG_ASPECT, c.cy + ry / c.z];
  }
  function toScreen(c, u, v, oa) {
    const px = (u - c.cx) * IMG_ASPECT * c.z, py = (v - c.cy) * c.z;
    const cs = Math.cos(c.roll), sn = Math.sin(c.roll);
    const rx = cs * px + sn * py, ry = -sn * px + cs * py;
    return [rx / oa + 0.5, ry + 0.5];
  }

  // ------------------------------------------------------------------ shaders
  const VS = `#version 300 es
  in vec2 aPos; void main(){ gl_Position = vec4(aPos, 0., 1.); }`;

  const NOISE = `
  float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }`;

  const SCENE_FS = `#version 300 es
  precision highp float;
  uniform sampler2D uImg, uMap;
  uniform vec2 uRes;
  uniform vec4 uCam;            // cx, cy, zoom, roll
  uniform vec2 uOrb;
  uniform float uDolly, uFocus, uTime, uLod, uBarrel, uAspect, uOutAspect;
  uniform int uScene;
  uniform vec4 uFx;             // per-scene parameters
  uniform vec4 uFx2;
  out vec4 o;
  ${NOISE}

  vec2 toUV(vec2 s){
    vec2 q = s - .5;
    vec2 qa = q*vec2(uOutAspect, 1.);
    q *= 1. + uBarrel*dot(qa, qa);
    vec2 p = vec2(q.x*uOutAspect, q.y);
    float c = cos(uCam.w), sn = sin(uCam.w);
    p = mat2(c, sn, -sn, c)*p;
    p /= uCam.z;
    return uCam.xy + vec2(p.x/uAspect, p.y);
  }
  float dep(vec2 x){ return textureLod(uMap, x, 0.).r; }
  vec2 proj(vec2 u0, float t){
    float s = 1. + uDolly*(t - uFocus);
    return uCam.xy + (u0 - uCam.xy - uOrb*(t - uFocus))/s;
  }

  void main(){
    vec2 s = vec2(gl_FragCoord.x/uRes.x, 1. - gl_FragCoord.y/uRes.y);
    vec2 u0 = toUV(s);

    // --- depth-image ray-march: first layer (near -> far) whose depth covers the ray
    const int N = 26;
    float t = 1., prevT = 1.;
    for (int i = 0; i <= N; i++){
      t = 1. - float(i)/float(N);
      if (dep(proj(u0, t)) >= t) break;
      prevT = t;
    }
    float lo = t, hi = prevT;
    for (int k = 0; k < 5; k++){ float m = .5*(lo+hi); if (dep(proj(u0, m)) >= m) lo = m; else hi = m; }
    vec2 x = proj(u0, lo);

    vec4 mp = textureLod(uMap, x, 0.);
    float T = uTime;
    float subj = mp.g;

    if (uScene == 1){
      // palms + hanging ribbons sway (mask A), boat gently bobbing
      float sw = mp.a;
      x += sw*vec2(sin(T*2.3 + x.y*18.)*.0032 + sin(T*3.9 + x.y*37.)*.0011, sin(T*1.9 + x.x*11.)*.0012);
      float boat = smoothstep(.47, .40, x.x)*smoothstep(.30, .42, x.y)*smoothstep(.90, .80, x.y)*(1. - subj);
      x += boat*vec2(sin(T*1.1 + 1.)*.0008, sin(T*1.6)*.0017);
    }
    if (uScene == 2){
      // paddle blade rotates about the lower hand; arms/hands stay untouched
      vec2 P = vec2(.52, .585);
      vec2 d = (x - P)*vec2(uAspect, 1.);
      float L = length(d);
      vec2 dir = normalize(vec2(.36*uAspect, .30));
      float cone = smoothstep(.86, .97, dot(d/max(L, 1e-4), dir))*smoothstep(.06, .20, L);
      float a = -uFx.z*cone;
      d = mat2(cos(a), sin(a), -sin(a), cos(a))*d;
      x = P + d/vec2(uAspect, 1.);
    }
    if (uScene == 3){
      // landscape outside the window travels slowly; clouds faster than islands
      float layer = mix(.55, 1., smoothstep(.34, .24, x.y));
      x.x += mp.b*uFx.y*layer;
      x.y += mp.b*sin(T*.7)*.0012;
    }

    float w = (uScene == 3) ? 0. : mp.b;
    if (w > .001){
      float amp = uFx.x*(uScene == 2 ? mix(.9, 1.7, smoothstep(.6, .85, x.y)) : 1.);
      vec2 r = vec2(sin(x.y*150. + T*3.1 + sin(x.x*55. + T)*2.) + .5*sin(x.x*95. - T*2.3),
                    cos(x.x*120. + T*2.7 + 1.5*sin(x.y*80. - T*1.3)))*.0010*amp;
      r += (vec2(vnoise(x*vec2(70., 40.) + T*.9), vnoise(x*vec2(70., 40.) - T*.8)) - .5)*.0016*amp;
      x += w*r;
    }

    vec3 col = textureLod(uImg, x, uLod).rgb;

    if (w > .001){
      float lum = dot(col, vec3(.299, .587, .114));
      // sparkling sun glints, born on already-bright ripples
      float n = vnoise(x*vec2(820., 470.) + vec2(T*.6, T*2.2));
      float n2 = vnoise(x*vec2(410., 260.) - vec2(T*1.4, T*.5));
      float g = pow(max(n*n2*1.9 - .62, 0.), 2.)*7.*smoothstep(.45, .85, lum);
      col += w*g*uFx.w*vec3(1., .97, .88);
      // moving light bands across the turquoise surface
      float band = .5 + .5*sin(x.x*38. + x.y*25. - T*2.2 + 3.*vnoise(x*12. + T*.3));
      col *= 1. + w*.07*uFx.w*(band - .5);
      if (uScene == 2){
        // caustics over the seabed / through the transparent hull
        vec2 cp = x*vec2(34., 20.);
        float c1 = vnoise(cp + vec2(T*.8, -T*.5)), c2 = vnoise(cp*1.7 - vec2(T*.6, T*.9));
        float caus = pow(1. - abs(c1 - c2)*2.2, 7.);
        col += w*smoothstep(.55, .85, x.y)*caus*uFx2.x*vec3(.55, .95, .9)*.22;
      }
    }

    if (uScene == 3){
      // warm god-rays from the window drifting over cabin and character
      vec2 W = vec2(.84, .33);
      vec2 d = (x - W)*vec2(uAspect, 1.);
      float ang = atan(d.y, d.x);
      float rays = .55 + .45*sin(ang*17. + T*.55)*sin(ang*7.3 - T*.35 + 1.);
      float fall = exp(-length(d)*3.2);
      float g = uFx.x*fall*rays*(1. - mp.b);
      col += g*vec3(1., .66, .30)*.28;
      col *= mix(1., uFx.w, 1. - mp.b*.5);
      // shimmering highlight on the window light itself
      col += mp.b*uFx.x*.025*vec3(1., .8, .5)*(.5 + .5*sin(T*1.7 + x.y*30.));
    }

    // aquatic tint during the dive
    col = mix(col, col*vec3(.70, 1.02, 1.08) + vec3(0., .03, .05), uFx2.y);
    o = vec4(col, subj);
  }`;

  // Particles (splashes) drawn additively into the scene buffer.
  const PART_VS = `#version 300 es
  in vec2 aPos; in float aSize; in float aAlpha;
  out float vA;
  void main(){ gl_Position = vec4(aPos.x*2.-1., 1.-aPos.y*2., 0., 1.); gl_PointSize = aSize; vA = aAlpha; }`;
  const PART_FS = `#version 300 es
  precision highp float; in float vA; out vec4 o;
  void main(){
    vec2 p = gl_PointCoord - .5; float d = length(p)*2.;
    float body = smoothstep(1., .55, d);
    float rim = smoothstep(1., .8, d) - smoothstep(.8, .55, d);
    float spec = pow(max(0., 1. - length(p - vec2(-.16, -.16))*4.), 3.);
    vec3 c = vec3(.80, .95, 1.)*(body*.18 + rim*.35) + vec3(1.)*spec*.9;
    o = vec4(c*vA, 0.);
  }`;

  const BLUR_FS = `#version 300 es
  precision highp float;
  uniform sampler2D uTex; uniform vec2 uDir; uniform float uThresh; uniform vec2 uRes;
  out vec4 o;
  void main(){
    vec2 uv = gl_FragCoord.xy/uRes;
    float wt[5] = float[](.227, .195, .122, .054, .016);
    vec3 acc = vec3(0.);
    for (int i = -4; i <= 4; i++){
      vec3 c = texture(uTex, uv + uDir*float(i)).rgb;
      if (uThresh > 0.) c = max(c - uThresh, 0.)*(1./(1. - uThresh));
      acc += c*wt[abs(i)];
    }
    o = vec4(acc, 1.);
  }`;

  const POST_FS = `#version 300 es
  precision highp float;
  uniform sampler2D uA, uB, uBloomA, uBloomB;
  uniform vec2 uRes;
  uniform mat2 uVAa, uVAb; uniform vec2 uVba, uVbb;
  uniform float uProtA, uProtB, uBloomAmtA, uBloomAmtB, uCAa, uCAb;
  uniform float uMix; uniform int uMode;
  uniform vec4 uFlash; uniform vec2 uFlashC; uniform float uFlashR;
  uniform float uTime, uOutAspect;
  out vec4 o;
  ${NOISE}
  vec2 tc(vec2 s){ return vec2(s.x, 1. - s.y); }

  vec3 shade(sampler2D tex, sampler2D bloom, vec2 s, mat2 A, vec2 b, float prot, float bAmt, float ca){
    vec2 v = b + A*(s - .5);
    float a = texture(tex, tc(s)).a;
    v *= 1. - prot*smoothstep(.2, .9, a)*.88;
    vec3 acc = vec3(0.);
    const int K = 12;
    float L = length(v*uRes);
    int taps = L < 1.5 ? 1 : K;
    for (int i = 0; i < K; i++){
      if (i >= taps) break;
      float f = taps == 1 ? 0. : float(i)/float(K - 1) - .5;
      acc += texture(tex, tc(s + v*f)).rgb;
    }
    vec3 c = acc/float(taps);
    if (ca > 0.){
      vec2 r = (s - .5)*ca*length((s - .5)*vec2(uOutAspect, 1.))*4.;
      c.r = mix(c.r, texture(tex, tc(s + r)).r, .85);
      c.b = mix(c.b, texture(tex, tc(s - r)).b, .85);
    }
    c += texture(bloom, tc(s)).rgb*bAmt;
    return c;
  }
  float shoulder(float x){ return x < .82 ? x : .82 + .18*(1. - exp(-(x - .82)/.18)); }

  void main(){
    vec2 s = vec2(gl_FragCoord.x/uRes.x, 1. - gl_FragCoord.y/uRes.y);
    vec3 col;
    if (uMode == 0){
      col = shade(uA, uBloomA, s, uVAa, uVba, uProtA, uBloomAmtA, uCAa);
    } else if (uMode == 1){
      // water swallowing the frame from below, with a bright foam line and refraction
      float wave = sin(s.x*9. + uTime*8.)*.028 + sin(s.x*23. - uTime*13.)*.012 + (vnoise(vec2(s.x*14., uTime*6.)) - .5)*.03;
      float line = 1.18 - uMix*1.45;
      float e = s.y + wave - line;
      float m = smoothstep(-.025, .025, e);
      vec2 refr = vec2(0., -.05*exp(-abs(e)*18.));
      vec3 ca = m < .999 ? shade(uA, uBloomA, s, uVAa, uVba, uProtA, uBloomAmtA, uCAa) : vec3(0.);
      vec3 cb = m > .001 ? shade(uB, uBloomB, s + refr*m, uVAb, uVbb, uProtB, uBloomAmtB, uCAb) : vec3(0.);
      col = mix(ca, cb, m);
      col += exp(-abs(e)*70.)*vec3(.85, 1., 1.)*.55 + exp(-abs(e)*14.)*vec3(.2, .55, .6)*.25;
    } else {
      vec3 ca = shade(uA, uBloomA, s, uVAa, uVba, uProtA, uBloomAmtA, uCAa);
      vec3 cb = shade(uB, uBloomB, s, uVAb, uVbb, uProtB, uBloomAmtB, uCAb);
      col = mix(ca, cb, uMix);
    }

    // light flash: radial burst growing from a point, warm overexposure
    if (uFlash.a > 0.){
      vec2 d = (s - uFlashC)*vec2(uOutAspect, 1.);
      float r = length(d);
      float f = uFlash.a*(exp(-r*r/(uFlashR*uFlashR)) + .55*uFlash.a);
      float streak = exp(-abs(d.y)*40./max(uFlashR, .05))*uFlash.a*.35;
      col += (f + streak)*uFlash.rgb;
      col = mix(col, vec3(1., .93, .80), smoothstep(.75, 1., uFlash.a)*.55);
    }

    // gentle grade: soft shoulder, vignette, fine grain (anti-banding)
    col = vec3(shoulder(col.r), shoulder(col.g), shoulder(col.b));
    vec2 q = (s - .5)*vec2(uOutAspect*1.6, 1.);
    col *= 1. - .16*smoothstep(.25, .85, dot(q, q)*2.);
    col += (hash(gl_FragCoord.xy + fract(uTime*61.)*100.) - .5)*(2.2/255.);
    o = vec4(clamp(col, 0., 1.), 1.);
  }`;

  // ------------------------------------------------------------------ GL helpers
  let gl, W, H, progScene, progPart, progBlur, progPost, quad, partBuf, scenesGL = [], slots = [];
  const OA = 9 / 16;

  function compile(vs, fs) {
    const mk = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src);
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, info.name); }
    return { p, u };
  }
  function tex(w, h, data, mip) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, data);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  function fbo(w, h) {
    const t = tex(w, h, null, false), f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { f, t, w, h };
  }
  function loadImage(src) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('load ' + src)); i.src = src; });
  }
  function draw(target) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.f : null);
    gl.viewport(0, 0, target ? target.w : W, target ? target.h : H);
    gl.bindVertexArray(quad);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  async function init(canvas, opts = {}) {
    W = canvas.width = opts.width || 2160;
    H = canvas.height = opts.height || 3840;
    gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false });
    if (!gl) throw new Error('WebGL2 unavailable');
    progScene = compile(VS, SCENE_FS);
    progPart = compile(PART_VS, PART_FS);
    progBlur = compile(VS, BLUR_FS);
    progPost = compile(VS, POST_FS);

    quad = gl.createVertexArray(); gl.bindVertexArray(quad);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    partBuf = gl.createBuffer();

    for (const sc of SCENES) {
      const lo = sc.img.replace('_x4', '');
      const [im, mp] = await Promise.all([opts.lowres ? loadImage(lo) : loadImage(sc.img).catch(() => loadImage(lo)), loadImage(sc.map)]);
      scenesGL.push({ img: tex(0, 0, im, true), map: tex(0, 0, mp, false), texW: im.width });
    }
    const bw = Math.round(W / 4), bh = Math.round(H / 4);
    for (let i = 0; i < 2; i++) slots.push({ main: fbo(W, H), small: fbo(bw, bh), b1: fbo(bw, bh), b2: fbo(bw, bh) });
    buildParticles();
  }

  // ------------------------------------------------------------------ particles
  let particles = [];
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function buildParticles() {
    const r = rng(7);
    const emit = (t0, t1, rate, ox, oy, vx, vy, spread) => {
      for (let t = t0; t < t1; t += 1 / rate) {
        particles.push({
          t: t + r() / rate, x: ox + (r() - .5) * .05, y: oy + (r() - .5) * .03,
          vx: vx + (r() - .5) * spread, vy: vy * (.55 + r() * .7), life: .35 + r() * .55,
          size: .0016 + Math.pow(r(), 3) * .0055, a: .55 + r() * .45,
        });
      }
    };
    // blade on the right: steady spray, big burst on the power stroke
    emit(0.15, 2.05, 70, .86, .86, .12, -.75, .55);
    emit(1.15, 1.62, 320, .84, .84, .20, -1.0, .80);
    // upper blade (left) dripping & flicking
    emit(0.9, 1.8, 60, .05, .39, -.10, -.55, .40);
  }
  function drawParticles(slot, cam, lt) {
    const data = [];
    for (const p of particles) {
      const age = lt - p.t;
      if (age < 0 || age > p.life) continue;
      const u = p.x + p.vx * age, v = p.y + p.vy * age + 0.85 * age * age;
      const par = 0.9 - cam.focus;
      const [sx, sy] = toScreen(cam, u + cam.ox * par, v + cam.oy * par, OA);
      if (sx < -.05 || sx > 1.05 || sy < -.05 || sy > 1.05) continue;
      const fade = Math.min(1, age / .05) * (1 - age / p.life);
      data.push(sx, sy, Math.max(2, p.size * cam.z * W), p.a * fade);
    }
    if (!data.length) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, slot.main.f); gl.viewport(0, 0, W, H);
    gl.useProgram(progPart.p);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, partBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
    const loc = n => gl.getAttribLocation(progPart.p, n);
    gl.enableVertexAttribArray(loc('aPos')); gl.vertexAttribPointer(loc('aPos'), 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(loc('aSize')); gl.vertexAttribPointer(loc('aSize'), 1, gl.FLOAT, false, 16, 8);
    gl.enableVertexAttribArray(loc('aAlpha')); gl.vertexAttribPointer(loc('aAlpha'), 1, gl.FLOAT, false, 16, 12);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, data.length / 4);
    gl.disable(gl.BLEND);
    gl.disableVertexAttribArray(loc('aSize')); gl.disableVertexAttribArray(loc('aAlpha'));
  }

  // ------------------------------------------------------------------ frame
  function velocity(sc, lt, gain) {
    const sh = 0.5 / 60 * gain;                         // 180° shutter, scaled for style
    const c0 = camAt(sc, lt - sh / 2), c1 = camAt(sc, lt + sh / 2), c = camAt(sc, lt);
    const pts = [[.5, .5], [.9, .5], [.5, .9]].map(([x, y]) => {
      const uv = toUV(c, x, y, OA);
      const a = toScreen(c0, uv[0], uv[1], OA), b = toScreen(c1, uv[0], uv[1], OA);
      return [b[0] - a[0], b[1] - a[1]];
    });
    const b = pts[0];
    const A = [(pts[1][0] - b[0]) / .4, (pts[1][1] - b[1]) / .4, (pts[2][0] - b[0]) / .4, (pts[2][1] - b[1]) / .4];
    return { A, b };
  }

  function renderScene(idx, slot, t) {
    const sc = SCENES[idx], g = scenesGL[idx];
    const lt = t - sc.start, cam = camAt(sc, lt), fx = sc.fx(lt);
    const P = progScene; gl.useProgram(P.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, g.img); gl.uniform1i(P.u.uImg, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, g.map); gl.uniform1i(P.u.uMap, 1);
    gl.uniform2f(P.u.uRes, W, H);
    gl.uniform4f(P.u.uCam, cam.cx, cam.cy, cam.z, cam.roll);
    gl.uniform2f(P.u.uOrb, cam.ox, cam.oy);
    gl.uniform1f(P.u.uDolly, cam.dolly); gl.uniform1f(P.u.uFocus, cam.focus);
    gl.uniform1f(P.u.uTime, t); gl.uniform1f(P.u.uBarrel, cam.barrel);
    gl.uniform1f(P.u.uAspect, IMG_ASPECT); gl.uniform1f(P.u.uOutAspect, OA);
    gl.uniform1f(P.u.uLod, Math.max(0, Math.log2(g.texW / (W * cam.z))));
    gl.uniform1i(P.u.uScene, sc.id);
    if (sc.id === 1) gl.uniform4f(P.u.uFx, fx.ripple, 0, 0, fx.glint);
    if (sc.id === 2) gl.uniform4f(P.u.uFx, fx.ripple, 0, fx.paddle, fx.glint);
    if (sc.id === 3) gl.uniform4f(P.u.uFx, fx.glow, fx.drift, 0, fx.exposure);
    gl.uniform4f(P.u.uFx2, fx.caustic || 0, fx.tint, 0, 0);
    draw(slot.main);
    if (sc.id === 2) drawParticles(slot, cam, lt);

    // bloom chain at quarter resolution
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, slot.main.f);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, slot.small.f);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, slot.small.w, slot.small.h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    const B = progBlur; gl.useProgram(B.p);
    gl.uniform2f(B.u.uRes, slot.small.w, slot.small.h);
    gl.activeTexture(gl.TEXTURE0); gl.uniform1i(B.u.uTex, 0);
    gl.bindTexture(gl.TEXTURE_2D, slot.small.t); gl.uniform1f(B.u.uThresh, .62); gl.uniform2f(B.u.uDir, 2.2 / slot.small.w, 0); draw(slot.b1);
    gl.bindTexture(gl.TEXTURE_2D, slot.b1.t); gl.uniform1f(B.u.uThresh, 0); gl.uniform2f(B.u.uDir, 0, 2.2 / slot.small.h); draw(slot.b2);
    gl.bindTexture(gl.TEXTURE_2D, slot.b2.t); gl.uniform2f(B.u.uDir, 4.5 / slot.small.w, 0); draw(slot.b1);
    gl.bindTexture(gl.TEXTURE_2D, slot.b1.t); gl.uniform2f(B.u.uDir, 0, 4.5 / slot.small.h); draw(slot.b2);

    const v = velocity(sc, lt, fx.blurGain);
    return { cam, fx, v, slot };
  }

  function render(t) {
    t = Math.min(Math.max(t, 0), DURATION - 1e-4);
    let a, b = null, mode = 0, mix = 0;
    if (t >= T1[0] && t < T1[1]) { a = renderScene(0, slots[0], t); b = renderScene(1, slots[1], t); mode = 1; mix = smooth(T1[0], T1[1], t); }
    else if (t >= T2[0] && t < T2[1]) { a = renderScene(1, slots[0], t); b = renderScene(2, slots[1], t); mode = 2; mix = smooth(T2[0], T2[1], t); }
    else a = renderScene(t < 4 ? 0 : t < 6 ? 1 : 2, slots[0], t);

    const P = progPost; gl.useProgram(P.p);
    const bind = (unit, name, texObj) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texObj); gl.uniform1i(P.u[name], unit); };
    const B = b || a;
    bind(0, 'uA', a.slot.main.t); bind(1, 'uB', B.slot.main.t);
    bind(2, 'uBloomA', a.slot.b2.t); bind(3, 'uBloomB', B.slot.b2.t);
    gl.uniform2f(P.u.uRes, W, H);
    gl.uniformMatrix2fv(P.u.uVAa, false, a.v.A); gl.uniform2fv(P.u.uVba, a.v.b);
    gl.uniformMatrix2fv(P.u.uVAb, false, B.v.A); gl.uniform2fv(P.u.uVbb, B.v.b);
    gl.uniform1f(P.u.uProtA, a.fx.protect); gl.uniform1f(P.u.uProtB, B.fx.protect);
    gl.uniform1f(P.u.uBloomAmtA, a.fx.bloom); gl.uniform1f(P.u.uBloomAmtB, B.fx.bloom);
    gl.uniform1f(P.u.uCAa, a.fx.ca); gl.uniform1f(P.u.uCAb, B.fx.ca);
    gl.uniform1f(P.u.uMix, mix); gl.uniform1i(P.u.uMode, mode);
    gl.uniform1f(P.u.uTime, t); gl.uniform1f(P.u.uOutAspect, OA);

    // Flash: water glint (scene 2 end) blooming into the window light (scene 3 start).
    let fa = 0, fc = [.5, .5], fr = .3;
    if (t >= 5.70 && t < 6.0) {
      fa = Math.pow(smooth(5.70, 5.97, t), 1.6);
      const c2 = camAt(SCENES[1], t - 4);
      fc = toScreen(c2, .80, .80, OA); fr = .08 + .9 * fa;
    } else if (t >= 6.0 && t < 6.42) {
      fa = 1 - smooth(6.0, 6.42, t);
      fa = fa * fa * (0.6 + 0.4 * fa);
      const c3 = camAt(SCENES[2], t - 6);
      fc = toScreen(c3, .84, .33, OA); fr = .25 + .7 * fa;
    }
    gl.uniform4f(P.u.uFlash, 1.0, .82, .55, fa);
    gl.uniform2f(P.u.uFlashC, fc[0], fc[1]); gl.uniform1f(P.u.uFlashR, fr);
    draw(null);
    gl.finish();
  }

  window.Voyage = { init, render, DURATION, SCENES, camAt };
})();
