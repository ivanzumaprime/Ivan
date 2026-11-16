const { chromium } = require('playwright');
(async () => {
const flagsets = {
  default: [],
  swangle: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  gl: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'],
};
for (const [name, args] of Object.entries(flagsets)) {
  try {
    const b = await chromium.launch({ args });
    const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
    const info = await p.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
      const gl = c.getContext('webgl2');
      if (!gl) return 'no webgl2';
      const e = gl.getExtension('WEBGL_debug_renderer_info');
      return { r: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), maxSamples: gl.getParameter(gl.MAX_SAMPLES), maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE), cbf: !!gl.getExtension('EXT_color_buffer_float') };
    });
    console.log(name, JSON.stringify(info));
    await b.close();
  } catch (e) { console.log(name, 'ERR', e.message.split('\n')[0]); }
}
})();
