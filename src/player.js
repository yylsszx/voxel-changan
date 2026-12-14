/**
 * player.js —— 玩家 · 输入 · 物理 · 交互
 * 第一人称 · AABB 碰撞 · 创造飞行 · DDA 拾取
 */

import { PLAYER, REACH } from './config.js';
import { B, BLOCKS, isSolid } from './blocks.js';

export class Player {
  constructor(world, camera, opts) {
    this.world = world;
    this.camera = camera;
    this.pos = { x: 0.5, y: 41, z: 270.5 };       // 足底位置
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0; this.pitch = 0;                 // yaw=0 面北(-z)
    this.fly = false;
    this.grounded = false;
    this.keys = new Set();
    this.mouse = new Set();
    this.enabled = false;                          // 是否接管输入（指针锁定）
    // 触屏输入状态（由 TouchControls 驱动）
    this.touch = {
      active: false,     // 触屏会话中接管输入
      f: 0, s: 0,        // 摇杆轴：f 前进(+) s 右移(+)
      jump: false, down: false, sprint: false,
      breaking: false, placing: false,
    };
    this.autoJump = false;                          // 触屏自动跳（遇台阶翻越）
    this._hitWall = false;
    this._ajCd = 0;
    this.lastSpace = -1;
    this.target = null;                            // 射线目标
    this.breakCd = 0; this.placeCd = 0;
    this.onBreak = opts.onBreak; this.onPlace = opts.onPlace; this.onPick = opts.onPick;
    this.hotbar = opts.hotbar;
    this.stepTimer = 0;
    this.onStep = opts.onStep;
    this._bindEvents(opts.canvas);
  }

