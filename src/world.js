/**
 * world.js —— 区块管理
 * 按视距环形队列构建/卸载区块，预算制防卡顿；
 * 玩家编辑覆写层支持 localStorage 持久化。
 */

import * as THREE from 'three';
import { CHUNK, HEIGHT } from './config.js';
import { B, BLOCKS, isSolid } from './blocks.js';
import { generateChunk } from './worldgen.js';
import { meshChunk, bucketGeometry } from './mesher.js';

const key = (cx, cz) => cx + ',' + cz;

export class World {
  constructor(scene, materials, edits) {
    this.scene = scene;
    this.mats = materials;
    this.edits = edits;                    // Map<chunkKey, Map<idx, id>>
    this.chunks = new Map();
    this.viewDist = 7;
    this.pending = [];                     // 待建网格 [cx,cz,dist]
    this.lastPos = { x: 1e9, z: 1e9 };
    this.builtCount = 0;
  }

  chunk(cx, cz) { return this.chunks.get(key(cx, cz)); }

  ensureData(cx, cz) {
    let c = this.chunk(cx, cz);
    if (c) return c;
    const data = new Uint8Array(CHUNK * HEIGHT * CHUNK);
    const top = generateChunk(cx, cz, data);
    const ed = this.edits.get(key(cx, cz));
    if (ed) for (const [i, id] of ed) data[i] = id;
    c = { cx, cz, data, top, meshes: null, used: performance.now() };
    this.chunks.set(key(cx, cz), c);
    return c;
  }

  getBlock(x, y, z) {
    if (y < 0 || y >= HEIGHT) return 0;
    const c = this.chunk(x >> 4, z >> 4);
    if (!c) return 0;
    return c.data[(y << 8) | ((z & 15) << 4) | (x & 15)];
  }

  isLoaded(x, z) { return !!this.chunk(x >> 4, z >> 4); }

  setBlock(x, y, z, id) {
    if (y < 0 || y >= HEIGHT) return false;
    const cx = x >> 4, cz = z >> 4;
    const c = this.ensureData(cx, cz);
    const i = (y << 8) | ((z & 15) << 4) | (x & 15);
    if (c.data[i] === id) return false;
    c.data[i] = id;
    let ed = this.edits.get(key(cx, cz));
    if (!ed) { ed = new Map(); this.edits.set(key(cx, cz), ed); }
    ed.set(i, id);
    this.buildMeshes(c);
    // 边界联动重网格
    if ((x & 15) === 0) this.remesh(cx - 1, cz);
    if ((x & 15) === 15) this.remesh(cx + 1, cz);
    if ((z & 15) === 0) this.remesh(cx, cz - 1);
    if ((z & 15) === 15) this.remesh(cx, cz + 1);
    return true;
  }

  remesh(cx, cz) {
    const c = this.chunk(cx, cz);
    if (c && c.meshes) this.buildMeshes(c);
  }

  /** 邻接数据就绪后网格化 */
  buildMeshes(c) {
    this.ensureData(c.cx + 1, c.cz); this.ensureData(c.cx - 1, c.cz);
    this.ensureData(c.cx, c.cz + 1); this.ensureData(c.cx, c.cz - 1);
    const res = meshChunk(c.cx, c.cz, (x, y, z) => this.getBlock(x, y, z));
    this.disposeMeshes(c);
    const meshes = [];
    if (res.opaque) {
      const m = new THREE.Mesh(bucketGeometry(res.opaque), this.mats.opaque);
      m.castShadow = true; m.receiveShadow = true;
      meshes.push(m); this.scene.add(m);
    }
    if (res.emissive) {
      const m = new THREE.Mesh(bucketGeometry(res.emissive), this.mats.emissive);
      meshes.push(m); this.scene.add(m);
    }
    if (res.water) {
      const m = new THREE.Mesh(bucketGeometry(res.water), this.mats.water);
      m.receiveShadow = true;
      meshes.push(m); this.scene.add(m);
    }
    c.meshes = meshes.length ? meshes : null;
    c.used = performance.now();
    this.builtCount++;
  }

  disposeMeshes(c) {
    if (!c.meshes) return;
    for (const m of c.meshes) { this.scene.remove(m); m.geometry.dispose(); }
    c.meshes = null;
  }

