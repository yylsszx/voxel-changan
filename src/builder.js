/**
 * builder.js —— 营造辅助套件
 * 以体素拼合斗拱风格的殿宇、门楼、坊墙、佛塔与草木。
 * 所有 set(x,y,z,id) 均为世界坐标写入（由调用方裁剪到区块）。
 */

import { B } from './blocks.js';
import { mulberry32, seedOf } from './rng.js';

export function box(set, x0, y0, z0, x1, y1, z1, id) {
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) set(x, y, z, id);
}
export function carve(set, x0, y0, z0, x1, y1, z1) { box(set, x0, y0, z0, x1, y1, z1, B.AIR); }

/** 实心体填充（内部镂空一层） */
export function hollowBox(set, x0, y0, z0, x1, y1, z1, id) {
  box(set, x0, y0, z0, x1, y1, z1, id);
  carve(set, x0 + 1, y0 + 1, z0 + 1, x1 - 1, y1 - 1, z1 - 1);
}

/** 周圈柱列 */
export function columns(set, x0, z0, x1, z1, y, h, id = B.LACQUER, every = 4) {
  for (let x = x0; x <= x1; x += every) { box(set, x, y, z0, x, y + h - 1, z0, id); box(set, x, y, z1, x, y + h - 1, z1, id); }
  for (let z = z0 + 1; z <= z1 - 1; z += every) { box(set, x0, y, z, x0, y + h - 1, z, id); box(set, x1, y, z, x1, y + h - 1, z, id); }
  box(set, x0, y, z0, x0, y + h - 1, z0, id); box(set, x1, y, z1, x1, y + h - 1, z1, id);
}

/** 悬山/硬山两坡阶梯屋顶（长轴为 axis:'x'|'z'），返回脊高 */
export function roofGable(set, x0, z0, x1, z1, y, tile = B.TILE_GRAY, axis = null, ridgeCap = B.GRANITE) {
  const w = x1 - x0 + 1, d = z1 - z0 + 1;
  axis = axis || (w >= d ? 'x' : 'z');
  let tiers, ty = y;
  if (axis === 'x') {
    tiers = Math.floor(d / 2);
    for (let i = 0; i < tiers; i++) { box(set, x0 - (i ? 1 : 0), ty, z0 + i, x1 + (i ? 1 : 0), ty, z1 - i, tile); ty++; }
    // 檐口微挑
    box(set, x0 - 1, y - 1, z0 - 1, x1 + 1, y - 1, z0 - 1, tile); box(set, x0 - 1, y - 1, z1 + 1, x1 + 1, y - 1, z1 + 1, tile);
    box(set, x0, ty, z0 + tiers - 1, x1, ty, z1 - tiers + 1, tile);           // 正脊
    set(x0, ty, z0 + tiers - 1, ridgeCap); set(x1, ty, z0 + tiers - 1, ridgeCap); // 鸱吻
    return ty - y;
  } else {
    tiers = Math.floor(w / 2);
    for (let i = 0; i < tiers; i++) { box(set, x0 + i, ty, z0 - (i ? 1 : 0), x1 - i, ty, z1 + (i ? 1 : 0), tile); ty++; }
    box(set, x0 - 1, y - 1, z0 - 1, x0 - 1, y - 1, z1 + 1, tile); box(set, x1 + 1, y - 1, z0 - 1, x1 + 1, y - 1, z1 + 1, tile);
    box(set, x0 + tiers - 1, ty, z0, x1 - tiers + 1, ty, z1, tile);
    set(x0 + tiers - 1, ty, z0, ridgeCap); set(x0 + tiers - 1, ty, z1, ridgeCap);
    return ty - y;
  }
}

/** 攒尖顶（方亭/角楼） */
export function roofPyramid(set, x0, z0, x1, z1, y, tile = B.TILE_GRAY) {
  let ty = y, a = x0, b = z0, c = x1, d = z1;
  box(set, a, ty, b, c, ty, d, tile);
  while (a < c && b < d) { a++; b++; c--; d--; ty++; box(set, a, ty, b, c, ty, d, tile); }
  if (a === c && b === d) set(a, ty + 1, b, B.GOLD);
  return ty - y + 1;
}

