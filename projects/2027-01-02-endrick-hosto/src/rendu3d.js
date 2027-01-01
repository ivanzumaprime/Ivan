// node src/rendu3d.js <scene> <dossier> <i0> <i1> [dpr] [0|1 calque devant] ['{"json":"options"}'] : images i0..i1 du montage (t = i/30) → dossier/%04d.webp (RGBA)
// L=12,40,… pour quelques images seulement ; W=nombre de pages en parallèle
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
(async()=>{const [nom,dir,a,b,dpr='1',dev='0',q='{}']=process.argv.slice(2);const N=+(process.env.W||2);
const br=await chromium.launch({executablePath:['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome'].find(p=>fs.existsSync(p)),args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--allow-file-access-from-files']});fs.mkdirSync(dir,{recursive:true});const t0=Date.now();
const L=process.env.L?process.env.L.split(',').map(Number):[];if(!L.length)for(let i=+a;i<=+b;i++)L.push(i);
await Promise.all(Array.from({length:Math.min(N,L.length)},async(_,w)=>{const p=await br.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>{console.error(String(e));process.exit(1)});
await p.goto('file://'+path.resolve(__dirname,'lit.html'));await p.evaluate(([n,q])=>window.scene3(n,JSON.parse(q)),[nom,q]);
for(let k=w;k<L.length;k+=N){const i=L[k],d=await p.evaluate(([t,d,v])=>window.rendre3(t,d,v),[i/30,+dpr,+dev]);fs.writeFileSync(path.join(dir,String(i).padStart(4,'0')+'.webp'),Buffer.from(d.split(',')[1],'base64'));}}));
await br.close();console.log('OK',nom,L.length,((Date.now()-t0)/1000).toFixed(1)+' s')})();
