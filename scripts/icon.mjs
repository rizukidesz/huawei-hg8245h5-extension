// Generates icons/icon{16,48,128}.png with the Node standard library only.
// Dark square with three white signal bars, drawn geometrically. Deterministic.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BG = [22, 32, 46, 255];
const FG = [255, 255, 255, 255];

const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function png(size) {
  const pad = Math.floor(size / 4);
  const bw = Math.max(1, Math.round(size / 10));
  const gap = Math.max(1, Math.round(size / 16));
  const x0 = Math.floor((size - (3 * bw + 2 * gap)) / 2);
  const base = size - pad;
  const maxH = size - 2 * pad;
  const heights = [0.35, 0.65, 1].map((f) => Math.max(1, Math.round(f * maxH)));

  const raw = Buffer.alloc(size * (1 + size * 4));
  for (let y = 0; y < size; y++) {
    raw[y * (1 + size * 4)] = 0;
    for (let x = 0; x < size; x++) {
      let px = BG;
      for (let b = 0; b < 3; b++) {
        const bx = x0 + b * (bw + gap);
        if (x >= bx && x < bx + bw && y >= base - heights[b] && y < base) px = FG;
      }
      const o = y * (1 + size * 4) + 1 + x * 4;
      raw[o] = px[0]; raw[o + 1] = px[1]; raw[o + 2] = px[2]; raw[o + 3] = px[3];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

mkdirSync(join(root, 'icons'), { recursive: true });
for (const size of [16, 48, 128]) {
  const file = join(root, 'icons', `icon${size}.png`);
  writeFileSync(file, png(size));
  console.log(`wrote ${file}`);
}
