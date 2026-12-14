/**
 * palaces.js —— 宫阙营造
 * 太极宫 · 皇城 · 大明宫（含元殿 · 龙尾道 · 太液池）
 */

import { B } from './blocks.js';
import { PALACE, DAMING } from './config.js';
import * as BD from './builder.js';

const { box, carve, hall, tree, pavilion, gateTower, roofGable, roofHip, columns } = BD;

function hits(b, x0, z0, x1, z1) { return x1 >= b.x0 && x0 <= b.x1 && z1 >= b.z0 && z0 <= b.z1; }

/** 御道（宫前中轴石板） */
function royalWay(set, b, x, z0, z1) {
  if (!hits(b, x - 2, z0, x + 2, z1)) return;
  box(set, x - 2, 39, z0, x + 2, 39, z1, B.SLAB);
  for (let z = z0; z <= z1; z += 8) {
    if (!hits(b, x - 3, z, x + 3, z)) continue;
    set(x - 3, 40, z, B.LACQUER); set(x - 3, 41, z, B.LANTERN);
    set(x + 3, 40, z, B.LACQUER); set(x + 3, 41, z, B.LANTERN);
  }
}

// ═══════════ 宫城 · 太极宫 ═══════════

export function paintPalaceCity(set, b) {
  const g = PALACE.gongcheng;
  // 宫墙（青砖 · 高十）
  for (let x = g.x0; x <= g.x1; x++) {
    for (const z of [g.z0, g.z1]) {
      if (!hits(b, x, z, x, z)) continue;
      for (let y = 40; y <= 49; y++) set(x, y, z, B.BRICK);
    }
  }
  for (let z = g.z0; z <= g.z1; z++) {
    for (const x of [g.x0, g.x1]) {
      if (!hits(b, x, z, x, z)) continue;
      for (let y = 40; y <= 49; y++) set(x, y, z, B.BRICK);
    }
  }
  // 承天门（南门 · 五道）
  if (hits(b, -16, g.z1 - 1, 16, g.z1 + 1)) {
    box(set, -16, 40, g.z1, 16, 52, g.z1 + 4, B.BRICK);
    for (const ax of [-10, -5, 0, 5, 10]) carve(set, ax - 1, 40, g.z1, ax + 1, 45, g.z1 + 4);
    box(set, -17, 53, g.z1 - 1, 17, 53, g.z1 + 5, B.BRICK);
    gateTower(set, { x0: -12, z0: g.z1 + 1, x1: 12, z1: g.z1 + 3, y: 54, tile: B.TILE_GRAY, lantern: true });
  }
  // 角楼
  for (const [cx, cz] of [[g.x0, g.z0], [g.x1, g.z0], [g.x0, g.z1], [g.x1, g.z1]]) {
    if (!hits(b, cx - 3, cz - 3, cx + 3, cz + 3)) continue;
    box(set, cx - 2, 50, cz - 2, cx + 2, 52, cz + 2, B.BRICK);
    BD.roofPyramid(set, cx - 2, cz - 2, cx + 2, cz + 2, 53, B.TILE_GRAY);
  }
  // 太极殿（正殿）
  if (hits(b, -20, g.z0 + 4, 20, g.z0 + 26)) {
    hall(set, {
      x: -18, z: g.z0 + 6, w: 37, d: 17, plat: 3, platId: B.MARBLE, floorId: B.MARBLE,
      colId: B.LACQUER, wallId: B.PLASTER, roofTile: B.TILE_GRAY, roof: 'hip', winRow: true, door: 's',
    });
    box(set, -4, 45, g.z0 + 11, 4, 45, g.z0 + 16, B.GOLD);          // 金台
    box(set, -2, 46, g.z0 + 12, 2, 46, g.z0 + 12, B.BRONZE);         // 御座宝鼎
    set(0, 44, g.z0 + 9, B.SILK); set(0, 45, g.z0 + 9, B.SILK);     // 屏风
  }
  // 两仪殿
  if (hits(b, -13, g.z1 - 28, 13, g.z1 - 8)) {
    hall(set, {
      x: -12, z: g.z1 - 26, w: 25, d: 13, plat: 2, platId: B.GRANITE,
      colId: B.LACQUER, wallId: B.PLASTER, roofTile: B.TILE_GRAY, roof: 'hip', door: 's', winRow: true,
    });
  }
  // 东西侧宫室
  for (const sx of [g.x0 + 6, g.x1 - 14]) {
    if (hits(b, sx, g.z0 + 12, sx + 8, g.z0 + 22)) {
      hall(set, { x: sx, z: g.z0 + 12, w: 8, d: 10, plat: 1, colId: B.LACQUER, wallId: B.PLASTER, roofTile: B.TILE_GREEN, door: 's' });
    }
  }
  // 宫苑松柏
  for (const [tx, tz] of [[g.x0 + 4, g.z0 + 2], [g.x1 - 4, g.z0 + 2], [g.x0 + 4, g.z1 - 6], [g.x1 - 4, g.z1 - 6]]) {
    if (hits(b, tx - 2, tz - 2, tx + 2, tz + 2)) tree(set, tx, 40, tz, 'pine');
  }
}

