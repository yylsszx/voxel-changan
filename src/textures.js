/**
 * textures.js —— 程序化纹理工厂
 * 全部贴图在运行时以 Canvas 逐像素绘制，零外部素材。
 * 图集 16×16 格（256 槽），NearestFilter 保持像素风。
 */

import { mulberry32 } from './rng.js';

const TILE = 16;            // 单贴图边长
const GRID = 16;             // 图集每行列数
const ATLAS = TILE * GRID;   // 256px

const css = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
const sh = (c, f) => [c[0] * f, c[1] * f, c[2] * f];

/** 每键一位画家。ctx 已被平移到该贴图原点。 */
const PAINTERS = {
  /* ── 地质 ── */
  grass_top(c, r) {
    base(c, r, [96, 138, 64]);
    for (let i = 0; i < 40; i++) c.fillStyle = css(...sh([106, 150, 70], 0.75 + r() * 0.55)), px(c, r() * 16 | 0, r() * 16 | 0);
    for (let i = 0; i < 10; i++) c.fillStyle = css(74, 118, 48), px(c, r() * 16 | 0, r() * 16 | 0);
  },
  grass_side(c, r) {
    base(c, r, [121, 88, 58]);
    for (let x = 0; x < 16; x++) {
      const h = 2 + (r() * 2.4 | 0);
      for (let y = 0; y < h; y++) { c.fillStyle = css(...sh([96, 138, 64], 0.85 + r() * 0.35)); px(c, x, y); }
    }
  },
  dirt(c, r) { base(c, r, [121, 88, 58], 0.16); speck(c, r, 14, [88, 62, 40]); },
  stone(c, r) {
    base(c, r, [116, 116, 120], 0.08);
    crack(c, r, [88, 88, 92], 3);
    speck(c, r, 8, [140, 140, 144]);
  },
  bedrock(c, r) { base(c, r, [52, 48, 44], 0.5); speck(c, r, 26, [28, 26, 24]); },
  sand(c, r) { base(c, r, [214, 198, 156], 0.07); speck(c, r, 10, [190, 172, 130]); },
  snow(c, r) { base(c, r, [236, 240, 246], 0.035); speck(c, r, 6, [252, 253, 255]); },

  /* ── 砖石 ── */
  brick(c, r) {
    c.fillStyle = css(88, 94, 100); c.fillRect(0, 0, 16, 16);   // 灰浆缝
    for (let row = 0; row < 4; row++) {
      const off = (row % 2) * 4;
      for (let col = -1; col < 3; col++) {
        const x = col * 8 + off, y = row * 4;
        const f = 0.9 + r() * 0.25;
        c.fillStyle = css(...sh([98, 112, 122], f));
        c.fillRect(x + 1, y + 1, 6, 2);
      }
    }
  },
  brick_carve(c, r) {
    PAINTERS.brick(c, r);
    c.strokeStyle = css(206, 190, 150, 0.9); c.lineWidth = 1;
    c.strokeRect(2.5, 2.5, 11, 11);
    c.strokeRect(4.5, 4.5, 7, 7);
    c.fillStyle = css(206, 190, 150); c.fillRect(7, 7, 2, 2);
  },
  rammed(c, r) {
    base(c, r, [176, 141, 96], 0.06);
    for (const y of [0, 4, 8, 12]) { c.fillStyle = css(...sh([150, 116, 76], 0.92)); c.fillRect(0, y, 16, 1); }
    speck(c, r, 12, [140, 106, 68]);
    c.fillStyle = css(196, 168, 124); c.fillRect(0, 5, 16, 1); c.fillRect(0, 9, 16, 1);
  },
  rammed_top(c, r) { base(c, r, [172, 136, 92], 0.07); speck(c, r, 10, [148, 112, 72]); },
  slab(c, r) {
    base(c, r, [158, 150, 134], 0.05);
    c.fillStyle = css(120, 112, 98);
    for (let i = 0; i < 17; i += 8) { c.fillRect(0, i, 16, 1); c.fillRect(i, 0, 1, 16); }
    c.fillStyle = css(...sh([170, 162, 146], 1.06));
    for (let y = 1; y < 16; y += 8) c.fillRect(1, y, 14, 1);
  },
  pebble(c, r) {
    base(c, r, [138, 128, 108], 0.1);
    for (let i = 0; i < 12; i++) {
      const x = r() * 13 | 0, y = r() * 13 | 0, f = 0.8 + r() * 0.5;
      c.fillStyle = css(...sh([150, 142, 126], f));
      c.fillRect(x + 1, y, 2, 1); c.fillRect(x, y + 1, 4, 2); c.fillRect(x + 1, y + 3, 2, 1);
    }
  },
  road(c, r) {
    base(c, r, [136, 108, 78], 0.09);
    for (const y of [3, 4, 11, 12]) { c.fillStyle = css(...sh([120, 94, 66], 0.95 + r() * 0.1)); c.fillRect(0, y, 16, 1); }
    speck(c, r, 8, [104, 80, 54]);
  },
  granite(c, r) { base(c, r, [130, 122, 116], 0.1); speck(c, r, 30, [92, 86, 80]); speck(c, r, 8, [160, 152, 146]); },
  marble(c, r) {
    base(c, r, [226, 224, 218], 0.03);
    c.strokeStyle = css(178, 182, 190, 0.7); c.lineWidth = 1;
    c.beginPath(); c.moveTo(2, 12); c.bezierCurveTo(6, 8, 4, 4, 9, 2); c.stroke();
    c.beginPath(); c.moveTo(10, 15); c.bezierCurveTo(12, 10, 14, 9, 15, 5); c.stroke();
  },
  plaster(c, r) { base(c, r, [214, 204, 182], 0.045); speck(c, r, 7, [190, 178, 152]); },

  /* ── 木作 ── */
  lacquer(c, r) {
    base(c, r, [154, 44, 32], 0.05);
    for (const x of [3, 7, 12]) { c.fillStyle = css(122, 30, 22); c.fillRect(x, 0, 1, 16); }
    c.fillStyle = css(184, 66, 46); c.fillRect(0, 0, 1, 16);
    c.fillStyle = css(200, 84, 58, 0.6); c.fillRect(5, 1, 1, 14);
  },
  wood(c, r) {
    base(c, r, [128, 94, 58], 0.07);
    for (const x of [2, 6, 10, 13]) { c.fillStyle = css(102, 72, 42); c.fillRect(x, 0, 1, 16); }
    c.fillStyle = css(146, 110, 70, 0.7); c.fillRect(8, 0, 1, 16);
  },
  plank(c, r) {
    base(c, r, [162, 126, 82], 0.05);
    c.fillStyle = css(118, 88, 54);
    for (let y = 3; y < 16; y += 4) c.fillRect(0, y, 16, 1);
    px(c, 4, 1); c.fillStyle = css(118, 88, 54); px(c, 11, 6); px(c, 6, 10); px(c, 13, 14);
  },
  door_top(c, r) { base(c, r, [104, 46, 32], 0.06); c.fillStyle = css(78, 32, 22); c.fillRect(0, 7, 16, 1); },
  door_red(c, r) {
    base(c, r, [150, 42, 30], 0.05);
    c.fillStyle = css(112, 28, 20); c.fillRect(0, 0, 1, 16); c.fillRect(15, 0, 1, 16); c.fillRect(7, 0, 1, 16); c.fillRect(8, 0, 1, 16);
    c.fillStyle = css(212, 168, 74);                       // 门钉纵横
    for (let y = 2; y < 16; y += 4) for (let x = 3; x < 16; x += 5) c.fillRect(x, y, 2, 2);
  },
  door_wood(c, r) {
    base(c, r, [136, 100, 62], 0.06);
    c.fillStyle = css(96, 66, 38); c.fillRect(5, 0, 1, 16); c.fillRect(10, 0, 1, 16); c.fillRect(0, 0, 16, 1);
    c.fillStyle = css(60, 58, 66); c.fillRect(2, 7, 2, 2); c.fillRect(12, 7, 2, 2);
  },
  window(c, r) {
    c.fillStyle = css(226, 196, 138); c.fillRect(0, 0, 16, 16);      // 暖窗纸
    for (let i = 0; i < 26; i++) { c.fillStyle = css(214, 182, 122); px(c, r() * 16 | 0, r() * 16 | 0); }
    c.fillStyle = css(66, 46, 32);                                    // 棂格
    for (const x of [0, 5, 10, 15]) c.fillRect(x, 0, 1, 16);
    for (const y of [0, 5, 10, 15]) c.fillRect(0, y, 16, 1);
    c.fillStyle = css(244, 218, 158, 0.9); c.fillRect(1, 1, 3, 3); c.fillRect(11, 11, 3, 3);
  },

  /* ── 瓦作 ── */
  tile_gray(c, r) { tileDraw(c, r, [88, 100, 108], [70, 80, 88]); },
  tile_gold(c, r) { tileDraw(c, r, [196, 158, 62], [150, 114, 40], true); },
  tile_green(c, r) { tileDraw(c, r, [66, 122, 88], [50, 96, 68]); },
  tile_blue(c, r) { tileDraw(c, r, [62, 92, 150], [46, 70, 120]); },

  /* ── 灯彩 ── */
  lantern(c, r) {
    c.fillStyle = css(196, 50, 36); c.fillRect(0, 0, 16, 16);
    for (const x of [2, 5, 8, 11, 13]) { c.fillStyle = css(158, 34, 24); c.fillRect(x, 1, 1, 14); }
    c.fillStyle = css(252, 196, 92); c.fillRect(3, 3, 10, 10);          // 内亮
    c.fillStyle = css(255, 226, 140); c.fillRect(6, 5, 4, 6);
    c.fillStyle = css(212, 160, 56); c.fillRect(0, 0, 16, 1); c.fillRect(0, 15, 16, 1);
    c.fillStyle = css(212, 160, 56); c.fillRect(7, 14, 2, 2);
  },
  lantern_top(c, r) {
    c.fillStyle = css(212, 160, 56); c.fillRect(0, 0, 16, 16);
    c.fillStyle = css(184, 128, 44); c.fillRect(3, 3, 10, 10);
    c.fillStyle = css(252, 196, 92); c.fillRect(6, 6, 4, 4);
  },
  palace_lamp(c, r) {
    c.fillStyle = css(178, 132, 44); c.fillRect(0, 0, 16, 16);
    c.fillStyle = css(252, 206, 100); c.fillRect(2, 2, 12, 12);
    c.fillStyle = css(196, 50, 36); c.fillRect(5, 5, 6, 6);
    c.fillStyle = css(255, 236, 160); c.fillRect(7, 7, 2, 2);
    c.fillStyle = css(120, 84, 28); c.fillRect(0, 0, 16, 1); c.fillRect(0, 15, 16, 1);
  },
  lamp_top(c, r) {
    c.fillStyle = css(60, 46, 32); c.fillRect(0, 0, 16, 16);
    c.fillStyle = css(255, 214, 110); c.fillRect(4, 4, 8, 8);
    c.fillStyle = css(255, 240, 180); c.fillRect(6, 6, 4, 4);
  },
  lamp_cap(c, r) {
    c.fillStyle = css(70, 54, 38); c.fillRect(0, 0, 16, 16);
    c.fillStyle = css(255, 214, 110); c.fillRect(5, 5, 6, 6);
  },
  pole(c, r) {
    c.fillStyle = css(64, 46, 30); c.fillRect(0, 0, 16, 16);
    c.fillStyle = css(88, 66, 44); c.fillRect(5, 0, 6, 16);
    c.fillStyle = css(44, 30, 20); c.fillRect(5, 3, 6, 1); c.fillRect(5, 12, 6, 1);
  },

  /* ── 旌旗 ── */
  banner(c, r) {
    c.clearRect(0, 0, 16, 16);
    c.fillStyle = css(178, 44, 32); c.fillRect(0, 0, 14, 16);
    for (let y = 0; y < 16; y++) { const w = 14 + Math.sin(y * 0.8) * 1.5; c.fillStyle = css(...sh([160, 36, 26], 0.92 + r() * 0.16)); c.fillRect(w - 1, y, 1, 1); }
    c.fillStyle = css(222, 170, 66); c.fillRect(0, 13, 14, 3);
    c.fillStyle = css(212, 160, 56); for (let y = 13; y < 16; y++) { px(c, 1 + r() * 12 | 0, y); }
  },
  banner_top(c, r) { c.fillStyle = css(150, 36, 26); c.fillRect(0, 0, 16, 16); c.fillStyle = css(120, 26, 18); c.fillRect(3, 3, 10, 10); },
  wine_flag(c, r) {
    c.clearRect(0, 0, 16, 16);
    c.fillStyle = css(38, 96, 108); c.fillRect(0, 0, 14, 16);
    c.fillStyle = css(232, 226, 208);
    c.beginPath(); c.arc(7, 8, 5, 0, Math.PI * 2); c.fill();
    c.fillStyle = css(24, 66, 76);
    c.font = 'bold 9px "Noto Serif SC","STSong",serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('酒', 7, 9);
    c.fillStyle = css(28, 78, 90); c.fillRect(0, 0, 1, 16);
  },
  silk(c, r) {
    const cols = [[196, 60, 44], [222, 172, 66], [66, 132, 96], [212, 130, 200]];
    for (let y = 0; y < 16; y++) {
      const i = ((y / 4 | 0) + 1) % 4;
      c.fillStyle = css(...sh(cols[i], 0.88 + r() * 0.24));
      c.fillRect(0, y, 16, 1);
    }
    c.fillStyle = css(255, 245, 220, 0.5); c.fillRect(3, 2, 1, 3); c.fillRect(9, 8, 1, 3);
  },

  /* ── 杂器 ── */
  drum(c, r) {
    base(c, r, [92, 60, 36], 0.07);
    for (const x of [1, 4, 7, 10, 13]) { c.fillStyle = css(64, 40, 24); c.fillRect(x, 0, 1, 16); }
    c.fillStyle = css(150, 40, 28); c.fillRect(0, 5, 16, 6);
    c.fillStyle = css(212, 160, 56); for (let x = 2; x < 16; x += 4) { c.fillRect(x, 7, 2, 2); }
  },
  drum_head(c, r) {
    base(c, r, [202, 172, 128], 0.05);
    c.strokeStyle = css(120, 90, 60, 0.8);
    c.beginPath(); c.arc(8, 8, 6.5, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(8, 8, 3.5, 0, Math.PI * 2); c.stroke();
  },
  bronze(c, r) {
    base(c, r, [96, 84, 58], 0.09);
    c.fillStyle = css(72, 88, 66); px(c, 2, 3); px(c, 13, 4); px(c, 5, 12);
    c.fillStyle = css(126, 112, 72);
    c.fillRect(0, 2, 16, 1); c.fillRect(0, 13, 16, 1);
    c.fillRect(2, 4, 1, 9); c.fillRect(13, 4, 1, 9);
    c.fillRect(5, 7, 2, 2); c.fillRect(9, 6, 2, 2);
  },
  gold(c, r) {
    base(c, r, [214, 168, 62], 0.08);
    c.fillStyle = css(252, 224, 120); c.fillRect(3, 2, 4, 1); c.fillRect(9, 9, 4, 1); px(c, 5, 12);
    c.fillStyle = css(160, 116, 36); c.fillRect(0, 15, 16, 1); c.fillRect(15, 0, 1, 16);
  },
  thatch(c, r) {
    base(c, r, [190, 160, 92], 0.09);
    for (let y = 0; y < 16; y += 3) {
      c.fillStyle = css(156, 128, 66);
      for (let x = 0; x < 16; x++) if ((x + y) % 5 === 0) c.fillRect(x, y, 1, 3);
    }
    c.fillStyle = css(120, 96, 50); c.fillRect(0, 15, 16, 1);
  },

  /* ── 田园 ── */
  paddy(c, r) {
    base(c, r, [96, 110, 84], 0.1);
    for (const x of [1, 4, 7, 10, 13]) for (let y = 1; y < 16; y += 3) {
      c.fillStyle = css(...sh([92, 150, 76], 0.8 + r() * 0.4)); c.fillRect(x, y, 1, 2);
    }
  },
  wheat(c, r) {
    base(c, r, [140, 108, 62], 0.09);
    for (const x of [0, 3, 6, 9, 12, 15]) for (let y = 0; y < 16; y += 4) {
      c.fillStyle = css(...sh([212, 172, 66], 0.85 + r() * 0.35)); c.fillRect(x, y + 1, 1, 2);
    }
  },
  mulberry(c, r) {
    base(c, r, [88, 108, 64], 0.1);
    for (let i = 0; i < 22; i++) { c.fillStyle = css(...sh([60, 108, 52], 0.8 + r() * 0.5)); px(c, r() * 16 | 0, r() * 16 | 0); }
  },
  veg(c, r) {
    base(c, r, [110, 84, 54], 0.08);
    for (const y of [2, 7, 12]) for (let x = 0; x < 16; x += 3) {
      c.fillStyle = css(...sh([96, 140, 60], 0.8 + r() * 0.4)); c.fillRect(x + (r() * 2 | 0), y, 2, 2);
    }
  },

  /* ── 花草（十字面 · 镂空） ── */
  lotus(c, r) {
    c.clearRect(0, 0, 16, 16);
    c.fillStyle = css(56, 122, 64); c.beginPath(); c.arc(5, 9, 4.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = css(46, 106, 56); c.beginPath(); c.arc(12, 5, 4, 0, Math.PI * 2); c.fill();
    c.fillStyle = css(72, 148, 80); c.fillRect(10, 7, 2, 2);
    c.fillStyle = css(228, 120, 158);
    for (const [x, y] of [[8, 4], [10, 5], [9, 7]]) { c.beginPath(); c.arc(x, y, 1.6, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = css(252, 214, 92); c.fillRect(9, 5, 1, 1);
  },
  reed(c, r) {
    c.clearRect(0, 0, 16, 16);
    for (const x of [2, 5, 8, 11, 13]) {
      const h = 8 + r() * 7 | 0;
      c.fillStyle = css(...sh([122, 148, 78], 0.8 + r() * 0.35)); c.fillRect(x, 15 - h, 1, h);
      c.fillStyle = css(...sh([152, 126, 74], 0.9 + r() * 0.2)); c.fillRect(x - 1, 15 - h - 1, 3, 2);
    }
  },
  peony(c, r) {
    c.clearRect(0, 0, 16, 16);
    c.fillStyle = css(64, 106, 56); c.fillRect(7, 8, 1, 8); c.fillRect(5, 11, 1, 3); c.fillRect(9, 10, 1, 4);
    c.fillStyle = css(46, 92, 48); c.fillRect(4, 13, 3, 1); c.fillRect(10, 12, 3, 1);
    c.fillStyle = css(206, 54, 74);
    for (const [x, y] of [[5, 5], [8, 3], [10, 6], [7, 7], [4, 8], [9, 8]]) { c.beginPath(); c.arc(x, y, 2.4, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = css(236, 100, 118); c.beginPath(); c.arc(7, 6, 2.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = css(252, 214, 92); c.fillRect(6, 5, 2, 2);
  },

  /* ── 树叶（镂空留隙） ── */
  leaf_locust(c, r) { leafDraw(c, r, [88, 136, 56], 30); },
  leaf_willow(c, r) {
    c.clearRect(0, 0, 16, 16);
    for (const x of [2, 5, 8, 11, 14]) {
      for (let y = 1; y < 16; y += 2) {
        if (r() < 0.24) continue;
        c.fillStyle = css(...sh([148, 186, 92], 0.8 + r() * 0.4));
        c.fillRect(x, y, 1, 2);
      }
    }
  },
  leaf_pine(c, r) { leafDraw(c, r, [40, 84, 52], 34, true); },
  leaf_peach(c, r) { blossom(c, r, [232, 138, 164], [88, 136, 56]); },
  leaf_apricot(c, r) { blossom(c, r, [240, 208, 216], [96, 142, 60]); },
  leaf_cherry(c, r) { blossom(c, r, [244, 158, 176], [92, 140, 58]); },
  leaf_plum(c, r) { blossom(c, r, [222, 92, 118], [70, 112, 52]); },
  leaf_maple(c, r) { leafDraw(c, r, [196, 84, 40], 26); },
  bamboo(c, r) {
    c.clearRect(0, 0, 16, 16);
    for (const x of [2, 6, 10, 14]) {
      c.fillStyle = css(...sh([96, 152, 72], 0.9 + r() * 0.25));
      c.fillRect(x, 0, 2, 16);
      c.fillStyle = css(64, 116, 52); c.fillRect(x, 4, 2, 1); c.fillRect(x, 11, 2, 1);
      c.fillStyle = css(...sh([80, 138, 64], 0.9 + r() * 0.3)); c.fillRect(x + 2, 5, 2, 1); c.fillRect(x - 2, 12, 2, 1);
    }
  },

  water(c, r) { base(c, r, [54, 108, 148], 0.08); },
};

/* ═══════════ 画家辅助函数 ═══════════ */

function px(c, x, y) { c.fillRect(x | 0, y | 0, 1, 1); }

function base(c, r, col, variance = 0.12) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const f = 1 - variance / 2 + r() * variance;
    c.fillStyle = css(...sh(col, f));
    c.fillRect(x, y, 1, 1);
  }
}

function speck(c, r, n, col) {
  c.fillStyle = css(...col);
  for (let i = 0; i < n; i++) c.fillRect(r() * 16 | 0, r() * 16 | 0, 1, 1);
}

function crack(c, r, col, n) {
  c.strokeStyle = css(...col, 0.8); c.lineWidth = 1;
  for (let i = 0; i < n; i++) {
    let x = r() * 16, y = r() * 16;
    c.beginPath(); c.moveTo(x, y);
    for (let s = 0; s < 3; s++) { x += (r() - 0.5) * 6; y += (r() - 0.5) * 6; c.lineTo(x, y); }
    c.stroke();
  }
}

function tileDraw(c, r, col, dark, sheen = false) {
  base(c, r, dark, 0.08);
  for (let row = 0; row < 4; row++) {
    const y = row * 4;
    for (let col2 = 0; col2 < 2; col2++) {
      const x = col2 * 8 + (row % 2) * 4;
      c.fillStyle = css(...sh(col, 0.92 + r() * 0.2));
      c.fillRect(x, y, 7, 3);
      c.fillStyle = css(...sh(col, 1.12));
      c.fillRect(x, y, 7, 1);
      if (sheen) { c.fillStyle = css(255, 244, 200, 0.24); c.fillRect(x + 1, y, 2, 1); }
    }
  }
}

function leafDraw(c, r, col, dots, dark = false) {
  c.clearRect(0, 0, 16, 16);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (r() < 0.18) continue;                      // 留出蓬松间隙
    const edge = (x < 2 || x > 13 || y < 2 || y > 13);
    if (edge && r() < 0.45) continue;
    const f = (dark ? 0.72 : 0.78) + r() * 0.5;
    c.fillStyle = css(...sh(col, f));
    c.fillRect(x, y, 1, 1);
  }
  for (let i = 0; i < dots; i++) { c.fillStyle = css(...sh(col, 1.28)); c.fillRect(r() * 16 | 0, r() * 16 | 0, 1, 1); }
}

function blossom(c, r, petal, leafCol) {
  c.clearRect(0, 0, 16, 16);
  for (let i = 0; i < 90; i++) {
    const x = r() * 16 | 0, y = r() * 16 | 0;
    const edge = (x < 2 || x > 13 || y < 2 || y > 13);
    if (edge && r() < 0.5) continue;
    c.fillStyle = css(...sh(leafCol, 0.8 + r() * 0.4));
    c.fillRect(x, y, 1, 1);
  }
  for (let i = 0; i < 9; i++) {
    const x = 2 + r() * 12, y = 2 + r() * 12;
    c.fillStyle = css(...sh(petal, 0.85 + r() * 0.3));
    c.fillRect(x, y, 2, 2);
    c.fillStyle = css(...sh(petal, 1.15));
    c.fillRect(x, y, 1, 1);
    if (r() < 0.5) { c.fillStyle = css(252, 240, 180); c.fillRect(x, y, 1, 1); }
  }
}

/* ═══════════ 图集构建 ═══════════ */

export const TEX_INDEX = {};     // 键 → 槽位
export const AVG_COLOR = {};     // 键 → [r,g,b]
let dataURL = null;

export function buildAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS; canvas.height = ATLAS;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const keys = Object.keys(PAINTERS);
  keys.forEach((key, i) => {
    TEX_INDEX[key] = i;
    const tx = (i % GRID) * TILE, ty = (i / GRID | 0) * TILE;
    ctx.save(); ctx.translate(tx, ty);
    PAINTERS[key](ctx, mulberry32(0xC0FFEE + i * 7919));
    ctx.restore();
    // 计算平均色（供粒子 / 图标底色）
    const img = ctx.getImageData(tx, ty, TILE, TILE).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let p = 0; p < img.length; p += 4) {
      if (img[p + 3] < 40) continue;
      r += img[p]; g += img[p + 1]; b += img[p + 2]; n++;
    }
    AVG_COLOR[key] = n ? [r / n, g / n, b / n] : [128, 128, 128];
  });
  dataURL = canvas.toDataURL();
  return canvas;
}

export function atlasDataURL() { return dataURL; }

/** 某贴图四角 UV（半像素内缩防渗色） */
export function uvQuad(key) {
  const i = TEX_INDEX[key];
  const inset = 0.5 / ATLAS;
  const u0 = (i % GRID) / GRID, v0 = 1 - ((i / GRID | 0) + 1) / GRID;
  return { u0: u0 + inset, v0: v0 + inset, u1: u0 + 1 / GRID - inset, v1: v0 + 1 / GRID - inset };
}

/** 水面专用贴图（32×32，随时间滚动） */
export function buildWaterCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 32; canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const r = mulberry32(0x51EA);
  ctx.fillStyle = 'rgb(52,104,142)'; ctx.fillRect(0, 0, 32, 32);
  for (let i = 0; i < 120; i++) {
    const f = 0.85 + r() * 0.35;
    ctx.fillStyle = `rgba(${52 * f | 0},${104 * f | 0},${142 * f | 0},0.8)`;
    ctx.fillRect(r() * 32 | 0, r() * 32 | 0, 2, 1);
  }
  ctx.strokeStyle = 'rgba(190,220,240,0.22)'; ctx.lineWidth = 1;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    let x = r() * 32, y = r() * 32;
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) { x += 3 + r() * 4; y += (r() - 0.5) * 4; ctx.lineTo(x % 32, y); }
    ctx.stroke();
  }
  return canvas;
}
