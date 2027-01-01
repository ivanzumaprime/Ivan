// Sous-titres : même rendu que video/subtitles/ivanzuma/render.js, réparti sur N pages. Usage : node tools/sous_titres_par.js captions.json subpng 1080 1920 30 <durée> <N>
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
(async()=>{const [cap,out,w,h,f,d,N]=process.argv.slice(2),D=path.resolve(__dirname,'../video/subtitles/ivanzuma'),c=JSON.parse(fs.readFileSync(cap,'utf8')),n=Math.round(f*d);fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch();const t0=Date.now();
await Promise.all(Array.from({length:+N},async(_,k)=>{const p=await b.newPage({viewport:{width:+w,height:+h}});await p.goto('file://'+D+'/overlay.html');await p.evaluate(async()=>{await document.fonts.load('900 82px "IVZ"');await document.fonts.ready;});await p.evaluate(([W,H,c])=>window.setup(W,H,c),[+w,+h,c]);
for(let i=k;i<n;i+=+N){const u=await p.evaluate(t=>window.frame(t),i/f);fs.writeFileSync(path.join(out,`sub_${String(i).padStart(5,'0')}.png`),Buffer.from(u.split(',')[1],'base64'));}}));
await b.close();console.log('OK sous-titres',n,((Date.now()-t0)/1000).toFixed(0)+' s')})();
