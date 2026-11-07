'use strict';
/* =====================================================================
   UCL 3D — deterministic WebGL2 2.5D cinematic engine.
   Every source image is rebuilt as a 3D scene (AI depth -> displaced
   meshes, foreground + inpainted background layers). A real perspective
   camera flies through it. Per frame:
     scene pass (MRT: colour + [viewZ, velocity])  x1..2 targets
     -> velocity motion blur -> bokeh depth of field
     -> composite (bloom, anamorphic streaks, god rays, lensing,
        shockwaves, split-flap, grade, grain)
   window.frame(t) renders time t; window.grab() returns a JPEG.
   ===================================================================== */
const W = 1080, H = 1920, ASP = W / H, FPS = 60, DT = 1 / FPS, SHUTTER = .5;
const FOV0 = 50, TANH = Math.tan(FOV0 * Math.PI / 360), DEG = Math.PI / 180;
const canvas = document.getElementById('c');
const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, depth: false });
if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no float color buffers');
gl.getExtension('OES_texture_float_linear');

/* ---------------- math ---------------- */
const V3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]), norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
function rotAxis(v, k, a) { k = V3.norm(k); const c = Math.cos(a), s = Math.sin(a); const kv = V3.cross(k, v), kd = V3.dot(k, v); return [v[0] * c + kv[0] * s + k[0] * kd * (1 - c), v[1] * c + kv[1] * s + k[1] * kd * (1 - c), v[2] * c + kv[2] * s + k[2] * kd * (1 - c)]; }
function perspective(fovDeg, asp, n, f) {
  const t = 1 / Math.tan(fovDeg * DEG / 2), nf = 1 / (n - f);
  return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) * nf, -1, 0, 0, 2 * f * n * nf, 0]);
}
function lookAt(eye, tgt, roll) {
  const f = V3.norm(V3.sub(tgt, eye));
  let up0 = Math.abs(f[1]) > .98 ? [0, 0, -1] : [0, 1, 0];
  const x0 = V3.norm(V3.cross(f, up0)), y0 = V3.cross(x0, f);
  const up = V3.add(V3.mul(y0, Math.cos(roll)), V3.mul(x0, Math.sin(roll)));
  const z = V3.mul(f, -1), x = V3.norm(V3.cross(up, z)), y = V3.cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V3.dot(x, eye), -V3.dot(y, eye), -V3.dot(z, eye), 1]);
}
function mmul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
function camMats(c) { const v = lookAt(c.eye, c.tgt, c.roll || 0), p = perspective(c.fov || FOV0, ASP, .05, 400); return { V: v, P: p, VP: mmul(p, v) }; }
function project(c, w) { const m = camMats(c).VP; const x = m[0] * w[0] + m[4] * w[1] + m[8] * w[2] + m[12], y = m[1] * w[0] + m[5] * w[1] + m[9] * w[2] + m[13], ww = m[3] * w[0] + m[7] * w[1] + m[11] * w[2] + m[15]; return [x / ww * .5 + .5, .5 - y / ww * .5, ww]; }

/* ---------------- GL helpers ---------------- */
function prog(vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) + '\n' + s.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n'));
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name.replace('[0]', '')] = gl.getUniformLocation(p, info.name); }
  const a = {}; const na = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
  for (let i = 0; i < na; i++) { const info = gl.getActiveAttrib(p, i); a[info.name] = gl.getAttribLocation(p, info.name); }
  return { p, u, a };
}
function tex2D(w, h, internal, levels = 1, filter = gl.LINEAR) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texStorage2D(gl.TEXTURE_2D, levels, internal, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
function fboFor(texs, depth) {
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  texs.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
  if (depth) { const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); }
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo incomplete');
  return f;
}

/* ---------------- shared GLSL ---------------- */
const GCOMMON = `
float h11(float n){return fract(sin(n*127.1+311.7)*43758.5453);}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 rotA(vec3 v,vec3 k,float a){k=normalize(k);float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
`;
const GDEPTH = `
uniform sampler2D uDep; uniform float uZn,uZf,uTanH,uAsp;
vec2 depAt(vec2 uv){
  ivec2 sz=textureSize(uDep,0); vec2 p=clamp(uv,0.,1.)*vec2(sz)-.5; ivec2 i0=ivec2(floor(p)); vec2 f=fract(p); ivec2 mx=sz-1;
  vec2 r=vec2(0.);
  for(int j=0;j<2;j++)for(int i=0;i<2;i++){
    vec4 t=texelFetch(uDep,clamp(i0+ivec2(i,j),ivec2(0),mx),0);
    vec2 d=vec2((t.r*65280.+t.g*255.)/65535.,t.b);
    r+=d*(i==0?1.-f.x:f.x)*(j==0?1.-f.y:f.y);
  }
  return r;
}
vec3 dirOf(vec2 uv){return vec3((uv.x-.5)*2.*uTanH*uAsp,-(uv.y-.5)*2.*uTanH,-1.);}
float zOf(float d){return 1./(1./uZf+(1./uZn-1./uZf)*d);}
uniform sampler2D uMaskV;
float compD(vec2 uv){ vec2 d=depAt(uv); return textureLod(uMaskV,clamp(uv,0.,1.),0.).r>.5?d.x:d.y; }
`;