// ═══════════ 皇城（百司衙署） ═══════════

export function paintHuangcheng(set, b) {
  const h = PALACE.huangcheng;
  // 皇城墙（高八）
  for (let x = h.x0; x <= h.x1; x++) {
    for (const z of [h.z0, h.z1]) {
      if (!hits(b, x, z, x, z)) continue;
      for (let y = 40; y <= 47; y++) set(x, y, z, B.BRICK);
    }
  }
  for (let z = h.z0; z <= h.z1; z++) {
    for (const x of [h.x0, h.x1]) {
      if (!hits(b, x, z, x, z)) continue;
      for (let y = 40; y <= 47; y++) set(x, y, z, B.BRICK);
    }
  }
  // 朱雀门
  if (hits(b, -12, h.z1 - 1, 12, h.z1 + 1)) {
    box(set, -12, 40, h.z1, 12, 48, h.z1 + 2, B.BRICK);
    for (const ax of [-5, 0, 5]) carve(set, ax - 1, 40, h.z1, ax + 1, 44, h.z1 + 2);
    box(set, -13, 49, h.z1 - 1, 13, 49, h.z1 + 3, B.BRICK);
    gateTower(set, { x0: -9, z0: h.z1, x1: 9, z1: h.z1 + 1, y: 50, tile: B.TILE_GRAY, lantern: true });
  }
  // 御道纵贯
  royalWay(set, b, 0, h.z0 + 3, h.z1 - 1);
  // 百司衙署（东西两列）
  for (let i = 0; i < 3; i++) {
    const zz = h.z0 + 6 + i * 17;
    for (const sx of [h.x0 + 8, h.x1 - 30]) {
      if (!hits(b, sx - 2, zz - 2, sx + 32, zz + 12)) continue;
      hall(set, {
        x: sx, z: zz, w: 30, d: 11, plat: 1, platId: B.GRANITE,
        colId: B.LACQUER, wallId: B.PLASTER, roofTile: B.TILE_GRAY, door: 's', winRow: true,
      });
    }
  }
  // 街槐
  for (let z = h.z0 + 4; z < h.z1 - 4; z += 10) {
    for (const tx of [-40, 40]) {
      if (hits(b, tx - 2, z - 2, tx + 2, z + 2)) tree(set, tx, 40, z, 'locust', null);
    }
  }
}

// ═══════════ 大明宫 ═══════════

