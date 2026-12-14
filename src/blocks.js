/**
 * blocks.js —— 方块注册表
 * flags:
 *   solid      有碰撞
 *   opaque     不透明（用于面剔除与 AO）
 *   cutout     带镂空纹理
 *   cross      十字形花草（双对角面）
 *   glow       0 无 / 1 全面发光 / 2 仅顶面发光
 *   water      液态
 *   unbreakable 不可破坏
 * faces: { top, side, bottom } 纹理键（缺省同 side）
 */

export const B = {
  AIR: 0, BEDROCK: 1, STONE: 2, DIRT: 3, GRASS: 4, SAND: 5, SNOW: 6,
  BRICK: 7, RAMMED: 8, BRICK_CARVE: 9, SLAB: 10, PEBBLE: 11, ROAD: 12, GRANITE: 13, MARBLE: 14,
  PLASTER: 15, LACQUER: 16, WOOD: 17, PLANK: 18,
  TILE_GRAY: 19, TILE_GOLD: 20, TILE_GREEN: 21, TILE_BLUE: 22,
  DOOR_RED: 23, DOOR_WOOD: 24, WINDOW: 25,
  LANTERN: 26, PALACE_LAMP: 27, LAMP_POST: 28,
  BANNER: 29, WINE_FLAG: 30, SILK: 31,
  DRUM: 32, BRONZE: 33, GOLD: 34, THATCH: 35,
  PADDY: 36, WHEAT: 37, MULBERRY: 38, VEG: 39,
  LOTUS: 40, REED: 41, PEONY: 42,
  LEAF_LOCUST: 43, LEAF_WILLOW: 44, LEAF_PINE: 45, LEAF_PEACH: 46,
  LEAF_APRICOT: 47, LEAF_CHERRY: 48, LEAF_PLUM: 49, LEAF_MAPLE: 50, BAMBOO: 51,
  WATER: 52,
};

export const BLOCKS = [];
function reg(id, name, faces, flags = {}) {
  BLOCKS[id] = {
    id, name,
    top: faces[0], side: faces[1], bottom: faces[2] ?? faces[1],
    solid: flags.solid !== false,
    opaque: flags.opaque !== false,
    cutout: !!flags.cutout,
    cross: !!flags.cross,
    glow: flags.glow || 0,
    water: !!flags.water,
    unbreakable: !!flags.unbreakable,
    placeable: flags.placeable !== false,
  };
}

// ── 地质 ──
reg(B.AIR, '空气', ['air', 'air'], { solid: false, opaque: false, placeable: false });
reg(B.BEDROCK, '基岩', ['bedrock', 'bedrock'], { unbreakable: true, placeable: false });
reg(B.STONE, '岩石', ['stone', 'stone']);
reg(B.DIRT, '泥土', ['dirt', 'dirt']);
reg(B.GRASS, '草方块', ['grass_top', 'grass_side', 'dirt']);
reg(B.SAND, '河沙', ['sand', 'sand']);
reg(B.SNOW, '积雪', ['snow', 'snow']);

// ── 营造之材 ──
reg(B.BRICK, '青砖', ['brick', 'brick']);
reg(B.RAMMED, '夯土', ['rammed_top', 'rammed', 'rammed']);
reg(B.BRICK_CARVE, '砖雕', ['brick_carve', 'brick_carve']);
reg(B.SLAB, '石板', ['slab', 'slab']);
reg(B.PEBBLE, '卵石径', ['pebble', 'pebble']);
reg(B.ROAD, '素土路面', ['road', 'road']);
reg(B.GRANITE, '花岗岩', ['granite', 'granite']);
reg(B.MARBLE, '汉白玉', ['marble', 'marble']);
reg(B.PLASTER, '石灰粉壁', ['plaster', 'plaster']);
reg(B.LACQUER, '朱漆柱', ['lacquer', 'lacquer']);
reg(B.WOOD, '素木柱', ['wood', 'wood']);
reg(B.PLANK, '木板', ['plank', 'plank']);

// ── 瓦作 ──
reg(B.TILE_GRAY, '青灰瓦', ['tile_gray', 'tile_gray']);
reg(B.TILE_GOLD, '金琉璃瓦', ['tile_gold', 'tile_gold']);
reg(B.TILE_GREEN, '翠琉璃瓦', ['tile_green', 'tile_green']);
reg(B.TILE_BLUE, '靛琉璃瓦', ['tile_blue', 'tile_blue']);

// ── 门窗 ──
reg(B.DOOR_RED, '朱红大门', ['door_top', 'door_red', 'door_top']);
reg(B.DOOR_WOOD, '木门', ['door_top', 'door_wood', 'door_top']);
reg(B.WINDOW, '窗棂', ['plank', 'window', 'plank']);

