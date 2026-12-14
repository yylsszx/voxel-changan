/** tools/diag9.mjs —— gl.readPixels 直接读绘图缓冲 + 最小场景对照 */
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 200)));
page.on('console', (m) => console.log(`[${m.type()}]`, m.text().slice(0, 200)));

await page.goto(`${BASE}/?debug=1&auto=1&fresh=1&quality=low&dist=3&t=9&pdb=1`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction('window.__VCREADY === true', null, { timeout: 200000 });
await page.waitForTimeout(2000);

// ── 最小场景（同源页内新建渲染器）──
const r = await page.evaluate(`
  (() => {
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 48;
    document.body.appendChild(cv);
    const rend = new THREE.WebGLRenderer({ canvas: cv, antialias: false });
    rend.setSize(64, 48);
    const sc = new THREE.Scene();
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10);
    cam.position.z = 5;
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 1.8), new THREE.MeshBasicMaterial({ color: 0xff0055 }));
    sc.add(box);
    rend.render(sc, cam);
    const gl = rend.getContext();
    const px = new Uint8Array(4 * 8 * 8);
    gl.readPixels(28, 20, 8, 8, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const first = [px[0], px[1], px[2], px[3]];
    const c2 = document.createElement('canvas').getContext('2d');
    c2.canvas.width = 64; c2.canvas.height = 48;
    c2.drawImage(cv, 0, 0);
    const d = c2.getImageData(30, 22, 4, 4).data;
    cv.remove();
    return { glRead: first, read2d: [d[0], d[1], d[2], d[3]] };
  })()`);
console.log('最小场景(红盒):', JSON.stringify(r));

await page.waitForTimeout(1500);
const r2 = await page.evaluate(`
  (() => {
    const gl = VC.renderer.getContext();
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    const rows = [];
    for (const [fy, label] of [[0.9, '顶部天空区'], [0.5, '中部'], [0.1, '底部地面区']]) {
      const px = new Uint8Array(4 * 6 * 3);
      gl.readPixels((W/2-3)|0, (H*fy-1)|0, 6, 3, gl.RGBA, gl.UNSIGNED_BYTE, px);
      rows.push({ label, rgb: [px[0], px[1], px[2], px[3]] });
    }
    return rows;
  })()`);
console.log('游戏 gl.readPixels:', JSON.stringify(r2));

await browser.close();
