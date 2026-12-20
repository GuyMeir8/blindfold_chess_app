// Draws the app icon (4x4 board with a blindfold band) as PNGs and an SVG.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
const BG = [20, 22, 27], D = [58, 63, 75], L = [120, 127, 143], BAND = [212, 162, 76];
function crc32(buf) { let c, crc = -1; for (const b of buf) { c = (crc ^ b) & 255; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ -1) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
function color(x, y) { // x,y in 0..1
  const b0 = 0.2, b1 = 0.8;
  if (y > 0.44 && y < 0.58 && x > 0.1 && x < 0.9) return BAND;
  if (x >= b0 && x < b1 && y >= b0 && y < b1) { const i = Math.floor((x - b0) / 0.15), j = Math.floor((y - b0) / 0.15); return (i + j) % 2 ? D : L; }
  return BG;
}
function png(size, file) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) { raw[y * (size * 3 + 1)] = 0; for (let x = 0; x < size; x++) { const c = color((x + 0.5) / size, (y + 0.5) / size); raw.set(c, y * (size * 3 + 1) + 1 + x * 3); } }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
png(192, 'public/icon-192.png'); png(512, 'public/icon-512.png'); png(180, 'public/apple-touch-icon.png');
let sq = ''; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) sq += `<rect x="${20 + i * 15}" y="${20 + j * 15}" width="15" height="15" fill="${(i + j) % 2 ? '#3a3f4b' : '#787f8f'}"/>`;
writeFileSync('public/icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="18" fill="#14161b"/>${sq}<rect x="10" y="44" width="80" height="14" rx="3" fill="#d4a24c"/></svg>`);
