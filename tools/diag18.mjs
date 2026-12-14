/** tools/diag18.mjs —— 视觉取证：怪物网格的三角形跨度与覆盖形状 */
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)));

await page.goto(`${BASE}/?debug=1&auto=1&fresh=1&quality=low&dist=4&t=8&pdb=1`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction('window.__VCREADY === true', null, { timeout: 240000 });
await page.waitForTimeout(2500);

// 三角形跨度统计（所有区块网格）
const spans = await page.evaluate(`
  (() => {
    const meshes = VC.scene.children.filter(c => c.isMesh && (c.material === VC.mats.opaque || c.material === VC.mats.water));
    const report = { bigTriangles: [], maxSpan: 0 };
    for (const m of meshes) {
      const p = m.geometry.attributes.position.array;
      const idx = m.geometry.index.array;
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
        let maxD = 0;
        for (const [u, v] of [[a, b], [b, c], [a, c]]) {
          const d = Math.hypot(p[u] - p[v], p[u + 1] - p[v + 1], p[u + 2] - p[v + 2]);
          if (d > maxD) maxD = d;
        }
        if (maxD > report.maxSpan) report.maxSpan = maxD;
        if (maxD > 30 && report.bigTriangles.length < 5) {
          report.bigTriangles.push({
            tri: [[p[a], p[a+1], p[a+2]], [p[b], p[b+1], p[b+2]], [p[c], p[c+1], p[c+2]]].map(v => v.map(x => +x.toFixed(0))),
            span: +maxD.toFixed(1), mat: m.material === VC.mats.water ? 'water' : 'opaque',
          });
        }
      }
    }
    return report;
  })()`);
console.log('三角形跨度:', JSON.stringify(spans, null, 1).slice(0, 800));

// 视觉取证：只留出生区块 + 穹顶，仰视拍照
await page.evaluate(`
  (() => {
    const target = VC.scene.children.filter(c => c.isMesh && c.material === VC.mats.opaque)
      .find(m => m.geometry.boundingSphere.center.distanceTo(new THREE.Vector3(8, 51, 264)) < 1);
    window.__keep = [target, VC.sky.dome, ...VC.scene.children.filter(o => o.isLight)];
    for (const c of VC.scene.children) if (!window.__keep.includes(c)) c.visible = false;
  })()`);
await page.evaluate('VC.player.pitch = -1.2; VC.camera.rotation.set(0,0,0); VC.camera.rotateY(VC.player.yaw); VC.camera.rotateX(VC.player.pitch)');
await page.waitForTimeout(1500);
await page.screenshot({ path: 'screenshots/forensic-mesh.png' });
await page.evaluate('VC.player.pitch = 0; VC.camera.rotation.set(0,0,0); VC.camera.rotateY(VC.player.yaw); VC.camera.rotateX(VC.player.pitch)');
// 恢复
await page.evaluate(`VC.scene.children.forEach(c => c.visible = true)`);

// 视觉取证2：该网格换纯红Basic，仰视
await page.evaluate(`
  (() => {
    const target = window.__keep[0];
    window.__oldMat = target.material;
    target.material = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    for (const c of VC.scene.children) if (c !== target && !c.isLight) c.visible = false;
  })()`);
await page.evaluate('VC.player.pitch = -0.9; VC.camera.rotation.set(0,0,0); VC.camera.rotateY(VC.player.yaw); VC.camera.rotateX(VC.player.pitch)');
await page.waitForTimeout(1500);
await page.screenshot({ path: 'screenshots/forensic-red.png' });
await browser.close();
