/**
 * worldgen.js —— 世界生成
 * 关中平原 · 终南山 · 灞渭二河 · 长安城郭街坊的逐区块生成。
 * 纯函数式：同一种子必得同一世界。
 */

import { B, BLOCKS } from './blocks.js';
import { SEA, GROUND, DAMING } from './config.js';
import { hash2, mulberry32, fbm, noise2, clamp, lerp, seedOf } from './rng.js';
import * as BD from './builder.js';
import { WARDS, PRECINCTS, COLS, ROWS } from './city.js';
import { AVG_COLOR } from './textures.js';

const HEIGHT = 128;

// ═══════════ 水系与地貌 ═══════════

const CHAN = [                                            // 渠道
  [276, -109, 318, -107],                                 // 龙首渠 · 东垣入城
  [274, -400, 276, -107],                                 // 龙首渠 · 北引
  [-318, 150, -186, 152],                                 // 清明渠 · 西垣入城
  [-188, 150, -186, 210],                                 // 清明渠 · 南折
  [-186, 208, 196, 210],                                  // 清明渠 · 东注曲江
];
const LEYOU = { x0: 244, x1: 312, z0: 42, z1: 128 };
const QUJIANG_LAKE = { cx: 254, cz: 205, rx: 52, rz: 46 };
const TAIYE_LAKE = { cx: 191, cz: -352, rx: 36, rz: 16 };

const baheX = (z) => 452 + Math.sin(z * 0.012) * 24;      // 灞河
const weiheZ = (x) => -468 + Math.sin(x * 0.01) * 22;    // 渭河

export function heightAt(x, z) {
  let h = 40 + (fbm(x * 0.014, z * 0.014, 4) - 0.5) * 5;
  if (x >= -320 && x <= 320 && z >= -260 && z <= 260) h = GROUND;
  { // 大明宫台地（10 格缓坡）
    const d = Math.max(DAMING.x0 - x, x - DAMING.x1, DAMING.z0 - z, z - DAMING.z1, 0);
    if (d <= 0) h = 48; else if (d <= 10) h = lerp(48, GROUND, d / 10);
  }
  { // 乐游原（8 格缓坡）
    const d = Math.max(LEYOU.x0 - x, x - LEYOU.x1, LEYOU.z0 - z, z - LEYOU.z1, 0);
    if (d <= 0) h = 46; else if (d <= 8) h = lerp(46, GROUND, d / 8);
  }
  if (z > 340) { // 终南山
    const t = clamp((z - 340) / 160, 0, 1);
    const ridge = 1 - Math.abs(2 * fbm(x * 0.006, z * 0.006, 5) - 1);
    h = Math.max(h, lerp(h, 62 + ridge * 62 + t * 8, t * t));
  }
  { const d = Math.abs(x - baheX(z)); if (d < 16) h = Math.min(h, 34 + d * 0.15); }
  { const d = Math.abs(z - weiheZ(x)); if (d < 26) h = Math.min(h, 33 + d * 0.12); }
  return h;
}

/** 道路：0 无 / 1 素土 / 2 石板御道 */
function roadAt(x, z) {
  if (x >= -312 && x <= 312 && z >= -252 && z <= 252) {
    if (Math.abs(x) <= 2) return 2;
    if (Math.abs(x) <= 7) return 1;
    for (const av of [-240, -180, -120, -60, 60, 120, 180, 240]) if (Math.abs(x - av) <= 4) return 1;
    for (const av of [-150, -100, -50, 0, 50, 100, 150, 205]) if (Math.abs(z - av) <= 4) return 1;
  }
  if (Math.abs(x) <= 3 && z > 252 && z < 540) return 2;
  if (Math.abs(x) <= 3 && z < -260 && z > -560) return 2;
  if (Math.abs(z + 30) <= 3 && Math.abs(x) > 320 && Math.abs(x) < 560) return 2;
  return 0;
}

function inWallBand(x, z) {
  if (z >= -260 && z <= -252 && x >= 104 && x <= 278) return false;  // 大明宫段
  const west = x >= -320 && x <= -312, east = x >= 312 && x <= 320;
  const north = z >= -260 && z <= -252, south = z >= 252 && z <= 260;
  return west || east || north || south;
}

function moatAt(x, z) {
  const d = Math.max(Math.abs(x) - 320, Math.abs(z) - 260, 0);
  if (d < 1 || d > 10) return false;
  if (z < -258 && x >= 96 && x <= 286) return false;                  // 大明宫段无壕
  return true;
}

