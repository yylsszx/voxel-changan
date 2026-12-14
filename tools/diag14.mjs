/** tools/diag14.mjs —— 灯光本体对照实验 */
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

const ground = async (label, js) => {
  const r = await page.evaluate(`
    (() => {
      const { renderer, camera, scene, sky, mats } = VC;
      const gl = renderer.getContext();
      ${js}
      VC.player.pitch = -1.4;
      camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
      mats.opaque.needsUpdate = true;
      renderer.render(scene, camera);
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      const px = new Uint8Array(4 * 20 * 2);
      gl.readPixels(((W - 20) / 2) | 0, (H * 0.5) | 0, 20, 2, gl.RGBA, gl.UNSIGNED_BYTE, px);
      VC.player.pitch = 0;
      camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
      let r = 0, g = 0, b = 0, n = 0;
      for (let j = 0; j < px.length; j += 4) { r += px[j]; g += px[j + 1]; b += px[j + 2]; n++; }
      return [(r/n)|0, (g/n)|0, (b/n)|0];
    })()`);
  console.log(label, JSON.stringify(r));
};

await ground('F0 现状:', '');
await ground('F1 隐藏游戏灯光+全新灯:', `
  sky.sun.visible = false; sky.hemi.visible = false;
  if (!window.__fl) {
    const s2 = new THREE.DirectionalLight(0xfff3d8, 1.2); s2.position.set(20, 40, 10);
    const h2 = new THREE.HemisphereLight(0x9ec4e8, 0x8a7a5c, 0.5);
    scene.add(s2, h2); window.__fl = [s2, h2];
  }`);
await ground('F2 只藏平行光(留原半球迷):', `
  sky.sun.visible = false; if (window.__fl) window.__fl[0].visible = false;`);
await ground('F3 全部灯光隐藏(应纯黑):', `
  sky.hemi.visible = false; if (window.__fl) window.__fl[1].visible = false;`);
await ground('F4 恢复游戏灯·藏新灯:', `
  sky.sun.visible = true; sky.hemi.visible = true;
  if (window.__fl) { window.__fl[0].visible = false; window.__fl[1].visible = false; }`);

// 现在检查：游戏灯光的 matrixWorld 是否在移动（跟随玩家）
const lightInfo = await page.evaluate(`
  (() => {
    const s = VC.sky.sun, h = VC.sky.hemi;
    return {
      sun: { i: s.intensity, pos: s.position.toArray().map(v=>+v.toFixed(0)), visible: s.visible, layers: s.layers.mask, parent: s.parent?.type },
      target: { pos: s.target.position.toArray().map(v=>+v.toFixed(0)), inScene: s.target.parent === VC.scene, matrixAutoUpdate: s.target.matrixWorldNeedsUpdate },
      hemi: { i: h.intensity, visible: h.visible, layers: h.layers.mask },
      sunMatrixWorld: s.matrixWorld.elements.slice(12, 15).map(v=>+v.toFixed(0)),
    };
  })()`);
console.log('灯光信息:', JSON.stringify(lightInfo));
await browser.close();
