/** tools/diag4.mjs —— 材质探针：定位 Lambert 网格全黑原因 */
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
    let mean = 0, red = 0, green = 0, blue = 0;
    for (let j = 0; j < d.length; j += 4) {
      mean += (d[j] + d[j+1] + d[j+2]) / 3;
      if (d[j] > 100 && d[j] > d[j+1]*2 && d[j] > d[j+2]*2) red++;
      if (d[j+1] > 100 && d[j+1] > d[j]*2 && d[j+1] > d[j+2]*2) green++;
      if (d[j+2] > 100 && d[j+2] > d[j]*2 && d[j+2] > d[j+1]*2) blue++;
    }
    const n = d.length / 4;
    return { mean: +(mean / n).toFixed(1), red: +(red/n*100).toFixed(1)+'%', green: +(green/n*100).toFixed(1)+'%', blue: +(blue/n*100).toFixed(1)+'%' };
  })()`;

async function sample(label) {
  await page.waitForTimeout(1500);
  const r = await page.evaluate(readback);
  console.log(`${label}:`, JSON.stringify(r));
}

console.log('灯光:', await page.evaluate(`
  (() => {
    const ls = VC.world.scene.children.filter(o => o.isLight);
    return ls.map(l => ({ type: l.type, i: l.intensity, cast: !!l.castShadow, color: l.color?.getHexString?.() }));
  })()`));

console.log('顶点色样本:', await page.evaluate(`
  (() => {
    const m = VC.world.scene.children.find(c => c.isMesh && c.material === VC.mats.opaque);
    if (!m) return '无 opaque 网格';
    const col = m.geometry.attributes.color;
    const pos = m.geometry.attributes.position;
    const uv = m.geometry.attributes.uv;
    return {
      color前9: col ? [...col.array.slice(0, 9)].map(v => +v.toFixed(2)) : null,
      color最小最大: col ? [+col.array.reduce((a,b)=>Math.min(a,b),9), +col.array.reduce((a,b)=>Math.max(a,b),-1)] : null,
      uv前8: uv ? [...uv.array.slice(0, 8)].map(v => +v.toFixed(3)) : null,
      pos前6: pos ? [...pos.array.slice(0, 6)] : null,
      tris: m.geometry.index ? m.geometry.index.count / 3 : pos.count / 3,
    };
  })()`));

console.log('图集纹理:', await page.evaluate(`
  (() => {
    const t = VC.mats.opaque.map;
    return { w: t.image.width, h: t.image.height, hasImg: !!t.image, colorSpace: t.colorSpace };
  })()`));

// 探针1：纯色材质
await page.evaluate(`
  (() => {
    const ms = VC.world.scene.children.filter(c => c.isMesh && c.material === VC.mats.opaque);
    window.__orig = ms.map(m => m.material);
    ms.forEach(m => m.material = new THREE.MeshLambertMaterial({ color: 0xff2200 }));
  })()`);
await sample('P1 纯红Lambert无灯阴影?');

// 探针2：Basic（无光照）
await page.evaluate(`
  VC.world.scene.children.filter(c => c.isMesh && window.__orig && window.__orig.includes(c.material))
    .forEach(m => m.material = new THREE.MeshBasicMaterial({ color: 0x00ff44 }))`);
await sample('P2 纯绿Basic');

// 探针3：原材质但关掉 vertexColors
await page.evaluate(`
  (() => {
    const ms = VC.world.scene.children.filter(c => c.isMesh && c.geometry.attributes.color);
    ms.forEach(m => { m.material = VC.mats.opaque.clone(); m.material.vertexColors = false; });
  })()`);
await sample('P3 Lambert原图集·无顶点色');

// 探针4：原材质完整
await page.evaluate(`
  VC.world.scene.children.filter(c => c.isMesh && c.geometry.attributes.color)
    .forEach(m => m.material = VC.mats.opaque)`);
await sample('P4 原材质(vertexColors+图集)');

await browser.close();