function inTaiye(x, z) {
  const e = ((x - TAIYE_LAKE.cx) / TAIYE_LAKE.rx) ** 2 + ((z - TAIYE_LAKE.cz) / TAIYE_LAKE.rz) ** 2;
  return e + (noise2(x * 0.06, z * 0.06) - 0.5) * 0.3 < 1;
}
function inQujiang(x, z) {
  const e = ((x - QUJIANG_LAKE.cx) / QUJIANG_LAKE.rx) ** 2 + ((z - QUJIANG_LAKE.cz) / QUJIANG_LAKE.rz) ** 2;
  return e + (noise2(x * 0.05, z * 0.05) - 0.5) * 0.35 < 1;
}
function channelAt(x, z) {
  for (const [x0, z0, x1, z1] of CHAN) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return true;
  return false;
}

// 坊格索引
const WARD_MAP = new Map();
for (const w of WARDS) WARD_MAP.set(`${w.ci},${w.ri}`, w);
function wardAt(x, z) {
  let ci = -1, ri = -1;
  for (let i = 0; i < COLS.length; i++) if (x >= COLS[i][0] && x <= COLS[i][1]) { ci = i; break; }
  for (let i = 0; i < ROWS.length; i++) if (z >= ROWS[i][0] && z <= ROWS[i][1]) { ri = i; break; }
  if (ci < 0 || ri < 0) return null;
  return WARD_MAP.get(`${ci},${ri}`) || null;
}

// ═══════════ 区块生成 ═══════════

export function generateChunk(cx, cz, data) {
  const x0 = cx * 16, z0 = cz * 16;
  const idx = (lx, y, lz) => (y << 8) | (lz << 4) | lx;

  for (let lz = 0; lz < 16; lz++) {
    for (let lx = 0; lx < 16; lx++) {
      colFill(data, idx, lx, lz, x0 + lx, z0 + lz);
    }
  }

  const bounds = { x0, z0, x1: x0 + 15, z1: z0 + 15 };
  const set = (x, y, z, id) => {
    const lx = x - x0, lz = z - z0;
    if (y < 0 || y >= HEIGHT || lx < 0 || lx > 15 || lz < 0 || lz > 15) return;
    data[idx(lx, y, lz)] = id;
  };
  wildDecor(set, bounds);
  for (const p of PRECINCTS) {
    if (p.x1 < x0 || p.x0 > x0 + 15 || p.z1 < z0 || p.z0 > z0 + 15) continue;
    p.paint(set, bounds);
  }
  return topColors(data);
}

