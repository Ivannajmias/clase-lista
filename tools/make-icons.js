// Genera los íconos PNG de la app sin dependencias: node tools/make-icons.js
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const OUT = path.join(__dirname, '..', 'icons');
const BG = [[244, 196, 148], [226, 115, 63]], INK = [59, 47, 42], WHITE = [255, 251, 245];
// Figura en sentadilla, en coordenadas 0..1: [x1, y1, x2, y2, grosor, color]
const SEGS = [
  [0.40, 0.60, 0.50, 0.40, 0.075, WHITE], [0.40, 0.60, 0.61, 0.62, 0.05, INK], [0.61, 0.62, 0.55, 0.80, 0.05, INK],
  [0.55, 0.80, 0.63, 0.80, 0.05, INK], [0.50, 0.41, 0.74, 0.43, 0.045, INK],
];
const HEAD = [0.545, 0.285, 0.075];

const dist = (px, py, [x1, y1, x2, y2]) => {
  const dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data]), crc = Buffer.alloc(4);
  len.writeUInt32BE(data.length); crc.writeUInt32BE(zlib.crc32(body));
  return Buffer.concat([len, body, crc]);
};

function png(size) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, k = (u + v) / 2;
    let col = BG[0].map((c, i) => c + (BG[1][i] - c) * k);
    for (const s of SEGS) if (dist(u, v, s) < s[4] / 2) col = s[5];
    if (Math.hypot(u - HEAD[0], v - HEAD[1]) < HEAD[2]) col = INK;
    raw.set(col.map(Math.round), y * (size * 3 + 1) + 1 + x * 3);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

fs.mkdirSync(OUT, { recursive: true });
for (const s of [180, 192, 512]) fs.writeFileSync(path.join(OUT, `icon-${s}.png`), png(s));
console.log('Íconos generados en', OUT);
