/** tools/diag.mjs —— 快速诊断：载入页面并打印所有控制台输出 */
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('console', (m) => console.log(`[console.${m.type()}]`, m.text().slice(0, 300)));
page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 500)));
page.on('requestfailed', (r) => console.log('[reqfail]', r.url(), r.failure()?.errorText));

await page.goto(`${BASE}/?debug=1&auto=1&fresh=1&quality=low&dist=4`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(20000);
console.log('--- state ---');
console.log(await page.evaluate(`({
  ready: window.__VCREADY,
  hasVC: !!window.VC,
  title: document.getElementById('title')?.hidden ? 'title隐藏' : 'title显示',
  loading: document.getElementById('loading')?.hidden ? 'loading隐藏' : 'loading显示',
  stage: document.getElementById('load-stage')?.textContent,
  bar: document.getElementById('load-bar')?.style.width,
})`));
await browser.close();
