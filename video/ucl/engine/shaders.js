'use strict';
// GLSL ES 3.00 shaders.
const SH = {};

// ------------------------------------------------------------------ layers
SH.layerVS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aUV;
uniform sampler2D uDisp;
uniform vec4 uRect;      // x0,y0,x1,y1 (source px)
uniform vec2 uSrc;       // source W,H
uniform vec2 uTan;       // tan(fovX/2), tan(fovY/2) of the source camera
uniform vec2 uZab;       // inverse depth = dn*a + b
uniform vec3 uRel;       // median, relief, offset (disparity space)
uniform mat4 uVP, uVPp, uVPn;
uniform mat4 uMod, uModp, uModn;
uniform vec3 uTime;      // t, t-, t+
uniform vec4 uCloth;     // amp(dn), wavelength(px), speed(px/s), amp(px)
uniform vec4 uPole;      // pole p0.xy, p1.xy (source px)
uniform vec4 uRip;       // cx, cy (px), t0, amp(dn)
uniform vec4 uRip2;      // radius(px), wavelength(px), speed(px/s), decay(1/s)
uniform float uNormals;
uniform vec2 uRes;
out vec2 vUV;
out vec2 vVel;
out float vDepth;
out vec3 vN;
out vec3 vW;
out float vShade;
out vec2 vPx;

