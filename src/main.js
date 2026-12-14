/**
 * main.js —— 《方块长安》启动与主循环
 * 渲染管线：Lambert 体素着色 + 顶点AO + PCF 软阴影 + UnrealBloom + ACES 色调映射 + FXAA
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

import { VIEW, QUALITY, PLAYER } from './config.js';
import { B, BLOCKS } from './blocks.js';
import { buildAtlas, buildWaterCanvas, AVG_COLOR } from './textures.js';
import { World } from './world.js';
import { Player } from './player.js';
import { Sky } from './sky.js';
import { UI } from './ui.js';
import { Sound } from './sound.js';
import { Particles } from './particles.js';
import { loadSave, readEdits, writeSave, clearSave } from './save.js';
import { detectTouchMode, TouchControls } from './touch.js';

const qs = new URLSearchParams(location.search);
const IS_TOUCH = detectTouchMode(qs);   // ?touch=1 强制 / ?touch=0 禁用 / 自动探测

// ═══════════ 0. 纹理先行（世界生成依赖平均色） ═══════════
const atlasCanvas = buildAtlas();
if (qs.get('fresh') === '1') clearSave();
const saveData = qs.get('fresh') === '1' ? null : loadSave();

// ═══════════ 1. 渲染器与场景 ═══════════
const canvas = document.getElementById('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, powerPreference: 'high-performance',
    preserveDrawingBuffer: qs.get('pdb') === '1',
  });
} catch (e) {
  const note = document.getElementById('compat-note');
  if (note) note.style.display = 'flex';
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, IS_TOUCH ? 1.5 : 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.info.autoReset = false;          // 统计整帧（含后处理）面数

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.08, 1200);
camera.rotation.order = 'YXZ';

// ═══════════ 2. 材质 ═══════════
const atlasTex = new THREE.CanvasTexture(atlasCanvas);
atlasTex.magFilter = THREE.NearestFilter;
atlasTex.minFilter = THREE.NearestMipmapLinearFilter;
atlasTex.generateMipmaps = true;
atlasTex.colorSpace = THREE.SRGBColorSpace;
atlasTex.anisotropy = 4;

const waterTex = new THREE.CanvasTexture(buildWaterCanvas());
waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;
waterTex.colorSpace = THREE.SRGBColorSpace;

const mats = {
  opaque: new THREE.MeshLambertMaterial({ map: atlasTex, vertexColors: true, alphaTest: 0.42 }),
  emissive: new THREE.MeshBasicMaterial({ map: atlasTex, vertexColors: true }),
  water: new THREE.MeshPhongMaterial({
    map: waterTex, color: 0xffffff, transparent: true, opacity: 0.74,
    shininess: 130, specular: 0x9db9c8, side: THREE.DoubleSide, depthWrite: false,
  }),
};

// ═══════════ 3. 世界与玩家 ═══════════
const edits = readEdits(saveData);
const world = new World(scene, mats, edits);

const settings = Object.assign({
  dist: VIEW.def, quality: 'high', timeSpeed: 1, fov: 75, volume: 0.6,
  touchSens: 1, autoJump: IS_TOUCH,
}, saveData?.settings || {});
if (qs.get('quality')) settings.quality = qs.get('quality');
if (qs.get('dist')) settings.dist = +qs.get('dist');
// 移动端默认均衡档：中阴影 + 6 区块视距（可在菜单中调高）
if (IS_TOUCH && !saveData?.settings) {
  settings.dist = Math.min(settings.dist, 6);
  settings.quality = 'mid';
}
world.viewDist = settings.dist;

const sound = new Sound();
sound.setVolume(settings.volume);
canvas.addEventListener('mousedown', () => sound.ensure(), { once: true });

// ═══════════ 4. 天空 ═══════════
const sky = new Sky(scene, renderer, QUALITY[settings.quality] || QUALITY.high);
if (saveData?.time != null) sky.time = saveData.time;
if (qs.get('t')) sky.time = +qs.get('t');
sky.timeSpeed = settings.timeSpeed;

// ═══════════ 5. 玩家 ═══════════
const particles = new Particles(scene);

const player = new Player(world, camera, {
  canvas,
  onBreak: (t) => {
    const bd = BLOCKS[t.id];
    const c = AVG_COLOR[bd.side] || [150, 150, 150];
    particles.burst(t.x, t.y, t.z, c);
    sound.break_();
    dirty = true;
  },
  onPlace: () => { sound.place(); dirty = true; },
  onPick: () => { sound.ui(); dirty = true; },
  onStep: (kind) => { if (kind === 'step') sound.step(); else sound.jump(); },
});
player.autoJump = !!settings.autoJump;

if (saveData?.pos) {
  player.pos = { ...saveData.pos };
  player.yaw = saveData.yaw || 0;
  player.pitch = saveData.pitch || 0;
} else {
  const sx = qs.get('x'), sz = qs.get('z');
  player.teleport(sx ? +sx : 0.5, 42, sz ? +sz : 306.5, 0, 0);
}

// 指向框
const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002));
const hl = new THREE.LineSegments(hlGeo, new THREE.LineBasicMaterial({ color: 0x0a0a0a, transparent: true, opacity: 0.55 }));
hl.visible = false;
scene.add(hl);

// ═══════════ 6. UI ═══════════
let dirty = false;
const ui = new UI({
  world, player, sky, sound, settings, saveData, isTouch: IS_TOUCH,
  onNewGame: () => {
    if (saveData && !confirm('已有营造存档，重新开始将覆盖之。确定？')) return;
    clearSave();
    sessionStorage.setItem('vc-autostart', '1');
    location.reload();
  },
  onContinue: () => startGame(saveData ? saveData.pos : null),
  onQuitToTitle: () => location.reload(),
  onReset: () => { clearSave(); location.reload(); },
  saveGame: (silent) => {
    dirty = false;
    const ok = writeSave({
      edits, pos: player.pos, yaw: player.yaw, pitch: player.pitch, time: sky.time,
      visited: ui.visited, hotbar: ui.hotbar.slots, settings,
    });
    if (!silent) ui.toast(ok ? '营造已保存' : '保存失败');
    else if (ok) ui.toast('已自动保存', 1200);
  },
  applySettings: applySettings,
});
player.hotbar = ui.hotbar;   // 玩家交互（放置/采集）需要快捷栏引用（UI 先于本行创建完毕）
function applySettings() {
  world.viewDist = settings.dist;
  sky.timeSpeed = settings.timeSpeed;
  camera.fov = settings.fov;
  camera.updateProjectionMatrix();
  sound.setVolume(settings.volume);
  player.autoJump = !!settings.autoJump;
  const q = QUALITY[settings.quality] || QUALITY.high;
  sky.setQuality(q);
  renderer.shadowMap.enabled = q.shadows;
  bloomPass.enabled = q.bloom && composerOn;
  // 材质阴影标记
  for (const c of world.chunks.values()) if (c.meshes) for (const m of c.meshes) { if (m.material === mats.opaque) m.castShadow = q.shadows; }
  dirty = true;
}

// ═══════════ 7. 触屏操控 ═══════════
const touch = new TouchControls({ player, ui, sound, settings });

// ═══════════ 8. 后处理 ═══════════
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.42, 0.6, 0.85);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());
const fxaa = new ShaderPass(FXAAShader);
composer.addPass(fxaa);
let composerOn = true;
function setFxaa() {
  const pr = renderer.getPixelRatio();
  fxaa.material.uniforms['resolution'].value.set(1 / (innerWidth * pr), 1 / (innerHeight * pr));
}
setFxaa();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  setFxaa();
});

// ═══════════ 8. 流程 ═══════════
const SPAWN = { x: saveData?.pos?.x ?? 0.5, z: saveData?.pos?.z ?? 306.5 };
let loading = false;

function startGame() {
  ui.beginLoading();
  loading = true;
}

ui.show('title');
if (qs.get('auto') === '1' || sessionStorage.getItem('vc-autostart')) {
  sessionStorage.removeItem('vc-autostart');
  startGame();
}

// ═══════════ 9. 主循环 ═══════════
const clock = { last: performance.now() };
let autosaveT = 12;
let ready = false;
window.__VCREADY = false;

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  let dt = (now - clock.last) / 1000;
  clock.last = now;
  if (dt > 0.05) dt = 0.05;

  if (loading) {
    const st = world.preloadStep(SPAWN.x, SPAWN.z, Math.min(6, settings.dist));
    const p = st.progress;
    ui.setLoading(p * 0.96, p < 0.3 ? '夯土筑墙' : p < 0.55 ? '营构宫室' : p < 0.8 ? '植槐引渠' : '点灯挂彩');
    if (st.done) {
      ui.setLoading(1, '入城');
      loading = false;
      ui.enterGame();
      // 依存档时间校正夜色曝光
      applySettings();
    }
  }

  const playing = ui.state === 'playing' || ui.state === 'paused' || ui.state === 'inventory' || ui.state === 'journal';

  // 触控层仅在【触屏模式】的游玩状态显示（桌面页不渲染，避免遮挡鼠标与无谓合成开销）
  touch.setEnabled(IS_TOUCH && !loading && ui.state === 'playing');

  if (playing && !loading) {
    if (ui.state === 'playing') player.update(dt);
    world.update(player.pos.x, player.pos.z, 6);

    const viewFar = settings.dist * 16;
    const info = sky.update(dt * (ui.state === 'playing' ? 1 : 0), player.pos, viewFar * 0.5, viewFar * 1.02,
      (night, exposure) => {
        renderer.toneMappingExposure = exposure;
        mats.emissive.color.setScalar(0.5 + night * 0.5);
        bloomPass.strength = 0.35 + night * 0.5;
        sound.ambient(dt, night);
      });

    // 指向框
    const t = player.target;
    hl.visible = !!t && ui.state === 'playing';
    if (t) hl.position.set(t.x + 0.5, t.y + 0.5, t.z + 0.5);

    particles.update(dt);

    // 水波滚动
    waterTex.offset.y = (waterTex.offset.y + dt * 0.02) % 1;
    waterTex.offset.x = (waterTex.offset.x + dt * 0.008) % 1;

    ui.tick(dt, { time: sky.time, chunks: world.chunks.size, tris: renderer.info.render.triangles });

    // 自动保存
    autosaveT -= dt;
    if (autosaveT <= 0) {
      autosaveT = 15;
      if (dirty) ui.ctx.saveGame(true);
    }
  } else if (!loading) {
    // 标题界面缓慢摆镜（背景即真实世界）
    sky.update(dt * 0.25, player.pos, 160, 320, () => {});
  }

  renderer.info.reset();
  if (window.__NOFX) {
    renderer.render(scene, camera);       // 诊断用：绕过后处理链
  } else {
    composer.render();
  }

  if (!ready && !loading) {
    ready = true;
    window.__VCREADY = true;
  }
}
requestAnimationFrame(frame);

addEventListener('beforeunload', () => {
  if (dirty && ui.state !== 'title') writeSave({
    edits, pos: player.pos, yaw: player.yaw, pitch: player.pitch, time: sky.time,
    visited: ui.visited, hotbar: ui.hotbar.slots, settings,
  });
});

// ═══════════ 10. 调试与测试接口（?debug=1） ═══════════
if (qs.get('debug') === '1') {
  window.THREE = THREE;   // 供自动化探针使用
  window.VC = {
    world, player, sky, ui, mats, renderer, camera, scene, touch,
    teleport(x, y, z, yaw, pitch) { player.teleport(x, y, z, yaw ?? 0, pitch ?? 0); },
    setTime(t) { sky.time = t; },
    getBlock: (x, y, z) => world.getBlock(x, y, z),
    setBlock: (x, y, z, id) => world.setBlock(x, y, z, id),
    target: () => player.target,
    stats() {
      return {
        fps: ui.fps, chunks: world.chunks.size,
        tris: renderer.info.render.triangles, calls: renderer.info.render.calls,
        pos: { ...player.pos }, time: sky.time, ready: window.__VCREADY,
      };
    },
    saveNow() { ui.ctx.saveGame(false); },
    visited() { return [...ui.visited]; },
  };
}
