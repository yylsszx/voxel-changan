/** tools/pngstat.mjs —— 零依赖 PNG 解码：统计 + ASCII 预览（诊断用）
 *  用法： node tools/pngstat.mjs <file.png> [ascii行数]
 */
import { readFileSync } from 'fs';
import { inflateSync } from 'zlib';

export function decodePNG(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('非 PNG');
  let pos = 8, w = 0, h = 0, bitDepth = 0, colorType = 0, idat = [];
  let palette = null, trns = null;
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  const stride = Math.ceil((w * ch * bitDepth) / 8);
  const out = Buffer.alloc(w * h * 3);
  let prev = Buffer.alloc(stride);
  let p = 0;
  for (let y = 0; y < h; y++) {
    const filter = raw[p++];
    const line = raw.subarray(p, p + stride); p += stride;
    const cur = Buffer.from(line);
    for (let i = 0; i < stride; i++) {
      const a = i >= (colorType === 3 || colorType === 0 ? Math.ceil(bitDepth / 8) : ch * (bitDepth / 8) || 1) && i >= ch ? cur[i - ch] : 0;
      const b = prev[i];
      const c = i >= ch ? prev[i - ch] : 0;
      let v = cur[i];
      if (filter === 1) v = (v + a) & 0xff;
      else if (filter === 2) v = (v + b) & 0xff;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      }
      cur[i] = v;
    }
    prev = cur;
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 3, s = x * ch;
      if (colorType === 6 || colorType === 2) {
        out[o] = cur[s]; out[o + 1] = cur[s + 1]; out[o + 2] = cur[s + 2];
      } else if (colorType === 0) {
        const g = cur[x]; out[o] = out[o + 1] = out[o + 2] = g;
      } else if (colorType === 3) {
        const idx = cur[x] * 3;
        out[o] = palette[idx]; out[o + 1] = palette[idx + 1]; out[o + 2] = palette[idx + 2];
      } else if (colorType === 4) {
        const g = cur[s]; out[o] = out[o + 1] = out[o + 2] = g;
      }
    }
  }
  return { w, h, data: out };
}

if (import.meta.url === `file://${process.argv[1]}`) { const file = process.argv[2];
const rows = +(process.argv[3] || 24);
const { w, h, data } = decodePNG(readFileSync(file));

let mean = 0, n = 0, colored = 0, bright = 0, dark = 0;
for (let i = 0; i < w * h; i++) {
  const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
  const l = (r + g + b) / 3;
  mean += l; n++;
  if (Math.max(r, g, b) - Math.min(r, g, b) > 28) colored++;
  if (l > 220) bright++;
  if (l < 12) dark++;
}
mean /= n;
console.log(`尺寸 ${w}x${h} · 均值 ${mean.toFixed(1)} · 彩色 ${(colored / n * 100).toFixed(1)}% · 高光 ${(bright / n * 100).toFixed(2)}% · 死黑 ${(dark / n * 100).toFixed(1)}%`);

const cols = Math.round(rows * (w / h) / 2);
const chars = ' .:-=+*#%@';
for (let ry = 0; ry < rows; ry++) {
  let line = '';
  for (let rx = 0; rx < cols; rx++) {
    let acc = 0, cnt = 0;
    const x0 = Math.floor(rx * w / cols), x1 = Math.floor((rx + 1) * w / cols);
    const y0 = Math.floor(ry * h / rows), y1 = Math.floor((ry + 1) * h / rows);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * 3;
      acc += (data[i] + data[i + 1] + data[i + 2]) / 3; cnt++;
    }
    const v = acc / cnt / 255;
    line += chars[Math.min(9, v * 10 | 0)];
  }
  console.log(line);
}
}
