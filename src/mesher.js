/**
 * mesher.js —— 区块网格化
 * 面剔除 · 顶点级环境光遮蔽（AO）· 发光面分离 · 水面独立几何 · 十字花木
 */

import * as THREE from 'three';
import { BLOCKS, B } from './blocks.js';
import { uvQuad } from './textures.js';

// 面定义：dir 法线；corners 为外侧视角下的左下/右下/右上/左上
const FACES = [
  { dir: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.68 },
  { dir: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.68 },
  { dir: [0, 1, 0], corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], shade: 1.0, top: true },
  { dir: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.52, bottom: true },
  { dir: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.84 },
  { dir: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.84 },
];

// 归一化对角面法线（十字花木用）
const N = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };

// 为每面预生成 AO 采样偏移（side1 / side2 / corner），按角点序
for (const f of FACES) {
  const [dx, dy, dz] = f.dir;
  const axis = dx !== 0 ? 0 : dy !== 0 ? 1 : 2;
  const p = (axis + 1) % 3, q = (axis + 2) % 3;
  f.ao = f.corners.map(c => {
    const ps = c[p] === 1 ? 1 : -1, qs = c[q] === 1 ? 1 : -1;
    const mk = (a, b) => {
      const o = [dx, dy, dz];
      if (a) o[p] += ps;
      if (b) o[q] += qs;
      return o;
    };
    return [mk(1, 0), mk(0, 1), mk(1, 1)];
  });
}

const AO_F = [0.5, 0.68, 0.85, 1.0];

class Bucket {
  constructor() { this.pos = []; this.uv = []; this.col = []; this.nor = []; this.idx = []; this.n = 0; }
  quad(p0, p1, p2, p3, uv0, uv1, uv2, uv3, cols, flip, normal = [0, 1, 0]) {
    const b = this, s = b.n;
    for (const p of [p0, p1, p2, p3]) { b.pos.push(p[0], p[1], p[2]); b.nor.push(normal[0], normal[1], normal[2]); }
    b.uv.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1], uv3[0], uv3[1]);
    for (const c of cols) b.col.push(c, c, c);
    if (flip) b.idx.push(s + 1, s + 2, s + 3, s + 1, s + 3, s + 0);
    else b.idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
    b.n += 4;
  }
  get empty() { return this.n === 0; }
}

/**
 * 将一个区块网格化。
 * get(x,y,z) 需覆盖本区块外扩 1 格的世界坐标。
 * 返回 { opaque, emissive, water } 三组原始数组（可为 null）。
 */
export function meshChunk(cx, cz, get) {
  const opaque = new Bucket(), emissive = new Bucket(), water = new Bucket();
  const x0 = cx * 16, z0 = cz * 16;

  for (let y = 0; y < 128; y++) {
    for (let lz = 0; lz < 16; lz++) {
      for (let lx = 0; lx < 16; lx++) {
        const wx = x0 + lx, wz = z0 + lz;
        const id = get(wx, y, wz);
        if (id === 0) continue;
        const bd = BLOCKS[id];

        // ── 水 ──
        if (bd.water) { emitWater(water, wx, y, wz, get); continue; }

        // ── 十字花木 ──
        if (bd.cross) {
          const { u0, v0, u1, v1 } = uvQuad(bd.top);
          const c = 0.96;
          const q = [
            [[wx, y, wz], [wx + 1, y, wz + 1], [wx + 1, y + 1, wz + 1], [wx, y + 1, wz]],
            [[wx + 1, y, wz], [wx, y, wz + 1], [wx, y + 1, wz + 1], [wx + 1, y + 1, wz]],
          ];
          const nrms = [N(-1, 0, 1), N(1, 0, 1)];
          for (let qi = 0; qi < 2; qi++) {
            const [a, b2, c2, d] = q[qi];
            const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
            opaque.quad(a, b2, c2, d, uvs[0], uvs[1], uvs[2], uvs[3], [c, c, c, c], false, nrms[qi]);
            opaque.quad(b2, a, d, c2, uvs[0], uvs[1], uvs[2], uvs[3], [c, c, c, c], false, nrms[qi]); // 背面
          }
          continue;
        }

        // ── 常规方块六面 ──
        for (let fi = 0; fi < 6; fi++) {
          const f = FACES[fi];
          const nx = wx + f.dir[0], ny = y + f.dir[1], nz = wz + f.dir[2];
          if (ny < 0 || ny > 127) continue;
          const nid = get(nx, ny, nz);
          if (nid !== 0) {
            const nb = BLOCKS[nid];
            if (nb.opaque) continue;
            if (nid === id && !bd.cutout) continue;      // 同类相邻（水/玻璃类）剔除
            if (nid === id && bd.cutout) continue;        // 叶叶相邻剔除（性能取舍）
            if (nb.cross) { /* 花草不遮挡 */ }
          }

          const key = f.top ? bd.top : f.bottom ? bd.bottom : bd.side;
          const { u0, v0, u1, v1 } = uvQuad(key);
          const glowFace = bd.glow === 1 || (bd.glow === 2 && f.top);
          const bucket = glowFace ? emissive : opaque;

          // 顶点 AO
          const cols = [], aoVals = [];
          for (let vi = 0; vi < 4; vi++) {
            const [s1o, s2o, co] = f.ao[vi];
            const s1 = solidAt(get, wx + s1o[0], y + s1o[1], wz + s1o[2]);
            const s2 = solidAt(get, wx + s2o[0], y + s2o[1], wz + s2o[2]);
            const cr = solidAt(get, wx + co[0], y + co[1], wz + co[2]);
            const ao = (s1 && s2) ? 0 : 3 - (s1 + s2 + cr);
            aoVals.push(ao);
            cols.push(glowFace ? 1.0 : Math.min(1, f.shade * AO_F[ao] + 0.02));
          }
          const flip = aoVals[0] + aoVals[2] < aoVals[1] + aoVals[3];
          const cs = f.corners;
          const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
          bucket.quad(
            [wx + cs[0][0], y + cs[0][1], wz + cs[0][2]],
            [wx + cs[1][0], y + cs[1][1], wz + cs[1][2]],
            [wx + cs[2][0], y + cs[2][1], wz + cs[2][2]],
            [wx + cs[3][0], y + cs[3][1], wz + cs[3][2]],
            uvs[0], uvs[1], uvs[2], uvs[3], cols, flip, f.dir
          );
        }
      }
    }
  }

  return {
    opaque: opaque.empty ? null : opaque,
    emissive: emissive.empty ? null : emissive,
    water: water.empty ? null : water,
  };
}

