// Cel-shading materials: two-tone toon shader, inverted-hull ink outline, shared lighting uniforms.
import * as THREE from 'three';

// Shared uniforms (same object references in every material => one update drives everything)
export const SH = {
  uLightDir: { value: new THREE.Vector3(-0.45, 0.62, 0.64).normalize() },
  uRimDir: { value: new THREE.Vector3(0.5, 0.25, -0.83).normalize() },
  uRimColor: { value: new THREE.Color(1.0, 0.62, 0.32) },
  uFogColor: { value: new THREE.Color(0.62, 0.3, 0.4) },
  uFogDensity: { value: 0.006 },
  uPxScale: { value: 0.0004 }, // world units per reference pixel at depth 1
  uOutlineColor: { value: new THREE.Color(0.09, 0.05, 0.11) },
  uGrade: { value: new THREE.Color(1, 1, 1) }, // global multiply
};

const TOON_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vVPos;
varying vec3 vLocal;
varying vec3 vWPos;
#ifdef USE_MAP
varying vec2 vUv;
#endif
void main(){
  vec4 lp = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    lp = instanceMatrix * lp;
    vec3 nn = mat3(instanceMatrix) * normal;
  #else
    vec3 nn = normal;
  #endif
  vLocal = position;
  vec4 wp = modelMatrix * lp;
  vWPos = wp.xyz;
  vec4 mv = viewMatrix * wp;
  vVPos = mv.xyz;
  vN = normalize(normalMatrix * nn);
  #ifdef USE_MAP
    vUv = uv;
  #endif
  gl_Position = projectionMatrix * mv;
}`;

const TOON_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uShade;
uniform float uThresh;
uniform float uRimAmt;
uniform vec3 uLightDir;
uniform vec3 uRimDir;
uniform vec3 uRimColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uFogAmt;
uniform vec3 uGlowColor;
uniform float uGlowAmt;
uniform vec3 uSilColor;
uniform float uSil;
uniform float uSpec;
uniform vec3 uSpecColor;
uniform vec3 uGrade;
uniform float uHeat;      // fire glow from below (environment)
uniform float uEmissive;  // unlit multiplier
varying vec3 vN;
varying vec3 vVPos;
varying vec3 vLocal;
varying vec3 vWPos;
#ifdef USE_MAP
uniform sampler2D map;
uniform vec2 uMapScale;
varying vec2 vUv;
#endif
#ifdef USE_FACE
uniform sampler2D uFace;
uniform vec4 uFaceRect;
#endif
void main(){
  vec3 N = normalize(vN);
  if(!gl_FrontFacing) N = -N;
  vec3 V = normalize(-vVPos);
  vec3 L = normalize((viewMatrix * vec4(uLightDir, 0.0)).xyz);
  float ndl = dot(N, L);
  float lit = smoothstep(uThresh - 0.012, uThresh + 0.012, ndl);
  vec3 base = uColor;
  vec3 shade = uShade;
  #ifdef USE_MAP
    vec3 tex = texture2D(map, vUv * uMapScale).rgb;
    base *= tex; shade *= tex;
  #endif
  vec3 col = mix(shade, base, lit);
  // hair-style specular band
  if(uSpec > 0.0){
    vec3 H = normalize(L + V);
    float s = smoothstep(0.90, 0.915, dot(N, H)) * lit;
    col = mix(col, uSpecColor, s * uSpec);
  }
  #ifdef USE_FACE
    vec2 fuv = (vLocal.xy - uFaceRect.xy) / uFaceRect.zw;
    if(vLocal.z > 0.0 && fuv.x > 0.0 && fuv.x < 1.0 && fuv.y > 0.0 && fuv.y < 1.0){
      vec4 f = texture2D(uFace, fuv);
      col = mix(col, f.rgb * mix(0.86, 1.0, lit), f.a);
    }
  #endif
  float fr = 1.0 - max(dot(N, V), 0.0);
  vec3 R = normalize((viewMatrix * vec4(uRimDir, 0.0)).xyz);
  float rim = smoothstep(0.66, 0.70, fr) * smoothstep(0.05, 0.3, dot(N, R)) * uRimAmt;
  col = mix(col, uRimColor, rim * 0.9);
  float g = smoothstep(0.42, 0.5, fr) * uGlowAmt;
  col = mix(col, uGlowColor, clamp(g, 0.0, 1.0) * 0.9);
  col += uGlowColor * uGlowAmt * 0.10;
  // environment: warm fire light near the ground
  if(uHeat > 0.0){
    float h = exp(-max(vWPos.y, 0.0) * 0.16) * uHeat;
    col += vec3(1.0, 0.42, 0.12) * h * (0.35 + 0.65 * max(N.y * -0.3 + 0.7, 0.0));
  }
  col = mix(col, uSilColor, uSil);
  col *= uEmissive;
  float depth = length(vVPos);
  float fog = (1.0 - exp(-uFogDensity * uFogDensity * depth * depth)) * uFogAmt;
  col = mix(col, uFogColor, fog);
  col *= uGrade;
  gl_FragColor = vec4(col, 1.0);
}`;