/* ---------- layer program: displaced depth mesh ---------- */
const VS_LAYER = `#version 300 es
in vec2 aG;
uniform vec4 uRange; uniform int uLayer;
uniform mat4 uVP,uPVP,uV; uniform vec3 uOff,uPOff;
uniform int uDef; uniform float uDefP,uPDefP,uDefR; uniform vec3 uDefC,uDefAx;
uniform float uRows[7],uPRows[7];
out vec2 vUv; out vec4 vC; out vec4 vP; out float vZ; out vec3 vW; out float vEdge;
${GCOMMON}${GDEPTH}
const float RY[7]=float[7](.129,.218,.307,.395,.483,.573,.663);
vec3 posAt(vec2 uv,float dp,float rows[7]){
  vec2 d=depAt(uv);
  float dd = uLayer==0 ? d.y : d.x;
  vec3 P=dirOf(uv)*zOf(dd);
  if(uLayer==2){
    for(int i=0;i<7;i++){ if(abs(uv.y-RY[i])<.05){
      float e=rows[i];
      vec2 cu=vec2(.75,RY[i]); vec3 C=dirOf(cu)*zOf(depAt(cu).x);
      vec3 q=P-C;
      q=rotA(q,vec3(1.,0.,0.),e*6.2831853*smoothstep(0.,1.,min(e,1.)));
      P=C*(1.-.17*e)+q;
    }}
  }
  if(uDef==1){ // gravitational collapse / explosion
    vec3 q=P-uDefC; float r=length(q); float rn=clamp(r/uDefR,0.,1.);
    float k=clamp(dp*1.55-rn*.55,0.,1.); k=k*k*(3.-2.*k);
    q=rotA(q,uDefAx,k*(4.5+4.*(1.-rn)));
    P=uDefC+q*pow(1.-k,1.4);
  }
  return P;
}
void main(){
  vec2 uv=mix(uRange.xy,uRange.zw,aG); vUv=uv;
  vEdge=0.;
  if(uLayer>=1){ vec2 st=vec2(1./239.,1./426.)*1.2; float zc=zOf(depAt(uv).x);
    float zr=zOf(depAt(uv+vec2(st.x,0.)).x), zl=zOf(depAt(uv-vec2(st.x,0.)).x), zu=zOf(depAt(uv+vec2(0.,st.y)).x), zd=zOf(depAt(uv-vec2(0.,st.y)).x);
    float g=max(abs((zr-zc)-(zc-zl)),abs((zu-zc)-(zc-zd)));   // curvature: steps, not slopes
    vEdge=step(.03,g/zc); }
  float r0[7]; float r1[7]; for(int i=0;i<7;i++){r0[i]=uRows[i];r1[i]=uPRows[i];}
  vec3 P=posAt(uv,uDefP,r0)+uOff; vec3 Pp=posAt(uv,uPDefP,r1)+uPOff;
  vW=P; vZ=-(uV*vec4(P,1.)).z;
  vC=uVP*vec4(P,1.); vP=uPVP*vec4(Pp,1.); gl_Position=vC;
}`;
const FS_OUT = `
layout(location=0) out vec4 oC; layout(location=1) out vec4 oG;
in vec4 vC; in vec4 vP; in float vZ;
void outG(){ vec2 v=(vC.xy/vC.w-vP.xy/vP.w)*.5; oG=vec4(vZ,v,1.); }
`;
const FS_LAYER = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec2 vUv; in vec3 vW; in float vEdge;
uniform sampler2D uCol,uMask; uniform int uLayer; uniform float uAsp;
uniform vec4 uBall; uniform vec3 uEye,uLightPos,uLightCol; uniform float uLightAmt,uRim,uExpo,uSpec;
uniform float uRows[7]; uniform vec3 uRowGlow;
${FS_OUT}
const float RY[7]=float[7](.129,.218,.307,.395,.483,.573,.663);
void main(){
  vec2 uv=vUv;
  float a=1.;
  if(uLayer>0){ a=texture(uMask,uv).r; if(a<.5||vEdge>.3||uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.) discard; }
  if(uLayer>0){ vec2 jx=dFdx(vUv)*vec2(941.,1672.), jy=dFdy(vUv)*vec2(941.,1672.);
    float A=dot(jx,jx),B=dot(jx,jy),C=dot(jy,jy),D=sqrt((A-C)*(A-C)+4.*B*B);
    float s1=sqrt(max((A+C+D)*.5,1e-12)), s2=sqrt(max((A+C-D)*.5,1e-12)); if(s1/s2>11.) discard; }
  if(uBall.z>0.){ vec2 d=(uv-uBall.xy)*vec2(uAsp,1.); float R=uBall.z*uAsp; float r=length(d);
    if(r<R){ float s=sin(uBall.w),c=cos(uBall.w); d=mat2(c,-s,s,c)*d; uv=uBall.xy+d/vec2(uAsp,1.);} }
  vec3 col=texture(uCol,uv).rgb;
  vec3 N=normalize(cross(dFdx(vW),dFdy(vW)));
  vec3 Vd=normalize(uEye-vW); if(dot(N,Vd)<0.) N=-N;
  if(uLayer==0) N=normalize(Vd+vec3(0.,.3,0.));
  vec3 L=normalize(uLightPos-vW);
  float diff=max(dot(N,L),0.);
  float lum=dot(col,vec3(.299,.587,.114));
  float spec=pow(max(dot(N,normalize(L+Vd)),0.),36.)*(.08+lum*lum)*uSpec;
  float fres=pow(1.-max(dot(N,Vd),0.),3.);
  col=col*(1.+uLightAmt*(diff*.4-.14))+uLightCol*(spec*uLightAmt*.55+fres*uRim*.3);
  if(uLayer==2){ for(int i=0;i<7;i++) if(abs(uv.y-RY[i])<.05){ float e=uRows[i]; float edge=smoothstep(.75,.5,a);
      col+=uRowGlow*(e>0.?(.18+.6*exp(-e*4.)):0.)*(.4+edge); } }
  oC=vec4(col*uExpo,1.); outG();
}`;

/* ---------- glass shards ---------- */
const VS_SHARD = `#version 300 es
in vec2 aUv; in vec2 aCen; in vec3 aBary; in float aRnd;
uniform mat4 uVP,uPVP,uV; uniform float uSP,uPSP; uniform vec2 uImp;
out vec2 vUv; out vec3 vBary; out vec4 vC; out vec4 vP; out float vZ; out float vQ; out vec3 vW;
${GCOMMON}${GDEPTH}
vec3 pos(float p,out float q){
  vec3 P=dirOf(aUv)*zOf(compD(aUv)); vec3 C=dirOf(aCen)*zOf(compD(aCen)); vec3 I=dirOf(uImp)*zOf(compD(uImp));
  float dist=length((aCen-uImp)*vec2(uAsp,1.));
  q=clamp((p-dist*.55-aRnd*.12)/.6,0.,1.);
  float qq=q*q;
  vec3 ax=normalize(vec3(aRnd-.5,fract(aRnd*7.3)-.5,fract(aRnd*3.1)-.5+.2));
  vec3 d=rotA(P-C,ax,qq*(3.+aRnd*7.));
  vec3 out1=normalize(C-I+vec3(0.,0.,.001));
  vec3 mv=out1*qq*(1.6+aRnd*1.8)+vec3(0.,0.,1.)*qq*(2.2+aRnd*3.5)-vec3(0.,1.,0.)*qq*qq*2.5;
  return C+d*(1.-qq*.25)+mv;
}
void main(){ vUv=aUv; vBary=aBary; float q,qp; vec3 P=pos(uSP,q),Pp=pos(uPSP,qp); vQ=q; vW=P;
  vZ=-(uV*vec4(P,1.)).z; vC=uVP*vec4(P,1.); vP=uPVP*vec4(Pp,1.); gl_Position=vC; }`;
const FS_SHARD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec2 vUv; in vec3 vBary; in float vQ; in vec3 vW;
uniform sampler2D uCol; uniform float uCrack; uniform vec2 uImp; uniform float uAsp; uniform float uExpo;
${FS_OUT}
void main(){
  vec3 col=texture(uCol,vUv).rgb;
  float e=min(vBary.x,min(vBary.y,vBary.z));
  float dist=length((vUv-uImp)*vec2(uAsp,1.));
  float crack=smoothstep(.035,.0,e)*smoothstep(uCrack*1.4,uCrack*1.4-.25,dist)*step(.001,uCrack);
  vec3 N=normalize(cross(dFdx(vW),dFdy(vW)));
  float glint=pow(abs(N.x*.6+N.y*.8),12.)*vQ;
  col=col*(1.-vQ*.15)+vec3(1.,.97,.92)*(crack*1.6+smoothstep(.05,.0,e)*vQ*1.2+glint*1.5);
  oC=vec4(col*uExpo,1.); outG();
}`;

