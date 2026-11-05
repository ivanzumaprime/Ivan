// Renders index.html frame-by-frame and pipes JPEGs into ffmpeg.
// Usage: node render.js [out.mp4] [fps]            -> full render
//        node render.js --stills t1,t2,...         -> PNG stills to ./stills
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const { spawn } = require('child_process');

const ROOT = __dirname;
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  const ext = path.extname(f);
  res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.jpg': 'image/jpeg', '.js': 'text/javascript' }[ext] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('console', m => console.log('[page]', m.text()));
  page.on('pageerror', e => console.error('[pageerror]', e));
  await page.goto(`http://localhost:${port}/index.html`);
  await page.evaluate(() => window.ready);

  const args = process.argv.slice(2);
  if (args[0] === '--stills') {
    fs.mkdirSync(path.join(ROOT, 'stills'), { recursive: true });
    for (const t of args[1].split(',').map(Number)) {
      const url = await page.evaluate(t => (window.frame(t), window.grab(.9)), t);
      fs.writeFileSync(path.join(ROOT, 'stills', `t${t.toFixed(2)}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    }
  } else {
    const outFile = args[0] || path.join(ROOT, 'video_noaudio.mp4');
    const fps = Number(args[1] || 30), N = Math.round(33 * fps);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart', outFile], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now();
    for (let i = 0; i < N; i++) {
      const url = await page.evaluate(t => (window.frame(t), window.grab(.95)), i / fps);
      const buf = Buffer.from(url.split(',')[1], 'base64');
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (i % 60 === 0) console.log(`frame ${i}/${N}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r));
  }
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
