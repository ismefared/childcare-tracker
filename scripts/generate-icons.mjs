// Generates deterministic PNG app icons without external image dependencies.
// Usage: node scripts/generate-icons.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PRIMARY = [0x6d, 0x45, 0xb5, 255];
const PRIMARY_DARK = [0x50, 0x31, 0x8c, 255];
const WHITE = [255, 255, 255, 255];
const TRANSPARENT = [0, 0, 0, 0];

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    c = crcTable[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crcBuffer = Buffer.alloc(4);
  crcBuffer.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crcBuffer]);
}

function encodePng(width, height, pixels) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    pixels.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function createCanvas(size) {
  const pixels = Buffer.alloc(size * size * 4);
  return {
    size,
    pixels,
    set(x, y, color) {
      if (x < 0 || y < 0 || x >= size || y >= size) return;
      const index = (y * size + x) * 4;
      pixels[index] = color[0];
      pixels[index + 1] = color[1];
      pixels[index + 2] = color[2];
      pixels[index + 3] = color[3];
    },
    get(x, y) {
      if (x < 0 || y < 0 || x >= size || y >= size) return TRANSPARENT;
      const index = (y * size + x) * 4;
      return [pixels[index], pixels[index + 1], pixels[index + 2], pixels[index + 3]];
    },
  };
}

function insideRoundedRect(px, py, x, y, width, height, radius) {
  const cx = x + width / 2;
  const cy = y + height / 2;
  const hw = width / 2;
  const hh = height / 2;
  const qx = Math.max(Math.abs(px - cx) - (hw - radius), 0);
  const qy = Math.max(Math.abs(py - cy) - (hh - radius), 0);
  return qx * qx + qy * qy <= radius * radius;
}

function fillRoundedRect(canvas, x, y, width, height, radius, color) {
  for (let py = Math.floor(y); py < Math.ceil(y + height); py += 1) {
    for (let px = Math.floor(x); px < Math.ceil(x + width); px += 1) {
      // 2x2 supersampling for smooth edges.
      let hits = 0;
      for (const ox of [0.25, 0.75]) {
        for (const oy of [0.25, 0.75]) {
          if (insideRoundedRect(px + ox, py + oy, x, y, width, height, radius)) hits += 1;
        }
      }
      if (hits === 0) continue;
      const coverage = hits / 4;
      if (coverage === 1) {
        canvas.set(px, py, color);
      } else {
        const under = canvas.get(px, py);
        const alpha = color[3] * coverage;
        const blend = alpha / 255;
        canvas.set(px, py, [
          Math.round(color[0] * blend + under[0] * (1 - blend)),
          Math.round(color[1] * blend + under[1] * (1 - blend)),
          Math.round(color[2] * blend + under[2] * (1 - blend)),
          Math.max(under[3], Math.round(alpha)),
        ]);
      }
    }
  }
}

function drawIcon(size, maskable = false) {
  const canvas = createCanvas(size);
  const scale = size / 512;

  if (maskable) {
    fillRoundedRect(canvas, 0, 0, size, size, 0, PRIMARY);
  } else {
    fillRoundedRect(canvas, 0, 0, size, size, 64 * scale, TRANSPARENT);
    fillRoundedRect(canvas, 0, 0, size, size, 112 * scale, PRIMARY);
  }

  const inset = maskable ? 128 : 96;
  const card = 512 - inset * 2;
  fillRoundedRect(
    canvas,
    inset * scale,
    inset * scale,
    card * scale,
    card * scale,
    72 * scale,
    WHITE,
  );

  // Heart-monitor style cross mark, kept inside the safe zone for maskable icons.
  const centerX = 256 * scale;
  const centerY = 256 * scale;
  const arm = (maskable ? 88 : 104) * scale;
  const thickness = (maskable ? 40 : 48) * scale;
  fillRoundedRect(
    canvas,
    centerX - arm,
    centerY - thickness / 2,
    arm * 2,
    thickness,
    thickness / 2,
    PRIMARY_DARK,
  );
  fillRoundedRect(
    canvas,
    centerX - thickness / 2,
    centerY - arm,
    thickness,
    arm * 2,
    thickness / 2,
    PRIMARY_DARK,
  );

  // Small accent dot to distinguish the tracker mark.
  fillRoundedRect(
    canvas,
    centerX + arm * 0.52,
    centerY + arm * 0.52,
    thickness * 0.9,
    thickness * 0.9,
    thickness * 0.45,
    PRIMARY,
  );

  return encodePng(size, size, canvas.pixels);
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'public/icons');
mkdirSync(outDir, { recursive: true });

writeFileSync(resolve(outDir, 'icon-192.png'), drawIcon(192, false));
writeFileSync(resolve(outDir, 'icon-512.png'), drawIcon(512, false));
writeFileSync(resolve(outDir, 'icon-maskable-512.png'), drawIcon(512, true));
writeFileSync(resolve(outDir, 'apple-touch-icon.png'), drawIcon(180, true));

console.log('Generated PWA icons in public/icons');
