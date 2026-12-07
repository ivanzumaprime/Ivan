const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const [cap,mode,out,dur]=process.argv.slice(2);const c=JSON.parse(fs.readFileSync(cap));const W=720,H=1280;fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch();const p=await b.newPage({viewport:{width:W,height:H}});await p.goto('file://'+__dirname+'/lab.html');
await p.evaluate(async()=>{await document.fonts.load('900 40px "IVZ"');await document.fonts.ready});await p.evaluate(([W,H,c,m])=>setup(W,H,c,m),[W,H,c,mode]);
for(let i=0;i<Math.round(30*dur);i++){const u=await p.evaluate(t=>frame(t),i/30);fs.writeFileSync(`${out}/f_${String(i).padStart(4,'0')}.png`,Buffer.from(u.split(',')[1],'base64'));}
await b.close();})();
