const { chromium } = require('playwright');
const path=require('path'),fs=require('fs');
(async()=>{
  const [,,outDir,from,to,list]=process.argv;
  fs.mkdirSync(outDir,{recursive:true});
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--disable-gpu']});
  const pg=await b.newPage({viewport:{width:1080,height:1920}});
  await pg.goto('file://'+path.resolve('comp.html'));
  await pg.evaluate(async()=>{await document.fonts.load('900 100px Montserrat');await document.fonts.load('400 100px Anton');await document.fonts.ready});
  const frames=list?list.split(',').map(Number):[...Array(+to-+from).keys()].map(i=>i+ +from);
  for(const i of frames){
    const src='file://'+path.resolve('fr',String(Math.min(i+1,628)).padStart(4,'0')+'.jpg');
    await pg.evaluate(async([src,t])=>{await setFrame(src);seek(t)},[src,i/30]);
    await pg.screenshot({path:path.join(outDir,String(i).padStart(4,'0')+'.jpg'),type:'jpeg',quality:93});
  }
  await b.close();
})();
