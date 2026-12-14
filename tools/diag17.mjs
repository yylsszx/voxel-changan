/** tools/diag17.mjs —— 找出几何越界的怪物网格 */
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

const report = await page.evaluate(`
  (() => {
    const out = [];
    for (const c of VC.scene.children) {
      if (!c.isMesh) continue;
      let bad = false;
      const pos = c.geometry.attributes.position;
      const s = c.geometry.boundingSphere;
      let nan = false;
      for (let i = 0; i < Math.min(pos.array.length, 200000); i++) {
        if (!Number.isFinite(pos.array[i])) { nan = true; break; }
      }
      const r = s ? s.radius : -1;
      if (nan || r > 200) {
        out.push({
          tris: c.geometry.index ? c.geometry.index.count / 3 : 0,
          radius: +r.toFixed(1),
          nan,
          center: s ? s.center.toArray().map(v => +v.toFixed(0)) : null,
          mat: c.material === VC.mats.opaque ? 'opaque' : c.material === VC.mats.water ? 'water' : c.material === VC.mats.emissive ? 'emissive' : '?',
        });
      }
    }
    return { badCount: out.length, out: out.slice(0, 10), meshCount: VC.scene.children.filter(c => c.isMesh).length };
  })()`);
console.log('异常网格:', JSON.stringify(report, null, 1));

// 逐个隐藏区块网格，找遮挡恢复的那一个
const found = await page.evaluate(`
  (() => {
    const { renderer, camera, scene, sky } = VC;
    const gl = renderer.getContext();
    const meshes = scene.children.filter(c => c.isMesh && c.material === VC.mats.opaque);
    const read = () => {
      VC.player.pitch = -1.2;
      camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
      renderer.render(scene, camera);
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      const px = new Uint8Array(4 * 10 * 2);
      gl.readPixels(((W - 10) / 2) | 0, (H * 0.85) | 0, 10, 2, gl.RGBA, gl.UNSIGNED_BYTE, px);
      VC.player.pitch = 0;
      camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
      return (px[0] + px[1] + px[2]) / 3;
    };
    // 基准：全部可见
    const base = read();
    const hits = [];
    for (const m of meshes) {
      m.visible = false;
      const v = read();
      m.visible = true;
      if (v > base + 25) hits.push({ tris: m.geometry.index.count / 3, center: m.geometry.boundingSphere.center.toArray().map(x => +x.toFixed(0)), radius: +m.geometry.boundingSphere.radius.toFixed(0), delta: +(v - base).toFixed(0) });
    }
    return { base: +base.toFixed(0), hits };
  })()`);
console.log('遮挡者:', JSON.stringify(found));
await browser.close();
