/** tools/diag12.mjs —— 决定性实验：A) 带灯光的 Lambert 最小场景  B) 穹顶视锥裁剪 */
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

// ── 实验 A：带灯光的 Lambert 最小场景（新画布新渲染器） ──
const expA = await page.evaluate(`
  (() => {
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 48;
    document.body.appendChild(cv);
    const rend = new THREE.WebGLRenderer({ canvas: cv, antialias: false });
    rend.setSize(64, 48);
    const sc = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(60, 64/48, 0.08, 1200);
    cam.position.set(0, 2, 6);
    cam.lookAt(0, 0, 0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), new THREE.MeshLambertMaterial({ color: 0xff8800 }));
    sc.add(box);
    sc.add(new THREE.HemisphereLight(0x9ec4e8, 0x8a7a5c, 0.5));
    const sun = new THREE.DirectionalLight(0xfff3d8, 1.2);
    sun.position.set(3, 6, 2);
    sc.add(sun);
    rend.render(sc, cam);
    const gl = rend.getContext();
    const px = new Uint8Array(4 * 8 * 8);
    gl.readPixels(28, 20, 8, 8, gl.RGBA, gl.UNSIGNED_BYTE, px);
    cv.remove();
    return [px[0], px[1], px[2]];
  })()`);
console.log('A 带灯Lambert最小场景(橙盒):', JSON.stringify(expA), '— 期望橙 (255,136,0)±');

// ── 实验 B：穹顶缩到 0.25（半径 235，远离 far 裁剪）──
const expB = await page.evaluate(`
  (() => {
    const { renderer, camera, scene, sky } = VC;
    const gl = renderer.getContext();
    const snap = () => {
      VC.player.pitch = -1.2;
      camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
      renderer.render(scene, camera);
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      const px = new Uint8Array(4 * 20 * 2);
      gl.readPixels(((W - 20) / 2) | 0, (H * 0.8) | 0, 20, 2, gl.RGBA, gl.UNSIGNED_BYTE, px);
      VC.player.pitch = 0;
      camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
      let r = 0, g = 0, b = 0, n = 0;
      for (let j = 0; j < px.length; j += 4) { r += px[j]; g += px[j + 1]; b += px[j + 2]; n++; }
      return [(r/n)|0, (g/n)|0, (b/n)|0];
    };
    const before = snap();
    sky.dome.scale.setScalar(0.25);
    const after = snap();
    sky.dome.scale.setScalar(1);
    return { before, after_缩至235半径: after };
  })()`);
console.log('B 穹顶裁剪实验:', JSON.stringify(expB));

// ── 实验 C：相机 far 2000 → 穹顶是否现身 ──
const expC = await page.evaluate(`
  (() => {
    const { renderer, camera, scene, sky } = VC;
    const gl = renderer.getContext();
    const snap = () => {
      VC.player.pitch = -1.2;
      camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
      renderer.render(scene, camera);
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      const px = new Uint8Array(4 * 20 * 2);
      gl.readPixels(((W - 20) / 2) | 0, (H * 0.8) | 0, 20, 2, gl.RGBA, gl.UNSIGNED_BYTE, px);
      VC.player.pitch = 0;
      camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
      let r = 0, g = 0, b = 0, n = 0;
      for (let j = 0; j < px.length; j += 4) { r += px[j]; g += px[j + 1]; b += px[j + 2]; n++; }
      return [(r/n)|0, (g/n)|0, (b/n)|0];
    };
    const oldFar = camera.far;
    camera.far = 2000; camera.updateProjectionMatrix();
    const after = snap();
    camera.far = oldFar; camera.updateProjectionMatrix();
    return { far2000: after };
  })()`);
console.log('C 相机far=2000:', JSON.stringify(expC));

// ── 实验 D：near 提高到 0.5（深度比 2400:1）→ 穹顶是否现身 ──
const expD = await page.evaluate(`
  (() => {
    const { renderer, camera, scene, sky } = VC;
    const gl = renderer.getContext();
    const snap = () => {
      VC.player.pitch = -1.2;
      camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
      renderer.render(scene, camera);
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      const px = new Uint8Array(4 * 20 * 2);
      gl.readPixels(((W - 20) / 2) | 0, (H * 0.8) | 0, 20, 2, gl.RGBA, gl.UNSIGNED_BYTE, px);
      VC.player.pitch = 0;
      camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
      let r = 0, g = 0, b = 0, n = 0;
      for (let j = 0; j < px.length; j += 4) { r += px[j]; g += px[j + 1]; b += px[j + 2]; n++; }
      return [(r/n)|0, (g/n)|0, (b/n)|0];
    };
    const oldNear = camera.near;
    camera.near = 0.5; camera.far = 2000; camera.updateProjectionMatrix();
    const after = snap();
    camera.near = oldNear; camera.far = 1200; camera.updateProjectionMatrix();
    return { near05: after };
  })()`);
console.log('D near=0.5,far=2000:', JSON.stringify(expD));

await browser.close();
