/** tools/diag16.mjs —— 遮挡二分：谁盖住了天空 */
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

const classify = `
  window.__all = {};
  for (const c of VC.scene.children) {
    let k = 'other:' + c.type;
    if (c === VC.sky.dome) k = 'dome';
    else if (c === VC.sky.stars) k = 'stars';
    else if (c.isMesh && c.geometry.type === 'PlaneGeometry') k = 'clouds';
    else if (c.isMesh && c.material === VC.mats.opaque) k = 'chunks';
    else if (c.isMesh && c.material === VC.mats.emissive) k = 'emissive';
    else if (c.isMesh && c.material === VC.mats.water) k = 'water';
    else if (c.isPoints) k = 'particles';
    else if (c.isLineSegments) k = 'highlight';
    else if (c.isLight) k = 'lights';
    (window.__all[k] = window.__all[k] || []).push(c);
  }
  Object.fromEntries(Object.entries(window.__all).map(([k, v]) => [k, v.length]));
`;
console.log('分类:', JSON.stringify(await page.evaluate(classify)));

await skyTop('H0 现状:', '');
await skyTop('H1 藏云:', `window.__all['clouds'].forEach(c => c.visible = false);`);
await skyTop('H2 藏云+星:', `window.__all['stars'].forEach(c => c.visible = false);`);
await skyTop('H3 藏云星+区块:', `window.__all['chunks'].forEach(c => c.visible = false); window.__all['emissive'].forEach(c => c.visible = false); window.__all['water'].forEach(c => c.visible = false);`);
await skyTop('H4 再藏粒子+指向框:', `window.__all['particles'].forEach(c => c.visible = false); window.__all['highlight'].forEach(c => c.visible = false);`);
await skyTop('H5 再藏other:', `for (const [k, v] of Object.entries(window.__all)) if (k !== 'lights' && k !== 'dome') v.forEach(c => c.visible = false);`);
// 恢复
await page.evaluate(`for (const [k, v] of Object.entries(window.__all)) v.forEach(c => c.visible = true);`);
await browser.close();