function colFill(data, idx, lx, lz, x, z) {
  const hF = heightAt(x, z);
  const h = Math.max(2, Math.round(hF));
  const inCity = x >= -320 && x <= 320 && z >= -260 && z <= 260;
  const onPlateau = (x >= DAMING.x0 - 10 && x <= DAMING.x1 + 10 && z >= DAMING.z0 - 10 && z <= DAMING.z1)
    || (x >= LEYOU.x0 - 8 && x <= LEYOU.x1 + 8 && z >= LEYOU.z0 - 8 && z <= LEYOU.z1 + 8);

  // ── 顶面材质 ──
  let top = B.GRASS;
  if (Math.abs(x - baheX(z)) < 18 || Math.abs(z - weiheZ(x)) < 28) top = B.SAND;
  if (h > 62) top = B.STONE;
  if (h > 90) top = B.SNOW;
  if (inCity) top = hash2(x, z, 0x9C1A) < 0.32 ? B.GRASS : B.DIRT;
  if (onPlateau) top = B.GRASS;

  // ── 竖向基填 ──
  data[idx(lx, 0, lz)] = B.BEDROCK;
  for (let y = 1; y < h; y++) {
    data[idx(lx, y, lz)] = (y >= h - 4) ? (top === B.SAND ? B.SAND : B.DIRT) : B.STONE;
  }
  data[idx(lx, h - 1, lz)] = top;

  const waterBody = (level, bedId, bedY) => {
    data[idx(lx, bedY, lz)] = bedId; data[idx(lx, bedY - 1, lz)] = bedId;
    for (let y = bedY + 1; y <= level; y++) data[idx(lx, y, lz)] = B.WATER;
    for (let y = level + 1; y <= h - 1; y++) data[idx(lx, y, lz)] = B.AIR;
  };
  const clearAbove = (fromY) => { for (let y = fromY; y < HEIGHT; y++) data[idx(lx, y, lz)] = B.AIR; };

  const rd = roadAt(x, z);

  // ── 城墙（渠道穿墙处凿水门） ──
  if (inWallBand(x, z)) {
    const chan = channelAt(x, z);
    for (let y = 39; y <= 55; y++) data[idx(lx, y, lz)] = y <= 40 ? B.BRICK : B.RAMMED;
    if (((x + z) & 1) === 0) data[idx(lx, 56, lz)] = B.RAMMED;
    if (chan) {
      data[idx(lx, 35, lz)] = B.STONE; data[idx(lx, 36, lz)] = B.STONE;
      data[idx(lx, 37, lz)] = B.WATER; data[idx(lx, 38, lz)] = B.WATER;
      data[idx(lx, 39, lz)] = B.AIR; data[idx(lx, 40, lz)] = B.AIR;
    }
    return;
  }

  // ── 湖池与渠道 ──
  if (inTaiye(x, z)) { waterBody(47, B.STONE, 45); return; }
  if (inQujiang(x, z)) { waterBody(38, B.SAND, 36); return; }
  if (channelAt(x, z)) {
    waterBody(38, B.STONE, 36);
    data[idx(lx, 39, lz)] = rd ? B.SLAB : B.AIR;            // 过街石板桥
    return;
  }
  if (moatAt(x, z)) {
    waterBody(38, B.DIRT, 36);
    if (rd) { data[idx(lx, 39, lz)] = B.SLAB; data[idx(lx, 40, lz)] = B.AIR; }   // 石桥
    return;
  }

  // ── 渭灞河道 ──
  const inRiver = (Math.abs(x - baheX(z)) < 16 || Math.abs(z - weiheZ(x)) < 26) && !inCity && !onPlateau;
  if (inRiver && h <= SEA + 1) {
    for (let y = h; y <= SEA; y++) data[idx(lx, y, lz)] = B.WATER;
    clearAbove(SEA + 1);
    if (rd) { for (let y = SEA - 2; y <= 39; y++) data[idx(lx, y, lz)] = B.SLAB; }  // 官道桥
    return;
  }

  // ── 道路 ──
  if (rd) {
    data[idx(lx, h - 1, lz)] = rd === 2 ? B.SLAB : B.ROAD;
    // 朱雀大街两侧排水沟
    if (Math.abs(x) >= 8 && Math.abs(x) <= 9 && z >= -252 && z <= 252) {
      data[idx(lx, h - 1, lz)] = B.AIR;
      data[idx(lx, h - 2, lz)] = B.PEBBLE;
    }
    return;
  }

  // ── 坊墙 ──
  const w = wardAt(x, z);
  if (w) {
    const onX = x === w.x0 || x === w.x1, onZ = z === w.z0 || z === w.z1;
    if (onX || onZ) {
      const base = (x >= LEYOU.x0 - 8 && x <= LEYOU.x1 + 8 && z >= LEYOU.z0 - 8 && z <= LEYOU.z1 + 8) ? 44 : 40;
      const midX = Math.round((w.x0 + w.x1) / 2);
      if (onZ && Math.abs(x - midX) <= 1) {
        data[idx(lx, base, lz)] = B.ROAD;                    // 坊门豁口
      } else {
        for (let y = base; y <= base + 2; y++) data[idx(lx, y, lz)] = B.RAMMED;
      }
    }
  }
}

// ═══════════ 郊野装点 ═══════════

