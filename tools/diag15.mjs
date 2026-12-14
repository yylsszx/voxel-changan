/** tools/diag15.mjs —— 天空穹顶排障：剔除方向 / 材质替换 / 排序 */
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

const skyTop = async (label, js) => {
  const r = await page.evaluate(`
    (() => {
      const { renderer, camera, scene, sky } = VC;
      const gl = renderer.getContext();
      ${js}
      VC.player.pitch = -1.2;
      camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
      renderer.render(scene, camera);
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      const px = new Uint8Array(4 * 20 * 2);
      gl.readPixels(((W - 20) / 2) | 0, (H * 0.85) | 0, 20, 2, gl.RGBA, gl.UNSIGNED_BYTE, px);
      VC.player.pitch = 0;
      camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
      let r = 0, g = 0, b = 0, n = 0;
      for (let j = 0; j < px.length; j += 4) { r += px[j]; g += px[j + 1]; b += px[j + 2]; n++; }
      return [(r/n)|0, (g/n)|0, (b/n)|0];
    })()`);
  console.log(label, JSON.stringify(r));
};

await skyTop('G0 现状(BackSide):', '');
await skyTop('G1 DoubleSide:', `sky.dome.material.side = THREE.DoubleSide;`);
await skyTop('G2 FrontSide:', `sky.dome.material.side = THREE.FrontSide;`);
await skyTop('G3 还原BackSide:', `sky.dome.material.side = THREE.BackSide;`);
await skyTop('G4 Basic橙材质:', `
  const oldM = sky.dome.material;
  sky.dome.material = new THREE.MeshBasicMaterial({ color: 0xff8800 });
  window.__domeOld = oldM;`);
await skyTop('G5 还原Shader材质:', `sky.dome.material = window.__domeOld;`);
await skyTop('G6 depthTest关闭:', `sky.dome.material.depthTest = false;`);
await skyTop('G7 depthWrite开启:', `sky.dome.material.depthWrite = true;`);
await skyTop('G8 全恢复:', `sky.dome.material.depthTest = true; sky.dome.material.depthWrite = false;`);

// 检查顶点是否真的存在 + 包围球
const geoInfo = await page.evaluate(`
  (() => {
    const g = VC.sky.dome.geometry;
    const pos = g.attributes.position;
    let minY = 1e9, maxY = -1e9;
    for (let i = 1; i < pos.array.length; i += 3) { minY = Math.min(minY, pos.array[i]); maxY = Math.max(maxY, pos.array[i]); }
    return { count: pos.count, minY: minY.toFixed(0), maxY: maxY.toFixed(0), bounding: g.boundingSphere?.radius };
  })()`);
console.log('穹顶几何:', JSON.stringify(geoInfo));
await browser.close();