  /** 每帧调用：视距内补块、视距外卸载 */
  update(px, pz, budgetMs) {
    const pcx = Math.floor(px / CHUNK), pcz = Math.floor(pz / CHUNK);
    const moved = pcx !== this.lastPos.x || pcz !== this.lastPos.z;
    if (moved || this.dirtyQueue) {
      this.lastPos = { x: pcx, z: pcz };
      this.dirtyQueue = false;
      const R = this.viewDist;
      this.pending = [];
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const d2 = dx * dx + dz * dz;
        if (d2 > R * R + R) continue;
        const cx = pcx + dx, cz = pcz + dz;
        const c = this.chunk(cx, cz);
        if (!c || !c.meshes) this.pending.push([cx, cz, d2]);
      }
      this.pending.sort((a, b) => a[2] - b[2]);
      // 卸载远处网格
      for (const c of this.chunks.values()) {
        const dx = c.cx - pcx, dz = c.cz - pcz;
        if (dx * dx + dz * dz > (R + 2) * (R + 2) + 4 && c.meshes) this.disposeMeshes(c);
        if (dx * dx + dz * dz > (R + 6) * (R + 6)) { this.disposeMeshes(c); this.chunks.delete(key(c.cx, c.cz)); }
      }
    }
    const t0 = performance.now();
    while (this.pending.length && performance.now() - t0 < budgetMs) {
      const [cx, cz] = this.pending.shift();
      const c = this.ensureData(cx, cz);
      if (!c.meshes) this.buildMeshes(c);
    }
  }

  /** 载入屏：预生成半径内所有区块，返回是否完成 */
  preloadStep(px, pz, radius) {
    const pcx = Math.floor(px / CHUNK), pcz = Math.floor(pz / CHUNK);
    let done = 0, total = 0, need = 0;
    for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dz * dz > radius * radius) continue;
      total++;
      const c = this.chunk(pcx + dx, pcz + dz);
      if (!c || !c.meshes) need++;
      else done++;
    }
    if (need === 0) return { done: true, progress: 1 };
    // 就近优先补一批
    const t0 = performance.now();
    const list = [];
    for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
      const d2 = dx * dx + dz * dz;
      if (d2 > radius * radius) continue;
      const c = this.chunk(pcx + dx, pcz + dz);
      if (!c || !c.meshes) list.push([pcx + dx, pcz + dz, d2]);
    }
    list.sort((a, b) => a[2] - b[2]);
    for (const [cx, cz] of list) {
      this.buildMeshes(this.ensureData(cx, cz));
      if (performance.now() - t0 > 40) break;
    }
    return { done: false, progress: done / total };
  }

  /** Amanatides & Woo 体素射线 */
  raycast(ox, oy, oz, dx, dy, dz, maxDist) {
    const hitable = (id) => id !== 0 && id !== B.WATER;
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
    const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
    const tDx = dx !== 0 ? Math.abs(1 / dx) : 1e30;
    const tDy = dy !== 0 ? Math.abs(1 / dy) : 1e30;
    const tDz = dz !== 0 ? Math.abs(1 / dz) : 1e30;
    let tX = dx !== 0 ? (dx > 0 ? (x + 1 - ox) : (ox - x)) * tDx : 1e30;
    let tY = dy !== 0 ? (dy > 0 ? (y + 1 - oy) : (oy - y)) * tDy : 1e30;
    let tZ = dz !== 0 ? (dz > 0 ? (z + 1 - oz) : (oz - z)) * tDz : 1e30;
    let px = x, py = y, pz = z, t = 0;
    if (hitable(this.getBlock(x, y, z))) return { x, y, z, px, py, pz, id: this.getBlock(x, y, z), t: 0 };
    while (t <= maxDist) {
      px = x; py = y; pz = z;
      if (tX < tY && tX < tZ) { x += stepX; t = tX; tX += tDx; }
      else if (tY < tZ) { y += stepY; t = tY; tY += tDy; }
      else { z += stepZ; t = tZ; tZ += tDz; }
      if (y < 0 || y >= HEIGHT) break;
      const id = this.getBlock(x, y, z);
      if (hitable(id)) return { x, y, z, px, py, pz, id, t };
    }
    return null;
  }

  /** 小地图取顶色 */
  topColor(x, z) {
    const c = this.chunk(x >> 4, z >> 4);
    if (!c || !c.top) return null;
    const i = ((z & 15) << 4) | (x & 15);
    return [c.top[i * 3], c.top[i * 3 + 1], c.top[i * 3 + 2]];
  }
}