vec3 unproj(vec2 px, float dn) {
  float iz = max(dn * uZab.x + uZab.y, 1e-4);
  float z = 1.0 / iz;
  return vec3((px.x / uSrc.x - 0.5) * 2.0 * uTan.x * z, (0.5 - px.y / uSrc.y) * 2.0 * uTan.y * z, -z);
}
float disp(vec2 uv) {
  float d = textureLod(uDisp, uv, 0.0).r;
  return uRel.x + uRel.y * (d - uRel.x) + uRel.z;
}
// animated deformation in (px, dn) space; returns shading factor in .z
vec3 deform(inout vec2 px, inout float dn, float t) {
  float shade = 1.0;
  if (uCloth.x != 0.0) {
    vec2 a = uPole.xy, b = uPole.zw, ab = b - a;
    float h = clamp(dot(px - a, ab) / dot(ab, ab), 0.0, 1.0);
    vec2 n = normalize(vec2(-ab.y, ab.x));
    float dist = abs(dot(px - a, n));
    float w = smoothstep(0.0, uCloth.y * 0.9, dist);
    float ph = 6.2831853 * (dist - uCloth.z * t) / uCloth.y + h * 2.1;
    float ph2 = 6.2831853 * (dist * 1.7 - uCloth.z * 1.3 * t) / uCloth.y + h * 4.3 + 1.3;
    float s = sin(ph) * 0.75 + sin(ph2) * 0.25;
    dn += uCloth.x * w * s;
    px += n * uCloth.w * w * cos(ph) * 0.6 + vec2(0.0, 1.0) * uCloth.w * w * sin(ph2) * 0.5;
    float c = cos(ph) * 0.75 + cos(ph2) * 0.25 * 1.7;
    shade = 1.0 + 0.32 * w * c;
  }
  if (uRip.w != 0.0) {
    float dt = t - uRip.z;
    if (dt > 0.0) {
      float r = length(px - uRip.xy);
      float env = exp(-r / uRip2.x) * exp(-dt * uRip2.w) * smoothstep(0.0, 0.03, dt);
      float front = smoothstep(uRip2.z * dt + uRip2.x * 0.6, uRip2.z * dt - uRip2.x * 0.2, r);
      float wv = sin(6.2831853 * (r - uRip2.z * dt) / uRip2.y);
      // impact pushes the net away (bulge) + travelling ripples
      float bulge = exp(-r * r / (uRip2.x * uRip2.x * 0.5)) * exp(-dt * uRip2.w * 0.8) * smoothstep(0.0, 0.06, dt);
      dn -= uRip.w * (bulge * 1.4 + env * front * wv);
      shade = 1.0 + 0.35 * env * front * cos(6.2831853 * (r - uRip2.z * dt) / uRip2.y);
    }
  }
  return vec3(px, shade);
}
vec3 worldAt(vec2 uv, float t, mat4 mdl, out float shade) {
  vec2 px = mix(uRect.xy, uRect.zw, uv);
  float dn = disp(uv);
  vec3 r = deform(px, dn, t);
  shade = r.z;
  return (mdl * vec4(unproj(r.xy, dn), 1.0)).xyz;
}
void main() {
  vUV = aUV;
  float sh, sh2;
  vec3 w = worldAt(aUV, uTime.x, uMod, sh);
  vec3 wp = worldAt(aUV, uTime.y, uModp, sh2);
  vec3 wn = worldAt(aUV, uTime.z, uModn, sh2);
  vShade = sh;
  vW = w;
  vPx = mix(uRect.xy, uRect.zw, aUV);
  vec4 c = uVP * vec4(w, 1.0);
  vec4 cp = uVPp * vec4(wp, 1.0);
  vec4 cn = uVPn * vec4(wn, 1.0);
  vVel = (cn.xy / max(cn.w, 1e-4) - cp.xy / max(cp.w, 1e-4)) * 0.5 * uRes;
  vDepth = c.w;
  vN = vec3(0.0, 0.0, 1.0);
  if (uNormals > 0.5) {
    vec2 ts = 1.0 / vec2(textureSize(uDisp, 0));
    float s0;
    vec3 a = worldAt(aUV + vec2(ts.x * 2.0, 0.0), uTime.x, uMod, s0);
    vec3 b = worldAt(aUV + vec2(0.0, ts.y * 2.0), uTime.x, uMod, s0);
    vN = normalize(cross(b - w, a - w));
    if (vN.z < 0.0) vN = -vN;
  }
  gl_Position = c;
}`;

SH.layerFS = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform sampler2D uEnv;
uniform float uAlpha;
uniform vec3 uGain;        // colour gain (linear)
uniform float uMetal;
uniform vec3 uEye;
uniform vec4 uSweep;       // dir.xy (screen), position, width
uniform vec4 uSweep2;      // intensity, colour mix (0 white -> 1 blue), env strength, spec power
uniform vec4 uGlow;        // green glow boost, panel pulse, -, -
uniform vec4 uScan;        // screen scanline strength, pixel grid scale, -, -
uniform vec4 uRevL;        // reveal line a.xy, b.xy (source px)
uniform vec2 uRevP;        // reveal progress (0..1 along a->b, <0 disabled), softness
uniform vec2 uRes;
in vec2 vUV;
in vec2 vVel;
in float vDepth;
in vec3 vN;
in vec3 vW;
in float vShade;
in vec2 vPx;
layout(location=0) out vec4 oCol;
layout(location=1) out vec4 oAux;
vec3 toLin(vec3 c) { return pow(max(c, 0.0), vec3(2.2)); }
void main() {
  vec4 c = texture(uTex, vUV);
  float a = c.a * uAlpha;
  if (uRevP.x >= 0.0) {
    vec2 ab = uRevL.zw - uRevL.xy;
    float h = dot(vPx - uRevL.xy, ab) / dot(ab, ab);
    a *= 1.0 - smoothstep(uRevP.x - uRevP.y, uRevP.x, h);
  }
  if (a < 0.003) discard;
  vec3 rgb = toLin(c.rgb / max(c.a, 1e-4));
  rgb *= uGain * vShade;
  if (uMetal > 0.0) {
    vec3 V = normalize(uEye - vW);
    vec3 N = normalize(vN);
    vec3 R = reflect(-V, N);
    // environment: the scene's own background plate mapped on a sphere
    vec2 eu = vec2(0.5 + atan(R.x, -R.z) / 3.14159 * 0.9, 0.5 - asin(clamp(R.y, -1.0, 1.0)) / 3.14159 * 1.1);
    vec3 env = toLin(textureLod(uEnv, eu, 3.5).rgb);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    float lum = dot(rgb, vec3(0.3, 0.55, 0.15));
    float sat = max(rgb.r, max(rgb.g, rgb.b)) - min(rgb.r, min(rgb.g, rgb.b));
    float metalMask = uMetal * smoothstep(0.35, 0.05, sat / max(lum, 0.02) * 0.25 + 0.0);
    rgb = mix(rgb, rgb * 0.75 + env * 0.9, metalMask * uSweep2.z * (0.35 + 0.65 * fres));
    // travelling specular band in screen space (the light sweep across the metal)
    vec2 sp = gl_FragCoord.xy / uRes;
    float d = dot(sp - 0.5, normalize(uSweep.xy)) - uSweep.z;
    float band = exp(-d * d / (uSweep.w * uSweep.w));
    float spec = pow(max(dot(R, normalize(vec3(-0.3, 0.6, 0.75))), 0.0), uSweep2.w);
    vec3 scol = mix(vec3(1.0, 0.97, 0.92), vec3(0.55, 0.75, 1.25), uSweep2.y);
    rgb += scol * metalMask * (band * uSweep2.x * (0.4 + 1.6 * fres + lum * 2.0) + spec * 0.6 * uSweep2.z);
  }
  if (uGlow.x > 0.0) {
    float g = rgb.g - max(rgb.r, rgb.b) * 1.1;
    float gm = smoothstep(0.02, 0.25, g);
    rgb += vec3(0.25, 1.0, 0.3) * gm * uGlow.x * (rgb.g + 0.05);
  }
  if (uScan.x > 0.0) {
    vec2 p = vPx * uScan.y;
    float row = 0.55 + 0.45 * smoothstep(0.15, 0.5, abs(fract(p.y) - 0.5));
    float col3 = fract(p.x * 3.0 / 3.0) * 3.0;
    vec3 mask = vec3(step(col3, 1.0), step(1.0, col3) * step(col3, 2.0), step(2.0, col3));
    rgb = mix(rgb, rgb * row * (0.35 + 1.9 * mask), uScan.x);
  }
  oCol = vec4(rgb * a, a);
  oAux = vec4(vVel * a, vDepth * a, a);
}`;

