/**
 * ui.js —— 界面系统
 * 标题 · 加载 · 快捷栏 · 物品图鉴 · 长安图志 · 小地图 · 暂停设置
 */

import { B, BLOCKS, INV_ORDER, DEFAULT_HOTBAR } from './blocks.js';
import { POIS } from './pois.js';
import { TEX_INDEX, AVG_COLOR, atlasDataURL } from './textures.js';
import { shichenOf } from './config.js';
import { isPlaceable } from './blocks.js';

const $ = (id) => document.getElementById(id);

/** 快捷栏 */
export class Hotbar {
  constructor(onChange) {
    this.slots = [...DEFAULT_HOTBAR];
    this.selected = 0;
    this.onChange = onChange;
    this.el = $('hotbar');
    this.nameEl = null;
    this.render();
  }
  current() { return this.slots[this.selected]; }
  set(i, id) {
    if (!isPlaceable(id)) return;
    this.slots[i] = id;
    this.render();
    this.onChange?.(i, id);
  }
  select(i) { this.selected = ((i % 9) + 9) % 9; this.render(); }
  scroll(d) { this.select(this.selected + d); }
  render() {
    this.el.innerHTML = '';
    this.slots.forEach((id, i) => {
      const d = document.createElement('div');
      d.className = 'slot' + (i === this.selected ? ' active' : '');
      if (id) {
        const bd = BLOCKS[id];
        const t = TEX_INDEX[bd.side];
        d.style.backgroundImage = `url(${atlasDataURL()})`;
        d.style.backgroundPosition = `-${(t % 16) * 48}px -${(t >> 4) * 48}px`;
        d.style.backgroundSize = '768px 768px';
        d.title = bd.name;
      }
      d.innerHTML = `<span class="slot-num">${i + 1}</span>`;
      d.onclick = () => { this.select(i); };
      this.el.appendChild(d);
    });
  }
  flashName() {
    const id = this.slots[this.selected];
    if (!id) return;
    if (!this.nameEl) {
      this.nameEl = document.createElement('div');
      this.nameEl.id = 'held-name';
      $('hud').appendChild(this.nameEl);
    }
    this.nameEl.textContent = BLOCKS[id].name;
    this.nameEl.style.opacity = 1;
    clearTimeout(this._t);
    this._t = setTimeout(() => { this.nameEl.style.opacity = 0; }, 1100);
  }
}

export class UI {
  constructor(ctx) {
    this.ctx = ctx;                     // { world, player, sky, sound, settings, save, particles }
    this.state = 'title';
    this.isTouch = !!ctx.isTouch;
    if (this.isTouch) document.body.classList.add('touch');
    this.visited = new Set(ctx.saveData?.visited || []);
    this.expectUnlock = false;
    this.hudHidden = false;
    this.minimapOn = false;
    this.debugOn = false;
    this.lastPoi = null;
    this.fps = 0; this._frames = 0; this._fpsT = performance.now();
    this._poiCd = 0;

    this.hotbar = new Hotbar(() => this.hotbar.flashName());
    if (ctx.saveData?.hotbar) ctx.saveData.hotbar.forEach((id, i) => { if (id) this.hotbar.slots[i] = id; });
    this.hotbar.render();

    this._wire();
    this._buildInventory();
    this._buildJournal();

    // 存档提示
    this.toastEl = document.createElement('div');
    this.toastEl.id = 'save-toast';
    document.body.appendChild(this.toastEl);
  }

