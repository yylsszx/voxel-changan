/** tools/diag10.mjs —— 同步渲染确定性诊断：Lambert 全黑的灯光学成因 */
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
    const { renderer, camera, scene, sky, mats, world } = VC;
    const gl = renderer.getContext();
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    const log = [];

    const hex = (c) => c ? '#' + c.getHexString() : null;
    const lightState = {
      sun: { i: sky.sun.intensity, col: hex(sky.sun.color), pos: sky.sun.position.toArray(), visible: sky.sun.visible },
      target: sky.sunTarget.position.toArray(),
      hemi: { i: sky.hemi.intensity, sky: hex(sky.hemi.color), gnd: hex(sky.hemi.groundColor), visible: sky.hemi.visible },
      domeTop: hex(sky.skyUniforms.topColor.value),
      fog: { col: hex(scene.fog.color), near: scene.fog.near, far: scene.fog.far },
      camPos: camera.position.toArray().map(v => +v.toFixed(1)),
      matColor: hex(mats.opaque.color),
      alphaTest: mats.opaque.alphaTest,
    };
    log.push(['灯光状态', lightState]);

    const snap = (label) => {
      renderer.render(scene, camera);            // 同步直渲染
      const bands = [];
      for (const fy of [0.92, 0.55, 0.15]) {
        const px = new Uint8Array(4 * 10 * 2);
        gl.readPixels(((W - 10) / 2) | 0, ((H * fy) | 0) - 1, 10, 2, gl.RGBA, gl.UNSIGNED_BYTE, px);
        let r = 0, g = 0, b = 0, n = 0;
        for (let j = 0; j < px.length; j += 4) { r += px[j]; g += px[j + 1]; b += px[j + 2]; n++; }
        bands.push([(r / n) | 0, (g / n) | 0, (b / n) | 0]);
      }
      log.push([label, bands]);
    };

    snap('S0 直渲染正视');

    // 仰视排掉前景
    const oldPitch = VC.player.pitch;
    VC.player.pitch = -1.2;
    camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
    snap('S1 直渲染仰视(纯天空)');
    VC.player.pitch = oldPitch;
    camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);

    // 隐藏穹顶
    sky.dome.visible = false;
    VC.player.pitch = -1.2;
    camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
    snap('S2 仰视·隐藏穹顶(应为清屏黑)');
    sky.dome.visible = true;
    VC.player.pitch = oldPitch;
    camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);

    // 光照矩阵实验：仅保留半球光
    sky.sun.visible = false;
    snap('S3 关平行光(只剩半球迷必亮)');
    sky.sun.visible = true;

    // 材质重编译实验
    mats.opaque.needsUpdate = true;
    snap('S4 opaque needsUpdate 后');

    // 换 MeshBasicMaterial 探针（同步）
    const meshes = scene.children.filter(c => c.isMesh && c.material === mats.opaque);
    meshes.forEach(m => { m.userData.old = m.material; m.material = new THREE.MeshBasicMaterial({ color: 0x00ff44 }); });
    snap('S5 Basic 绿探针');
    meshes.forEach(m => m.material = m.userData.old);
    snap('S6 还原材质');

    // 俯视地面（Lambert 顶面）
    VC.player.pitch = -1.4;
    camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
    snap('S7 俯视地面');
    VC.player.pitch = oldPitch;
    camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);

    return log;
  })()`);
for (const [k, v] of out) console.log(k, JSON.stringify(v));
await browser.close();