/* ---------- particle disintegration / morph ---------- */
const VS_POINTS = `#version 300 es
in vec2 aG;
uniform sampler2D uDepB,uColA,uColB,uMaskB; uniform float uZnB,uZfB;
uniform mat4 uVA,uVB,uPVA,uPVB,uProj,uPV; uniform float uE,uPE; uniform vec4 uSc;
out vec3 vCol; out vec4 vC; out vec4 vP; out float vZ;
${GCOMMON}${GDEPTH}
vec3 at(sampler2D dep,float zn,float zf,vec2 uv){ ivec2 sz=textureSize(dep,0); vec4 t=texelFetch(dep,ivec2(uv*vec2(sz)),0); float d=textureLod(uMaskB,uv,0.).r>.5?(t.r*65280.+t.g*255.)/65535.:t.b; return dirOf(uv)*(1./(1./zf+(1./zn-1./zf)*d)); }
vec3 pos(float E,mat4 VA,mat4 VB,vec2 sc,out float ee){
  float h=h21(aG*91.7), h2=h21(aG*37.1+5.);
  ee=clamp(E*1.7-(aG.x*.45+h*.25),0.,1.); ee=ee*ee*(3.-2.*ee);
  vec3 A=(VA*vec4(dirOf(aG)*zOf(compD(aG)),1.)).xyz;
  vec3 B=(VB*vec4(at(uDepB,uZnB,uZfB,aG),1.)).xyz;
  A.xy*=sc.x; B.xy*=sc.y;
  vec3 m=mix(A,B,ee);
  float s=sin(3.14159*ee);
  vec3 n=vec3(sin(h*40.+aG.y*9.+E*6.),cos(h2*31.+aG.x*7.-E*5.),sin(h*17.+h2*9.));
  m+=n*s*(.55+h2*.9)+vec3(.9,.25,1.6*h2)*s*s;
  m.xy=mat2(cos(s*.6),-sin(s*.6),sin(s*.6),cos(s*.6))*m.xy;
  return m;
}
void main(){
  float ee,eep; vec3 p=pos(uE,uVA,uVB,uSc.xy,ee), pp=pos(uPE,uPVA,uPVB,uSc.zw,eep);
  vec3 ca=texture(uColA,aG).rgb, cb=texture(uColB,aG).rgb;
  vCol=mix(ca,cb,smoothstep(.35,.65,ee))*(1.+sin(3.14159*ee)*1.1);
  vZ=-p.z; vC=uProj*vec4(p,1.); vP=uProj*vec4(pp,1.); gl_Position=vC;
  gl_PointSize=5.6*(1.+sin(3.14159*ee)*.8)*clamp(4.5/max(vZ,.3),.5,3.);
}`;
const FS_POINTS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec3 vCol; uniform float uExpo;
${FS_OUT}
void main(){ vec2 d=gl_PointCoord-.5; if(dot(d,d)>.25) discard; oC=vec4(vCol*uExpo,1.); outG(); }`;

/* ---------- flat textured quad (TV screen) ---------- */
const VS_QUAD = `#version 300 es
in vec2 aG; uniform vec3 uQ[4]; uniform mat4 uVP,uPVP,uV;
out vec2 vUv; out vec4 vC; out vec4 vP; out float vZ;
void main(){ vec3 P=mix(mix(uQ[0],uQ[1],aG.x),mix(uQ[3],uQ[2],aG.x),aG.y); vUv=aG;
  vZ=-(uV*vec4(P,1.)).z; vC=uVP*vec4(P,1.); vP=uPVP*vec4(P,1.); gl_Position=vC; }`;
const FS_QUAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec2 vUv; uniform sampler2D uCol; uniform vec4 uCrop; uniform float uBright,uStatic,uT,uExpo;
${FS_OUT}
${GCOMMON}
void main(){ vec2 uv=mix(uCrop.xy,uCrop.zw,vUv);
  vec3 c=texture(uCol,uv).rgb*uBright;
  float n=h21(floor(vUv*vec2(240.,240.))+floor(uT*60.)); c=mix(c,vec3(n),uStatic);
  c*=.94+.06*sin(vUv.y*900.); oC=vec4(c*uExpo,1.); outG(); }`;