// ------------------------------------------------------------------ fullscreen helpers
SH.fsVS = `#version 300 es
precision highp float;
out vec2 vUV;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUV = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// circle of confusion + half-res downsample: out rgb, coc (px, signed: + far, - near)
SH.dofPrep = `#version 300 es
precision highp float;
uniform sampler2D uCol, uAux;
uniform vec4 uFocus;  // focusDist, aperture(px), maxCoc(px), -
in vec2 vUV; out vec4 o;
void main() {
  vec4 c = texture(uCol, vUV);
  vec4 x = texture(uAux, vUV);
  float z = x.a > 0.01 ? x.b / x.a : 1e4;
  float coc = uFocus.y * (1.0 - uFocus.x / max(z, 1e-3));
  coc = clamp(coc, -uFocus.z, uFocus.z);
  o = vec4(c.rgb, coc);
}`;

SH.dofBlur = `#version 300 es
precision highp float;
uniform sampler2D uSrc;   // half res: rgb + coc (full-res px)
uniform vec2 uPx;         // 1/size (half res)
uniform float uMax;       // max coc in half-res px
in vec2 vUV; out vec4 o;
void main() {
  vec4 c0 = texture(uSrc, vUV);
  float cs = abs(c0.a) * 0.5;
  vec3 col = c0.rgb; float tot = 1.0;
  float radius = 0.8;
  float ang = 0.0;
  for (int i = 0; i < 64; i++) {
    if (radius >= uMax) break;
    vec2 tc = vUV + vec2(cos(ang), sin(ang)) * uPx * radius;
    vec4 s = texture(uSrc, tc);
    float ss = abs(s.a) * 0.5;
    if (s.a > c0.a) ss = clamp(ss, 0.0, cs * 2.0);   // farther samples cannot bleed over sharper near pixels
    float m = smoothstep(radius - 0.5, radius + 0.5, ss);
    col += mix(col / tot, s.rgb, m);
    tot += 1.0;
    radius += 1.15 / radius;
    ang += 2.39996323;
  }
  o = vec4(col / tot, c0.a);
}`;

SH.dofComp = `#version 300 es
precision highp float;
uniform sampler2D uCol, uBlur;
in vec2 vUV; out vec4 o;
void main() {
  vec4 c = texture(uCol, vUV);
  vec4 b = texture(uBlur, vUV);
  float k = smoothstep(0.6, 2.2, abs(b.a));
  o = vec4(mix(c.rgb, b.rgb, k), c.a);
}`;

SH.fill = `#version 300 es
precision highp float;
uniform sampler2D uCol;
in vec2 vUV; out vec4 o;
void main() {
  vec4 c = textureLod(uCol, vUV, 0.0);
  if (c.a > 0.998) { o = vec4(c.rgb, 1.0); return; }
  vec3 f = vec3(0.0); float found = 0.0;
  for (int l = 2; l <= 10; l++) {
    vec4 m = textureLod(uCol, vUV, float(l));
    if (m.a > 0.05) { f = m.rgb / m.a; found = 1.0; break; }
  }
  o = vec4(c.rgb + (1.0 - c.a) * f * found, 1.0);
}`;

SH.mblur = `#version 300 es
precision highp float;
uniform sampler2D uCol, uAux;
uniform vec2 uPx;
uniform float uScale;
in vec2 vUV; out vec4 o;
void main() {
  vec4 x = texture(uAux, vUV);
  vec2 v = x.a > 0.01 ? x.rg / x.a : vec2(0.0);
  v *= uScale;
  float l = length(v);
  if (l < 0.75) { o = texture(uCol, vUV); return; }
  if (l > 260.0) v *= 260.0 / l;
  vec4 acc = vec4(0.0);
  const int N = 16;
  for (int i = 0; i < N; i++) {
    float f = (float(i) + 0.5) / float(N) - 0.5;
    acc += texture(uCol, vUV + v * f * uPx);
  }
  o = acc / float(N);
}`;

// ------------------------------------------------------------------ particles (camera-facing, motion-stretched, bokeh)
SH.partVS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aSeed;    // 4 randoms
uniform mat4 uVP, uVPp, uVPn;
uniform vec3 uTime;                  // t, t-, t+
uniform vec3 uC, uSz;                // emitter box centre / size (world)
uniform vec4 uP;                     // fall speed, sway, size, spin
uniform vec4 uF;                     // focus dist, aperture px, max coc, type
uniform vec3 uWind;
uniform vec2 uRes;
uniform float uCount;
out vec2 vQ;      // quad coords
out vec4 vInfo;   // aspect, glint, coc, depth
out vec3 vCol;
out float vAlong;
out vec2 vStretch;
out float vNear;
vec3 hue(float h) {
  // confetti palette: gold / white / silver from the source images
  vec3 gold = vec3(1.0, 0.72, 0.22), white = vec3(1.0, 0.98, 0.94), silver = vec3(0.78, 0.82, 0.9);
  return h < 0.62 ? gold : (h < 0.9 ? white : silver);
}
vec3 posAt(float t, vec4 s) {
  float typ = uF.w;
  vec3 p = uC + (s.xyz - 0.5) * uSz;
  if (typ < 0.5) {               // confetti: falling, swaying, wrapped in the box
    float fall = uP.x * (0.6 + 0.8 * s.w);
    p.y = uC.y + uSz.y * 0.5 - mod(uC.y + uSz.y * 0.5 - p.y + fall * t, uSz.y);
    p.x += sin(t * (1.3 + s.w * 1.7) + s.x * 31.0) * uP.y + uWind.x * t;
    p.z += cos(t * (1.1 + s.y * 1.3) + s.z * 17.0) * uP.y * 0.7 + uWind.z * t;
  } else if (typ < 1.5) {        // turf: ballistic from the box origin
    float t0 = s.w * 0.25;
    float tt = max(t - t0, 0.0);
    vec3 v0 = vec3((s.x - 0.5) * 2.0, 0.6 + s.y * 1.6, (s.z - 0.3) * 1.2) * uP.x;
    p = uC + vec3(0.0) + v0 * tt + vec3(0.0, -4.5, 0.0) * tt * tt * uP.y + uWind * tt;
  } else {                       // dust: slow drift
    p += vec3(sin(t * 0.4 + s.w * 9.0), cos(t * 0.3 + s.x * 7.0), sin(t * 0.35 + s.y * 5.0)) * uP.y + uWind * t;
  }
  return p;
}
void main() {
  vec4 s = aSeed;
  vec3 p = posAt(uTime.x, s), pp = posAt(uTime.y, s), pn = posAt(uTime.z, s);
  vec4 c = uVP * vec4(p, 1.0), cp = uVPp * vec4(pp, 1.0), cn = uVPn * vec4(pn, 1.0);
  vec2 sc = c.xy / c.w * 0.5 * uRes, scp = cp.xy / cp.w * 0.5 * uRes, scn = cn.xy / cn.w * 0.5 * uRes;
  vec2 vel = scn - scp;
  float z = c.w;
  float sizePx = min(uP.z * (0.55 + 0.9 * fract(s.w * 7.3)) / max(z, 0.05) * uRes.y * 0.5, 26.0);
  float coc = abs(uF.y * (1.0 - uF.x / max(z, 1e-3)));
  coc = min(coc, uF.z);
  float r = max(sizePx, 0.6) + coc;
  float spin = uTime.x * uP.w * (0.7 + s.w) + s.x * 6.28;
  float asp = 0.25 + 0.75 * abs(cos(spin));
  float glint = pow(abs(cos(spin * 1.37 + s.y * 3.0)), 24.0);
  float vl = length(vel);
  vec2 dir = vl > 0.5 ? vel / vl : vec2(cos(s.z * 6.28 + spin * 0.3), sin(s.z * 6.28 + spin * 0.3));
  vec2 perp = vec2(-dir.y, dir.x);
  vec2 off = dir * aCorner.x * (r + vl * 0.5) + perp * aCorner.y * r * (vl > 0.5 ? 1.0 : asp);
  vQ = aCorner;
  vStretch = vec2(r + vl * 0.5, r);
  vAlong = vl;
  vInfo = vec4(asp, glint * smoothstep(0.9, 2.0, z), coc / max(r, 1e-3), z);
  vNear = smoothstep(0.35, 1.1, z);
  float typ = uF.w;
  vCol = typ < 0.5 ? hue(fract(s.w * 13.7)) : (typ < 1.5 ? mix(vec3(0.16, 0.24, 0.06), vec3(0.28, 0.19, 0.09), fract(s.y * 9.1)) : vec3(1.0, 0.95, 0.85));
  if (z < 0.05 || s.w * uCount > uCount) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  gl_Position = vec4((sc + off) / (0.5 * uRes) * c.w, 0.0, c.w);
}`;