function solidAt(get, x, y, z) {
  if (y < 0 || y > 127) return 0;
  const id = get(x, y, z);
  return id !== 0 && BLOCKS[id].opaque ? 1 : 0;
}

function emitWater(bucket, wx, y, wz, get) {
  const H = 0.86; // 水面下沉
  const above = get(wx, y + 1, wz);
  const isTop = !BLOCKS[above]?.water;
  const topY = y + (isTop ? H : 1);

  const push = (pts, uvs, c, normal) => bucket.quad(pts[0], pts[1], pts[2], pts[3], uvs[0], uvs[1], uvs[2], uvs[3], [c, c, c, c], false, normal);

  // 顶面
  if (isTop) {
    const u = wx / 8, v = wz / 8, S = 2 / 8;
    push([[wx, topY, wz], [wx, topY, wz + 1], [wx + 1, topY, wz + 1], [wx + 1, topY, wz]],
      [[u, v], [u, v + S], [u + S, v + S], [u + S, v]], 1.0, [0, 1, 0]);
  }
  // 侧面
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nid = get(wx + dx, y, wz + dz);
    if (nid === 0 || (!BLOCKS[nid]?.opaque && !BLOCKS[nid]?.water)) {
      let p;
      if (dx === 1) p = [[wx + 1, y, wz + 1], [wx + 1, y, wz], [wx + 1, topY, wz], [wx + 1, topY, wz + 1]];
      else if (dx === -1) p = [[wx, y, wz], [wx, y, wz + 1], [wx, topY, wz + 1], [wx, topY, wz]];
      else if (dz === 1) p = [[wx, y, wz + 1], [wx + 1, y, wz + 1], [wx + 1, topY, wz + 1], [wx, topY, wz + 1]];
      else p = [[wx + 1, y, wz], [wx, y, wz], [wx, topY, wz], [wx + 1, topY, wz]];
      const uu = wx / 8, vv = wz / 8;
      push(p, [[uu, vv], [uu + 2 / 8, vv], [uu + 2 / 8, vv], [uu, vv]], 0.82, [dx, dz]);
    }
  }
  // 底面
  const below = get(wx, y - 1, wz);
  if (y > 0 && below === 0) {
    push([[wx, y, wz], [wx + 1, y, wz], [wx + 1, y, wz + 1], [wx, y, wz + 1]],
      [[0, 0], [0.25, 0], [0.25, 0.25], [0, 0.25]], 0.7, [0, -1, 0]);
  }
}

/** 由桶生成 BufferGeometry */
export function bucketGeometry(b) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b.nor), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b.uv), 2));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(b.col), 3));
  g.setIndex(b.idx);
  g.computeBoundingSphere();
  return g;
}
