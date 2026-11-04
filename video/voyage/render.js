// Renders the animation frame by frame with headless Chromium (WebGL2) and pipes
// JPEG frames into ffmpeg.  Usage:
//   node render.js out.mp4 [scale=1] [fps=60] [from=0] [to=frames] [--lowres] [--frames dir]
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const args = process.argv.slice(2);
const flags = new Set(args.filter(a => a.startsWith('--')));
const pos = args.filter(a => !a.startsWith('--'));
const out = pos[0] || 'voyage.mp4';
const scale = Number(pos[1] || 1);
const fps = Number(pos[2] || 60);
const total = Math.round(9 * fps);
const from = Number(pos[3] || 0), to = Number(pos[4] || total);
const framesDir = flags.has('--frames') ? out : null;

const root = __dirname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=vulkan', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 400, height: 700 } });
  if (process.env.DEBUG) await page.addInitScript(d => { window.VOYAGE_DEBUG = JSON.parse(d); }, process.env.DEBUG);
  page.on('console', m => console.log('[page]', m.text()));
  page.on('pageerror', e => console.error('[pageerror]', e.message));
  await page.goto(`http://localhost:${port}/index.html?render&scale=${scale}${flags.has('--lowres') ? '&lowres' : ''}`);
  await page.evaluate(() => window.ready);

  let ff = null;
  if (framesDir) fs.mkdirSync(framesDir, { recursive: true });
  else {
    ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '5.2',
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', '-r', String(fps), out],
      { stdio: ['pipe', 'inherit', 'inherit'] });
  }
  const t0 = Date.now();
  const list = process.env.FRAMES ? process.env.FRAMES.split(',').map(Number) : Array.from({ length: to - from }, (_, k) => from + k);
  for (const i of list) {
    const url = await page.evaluate(t => window.frame(t), i / fps);
    const buf = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    if (framesDir) fs.writeFileSync(path.join(framesDir, `f_${String(i).padStart(4, '0')}.jpg`), buf);
    else if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 20 === 0) console.log(`frame ${i}/${to}  ${((Date.now() - t0) / 1000 / (list.indexOf(i) + 1)).toFixed(2)} s/frame`);
  }
  if (ff) { ff.stdin.end(); await new Promise(r => ff.on('close', r)); }
  await browser.close(); server.close();
  console.log('done', out);
})().catch(e => { console.error(e); process.exit(1); });
