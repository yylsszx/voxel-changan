/** tools/diag2.mjs —— 出生点黑屏诊断：多帧采样 */
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
page.on('console', (m) => console.log(`[${m.type()}]`, m.text().slice(0, 200)));
page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 400)));

await page.goto(`${BASE}/?debug=1&auto=1&fresh=1&quality=low&dist=5&t=8&pdb=1`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction('window.__VCREADY === true', null, { timeout: 240000 });

for (let i = 0; i < 4; i++) {
  await page.waitForTimeout(2500);
  const s = await page.evaluate(`(() => {
    const cv = document.getElementById('scene');
    const c2 = document.createElement('canvas').getContext('2d');
    c2.canvas.width = 80; c2.canvas.height = 50;
    c2.drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, 80, 50);
    const d = c2.getImageData(0, 0, 80, 50).data;
    let mean = 0, colored = 0;
    for (let j = 0; j < d.length; j += 4) {
      mean += (d[j] + d[j+1] + d[j+2]) / 3;
      if (Math.max(d[j],d[j+1],d[j+2]) - Math.min(d[j],d[j+1],d[j+2]) > 30) colored++;
    }
    return {
      mean: (mean / (d.length / 4)).toFixed(1), colored,
      stats: VC.stats(),
      cam: (() => { const c = document.querySelector('#scene'); return 'ok'; })(),
      state: document.getElementById('loading').hidden ? 'loading隐藏' : 'loading可见',
    };
  })()`);
  console.log(`帧采样${i}:`, JSON.stringify(s));
  await page.screenshot({ path: `screenshots/diag-frame-${i}.png` });
}
await browser.close();