SH.partFS = `#version 300 es
precision highp float;
uniform sampler2D uAux;
uniform vec2 uRes;
uniform vec4 uF;
uniform float uAlpha;
uniform float uBright;
in vec2 vQ; in vec4 vInfo; in vec3 vCol; in float vAlong; in vec2 vStretch; in float vNear;
out vec4 o;
void main() {
  vec4 x = texture(uAux, gl_FragCoord.xy / uRes);
  float sz = x.a > 0.05 ? x.b / x.a : 1e4;
  if (vInfo.w > sz + 0.02 * sz) discard;     // occluded by the scene
  float soft = clamp(vInfo.z, 0.12, 1.0);
  vec2 q = abs(vQ);
  float m = (1.0 - smoothstep(1.0 - soft, 1.0, q.x)) * (1.0 - smoothstep(1.0 - soft, 1.0, q.y));
  float area = 1.0 / (1.0 + vInfo.z * vInfo.z * 2.0) / (1.0 + vAlong / max(vStretch.y, 1.0) * 0.5);
  float typ = uF.w;
  vec3 c = vCol * (0.75 + 2.6 * vInfo.y) * uBright;
  float a = m * uAlpha * (typ > 1.5 ? 0.35 : 1.0) * max(area, 0.15) * vNear;
  if (a < 0.003) discard;
  o = vec4(pow(c, vec3(2.2)) * a, a);
}`;

