/** tools/diag6.mjs —— 后处理链隔离测试 */
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)));

await page.goto(`${BASE}/?debug=1&auto=1&fresh=1&quality=low&dist=4&t=8&pdb=1`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction('window.__VCREADY === true', null, { timeout: 240000 });
await page.waitForTimeout(2000);

const readback = `
  (() => {
    const cv = document.getElementById('scene');
    const c2 = document.createElement('canvas').getContext('2d');
    c2.canvas.width = 64; c2.canvas.height = 40;
    c2.drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, 64, 40);
    const d = c2.getImageData(0, 0, 64, 40).data;
    let mean = 0, colored = 0, samples = [];
    for (let j = 0; j < d.length; j += 4) {
      const r = d[j], g = d[j+1], b = d[j+2];
      mean += (r + g + b) / 3;
      if (Math.max(r,g,b) - Math.min(r,g,b) > 30) colored++;
    }
    for (let k = 0; k < 10; k++) {
      const j = (k * 640 + 320) * 4;   // 中列采样
      samples.push([d[j], d[j+1], d[j+2]]);
    }
    const n = d.length / 4;
    return { mean: +(mean / n).toFixed(1), colored: +(colored/n*100).toFixed(1) + '%', samples };
  })()`;

async function sample(label) {
  await page.waitForTimeout(1500);
  const r = await page.evaluate(readback);
  console.log(`${label}: mean=${r.mean} colored=${r.colored}`);
  console.log('   中列采样:', JSON.stringify(r.samples));
}

console.log('── 后处理链隔离 ──');
await sample('A composer 开');
await page.evaluate('window.__NOFX = true');
await sample('B 绕过 composer（直渲染）');
await page.evaluate('window.__NOFX = false');
await sample('C composer 复开');

console.log('── WebGL 能力 ──');
console.log(await page.evaluate(`
  (() => {
    const gl = VC.renderer.getContext();
    return {
      renderer: gl.getParameter(gl.RENDERER),
      version: gl.getParameter(gl.VERSION),
      halfFloat: !!gl.getExtension('EXT_color_buffer_half_float'),
      float: !!gl.getExtension('EXT_color_buffer_float'),
      sRGB8: !!gl.getExtension('EXT_sRGB'),
    };
  })()`));
console.log(await page.evaluate(`(() => {
  const rt = window.VC && (() => {
    // composer 内部 target 类型
    const c = VC.renderer;
    return c.info ? 'renderer ok' : '';
  })();
  return rt;
})()`));
await browser.close();
