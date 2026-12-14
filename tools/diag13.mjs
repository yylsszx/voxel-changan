/** tools/diag13.mjs —— 阴影开关矩阵：找出 Lambert 全黑的精确成因 */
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

const run = async (label, js) => {
  const r = await page.evaluate(`
    (() => {
      const { renderer, camera, scene, sky, mats } = VC;
      const gl = renderer.getContext();
      ${js}
      // 俯视地面读 Lambert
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

await run('E0 现状(shadowMap.enabled已为false·castShadow false):', '');
await run('E1 enabled=true + castShadow=true:', `renderer.shadowMap.enabled = true; sky.sun.castShadow = true;`);
await run('E2 enabled=true + castShadow=false:', `renderer.shadowMap.enabled = true; sky.sun.castShadow = false;`);
await run('E3 enabled=false + castShadow=true:', `renderer.shadowMap.enabled = false; sky.sun.castShadow = true;`);
await run('E4 enabled=false + castShadow=false(还原):', `renderer.shadowMap.enabled = false; sky.sun.castShadow = false;`);
await run('E5 去掉图集贴图(map=null):', `mats.opaque.map = null;`);
await run('E6 alphaTest=0:', `mats.opaque.map = null; mats.opaque.alphaTest = 0;`);
await run('E7 fog关闭:', `mats.opaque.map = null; mats.opaque.alphaTest = 0; scene.fog = null;`);
await run('E8 vertexColors关闭:', `mats.opaque.map = null; mats.opaque.alphaTest = 0; scene.fog = null; mats.opaque.vertexColors = false;`);

await browser.close();