/** 庑殿四坡阶梯顶 */
export function roofHip(set, x0, z0, x1, z1, y, tile = B.TILE_GOLD, axis = null) {
  const w = x1 - x0 + 1, d = z1 - z0 + 1;
  axis = axis || (w >= d ? 'x' : 'z');
  let ty = y, tiers = Math.floor(axis === 'x' ? d / 2 : w / 2);
  for (let i = 0; i < tiers; i++) {
    box(set, x0 - 1 + i, ty, z0 - 1 + i, x1 + 1 - i, ty, z1 + 1 - i, tile);
    ty++;
  }
  if (axis === 'x') { box(set, x0 - 1, ty, z0 + tiers, x1 + 1, ty, z1 - tiers, tile); set(x0 - 1, ty, z0 + tiers, B.GOLD); set(x1 + 1, ty, z0 + tiers, B.GOLD); }
  else { box(set, x0 + tiers, ty, z0 - 1, x1 - tiers, ty, z1 + 1, tile); set(x0 + tiers, ty, z0 - 1, B.GOLD); set(x0 + tiers, ty, z1 + 1, B.GOLD); }
  return ty - y + 1;
}

/**
 * 殿堂 · 通用
 * spec: { x, z, w, d, plat, platId, floorId, colId, wallId, roofTile, roofAxis, roof: 'gable'|'hip'|'pyramid',
 *         height, winRow, door: 's'|'n', ridgeCap }
 */
export function hall(set, s) {
  const { x, z, w, d } = s;
  const plat = s.plat || 1, height = s.height || 6;
  const x0 = x, z0 = z, x1 = x + w - 1, z1 = z + d - 1;
  // 台基：下广上收，逐层叠涩
  for (let p = 0; p < plat; p++) {
    box(set, x0 - 2 + p, 40 + p, z0 - 2 + p, x1 + 2 - p, 40 + p, z1 + 2 - p, s.platId || B.GRANITE);
  }
  const baseY = 40 + plat;
  // 地面
  box(set, x0, baseY, z0, x1, baseY, z1, s.floorId || B.SLAB);
  // 柱网（外圈副阶）
  const colH = height - 2;
  columns(set, x0 - 1, z0 - 1, x1 + 1, z1 + 1, baseY + 1, colH, s.colId || B.LACQUER, Math.max(3, (Math.max(w, d) / 4 | 0) + 2));
  // 墙体与窗棂（内缩 1）
  const wx0 = x0, wz0 = z0, wx1 = x1, wz1 = z1;
  for (let z = wz0; z <= wz1; z++) for (let x2 = wx0; x2 <= wx1; x2++) {
    const edge = x2 === wx0 || x2 === wx1 || z === wz0 || z === wz1;
    if (!edge) continue;
    for (let y = baseY + 1; y <= baseY + colH; y++) {
      let id = s.wallId || B.PLASTER;
      if (y > baseY + 2 && y < baseY + colH && ((x2 + z) % 3 === 0)) id = B.WINDOW;
      if (s.winRow && y === baseY + 3 && ((x2 + z) % 2 === 0)) id = B.WINDOW;
      set(x2, y, z, id);
    }
  }
  // 门
  const dz = s.door === 'n' ? z0 : z1;
  const dx0 = Math.floor((x0 + x1) / 2) - 1;
  box(set, dx0, baseY + 1, dz, dx0 + 2, baseY + 2, dz, B.AIR);
  box(set, dx0, baseY + 1, dz, dx0, baseY + 3, dz, B.DOOR_RED);
  box(set, dx0 + 2, baseY + 1, dz, dx0 + 2, baseY + 3, dz, B.DOOR_RED);
  set(dx0 - 1, baseY + 1, dz, B.LACQUER); set(dx0 + 3, baseY + 1, dz, B.LACQUER);
  // 檐口梁与屋顶
  const roofY = baseY + colH + 1;
  let rise;
  if (s.roof === 'pyramid') rise = roofPyramid(set, x0 - 1, z0 - 1, x1 + 1, z1 + 1, roofY, s.roofTile);
  else if (s.roof === 'hip') rise = roofHip(set, x0 - 1, z0 - 1, x1 + 1, z1 + 1, roofY, s.roofTile, s.roofAxis);
  else rise = roofGable(set, x0 - 1, z0 - 1, x1 + 1, z1 + 1, roofY, s.roofTile, s.roofAxis, s.ridgeCap);
  return baseY + colH + 1 + rise;
}

