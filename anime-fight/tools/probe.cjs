// One-off probes: node tools/probe.cjs <t> "<js run after the frame is set up, before re-render>" out.png
const { openPage, saveDataUrl } = require('./lib.cjs');
(async () => {
  const [t, code, out] = process.argv.slice(2);
  const { page, close, errors } = await openPage(540, 960);
  const url = await page.evaluate(([t, code]) => { window.renderFrame(t); const r = eval(code); if (typeof r === 'string' && r.startsWith('data:')) return r; return JSON.stringify(r); }, [+t, code]);
  if (url.startsWith('data:')) saveDataUrl(out, url); else console.log(url);
  if (errors.length) console.log(errors.filter(e => !/GPU stall|non-indexed/.test(e)).join('\n'));
  await close();
})();