// ── 灯彩 ──
reg(B.LANTERN, '红灯笼', ['lantern_top', 'lantern', 'lantern_top'], { opaque: false, cutout: true, glow: 1 });
reg(B.PALACE_LAMP, '鎏金宫灯', ['lamp_top', 'palace_lamp', 'lamp_top'], { opaque: false, cutout: true, glow: 1 });
reg(B.LAMP_POST, '灯杆', ['lamp_cap', 'pole', 'plank'], { opaque: false, cutout: true, glow: 2 });

// ── 旌旗彩楼 ──
reg(B.BANNER, '赤色幡旗', ['banner_top', 'banner', 'banner_top'], { solid: false, opaque: false, cutout: true });
reg(B.WINE_FLAG, '青幡酒旗', ['banner_top', 'wine_flag', 'banner_top'], { solid: false, opaque: false, cutout: true });
reg(B.SILK, '彩绸', ['silk', 'silk', 'silk'], { solid: false, opaque: false, cutout: true });

// ── 杂器 ──
reg(B.DRUM, '鼍鼓', ['drum_head', 'drum', 'drum_head']);
reg(B.BRONZE, '青铜鼎', ['bronze', 'bronze']);
reg(B.GOLD, '赤金块', ['gold', 'gold']);
reg(B.THATCH, '茅草顶', ['thatch', 'thatch']);

// ── 田园 ──
reg(B.PADDY, '稻畦', ['paddy', 'dirt', 'dirt']);
reg(B.WHEAT, '麦垄', ['wheat', 'dirt', 'dirt']);
reg(B.MULBERRY, '桑田', ['mulberry', 'dirt', 'dirt']);
reg(B.VEG, '菜畦', ['veg', 'dirt', 'dirt']);

// ── 花木 ──
reg(B.LOTUS, '荷叶', ['lotus', 'lotus'], { solid: false, opaque: false, cutout: true, cross: true });
reg(B.REED, '芦苇', ['reed', 'reed'], { solid: false, opaque: false, cutout: true, cross: true });
reg(B.PEONY, '牡丹', ['peony', 'peony'], { solid: false, opaque: false, cutout: true, cross: true });

// ── 树叶（不透明体积，配镂空边纹理更蓬松）──
reg(B.LEAF_LOCUST, '槐叶', ['leaf_locust', 'leaf_locust'], { cutout: true });
reg(B.LEAF_WILLOW, '柳叶', ['leaf_willow', 'leaf_willow'], { cutout: true });
reg(B.LEAF_PINE, '松针', ['leaf_pine', 'leaf_pine'], { cutout: true });
reg(B.LEAF_PEACH, '桃花', ['leaf_peach', 'leaf_peach'], { cutout: true });
reg(B.LEAF_APRICOT, '杏花', ['leaf_apricot', 'leaf_apricot'], { cutout: true });
reg(B.LEAF_CHERRY, '樱花', ['leaf_cherry', 'leaf_cherry'], { cutout: true });
reg(B.LEAF_PLUM, '梅枝', ['leaf_plum', 'leaf_plum'], { cutout: true });
reg(B.LEAF_MAPLE, '丹枫', ['leaf_maple', 'leaf_maple'], { cutout: true });
reg(B.BAMBOO, '青竹', ['bamboo', 'bamboo'], { cutout: true, solid: false, opaque: false });

// ── 水 ──
reg(B.WATER, '水', ['water', 'water'], { solid: false, opaque: false, water: true, placeable: false });

export const isSolid = (id) => id !== 0 && BLOCKS[id].solid;
export const isOpaque = (id) => id !== 0 && BLOCKS[id].opaque;
export const isPlaceable = (id) => id !== 0 && BLOCKS[id].placeable;

/** 物品栏展示顺序（主题分组） */
export const INV_ORDER = [
  B.RAMMED, B.BRICK, B.BRICK_CARVE, B.GRANITE, B.MARBLE, B.SLAB, B.PEBBLE, B.ROAD, B.PLASTER,
  B.LACQUER, B.WOOD, B.PLANK, B.DOOR_RED, B.DOOR_WOOD, B.WINDOW,
  B.TILE_GRAY, B.TILE_GOLD, B.TILE_GREEN, B.TILE_BLUE, B.THATCH,
  B.LANTERN, B.PALACE_LAMP, B.LAMP_POST, B.BANNER, B.WINE_FLAG, B.SILK,
  B.DRUM, B.BRONZE, B.GOLD,
  B.PADDY, B.WHEAT, B.MULBERRY, B.VEG, B.LOTUS, B.REED, B.PEONY,
  B.LEAF_LOCUST, B.LEAF_WILLOW, B.LEAF_PINE, B.LEAF_PEACH, B.LEAF_APRICOT,
  B.LEAF_CHERRY, B.LEAF_PLUM, B.LEAF_MAPLE, B.BAMBOO,
  B.GRASS, B.DIRT, B.STONE, B.SAND, B.SNOW,
];

export const DEFAULT_HOTBAR = [B.RAMMED, B.BRICK, B.LACQUER, B.PLANK, B.TILE_GRAY, B.TILE_GOLD, B.MARBLE, B.LANTERN, B.LEAF_CHERRY];