function wildDecor(set, b) {
  const x0 = b.x0 - 8, x1 = b.x1 + 8, z0 = b.z0 - 8, z1 = b.z1 + 8;

  for (let az = Math.floor(z0 / 6) * 6; az <= z1; az += 6) {
    for (let ax = Math.floor(x0 / 6) * 6; ax <= x1; ax += 6) {
      const h = hash2(ax >> 1, az >> 1, 0x7EE);
      const jx = ax + (hash2(ax, az, 1) * 6 | 0), jz = az + (hash2(ax, az, 2) * 6 | 0);
      if (jx < b.x0 - 6 || jx > b.x1 + 6 || jz < b.z0 - 6 || jz > b.z1 + 6) continue;
      decorTreeAt(set, b, jx, jz, h);
    }
  }
  for (let az = Math.floor(z0 / 96) * 96; az <= z1; az += 96) {
    for (let ax = Math.floor(x0 / 96) * 96; ax <= x1; ax += 96) {
      if (hash2(ax / 96, az / 96, 0xFA2) > 0.42) continue;
      const hx = ax + 20 + (hash2(ax, az, 3) * 48 | 0), hz = az + 20 + (hash2(ax, az, 4) * 48 | 0);
      if (hx < b.x0 - 12 || hx > b.x1 + 12 || hz < b.z0 - 12 || hz > b.z1 + 12) continue;
      paintHamlet(set, b, hx, hz, mulberry32(seedOf(ax, az, 0xFA2)));
    }
  }
  for (let az = Math.floor(z0 / 4) * 4; az <= z1; az += 4) {
    for (let ax = Math.floor(x0 / 4) * 4; ax <= x1; ax += 4) {
      const jx = ax + (hash2(ax, az, 5) * 4 | 0), jz = az + (hash2(ax, az, 6) * 4 | 0);
      if (jx < b.x0 - 2 || jx > b.x1 + 2 || jz < b.z0 - 2 || jz > b.z1 + 2) continue;
      const hv = hash2(jx, jz, 0xA10);
      if (hv >= 0.35) continue;
      const hh = heightAt(jx, jz);
      if (hh > 39.6) continue;
      if (inQujiang(jx, jz) || inTaiye(jx, jz) || channelAt(jx, jz) || moatAt(jx, jz)) {
        set(jx, 38, jz, hv < 0.18 ? B.LOTUS : B.REED);
      } else if (Math.abs(jx - baheX(jz)) < 18 || Math.abs(jz - weiheZ(jx)) < 28) {
        set(jx, 38, jz, B.REED);
      }
    }
  }
}

function decorTreeAt(set, b, x, z, h) {
  const hh = heightAt(x, z);
  if (hh < 39.5 || hh > 92) return;
  if (x >= -334 && x <= 334 && z >= -274 && z <= 274) return;            // 城郊内圈无野树
  if (roadAt(x, z)) return;
  const y = Math.round(hh);
  if (z < -270 && z > -430 && Math.abs(x) < 300) {                        // 禁苑
    if (h < 0.24) BD.tree(set, x, y, z, h < 0.13 ? 'pine' : (h < 0.2 ? 'bamboo' : 'maple'));
    return;
  }
  if (z > 340) { if (h < 0.1) BD.tree(set, x, y, z, 'pine'); return; }   // 终南山
  if (h < 0.045) {                                                       // 郊野散木
    const southFarm = z > 268 && z < 380 && Math.abs(x) < 300;
    BD.tree(set, x, y, z, southFarm && h < 0.02 ? 'bamboo' : (h < 0.025 ? 'locust' : 'apricot'));
  }
}

function paintHamlet(set, b, x, z, rnd) {
  if (heightAt(x, z) < 39.5 || heightAt(x, z) > 60) return;
  if (roadAt(x, z) || (x > -334 && x < 334 && z > -274 && z < 274)) return;
  const n = 2 + (rnd() * 3 | 0);
  for (let i = 0; i < n; i++) {
    const hx = x + (rnd() * 22 | 0) - 11, hz = z + (rnd() * 22 | 0) - 11;
    if (heightAt(hx, hz) < 39.5) continue;
    BD.hall(set, { x: hx, z: hz, w: 6, d: 5, plat: 0, height: 4, colId: B.WOOD, wallId: B.PLANK, roofTile: B.THATCH, door: 's' });
  }
  BD.tree(set, x + 4, Math.round(heightAt(x, z)), z + 4, rnd() < 0.5 ? 'locust' : 'peach');
  if (rnd() < 0.5) BD.well(set, x - 3, z + 2);
  for (let dz = -14; dz < 14; dz += 3) for (let dx = -18; dx < 18; dx += 3) {
    if (rnd() < 0.55) set(x + dx, Math.round(heightAt(x + dx, z + dz)) - 1, z + dz, B.MULBERRY);
  }
}

// ═══════════ 顶色（小地图） ═══════════

function topColors(data) {
  const out = new Uint8Array(16 * 16 * 3);
  for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
    let id = 0, y = HEIGHT - 1;
    for (; y > 0; y--) {
      id = data[(y << 8) | (lz << 4) | lx];
      if (id !== 0) break;
    }
    const bd = BLOCKS[id];
    const key = id === B.WATER ? 'water' : bd ? bd.top : 'stone';
    const c = AVG_COLOR[key] || [90, 90, 90];
    const shade = clamp(0.55 + y / 150, 0.5, 1.05);
    const i = (lz << 4) | lx;
    out[i * 3] = c[0] * shade; out[i * 3 + 1] = c[1] * shade; out[i * 3 + 2] = c[2] * shade;
  }
  return out;
}