  _bindEvents(canvas) {
    const KEYS = this.keys;
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      KEYS.add(e.code);
      if (e.code === 'Space') {
        const now = performance.now();
        if (now - this.lastSpace < 280) { this.fly = !this.fly; this.vel.y = 0; }
        this.lastSpace = now;
      }
    });
    window.addEventListener('keyup', (e) => KEYS.delete(e.code));
    window.addEventListener('blur', () => KEYS.clear());

    document.addEventListener('pointerlockchange', () => {
      this.enabled = document.pointerLockElement === canvas;
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      this.look(e.movementX, e.movementY);
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled) {
        try { const p = canvas.requestPointerLock?.(); if (p && p.catch) p.catch(() => { }); } catch { }
        return;
      }
      this.mouse.add('Mouse' + e.button);
      if (e.button === 0) this.breakCd = 0;
      if (e.button === 2) this.placeCd = 0;
      if (e.button === 1) { e.preventDefault(); this.pick(); }
    });
    window.addEventListener('mouseup', (e) => this.mouse.delete('Mouse' + e.button));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      this.hotbar?.scroll(e.deltaY > 0 ? 1 : -1);
    }, { passive: true });
  }

  /** 视角转动（鼠标 movement / 触屏拖动共用） */
  look(dx, dy, sens = 1) {
    const S = 0.0023 * sens;
    this.yaw -= dx * S;
    this.pitch = Math.max(-Math.PI / 2 + 0.02, Math.min(Math.PI / 2 - 0.02, this.pitch - dy * S));
  }

  dir() {
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    return { x: -sy * cp, y: sp, z: -cy * cp };
  }

  eye() { return { x: this.pos.x, y: this.pos.y + PLAYER.eye, z: this.pos.z }; }

  solidAt(x, y, z) { return isSolid(this.world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z))); }

  /** AABB 与体素碰撞，按轴分离解算 */
  _move(dt) {
    const p = this.pos, v = this.vel;
    const W = PLAYER.width / 2, H = PLAYER.height;
    const eps = 0.001;

    const collide = (axis, d) => {
      // 先移动，再回推
      p[axis] += d;
      const x0 = Math.floor(p.x - W), x1 = Math.floor(p.x + W);
      const y0 = Math.floor(p.y), y1 = Math.floor(p.y + H - eps);
      const z0 = Math.floor(p.z - W), z1 = Math.floor(p.z + W);
      for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        if (!isSolid(this.world.getBlock(x, y, z))) continue;
        if (axis === 'x') { p.x = d > 0 ? x - W - eps : x + 1 + W + eps; v.x = 0; this._hitWall = true; }
        else if (axis === 'z') { p.z = d > 0 ? z - W - eps : z + 1 + W + eps; v.z = 0; this._hitWall = true; }
        else { p.y = d > 0 ? y - H - eps : y + 1 + eps; if (d < 0) this.grounded = true; v.y = 0; }
        return;
      }
    };

    this.grounded = false;
    this._hitWall = false;
    collide('y', v.y * dt);
    collide('x', v.x * dt);
    collide('z', v.z * dt);
  }

  update(dt) {
    // 区块未就绪时冻结物理，防止坠入虚空
    if (!this.world.isLoaded(this.pos.x, this.pos.z)) {
      const cam0 = this.camera;
      cam0.position.set(this.pos.x, this.pos.y + PLAYER.eye, this.pos.z);
      return;
    }
    const K = this.keys;
    const T = this.touch;
    const clamp1 = (v) => Math.max(-1, Math.min(1, v));
    const f = clamp1((K.has('KeyW') ? 1 : 0) - (K.has('KeyS') ? 1 : 0) + T.f);
    const s = clamp1((K.has('KeyD') ? 1 : 0) - (K.has('KeyA') ? 1 : 0) + T.s);
    const sprint = K.has('ControlLeft') || K.has('ControlRight') || T.sprint;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);

    let speed = this.fly ? (sprint ? PLAYER.flySprint : PLAYER.fly)
      : (sprint ? PLAYER.sprint : PLAYER.walk);
    // 水中缓行
    const inWater = this.world.getBlock(Math.floor(this.pos.x), Math.floor(this.pos.y + 0.4), Math.floor(this.pos.z)) === B.WATER;

    let tx = (-sy * f + cy * s) * speed;
    let tz = (-cy * f - sy * s) * speed;
    if (inWater && !this.fly) { tx *= 0.55; tz *= 0.55; }

    const acc = this.fly ? 8 : (this.grounded ? 12 : 3.5);
    this.vel.x += (tx - this.vel.x) * Math.min(1, acc * dt);
    this.vel.z += (tz - this.vel.z) * Math.min(1, acc * dt);

    if (this.fly) {
      let ty = 0;
      if (K.has('Space') || T.jump) ty = speed;
      if (K.has('ShiftLeft') || K.has('ShiftRight') || T.down) ty = -speed;
      this.vel.y += (ty - this.vel.y) * Math.min(1, 10 * dt);
    } else if (inWater) {
      this.vel.y += -6 * dt;
      if (K.has('Space') || T.jump) this.vel.y = 4;
      this.vel.y = Math.max(-4, Math.min(5, this.vel.y));
      this.vel.y *= (1 - Math.min(1, 2.5 * dt));
    } else {
      this.vel.y -= PLAYER.gravity * dt;
      if ((K.has('Space') || T.jump) && this.grounded) { this.vel.y = PLAYER.jump; this.onStep?.('jump'); }
      this.vel.y = Math.max(-50, this.vel.y);
    }

    // 碰撞前速度副本（碰撞会把撞墙轴清零，需以碰撞前方向判断行进意图）
    const ivx = this.vel.x, ivz = this.vel.z;
    this._move(dt);

    // 自动跳跃（触屏）：面前一级台阶且头顶可容 → 顺势翻越
    this._ajCd -= dt;
    if (this.autoJump && !this.fly && !inWater && this.grounded && this._hitWall && this._ajCd <= 0
        && (Math.abs(ivx) > 0.4 || Math.abs(ivz) > 0.4)) {
      const L = Math.hypot(ivx, ivz) || 1;
      const fx = this.pos.x + ivx / L * 0.72, fz = this.pos.z + ivz / L * 0.72;
      if (this.solidAt(fx, this.pos.y, fz) && !this.solidAt(fx, this.pos.y + 1, fz)
        && !this.solidAt(fx, this.pos.y + 2, fz) && !this.solidAt(this.pos.x, this.pos.y + 2.2, this.pos.z)) {
        this.vel.y = PLAYER.jump * 0.96;
        this._ajCd = 0.32;
      }
    }

    // 足步声
    if (this.grounded && !this.fly && (Math.abs(this.vel.x) > 0.5 || Math.abs(this.vel.z) > 0.5)) {
      this.stepTimer -= dt * Math.hypot(this.vel.x, this.vel.z);
      if (this.stepTimer <= 0) { this.stepTimer = 1.9; this.onStep?.('step'); }
    }

    // 视线射线
    const e = this.eye(), d = this.dir();
    this.target = this.world.raycast(e.x, e.y, e.z, d.x, d.y, d.z, REACH);

    // 挖掘/放置（按住）：鼠标或触屏任一通道激活即可
    const act = this.enabled || T.active;
    this.breakCd -= dt; this.placeCd -= dt;
    if (act && (this.mouse.has('Mouse0') || T.breaking)) {
      if (this.breakCd <= 0) { this.breakBlock(); this.breakCd = 0.22; }
    }
    if (act && (this.mouse.has('Mouse2') || T.placing)) {
      if (this.placeCd <= 0) { this.placeBlock(); this.placeCd = 0.22; }
    }

    // 相机
    const cam = this.camera;
    cam.position.set(this.pos.x, this.pos.y + PLAYER.eye, this.pos.z);
    cam.rotation.set(0, 0, 0);
    cam.rotateY(this.yaw);
    cam.rotateX(this.pitch);
  }

  breakBlock() {
    const t = this.target;
    if (!t) return;
    const bd = BLOCKS[t.id];
    if (bd.unbreakable) return;
    this.world.setBlock(t.x, t.y, t.z, B.AIR);
    this.onBreak?.(t);
  }

  placeBlock() {
    const t = this.target;
    if (!t) return;
    const id = this.hotbar.current();
    if (!id) return;
    const cur = this.world.getBlock(t.px, t.py, t.pz);
    if (cur !== B.AIR && cur !== B.WATER && !BLOCKS[cur].cross) return;
    // 勿将方块塞进自己身体
    const bd = BLOCKS[id];
    if (bd.solid) {
      const W = PLAYER.width / 2;
      const p = this.pos;
      const ix = t.px, iy = t.py, iz = t.pz;
      const overlap = ix + 1 > p.x - W && ix < p.x + W && iz + 1 > p.z - W && iz < p.z + W
        && iy + 1 > p.y && iy < p.y + PLAYER.height;
      if (overlap) return;
    }
    this.world.setBlock(t.px, t.py, t.pz, id);
    this.onPlace?.({ x: t.px, y: t.py, z: t.pz, id });
  }

  pick() {
    const t = this.target;
    if (!t) return;
    this.hotbar.set(this.hotbar.selected, t.id);
    this.onPick?.(t.id);
  }

  teleport(x, y, z, yaw = 0, pitch = 0) {
    this.pos = { x, y, z };
    this.yaw = yaw; this.pitch = pitch;
    this.vel = { x: 0, y: 0, z: 0 };
  }
}
