/** tools/diag3.mjs —— 二分定位黑屏元凶 */
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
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
    let mean = 0, colored = 0;
    for (let j = 0; j < d.length; j += 4) {
      mean += (d[j] + d[j+1] + d[j+2]) / 3;
      if (Math.max(d[j],d[j+1],d[j+2]) - Math.min(d[j],d[j+1],d[j+2]) > 30) colored++;
    }
    return { mean: +(mean / (d.length / 4)).toFixed(1), colored: (colored / (d.length / 4) * 100).toFixed(1) + '%' };
  })()`;

async function sample(label) {
  await page.waitForTimeout(1800);
  const r = await page.evaluate(readback);
  console.log(`${label}: mean=${r.mean} colored=${r.colored}`);
  return r;
}

console.log('场景子对象:', await page.evaluate('VC.world.scene.children.length'));
await sample('A 出生点正视');

await page.evaluate('VC.player.pitch = -0.9');          // 仰望天空
await sample('B 仰视天空');

await page.evaluate('VC.player.pitch = 0');
// 逐类隐藏
await page.evaluate(`
  (() => {
    const t = VC.world.scene.children.filter(c => c.isMesh && c.geometry && c.geometry.attributes.color);
    window.__kinds = {};
    for (const m of t) {
      const k = m.material === VC.mats.opaque ? 'opaque' : m.material === VC.mats.emissive ? 'emissive' : m.material === VC.mats.water ? 'water' : 'other';
      (window.__kinds[k] = window.__kinds[k] || []).push(m);
    }
    return Object.fromEntries(Object.entries(window.__kinds).map(([k, v]) => [k, v.length]));
  })()`);
console.log('网格分类:', JSON.stringify(await page.evaluate('window.__kinds && Object.fromEntries(Object.entries(window.__kinds).map(([k,v])=>[k,v.length]))')));

for (const kind of ['opaque', 'emissive', 'water']) {
  await page.evaluate(`window.__kinds['${kind}'].forEach(m => m.visible = false)`);
  await sample(`C 隐藏${kind}后`);
  await page.evaluate(`window.__kinds['${kind}'].forEach(m => m.visible = true)`);
}

await browser.close();