export function paintDaming(set, b) {
  const d = DAMING;
  const G = 48;                       // 龙首原台地地面
  const ax = d.axisX;                 // 南北中轴 x=191

  // 宫墙（青砖 · 高九 · 有睥睨）
  const wallH = 9;
  const walls = [
    [d.x0, d.z0, d.x1, d.z0], [d.x0, d.z1, d.x1, d.z1],
    [d.x0, d.z0, d.x0, d.z1], [d.x1, d.z0, d.x1, d.z1],
  ];
  for (const [wx0, wz0, wx1, wz1] of walls) {
    for (let x = wx0; x <= wx1; x++) for (let z = wz0; z <= wz1; z++) {
      if (!hits(b, x, z, x, z)) continue;
      for (let y = G; y < G + wallH; y++) set(x, y, z, B.BRICK);
    }
  }
  // 南墙辟丹凤门（五道 · 台上起楼）
  if (hits(b, ax - 34, d.z1 - 1, ax + 34, d.z1 + 1)) {
    box(set, ax - 33, G, d.z1, ax + 33, G + wallH + 3, d.z1 + 5, B.BRICK);
    for (const aox of [-16, -8, 0, 8, 16]) carve(set, ax + aox - 2, G, d.z1, ax + aox + 2, G + 5, d.z1 + 5);
    gateTower(set, { x0: ax - 14, z0: d.z1 + 1, x1: ax + 14, z1: d.z1 + 4, y: G + wallH + 4, tile: B.TILE_GRAY, lantern: true });
  }
  // 角楼
  for (const [cx, cz] of [[d.x0, d.z0], [d.x1, d.z0], [d.x0, d.z1], [d.x1, d.z1]]) {
    if (!hits(b, cx - 3, cz - 3, cx + 3, cz + 3)) continue;
    box(set, cx - 2, G + wallH, cz - 2, cx + 2, G + wallH + 2, cz + 2, B.BRICK);
    BD.roofPyramid(set, cx - 2, cz - 2, cx + 2, cz + 2, G + wallH + 3, B.TILE_GRAY);
  }

  // ─── 含元殿 ───
  const HY = { x0: ax - 35, x1: ax + 35, z0: -299, z1: -262 };   // 大台
  if (hits(b, HY.x0, HY.z0, HY.x1, HY.z1)) {
    box(set, HY.x0, G, HY.z0, HY.x1, G + 5, HY.z1, B.MARBLE);       // 墩台六层
    carve(set, HY.x0 + 1, G, HY.z0 + 1, HY.x1 - 1, G + 5, HY.z1 - 1);
    box(set, HY.x0, G + 6, HY.z0, HY.x1, G + 6, HY.z1, B.MARBLE);
    // 龙尾道（双阶盘上）
    for (const lx of [ax - 14, ax + 14]) {
      for (let i = 0; i <= 13; i++) {
        const z = HY.z1 + 1 + i, y = G + 6 - Math.floor(i * 6 / 13);
        if (!hits(b, lx - 2, z, lx + 2, z)) continue;
        box(set, lx - 2, y, z, lx + 2, y, z, B.MARBLE);
        set(lx - 3, y, z, B.GRANITE); set(lx + 3, y, z, B.GRANITE);
      }
    }
    // 翔鸾 · 栖凤二阁
    for (const [gx, side] of [[HY.x0 + 4, 'w'], [HY.x1 - 4, 'e']]) {
      box(set, gx - 4, G, HY.z1 - 8, gx + 4, G + wallH + 2, HY.z1, B.BRICK);
      box(set, gx - 3, G + wallH + 3, HY.z1 - 7, gx + 3, G + wallH + 3, HY.z1 - 1, B.PLANK);
      BD.roofPyramid(set, gx - 4, HY.z1 - 8, gx + 4, HY.z1, G + wallH + 4, B.TILE_GRAY);
      set(gx, G + wallH + 4, HY.z1 - 4, B.GOLD);
    }
    // 主殿（十一间 · 副阶周匝 · 重檐）
    const y0 = G + 7;
    const hz0 = HY.z0 + 6, hz1 = HY.z0 + 23;   // 进深 18
    columns(set, ax - 22, hz0, ax + 22, hz1, y0, 7, B.LACQUER, 5);
    box(set, ax - 22, y0, hz0, ax + 22, y0, hz1, B.MARBLE);
    for (let x = ax - 22; x <= ax + 22; x++) for (let z = hz0; z <= hz1; z++) {
      const edge = x === ax - 22 || x === ax + 22 || z === hz0 || z === hz1;
      if (!edge) continue;
      for (let y = y0 + 1; y <= y0 + 5; y++) {
        let id = B.PLASTER;
        if (y > y0 + 2 && (x + z) % 3 === 0) id = B.WINDOW;
        if (z === hz1 && Math.abs(x - ax) <= 2 && y <= y0 + 4) id = B.AIR;  // 南面敞开
        set(x, y, z, id);
      }
    }
    roofHip(set, ax - 23, hz0 - 1, ax + 23, hz1 + 1, y0 + 6, B.TILE_GRAY, 'x');
    // 殿前栏杆（石勾片）
    for (let x = HY.x0 + 1; x <= HY.x1 - 1; x += 1) {
      if (hits(b, x, HY.z1, x, HY.z1)) set(x, G + 7, HY.z1, B.MARBLE);
    }
    // 殿阶螭首
    set(ax - 1, G + 7, HY.z1 + 1, B.BRONZE); set(ax + 1, G + 7, HY.z1 + 1, B.BRONZE);
  }

  // 宣政殿 · 紫宸殿
  if (hits(b, ax - 16, -322, ax + 16, -302)) {
    hall(set, { x: ax - 15, z: -320, w: 31, d: 13, plat: 2, platId: B.GRANITE, colId: B.LACQUER, wallId: B.PLASTER, roofTile: B.TILE_GRAY, roof: 'hip', door: 's', winRow: true });
  }
  if (hits(b, ax - 12, -338, ax + 12, -322)) {
    hall(set, { x: ax - 12, z: -337, w: 25, d: 11, plat: 1, platId: B.GRANITE, colId: B.LACQUER, wallId: B.PLASTER, roofTile: B.TILE_GRAY, roof: 'hip', door: 's', winRow: true });
  }

  // 麟德殿（宴殿）
  if (hits(b, d.x0 + 12, -352, d.x0 + 60, -326)) {
    hall(set, { x: d.x0 + 14, z: -350, w: 42, d: 16, plat: 2, platId: B.GRANITE, colId: B.LACQUER, wallId: B.PLASTER, roofTile: B.TILE_GREEN, roof: 'hip', door: 's', winRow: true });
  }

  // 太液池（地形已凿 · 池心蓬莱山）
  const L = { cx: 191, cz: -344, rx: 40, rz: 24 };
  if (hits(b, L.cx - 4, L.cz - 4, L.cx + 4, L.cz + 4)) {
    for (let i = 0; i < 5; i++) {
      const r = 4 - i;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dz * dz <= r * r) set(L.cx + dx, 46 + i, L.cz + dz, i >= 3 ? B.STONE : B.GRANITE);
      }
    }
    tree(set, L.cx, 51, L.cz, 'pine', null);
    tree(set, L.cx + 2, 51, L.cz - 1, 'pine', null);
  }
  // 白石桥（跨池东岸）
  if (hits(b, L.cx + L.rx - 8, L.cz - 2, L.cx + L.rx + 6, L.cz + 2)) {
    BD.bridge(set, L.cx + L.rx - 4, L.cz, 'x', 7, 47);
  }
  // 池畔亭榭
  for (const [px, pz] of [[L.cx - L.rx - 3, L.cz - 6], [L.cx + 6, L.cz - L.rz - 4]]) {
    if (hits(b, px - 3, pz - 3, px + 3, pz + 3)) pavilion(set, px, pz, 48, B.TILE_GREEN);
  }

  // 三清殿（北垣上 · 道观）
  if (hits(b, ax - 12, d.z0 + 3, ax + 12, d.z0 + 16)) {
    box(set, ax - 12, G, d.z0 + 4, ax + 12, G + 3, d.z0 + 16, B.BRICK);
    hall(set, { x: ax - 10, z: d.z0 + 5, w: 21, d: 11, plat: 0, colId: B.LACQUER, wallId: B.PLASTER, roofTile: B.TILE_BLUE, roof: 'hip', door: 's', winRow: true });
  }

  // 中轴御道与宫灯
  for (let z = d.z1 - 1; z > HY.z1 + 14; z -= 8) {
    if (!hits(b, ax - 3, z, ax + 3, z)) continue;
    box(set, ax - 2, G - 1, z, ax + 2, G - 1, z, B.SLAB);
    set(ax - 3, G, z, B.LACQUER); set(ax - 3, G + 1, z, B.LANTERN);
    set(ax + 3, G, z, B.LACQUER); set(ax + 3, G + 1, z, B.LANTERN);
  }
  // 宫内松柏
  for (let i = 0; i < 10; i++) {
    const px = d.x0 + 10 + ((i * 29) % (d.x1 - d.x0 - 20));
    const pz = -310 - ((i * 13) % 44);
    if (!hits(b, px - 2, pz - 2, px + 2, pz + 2)) continue;
    if (Math.abs(px - ax) < 24 && pz > -350) continue;
    tree(set, px, G, pz, 'pine', null);
  }
}