/* ---------- 3D particles (instanced) ---------- */
const VS_PART = `#version 300 es
in vec2 aCorner; in float aId;
uniform int uKind; uniform float uT,uPT,uSeed; uniform vec3 uBoxC,uBoxS,uOrig; uniform vec4 uRegion; uniform float uSize,uSpeed,uFg;
uniform mat4 uVP,uPVP,uV,uP;
out vec2 vQ; out vec3 vCol; out float vI; out vec4 vC; out vec4 vP; out float vZ; flat out int vKind; out float vShade;
${GCOMMON}${GDEPTH}
vec3 hcol(float h){
  if(uKind==0){ return h<.35?vec3(1.,.82,.3):h<.6?vec3(.97,.7,.15):h<.85?vec3(1.):vec3(1.,.35,.65); }
  if(uKind==2){ return h<.5?vec3(1.,.93,.75):h<.8?vec3(1.,.65,.25):vec3(.75,.85,1.); }
  if(uKind==4){ return h<.5?vec3(.35,.6,.2):vec3(.45,.33,.2); }
  return vec3(1.);
}
// returns world centre; for confetti also gives orientation via angle
vec3 center(float t,float id,out float life){
  float h1=h11(id+uSeed),h2=h11(id*1.7+uSeed+3.),h3=h11(id*2.3+uSeed+7.),h4=h11(id*3.1+uSeed+11.);
  life=1.;
  if(uKind==0){ float y=uBoxC.y+uBoxS.y*.5-mod(h2*uBoxS.y+t*uSpeed*(.6+.6*h4),uBoxS.y);
    return vec3(uBoxC.x+(h1-.5)*uBoxS.x+sin(t*(1.+h3*2.)+h1*20.)*.25, y, uBoxC.z+(h3-.5)*uBoxS.z); }
  if(uKind==1){ return uBoxC+(vec3(h1,h2,h3)-.5)*uBoxS+vec3(sin(t*.7+h1*30.),cos(t*.5+h2*20.)+t*.15*uSpeed,sin(t*.4+h3*10.))*.12; }
  if(uKind==2||uKind==4){ float u=t; if(u<0.){life=0.;return vec3(0.);} float lf=.5+h4*.8; life=clamp(1.-u/lf,0.,1.);
    float a=h1*6.2831,b=acos(2.*h2-1.); vec3 dir=vec3(sin(b)*cos(a),cos(b)*.8+.2,sin(b)*sin(a));
    float sp=uSpeed*(.4+h3*1.2); float k=(1.-exp(-u*3.5))/3.5; return uOrig+dir*sp*k-vec3(0.,1.,0.)*u*u*(uKind==4?3.:1.2); }
  if(uKind==3){ vec2 uv=mix(uRegion.xy,uRegion.zw,vec2(h1,h2)); vec2 d=depAt(uv); float dd=mix(d.y,d.x,uFg);
    float per=.6+h3*1.6; float ph=fract((t+h4*9.)/per); life=exp(-ph*22.)*step(.5,h11(id*5.+floor((t+h4*9.)/per)));
    return dirOf(uv)*zOf(dd)*.985; }
  return vec3(0.);
}
void main(){
  float life,lp; vec3 c=center(uT,aId,life), cp=center(uPT,aId,lp);
  float h5=h11(aId*4.7+uSeed+13.);
  vQ=aCorner; vKind=uKind; vI=life; vCol=hcol(h5); vShade=1.;
  vec3 P,Pp;
  if(uKind==0){ // tumbling 3D paper
    vec3 ax=normalize(vec3(h5-.5,h11(aId*9.1)-.5,h11(aId*2.9)-.5));
    float sp=4.+h5*8.;
    vec3 o=vec3(aCorner*vec2(.034,.018)*uSize,0.);
    vec3 n=rotA(vec3(0.,0.,1.),ax,uT*sp);
    P=c+rotA(o,ax,uT*sp); Pp=cp+rotA(o,ax,uPT*sp);
    vShade=.55+.45*abs(n.z);
    if(-(uV*vec4(c,1.)).z<1.1){ gl_Position=vec4(2.,2.,2.,1.); vC=vP=gl_Position; vZ=0.; return; }
  } else if(uKind==2||uKind==4){ // streaks
    float lag=.022;
    float l2; vec3 c2=center(uT-lag,aId,l2);
    vec3 a=(uV*vec4(c,1.)).xyz, b=(uV*vec4(c2,1.)).xyz;
    vec2 dir=normalize(a.xy-b.xy+vec2(1e-5)); vec2 pr=vec2(-dir.y,dir.x);
    vec3 v=mix(b,a,aCorner.y*.5+.5); v.xy+=pr*aCorner.x*.008*uSize*(uKind==4?2.:1.);
    vec4 cl=uP*vec4(v,1.); vZ=-v.z; vC=cl; vP=cl; gl_Position=cl; return;
  } else { // billboards
    float s=(uKind==1?.025:.06)*uSize*(uKind==3?(.6+h5):(.4+h5));
    vec3 a=(uV*vec4(c,1.)).xyz; a.xy+=aCorner*s;
    vec4 cl=uP*vec4(a,1.); vZ=-a.z; vC=cl; vP=cl; gl_Position=cl; return;
  }
  vZ=-(uV*vec4(P,1.)).z; vC=uVP*vec4(P,1.); vP=uPVP*vec4(Pp,1.); gl_Position=vC;
}`;
const FS_PART = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec2 vQ; in vec3 vCol; in float vI; flat in int vKind; in float vShade; uniform float uAmt,uExpo;
${FS_OUT}
void main(){
  if(vKind==0){ oC=vec4(vCol*vShade*uExpo,1.); outG(); return; }
  float r=length(vQ); float a;
  if(vKind==1) a=smoothstep(1.,0.,r)*.22;
  else if(vKind==3){ a=(exp(-r*r*18.)+.6*exp(-abs(vQ.x)*45.)*exp(-abs(vQ.y)*4.)+.6*exp(-abs(vQ.y)*45.)*exp(-abs(vQ.x)*4.))*.55; }
  else a=smoothstep(1.,0.,abs(vQ.x))*(.6+.4*(vQ.y*.5+.5));
  a*=vI*uAmt; if(a<.003) discard;
  oC=vec4(vCol*a*uExpo,0.); oG=vec4(0.);
}`;

/* ---------- post ---------- */
const VS_FS = `#version 300 es
in vec2 aG; void main(){ gl_Position=vec4(aG*2.-1.,0.,1.); }`;
const FS_MB = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uC,uG; uniform float uMB; uniform vec2 uRes; out vec4 o;
${GCOMMON}
void main(){ vec2 uv=gl_FragCoord.xy/uRes; vec2 v=texture(uG,uv).yz*uMB; float L=length(v);
  if(L>.12) v*=.12/L;
  if(length(v*uRes)<.75){ o=texture(uC,uv); return; }
  vec3 a=vec3(0.); float j=h21(gl_FragCoord.xy);
  for(int i=0;i<18;i++){ float t=(float(i)+j)/18.-.5; a+=texture(uC,uv+v*t).rgb; }
  o=vec4(a/18.,1.); }`;
