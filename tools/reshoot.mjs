/** tools/reshoot.mjs —— 快速补拍指定机位 */
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const SHOTS = process.argv.slice(2);
const LIST = {
  'cover': [0.5, 47, 340, 0, -0.03, 8.6],
  'mingde-gate': [0.5, 44, 288, 0, -0.05, 17.1],
  'zhuque-street': [0.5, 44, 40, 0, -0.04, 10.5],
  'taiji-palace': [0, 46, -186, 0, 0.02, 11],
  'hanyuan-dusk': [191, 62, -226, 0, -0.08, 17.9],
  'taiye-night': [191, 55, -316, Math.PI, -0.08, 21.5],
  'dayanta-night': [278, 46, 156, 0, 0.12, 20.4],
  'xishi-night': [-177, 46, 55, Math.PI * 0.5, -0.04, 20.8],
  'qujiang-morning': [254, 52, 238, Math.PI, -0.1, 6.4],
};

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)));

await page.goto(`${BASE}/?debug=1&auto=1&fresh=1&quality=high&dist=6&t=8&pdb=1`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction('window.__VCREADY === true', null, { timeout: 300000 });
await page.evaluate(`for (const id of ['hud','vignette']) document.getElementById(id).style.display = 'none'`);

const names = SHOTS.length ? SHOTS : Object.keys(LIST);
for (const name of names) {
  if (!LIST[name]) continue;
  const [x, y, z, yaw, pitch, t] = LIST[name];
  await page.evaluate(`VC.setTime(${t}); VC.teleport(${x}, ${y}, ${z}, ${yaw}, ${pitch})`);
  await page.waitForTimeout(2600);
  await page.screenshot({ path: `screenshots/${name}.png` });
  console.log(`📷 ${name}`);
}
await browser.close();
