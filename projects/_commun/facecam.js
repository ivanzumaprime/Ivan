/* Base commune des montages : tête suivie image par image et centrée (x = 540), zooms Z = [[[t0,v0],[t1,v1]…],…], petits utilitaires. */
const {P,lerp,clamp,kf,E,$,on}=M;
const segOf=t=>{let k=0;CUTS.forEach((c,i)=>{if(t>=c-.002)k=i;});return k;};
function faceAt(t){let i=Math.min(TRACK.length-1,Math.floor(t*30+1e-6)); if(segOf(i/30)!==segOf(t)) i=Math.min(TRACK.length-1,i+1); return TRACK[i];}
/* mentontrack.js (tools/menton_mesure.py + menton_lissage.py) : le menton reste à y = CHINY, au-dessus des sous-titres (règle du 2026-12-26) */
const hasChin=typeof CHIN!=='undefined';
function chinAt(t){let i=Math.min(CHIN.length-1,Math.floor(t*30+1e-6)); if(segOf(i/30)!==segOf(t)) i=Math.min(CHIN.length-1,i+1); return CHIN[i];}
function camera(t,Z,dy=0){const f=faceAt(t);let sc=Math.max(1.06,hasChin?CHINSC[Math.min(CHINSC.length-1,segOf(t))]:0,540/f[0]+.004,540/(1080-f[0])+.004);for(const k of Z) if(t>=k[0][0]&&t<k[k.length-1][0]) sc+=kf(t,k,E.inOutCubic);
  $('cam').style.transform=`translate(${540-f[0]*sc}px,${clamp(hasChin?CHINY-chinAt(t)*sc:900-f[1]*sc+5*Math.cos(t*.29)+dy,1920-1920*sc,0)}px) scale(${sc})`;}
const vis=(id,v)=>{$(id).style.visibility=v?'visible':'hidden';return v;};
window.setFrame=async src=>{$('cam').src=src;await $('cam').decode();};
window.ready=Promise.all([...[...document.images].filter(i=>i.getAttribute('src')).map(im=>im.decode().catch(()=>{})),document.fonts.ready]);
