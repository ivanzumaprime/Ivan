// node src/rendu_cadeau.js [i,i,…] → gift/%04d.jpg (numéro = image du montage)
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>{console.error(String(e));process.exitCode=1});
await p.goto('file://'+path.resolve(__dirname,'cadeau.html'));fs.mkdirSync('gift',{recursive:true});
const L=process.argv[2]?process.argv[2].split(',').map(Number):Array.from({length:54},(_,i)=>70+i);
for(const i of L){const d=await p.evaluate(u=>{window.seek(u);return document.querySelector('canvas').toDataURL('image/jpeg',.95)},(i-70)/30);fs.writeFileSync('gift/'+String(i).padStart(4,'0')+'.jpg',Buffer.from(d.split(',')[1],'base64'));}
await b.close();console.log('OK',L.length)})();
