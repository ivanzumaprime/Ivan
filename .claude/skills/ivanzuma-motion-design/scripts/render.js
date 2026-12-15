// ivanzuma-motion-design — rendu image par image d'une composition (window.seek(t)).
// Usage :
//   node render.js <comp.html> <dossier_sortie> [--dur 17.5] [--fps 30] [--cam fr/%04d.jpg]
//                  [--from 0] [--to N] [--at 0,1.5,3] [--workers 4] [--png] [--webgl]
// --webgl : autorise les images locales comme textures WebGL (compositions en relief 3D, ex. projects/2026-12-15-jason-musique/comp2.html)
// --cam : motif des images de la facecam (numérotées à partir de 1, comme ffmpeg). Sans --cam, pas de setFrame().
// --at  : instants en secondes (contrôle rapide) au lieu d'une plage.
// Sortie : <dossier_sortie>/0000.jpg (index d'image). Les polices sont chargées avant la 1re image.
const path = require('path'), fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('playwright-core')); }

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const flag = k => args.includes('--' + k);
const [comp, outDir] = args;
if (!comp || !outDir) { console.error('usage: node render.js <comp.html> <out> [--dur s] [--fps 30] [--cam motif] [--at t,t] [--workers n]'); process.exit(2); }
const fps = +opt('fps', 30), workers = +opt('workers', 4), png = flag('png');
const cam = opt('cam', null);
const W = +opt('w', 1080), H = +opt('h', 1920);
const chromeArgs = ['--disable-gpu'].concat(flag('webgl') ? ['--allow-file-access-from-files', '--enable-unsafe-swiftshader'] : []);

let frames;
if (opt('at')) frames = opt('at').split(',').map(s => Math.round(parseFloat(s) * fps));
else {
  const from = +opt('from', 0);
  const to = opt('to') !== undefined ? +opt('to') : Math.round(+opt('dur', 0) * fps);
  if (!to) { console.error('--dur ou --to requis'); process.exit(2); }
  frames = []; for (let i = from; i < to; i++) frames.push(i);
}
fs.mkdirSync(outDir, { recursive: true });
const camCount = cam ? fs.readdirSync(path.dirname(path.resolve(cam))).filter(f => /\.(jpe?g|png)$/i.test(f)).length : 0;
const exe = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));

(async () => {
  const browser = await chromium.launch(exe ? { executablePath: exe, args: chromeArgs } : { args: chromeArgs });
  const chunks = Array.from({ length: Math.min(workers, frames.length) }, (_, w) => frames.filter((_, i) => i % workers === w));
  let done = 0; const t0 = Date.now();
  await Promise.all(chunks.map(async list => {
    const pg = await browser.newPage({ viewport: { width: W, height: H } });
    const errs = []; pg.on('pageerror', e => errs.push(String(e)));
    await pg.goto('file://' + path.resolve(comp));
    await pg.evaluate(async () => { if (window.ready) await window.ready; await document.fonts.ready; });
    if (errs.length) { console.error('Erreur JS dans la composition :\n' + errs.join('\n')); process.exit(1); }
    for (const i of list) {
      const t = i / fps;
      if (cam) {
        const n = Math.min(i + 1, camCount);
        const src = 'file://' + path.resolve(cam.replace(/%0(\d)d/, (_, d) => String(n).padStart(+d, '0')));
        await pg.evaluate(async ([src, t]) => { await window.setFrame(src); window.seek(t); }, [src, t]);
      } else await pg.evaluate(t => window.seek(t), t);
      await pg.screenshot({ path: path.join(outDir, String(i).padStart(4, '0') + (png ? '.png' : '.jpg')), type: png ? 'png' : 'jpeg', quality: png ? undefined : 93, omitBackground: png });
      if (++done % 60 === 0) process.stdout.write(`  ${done}/${frames.length} images (${((Date.now() - t0) / 1000).toFixed(0)} s)\n`);
    }
    if (errs.length) { console.error('Erreur JS pendant le rendu :\n' + errs.join('\n')); process.exitCode = 1; }
    await pg.close();
  }));
  await browser.close();
  console.log(`OK ${frames.length} images → ${outDir} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
})();
