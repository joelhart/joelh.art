import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const iconsDir = path.resolve(__dirname, '../icons');

fs.mkdirSync(iconsDir, { recursive: true });

// Minimal pure-Node PNG encoder using zlib
function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgbaBuffer) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter type None
    rgbaBuffer.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function mixColor(bg, fg, t) {
  const c = Math.max(0, Math.min(1, t));
  return [
    Math.round(bg[0] * (1 - c) + fg[0] * c),
    Math.round(bg[1] * (1 - c) + fg[1] * c),
    Math.round(bg[2] * (1 - c) + fg[2] * c),
    255,
  ];
}

// Draw a letter J and H or cool arcade symbols
function renderIconPNG(size, { maskable = false, opaque = false } = {}) {
  const buf = Buffer.alloc(size * size * 4);

  const bgTop = [15, 23, 42, 255];     // #0f172a
  const bgBottom = [2, 6, 23, 255];    // #020617
  const amber = [245, 158, 11, 255];   // #f59e0b
  const amberLt = [252, 211, 77, 255]; // #fde047
  const cyan = [56, 189, 248, 255];    // #38bdf8

  const contentScale = maskable ? 0.70 : 0.88;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = ((x + 0.5) / size) * 2 - 1;
      const ny = ((y + 0.5) / size) * 2 - 1;

      // Radial/linear gradient background
      const distFromCenter = Math.hypot(nx, ny);
      let tBg = (ny + 1) * 0.5;
      let color = [
        Math.round(bgTop[0] * (1 - tBg) + bgBottom[0] * tBg),
        Math.round(bgTop[1] * (1 - tBg) + bgBottom[1] * tBg),
        Math.round(bgTop[2] * (1 - tBg) + bgBottom[2] * tBg),
        255
      ];

      if (!maskable && !opaque) {
        // iOS squircle clip mask approx
        const sq = Math.max(Math.abs(nx), Math.abs(ny));
        const cornerDist = Math.hypot(Math.max(0, Math.abs(nx) - 0.65), Math.max(0, Math.abs(ny) - 0.65));
        if (sq > 0.92 || (Math.abs(nx) > 0.65 && Math.abs(ny) > 0.65 && cornerDist > 0.27)) {
          color = [0, 0, 0, 0];
        }
      }

      if (color[3] > 0) {
        // Add a cool glowing center aura
        const aura = Math.max(0, 1 - distFromCenter * 1.2);
        color = mixColor(color, amber, aura * 0.18);

        // Draw 'JH' Monogram or Arcade Game Motif
        const gx = nx / contentScale;
        const gy = ny / contentScale;

        // J shape on left side (-0.35), H shape on right side (+0.35)
        // Let's render a stylish Arcade Joystick + 'JH' badge
        // Joystick base
        const baseDist = Math.hypot(gx, gy - 0.35);
        if (baseDist < 0.22) {
          color = mixColor(color, [51, 65, 85, 255], 0.9);
        }
        // Joystick stick
        const stickDist = Math.abs(gx);
        if (stickDist < 0.05 && gy > -0.15 && gy < 0.35) {
          color = mixColor(color, cyan, 0.9);
        }
        // Joystick ball top
        const ballDist = Math.hypot(gx, gy + 0.20);
        if (ballDist < 0.16) {
          const ballGrad = (gy + 0.35) * 1.5;
          color = mixColor(color, amberLt, Math.max(0, Math.min(1, ballGrad)));
        }

        // Arcade buttons bottom right / left
        const btn1 = Math.hypot(gx - 0.45, gy + 0.3);
        const btn2 = Math.hypot(gx - 0.25, gy + 0.42);
        if (btn1 < 0.09) color = mixColor(color, [239, 68, 68, 255], 0.95); // red button
        if (btn2 < 0.09) color = mixColor(color, [59, 130, 246, 255], 0.95); // blue button
      }

      const idx = (y * size + x) * 4;
      buf[idx] = color[0];
      buf[idx + 1] = color[1];
      buf[idx + 2] = color[2];
      buf[idx + 3] = color[3];
    }
  }

  return encodePNG(size, size, buf);
}

fs.writeFileSync(path.join(iconsDir, 'apple-touch-icon.png'), renderIconPNG(180, { opaque: true }));
fs.writeFileSync(path.join(iconsDir, 'pwa-192x192.png'), renderIconPNG(192, { maskable: false, opaque: false }));
fs.writeFileSync(path.join(iconsDir, 'pwa-512x512.png'), renderIconPNG(512, { maskable: false, opaque: false }));
fs.writeFileSync(path.join(iconsDir, 'pwa-maskable-512x512.png'), renderIconPNG(512, { maskable: true, opaque: true }));

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="bg" cx="50%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#1e1b4b"/>
      <stop offset="100%" stop-color="#020617"/>
    </radialGradient>
    <radialGradient id="ball" cx="40%" cy="30%" r="60%">
      <stop offset="0%" stop-color="#fde047"/>
      <stop offset="100%" stop-color="#f59e0b"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <circle cx="256" cy="220" r="75" fill="url(#ball)"/>
  <rect x="236" y="220" width="40" height="140" rx="20" fill="#38bdf8"/>
  <ellipse cx="256" cy="380" rx="90" ry="30" fill="#334155"/>
  <circle cx="370" cy="340" r="30" fill="#ef4444"/>
  <circle cx="300" cy="390" r="30" fill="#3b82f6"/>
</svg>
`;
fs.writeFileSync(path.join(iconsDir, 'icon.svg'), svg);

console.log('Generated cool arcade joystick PWA icons in', iconsDir);
