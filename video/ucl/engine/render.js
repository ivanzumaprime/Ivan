// Headless exporter. The animation is a continuous function of time (seconds); the export cadence is
// only applied here, by sampling t = i / FPS.
//   node render.js video <out.mp4> [t0 t1]          (seconds; default whole film at 60 fps)
//   node render.js stills <dir> t1 t2 a:b:step ...   (seconds; PNG per sample time)
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const { spawn } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const W = 1080, H = 1920, FPS = 60, TOTAL = 32.5;
const mode = process.argv[2], out = process.argv[3];
let ff = null, times = [];
if (mode === 'video') {
  const t0 = +(process.argv[4] || 0), t1 = +(process.argv[5] || TOTAL);
  for (let i = Math.round(t0 * FPS); i < Math.round(t1 * FPS); i++) times.push(i / FPS);
  ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', process.env.CRF || '15', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-r', String(FPS),
    '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
} else {
  fs.mkdirSync(out, { recursive: true });
  times = process.argv.slice(4).flatMap(s => s.includes(':') ? range(s) : [+s]);
}
function range(s) { const [a, b, st] = s.split(':').map(Number); const r = []; for (let t = a; t < b - 1e-9; t += st) r.push(+t.toFixed(4)); return r; }
const tagOf = (t) => 't' + t.toFixed(3).padStart(6, '0');

function png(buf) {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0;
    for (let x = 0; x < W; x++) { const s = (y * W + x) * 4, d = y * (W * 3 + 1) + 1 + x * 3; raw[d] = buf[s]; raw[d + 1] = buf[s + 1]; raw[d + 2] = buf[s + 2]; }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 3 })), chunk('IEND', Buffer.alloc(0))]);
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method === 'POST' && u.pathname === '/frame') {
    const parts = [];
    req.on('data', d => parts.push(d));
    req.on('end', () => {
      const buf = Buffer.concat(parts);
      const tag = u.searchParams.get('tag');
      const done = () => { res.writeHead(200); res.end('ok'); };
      if (ff) { if (!ff.stdin.write(buf)) ff.stdin.once('drain', done); else done(); }
      else { fs.writeFileSync(path.join(out, tag + '.png'), png(buf)); done(); }
    });
    return;
  }
  const p = path.join(ROOT, decodeURIComponent(u.pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});

server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=8192'] });
  const page = await browser.newPage({ viewport: { width: 420, height: 760 } });
  page.on('console', m => console.log('[page]', m.text()));
  page.on('pageerror', e => { console.error('[pageerror]', e.message); process.exit(1); });
  await page.goto(`http://127.0.0.1:${port}/engine/index.html`);
  if (process.env.PROFILE) await page.evaluate(() => { window.PROFILE = 1; });
  const t0 = Date.now();
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    const st = await page.evaluate(([t, tag]) => window.grab(t, tag), [t, tagOf(t)]);
    if (st !== 200) throw new Error('frame post failed');
    if (i % 30 === 0 || i === times.length - 1) {
      const el = (Date.now() - t0) / 1000;
      console.log(`t=${t.toFixed(3)}s (${i + 1}/${times.length}) ${el.toFixed(0)}s elapsed, ${(el / (i + 1)).toFixed(2)}s/image`);
    }
  }
  await browser.close();
  server.close();
  if (ff) { ff.stdin.end(); await new Promise(r => ff.on('close', r)); }
  console.log('done');
});
