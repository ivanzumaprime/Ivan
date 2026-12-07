const {chromium}=require('playwright');
const rows=[
 ['DÉJÀ UTILISÉES',null],
 ['Joueurs',[['AMINE','#F9EE00'],['GOUIRI','#F9EE00']]],
 ['Clubs / compétitions',[['MARSEILLE','#2CF0F5']]],
 ['Chiffres / scores',[['6','#26FA0B'],['MATCHS','#26FA0B']]],
 ['Chute / mot choc',[['JAMAIS-VU','#FD3BF8']]],
 ['NOUVELLES PROPOSITIONS',null],
 ['Rouge · négatif (blessure, défaite, carton)',[['BLESSÉ','#FF3B30'],['3','#FFFFFF'],['MOIS','#FFFFFF']]],
 ['Or · trophées, records, Ballon d\'Or',[['BALLON','#FFB627'],['D\'OR','#FFB627']]],
 ['Orange · argent, transferts, salaires',[['100','#FF7A1A'],['MILLIONS','#FF7A1A']]],
 ['Violet · chambrage, ironie',[['FOOTIX','#A66BFF']]],
 ['Menthe · positif, éloge',[['ÉNORME','#39EDBB']]],
 ['Bleu ciel · l\'adversaire (Barça, PSG...)',[['LE','#FFFFFF'],['BARÇA','#5AB4FF']]],
];
(async()=>{const W=1080,H=150*rows.length+40;const b=await chromium.launch();const p=await b.newPage({viewport:{width:W,height:H}});
await p.goto('file://'+__dirname+'/lab.html');await p.evaluate(async()=>{await document.fonts.load('900 40px "IVZ"');await document.fonts.ready});
const url=await p.evaluate(([W,H,rows])=>{setup(W,H*1920/1080>H?H:H,{groups:[]},'x');const cv=document.getElementById('c');cv.width=W;cv.height=H;ctx=cv.getContext('2d');S=1;SX=SY=1;
 const gr=ctx.createLinearGradient(0,0,0,H);gr.addColorStop(0,'#46566b');gr.addColorStop(1,'#161b23');ctx.fillStyle=gr;ctx.fillRect(0,0,W,H);
 let y=40;for(const [lab,ws] of rows){
  if(!ws){ctx.font='700 30px sans-serif';ctx.fillStyle='#ffffff';ctx.globalAlpha=1;ctx.fillText(lab,40,y+50);ctx.fillRect(40,y+64,W-80,2);y+=110;continue;}
  ctx.font='500 26px sans-serif';ctx.fillStyle='#cfd6e0';ctx.globalAlpha=1;ctx.fillText(lab,40,y+30);
  setF(ctx);const sp=ctx.measureText(' ').width*1.05;const Rs=ws.map(([t,c])=>wordCanvas({t,c}));const tot=Rs.reduce((a,r)=>a+r.w,0)+sp*(Rs.length-1);
  let x=W/2-tot/2;Rs.forEach(R=>{draw(R,x+R.w/2,y+110,{});x+=R.w+sp;});y+=150;}
 return cv.toDataURL('image/png');},[W,H,rows]);
require('fs').writeFileSync('palette.png',Buffer.from(url.split(',')[1],'base64'));await b.close();})();
