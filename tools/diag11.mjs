/** tools/diag11.mjs —— 着色器程序缓存中毒验证：loseContext 强制全量重编译 */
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

const shot = () => page.evaluate(`
  (() => {
    const { renderer, camera, scene } = VC;
    const gl = renderer.getContext();
    // 仰视纯天空读穹顶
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
    return [(r / n) | 0, (g / n) | 0, (b / n) | 0];
  })()`);

console.log('重编译前 穹顶:', JSON.stringify(await shot()));
console.log('程序数:', await page.evaluate('VC.renderer.info.programs.length'));
const diags = await page.evaluate(`VC.renderer.info.programs.filter(p => p.diagnostics).map(p => p.diagnostics.programAttributeError || p.diagnostics)`);
if (diags.length) console.log('诊断异常:', JSON.stringify(diags).slice(0, 500));

// ══ 关键实验：丢上下文 → 全部程序重编译 ══
await page.evaluate(`
  (() => {
    const gl = VC.renderer.getContext();
    const ext = gl.getExtension('WEBGL_lose_context');
    ext.loseContext();
    setTimeout(() => ext.restoreContext(), 400);
  })()`);
await page.waitForTimeout(4500);

console.log('重编译后 穹顶:', JSON.stringify(await shot()));
console.log('程序数:', await page.evaluate('VC.renderer.info.programs.length'));

// 俯视地面读 Lambert
const ground = await page.evaluate(`
  (() => {
    const { renderer, camera, scene } = VC;
    const gl = renderer.getContext();
    VC.player.pitch = -1.4;
    camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
    renderer.render(scene, camera);
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    const px = new Uint8Array(4 * 20 * 2);
    gl.readPixels(((W - 20) / 2) | 0, (H * 0.8) | 0, 20, 2, gl.RGBA, gl.UNSIGNED_BYTE, px);
    VC.player.pitch = 0;
    camera.rotation.set(0, 0, 0); camera.rotateY(VC.player.yaw); camera.rotateX(VC.player.pitch);
    let r = 0, g = 0, b = 0, n = 0;
    for (let j = 0; j < px.length; j += 4) { r += px[j]; g += px[j + 1]; b += px[j + 2]; n++; }
    return [(r / n) | 0, (g / n) | 0, (b / n) | 0];
  })()`);
console.log('重编译后 地面(Lambert):', JSON.stringify(ground));

await browser.close();
