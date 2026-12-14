/** tools/diag5.mjs —— 终极二分：最小场景 + 修正探针 + ASCII 预览 */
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
    let mean = 0, green = 0;
    for (let j = 0; j < d.length; j += 4) {
      mean += (d[j] + d[j+1] + d[j+2]) / 3;
      if (d[j+1] > 120 && d[j+1] > d[j]*2 && d[j+1] > d[j+2]*2) green++;
    }
    const n = d.length / 4;
    return { mean: +(mean / n).toFixed(1), green: +(green/n*100).toFixed(1) + '%' };
  })()`;

async function sample(label) {
  await page.waitForTimeout(1500);
  const r = await page.evaluate(readback);
  console.log(`${label}:`, JSON.stringify(r));
  return r;
}

// 1. 全部 opaque 换 Basic 绿
await page.evaluate(`
  (() => {
    window.__opq = VC.world.scene.children.filter(c => c.isMesh && c.material === VC.mats.opaque);
    window.__opq.forEach(m => m.material = new THREE.MeshBasicMaterial({ color: 0x00ff44 }));
  })()`);
const s1 = await sample('P1 全部opaque=Basic绿');
await page.evaluate('window.__opq.forEach(m => m.material = VC.mats.opaque)');

// 2. 最小场景探针：正前方 8 格放绿盒（Basic，不受光）
await page.evaluate(`
  (() => {
    const cam = VC.world.scene.children; // placeholder
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      new THREE.MeshBasicMaterial({ color: 0x00ff44 })
    );
    const p = window.VC.player.pos;
    box.position.set(p.x, p.y + 2, p.z - 8);
    box.name = 'probe-box';
    VC.world.scene.add(box);
  })()`);
const s2 = await sample('P2 前方探针盒(Basic)');
await page.evaluate(`VC.world.scene.children.filter(c => c.name === 'probe-box').forEach(c => VC.world.scene.remove(c))`);

// 3. Lambert 探针盒
await page.evaluate(`
  (() => {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      new THREE.MeshLambertMaterial({ color: 0xff0000 })
    );
    const p = window.VC.player.pos;
    box.position.set(p.x, p.y + 2, p.z - 8);
    box.name = 'probe-lambert';
    VC.world.scene.add(box);
  })()`);
const s3 = await sample('P3 前方探针盒(Lambert红)');
await page.evaluate(`VC.world.scene.children.filter(c => c.name === 'probe-lambert').forEach(c => VC.world.scene.remove(c))`);

// 4. 隐藏天空穹顶后
await page.evaluate('VC.sky.dome.visible = false');
await sample('P4 隐藏天空穹顶');
await page.evaluate('VC.sky.dome.visible = true');

// 5. 隐藏云层
await page.evaluate(`VC.world.scene.children.filter(c => c.isMesh && c.material.transparent && c.geometry.type === 'PlaneGeometry').forEach(c => c.visible = false)`);
await sample('P5 隐藏云层');
await page.evaluate(`VC.world.scene.children.filter(c => c.isMesh && c.material.transparent && c.geometry.type === 'PlaneGeometry').forEach(c => c.visible = true)`);

// 6. 相机直视俯角看脚下
await page.evaluate('VC.player.pitch = -1.2');
await sample('P6 俯视脚下');
await page.evaluate('VC.player.pitch = 0');

await page.screenshot({ path: 'screenshots/diag5-final.png' });
await browser.close();
console.log('截图: screenshots/diag5-final.png');
