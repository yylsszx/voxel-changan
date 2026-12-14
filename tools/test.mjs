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
  await page.waitForTimeout(hero ? 1400 : 1300);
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

console.log('── 触屏适配（移动端模拟） ──');
// 先记下桌面页帧率并关闭之，释放软渲染资源（多页并存会致后台页 rAF 节流）
const finalFps = await page.evaluate('VC.stats().fps');
await page.close();
{
  const touchCtx = await browser.newContext({
    viewport: { width: 844, height: 390 },        // 手机横屏（DPR 取 1 以免软渲染过慢）
    hasTouch: true, isMobile: true, deviceScaleFactor: 1,
  });
  const tp = await touchCtx.newPage();
  tp.on('console', (m) => { if (m.type() === 'error') errors.push('[触屏] ' + m.text()); });
  tp.on('pageerror', (e) => errors.push('[触屏] PAGEERROR: ' + e.message));
  await tp.goto(`${BASE}/?debug=1&auto=1&fresh=1&quality=low&dist=4&t=8&touch=1&pdb=1`, { waitUntil: 'domcontentloaded' });
  try {
    await tp.waitForFunction('window.__VCREADY === true', null, { timeout: 180000 });
    ok('触屏载入完成', true);
  } catch {
    ok('触屏载入完成', false, '180 秒超时');
    await touchCtx.close();
  }
  if (!failures.includes('触屏载入完成')) {
    await tp.waitForTimeout(700);

    // 1) 触控层与按钮
    const tui = await tp.evaluate(`(() => ({
      layer: !document.getElementById('touch-layer').hidden,
      body: document.body.classList.contains('touch'),
      btns: ['tb-jump','tb-break','tb-place','tb-fly','tb-pick','tb-down','hb-menu','hb-inv','hb-journal','hb-map']
        .every(id => document.getElementById(id) !== null),
      touchOnly: getComputedStyle(document.querySelector('.touch-only')).display,
      desktopHintHidden: getComputedStyle(document.getElementById('hint')).display === 'none',
    }))()`);
    ok('触控层自动启用', tui.layer && tui.body && tui.touchOnly !== 'none', JSON.stringify(tui));
    ok('触屏按钮齐全', tui.btns);
    ok('桌面键位提示已隐去', tui.desktopHintHidden);

    // 指针事件分发助手
    await tp.evaluate(`window.__d = (type, id, x, y, target) => {
      const el = document.getElementById(target || 'touch-layer');
      el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: true }));
    }`);

    // 2) 虚拟摇杆：先落稳再上推前进（双重断言：持杆速度 + 位移）
    await tp.evaluate(`VC.teleport(0.5, 40.01, 306.5, 0, 0);`);
    await tp.waitForTimeout(600);
    const posA = await tp.evaluate('VC.stats().pos');
    await tp.evaluate(`__d('pointerdown', 7, 169, 273); __d('pointermove', 7, 169, 223);`);
    const joyAxis = await tp.evaluate('VC.player.touch.f.toFixed(2)');
    await tp.waitForTimeout(1400);
    const joyVel = await tp.evaluate('+VC.player.vel.z.toFixed(1)');
    await tp.waitForTimeout(1600);
    const posB = await tp.evaluate(`__d('pointerup', 7, 169, 223); VC.stats().pos`);
    ok('摇杆轴向正确', +joyAxis > 0.8, `f=${joyAxis}`);
    ok('持杆产生前进速度', joyVel < -1, `vel.z=${joyVel}`);
    ok('摇杆推动前进', posB.z < posA.z - 1.0, `${posA.z.toFixed(1)} → ${posB.z.toFixed(1)}`);
    const joyRest = await tp.evaluate('VC.player.touch.f + "|" + document.getElementById("joy-base").hidden');
    ok('摇杆松手复位', joyRest === '0|true', joyRest);

    // 3) 轻点放置 + 长按挖掘（先落稳消除惯性，避免目标格漂移）
    await tp.evaluate(`VC.teleport(0.5, 40.01, 306.5, 0, 0); VC.player.vel = { x: 0, y: 0, z: 0 };`);
    await tp.waitForTimeout(900);
    await tp.evaluate(`VC.player.pitch = -0.72;`);
    await tp.waitForTimeout(900);
    const aim = await tp.evaluate('VC.target()');
    ok('准星可及地面', !!aim, JSON.stringify(aim));
    if (aim) {
      const cell = `${aim.px},${aim.py},${aim.pz}`;
      await tp.evaluate(`__d('pointerdown', 8, 506, 117); __d('pointerup', 8, 506, 117);`);   // 轻点
      const placedId = await tp.evaluate(`VC.getBlock(${cell})`);
      ok('轻点放置方块', placedId !== 0, `id=${placedId}`);

      await tp.evaluate(`__d('pointerdown', 9, 520, 136);`);                                   // 长按
      await tp.waitForTimeout(1100);
      const holding = await tp.evaluate('VC.player.touch.breaking');
      const brokeId = await tp.evaluate(`VC.getBlock(${cell})`);
      await tp.evaluate(`__d('pointerup', 9, 520, 136);`);
      ok('长按激活挖掘', holding === true && brokeId === 0, `holding=${holding} id=${brokeId}`);
      const afterUp = await tp.evaluate('VC.player.touch.breaking');
      ok('松手停止挖掘', afterUp === false);
    }

    // 4) 飞行：翔键起飞 → 降键显示 → 双击跃键落地
    await tp.evaluate(`document.getElementById('tb-fly').click();`);
    let flyState = await tp.evaluate(`({fly: VC.player.fly, down: !document.getElementById('tb-down').hidden})`);
    ok('翔键一键起飞', flyState.fly === true && flyState.down === true, JSON.stringify(flyState));
    await tp.evaluate(`__d('pointerdown', 11, 800, 330, 'tb-jump'); __d('pointerup', 11, 800, 330, 'tb-jump');`);
    await tp.evaluate(`__d('pointerdown', 12, 800, 330, 'tb-jump'); __d('pointerup', 12, 800, 330, 'tb-jump');`);
    flyState = await tp.evaluate('({fly: VC.player.fly, down: !document.getElementById(\'tb-down\').hidden})');
    ok('双击跃键落地', flyState.fly === false && flyState.down === false, JSON.stringify(flyState));

    // 5) 菜单：☰ 暂停 → 恢复
    await tp.evaluate(`document.getElementById('hb-menu').click();`);
    const paused = await tp.evaluate(`({state: VC.ui.state, shown: !document.getElementById('pause').hidden, sens: !!document.getElementById('set-tsens'), autojump: !!document.getElementById('set-autojump')})`);
    ok('触屏呼出菜单', paused.state === 'paused' && paused.shown);
    ok('菜单含触屏设置项', paused.sens && paused.autojump);
    await tp.evaluate(`document.getElementById('btn-resume').click();`);
    const resumed = await tp.evaluate('VC.ui.state');
    ok('触屏恢复游戏', resumed === 'playing');

    // 6) 图鉴：hb-inv 打开 → 点选物材回填快捷栏
    await tp.evaluate(`document.getElementById('hb-inv').click();`);
    const invOpen = await tp.evaluate(`!document.getElementById('inventory').hidden`);
    await tp.evaluate(`document.querySelector('#inv-grid .inv-item:nth-child(3)').click();`);
    const invSel = await tp.evaluate(`({state: VC.ui.state, cur: VC.ui.hotbar.current()})`);
    ok('触屏图鉴选取物材', invOpen && invSel.state === 'playing' && invSel.cur > 0, JSON.stringify(invSel));

    // 7) 舆图按钮
    await tp.evaluate(`document.getElementById('hb-map').click();`);
    const mapOn = await tp.evaluate(`!document.getElementById('minimap').hidden`);
    ok('触屏开关舆图', mapOn);

    await tp.screenshot({ path: `${SHOTS}/touch-test.png` });
    await touchCtx.close();
  }
}

console.log('── 汇总 ──');
console.log(`  FPS(headless软渲染): ${finalFps} · chunks: ${st0.chunks}`);
if (errors.length) {
  console.log('  控制台错误:');
  const uniq = [...new Set(errors)];
  uniq.slice(0, 12).forEach((e) => console.log('   ·', e.slice(0, 200)));
}
ok('无控制台错误', errors.length === 0, `${errors.length} 条`);

await browser.close();
console.log(failures.length ? `\n✗ ${failures.length} 项未通过` : '\n✓ 全部通过');
process.exit(failures.length ? 1 : 0);
