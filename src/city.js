/**
 * city.js —— 长安城坊
 * 坊格划分 · 市井 · 城门 · 寺观园林
 * 所有画师均为纯函数：同一种子必得同一长安。
 */

import { B } from './blocks.js';
import { PALACE, DAMING, MARKETS, CIEN, QUJIANG, GATES } from './config.js';
import { mulberry32, hash2, seedOf } from './rng.js';
import * as BD from './builder.js';
import { paintPalaceCity, paintHuangcheng, paintDaming } from './palaces.js';

const { box, carve, hall, courtyardHouse, shopHouse, tree, well, pavilion, pagoda, stall, lanternString, gateTower, columns, roofGable } = BD;

// ═══════════ 坊格划分 ═══════════
export const COLS = [
  [-311, -245], [-235, -185], [-175, -125], [-115, -65], [-53, -8],
  [8, 53], [65, 115], [125, 175], [185, 235], [245, 311],
];
export const ROWS = [
  [-251, -154], [-146, -104], [-96, -54], [-46, -4],
  [4, 46], [54, 96], [104, 146], [154, 201], [209, 251],
];

export const WARDS = [];     // 常规坊（世界生成用于坊墙）
export const PRECINCTS = []; // 画师注册表

function addPrecinct(x0, z0, x1, z1, paint, id) {
  PRECINCTS.push({ x0, z0, x1, z1, paint, id: id || `${x0},${z0}` });
}

/** 区块包围盒与矩形是否相交 */
function hits(b, x0, z0, x1, z1) { return x1 >= b.x0 && x0 <= b.x1 && z1 >= b.z0 && z0 <= b.z1; }

// ═══════════ 坊类 ═══════════
const SPECIAL = {
  '6,3': { kind: 'pingkang', id: '平康坊' },
  '6,2': { kind: 'chongren', id: '崇仁坊' },
  '4,4': { kind: 'xuandu', id: '玄都观' },
  '5,6': { kind: 'jianfu', id: '荐福寺' },
  '9,6': { kind: 'cien', id: '大慈恩寺' },
  '9,5': { kind: 'qinglong', id: '青龙寺' },
  '7,8': { kind: 'xingyuan', id: '杏园' },
  '9,8': { kind: 'furong', id: '芙蓉园' },
};
const EXCLUDED = new Set([
  '3,0', '4,0', '5,0', '6,0',                                    // 宫城皇城
  '7,4', '8,4', '7,5', '8,5', '1,4', '2,4', '1,5', '2,5',        // 东西市
  '8,7', '8,8', '9,7',                                            // 曲江
]);

function wardKind(ci, ri) {
  const h = hash2(ci + 100, ri + 100, 0xBEEF);
  if (ri <= 1) return 'noble';
  if (ri <= 3) return 'homes';
  if (ri <= 5) return h < 0.15 ? 'garden' : 'homes';
  if (ri === 6) return h < 0.4 ? 'temple' : h < 0.6 ? 'garden' : 'homes';
  return h < 0.45 ? 'fields' : h < 0.7 ? 'garden' : 'homes';
}

for (let ri = 0; ri < 9; ri++) for (let ci = 0; ci < 10; ci++) {
  const key = `${ci},${ri}`;
  const [x0, x1] = COLS[ci], [z0, z1] = ROWS[ri];
  if (EXCLUDED.has(key)) continue;
  WARDS.push({ ci, ri, key, x0, z0, x1, z1, kind: SPECIAL[key]?.kind || wardKind(ci, ri), special: SPECIAL[key]?.id || null });
}

// ═══════════ 通用坊画师 ═══════════

/** 坊内十字街 + 坊门门楼（G 为坊内地面高度，坡地坊可为 46） */
function wardStreets(set, w, b, G = 40) {
  const midX = Math.round((w.x0 + w.x1) / 2), midZ = Math.round((w.z0 + w.z1) / 2);
  if (hits(b, midX - 1, w.z0, midX + 1, w.z1)) box(set, midX - 1, G - 1, w.z0, midX + 1, G - 1, w.z1, B.ROAD);
  if (hits(b, w.x0, midZ - 1, w.x1, midZ + 1)) box(set, w.x0, G - 1, midZ - 1, w.x1, G - 1, midZ + 1, B.ROAD);
  // 南北坊门（门楼）
  for (const gz of [w.z0, w.z1]) {
    if (!hits(b, midX - 2, gz - 1, midX + 2, gz + 2)) continue;
    for (const gx of [midX - 2, midX + 2]) { box(set, gx, G, gz, gx, G + 3, gz, B.LACQUER); }
    box(set, midX - 2, G + 4, gz, midX + 2, G + 4, gz, B.TILE_GRAY);
    box(set, midX - 3, G + 5, gz, midX + 3, G + 5, gz, B.TILE_GRAY);
    set(midX - 3, G + 6, gz, B.GRANITE); set(midX + 3, G + 6, gz, B.GRANITE);
  }
  return { midX, midZ };
}

