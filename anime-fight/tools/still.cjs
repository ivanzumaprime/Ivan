// Preview stills.  node tools/still.cjs <name> [--w 540 --h 960] --t 1,2.5,...   |   --debug '[{...},...]'
// Writes previews/<name>_NN.png and a contact sheet previews/<name>.jpg
const { openPage, saveDataUrl, ROOT } = require('./lib.cjs');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
(async () => {
  const a = process.argv.slice(2);
  const name = a[0];
  const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
  const w = +opt('w', 540), h = +opt('h', 960), cols = +opt('cols', 4);
  const dir = path.join(ROOT, 'previews'); fs.mkdirSync(dir, { recursive: true });
  const { page, errors, close } = await openPage(w, h, opt('q', ''));
  const jobs = opt('debug') ? JSON.parse(opt('debug')).map((d) => ({ debug: d })) : opt('t', '0').split(',').map((t) => ({ t: +t }));
  const files = [];
  const t0 = Date.now();
  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    const url = await page.evaluate((j) => (j.debug ? window.debugRender(j.debug) : window.renderFrame(j.t)), j);
    const f = path.join(dir, `${name}_${String(i).padStart(2, '0')}.png`);
    saveDataUrl(f, url); files.push(f);
  }
  console.log(`${jobs.length} frames in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  if (errors.length) console.log('CONSOLE:\n' + [...new Set(errors)].slice(0, 12).join('\n'));
  await close();
  const tw = +opt('tw', 360);
  const rows = Math.ceil(files.length / cols);
  const sheet = path.join(dir, `${name}.jpg`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '1', '-start_number', '0', '-i', path.join(dir, `${name}_%02d.png`), '-frames:v', '1',
    '-vf', `scale=${tw}:-1,tile=${Math.min(cols, files.length)}x${rows}:padding=4:color=white`, '-q:v', '3', sheet]);
  if (!a.includes('--keep')) files.forEach((f) => fs.unlinkSync(f));
  console.log(sheet);
})();
