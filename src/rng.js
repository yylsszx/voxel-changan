/**
 * rng.js —— 确定性随机与噪声
 * 一切世界生成皆由种子决定，同一种子必得同一长安。
 */

export const SEED = 20260614;

/** 32 位整点散列 → [0,1) */
export function hash2(x, y, s = SEED) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function hash3(x, y, z, s = SEED) {
  return hash2(Math.imul(x | 0, 31) + (z | 0) * 3, y | 0, s);
}

/** mulberry32 PRNG */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 由多个整数派生一个种子 */
export function seedOf(...ns) {
  let h = 0x9e3779b9;
  for (const n of ns) h = Math.imul(h ^ (n | 0), 0x85ebca6b) ^ (h >>> 13);
  return h >>> 0;
}

const smooth = (t) => t * t * (3 - 2 * t);

/** 二维值噪声 [0,1] */
export function noise2(x, y, s = SEED) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = smooth(xf), v = smooth(yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s);
  const c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** 分形噪声（fbm）[0,1] */
export function fbm(x, y, oct = 4, s = SEED) {
  let sum = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * noise2(x * f, y * f, s + i * 131);
    norm += amp; amp *= 0.5; f *= 2;
  }
  return sum / norm;
}

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