function paintHomes(set, w, b, rnd, noble) {
  const { midX, midZ } = wardStreets(set, w, b);
  const quadrants = [
    [w.x0 + 1, w.z0 + 1, midX - 2, midZ - 2],
    [midX + 2, w.z0 + 1, w.x1 - 1, midZ - 2],
    [w.x0 + 1, midZ + 2, midX - 2, w.z1 - 1],
    [midX + 2, midZ + 2, w.x1 - 1, w.z1 - 1],
  ];
  for (const [qx0, qz0, qx1, qz1] of quadrants) {
    if (!hits(b, qx0, qz0, qx1, qz1)) continue;
    const qw = qx1 - qx0 + 1, qd = qz1 - qz0 + 1;
    if (qw < 9 || qd < 9) { if (rnd() < 0.5 && hits(b, qx0, qz0, qx1, qz1)) tree(set, (qx0 + qx1) / 2 | 0, 40, (qz0 + qz1) / 2 | 0, 'locust', rnd); continue; }
    const hw = Math.min(qw - 3, noble ? 17 : 13 + (rnd() * 3 | 0));
    const hd = Math.min(qd - 3, noble ? 15 : 10 + (rnd() * 3 | 0));
    if (hw < 7 || hd < 6) continue;
    const hx = qx0 + ((qw - hw) / 2 | 0) + (rnd() * 2 | 0), hz = qz0 + ((qd - hd) / 2 | 0) + (rnd() * 2 | 0);
    courtyardHouse(set, { x: hx, z: hz, w: hw, d: hd, noble, rnd });
  }
  if (rnd() < 0.6) { const wx = midX + 4 + (rnd() * 4 | 0), wz = midZ + 3; if (hits(b, wx - 1, wz - 1, wx + 1, wz + 1)) well(set, wx, wz); }
}

function paintTempleWard(set, w, b, rnd) {
  wardStreets(set, w, b);
  const midX = Math.round((w.x0 + w.x1) / 2);
  // 大殿（北）
  hall(set, { x: midX - 8, z: w.z0 + 3, w: 17, d: 11, plat: 2, platId: B.GRANITE, height: 6, colId: B.LACQUER, roofTile: B.TILE_GRAY, roof: 'hip', winRow: true, door: 's' });
  // 山门（南）
  hall(set, { x: midX - 4, z: w.z1 - 6, w: 9, d: 5, plat: 1, height: 4, colId: B.LACQUER, wallId: B.PLANK, roofTile: B.TILE_GRAY, door: 'n' });
  // 钟鼓二楼
  for (const [gx, gtile] of [[midX - 12, B.BRONZE], [midX + 12, B.DRUM]]) {
    if (hits(b, gx - 2, w.z1 - 9, gx + 2, w.z1 - 5)) {
      box(set, gx - 2, 41, w.z1 - 9, gx + 2, 43, w.z1 - 5, B.PLANK);
      box(set, gx - 2, 44, w.z1 - 9, gx + 2, 44, w.z1 - 5, gtile);
      roofGable(set, gx - 2, w.z1 - 9, gx + 2, w.z1 - 5, 45, B.TILE_GRAY, 'x');
    }
  }
  // 僧房
  for (const sx of [w.x0 + 4, w.x1 - 10]) {
    if (hits(b, sx, midZ - 2, sx + 6, midZ + 2)) hall(set, { x: sx, z: midZ - 2, w: 6, d: 5, plat: 0, height: 4, colId: B.WOOD, wallId: B.PLANK, roofTile: B.TILE_GRAY, door: 's' });
  }
  for (let i = 0; i < 6; i++) {
    const tx = w.x0 + 3 + (rnd() * (w.x1 - w.x0 - 6) | 0), tz = w.z0 + 3 + (rnd() * (w.z1 - w.z0 - 6) | 0);
    if (hits(b, tx - 3, tz - 3, tx + 3, tz + 3)) tree(set, tx, 40, tz, rnd() < 0.7 ? 'pine' : 'peach', rnd);
  }
}

