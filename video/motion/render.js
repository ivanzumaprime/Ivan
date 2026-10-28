// Renders overlay.html to a transparent PNG sequence.
// Usage: node render.js <out_dir> [fps] [duration]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const outDir = process.argv[2];
  const fps = Number(process.argv[3] || 30);
  const dur = Number(process.argv[4] || 11);
  fs.mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
  await page.goto('file://' + path.join(__dirname, 'overlay.html'));
  await page.evaluate(() => document.fonts.ready);
  // Make sure the fonts are loaded before the first frame is drawn.
  await page.evaluate(async () => {
    await document.fonts.load('800 58px "Inter Display"');
    await document.fonts.load('600 19px "JetBrains Mono"');
    await document.fonts.load('500 18px "Inter"');
  });

  const n = Math.round(fps * dur);
  for (let i = 0; i < n; i++) {
    const url = await page.evaluate(t => window.frame(t), i / fps);
    const file = path.join(outDir, `ov_${String(i).padStart(4, '0')}.png`);
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  }
  await browser.close();
})();
