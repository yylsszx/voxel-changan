/** tools/diag7.mjs —— 地面真值：隐藏DOM后截图，Node 端逐区分析真实颜色 */
import { chromium } from 'playwright';
import { readFileSync } from 'fs';
import { decodePNG } from './pngstat-lib.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)));

await page.goto(`${BASE}/?debug=1&auto=1&fresh=1&quality=low&dist=4&t=8&pdb=1`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction('window.__VCREADY === true', null, { timeout: 240000 });
await page.waitForTimeout(2500);

// 隐藏全部 DOM 覆盖层
await page.evaluate(`
  for (const id of ['hud','vignette']) document.getElementById(id).style.display = 'none';
`);
// 仰视天空
await page.evaluate('VC.player.pitch = -0.7');
await page.waitForTimeout(1600);
await page.screenshot({ path: 'screenshots/truth-sky.png' });

// 恢复正视
await page.evaluate('VC.player.pitch = 0');
await page.waitForTimeout(1600);
await page.screenshot({ path: 'screenshots/truth-spawn.png' });

// 斜视街道（避开正前方大门）
await page.evaluate('VC.player.yaw = 0.6');
await page.waitForTimeout(1600);
await page.screenshot({ path: 'screenshots/truth-street.png' });

await browser.close();

function analyze(file) {
  const { w, h, data } = decodePNG(readFileSync(file));
  const regions = [
    ['顶部天空', 0.05, 0.25],
    ['中上', 0.30, 0.45],
    ['中央', 0.45, 0.6],
    ['中下', 0.6, 0.8],
    ['底部', 0.82, 0.97],
  ];
  console.log(`\n■ ${file} (${w}x${h})`);
  for (const [name, a, b] of regions) {
    let r = 0, g = 0, b2 = 0, n = 0;
    for (let y = Math.floor(h * a); y < h * b; y += 2) {
      for (let x = 0; x < w; x += 4) {
        const i = (y * w + x) * 3;
        r += data[i]; g += data[i + 1]; b2 += data[i + 2]; n++;
      }
    }
    const hex = (v) => v.toString(16).padStart(2, '0');
    console.log(`  ${name}: #${hex(r / n | 0)}${hex(g / n | 0)}${hex(b2 / n | 0)}`);
  }
}
analyze('screenshots/truth-sky.png');
analyze('screenshots/truth-spawn.png');
analyze('screenshots/truth-street.png');
