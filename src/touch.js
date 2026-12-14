/**
 * touch.js —— 触屏操控系统
 * 左半屏：落指即现浮动摇杆（推满疾行）
 * 右半屏：拖动环视；轻点放置、长按挖掘
 * 按钮簇：跃(跳/升) 降(飞降) 翔(飞行) 掘(持续挖) 砌(持续放) 采(采集)
 * 顶栏：☰ 菜单 · 材 图鉴 · 志 图志 · 舆 舆图 · ⛶ 全屏
 */

const $id = (i) => document.getElementById(i);

/** 探测是否以触屏为主输入（?touch=1 强制开启 · ?touch=0 强制关闭） */
export function detectTouchMode(qs) {
  const p = qs.get('touch');
  if (p !== null) return p === '1';
  try {
    if (matchMedia('(pointer: coarse)').matches) return true;
    if (!('ontouchstart' in window) && !(navigator.maxTouchPoints > 0)) return false;
    // 触控笔/触屏笔记本：仅当屏幕本身为小屏时才切换为触屏 UI
    return Math.min(screen.width, screen.height) < 1024;
  } catch { return false; }
}

const TAP_MS = 260;      // 轻点判定时长
const TAP_DIST = 16;     // 轻点判定位移（CSS px）
const HOLD_MS = 300;     // 长按挖掘激活
const HOLD_DIST = 12;    // 长按容许位移
const JOY_R = 56;        // 摇杆活动半径

