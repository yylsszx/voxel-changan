/**
 * tools/test.mjs —— 《方块长安》自动化验收
 * 用法：
 *   node tools/test.mjs            # 功能检查（低画质，快速）
 *   node tools/test.mjs shots      # 附加精修截图（高画质，含 README 素材）
 */

import { chromium } from 'playwright';
import { mkdirSync } from 'fs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const SHOTS = 'screenshots';
mkdirSync(SHOTS, { recursive: true });
const hero = process.argv.includes('shots');
const errors = [];
let failures = [];
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? '  ✓' : '  ✗'} ${name}${extra ? ' — ' + extra : ''}`);
  if (!cond) failures.push(name);
};

const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-gpu-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));

console.log('── 启动与载入 ──');
await page.goto(`${BASE}/?debug=1&auto=1&fresh=1&quality=low&dist=5&t=8&pdb=1`, { waitUntil: 'domcontentloaded' });
try {
  await page.waitForFunction('window.__VCREADY === true', null, { timeout: 180000 });
  ok('世界载入完成', true);
} catch {
  ok('世界载入完成', false, '180 秒超时');
  console.log(JSON.stringify(await page.evaluate('window.VC ? VC.stats() : null')));
  await browser.close();
  process.exit(1);
}
await page.waitForTimeout(1200);
const st0 = await page.evaluate('VC.stats()');
ok('区块构建', st0.chunks > 80, `chunks=${st0.chunks} tris=${(st0.tris / 1000) | 0}k`);

// 画面像素统计（在页面内直读 GPU 缓冲）
const pxStats = () => page.evaluate(`
  (() => {
    const gl = VC.world ? null : null;
    const cv = document.getElementById('scene');
    const w = 320, h = 200;
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    const c2 = out.getContext('2d');
    c2.drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, w, h);
    const d = c2.getImageData(0, 0, w, h).data;
    let mean = 0, varr = 0, colored = 0, n = 0, bright = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i+1], b = d[i+2];
      const l = (r + g + b) / 3;
      mean += l; varr += l * l; n++;
      if (Math.max(r,g,b) - Math.min(r,g,b) > 28) colored++;
      if (l > 150) bright++;
    }
    mean /= n; varr = varr / n - mean * mean;
    return { mean: mean.toFixed(1), std: Math.sqrt(varr).toFixed(1), colored: (colored / n * 100).toFixed(1), bright: (bright / n * 100).toFixed(2) };
  })()`);
const day1 = await pxStats();
ok('日景渲染非空', +day1.std > 6 && +day1.mean > 25, JSON.stringify(day1));
await page.screenshot({ path: `${SHOTS}/test-spawn-day.png` });

console.log('── 昼夜与灯火 ──');
await page.evaluate('VC.setTime(21.5)');        // 亥时
await page.waitForTimeout(400);
const night1 = await pxStats();
ok('夜景已变暗', +night1.mean < +day1.mean * 0.62, `day=${day1.mean} night=${night1.mean}`);
// 平康坊灯笼
await page.evaluate('VC.teleport(88, 46, -10, 0, -0.04)');
await page.waitForTimeout(1200);
const nightLantern = await pxStats();
ok('夜有亮点（灯笼/月）', +nightLantern.bright > 0.008 || +nightLantern.colored > 3, JSON.stringify(nightLantern));
await page.screenshot({ path: `${SHOTS}/test-pingkang-night.png` });

console.log('── 挖掘 / 放置 / 持久化 ──');
await page.evaluate('VC.teleport(2, 42, 300, 0, 0)');
await page.waitForTimeout(600);
const probe = await page.evaluate(`(() => {
  let top = 44; while (VC.getBlock(2, top, 300) === 0) top--;
  return { top, id: VC.getBlock(2, top, 300) };
})()`);
ok('脚下方块可读', probe.id > 0, `y=${probe.top} id=${probe.id}`);
const placeId = await page.evaluate('(() => { VC.setBlock(3, 40, 300, 27); return VC.getBlock(3, 40, 300); })()');
ok('放置方块', placeId === 27, `id=${placeId}`);
const broken = await page.evaluate('(() => { VC.setBlock(3, 40, 300, 0); return VC.getBlock(3, 40, 300); })()');
ok('挖掘方块', broken === 0);
await page.evaluate('VC.setBlock(3, 40, 300, 27)');
await page.evaluate('VC.saveNow()');

// 刷新后编辑仍在（不带 fresh，保留存档）
await page.goto(`${BASE}/?debug=1&auto=1&quality=low&dist=5&t=8&pdb=1`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction('window.__VCREADY === true', null, { timeout: 180000 });
const persisted = await page.evaluate('VC.getBlock(3, 40, 300)');
ok('存档持久化', persisted === 27, `id=${persisted}`);

console.log('── 移动与物理 ──');
const p1 = await page.evaluate('VC.stats().pos');
await page.keyboard.down('KeyW');
await page.waitForTimeout(2200);
await page.keyboard.up('KeyW');
const p2 = await page.evaluate('VC.stats().pos');
ok('W 键向北行', p2.z < p1.z - 1.0, `${p1.z.toFixed(1)} → ${p2.z.toFixed(1)}`);
await page.keyboard.down('Space');
await page.waitForTimeout(220);
await page.keyboard.up('Space');
await page.waitForTimeout(400);
const p3 = await page.evaluate('VC.stats().pos');
ok('跳跃后落地', p3.y >= 39.5 && p3.y < 45, `y=${p3.y.toFixed(2)}`);

console.log('── 图志触发 ──');
await page.evaluate('VC.teleport(0, 42, 280, 0, 0)');
await page.waitForTimeout(9000);
const visited = await page.evaluate('VC.visited()');
ok('明德门入志', visited.includes('mingde'), JSON.stringify(visited));

console.log('── 地标采样 ──');
const POIS = [
  ['含元殿', 191, 62, -234, 0, -0.08, 10.5],
  ['大雁塔', 278, 47, 152, 0, 0.1, 8.5],
  ['西市', -177, 47, 51, Math.PI, -0.05, 9],
  ['曲江池', 254, 52, 234, Math.PI, -0.12, 7],
  ['太极宫', 0, 47, -190, 0, 0, 10],
  ['终南山', 30, 90, 430, Math.PI, -0.15, 6.5],
];
for (const [name, x, y, z, yaw, pitch, t] of POIS) {
  await page.evaluate(`VC.setTime(${t}); VC.teleport(${x}, ${y}, ${z}, ${yaw}, ${pitch})`);
  await page.waitForTimeout(hero ? 1400 : 700);
  const s = await pxStats();
  ok(`远眺${name}`, +s.std > 5, `mean=${s.mean} std=${s.std}`);
  if (hero) await page.screenshot({ path: `${SHOTS}/hero-${name}.png` });
}

if (hero) {
  console.log('── 精修截图 ──');
  const heroPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  heroPage.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  heroPage.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
  await heroPage.goto(`${BASE}/?debug=1&auto=1&quality=high&dist=6&t=8&pdb=1`, { waitUntil: 'domcontentloaded' });
  await heroPage.waitForFunction('window.__VCREADY === true', null, { timeout: 300000 });
  const SHOT_LIST = [
    ['cover', 0.5, 47, 340, 0, -0.03, 8.6],
    ['mingde-gate', 0.5, 44, 288, 0, -0.05, 10.2],
    ['zhuque-street', 0.5, 44, 40, 0, -0.04, 10.5],
    ['taiji-palace', 0, 46, -186, 0, 0.02, 11],
    ['hanyuan-dusk', 191, 61, -228, 0, -0.1, 18.3],
    ['taiye-night', 191, 55, -316, Math.PI, -0.08, 21.8],
    ['dayanta-night', 278, 46, 156, 0, 0.12, 20.8],
    ['xishi-night', -177, 46, 55, Math.PI * 0.5, -0.04, 21.2],
    ['qujiang-morning', 254, 52, 238, Math.PI, -0.1, 6.2],
  ];
  for (const [name, x, y, z, yaw, pitch, t] of SHOT_LIST) {
    await heroPage.evaluate(`VC.setTime(${t}); VC.teleport(${x}, ${y}, ${z}, ${yaw}, ${pitch})`);
    await heroPage.waitForTimeout(2200);
    await heroPage.screenshot({ path: `${SHOTS}/${name}.png` });
    console.log(`  📷 ${name}`);
  }
  await heroPage.close();
}

console.log('── 汇总 ──');
const fps = await page.evaluate('VC.stats().fps');
console.log(`  FPS(headless软渲染): ${fps} · chunks: ${st0.chunks}`);
if (errors.length) {
  console.log('  控制台错误:');
  const uniq = [...new Set(errors)];
  uniq.slice(0, 12).forEach((e) => console.log('   ·', e.slice(0, 200)));
}
ok('无控制台错误', errors.length === 0, `${errors.length} 条`);

await browser.close();
console.log(failures.length ? `\n✗ ${failures.length} 项未通过` : '\n✓ 全部通过');
process.exit(failures.length ? 1 : 0);