// ------------------------------------------------------------------ transition / compositing
SH.combine = `#version 300 es
precision highp float;
uniform sampler2D uA, uB, uMask;
uniform int uMode;
uniform float uP;
uniform vec4 uPar;      // mode params
uniform vec4 uPar2;
in vec2 vUV; out vec4 o;
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec3 A = texture(uA, vUV).rgb;
  if (uMode == 0) { o = vec4(A, 1.0); return; }
  vec3 B = texture(uB, vUV).rgb;
  float p = uP;
  float m = 0.0;
  if (uMode == 1 || uMode == 2) {               // light (1) / shadow (2) driven reveal
    vec3 Ab = textureLod(uA, vUV, 5.5).rgb;
    float l = lum(mix(A, Ab, 0.85));
    l = uMode == 1 ? l / (l + 0.35) : 1.0 - l / (l + 0.08);
    float n = vnoise(vUV * vec2(3.0, 5.0) + uPar.zw) * 0.18;
    float thr = mix(1.15, -0.25, p);
    m = smoothstep(thr, thr + uPar.x, l + n);
    if (uMode == 1) A *= 1.0 + uPar.y * smoothstep(0.0, 0.7, p) * smoothstep(0.25, 0.9, l);
    else A *= 1.0 - 0.85 * smoothstep(0.0, 0.8, p) * (1.0 - smoothstep(0.0, 0.6, l));
    m = max(m, smoothstep(0.82, 1.0, p));
    if (uMode == 1) B *= 1.0 + uPar.y * 0.6 * (1.0 - smoothstep(0.4, 1.0, p));
  } else if (uMode == 3) {                      // portal mask rendered from scene A
    float mk = texture(uMask, vUV).r;
    m = clamp(mk * uPar.x, 0.0, 1.0);
    m = max(m, smoothstep(0.85, 1.0, p));
    // a thin bright rim at the portal border
    float rim = smoothstep(0.0, 0.5, mk) * (1.0 - smoothstep(0.5, 1.0, mk));
    A += vec3(0.9, 1.0, 0.9) * rim * uPar.y * (1.0 - p);
  } else if (uMode == 4) {                      // directional whip wipe along motion
    vec2 d = normalize(uPar.xy);
    float x = dot(vUV - 0.5, d) * 0.7 + 0.5;
    float n = vnoise(vUV * 9.0 + uPar.zw) * 0.18;
    m = smoothstep(p * 1.6 - 0.35, p * 1.6 - 0.05, 1.0 - x + n);
  } else if (uMode == 5) {                      // radial burst from a point
    float r = length((vUV - uPar.xy) * vec2(0.5625, 1.0));
    float n = vnoise(vUV * 12.0 + uPar.zw) * 0.08;
    m = 1.0 - smoothstep(p * 1.3 - 0.12, p * 1.3, r + n);
  }
  o = vec4(mix(A, B, clamp(m, 0.0, 1.0)), 1.0);
}`;

