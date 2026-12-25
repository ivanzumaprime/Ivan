// node src/rendu_scenes.js [i,i,…] → gift/%04d.jpg (numéro = image du montage) ; A : 44–80, B : 446–489
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>{console.error(String(e));process.exitCode=1});
await p.goto('file://'+path.resolve(__dirname,'scenes.html'));fs.mkdirSync('gift',{recursive:true});
const R=(a,n)=>Array.from({length:n},(_,i)=>a+i),L=process.argv[2]?process.argv[2].split(',').map(Number):[...R(44,37),...R(446,44)];
for(const i of L){const A=i<400,d=await p.evaluate(([s,u])=>{window.seek(s,u);return document.querySelector('canvas').toDataURL('image/jpeg',.95)},[A?'A':'B',(i-(A?44:446))/30]);fs.writeFileSync('gift/'+String(i).padStart(4,'0')+'.jpg',Buffer.from(d.split(',')[1],'base64'));}
await b.close();console.log('OK',L.length)})();