  // ───────── 基础 ─────────
  show(id) { const e = $(id); if (e) e.hidden = false; }
  hide(id) { const e = $(id); if (e) e.hidden = true; }
  toast(text, ms = 1800) {
    this.toastEl.textContent = text;
    this.toastEl.style.opacity = 1;
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => { this.toastEl.style.opacity = 0; }, ms);
  }

  lockPointer() {
    if (this.isTouch) return;            // 触屏无指针锁定，由 TouchControls 接管
    const c = $('scene');
    this.expectUnlock = false;
    try {
      const p = c.requestPointerLock?.();
      if (p && p.catch) p.catch(() => { });   // 自动启动等无手势场景会被拒绝，静默即可
    } catch { /* 浏览器不支持 */ }
  }

  // ───────── 标题与加载 ─────────
  enterTitle() {
    this.state = 'title';
    this.show('title'); this.hide('hud'); this.hide('loading');
    document.exitPointerLock?.();
  }

  beginLoading() {
    this.hide('title'); this.show('loading');
    this.state = 'loading';
    const tips = [
      '长安外郭东西九里一百七十五步，南北一十五里一百七十五步',
      '皇城之内，百司衙署拱卫宫城',
      '大明宫据龙首原，含元殿元日大朝会',
      '东市贵，西市富——胡商驼队自西市启程西行',
      '朱雀大街宽百五十步，槐影婆娑，故称"槐衙"',
      '平康坊入夜灯火如昼，崇仁坊昼夜喧呼',
      '雁塔题名，为士子毕生之荣',
      '曲江流饮，杏园探花，芙蓉园中千树花',
      '八水绕长安：渭、泾、灞、浐、沣、滈、涝、潏',
    ];
    $('load-tip').textContent = tips[Math.floor(Math.random() * tips.length)];
  }

  setLoading(p, stage) {
    $('load-bar').style.width = Math.round(p * 100) + '%';
    $('load-stage').textContent = stage;
  }

  enterGame() {
    this.hide('loading'); this.show('hud');
    this.state = 'playing';
    if (this.isTouch) {
      // 首次触屏提示 / 横屏建议
      let hinted = false;
      try { hinted = !!localStorage.getItem('vc-touch-hint'); } catch { }
      if (!hinted) {
        try { localStorage.setItem('vc-touch-hint', '1'); } catch { }
        this.toast('左侧滑动移动 · 右侧拖动环视 · 长按挖掘 · 轻点放置', 5200);
      } else if (matchMedia('(orientation: portrait)').matches) {
        this.toast('建议横屏游览长安', 3000);
      }
    } else {
      this.lockPointer();
    }
    // 若无法锁定（如触屏），仍可运行
  }

  toggleMinimap() {
    this.minimapOn = !this.minimapOn;
    $('minimap').hidden = !this.minimapOn;
  }

  // ───────── 模态开关 ─────────
  openModal(id) {
    if (this.state !== 'playing') return;
    this.state = id === 'pause' ? 'paused' : id;
    this.expectUnlock = true;
    document.exitPointerLock?.();
    this.show(id);
    if (id === 'inventory') this._buildInventory();
    if (id === 'journal') this._buildJournal();
  }

  closeModal(id) {
    this.hide(id);
    this.state = 'playing';
    this.lockPointer();
  }

  // ───────── 输入 ─────────
  _wire() {
    $('btn-start').onclick = () => { this.ctx.sound.ensure(); this.ctx.sound.ui(); this.ctx.onNewGame(); };
    const cont = $('btn-continue');
    if (this.ctx.saveData) { cont.hidden = false; cont.onclick = () => { this.ctx.sound.ensure(); this.ctx.sound.ui(); this.ctx.onContinue(); }; }
    $('btn-help').onclick = () => { this.show('help'); this.ctx.sound.ui(); };
    $('btn-about').onclick = () => { this.show('about'); this.ctx.sound.ui(); };
    $('btn-pause-help').onclick = () => { this.show('help'); };
    for (const b of document.querySelectorAll('.modal-close')) {
      b.onclick = () => {
        const id = b.dataset.close;
        this.hide(id);
        if (id === 'help' || id === 'about') {
          if (this.state === 'paused') { /* 停留暂停 */ }
          else if (this.state === 'help' || this.state === 'about') { this.state = 'playing'; this.lockPointer(); }
        } else if (this.state === id) { this.closeModal(id); }
      };
    }

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') return;                      // 由 pointerlock 处理
      if (this.state !== 'playing' && this.state !== 'paused') {
        if (e.code === 'KeyE' || e.code === 'KeyJ') {
          // 标题界面忽略
        }
        return;
      }
      switch (e.code) {
        case 'KeyE':
          if (this.state === 'inventory') this.closeModal('inventory');
          else this.openModal('inventory');
          break;
        case 'KeyJ':
          if (this.state === 'journal') this.closeModal('journal');
          else this.openModal('journal');
          break;
        case 'KeyM': {
          this.toggleMinimap();
          break;
        }
        case 'F1': e.preventDefault(); this.hudHidden = !this.hudHidden; $('hud').style.visibility = this.hudHidden ? 'hidden' : 'visible'; break;
        case 'F3': e.preventDefault(); this.debugOn = !this.debugOn; $('debug').hidden = !this.debugOn; break;
        case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4': case 'Digit5':
        case 'Digit6': case 'Digit7': case 'Digit8': case 'Digit9':
          this.hotbar.select(+e.code.slice(5) - 1);
          this.hotbar.flashName();
          break;
      }
    });

    // 失锁 → 暂停
    document.addEventListener('pointerlockchange', () => {
      if (this.isTouch) return;                       // 触屏无锁定，不触发自动暂停
      const locked = document.pointerLockElement === $('scene');
      if (!locked && this.state === 'playing' && !this.expectUnlock) {
        this.state = 'paused';
        this.show('pause');
      }
      this.expectUnlock = false;
    });

    // 暂停时点画面继续（触屏时弹窗覆盖画面，此项仅桌面生效）
    $('scene').addEventListener('mousedown', () => {
      if (this.isTouch) return;
      if (this.state === 'paused') { this.hide('pause'); this.state = 'playing'; this.lockPointer(); }
    });

    $('btn-resume').onclick = () => { this.hide('pause'); this.state = 'playing'; this.lockPointer(); this.ctx.sound.ui(); };
    $('btn-save-quit').onclick = () => { this.ctx.saveGame(); this.toast('已保存'); this.ctx.onQuitToTitle(); };
    $('btn-reset').onclick = () => {
      if (!confirm('将焚毁现有营造，长安城恢复初成之貌。确定？')) return;
      this.ctx.onReset();
    };

    // ── 设置 ──
    const S = this.ctx.settings;
    const dist = $('set-dist');
    dist.min = 4; dist.max = 12; dist.value = S.dist;
    $('set-dist-val').textContent = S.dist;
    dist.oninput = () => { S.dist = +dist.value; $('set-dist-val').textContent = dist.value; this.ctx.applySettings(); };
    $('set-quality').value = S.quality;
    $('set-quality').onchange = () => { S.quality = $('set-quality').value; this.ctx.applySettings(); };
    $('set-timespeed').value = String(S.timeSpeed);
    $('set-timespeed').onchange = () => { S.timeSpeed = +$('set-timespeed').value; this.ctx.applySettings(); };
    const tm = $('set-time');
    tm.value = this.ctx.sky ? this.ctx.sky.time : 8;
    tm.oninput = () => { if (this.ctx.sky) this.ctx.sky.time = +tm.value; };
    const fov = $('set-fov');
    fov.value = S.fov; $('set-fov-val').textContent = S.fov;
    fov.oninput = () => { S.fov = +fov.value; $('set-fov-val').textContent = fov.value; this.ctx.applySettings(); };
    const vol = $('set-vol');
    vol.value = Math.round(S.volume * 100); $('set-vol-val').textContent = vol.value;
    vol.oninput = () => { S.volume = +vol.value / 100; $('set-vol-val').textContent = vol.value; this.ctx.applySettings(); };

    // ── 触屏设置（仅触屏模式显示） ──
    const tsens = $('set-tsens');
    if (tsens) {
      tsens.value = S.touchSens ?? 1;
      $('set-tsens-val').textContent = (+tsens.value).toFixed(1);
      tsens.oninput = () => {
        S.touchSens = +tsens.value;
        $('set-tsens-val').textContent = (+tsens.value).toFixed(1);
      };
    }
    const aj = $('set-autojump');
    if (aj) {
      aj.checked = !!S.autoJump;
      aj.onchange = () => { S.autoJump = aj.checked; this.ctx.applySettings(); };
    }
  }

  // ───────── 物品图鉴 ─────────
  _buildInventory() {
    const grid = $('inv-grid');
    grid.innerHTML = '';
    const url = atlasDataURL();
    for (const id of INV_ORDER) {
      const bd = BLOCKS[id];
      const item = document.createElement('div');
      item.className = 'inv-item';
      const icon = document.createElement('div');
      icon.className = 'inv-icon';
      const t = TEX_INDEX[bd.side];
      icon.style.backgroundImage = `url(${url})`;
      icon.style.backgroundPosition = `-${(t % 16) * 52}px -${(t >> 4) * 52}px`;
      icon.style.backgroundSize = '832px 832px';
      const name = document.createElement('div');
      name.className = 'inv-name';
      name.textContent = bd.name;
      item.title = bd.name;
      item.onclick = () => {
        this.hotbar.set(this.hotbar.selected, id);
        this.hotbar.flashName();
        this.ctx.sound.ui();
        this.closeModal('inventory');
      };
      item.appendChild(icon); item.appendChild(name);
      grid.appendChild(item);
    }
  }

  // ───────── 长安图志 ─────────
  _buildJournal() {
    const list = $('journal-list');
    list.innerHTML = '';
    let n = 0;
    for (const p of POIS) {
      const visited = this.visited.has(p.id);
      if (visited) n++;
      const e = document.createElement('div');
      e.className = 'j-entry' + (visited ? ' visited' : '');
      e.innerHTML = `
        <div class="j-seal">${visited ? p.name[0] : '？'}</div>
        <div>
          <h4>${visited ? p.name : '未至之地'}</h4>
          <div class="j-sub">${visited ? p.sub : '尚待探寻'}</div>
          ${visited ? `<div class="j-text">${p.text}</div>${p.poem ? `<div class="j-poem">${p.poem}</div>` : ''}` : `<div class="j-text j-unknown">亲临其地，方可录入图志。</div>`}
        </div>`;
      list.appendChild(e);
    }
    $('journal-progress').textContent = `已探访 ${n} / ${POIS.length} 处`;
  }

  // ───────── 每帧 ─────────
  tick(dt, info) {
    this._frames++;
    const now = performance.now();
    if (now - this._fpsT >= 500) {
      this.fps = Math.round(this._frames * 1000 / (now - this._fpsT));
      this._frames = 0; this._fpsT = now;
    }

    if (this.state !== 'playing' && this.state !== 'inventory' && this.state !== 'journal' && this.state !== 'paused') return;

    const p = this.ctx.player.pos;
    this._poiCd -= dt;
    if (this._poiCd <= 0) {
      this._poiCd = 0.5;
      for (const poi of POIS) {
        if (this.visited.has(poi.id)) continue;
        const d2 = (p.x - poi.x) ** 2 + (p.z - poi.z) ** 2;
        if (d2 < poi.r * poi.r) {
          this.visited.add(poi.id);
          this.ctx.sound.chime();
          const t = $('poi-toast');
          t.querySelector('.poi-name').textContent = `【${poi.name}】`;
          t.querySelector('.poi-sub').textContent = poi.sub;
          t.hidden = false;
          clearTimeout(this._poiT);
          this._poiT = setTimeout(() => { t.hidden = true; }, 4600);
          this.ctx.saveGame(true);
        }
      }
    }

    if (this.debugOn) {
      $('debug').textContent =
        `FPS ${this.fps}\n` +
        `坐标 ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}\n` +
        `时辰 ${shichenOf(info.time)} (${info.time.toFixed(1)}时)\n` +
        `区块 ${info.chunks} · 面数 ${(info.tris / 1000).toFixed(0)}k\n` +
        `飞行 ${this.ctx.player.fly ? '是' : '否'} · ${this.ctx.settings.quality === 'high' ? '高画质' : this.ctx.settings.quality === 'mid' ? '中画质' : '低画质'}`;
    }

    if (this.minimapOn) this._drawMinimap();
  }

  _drawMinimap() {
    const cv = $('minimap');
    const ctx2 = cv.getContext('2d');
    const W = cv.width;
    const scale = 1.4;                     // 每格像素
    const p = this.ctx.player.pos;
    ctx2.fillStyle = '#0b0d0c';
    ctx2.fillRect(0, 0, W, W);
    const half = W / 2;
    for (let py = 0; py < W; py++) {
      const wz = Math.round(p.z + (py - half) / scale);
      for (let px2 = 0; px2 < W; px2++) {
        const wx = Math.round(p.x + (px2 - half) / scale);
        const c = this.ctx.world.topColor(wx, wz);
        if (!c) continue;
        ctx2.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
        ctx2.fillRect(px2, py, 1, 1);
      }
    }
    // 胜迹金点
    for (const poi of POIS) {
      const dx = (poi.x - p.x) * scale + half, dz = (poi.z - p.z) * scale + half;
      if (dx < 2 || dz < 2 || dx > W - 2 || dz > W - 2) continue;
      ctx2.fillStyle = this.visited.has(poi.id) ? '#d4af37' : '#7a6a3a';
      ctx2.fillRect(dx - 1.5, dz - 1.5, 3, 3);
    }
    // 玩家箭头（朝向）
    ctx2.save();
    ctx2.translate(half, half);
    ctx2.rotate(-this.ctx.player.yaw);
    ctx2.fillStyle = '#f2f0e2';
    ctx2.beginPath();
    ctx2.moveTo(0, -5); ctx2.lineTo(4, 4); ctx2.lineTo(-4, 4);
    ctx2.closePath(); ctx2.fill();
    ctx2.restore();
    ctx2.fillStyle = '#d4af37';
    ctx2.font = '10px sans-serif';
    ctx2.fillText('北', W / 2 - 5, 11);
  }
}
