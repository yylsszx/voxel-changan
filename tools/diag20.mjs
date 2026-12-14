/** tools/diag20.mjs —— 正确俯仰角下的天空取证（游戏循环真实渲染） */
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)));

await page.goto(`${BASE}/?debug=1&auto=1&fresh=1&quality=low&dist=4&t=8&pdb=1`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction('window.__VCREADY === true', null, { timeout: 240000 });
await page.waitForTimeout(3000);

// 正角 = 抬头（游戏循环渲染，截图为证）
for (const [name, pitch] of [['up', 0.7], ['level', 0.0], ['down', -0.5]]) {
  await page.evaluate(`VC.player.pitch = ${pitch}`);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `screenshots/sky-${name}.png` });
  console.log(`📷 sky-${name} pitch=${pitch}`);
}
await page.evaluate('VC.player.pitch = 0');
await browser.close();
