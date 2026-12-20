// Renders the PWA icons (PNG) from the favicon's shapes using only Node built-ins (zlib + a tiny rasteriser).
// Run: node scripts/make-icons.mjs   → public/icons/*.png
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
mkdirSync(OUT, { recursive: true });

// ---- PNG encoder ----
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---- geometry in the favicon's 64×64 space ----
const cubic = (p0, p1, p2, p3, n = 16) => Array.from({ length: n }, (_, i) => {
  const t = (i + 1) / n, u = 1 - t;
  return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
});
// favicon: M32 8 L52 16 V32 C52 44 43 53 32 57 C21 53 12 44 12 32 V16 Z
const SHIELD = [[32, 8], [52, 16], [52, 32], ...cubic([52, 32], [52, 44], [43, 53], [32, 57]), ...cubic([32, 57], [21, 53], [12, 44], [12, 32]), [12, 16], [32, 8]];
const CHEVRON = [[26, 42], [32, 22], [38, 42]];
const segDist = (px, py, [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
const polyDist = (px, py, pts) => { let d = Infinity; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segDist(px, py, pts[i], pts[i + 1])); return d; };
const inRoundRect = (x, y, s, r) => { const cx = Math.max(r, Math.min(s - r, x)), cy = Math.max(r, Math.min(s - r, y)); return Math.hypot(x - cx, y - cy) <= r; };

const BG = [0x0b, 0x0f, 0x14], FG = [0xe6, 0xed, 0xf3], G0 = [0x56, 0xb4, 0xe9], G1 = [0x00, 0x9e, 0x73];

/** @param size px  @param scale content scale (1 = favicon layout, <1 leaves a safe zone)  @param rounded transparent corners */
function render(size, { scale = 1, rounded = true } = {}) {
  const buf = Buffer.alloc(size * size * 4);
  const SS = 4; // 4×4 supersampling
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const X = ((x + (sx + 0.5) / SS) / size) * 64, Y = ((y + (sy + 0.5) / SS) / size) * 64;
      if (rounded && !inRoundRect(X, Y, 64, 16)) continue;
      // content coordinates (scaled around the centre)
      const cx = 32 + (X - 32) / scale, cy = 32 + (Y - 32) / scale;
      let c = BG;
      if (polyDist(cx, cy, SHIELD) <= 2.5) { const t = Math.max(0, Math.min(1, (cx + cy - 20) / 88)); c = G0.map((v, i) => v + (G1[i] - v) * t); }
      if (polyDist(cx, cy, CHEVRON) <= 2) c = FG;
      r += c[0]; g += c[1]; b += c[2]; a += 255;
    }
    const n = SS * SS, i = (y * size + x) * 4;
    const cov = a / 255;
    buf[i] = cov ? r / cov : 0; buf[i + 1] = cov ? g / cov : 0; buf[i + 2] = cov ? b / cov : 0; buf[i + 3] = a / n;
  }
  return png(size, size, buf);
}

const jobs = [
  ['icon-192.png', 192, {}],
  ['icon-512.png', 512, {}],
  ['maskable-192.png', 192, { scale: 0.72, rounded: false }],
  ['maskable-512.png', 512, { scale: 0.72, rounded: false }],
  ['apple-touch-icon.png', 180, { scale: 0.86, rounded: false }],
];
for (const [name, size, opt] of jobs) {
  const data = render(size, opt);
  writeFileSync(join(OUT, name), data);
  console.log(`${name} ${size}×${size} ${data.length} bytes`);
}
