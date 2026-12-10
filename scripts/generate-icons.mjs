import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) {
    c = (c >>> 8) ^ crcTable[(c ^ buf[i]) & 0xff];
  }
  return (c ^ -1) >>> 0;
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function writePng(filePath, size, maskable = false) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const navy = [15, 42, 74, 255];
  const navyLight = [22, 58, 99, 255];
  const teal = [14, 159, 142, 255];
  const white = [255, 255, 255, 255];

  const scale = maskable ? 0.72 : 0.88;
  const cx = size / 2;
  const cy = size / 2;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      // Normalize coordinates to [-1, 1] scaled for safe zone
      const nx = (x - cx) / ((size / 2) * scale);
      const ny = (y - cy) / ((size / 2) * scale);

      let color = navy;
      // Shield shape
      const inShieldY = ny >= -0.72 && ny <= 0.76;
      const halfWidth = ny < 0.1 ? 0.64 : Math.max(0, 0.64 * (1 - ((ny - 0.1) / 0.68) ** 1.6));
      if (inShieldY && Math.abs(nx) <= halfWidth) {
        color = navyLight;
        if (Math.abs(nx) >= halfWidth - 0.06 || ny <= -0.66) {
          color = teal;
        }
      }
      // Academic book / chevron emblem inside shield
      if (ny >= -0.15 && ny <= 0.25 && Math.abs(nx) <= 0.36) {
        const arch = Math.abs(nx) * 0.18;
        if (ny >= -0.15 + arch && ny <= 0.22 + arch && Math.abs(nx) > 0.03) {
          color = white;
        }
      }
      // Top teal badge circle
      const dBadge = Math.hypot(nx, ny + 0.38);
      if (dBadge <= 0.14) {
        color = teal;
      }

      raw[idx] = color[0];
      raw[idx + 1] = color[1];
      raw[idx + 2] = color[2];
      raw[idx + 3] = color[3];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, png);
}

writePng(path.resolve('public/pwa-192x192.png'), 192, false);
writePng(path.resolve('public/pwa-512x512.png'), 512, false);
writePng(path.resolve('public/pwa-maskable-512x512.png'), 512, true);
writePng(path.resolve('public/apple-touch-icon.png'), 180, false);
console.log('Generated PWA PNG icons in public/');
