// Usage:
//   node render.js stills <outdir> t1 t2 ...   -> PNG stills at given real times
//   node render.js frames <outdir> [fps]       -> full JPEG sequence + audio.json
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const [mode, outDir, ...rest] = process.argv.slice(2);
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('console', m => console.log('[page]', m.text()));
  page.on('pageerror', e => console.log('[err]', e.message));
  await page.goto('file://' + path.join(__dirname, 'duel.html'));
  await page.waitForFunction(() => window.ready === true);
  await page.evaluate(async () => { await document.fonts.load('900 120px "Inter Display"'); await document.fonts.load('700 30px "Inter"'); });

  if (mode === 'stills') {
    for (const ts of rest) {
      const url = await page.evaluate(t => window.frame(t), Number(ts));
      fs.writeFileSync(path.join(outDir, `t_${Number(ts).toFixed(2)}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    }
  } else {
    const fps = Number(rest[0] || 60);
    const n = Math.round(fps * 15);
    const t0 = Date.now();
    for (let i = 0; i < n; i++) {
      const url = await page.evaluate(t => window.frame(t), i / fps);
      fs.writeFileSync(path.join(outDir, `f_${String(i).padStart(4, '0')}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
      if (i % 100 === 0) console.log(i, ((Date.now() - t0) / 1000).toFixed(1) + 's');
    }
    const ad = await page.evaluate(f => window.audioData(f), fps);
    fs.writeFileSync(path.join(outDir, 'audio.json'), JSON.stringify(ad));
  }
  await browser.close();
})();