/** 三进四合院（宅第）
 * spec: { x, z, w, d, noble, rnd }
 */
export function courtyardHouse(set, s) {
  const { x, z, w, d, rnd } = s;
  const noble = !!s.noble;
  const x0 = x, z0 = z, x1 = x + w - 1, z1 = z + d - 1;
  const wallId = B.RAMMED;
  const tile = noble ? (rnd() < 0.5 ? B.TILE_GREEN : B.TILE_GRAY) : B.TILE_GRAY;
  // 外墙（高2）
  for (let z2 = z0; z2 <= z1; z2++) for (let x2 = x0; x2 <= x1; x2++) {
    const edge = x2 === x0 || x2 === x1 || z2 === z0 || z2 === z1;
    if (edge) { set(x2, 40, z2, wallId); set(x2, 41, z2, wallId); }
    else set(x2, 40, z2, B.ROAD);
  }
  // 南门（临街）
  const gx = Math.floor((x0 + x1) / 2);
  box(set, gx - 1, 40, z1, gx + 1, 41, z1, B.AIR);
  set(gx - 1, 40, z1, B.LACQUER); set(gx + 1, 40, z1, B.LACQUER);
  set(gx - 1, 41, z1, B.LACQUER); set(gx + 1, 41, z1, B.LACQUER);
  box(set, gx - 1, 42, z1, gx + 1, 42, z1, tile);            // 小门楼
  // 正房（北屋 · 3间）
  const hw = Math.min(w - 6, 13), hd = Math.min(6, d - 10);
  hall(set, {
    x: gx - Math.floor(hw / 2), z: z0 + 1, w: hw, d: hd, plat: noble ? 1 : 0,
    height: 5, colId: B.WOOD, wallId: B.PLANK, roofTile: tile, roof: 'gable', door: 's',
    winRow: true,
  });
  // 厢房（东西）
  if (w >= 14) {
    const sx = x0 + 1, sw = 3;
    hall(set, { x: sx, z: z0 + hd + 3, w: sw, d: Math.min(5, d - hd - 8), plat: 0, height: 4, colId: B.WOOD, wallId: B.PLANK, roofTile: tile, roof: 'gable', door: 's' });
    hall(set, { x: x1 - sw - 1, z: z0 + hd + 3, w: sw, d: Math.min(5, d - hd - 8), plat: 0, height: 4, colId: B.WOOD, wallId: B.PLANK, roofTile: tile, roof: 'gable', door: 's' });
  }
  // 庭院草木 / 水井
  if (rnd() < 0.75) tree(set, gx + (rnd() < 0.5 ? -3 : 3), 40, z0 + hd + 4, rnd() < 0.4 ? 'peony' : (noble ? 'locust' : 'peach'), rnd);
  if (noble) { box(set, gx - 2, 40, z1 - 4, gx + 2, 40, z1 - 4, B.PEONY); }
}

/** 市楼（两重檐商铺）
 * spec: { x, z, w, d, bannerId, rnd, fancy }
 */
