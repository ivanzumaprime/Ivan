// Full render: deterministic frame capture in parallel headless-Chromium workers, then H.264 encode.
// node tools/render.cjs [--w 1080 --h 1920 --fps 60 --start 0 --end 30 --workers 4 --out out/anime_fight_30s.mp4 --frames frames --crf 14 --keep]
const { openPage, ROOT } = require('./lib.cjs');
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
(async () => {
  const a = process.argv.slice(2);
  const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
  const w = +opt('w', 1080), h = +opt('h', 1920), fps = +opt('fps', 60), start = +opt('start', 0), end = +opt('end', 30);
  const workers = +opt('workers', 4), crf = opt('crf', '14');
  const out = path.resolve(ROOT, opt('out', 'out/anime_fight_30s.mp4'));
  const dir = path.resolve(ROOT, opt('frames', 'frames'));
  fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(path.dirname(out), { recursive: true });
  const f0 = Math.round(start * fps), f1 = Math.round(end * fps), n = f1 - f0;
  const name = (i) => path.join(dir, `f_${String(i).padStart(5, '0')}.png`);
  const todo = [];
  for (let i = 0; i < n; i++) if (!a.includes('--resume') || !fs.existsSync(name(i)) || fs.statSync(name(i)).size < 1000) todo.push(i);
  console.log(`${w}x${h} @${fps}fps  frames ${f0}..${f1 - 1} (${n}), to render: ${todo.length}, workers: ${workers}`);
  const t0 = Date.now();
  let done = 0, next = 0;
  async function work(id) {
    const { page, close, errors } = await openPage(w, h);
    while (next < todo.length) {
      const i = todo[next++];
      const t = (f0 + i) / fps; // t = frameIndex / FPS
      const b64 = await page.evaluate(async (t) => {
        window.renderFrameRaw(t);
        const blob = await new Promise((r) => document.querySelector('canvas').toBlob(r, 'image/png'));
        const buf = new Uint8Array(await blob.arrayBuffer());
        let s = ''; const CH = 0x8000;
        for (let k = 0; k < buf.length; k += CH) s += String.fromCharCode.apply(null, buf.subarray(k, k + CH));
        return btoa(s);
      }, t);
      fs.writeFileSync(name(i), Buffer.from(b64, 'base64'));
      done++;
      if (done % 60 === 0 || done === todo.length) {
        const el = (Date.now() - t0) / 1000;
        console.log(`  ${done}/${todo.length}  ${(el / done).toFixed(2)} s/frame  elapsed ${el.toFixed(0)}s  eta ${(((todo.length - done) * el) / done).toFixed(0)}s`);
      }
    }
    const errs = errors.filter((e) => !/GPU stall|non-indexed/.test(e));
    if (errs.length) console.log(`worker ${id} console:\n` + [...new Set(errs)].slice(0, 5).join('\n'));
    await close();
  }
  await Promise.all(Array.from({ length: Math.min(workers, todo.length || 1) }, (_, i) => work(i)));
  console.log(`frames done in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  if (a.includes('--noencode')) return;
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-start_number', '0', '-i', path.join(dir, 'f_%05d.png'), '-frames:v', String(n),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', crf, '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '5.1', '-r', String(fps),
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-movflags', '+faststart', '-an', out], { stdio: 'inherit' });
  if (r.status !== 0) { console.error('ffmpeg failed'); process.exit(1); }
  console.log('encoded', out, (fs.statSync(out).size / 1e6).toFixed(1) + ' MB');
  if (!a.includes('--keep')) for (let i = 0; i < n; i++) fs.existsSync(name(i)) && fs.unlinkSync(name(i));
})();
