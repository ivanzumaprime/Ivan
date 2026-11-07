// Frame-accurate renderer: Playwright (headless Chromium/WebGL2) -> JPEG pipe -> ffmpeg.
// node render.js --stills t1,t2,...            stills to ./stills
// node render.js out.mp4 [fps] [from] [to]      frame range render (to = exclusive frame index)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const { spawn } = require('child_process');
const ROOT = __dirname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.wav': 'audio/wav' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
(async () => {
  await new Promise(r => server.listen(0, r));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('console', m => console.log('[page]', m.text())); page.on('pageerror', e => { console.error('[pageerror]', e.message); process.exit(1); });
  await page.goto(`http://localhost:${server.address().port}/index.html`);
  await page.evaluate(() => window.ready);
  const a = process.argv.slice(2);
  if (a[0] === '--stills') {
    const dir = path.join(ROOT, 'stills'); fs.mkdirSync(dir, { recursive: true });
    for (const t of a[1].split(',').map(Number)) {
      const t0 = Date.now(); const url = await page.evaluate(t => (window.frame(t), window.grab(.9)), t);
      fs.writeFileSync(path.join(dir, `t${t.toFixed(2)}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
      console.log(t, Date.now() - t0, 'ms');
    }
  } else {
    const out = a[0], fps = Number(a[1] || 60), N = Math.round(31 * fps), from = Number(a[2] || 0), to = Number(a[3] || N);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now();
    for (let i = from; i < to; i++) {
      const url = await page.evaluate(t => (window.frame(t), window.grab(.95)), i / fps);
      if (!ff.stdin.write(Buffer.from(url.split(',')[1], 'base64'))) await new Promise(r => ff.stdin.once('drain', r));
      if ((i - from) % 60 === 0) console.log(`frame ${i} [${from}-${to}) ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r));
  }
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