const FS_DOF = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uC,uG; uniform float uFocus,uAp,uMaxC; uniform vec2 uRes; out vec4 o;
float coc(float z){ if(z>900.) z=200.; return min(uMaxC,uAp*abs(z-uFocus)/max(z,.05)); }
void main(){ vec2 uv=gl_FragCoord.xy/uRes; float zc=texture(uG,uv).x; float cc=coc(zc);
  vec3 c0=texture(uC,uv).rgb;
  if(cc<.8||uAp<=0.){ o=vec4(c0,1.); return; }
  vec3 acc=c0; float ws=1.;
  for(int i=0;i<32;i++){
    float fi=float(i)+.5; float r=sqrt(fi/32.)*cc; float a=fi*2.39996;
    vec2 su=uv+vec2(cos(a),sin(a))*r/uRes;
    float zs=texture(uG,su).x; float cs=coc(zs);
    float w=zs<zc ? smoothstep(r-1.5,r,cs) : smoothstep(r-1.5,r,min(cs,cc)+.5);
    vec3 s=texture(uC,su).rgb; float l=dot(s,vec3(.299,.587,.114));
    w*=1.+5.*smoothstep(.72,1.,l);
    acc+=s*w; ws+=w; }
  o=vec4(acc/ws,1.); }`;
const FS_COMP = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uA,uB; uniform int uMode; uniform float uMix; uniform vec2 uRes; uniform float uAsp,uT;
uniform vec2 uBH; uniform float uBHs,uBHr,uBHglow;
uniform vec2 uShock; uniform float uShockR,uShockA;
uniform float uSlab;
uniform float uAb,uBloom,uFlash,uFade,uGrain,uVig,uExpo,uImpact,uImpInv,uSat,uCon,uStreak,uLeak,uRays,uZoomBlur;
uniform vec3 uTint,uFlashCol,uLeakCol; uniform vec2 uRayPos,uZoomC;
out vec4 o;
${GCOMMON}
vec3 src(vec2 uv,int which){ return which==0?texture(uA,uv).rgb:texture(uB,uv).rgb; }
vec3 srcL(vec2 uv,float l,int which){ return which==0?textureLod(uA,uv,l).rgb:textureLod(uB,uv,l).rgb; }
vec3 S(vec2 uv,int which){ if(uMode==1) return mix(src(uv,0),src(uv,1),uMix); return src(uv,which); }
vec3 SL(vec2 uv,float l,int which){ if(uMode==1) return mix(srcL(uv,l,0),srcL(uv,l,1),uMix); return srcL(uv,l,which); }
void main(){
  vec2 uv=gl_FragCoord.xy/uRes;            // native (y up)
  vec2 A2=vec2(uAsp,1.);
  int which=0; float shade=1.;
  // ---------- distortions ----------
  vec2 d=uv-.5; uv+=d*dot(d*A2,d*A2)*.035;   // subtle barrel
  float bhLight=0.;
  if(uBHs>0.){ vec2 c=vec2(uBH.x,1.-uBH.y); vec2 q=(uv-c)*A2; float r=length(q);
    float rs=uBHr; uv=c+(q-normalize(q+1e-6)*uBHs*.012/(r+.015))/A2;
    bhLight=exp(-pow((r-rs*1.6)/(rs*.6+.004),2.))*uBHglow + exp(-r*r/(rs*rs*30.+1e-5))*uBHglow*.3;
    if(r<rs) shade=0.; else shade=smoothstep(rs,rs*1.15,r); }
  if(uShockA>0.){ vec2 c=vec2(uShock.x,1.-uShock.y); vec2 q=(uv-c)*A2; float r=length(q); float band=exp(-pow((r-uShockR)*14.,2.));
    uv-=normalize(q+1e-6)/A2*band*.05*uShockA; bhLight+=band*uShockA*.6; }
  if(uMode==2){ // split-flap
    float N=8.; float vy=1.-uv.y; float k=floor(vy*N); float y=fract(vy*N)-.5;
    float th=clamp(uSlab*1.7-k/N*.7,0.,1.); th=th*th*(3.-2.*th)*3.14159265;
    float c=cos(th),s=sin(th);
    if(abs(y)>abs(c)*.5+.001){ which=-1; }
    else { float ys=y/max(abs(c),.002); which=c>0.?0:1;
      float kx=1.-s*ys*.35*(c>0.?1.:-1.); uv.x=(uv.x-.5)/kx+.5; vy=(k+.5+ys)/N; uv.y=1.-vy;
      shade=.45+.55*abs(c)+.25*pow(s,8.); }
  }
  vec3 col=vec3(0.);
  if(which>=0){
    vec2 dc=uv-.5;
    if(uZoomBlur>0.){ vec2 zc=vec2(uZoomC.x,1.-uZoomC.y); float j=h21(gl_FragCoord.xy+uT);
      for(int i=0;i<12;i++){ float t=(float(i)+j)/12.; vec2 u2=uv+(zc-uv)*t*uZoomBlur; col+=vec3(S(u2+dc*uAb,which).r,S(u2,which).g,S(u2-dc*uAb,which).b);} col/=12.; }
    else col=vec3(S(uv+dc*uAb,which).r,S(uv,which).g,S(uv-dc*uAb,which).b);
    vec3 b=SL(uv,2.,which)*.25+SL(uv,4.,which)*.35+SL(uv,6.,which)*.4;
    col+=max(b-.55,0.)*uBloom*2.2;
    if(uStreak>0.){ vec3 st=vec3(0.); for(int i=-7;i<=7;i++){ float w=exp(-abs(float(i))*.32); st+=max(SL(uv+vec2(float(i)*.045,0.),3.,which)-.68,0.)*w; } col+=st*vec3(.55,.75,1.)*uStreak*.5; }
    if(uRays>0.){ vec2 rp=vec2(uRayPos.x,1.-uRayPos.y); vec2 dl=(uv-rp)/36.; vec2 s=uv-dl*h21(gl_FragCoord.xy); vec3 ac=vec3(0.); float w=1.;
      for(int i=0;i<36;i++){ s-=dl; ac+=max(SL(s,2.,which)-.62,0.)*w; w*=.96; } col+=ac/36.*uRays*4.*vec3(1.,.95,.85); }
    col*=shade;
  } else { col=vec3(.01,.012,.02); }
  col+=bhLight*vec3(1.,.72,.45);
  if(uLeak>0.){ vec2 p=gl_FragCoord.xy/uRes; float g=exp(-pow(length((p-vec2(.15+.7*sin(uT*1.3)*.5+.35,.7))*A2)*1.6,2.)); col=1.-(1.-col)*(1.-uLeakCol*g*uLeak); }
  if(uImpact>0.){ float l=dot(col,vec3(.299,.587,.114)); float k=smoothstep(.24,.32,l+(h21(floor(gl_FragCoord.xy/3.))-.5)*.08);
    vec3 im=mix(vec3(.02,.0,.04),vec3(1.,.97,.93),k); im=mix(im,1.-im,uImpInv); col=mix(col,im,uImpact); }
  col*=uExpo*uTint;
  float l=dot(col,vec3(.299,.587,.114)); col=mix(vec3(l),col,uSat); col=(col-.5)*uCon+.5;
  col=max(col,0.); col=mix(col,.72+(col-.72)/(1.+(col-.72)/.28),step(.72,col)); col=clamp(col,0.,1.); col=mix(col,col*col*(3.-2.*col),.15);
  vec2 p=gl_FragCoord.xy/uRes-.5; col*=1.-uVig*pow(length(p*vec2(uAsp*1.25,1.))*1.35,2.4);
  col+=(h21(gl_FragCoord.xy+fract(uT*7.3)*311.)-.5)*uGrain;
  col=mix(col,uFlashCol,clamp(uFlash,0.,1.)); col*=uFade;
  o=vec4(col,1.);
}`;

const P_LAYER = prog(VS_LAYER, FS_LAYER), P_SHARD = prog(VS_SHARD, FS_SHARD), P_POINTS = prog(VS_POINTS, FS_POINTS),
  P_QUAD = prog(VS_QUAD, FS_QUAD), P_PART = prog(VS_PART, FS_PART),
  P_MB = prog(VS_FS, FS_MB), P_DOF = prog(VS_FS, FS_DOF), P_COMP = prog(VS_FS, FS_COMP);

/* ---------------- geometry ---------------- */
function vaoFrom(attrs, index) { // attrs: {name:[data,size,divisor]}
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const locs = {};
  for (const [name, [data, size, div]] of Object.entries(attrs)) {
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    locs[name] = { b, size, div: div || 0 };
  }
  let ib = null; if (index) { ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); }
  gl.bindVertexArray(null);
  return { attrs: locs, ib };
}
// bind a geometry's attributes to a program (VAO per program+geometry)
const vaoCache = new Map();
function bindGeo(P, geo) {
  const key = P.p.__id + ':' + geo.id; let vao = vaoCache.get(key);
  if (!vao) {
    vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    for (const [name, a] of Object.entries(geo.attrs)) { const loc = P.a[name]; if (loc === undefined || loc < 0) continue; gl.bindBuffer(gl.ARRAY_BUFFER, a.b); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, a.size, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(loc, a.div); }
    if (geo.ib) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, geo.ib);
    vaoCache.set(key, vao);
  }
  gl.bindVertexArray(vao);
}
let gid = 0; [P_LAYER, P_SHARD, P_POINTS, P_QUAD, P_PART, P_MB, P_DOF, P_COMP].forEach((p, i) => p.p.__id = i);
function geo(attrs, index, count) { const g = vaoFrom(attrs, index); g.id = gid++; g.count = count; return g; }

