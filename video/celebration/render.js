// Renders the piece frame by frame in headless Chromium (frame-exact, any speed) and encodes it.
// Usage: node render.js [--scale 1] [--fps 60] [--out celebration.mp4] [--audio sound.wav] [--crf 16]
//        node render.js --stills 0.5,1.2 --dir out/        (single frames)      --frames a-b --dir d/ --keep (partial, resumable)
const { chromium } = require('playwright');
const { spawnSync } = require('child_process');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : (process.argv[i + 1] ?? true); };
const scale = arg('scale', '1'), fps = +arg('fps', 60);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.bin': 'application/octet-stream' };

(async () => {
  const server = http.createServer((req, res) => {
    const f = path.join(__dirname, decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(__dirname) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  const url = `http://127.0.0.1:${server.address().port}/index.html?offline=1&scale=${scale}&fps=${fps}`;

  const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  page.on('console', m => { if (m.type() === 'error') console.error('[page]', m.text()); });
  page.on('pageerror', e => console.error('[page]', e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.READY || window.ERROR, null, { timeout: 120000 });
  const err = await page.evaluate(() => window.ERROR);
  if (err) throw new Error(err);
  const info = await page.evaluate(() => window.CELEBRATION);
  const save = async file => { const u = await page.evaluate(() => window.grab()); fs.writeFileSync(file, Buffer.from(u.slice(u.indexOf(',') + 1), 'base64')); };

  if (arg('stills')) {
    const dir = arg('dir', 'stills'); fs.mkdirSync(dir, { recursive: true });
    for (const t of String(arg('stills')).split(',').map(Number)) {
      const t0 = Date.now(); const k = await page.evaluate(t => window.renderAt(t), t);
      await save(path.join(dir, `t${t.toFixed(3)}.png`));
      console.log(`t=${t.toFixed(3)} sub=${k} ${Date.now() - t0}ms`);
    }
  } else {
    const dir = arg('dir', fs.mkdtempSync(path.join(os.tmpdir(), 'celebration-')));
    fs.mkdirSync(dir, { recursive: true });
    let [a, b] = [0, info.frames - 1];
    if (arg('frames')) [a, b] = String(arg('frames')).split('-').map(Number);
    const t0 = Date.now();
    for (let i = a; i <= b; i++) {
      const file = path.join(dir, `f_${String(i).padStart(4, '0')}.png`);
      if (fs.existsSync(file)) continue;                                  // resumable
      const k = await page.evaluate(i => window.renderFrame(i), i);
      await save(file);
      if (i % 10 === 0) console.log(`frame ${i}/${info.frames} sub=${k} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
    if (!arg('frames')) {
      const out = arg('out', path.join(__dirname, 'celebration.mp4'));
      // RGB -> YUV with the BT.709 matrix (ffmpeg defaults to BT.601), tagged to match
      const audio = arg('audio') ? ['-i', arg('audio')] : [];
      const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(dir, 'f_%04d.png'), ...audio,
        '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', arg('crf', '16'), '-profile:v', 'high',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
        ...(audio.length ? ['-c:a', 'aac', '-b:a', '192k', '-shortest'] : []), '-movflags', '+faststart', out], { stdio: 'inherit' });
      if (r.status !== 0) throw new Error('ffmpeg failed');
      console.log('wrote', out);
      if (!arg('keep')) fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
