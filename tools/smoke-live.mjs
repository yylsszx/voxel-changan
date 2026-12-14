/** tools/smoke-live.mjs —— 线上站点远程冒烟验收 */
import { chromium } from 'playwright';

const BASE = process.env.TARGET || 'https://voxel-changan.pages.dev';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));

console.log('线上目标:', BASE);
await page.goto(`${BASE}/?debug=1&auto=1&fresh=1&quality=low&dist=4&t=9&pdb=1`, { waitUntil: 'domcontentloaded' });
try {
  await page.waitForFunction('window.__VCREADY === true', null, { timeout: 240000 });
  console.log('  ✓ 线上世界载入完成');
} catch {
  console.log('  ✗ 线上载入超时');
  process.exit(1);
}
await page.waitForTimeout(2500);

const s = await page.evaluate(`
  (() => {
    const cv = document.getElementById('scene');
    const c2 = document.createElement('canvas').getContext('2d');
    c2.canvas.width = 64; c2.canvas.height = 40;
    c2.drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, 64, 40);
    const d = c2.getImageData(0, 0, 64, 40).data;
    let mean = 0, colored = 0, n = 0;
    for (let j = 0; j < d.length; j += 4) {
      mean += (d[j] + d[j+1] + d[j+2]) / 3; n++;
      if (Math.max(d[j],d[j+1],d[j+2]) - Math.min(d[j],d[j+1],d[j+2]) > 28) colored++;
    }
    return { mean: +(mean/n).toFixed(1), colored: +(colored/n*100).toFixed(1) + '%', ...VC.stats() };
  })()`);
console.log(`  ✓ 渲染: mean=${s.mean} colored=${s.colored} chunks=${s.chunks} tris=${(s.tris/1000)|0}k`);
await page.screenshot({ path: 'screenshots/live-smoke.png' });

// 挖掘放置 + 图志
await page.evaluate('VC.teleport(0, 42, 280, 0, 0)');
await page.waitForTimeout(8000);
const visited = await page.evaluate('VC.visited()');
console.log(`  ${visited.includes('mingde') ? '✓' : '✗'} 图志触发: ${visited.join(',')}`);

console.log(`  ${errors.length === 0 ? '✓' : '✗'} 控制台错误: ${errors.length} 条${errors.length ? ' → ' + errors[0].slice(0,150) : ''}`);
await browser.close();
process.exit(errors.length ? 1 : 0);