function gridGeo(nx, ny) {
  const v = new Float32Array(nx * ny * 2); let k = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { v[k++] = i / (nx - 1); v[k++] = j / (ny - 1); }
  const idx = new Uint32Array((nx - 1) * (ny - 1) * 6); k = 0;
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx.set([a, c, b, b, c, d], k); k += 6; }
  return geo({ aG: [v, 2] }, idx, idx.length);
}
const G_GRID = gridGeo(240, 427);
const G_QUAD = (() => { const g = geo({ aG: [new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2] }, null, 4); return g; })();
const G_POINTS = (() => { const nx = 300, ny = 534, v = new Float32Array(nx * ny * 2); let k = 0; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { v[k++] = (i + .5) / nx; v[k++] = (j + .5) / ny; } return geo({ aG: [v, 2] }, null, nx * ny); })();
const G_PART = (() => { const n = 1600, ids = new Float32Array(n); for (let i = 0; i < n; i++) ids[i] = i; return geo({ aCorner: [new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2], aId: [ids, 1, 1] }, null, 4); })();
const G_SHARD = (() => { // jittered coarse triangles, each subdivided for faithful depth relief
  const R = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(42);
  const NX = 7, NY = 12, P = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const edgeX = i == 0 || i == NX, edgeY = j == 0 || j == NY; P.push([i / NX + (edgeX ? 0 : (R() - .5) * .7 / NX), j / NY + (edgeY ? 0 : (R() - .5) * .7 / NY)]); }
  const tris = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = P[j * (NX + 1) + i], b = P[j * (NX + 1) + i + 1], c = P[(j + 1) * (NX + 1) + i], d = P[(j + 1) * (NX + 1) + i + 1]; if (R() < .5) { tris.push([a, b, c], [b, d, c]); } else { tris.push([a, b, d], [a, d, c]); } }
  const S = 6, uv = [], cen = [], bar = [], rnd = [];
  for (const [A, B, C] of tris) {
    const cc = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3], r = R();
    const pt = (i, j) => { const u = i / S, v = j / S, w = 1 - u - v; return { p: [A[0] * w + B[0] * u + C[0] * v, A[1] * w + B[1] * u + C[1] * v], b: [w, u, v] }; };
    const push = q => { uv.push(...q.p); cen.push(...cc); bar.push(...q.b); rnd.push(r); };
    for (let j = 0; j < S; j++) for (let i = 0; i < S - j; i++) { push(pt(i, j)); push(pt(i + 1, j)); push(pt(i, j + 1)); if (i + j < S - 1) { push(pt(i + 1, j)); push(pt(i + 1, j + 1)); push(pt(i, j + 1)); } }
  }
  return geo({ aUv: [new Float32Array(uv), 2], aCen: [new Float32Array(cen), 2], aBary: [new Float32Array(bar), 3], aRnd: [new Float32Array(rnd), 1] }, null, rnd.length);
})();

/* ---------------- render targets ---------------- */
const TG = [0, 1].map(() => {
  const col = tex2D(W, H, gl.RGBA8), gb = tex2D(W, H, gl.RGBA16F, 1, gl.NEAREST);
  const fScene = fboFor([col, gb], true);
  const out = tex2D(W, H, gl.RGBA8, 8); const fOut = fboFor([out], false);
  return { col, gb, fScene, out, fOut };
});
const TMP = tex2D(W, H, gl.RGBA8); const F_TMP = fboFor([TMP], false);

/* ---------------- scene assets ---------------- */
const SC = [];
function loadImg(src) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(src); im.src = src; }); }
function texFromImg(im, { mirror = false, mips = true, nearest = false } = {}) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im);
  if (mips && !nearest) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, nearest ? gl.NEAREST : mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
  const wrap = mirror ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return t;
}
async function loadScenes(cfg) {
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  for (let i = 1; i <= 14; i++) {
    const n = String(i).padStart(2, '0');
    const rd = im => { cv.width = im.width; cv.height = im.height; cx.drawImage(im, 0, 0); return cx.getImageData(0, 0, im.width, im.height).data; };
    const [col, bg, dep, m, m2] = await Promise.all([loadImg(`assets/${n}.jpg`), loadImg(`assets/${n}_bg.jpg`), loadImg(`assets/${n}_dep.png`), loadImg(`assets/${n}_m.png`), i == 13 ? loadImg(`assets/${n}_m2.png`) : null]);
    cv.width = dep.width; cv.height = dep.height; cx.drawImage(dep, 0, 0);
    const px = cx.getImageData(0, 0, dep.width, dep.height).data, N = dep.width * dep.height;
    const fg = new Float32Array(N), bgd = new Float32Array(N);
    const mp = rd(m), mp2 = m2 ? rd(m2) : null;
    for (let k = 0; k < N; k++) { const ff = (px[k * 4] * 256 + px[k * 4 + 1]) / 65535, bb = px[k * 4 + 2] / 255; const isF = mp[k * 4] > 127 || (mp2 && mp2[k * 4] > 127); fg[k] = isF ? ff : bb; bgd[k] = bb; }
    SC[i] = Object.assign({ zn: 2.6, zf: 11 }, cfg[i] || {}, {
      col: texFromImg(col, { mirror: true }), bg: texFromImg(bg, { mirror: true }), dep: texFromImg(dep, { nearest: true, mips: false }),
      m: texFromImg(m, { mips: false }), m2: m2 ? texFromImg(m2, { mips: false }) : null, dw: dep.width, dh: dep.height, fg, bgd,
    });
    // smooth depth field for camera targets (no jumps across silhouettes): 1/8 res, box blur
    const sw = Math.ceil(dep.width / 8), sh = Math.ceil(dep.height / 8), sm = new Float32Array(sw * sh);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { let a = 0, n = 0; for (let yy = y * 8; yy < Math.min(dep.height, y * 8 + 8); yy++) for (let xx = x * 8; xx < Math.min(dep.width, x * 8 + 8); xx++) { a += fg[yy * dep.width + xx]; n++; } sm[y * sw + x] = a / n; }
    const blur = (src, r) => { const o = new Float32Array(src.length); for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { let a = 0, n = 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const xx = Math.min(sw - 1, Math.max(0, x + dx)), yy = Math.min(sh - 1, Math.max(0, y + dy)); a += src[yy * sw + xx]; n++; } o[y * sw + x] = a / n; } return o; };
    SC[i].sm = blur(blur(sm, 4), 4); SC[i].sw = sw; SC[i].sh = sh;
  }
}
function depthAt(i, u, v, which = 'fg') {
  const s = SC[i], sm = which === 's', a = sm ? s.sm : which === 'fg' ? s.fg : s.bgd, dw = sm ? s.sw : s.dw, dh = sm ? s.sh : s.dh;
  const x = Math.min(dw - 1, Math.max(0, u * dw - .5)), y = Math.min(dh - 1, Math.max(0, v * dh - .5));
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(dw - 1, x0 + 1), y1 = Math.min(dh - 1, y0 + 1), fx = x - x0, fy = y - y0;
  const g = (xx, yy) => a[yy * dw + xx];
  return (g(x0, y0) * (1 - fx) + g(x1, y0) * fx) * (1 - fy) + (g(x0, y1) * (1 - fx) + g(x1, y1) * fx) * fy;
}
function zOf(i, d) { const s = SC[i]; return 1 / (1 / s.zf + (1 / s.zn - 1 / s.zf) * d); }
function dirOf(u, v) { return [(u - .5) * 2 * TANH * ASP, -(v - .5) * 2 * TANH, -1]; }
function wp(i, u, v, which = 'fg') { return V3.mul(dirOf(u, v), zOf(i, depthAt(i, u, v, which))); }