export class TouchControls {
  constructor({ player, ui, sound, settings }) {
    this.player = player;
    this.ui = ui;
    this.sound = sound;
    this.settings = settings;
    this.on = false;
    this.joyId = -1;
    this.look = null;          // 当前环视手指 { id, x, y, t, moved, hold, timer }
    this._joyOX = 0; this._joyOY = 0;
    this._lastJumpTap = 0;
    this._els = null;
    this._bind();
    // 拦截 iOS Safari 双指缩放手势
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) {
      document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    }
  }

  els() {
    if (!this._els) {
      this._els = {
        root: $id('touch-layer'), joyBase: $id('joy-base'), joyThumb: $id('joy-thumb'),
        jump: $id('tb-jump'), down: $id('tb-down'), fly: $id('tb-fly'),
        break: $id('tb-break'), place: $id('tb-place'), pick: $id('tb-pick'),
        menu: $id('hb-menu'), inv: $id('hb-inv'), journal: $id('hb-journal'),
        map: $id('hb-map'), fs: $id('hb-fs'),
      };
    }
    return this._els;
  }

  /** 由主循环驱动：仅游玩状态显示触控层 */
  setEnabled(on) {
    on = !!on;
    if (on === this.on) return;
    this.on = on;
    this.els().root.hidden = !on;
    this.player.touch.active = on;
    if (!on) this._releaseAll();
  }

  _releaseAll() {
    const T = this.player.touch;
    T.f = 0; T.s = 0; T.jump = false; T.down = false; T.sprint = false;
    T.breaking = false; T.placing = false;
    this.joyId = -1;
    const e = this.els();
    e.joyBase.hidden = true;
    if (this.look) { clearTimeout(this.look.timer); this.look = null; }
  }

  haptic(ms = 8) { try { navigator.vibrate?.(ms); } catch { /* 无振动能力 */ } }

  _bind() {
    const root = this.els().root;
    root.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;      // 鼠标交给桌面指针锁定流程
      if (e.target.closest('button')) return;     // 按钮各自处理
      e.preventDefault();
      this.sound.ensure();
      if (e.clientX < innerWidth * 0.45) this._joyDown(e);
      else this._lookDown(e);
    });
    root.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.joyId) this._joyMove(e);
      else if (this.look && e.pointerId === this.look.id) this._lookMove(e);
    });
    const up = (e) => {
      if (e.pointerId === this.joyId) this._joyUp();
      else if (this.look && e.pointerId === this.look.id) this._lookUp(e);
    };
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', up);
    root.addEventListener('contextmenu', (e) => e.preventDefault());

    this._bindButtons();

    // 切后台自动小憩（移动端防误触兼省电）
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.on && this.ui.state === 'playing') this.ui.openModal('pause');
    });
  }

  // ───────── 浮动摇杆 ─────────
  _joyDown(e) {
    if (this.joyId !== -1) return;
    this.joyId = e.pointerId;
    try { this.els().root.setPointerCapture(e.pointerId); } catch { /* 合成指针 */ }
    const b = this.els().joyBase;
    this._joyOX = e.clientX; this._joyOY = e.clientY;
    b.style.left = (e.clientX - JOY_R - 8) + 'px';
    b.style.top = (e.clientY - JOY_R - 8) + 'px';
    b.hidden = false;
    this._joyMove(e);
  }

  _joyMove(e) {
    let dx = e.clientX - this._joyOX, dy = e.clientY - this._joyOY;
    const d = Math.hypot(dx, dy);
    if (d > JOY_R) { dx = dx / d * JOY_R; dy = dy / d * JOY_R; }
    const T = this.player.touch;
    T.f = -dy / JOY_R;                 // 上推前进
    T.s = dx / JOY_R;                  // 右推右移
    T.sprint = d >= JOY_R * 0.97;      // 推满疾行
    this.els().joyThumb.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  _joyUp() {
    this.joyId = -1;
    const T = this.player.touch;
    T.f = 0; T.s = 0; T.sprint = false;
    this.els().joyBase.hidden = true;
  }

  // ───────── 环视手势（拖动=环顾 · 轻点=放置 · 长按=挖掘） ─────────
  _lookDown(e) {
    if (this.look) return;             // 已有一指环视，忽略后续
    try { this.els().root.setPointerCapture(e.pointerId); } catch { /* 合成指针 */ }
    const g = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, hold: false, timer: 0 };
    g.timer = setTimeout(() => {
      if (!g.hold && g.moved < HOLD_DIST) {
        g.hold = true;
        this.player.touch.breaking = true;   // 长按持续挖掘
        this.haptic(14);
      }
    }, HOLD_MS);
    this.look = g;
  }

  _lookMove(e) {
    const g = this.look;
    if (!g || g.hold) return;          // 挖掘中锁定视角，防误甩
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    g.x = e.clientX; g.y = e.clientY;
    g.moved += Math.abs(dx) + Math.abs(dy);
    this.player.look(dx, dy, (this.settings.touchSens ?? 1) * 1.35);
  }

  _lookUp(e) {
    const g = this.look;
    if (!g) return;
    clearTimeout(g.timer);
    if (g.hold) {
      this.player.touch.breaking = false;
    } else if (g.moved < TAP_DIST && performance.now() - g.t < TAP_MS) {
      this.player.placeCd = 0;               // 轻点放置
      this.player.placeBlock();
      this.haptic(6);
    }
    this.look = null;
  }

  // ───────── 按钮 ─────────
  _press(el, down, up) {
    const onDown = (e) => {
      if (e.pointerType === 'mouse') return;
      e.preventDefault(); e.stopPropagation();
      try { el.setPointerCapture(e.pointerId); } catch { /* 合成指针 */ }
      el.classList.add('pressed');
      this.sound.ensure();
      down(e);
    };
    const onUp = () => { el.classList.remove('pressed'); up?.(); };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('lostpointercapture', onUp);
  }

  _bindButtons() {
    const E = this.els();
    const P = this.player, UI = this.ui, S = this.sound;

    this._press(E.break, () => { P.touch.breaking = true; P.breakCd = 0; }, () => { P.touch.breaking = false; });
    this._press(E.place, () => { P.touch.placing = true; P.placeCd = 0; }, () => { P.touch.placing = false; });

    this._press(E.jump, () => {
      const now = performance.now();
      if (now - this._lastJumpTap < 300) this.toggleFly();   // 双击跃键起飞，同桌面双空格
      this._lastJumpTap = now;
      P.touch.jump = true;
    }, () => { P.touch.jump = false; });

    this._press(E.down, () => { P.touch.down = true; }, () => { P.touch.down = false; });

    E.fly.addEventListener('click', () => this.toggleFly());
    E.pick.addEventListener('click', () => { P.pick(); S.ui(); this.haptic(6); });

    E.menu.addEventListener('click', () => { S.ui(); UI.openModal('pause'); });
    E.inv.addEventListener('click', () => { S.ui(); UI.openModal('inventory'); });
    E.journal.addEventListener('click', () => { S.ui(); UI.openModal('journal'); });
    E.map.addEventListener('click', () => { S.ui(); UI.toggleMinimap(); });

    this._bindFullscreen(E.fs);
  }

  _bindFullscreen(btn) {
    const de = document.documentElement;
    const req = de.requestFullscreen || de.webkitRequestFullscreen;
    if (!req || !document.fullscreenEnabled && !document.webkitFullscreenEnabled) return;
    btn.hidden = false;
    btn.addEventListener('click', () => {
      const doc = document;
      const cur = doc.fullscreenElement || doc.webkitFullscreenElement;
      if (cur) {
        (doc.exitFullscreen || doc.webkitExitFullscreen)?.call(doc);
      } else {
        const p = req.call(de);
        if (p?.then) {
          p.then(() => {
            // Android Chrome 全屏后建议横屏（失败静默）
            screen.orientation?.lock?.('landscape').catch(() => {});
          }).catch(() => {});
        }
      }
    });
  }

  toggleFly() {
    const P = this.player;
    P.fly = !P.fly;
    P.vel.y = 0;
    const E = this.els();
    E.down.hidden = !P.fly;
    E.fly.classList.toggle('on', P.fly);
    this.ui.toast(P.fly ? '御风而行 · 再按落地' : '已落地而行', 1500);
    this.haptic(14);
  }
}
