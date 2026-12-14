/** tools/diag8.mjs —— 启动参数对照：找可正确合成的 WebGL 配置 */
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const CONFIGS = [
  ['A 默认(无flag)', []],
  ['B unsafe-swiftshader', ['--enable-unsafe-swiftshader']],
  ['C angle=swiftshader', ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']],
  ['D angle=swiftshader+disable-gpu', ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-gpu']],
];

for (const [name, args] of CONFIGS) {
  const browser = await chromium.launch({ args });
  const page = await browser.newPage({ viewport: { width: 480, height: 300 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message.slice(0, 120)));
  await page.goto(`${BASE}/?debug=1&auto=1&fresh=1&quality=low&dist=3&t=9&pdb=1`, { waitUntil: 'domcontentloaded' });
  let res = { ready: false };
  try {
    await page.waitForFunction('window.__VCREADY === true', null, { timeout: 150000 });
    await page.waitForTimeout(2500);
    res = await page.evaluate(`
      (() => {
        const cv = document.getElementById('scene');
        const c2 = document.createElement('canvas').getContext('2d');
        c2.canvas.width = 48; c2.canvas.height = 30;
        c2.drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, 48, 30);
        const d = c2.getImageData(0, 0, 48, 30).data;
        let mean = 0, colored = 0, n = 0;
        for (let j = 0; j < d.length; j += 4) {
          mean += (d[j] + d[j+1] + d[j+2]) / 3; n++;
          if (Math.max(d[j],d[j+1],d[j+2]) - Math.min(d[j],d[j+1],d[j+2]) > 30) colored++;
        }
        const rect = cv.getBoundingClientRect();
        const st = getComputedStyle(cv);
        const topEl = document.elementFromPoint(innerWidth/2, innerHeight/2);
        return {
          bufMean: +(mean/n).toFixed(0), bufColored: +(colored/n*100).toFixed(0)+'%',
          canvasW: cv.width, cssW: st.width + 'x' + st.height,
          rect: rect.width + 'x' + rect.height,
          z: st.zIndex, pos: st.position,
          cover: topEl ? (topEl.id || topEl.tagName) : 'null',
          fps: window.VC ? VC.stats().fps : -1,
        };
      })()`);
  } catch (e) {
    res = { error: e.message.slice(0, 100) };
  }
  await page.screenshot({ path: `screenshots/cfg-${name[0]}.png` });
  console.log(name, JSON.stringify(res), errs.length ? 'errors:' + errs[0] : '');
  await browser.close();
}
