// Rend les sous-titres Ivanzuma en séquence PNG transparente.
// Usage : node render.js captions.json <out_dir> <largeur> <hauteur> [fps] [durée_s]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const [capFile, outDir, w, h, fpsArg, durArg] = process.argv.slice(2);
  const captions = JSON.parse(fs.readFileSync(capFile, 'utf8'));
  const W = Number(w), H = Number(h), fps = Number(fpsArg || 30);
  const dur = Number(durArg || Math.max(...captions.groups.map(g => g.end)) + 0.1);
  fs.mkdirSync(outDir, { recursive: true });

  const mac = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch([mac, '/usr/bin/google-chrome'].filter(p => fs.existsSync(p)).slice(0, 1).map(p => ({ executablePath: p }))[0] || {});
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.goto('file://' + path.join(__dirname, 'overlay.html'));
  await page.evaluate(async () => { await document.fonts.load('900 82px "IVZ"'); await document.fonts.ready; });
  await page.evaluate(([W, H, c]) => window.setup(W, H, c), [W, H, captions]);

  const n = Math.round(fps * dur);
  for (let i = 0; i < n; i++) {
    const url = await page.evaluate(t => window.frame(t), i / fps);
    fs.writeFileSync(path.join(outDir, `sub_${String(i).padStart(5, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await browser.close();
})();