/* ---------------- draw execution ---------------- */
function setDepthUniforms(P, s) {
  gl.uniform1f(P.u.uZn, s.zn); gl.uniform1f(P.u.uZf, s.zf); gl.uniform1f(P.u.uTanH, TANH); gl.uniform1f(P.u.uAsp, ASP);
}
function bindTex(P, name, unit, t) { if (P.u[name] == null) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(P.u[name], unit); }
function camU(P, cam, pcam) {
  const m = camMats(cam), pm = camMats(pcam || cam);
  gl.uniformMatrix4fv(P.u.uVP, false, m.VP); if (P.u.uPVP) gl.uniformMatrix4fv(P.u.uPVP, false, pm.VP);
  if (P.u.uV) gl.uniformMatrix4fv(P.u.uV, false, m.V); if (P.u.uP) gl.uniformMatrix4fv(P.u.uP, false, m.P);
  return m;
}
const ZERO7 = [0, 0, 0, 0, 0, 0, 0];
function drawLayer(d, p) {
  const P = P_LAYER, s = SC[d.scene]; gl.useProgram(P.p);
  setDepthUniforms(P, s); camU(P, d.cam, p.cam);
  bindTex(P, 'uDep', 0, s.dep);
  bindTex(P, 'uCol', 1, d.layer === 0 ? s.bg : s.col);
  bindTex(P, 'uMask', 2, d.layer === 2 ? s.m2 : s.m); bindTex(P, 'uMaskV', 3, s.m);
  gl.uniform1i(P.u.uLayer, d.layer);
  const ext = d.layer === 0 ? (d.ext ?? .4) : 0;
  gl.uniform4f(P.u.uRange, -ext, -ext, 1 + ext, 1 + ext);
  gl.uniform3fv(P.u.uOff, d.off || [0, 0, 0]); gl.uniform3fv(P.u.uPOff, p.off || d.off || [0, 0, 0]);
  const df = d.def || { mode: 0, p: 0 }, pdf = p.def || df;
  gl.uniform1i(P.u.uDef, df.mode); gl.uniform1f(P.u.uDefP, df.p); gl.uniform1f(P.u.uPDefP, pdf.p);
  gl.uniform1f(P.u.uDefR, df.r || 3); gl.uniform3fv(P.u.uDefC, df.c || [0, 0, -5]); gl.uniform3fv(P.u.uDefAx, df.ax || [0, 0, 1]);
  gl.uniform1fv(P.u.uRows, d.rows || ZERO7); gl.uniform1fv(P.u.uPRows, p.rows || d.rows || ZERO7);
  gl.uniform3fv(P.u.uRowGlow, [.25, 1, .5]);
  gl.uniform4fv(P.u.uBall, d.ball || [0, 0, 0, 0]);
  const L = d.light || {};
  gl.uniform3fv(P.u.uEye, d.cam.eye); gl.uniform3fv(P.u.uLightPos, L.pos || [0, 5, 2]); gl.uniform3fv(P.u.uLightCol, L.col || [1, 1, 1]);
  gl.uniform1f(P.u.uLightAmt, L.amt ?? .35); gl.uniform1f(P.u.uRim, L.rim ?? .15); gl.uniform1f(P.u.uSpec, L.spec ?? 1); gl.uniform1f(P.u.uExpo, d.expo ?? 1);
  bindGeo(P, G_GRID); gl.drawElements(gl.TRIANGLES, G_GRID.count, gl.UNSIGNED_INT, 0);
}
function drawShards(d, p) {
  const P = P_SHARD, s = SC[d.scene]; gl.useProgram(P.p); setDepthUniforms(P, s); camU(P, d.cam, p.cam);
  bindTex(P, 'uDep', 0, s.dep); bindTex(P, 'uCol', 1, s.col); bindTex(P, 'uMaskV', 2, s.m);
  gl.uniform1f(P.u.uSP, d.p); gl.uniform1f(P.u.uPSP, p.p); gl.uniform2fv(P.u.uImp, d.imp); gl.uniform1f(P.u.uCrack, d.crack || 0); gl.uniform1f(P.u.uExpo, d.expo ?? 1);
  bindGeo(P, G_SHARD); gl.drawArrays(gl.TRIANGLES, 0, G_SHARD.count);
}
function drawPoints(d, p) {
  const P = P_POINTS, A = SC[d.a], B = SC[d.b]; gl.useProgram(P.p); setDepthUniforms(P, A);
  gl.uniform1f(P.u.uZnB, B.zn); gl.uniform1f(P.u.uZfB, B.zf);
  bindTex(P, 'uDep', 0, A.dep); bindTex(P, 'uDepB', 1, B.dep); bindTex(P, 'uColA', 2, A.col); bindTex(P, 'uColB', 3, B.col); bindTex(P, 'uMaskV', 4, A.m); bindTex(P, 'uMaskB', 5, B.m);
  const ma = camMats(d.camA), mb = camMats(d.camB), pa = camMats(p.camA), pb = camMats(p.camB);
  gl.uniformMatrix4fv(P.u.uVA, false, ma.V); gl.uniformMatrix4fv(P.u.uVB, false, mb.V); gl.uniformMatrix4fv(P.u.uPVA, false, pa.V); gl.uniformMatrix4fv(P.u.uPVB, false, pb.V);
  gl.uniformMatrix4fv(P.u.uProj, false, perspective(FOV0, ASP, .05, 400));
  const sc = c => TANH / Math.tan((c.fov || FOV0) * DEG / 2);
  gl.uniform4f(P.u.uSc, sc(d.camA), sc(d.camB), sc(p.camA), sc(p.camB));
  gl.uniform1f(P.u.uE, d.e); gl.uniform1f(P.u.uPE, p.e); gl.uniform1f(P.u.uExpo, d.expo ?? 1);
  bindGeo(P, G_POINTS); gl.drawArrays(gl.POINTS, 0, G_POINTS.count);
}
function drawQuad(d, p) {
  const P = P_QUAD; gl.useProgram(P.p); camU(P, d.cam, p.cam);
  gl.uniform3fv(P.u.uQ, d.corners.flat()); bindTex(P, 'uCol', 0, SC[d.img].col);
  gl.uniform4fv(P.u.uCrop, d.crop); gl.uniform1f(P.u.uBright, d.bright ?? 1); gl.uniform1f(P.u.uStatic, d.stat || 0); gl.uniform1f(P.u.uT, d.t || 0); gl.uniform1f(P.u.uExpo, d.expo ?? 1);
  bindGeo(P, G_QUAD); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
const KIND = { confetti: 0, dust: 1, sparks: 2, flash: 3, grass: 4 };
function drawParts(d, p) {
  const P = P_PART; gl.useProgram(P.p); camU(P, d.cam, p.cam);
  const k = KIND[d.kind]; gl.uniform1i(P.u.uKind, k);
  const s = SC[d.scene || 1]; setDepthUniforms(P, s); bindTex(P, 'uDep', 0, s.dep); bindTex(P, 'uMaskV', 1, s.m);
  gl.uniform1f(P.u.uT, d.t); gl.uniform1f(P.u.uPT, p.t); gl.uniform1f(P.u.uSeed, d.seed || 1);
  gl.uniform3fv(P.u.uBoxC, d.boxC || [0, 0, -4]); gl.uniform3fv(P.u.uBoxS, d.boxS || [4, 6, 4]); gl.uniform3fv(P.u.uOrig, d.orig || [0, 0, -4]);
  gl.uniform4fv(P.u.uRegion, d.region || [0, 0, 1, 1]); gl.uniform1f(P.u.uSize, d.size || 1); gl.uniform1f(P.u.uSpeed, d.speed || 1); gl.uniform1f(P.u.uFg, d.fg ? 1 : 0);
  gl.uniform1f(P.u.uAmt, d.amt ?? 1); gl.uniform1f(P.u.uExpo, d.expo ?? 1);
  if (k === 0) { gl.disable(gl.BLEND); gl.depthMask(true); } else { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); }
  bindGeo(P, G_PART); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(d.count || 200, 1600));
  gl.disable(gl.BLEND); gl.depthMask(true);
}
const DRAW = { layer: drawLayer, shards: drawShards, points: drawPoints, quad: drawQuad, parts: drawParts };

