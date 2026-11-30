// Generates the home-screen icons (pixel-art Pizza-Man) as PNGs with no dependencies.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const PEPS = [[-2.2, -2.6], [-3.0, 2.0], [1.2, 3.3], [1.0, -3.6]];

function pizzaPixels() {
  const S = 13, mouth = 0.22 * Math.PI, px = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = x - 6, dy = y - 6, r = Math.hypot(dx, dy);
    let col = null;
    if (r <= 6.6) {
      const a = Math.atan2(dy, dx);
      if (!(Math.abs(a) < mouth && r > 0.6)) {
        if (r > 5.9) col = '#9a4f12';
        else if (r > 4.7) col = '#e08a2c';
        else {
          col = (x + y) % 5 === 0 && r > 2 ? '#f0a81c' : '#ffd23c';
          for (const [qx, qy] of PEPS) {
            const d = Math.hypot(dx - qx, dy - qy);
            if (d < 1.0) col = '#d42a1e';
            else if (d < 1.6 && col !== '#d42a1e') col = '#8e140e';
          }
        }
      }
    }
    px.push(col);
  }
  return px;
}

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, file) {
  const px = pizzaPixels();
  const cell = Math.floor((size * 0.78) / 13);
  const off = Math.floor((size - cell * 13) / 2);
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const gx = Math.floor((x - off) / cell), gy = Math.floor((y - off) / cell);
      let rgb = [0, 0, 0];
      if (gx >= 0 && gy >= 0 && gx < 13 && gy < 13 && px[gy * 13 + gx]) rgb = hex(px[gy * 13 + gx]);
      const i = y * (size * 3 + 1) + 1 + x * 3;
      raw[i] = rgb[0]; raw[i + 1] = rgb[1]; raw[i + 2] = rgb[2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  writeFileSync(file, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]));
}
png(180, 'public/apple-touch-icon.png');
png(192, 'public/icon-192.png');
png(512, 'public/icon-512.png');
