/** tools/diag19.mjs —— 相机对比实验 */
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

const out = await page.evaluate(`
  (() => {
    const { renderer, camera, scene, sky } = VC;
    const gl = renderer.getContext();
    const read = (label, cam) => {
      VC.player.pitch = -1.2;
      cam.position.set(camera.position.x, camera.position.y, camera.position.z);
      cam.rotation.order = 'YXZ';
      cam.rotation.set(0, 0, 0); cam.rotateY(VC.player.yaw); cam.rotateX(VC.player.pitch);
      cam.updateMatrixWorld(true);
      renderer.render(scene, cam);
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      const px = new Uint8Array(4 * 20 * 2);
      gl.readPixels(((W - 20) / 2) | 0, (H * 0.85) | 0, 20, 2, gl.RGBA, gl.UNSIGNED_BYTE, px);
      VC.player.pitch = 0;
      let r = 0, g = 0, b = 0, n = 0;
      for (let j = 0; j < px.length; j += 4) { r += px[j]; g += px[j + 1]; b += px[j + 2]; n++; }
      return [(r/n)|0, (g/n)|0, (b/n)|0];
    };

    const r1 = read('游戏相机', camera);
    const fresh = new THREE.PerspectiveCamera(75, 400/300, 0.08, 1200);
    const r2 = read('全新相机', fresh);

    return {
      游戏: r1,
      全新: r2,
      gameProj: camera.projectionMatrix.elements.map(v => +v.toFixed(3)),
      freshProj: fresh.projectionMatrix.elements.map(v => +v.toFixed(3)),
      gamePos: camera.position.toArray().map(v => +v.toFixed(1)),
      gameQuat: camera.quaternion.toArray().map(v => +v.toFixed(2)),
      freshQuat: fresh.quaternion.toArray().map(v => +v.toFixed(2)),
      gameFar: camera.far, gameNear: camera.near, gameAspect: +camera.aspect.toFixed(3), gameFov: camera.fov,
      gameMatrixWorldValid: camera.matrixWorld.elements.every(Number.isFinite),
      layers: camera.layers.mask,
    };
  })()`);
console.log(JSON.stringify(out, null, 1));
await browser.close();