const OUTLINE_VERT = /* glsl */ `
attribute vec3 onormal;
uniform float uPx;
uniform float uPxScale;
uniform float uMaxW;
void main(){
  vec4 lp = vec4(position, 1.0);
  vec3 nn = onormal;
  #ifdef USE_INSTANCING
    lp = instanceMatrix * lp;
    nn = mat3(instanceMatrix) * nn;
  #endif
  vec4 mv = modelViewMatrix * lp;
  vec3 n = normalize(normalMatrix * nn);
  float w = min(uPx * uPxScale * max(-mv.z, 0.05), uMaxW);
  mv.xyz += n * w;
  gl_Position = projectionMatrix * mv;
}`;

const OUTLINE_FRAG = /* glsl */ `
uniform vec3 uOutlineColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uGrade;
uniform vec3 uGlowColor;
uniform float uGlowAmt;
void main(){
  vec3 col = mix(uOutlineColor, uGlowColor * 0.55, clamp(uGlowAmt, 0.0, 1.0) * 0.5);
  gl_FragColor = vec4(col * uGrade, 1.0);
}`;

export function shadeOf(color, k = 1) {
  // derive a cool, purple-leaning shadow tone from a base colour
  const c = new THREE.Color(color);
  const hsl = {};
  c.getHSL(hsl);
  const out = new THREE.Color().setHSL(
    (hsl.h + (hsl.h > 0.75 || hsl.h < 0.2 ? -0.03 : 0.04) + 1) % 1,
    Math.min(1, hsl.s * 1.08 + 0.06),
    hsl.l * 0.6 * k
  );
  out.r = out.r * 0.92 + 0.02; out.b = out.b * 1.0 + 0.05;
  return out;
}

// group = per-character uniform bundle (glow, silhouette) so a whole character can be driven at once
export function makeGroupUniforms() {
  return {
    uGlowColor: { value: new THREE.Color(0.35, 1.0, 0.6) },
    uGlowAmt: { value: 0 },
    uSilColor: { value: new THREE.Color(0.08, 0.04, 0.1) },
    uSil: { value: 0 },
  };
}
const NO_GROUP = makeGroupUniforms();

export function toonMat(opts = {}) {
  const {
    color = '#ffffff', shade, thresh = 0.08, rim = 1, map, mapScale, face, faceRect,
    spec = 0, specColor = '#ffffff', group = NO_GROUP, side = THREE.FrontSide,
    heat = 0, fog = 1, emissive = 1,
  } = opts;
  const defines = {};
  if (map) defines.USE_MAP = '';
  if (face) defines.USE_FACE = '';
  const uniforms = {
    uColor: { value: new THREE.Color(color) },
    uShade: { value: shade ? new THREE.Color(shade) : shadeOf(color) },
    uThresh: { value: thresh },
    uRimAmt: { value: rim },
    uSpec: { value: spec },
    uSpecColor: { value: new THREE.Color(specColor) },
    uHeat: { value: heat },
    uFogAmt: { value: fog },
    uEmissive: { value: emissive },
    uLightDir: SH.uLightDir, uRimDir: SH.uRimDir, uRimColor: SH.uRimColor,
    uFogColor: SH.uFogColor, uFogDensity: SH.uFogDensity, uGrade: SH.uGrade,
    uGlowColor: group.uGlowColor, uGlowAmt: group.uGlowAmt,
    uSilColor: group.uSilColor, uSil: group.uSil,
  };
  if (map) { uniforms.map = { value: map }; uniforms.uMapScale = { value: mapScale || new THREE.Vector2(1, 1) }; }
  if (face) { uniforms.uFace = { value: face }; uniforms.uFaceRect = { value: faceRect }; }
  return new THREE.ShaderMaterial({ vertexShader: TOON_VERT, fragmentShader: TOON_FRAG, uniforms, defines, side });
}

export function outlineMat(px = 3, group = NO_GROUP, maxW = 0.03) {
  return new THREE.ShaderMaterial({
    vertexShader: OUTLINE_VERT, fragmentShader: OUTLINE_FRAG, side: THREE.BackSide,
    uniforms: {
      uPx: { value: px }, uMaxW: { value: maxW },
      uPxScale: SH.uPxScale, uOutlineColor: SH.uOutlineColor,
      uFogColor: SH.uFogColor, uFogDensity: SH.uFogDensity, uGrade: SH.uGrade,
      uGlowColor: group.uGlowColor, uGlowAmt: group.uGlowAmt,
    },
  });
}

// Averaged-by-position normals so hulls stay closed on hard edges / seams
export function addOutlineNormals(geo) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const map = new Map();
  const key = (i) => `${Math.round(pos.getX(i) * 2e3)},${Math.round(pos.getY(i) * 2e3)},${Math.round(pos.getZ(i) * 2e3)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    let a = map.get(k);
    if (!a) { a = [0, 0, 0]; map.set(k, a); }
    a[0] += nor.getX(i); a[1] += nor.getY(i); a[2] += nor.getZ(i);
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const a = map.get(key(i));
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    out[i * 3] = a[0] / l; out[i * 3 + 1] = a[1] / l; out[i * 3 + 2] = a[2] / l;
  }
  geo.setAttribute('onormal', new THREE.BufferAttribute(out, 3));
  return geo;
}

// Mesh + ink hull child sharing the geometry
export function toonMesh(geo, mat, { outline = 3, group, maxW } = {}) {
  const m = new THREE.Mesh(geo, mat);
  if (outline > 0) {
    if (!geo.attributes.onormal) addOutlineNormals(geo);
    const o = new THREE.Mesh(geo, outlineMat(outline, group, maxW));
    o.userData.isOutline = true;
    m.add(o);
    m.userData.outline = o;
  }
  return m;
}