export function shopHouse(set, s) {
  const { x, z, w, d, rnd } = s;
  const x0 = x, z0 = z, x1 = x + w - 1, z1 = z + d - 1;
  const fancy = s.fancy || rnd() < 0.3;
  // 首层
  for (let z2 = z0; z2 <= z1; z2++) for (let x2 = x0; x2 <= x1; x2++) {
    const edge = x2 === x0 || x2 === x1 || z2 === z0 || z2 === z1;
    if (edge) { set(x2, 40, z2, B.LACQUER); set(x2, 41, z2, B.PLANK); set(x2, 42, z2, rnd() < 0.7 ? B.PLANK : B.WINDOW); }
    else { set(x2, 40, z2, B.SLAB); set(x2, 41, z2, B.AIR); set(x2, 42, z2, B.AIR); }
  }
  const gx = Math.floor((x0 + x1) / 2);
  box(set, gx - 1, 40, z1, gx + 1, 42, z1, B.AIR);            // 敞开的大门面
  // 二层（挑出）
  const y2 = 43;
  for (let z2 = z0 - 1; z2 <= z1 + 1; z2++) for (let x2 = x0 - 1; x2 <= x1 + 1; x2++) {
    const edge = x2 === x0 - 1 || x2 === x1 + 1 || z2 === z0 - 1 || z2 === z1 + 1;
    if (edge) { set(x2, y2, z2, B.LACQUER); set(x2, y2 + 1, z2, B.WINDOW); }
    else { set(x2, y2, z2, B.PLANK); set(x2, y2 + 1, z2, B.AIR); }
  }
  box(set, x0 + 1, y2, z1, x1 - 1, y2 + 1, z1, B.AIR);
  // 栏杆（平坐）
  for (let x2 = x0 - 1; x2 <= x1 + 1; x2++) { set(x2, y2, z1 + 1, B.LACQUER); set(x2, y2, z0 - 1, B.LACQUER); }
  // 屋顶
  roofGable(set, x0 - 1, z0 - 1, x1 + 1, z1 + 1, y2 + 2, fancy ? B.TILE_GREEN : B.TILE_GRAY, w >= d ? 'x' : 'z', B.GRANITE);
  // 旗幌
  const poleX = x0 - 1, poleZ = z1 + 2;
  set(poleX, 40, poleZ, B.WOOD); set(poleX, 41, poleZ, B.WOOD); set(poleX, 42, poleZ, B.WOOD);
  set(poleX, 43, poleZ, B.LACQUER); set(poleX, 44, poleZ, B.LACQUER);
  set(poleX, 44, poleZ + 1, s.bannerId || (rnd() < 0.5 ? B.WINE_FLAG : B.BANNER));
  if (fancy) { set(poleX, 43, poleZ + 1, B.LANTERN); }
}

/** 城楼 / 门楼（置于墩台之上）
 * spec: { x0, z0, x1, z1, y(台顶), tile, lantern }
 */
export function gateTower(set, s) {
  const { x0, z0, x1, z1 } = s;
  const y = s.y, w = x1 - x0 + 1, d = z1 - z0 + 1;
  box(set, x0, y, z0, x1, y, z1, B.BRICK);                    // 楼面
  columns(set, x0, z0, x1, z1, y + 1, 3, B.LACQUER, 3);
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const edge = x === x0 || x === x1 || z === z0 || z === z1;
    if (edge) { set(x, y + 1, z, B.LACQUER); set(x, y + 2, z, B.WINDOW); set(x, y + 3, z, B.PLANK); }
    else set(x, y + 3, z, B.PLANK);
  }
  roofHip(set, x0 - 1, z0 - 1, x1 + 1, z1 + 1, y + 4, s.tile || B.TILE_GRAY, w >= d ? 'x' : 'z');
  if (s.lantern) { set(x0 - 1, y + 1, z0 - 1, B.LANTERN); set(x1 + 1, y + 1, z1 + 1, B.LANTERN); }
}

/** 拱道门洞（axis:'x' 沿 x 向开洞于 z 处；'z' 反之） */
export function archway(set, x0, y0, z0, halfArch, h, axis = 'x') {
  if (axis === 'x') {
    for (let dx = -halfArch; dx <= halfArch; dx++) {
      const hh = Math.abs(dx) >= halfArch ? 1 : (Math.abs(dx) === halfArch - 1 ? h - 1 : h);
      for (let dy = 0; dy < hh; dy++) set(x0 + dx, y0 + dy, z0, B.AIR);
    }
  } else {
    for (let dz = -halfArch; dz <= halfArch; dz++) {
      const hh = Math.abs(dz) >= halfArch ? 1 : (Math.abs(dz) === halfArch - 1 ? h - 1 : h);
      for (let dy = 0; dy < hh; dy++) set(x0, y0 + dy, z0 + dz, B.AIR);
    }
  }
}

/** 佛塔
 * style: 'dayan' 楼阁式 | 'xiaoyan' 密檐式
 */