function fullscreen(P) { bindGeo(P, G_QUAD); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
function renderTarget(k, tg, prevTg) {
  const T = TG[k];
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.fScene); gl.viewport(0, 0, W, H);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  const cc = tg.clear || [0, 0, 0];
  gl.clearBufferfv(gl.COLOR, 0, [cc[0], cc[1], cc[2], 1]); gl.clearBufferfv(gl.COLOR, 1, [1000, 0, 0, 0]);
  gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
  const pmap = new Map((prevTg ? prevTg.draws : []).map(d => [d.key, d]));
  for (const d of tg.draws) {
    if (d.clearDepth) gl.clear(gl.DEPTH_BUFFER_BIT);
    DRAW[d.type](d, pmap.get(d.key) || d);
  }
  gl.disable(gl.DEPTH_TEST);
  // motion blur
  gl.bindFramebuffer(gl.FRAMEBUFFER, F_TMP); gl.useProgram(P_MB.p);
  bindTex(P_MB, 'uC', 0, T.col); bindTex(P_MB, 'uG', 1, T.gb); gl.uniform1f(P_MB.u.uMB, tg.mb ?? 1); gl.uniform2f(P_MB.u.uRes, W, H); fullscreen(P_MB);
  // depth of field
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.fOut); gl.useProgram(P_DOF.p);
  bindTex(P_DOF, 'uC', 0, TMP); bindTex(P_DOF, 'uG', 1, T.gb);
  gl.uniform1f(P_DOF.u.uFocus, tg.focus || 5); gl.uniform1f(P_DOF.u.uAp, tg.ap ?? 10); gl.uniform1f(P_DOF.u.uMaxC, tg.maxc || 26); gl.uniform2f(P_DOF.u.uRes, W, H);
  fullscreen(P_DOF);
  gl.bindTexture(gl.TEXTURE_2D, T.out); gl.generateMipmap(gl.TEXTURE_2D);
}
const COMP_DEF = { mode: 0, mix: 0, bh: [.5, .5], bhs: 0, bhr: 0, bhglow: 0, shock: [.5, .5], shockR: 0, shockA: 0, slab: 0, ab: .0025, bloom: .5, flash: 0, fade: 1, grain: .035, vig: .5, expo: 1, impact: 0, impInv: 0, sat: 1.08, con: 1.06, streak: .5, leak: 0, rays: 0, zoomBlur: 0, tint: [1, 1, 1], flashCol: [1, 1, 1], leakCol: [1, .55, .3], rayPos: [.5, .2], zoomC: [.5, .5] };
function composite(c, t) {
  c = Object.assign({}, COMP_DEF, c);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); const P = P_COMP; gl.useProgram(P.p);
  bindTex(P, 'uA', 0, TG[0].out); bindTex(P, 'uB', 1, TG[1].out);
  const U = P.u;
  gl.uniform1i(U.uMode, c.mode); gl.uniform1f(U.uMix, c.mix); gl.uniform2f(U.uRes, W, H); gl.uniform1f(U.uAsp, ASP); gl.uniform1f(U.uT, t);
  gl.uniform2fv(U.uBH, c.bh); gl.uniform1f(U.uBHs, c.bhs); gl.uniform1f(U.uBHr, c.bhr); gl.uniform1f(U.uBHglow, c.bhglow);
  gl.uniform2fv(U.uShock, c.shock); gl.uniform1f(U.uShockR, c.shockR); gl.uniform1f(U.uShockA, c.shockA); gl.uniform1f(U.uSlab, c.slab);
  for (const k of ['ab', 'bloom', 'flash', 'fade', 'grain', 'vig', 'expo', 'impact', 'impInv', 'sat', 'streak', 'leak', 'rays']) gl.uniform1f(U['u' + k[0].toUpperCase() + k.slice(1)], c[k]);
  gl.uniform1f(U.uCon, c.con); gl.uniform1f(U.uZoomBlur, c.zoomBlur);
  gl.uniform3fv(U.uTint, c.tint); gl.uniform3fv(U.uFlashCol, c.flashCol); gl.uniform3fv(U.uLeakCol, c.leakCol); gl.uniform2fv(U.uRayPos, c.rayPos); gl.uniform2fv(U.uZoomC, c.zoomC);
  fullscreen(P);
}

window.frame = function (t) {
  const plan = window.STORY.plan(t), prev = window.STORY.plan(Math.max(0, t - DT * SHUTTER));
  plan.targets.forEach((tg, k) => renderTarget(k, tg, prev.targets[k]));
  composite(plan.comp, t);
  return true;
};
window.grab = (q = .95) => canvas.toDataURL('image/jpeg', q);