function paintGardenWard(set, w, b, rnd) {
  wardStreets(set, w, b);
  const cx = Math.round((w.x0 + w.x1) / 2), cz = w.z0 + 6 + (w.z1 - w.z0) / 4 | 0;
  // 池沼
  const rx = Math.min(7, (w.x1 - w.x0) / 4 | 0), rz = Math.min(5, (w.z1 - w.z0) / 5 | 0);
  if (hits(b, cx - rx - 1, cz - rz - 1, cx + rx + 1, cz + rz + 1)) {
    for (let z = cz - rz; z <= cz + rz; z++) for (let x = cx - rx; x <= cx + rx; x++) {
      if (((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2 <= 1) { set(x, 37, z, B.STONE); set(x, 38, z, B.WATER); }
    }
    for (let i = 0; i < 3; i++) { const lx = cx + (rnd() * rx * 1.4 - rx * 0.7 | 0), lz = cz + (rnd() * rz * 1.4 - rz * 0.7 | 0); set(lx, 38, lz, B.LOTUS); }
  }
  // 假山
  const hx = cx - rx - 5, hz = cz;
  if (hits(b, hx - 3, hz - 3, hx + 3, hz + 3)) {
    for (let i = 0; i < 4; i++) {
      const r = 3 - i;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dz * dz <= r * r) set(hx + dx, 40 + i, hz + dz, B.STONE);
    }
    set(hx, 44, hz, B.MARBLE); set(hx + 1, 44, hz, B.MARBLE);
  }
  // 亭
  if (hits(b, cx + rx + 3, cz + 2, cx + rx + 8, cz + 7)) pavilion(set, cx + rx + 5, cz + 4, 40);
  // 花圃
  if (hits(b, cx - 8, w.z1 - 6, cx + 8, w.z1 - 4)) box(set, cx - 8, 40, w.z1 - 6, cx + 8, 40, w.z1 - 4, B.PEONY);
  for (let i = 0; i < 5; i++) {
    const tx = w.x0 + 3 + (rnd() * (w.x1 - w.x0 - 6) | 0), tz = w.z0 + 3 + (rnd() * (w.z1 - w.z0 - 6) | 0);
    if (hits(b, tx - 2, tz - 2, tx + 2, tz + 2)) tree(set, tx, 40, tz, ['willow', 'peach', 'maple', 'plum'][rnd() * 4 | 0], rnd);
  }
}

function paintFieldsWard(set, w, b, rnd) {
  wardStreets(set, w, b);
  const crops = [B.PADDY, B.WHEAT, B.VEG, B.MULBERRY];
  for (let z = w.z0 + 2; z < w.z1 - 2; z += 7) {
    for (let x = w.x0 + 2; x < w.x1 - 2; x += 9) {
      if (!hits(b, x, z, x + 7, z + 5)) continue;
      const c = crops[hash2(x, z, 0xF1E1D) * 4 | 0];
      box(set, x, 39, z, Math.min(x + 7, w.x1 - 3), 39, Math.min(z + 5, w.z1 - 3), c);
      box(set, x, 39, z, x, 39, z + 5, B.ROAD);
    }
  }
  // 茅舍两三
  const n = 1 + (rnd() * 2 | 0);
  for (let i = 0; i < n; i++) {
    const hx = w.x0 + 4 + (rnd() * (w.x1 - w.x0 - 14) | 0), hz = w.z0 + 4 + (rnd() * (w.z1 - w.z0 - 12) | 0);
    if (!hits(b, hx, hz, hx + 7, hz + 6)) continue;
    hall(set, { x: hx, z: hz, w: 7, d: 6, plat: 0, height: 4, colId: B.WOOD, wallId: B.PLANK, roofTile: B.THATCH, door: 's' });
    tree(set, hx - 2, 40, hz - 2, rnd() < 0.5 ? 'bamboo' : 'peach', rnd);
  }
}

// ═══════════ 特色坊画师 ═══════════

function paintPingkang(set, w, b, rnd) {
  const { midX, midZ } = wardStreets(set, w, b);
  // 灯笼串夹街
  lanternString(set, midX - 3, w.z0 + 2, midX - 3, w.z1 - 2, 40, w.z1 - w.z0 - 4);
  lanternString(set, midX + 3, w.z0 + 2, midX + 3, w.z1 - 2, 40, w.z1 - w.z0 - 4);
  // 三座彩楼酒肆
  const spots = [[w.x0 + 4, midZ - 6], [midX + 6, midZ - 6], [w.x0 + 4, w.z1 - 12]];
  for (const [sx, sz] of spots) {
    if (!hits(b, sx - 1, sz - 1, sx + 10, sz + 9)) { rnd(); rnd(); continue; }
    shopHouse(set, { x: sx, z: sz, w: 9, d: 7, rnd, fancy: true, bannerId: B.WINE_FLAG });
    set(sx - 1, 45, sz + 8, B.SILK); set(sx + 2, 45, sz + 8, B.SILK);
  }
  // 平康院落
  for (const [qx0, qz0] of [[midX + 6, w.z1 - 14], [w.x1 - 14, midZ - 6]]) {
    if (hits(b, qx0, qz0, qx0 + 12, qz0 + 11)) courtyardHouse(set, { x: qx0, z: qz0, w: 12, d: 11, noble: true, rnd });
  }
}

function paintChongren(set, w, b, rnd) {
  wardStreets(set, w, b);
  // 邸店栉比
  for (let z = w.z0 + 3; z < w.z1 - 6; z += 11) {
    for (const sx of [w.x0 + 4, w.x1 - 11]) {
      if (!hits(b, sx, z, sx + 9, z + 8)) continue;
      if (rnd() < 0.6) shopHouse(set, { x: sx, z, w: 8, d: 7, rnd });
      else courtyardHouse(set, { x: sx, z, w: 10, d: 9, rnd });
    }
  }
  for (let i = 0; i < 3; i++) {
    const tx = w.x0 + 6 + (rnd() * (w.x1 - w.x0 - 12) | 0), tz = w.z0 + 4 + (rnd() * (w.z1 - w.z0 - 8) | 0);
    if (hits(b, tx - 1, tz - 1, tx + 1, tz + 1)) { set(tx, 40, tz, B.LAMP_POST); set(tx, 41, tz, B.LANTERN); }
  }
}

function paintXuandu(set, w, b, rnd) {
  wardStreets(set, w, b);
  const midX = Math.round((w.x0 + w.x1) / 2);
  hall(set, { x: midX - 7, z: w.z0 + 4, w: 15, d: 11, plat: 2, height: 6, colId: B.LACQUER, roofTile: B.TILE_GREEN, roof: 'hip', door: 's', winRow: true });
  // 桃千树
  for (let z = w.z0 + 2; z <= w.z1 - 2; z += 3) {
    for (let x = w.x0 + 2; x <= w.x1 - 2; x += 4) {
      if (Math.abs(x - midX) < 8 && z < w.z0 + 18) continue;   // 大殿前庭留空
      if (!hits(b, x - 2, z - 2, x + 2, z + 2)) continue;
      if (hash2(x, z, 0x7E0) < 0.62) tree(set, x, 40, z, 'peach', rnd);
    }
  }
  box(set, midX - 2, 39, w.z0 + 18, midX + 2, 39, w.z1 - 8, B.SLAB);
}

function paintJianfu(set, w, b, rnd) {
  wardStreets(set, w, b);
  const midX = Math.round((w.x0 + w.x1) / 2);
  hall(set, { x: midX - 7, z: w.z0 + 4, w: 15, d: 10, plat: 2, height: 6, colId: B.LACQUER, roofTile: B.TILE_GRAY, roof: 'hip', door: 's', winRow: true });
  if (hits(b, midX + 6, w.z1 - 14, midX + 20, w.z1 - 6)) pagoda(set, midX + 10, w.z1 - 10, 'xiaoyan', rnd);
  for (const [tx, tz, t] of [[w.x0 + 5, w.z0 + 5, 'pine'], [w.x1 - 5, w.z0 + 6, 'pine'], [w.x0 + 6, w.z1 - 6, 'bamboo'], [midX - 8, w.z1 - 8, 'plum'], [midX + 8, w.z0 + 20, 'pine']]) {
    if (hits(b, tx - 2, tz - 2, tx + 2, tz + 2)) tree(set, tx, 40, tz, t, rnd);
  }
}

function paintCien(set, w, b, rnd) {
  wardStreets(set, w, b);
  const midX = Math.round((w.x0 + w.x1) / 2), midZ = Math.round((w.z0 + w.z1) / 2);
  hall(set, { x: midX - 10, z: w.z1 - 9, w: 21, d: 6, plat: 1, height: 5, colId: B.LACQUER, wallId: B.PLANK, roofTile: B.TILE_GRAY, roof: 'gable', door: 'n' });   // 山门
  hall(set, { x: midX - 9, z: midZ - 4, w: 19, d: 12, plat: 2, platId: B.GRANITE, height: 7, colId: B.LACQUER, roofTile: B.TILE_GRAY, roof: 'hip', door: 's', winRow: true }); // 大遍觉堂
  if (hits(b, midX - 13, w.z0 + 4, midX + 13, midZ - 8)) pagoda(set, midX, w.z0 + 10, 'dayan', rnd);   // 大雁塔
  for (let i = 0; i < 8; i++) {
    const tx = w.x0 + 3 + (rnd() * (w.x1 - w.x0 - 6) | 0), tz = w.z0 + 18 + (rnd() * (w.z1 - w.z0 - 22) | 0);
    if (!hits(b, tx - 2, tz - 2, tx + 2, tz + 2)) continue;
    if (Math.abs(tx - midX) < 14 && tz < midZ) continue;
    tree(set, tx, 40, tz, rnd() < 0.55 ? 'cherry' : 'pine', rnd);
  }
  box(set, w.x0 + 4, 40, w.z1 - 16, w.x0 + 8, 40, w.z1 - 14, B.PEONY);
  box(set, w.x1 - 8, 40, w.z1 - 16, w.x1 - 4, 40, w.z1 - 14, B.PEONY);
}

function paintQinglong(set, w, b, rnd) {
  wardStreets(set, w, b, 46);
  const midX = Math.round((w.x0 + w.x1) / 2);
  // 石阶登原（地形已抬高至 46）
  box(set, midX - 2, 45, w.z1, midX + 2, 45, w.z1, B.MARBLE);
  hall(set, { x: midX - 8, z: w.z0 + 5, w: 17, d: 11, plat: 2, platId: B.MARBLE, height: 6, colId: B.LACQUER, roofTile: B.TILE_GREEN, roof: 'hip', door: 's', winRow: true });
  if (hits(b, midX + 8, midZ(w) - 5, midX + 12, midZ(w) - 1)) pavilion(set, midX + 10, midZ(w) - 3, 46, B.TILE_GREEN);
  for (let i = 0; i < 7; i++) {
    const tx = w.x0 + 4 + (rnd() * (w.x1 - w.x0 - 8) | 0), tz = w.z0 + 4 + (rnd() * (w.z1 - w.z0 - 8) | 0);
    if (hits(b, tx - 2, tz - 2, tx + 2, tz + 2)) tree(set, tx, 46, tz, rnd() < 0.6 ? 'cherry' : 'pine', rnd);
  }
  // 原顶石栏
  for (let x = w.x0 + 2; x <= w.x1 - 2; x += 2) { if (hits(b, x, w.z1 - 3, x, w.z1 - 3)) set(x, 46, w.z1 - 3, B.MARBLE); }
}
function midZ(w) { return Math.round((w.z0 + w.z1) / 2); }

function paintXingyuan(set, w, b, rnd) {
  wardStreets(set, w, b);
  for (let z = w.z0 + 3; z <= w.z1 - 3; z += 4) {
    for (let x = w.x0 + 3; x <= w.x1 - 3; x += 4) {
      if (!hits(b, x - 2, z - 2, x + 2, z + 2)) continue;
      if (hash2(x, z, 0xA11) < 0.55) tree(set, x, 40, z, 'apricot', rnd);
    }
  }
  const midX = Math.round((w.x0 + w.x1) / 2), mid = midZ(w);
  if (hits(b, midX - 3, mid - 3, midX + 3, mid + 3)) pavilion(set, midX, mid, 40);   // 探花亭
  box(set, midX - 2, 39, mid, midX + 2, 39, w.z1 - 5, B.SLAB);
}

function paintFurong(set, w, b, rnd) {
  wardStreets(set, w, b);
  const midX = Math.round((w.x0 + w.x1) / 2);
  hall(set, { x: midX - 6, z: w.z0 + 4, w: 13, d: 9, plat: 2, platId: B.MARBLE, height: 6, colId: B.LACQUER, roofTile: B.TILE_GOLD, roof: 'hip', door: 's', winRow: true }); // 紫云楼
  for (const [px, pz] of [[w.x0 + 8, midZ(w)], [w.x1 - 8, w.z1 - 10]]) {
    if (hits(b, px - 3, pz - 3, px + 3, pz + 3)) pavilion(set, px, pz, 40, B.TILE_GOLD);
  }
  for (let i = 0; i < 8; i++) {
    const tx = w.x0 + 3 + (rnd() * (w.x1 - w.x0 - 6) | 0), tz = w.z0 + 3 + (rnd() * (w.z1 - w.z0 - 6) | 0);
    if (hits(b, tx - 2, tz - 2, tx + 2, tz + 2)) tree(set, tx, 40, tz, rnd() < 0.5 ? 'willow' : 'peach', rnd);
  }
  box(set, w.x0 + 4, 40, w.z1 - 8, w.x0 + 9, 40, w.z1 - 6, B.PEONY);
}

// ═══════════ 市场画师 ═══════════

function paintMarket(set, m, b, rnd, west) {
  // 坊墙（市场自有围墙，高于普通坊）
  for (let x = m.x0; x <= m.x1; x++) {
    if (!hits(b, x, m.z0, x, m.z0)) continue;
    set(x, 40, m.z0, B.RAMMED); set(x, 41, m.z0, B.RAMMED); set(x, 42, m.z0, B.RAMMED);
    set(x, 40, m.z1, B.RAMMED); set(x, 41, m.z1, B.RAMMED); set(x, 42, m.z1, B.RAMMED);
  }
  for (let z = m.z0; z <= m.z1; z++) {
    for (const gx of [m.x0, m.x1]) {
      if (!hits(b, gx, z, gx, z)) continue;
      set(gx, 40, z, B.RAMMED); set(gx, 41, z, B.RAMMED); set(gx, 42, z, B.RAMMED);
    }
  }
  const midX = Math.round((m.x0 + m.x1) / 2), midZ = Math.round((m.z0 + m.z1) / 2);
  // 四门（辟门于墙）
  for (const [gx, gz, ax] of [[midX, m.z0, 'x'], [midX, m.z1, 'x'], [m.x0, midZ, 'z'], [m.x1, midZ, 'z']]) {
    if (!hits(b, gx - 2, gz - 2, gx + 2, gz + 2)) continue;
    if (ax === 'x') { box(set, gx - 1, 40, gz, gx + 1, 42, gz, B.AIR); box(set, gx - 2, 43, gz, gx + 2, 43, gz, B.TILE_GRAY); box(set, gx - 3, 44, gz, gx + 3, 44, gz, B.TILE_GRAY); }
    else { box(set, gx, 40, gz - 1, gx, 42, gz + 1, B.AIR); box(set, gx, 43, gz - 2, gx, 43, gz + 2, B.TILE_GRAY); box(set, gx, 44, gz - 3, gx, 44, gz + 3, B.TILE_GRAY); }
  }
  // 十字街
  box(set, midX - 1, 39, m.z0 + 1, midX + 1, 39, m.z1 - 1, B.SLAB);
  box(set, m.x0 + 1, 39, midZ - 1, m.x1 - 1, 39, midZ + 1, B.SLAB);
  // 鼓楼（市署定昏晓以击鼓）
  if (hits(b, midX - 2, midZ - 2, midX + 2, midZ + 2)) {
    box(set, midX - 2, 41, midZ - 2, midX + 2, 43, midZ + 2, B.PLANK);
    box(set, midX - 1, 44, midZ - 1, midX + 1, 44, midZ + 1, B.DRUM);
    roofGable(set, midX - 2, midZ - 2, midX + 2, midZ + 2, 45, B.TILE_GRAY, 'x');
  }
  // 环街市楼
  for (let x = m.x0 + 5; x < m.x1 - 6; x += 11) {
    for (const sz of [m.z0 + 4, m.z1 - 10]) {
      if (!hits(b, x - 1, sz - 1, x + 9, sz + 8)) continue;
      shopHouse(set, { x, z: sz, w: 8, d: 7, rnd });
    }
  }
  for (let z = m.z0 + 16; z < m.z1 - 16; z += 11) {
    for (const sx of [m.x0 + 4, m.x1 - 11]) {
      if (!hits(b, sx - 1, z - 1, sx + 9, z + 8)) continue;
      shopHouse(set, { x: sx, z, w: 8, d: 7, rnd });
    }
  }
  // 市中摊棚
  for (let i = 0; i < 8; i++) {
    const sx = m.x0 + 8 + (rnd() * (m.x1 - m.x0 - 20) | 0), sz = m.z0 + 8 + (rnd() * (m.z1 - m.z0 - 20) | 0);
    if (Math.abs(sx - midX) < 6 || Math.abs(sz - midZ) < 6) continue;
    if (!hits(b, sx - 2, sz - 2, sx + 5, sz + 4)) continue;
    stall(set, sx, sz, rnd);
  }
  if (hits(b, midX + 6, midZ + 6, midX + 8, midZ + 8)) well(set, midX + 7, midZ + 7);
  if (west) {
    // 西市：波斯邸 · 胡姬酒肆 · 毡帐
    const px = m.x0 + 16, pz = m.z0 + 30;
    if (hits(b, px, pz, px + 9, pz + 8)) {
      box(set, px, 40, pz, px + 9, 40, pz + 8, B.BRICK);
      for (let x = px; x <= px + 9; x++) for (let z = pz; z <= pz + 8; z++) {
        const edge = x === px || x === px + 9 || z === pz || z === pz + 8;
        if (edge) { set(x, 41, z, B.BRICK); set(x, 42, z, B.WINDOW); set(x, 43, z, B.PLANK); } else set(x, 43, z, B.PLANK);
      }
      roofGable(set, px - 1, pz - 1, px + 10, pz + 9, 44, B.TILE_GREEN, 'x');
      set(px + 5, 41, pz - 1, B.BRONZE);
    }
    const hx = m.x1 - 20, hz = m.z0 + 12;
    if (hits(b, hx - 1, hz - 1, hx + 10, hz + 9)) {
      shopHouse(set, { x: hx, z: hz, w: 9, d: 8, rnd, fancy: true, bannerId: B.WINE_FLAG });
      lanternString(set, hx - 2, hz - 2, hx - 2, hz + 9, 40, 11);
    }
    for (const [tx, tz] of [[m.x1 - 14, m.z1 - 18], [m.x1 - 22, m.z1 - 26]]) {
      if (!hits(b, tx - 3, tz - 3, tx + 3, tz + 3)) continue;
      box(set, tx - 2, 40, tz - 2, tx + 2, 40, tz + 2, B.THATCH);      // 毡帐
      box(set, tx - 2, 41, tz - 2, tx + 2, 41, tz + 2, B.THATCH);
      box(set, tx - 1, 42, tz - 1, tx + 1, 42, tz + 1, B.THATCH);
      set(tx, 43, tz, B.BANNER); set(tx, 41, tz + 2, B.AIR);
    }
  }
  // 市槐
  for (const [tx, tz] of [[m.x0 + 3, m.z0 + 3], [m.x1 - 3, m.z0 + 3], [m.x0 + 3, m.z1 - 3], [m.x1 - 3, m.z1 - 3]]) {
    if (hits(b, tx - 2, tz - 2, tx + 2, tz + 2)) tree(set, tx, 40, tz, 'locust', rnd);
  }
}

// ═══════════ 城门画师 ═══════════

function paintGate(set, gate, side, b) {
  // side: 'south'|'north'|'east'|'west'，门洞沿城墙法线贯穿
  const spec = {
    5: { halfW: 23, towerW: 30, arches: [-16, -8, 0, 8, 16] },
    3: { halfW: 13, towerW: 16, arches: [-6, 0, 6] },
    1: { halfW: 7, towerW: 10, arches: [0] },
  }[gate.arches];
  const GY = 40, WALL_H = 15, SPAN = 2, ARCH_H = 5;

  const carveArch = (ax, d0, d1, axis) => {
    if (axis === 'x') {                    // 南北向城门：拱道沿 z 贯穿
      carve(set, ax - SPAN, GY, d0, ax + SPAN, GY + ARCH_H - 1, d1);
      carve(set, ax - SPAN, GY + ARCH_H - 1, d0, ax - SPAN + 1, GY + ARCH_H - 1, d1);
      carve(set, ax + SPAN - 1, GY + ARCH_H - 1, d0, ax + SPAN, GY + ARCH_H - 1, d1);
    } else {                               // 东西向城门：拱道沿 x 贯穿
      carve(set, d0, GY, ax - SPAN, d1, GY + ARCH_H - 1, ax + SPAN);
      carve(set, d0, GY + ARCH_H - 1, ax - SPAN, d1, GY + ARCH_H - 1, ax - SPAN + 1);
      carve(set, d0, GY + ARCH_H - 1, ax + SPAN - 1, d1, GY + ARCH_H - 1, ax + SPAN);
    }
  };

  if (side === 'south' || side === 'north') {
    const zA = side === 'south' ? 252 : -260;
    const z1 = side === 'south' ? 259 : -253;
    if (!hits(b, gate.x - spec.halfW - 1, zA - 1, gate.x + spec.halfW + 1, z1 + 1)) return;
    box(set, gate.x - spec.halfW, GY, zA, gate.x + spec.halfW, GY + WALL_H, z1, B.BRICK);   // 墩台
    for (const ax of spec.arches) carveArch(gate.x + ax, zA, z1, 'x');
    box(set, gate.x - spec.halfW, GY + WALL_H + 1, zA - 1, gate.x + spec.halfW, GY + WALL_H + 1, z1 + 1, B.BRICK); // 台面
    gateTower(set, {
      x0: gate.x - spec.towerW / 2, z0: zA + 1, x1: gate.x + spec.towerW / 2, z1: z1 - 1,
      y: GY + WALL_H + 2, tile: B.TILE_GRAY, lantern: true,
    });
  } else {
    const xA = side === 'east' ? 312 : -320;
    const x1 = side === 'east' ? 319 : -313;
    if (!hits(b, xA - 1, gate.z - spec.halfW - 1, x1 + 1, gate.z + spec.halfW + 1)) return;
    box(set, xA, GY, gate.z - spec.halfW, x1, GY + WALL_H, gate.z + spec.halfW, B.BRICK);
    for (const ax of spec.arches) carveArch(gate.z + ax, xA, x1, 'z');
    box(set, xA - 1, GY + WALL_H + 1, gate.z - spec.halfW, x1 + 1, GY + WALL_H + 1, gate.z + spec.halfW, B.BRICK);
    gateTower(set, {
      x0: xA + 1, z0: gate.z - spec.towerW / 2, x1: x1 - 1, z1: gate.z + spec.towerW / 2,
      y: GY + WALL_H + 2, tile: B.TILE_GRAY, lantern: true,
    });
  }
}

// ═══════════ 注册全部坊与胜地 ═══════════

for (const w of WARDS) {
  addPrecinct(w.x0 - 2, w.z0 - 2, w.x1 + 2, w.z1 + 2, (set, b) => {
    const r = mulberry32(seedOf(w.ci, w.ri, 77));
    switch (w.kind) {
      case 'pingkang': return paintPingkang(set, w, b, r);
      case 'chongren': return paintChongren(set, w, b, r);
      case 'xuandu': return paintXuandu(set, w, b, r);
      case 'jianfu': return paintJianfu(set, w, b, r);
      case 'cien': return paintCien(set, w, b, r);
      case 'qinglong': return paintQinglong(set, w, b, r);
      case 'xingyuan': return paintXingyuan(set, w, b, r);
      case 'furong': return paintFurong(set, w, b, r);
      case 'temple': return paintTempleWard(set, w, b, r);
      case 'garden': return paintGardenWard(set, w, b, r);
      case 'fields': return paintFieldsWard(set, w, b, r);
      default: return paintHomes(set, w, b, r, w.kind === 'noble');
    }
  }, `ward-${w.key}`);
}

// 市场
{
  const me = MARKETS.east, mw = MARKETS.west;
  addPrecinct(me.x0 - 2, me.z0 - 2, me.x1 + 2, me.z1 + 2, (set, b) => paintMarket(set, me, b, mulberry32(0x5EA57), false), '东市');
  addPrecinct(mw.x0 - 2, mw.z0 - 2, mw.x1 + 2, mw.z1 + 2, (set, b) => paintMarket(set, mw, b, mulberry32(0x5E5717), true), '西市');
}

// 城门
for (const g of GATES.south) addPrecinct(g.x - 25, 250, g.x + 25, 261, (set, b) => paintGate(set, g, 'south', b), g.name);
for (const g of GATES.north) {
  if (g.x >= 104 && g.x <= 278) continue;
  addPrecinct(g.x - 15, -261, g.x + 15, -250, (set, b) => paintGate(set, g, 'north', b), g.name);
}
for (const g of GATES.east) addPrecinct(310, g.z - 25, 321, g.z + 25, (set, b) => paintGate(set, g, 'east', b), g.name);
for (const g of GATES.west) addPrecinct(-321, g.z - 25, -310, g.z + 25, (set, b) => paintGate(set, g, 'west', b), g.name);

// 宫城皇城 / 大明宫
addPrecinct(PALACE.gongcheng.x0 - 3, PALACE.gongcheng.z0 - 3, PALACE.gongcheng.x1 + 3, PALACE.gongcheng.z1 + 3, paintPalaceCity, '宫城·太极宫');
addPrecinct(PALACE.huangcheng.x0 - 3, PALACE.huangcheng.z0 - 3, PALACE.huangcheng.x1 + 3, PALACE.huangcheng.z1 + 3, paintHuangcheng, '皇城');
addPrecinct(DAMING.x0 - 2, DAMING.z0 - 2, DAMING.x1 + 2, DAMING.z1 + 2, paintDaming, '大明宫');

// 曲江池（湖面由地形雕刻，此处点缀岸景）
addPrecinct(QUJIANG.x0, QUJIANG.z0, QUJIANG.x1, QUJIANG.z1, (set, b) => {
  const r = mulberry32(0x0A9E);
  // 九曲桥自南岸入水
  const bx = 254;
  if (hits(b, bx - 2, 236, bx + 2, 256)) {
    for (let z = 236; z <= 252; z += 2) {
      const x = bx + Math.round(Math.sin(z * 0.4) * 4);
      if (hits(b, x - 1, z - 1, x + 1, z + 1)) { box(set, x - 1, 39, z, x + 1, 39, z, B.PLANK); set(x - 1, 40, z, B.WOOD); set(x + 1, 40, z, B.WOOD); }
    }
  }
  for (let i = 0; i < 14; i++) {
    const x = QUJIANG.x0 + 4 + (r() * (QUJIANG.x1 - QUJIANG.x0 - 8) | 0), z = QUJIANG.z0 + 4 + (r() * (QUJIANG.z1 - QUJIANG.z0 - 8) | 0);
    if (!hits(b, x - 3, z - 3, x + 3, z + 3)) continue;
    const t = r();
    if (t < 0.4) tree(set, x, 40, z, 'willow', r);
    else if (t < 0.6) tree(set, x, 40, z, 'apricot', r);
    else if (t < 0.75) pavilion(set, x, z, 40);
    else box(set, x - 1, 40, z, x + 1, 40, z, B.PEONY);
  }
}, '曲江池');