export function pagoda(set, cx, cz, style, rnd) {
  if (style === 'dayan') {
    const tiers = [[11, 5], [10, 5], [9, 5], [8, 4], [7, 4], [6, 4], [5, 3]];
    let y = 41;
    const baseR = 11;
    // 台基两重
    box(set, cx - baseR - 2, 40, cz - baseR - 2, cx + baseR + 2, 40, cz + baseR + 2, B.MARBLE);
    box(set, cx - baseR - 1, 41, cz - baseR - 1, cx + baseR + 1, 41, cz + baseR + 1, B.BRICK);
    y = 42;
    for (const [r, th] of tiers) {
      const x0 = cx - r, x1 = cx + r, z0 = cz - r, z1 = cz + r;
      for (let dy = 0; dy < th; dy++) {
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
          const edge = x === x0 || x === x1 || z === z0 || z === z1;
          const y2 = y + dy;
          if (edge) {
            let id = B.BRICK;
            if (dy === th - 1 || dy === th - 2) id = B.WINDOW;       // 券窗
            if (dy >= 2 && dy <= 4 && ((x === cx && z === z0) || (x === cx && z === z1) || (z === cz && x === x0) || (z === cz && x === x1))) id = B.AIR; // 券门
            set(x, y2, z, id);
          } else set(x, y2, z, B.AIR);
        }
      }
      // 檐口
      box(set, x0 - 1, y + th, z0 - 1, x1 + 1, y + th, z1 + 1, B.TILE_GRAY);
      set(x0 - 1, y + th + 1, z0 - 1, B.BRICK); set(x1 + 1, y + th + 1, z1 + 1, B.BRICK);
      y += th + 1;
    }
    set(cx, y, cz, B.GOLD); set(cx, y + 1, cz, B.GOLD);              // 塔刹
    return y + 2;
  } else {
    // 密檐：塔身一层高挑，其上密檐紧叠
    const baseR = 8;
    box(set, cx - baseR - 2, 40, cz - baseR - 2, cx + baseR + 2, 40, cz + baseR + 2, B.BRICK);
    let y = 41;
    const x0 = cx - baseR, x1 = cx + baseR, z0 = cz - baseR, z1 = cz + baseR;
    for (let dy = 0; dy < 7; dy++) {
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const edge = x === x0 || x === x1 || z === z0 || z === z1;
        let id = B.AIR;
        if (edge) id = (dy >= 1 && dy <= 4 && ((x === cx && z === z0) || (x === cx && z === z1))) ? B.AIR : B.BRICK;
        set(x, y + dy, z, id);
      }
    }
    y += 7;
    for (let i = 0; i < 11; i++) {
      const r = baseR - 1 - Math.floor(i * 0.6);
      box(set, cx - r, y, cz - r, cx + r, y, cz + r, B.BRICK);
      box(set, cx - r - 1, y + 1, cz - r - 1, cx + r + 1, y + 1, cz + r + 1, B.TILE_GRAY);
      y += 2;
    }
    set(cx, y, cz, B.GOLD);
    return y + 1;
  }
}

/** 亭（四柱攒尖） */
export function pavilion(set, cx, cz, y, tile = B.TILE_GRAY) {
  const x0 = cx - 2, x1 = cx + 2, z0 = cz - 2, z1 = cz + 2;
  box(set, x0, y, z0, x1, y, z1, B.SLAB);
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) box(set, x, y + 1, z, x, y + 3, z, B.LACQUER);
  box(set, x0, y + 4, z0, x1, y + 4, z1, B.PLANK);
  roofPyramid(set, x0, z0, x1, z1, y + 5, tile);
  set(cx, y + 1, cz, B.LANTERN);
}

/** 井 */
export function well(set, x, z) {
  box(set, x - 1, 40, z - 1, x + 1, 40, z + 1, B.GRANITE);
  set(x, 40, z, B.WATER);
  set(x - 1, 41, z - 1, B.WOOD); set(x + 1, 41, z + 1, B.WOOD);
  set(x - 1, 42, z - 1, B.WOOD); set(x + 1, 42, z + 1, B.WOOD);
}