SH.portal = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform int uShape;      // 0: layer alpha, 1: ellipse in source px, 2: net holes (1-alpha in region)
uniform vec4 uRectE;     // ellipse cx, cy, rx, ry (source px)
uniform float uFeather;
in vec2 vUV; in vec2 vPx;
out vec4 o;
void main() {
  float a = texture(uTex, vUV).a;
  float m = a;
  if (uShape == 1) {
    vec2 q = (vPx - uRectE.xy) / uRectE.zw;
    m = 1.0 - smoothstep(1.0 - uFeather, 1.0, length(q));
  } else if (uShape == 2) {
    m = (1.0 - smoothstep(0.08, 0.45, a));
  }
  o = vec4(m, 0.0, 0.0, 1.0);
}`;

SH.portalVS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aUV;
uniform sampler2D uDisp;
uniform vec4 uRect; uniform vec2 uSrc; uniform vec2 uTan; uniform vec2 uZab; uniform vec3 uRel;
uniform mat4 uVP, uMod;
out vec2 vUV; out vec2 vPx;
void main() {
  vec2 px = mix(uRect.xy, uRect.zw, aUV);
  float d = textureLod(uDisp, aUV, 0.0).r;
  float dn = uRel.x + uRel.y * (d - uRel.x) + uRel.z;
  float z = 1.0 / max(dn * uZab.x + uZab.y, 1e-4);
  vec3 w = vec3((px.x / uSrc.x - 0.5) * 2.0 * uTan.x * z, (0.5 - px.y / uSrc.y) * 2.0 * uTan.y * z, -z);
  vUV = aUV; vPx = px;
  gl_Position = uVP * uMod * vec4(w, 1.0);
}`;

