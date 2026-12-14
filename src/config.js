/**
 * config.js —— 全局常量与设定
 * 坐标约定：x 轴向东方(+), z 轴向南方(+)；y 轴向上。
 * 北面为 -z（宫城、大明宫方向），南面为 +z（明德门、终南山方向）。
 */

export const CHUNK = 16;        // 区块平面尺寸
export const HEIGHT = 128;      // 世界高度
export const SEA = 38;          // 水面高度（渭河/护城河/曲江）
export const GROUND = 40;       // 关中平原地面高度
export const BEDROCK = 1;       // 不可破坏基岩层
export const REACH = 6;         // 交互距离（格）

export const VIEW = { min: 4, max: 12, def: 7 };   // 视距（区块半径）
export const PLAYER = {
  width: 0.6, height: 1.8, eye: 1.62,
  walk: 4.3, sprint: 5.7, fly: 10.8, flySprint: 21.0,
  gravity: 26.5, jump: 8.4,
};

// ═══════════ 长安城总体规划（以真实长安为蓝本的比例化复刻）═══════════
// 外郭城墙外缘
export const CITY = {
  x0: -320, x1: 320,     // 东西约 640 格
  z0: -260, z1: 260,     // 南北约 520 格（真实长安 9.7km × 8.6km 的 1/15 缩尺）
  wall: 8,               // 城墙厚度
  wallH: 16,             // 城墙高度（不含女墙）
};

// 南北向大街（含朱雀大街 x=0）
export const AV_X = [-240, -180, -120, -60, 0, 60, 120, 180, 240];
// 东西向大街
export const AV_Z = [-150, -100, -50, 0, 50, 100, 150, 205];
export const ZHUGE_W = 15;    // 朱雀大街宽度（五道并行的御道格局）
export const AV_W = 9;        // 普通大街宽度

// 城门坐标（x 或 z 与墙线对应）
export const GATES = {
  south: [
    { name: '安化门', x: -240, arches: 3 },
    { name: '明德门', x: 0, arches: 5 },     // 长安正南门，五门道
    { name: '启夏门', x: 240, arches: 3 },
  ],
  north: [
    { name: '芳林门', x: -120, arches: 1 },
    { name: '玄武门', x: 0, arches: 3 },
    { name: '兴安门', x: 120, arches: 1 },
  ],
  east: [
    { name: '通化门', z: -160, arches: 1 },
    { name: '春明门', z: -30, arches: 3 },
    { name: '延兴门', z: 120, arches: 3 },
  ],
  west: [
    { name: '开远门', z: -160, arches: 1 },
    { name: '金光门', z: -30, arches: 3 },
    { name: '延平门', z: 120, arches: 3 },
  ],
};

// 宫城（太极宫）与皇城
export const PALACE = {
  gongcheng: { x0: -84, x1: 84, z0: -252, z1: -206 },   // 宫城
  huangcheng: { x0: -104, x1: 104, z0: -206, z1: -150 }, // 皇城
};

// 大明宫（城外东北 · 龙首原上）
export const DAMING = {
  x0: 110, x1: 272, z0: -368, z1: -244,
  ground: 48,           // 龙首原台地高度
  axisX: 191,
};

// 东市 / 西市（各占两列两行坊）
export const MARKETS = {
  east: { x0: 118, x1: 236, z0: 6, z1: 96 },
  west: { x0: -236, x1: -118, z0: 6, z1: 96 },
};

// 大慈恩寺（晋昌坊 · 东南）与曲江
export const CIEN = { x0: 248, x1: 308, z0: 104, z1: 146 };
export const QUJIANG = { x0: 196, x1: 312, z0: 154, z1: 256 };

// 十二时辰
export const SHICHEN = [
  ['子时', 23], ['丑时', 1], ['寅时', 3], ['卯时', 5],
  ['卯时', 5.5], ['辰时', 7], ['巳时', 9], ['午时', 11],
  ['未时', 13], ['申时', 15], ['酉时', 17], ['戌时', 19],
  ['亥时', 21],
];

export function shichenOf(t) {
  const h = ((t % 24) + 24) % 24;
  let best = SHICHEN[0][0], bd = 99;
  for (const [name, hh] of SHICHEN) {
    const d = Math.min(Math.abs(h - hh), Math.abs(h - hh + 24), Math.abs(h - hh - 24));
    if (d < bd) { bd = d; best = name; }
  }
  return best;
}

// 品质预设
export const QUALITY = {
  high: { shadows: true, shadowRes: 2048, shadowArea: 96, bloom: true, name: '高' },
  mid:  { shadows: true, shadowRes: 1024, shadowArea: 80, bloom: false, name: '中' },
  low:  { shadows: false, shadowRes: 512,  shadowArea: 64, bloom: false, name: '低' },
};