/** 树 */
export function tree(set, x, y, z, type, rnd) {
  if (!rnd) rnd = mulberry32(seedOf(x | 0, y | 0, z | 0, 0x7Ee));
  const put = (dx, dy, dz, id) => set(x + dx, y + dy, z + dz, id);
  if (type === 'pine') {
    const h = 6 + (rnd() * 3 | 0);
    for (let i = 0; i < h; i++) put(0, i, 0, B.WOOD);
    for (let l = 0; l < 4; l++) {
      const r = 3 - l * 0.7;
      for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
        if (dx * dx + dz * dz <= r * r + rnd()) put(dx, h - 2 + l, dz, B.LEAF_PINE);
      }
    }
  } else if (type === 'willow') {
    const h = 5;
    for (let i = 0; i < h; i++) put(0, i, 0, B.WOOD);
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
      if (dx * dx + dz * dz <= 9) put(dx, h, dz, B.LEAF_WILLOW);
      if (dx * dx + dz * dz <= 4) put(dx, h + 1, dz, B.LEAF_WILLOW);
    }
    for (let dx = -3; dx <= 3; dx += 2) for (let dz = -3; dz <= 3; dz += 2)
      if (rnd() < 0.6) for (let s = 1; s <= 2 + (rnd() * 2 | 0); s++) put(dx, h - s, dz, B.LEAF_WILLOW);
  } else if (type === 'bamboo') {
    for (let i = 0; i < 9; i++) {
      const bx = (rnd() * 5 | 0) - 2, bz = (rnd() * 5 | 0) - 2;
      const h = 5 + (rnd() * 4 | 0);
      for (let s = 0; s < h; s++) set(x + bx, y + s, z + bz, B.BAMBOO);
    }
  } else {
    const leaf = {
      locust: B.LEAF_LOCUST, peach: B.LEAF_PEACH, apricot: B.LEAF_APRICOT,
      cherry: B.LEAF_CHERRY, plum: B.LEAF_PLUM, maple: B.LEAF_MAPLE,
    }[type] || B.LEAF_LOCUST;
    const h = type === 'locust' ? 5 + (rnd() * 2 | 0) : 3 + (rnd() * 2 | 0);
    for (let i = 0; i < h; i++) put(0, i, 0, B.WOOD);
    const r = type === 'locust' ? 3 : 2;
    for (let dx = -r - 1; dx <= r + 1; dx++) for (let dy = -2; dy <= 2; dy++) for (let dz = -r - 1; dz <= r + 1; dz++) {
      if (dx * dx + dy * dy * 1.6 + dz * dz <= (r + 0.6) * (r + 0.6) && rnd() < 0.82) put(dx, h + dy, dz, leaf);
    }
  }
}

/** 檐下灯笼串（两杆一线） */
export function lanternString(set, x0, z0, x1, z1, y, len) {
  const n = Math.max(2, Math.floor(len / 3));
  for (let x = x0, z = z0, i = 0; i <= n; i++, x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n) {
    const xi = Math.round(x), zi = Math.round(z);
    if (i % 3 === 0) { for (let p = 0; p < 3; p++) set(xi, y + p, zi, B.LAMP_POST); }
    else set(xi, y + 2, zi, B.LANTERN);
  }
}

/** 石拱桥（跨渠） */
export function bridge(set, cx, cz, axis, halfW, y = 40) {
  if (axis === 'x') {
    box(set, cx - halfW, y, cz - 1, cx + halfW, y, cz + 1, B.MARBLE);
    box(set, cx - halfW, y + 1, cz - 2, cx + halfW, y + 1, cz - 2, B.MARBLE);
    box(set, cx - halfW, y + 1, cz + 2, cx + halfW, y + 1, cz + 2, B.MARBLE);
  } else {
    box(set, cx - 1, y, cz - halfW, cx + 1, y, cz + halfW, B.MARBLE);
    box(set, cx - 2, y + 1, cz - halfW, cx - 2, y + 1, cz + halfW, B.MARBLE);
    box(set, cx + 2, y + 1, cz - halfW, cx + 2, y + 1, cz + halfW, B.MARBLE);
  }
}

/** 市肆摊棚 */
export function stall(set, x, z, rnd) {
  box(set, x, 40, z, x + 2, 40, z + 1, B.PLANK);
  set(x, 41, z, rnd() < 0.5 ? B.BRONZE : B.GOLD);
  for (const [dx, dz] of [[-1, -1], [3, -1], [-1, 2], [3, 2]]) {
    set(x + dx, 41, z + dz, B.WOOD); set(x + dx, 42, z + dz, B.WOOD);
  }
  box(set, x - 1, 43, z - 1, x + 3, 43, z + 2, rnd() < 0.6 ? B.SILK : B.THATCH);
  set(x - 1, 44, z - 1, B.BANNER);
}