// ------------------------------------------------------------------ bloom / glare / final
SH.bright = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform float uThr; uniform vec2 uPx;
in vec2 vUV; out vec4 o;
void main() {
  vec3 c = vec3(0.0);
  c += texture(uSrc, vUV + uPx * vec2(-1, -1)).rgb; c += texture(uSrc, vUV + uPx * vec2(1, -1)).rgb;
  c += texture(uSrc, vUV + uPx * vec2(-1, 1)).rgb;  c += texture(uSrc, vUV + uPx * vec2(1, 1)).rgb;
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  o = vec4(c * max(l - uThr, 0.0) / max(l, 1e-4), 1.0);
}`;
SH.down = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform vec2 uPx;
in vec2 vUV; out vec4 o;
void main() {
  vec3 c = texture(uSrc, vUV).rgb * 4.0;
  c += texture(uSrc, vUV + uPx * vec2(-1, -1)).rgb + texture(uSrc, vUV + uPx * vec2(1, -1)).rgb;
  c += texture(uSrc, vUV + uPx * vec2(-1, 1)).rgb + texture(uSrc, vUV + uPx * vec2(1, 1)).rgb;
  o = vec4(c / 8.0, 1.0);
}`;
SH.up = `#version 300 es
precision highp float;
uniform sampler2D uSrc, uBase; uniform vec2 uPx; uniform float uW;
in vec2 vUV; out vec4 o;
void main() {
  vec3 c = vec3(0.0);
  c += texture(uSrc, vUV + uPx * vec2(-1, -1)).rgb; c += texture(uSrc, vUV + uPx * vec2(0, -1)).rgb * 2.0; c += texture(uSrc, vUV + uPx * vec2(1, -1)).rgb;
  c += texture(uSrc, vUV + uPx * vec2(-1, 0)).rgb * 2.0; c += texture(uSrc, vUV).rgb * 4.0; c += texture(uSrc, vUV + uPx * vec2(1, 0)).rgb * 2.0;
  c += texture(uSrc, vUV + uPx * vec2(-1, 1)).rgb; c += texture(uSrc, vUV + uPx * vec2(0, 1)).rgb * 2.0; c += texture(uSrc, vUV + uPx * vec2(1, 1)).rgb;
  o = vec4(texture(uBase, vUV).rgb + c / 16.0 * uW, 1.0);
}`;
// star streaks + god rays from the bright pass (quarter res)
SH.glare = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform vec2 uPx;
uniform vec4 uStar;     // intensity, length(px), rotation, rays(4/6)
uniform vec4 uRays;     // light pos uv.xy, intensity, decay
in vec2 vUV; out vec4 o;
void main() {
  vec3 acc = vec3(0.0);
  if (uStar.x > 0.0) {
    int rays = int(uStar.w);
    for (int r = 0; r < 6; r++) {
      if (r >= rays) break;
      float a = uStar.z + 3.14159 * float(r) / float(rays);
      vec2 d = vec2(cos(a), sin(a) * 0.5625) * uPx.x * 1080.0 / 1080.0;
      for (int i = 1; i <= 14; i++) {
        float f = float(i) / 14.0;
        float w = pow(1.0 - f, 2.2);
        vec2 off = d * f * uStar.y;
        acc += (texture(uSrc, vUV + off).rgb + texture(uSrc, vUV - off).rgb) * w;
      }
    }
    acc *= uStar.x / 14.0;
  }
  if (uRays.z > 0.0) {
    vec2 dv = (uRays.xy - vUV) / 40.0;
    vec2 tc = vUV; float w = 1.0; vec3 g = vec3(0.0);
    for (int i = 0; i < 40; i++) { tc += dv; g += texture(uSrc, tc).rgb * w; w *= uRays.w; }
    acc += g * uRays.z / 40.0;
  }
  o = vec4(acc, 1.0);
}`;

SH.final = `#version 300 es
precision highp float;
uniform sampler2D uSrc, uBloom, uGlare;
uniform float uBloomW, uGlareW;
uniform vec4 uGrade;     // exposure, contrast, saturation, vignette
uniform vec3 uTint;      // multiplicative tint (linear)
uniform vec3 uLift;
uniform vec4 uLens;      // chromatic aberration, grain, frame, flipY
uniform vec2 uRes;
uniform float uFade;     // fade to black (only for the very end if wanted)
in vec2 vUV; out vec4 o;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = vUV;
  if (uLens.w > 0.5) uv.y = 1.0 - uv.y;
  vec2 cc = uv - 0.5;
  float r2 = dot(cc * vec2(0.5625, 1.0), cc * vec2(0.5625, 1.0));
  vec3 c;
  if (uLens.x > 0.0) {
    vec2 off = cc * r2 * uLens.x * 0.04;
    c = vec3(texture(uSrc, uv - off).r, texture(uSrc, uv).g, texture(uSrc, uv + off).b);
  } else c = texture(uSrc, uv).rgb;
  c += texture(uBloom, uv).rgb * uBloomW;
  c += texture(uGlare, uv).rgb * uGlareW;
  c *= uGrade.x * uTint;
  c += uLift;
  // soft highlight shoulder (keeps everything below ~0.8 untouched)
  vec3 hi = max(c - 0.8, 0.0);
  c = min(c, 0.8) + 0.2 * (1.0 - exp(-hi / 0.2));
  vec3 g = pow(max(c, 0.0), vec3(1.0 / 2.2));
  g = (g - 0.5) * uGrade.y + 0.5;
  float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
  g = mix(vec3(l), g, uGrade.z);
  g *= 1.0 - uGrade.w * smoothstep(0.12, 0.62, r2 * 2.2);
  g += (h(gl_FragCoord.xy + uLens.z * 17.0) - 0.5) * uLens.y;
  g *= uFade;
  o = vec4(clamp(g, 0.0, 1.0), 1.0);
}`;

SH.copy = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
in vec2 vUV; out vec4 o;
void main() { o = texture(uSrc, vUV); }`;
