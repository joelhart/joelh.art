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

// Signed distance helper for rounded rectangle
function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - hw + r;
  const dy = Math.abs(py - cy) - hh + r;
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return outside + inside - r;
}

function sdCircle(px, py, cx, cy, r) {
  return Math.hypot(px - cx, py - cy) - r;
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

function renderIconPNG(size, { maskable = false, opaque = false } = {}) {
  const buf = Buffer.alloc(size * size * 4);

  const bgDeep = [2, 6, 23, 255];      // #020617 (slate-950)
  const bgCard = [15, 23, 42, 255];    // #0f172a (slate-900)
  const border = [51, 65, 85, 255];    // #334155 (slate-700)
  const amber = [245, 158, 11, 255];   // #f59e0b (amber-500)
  const amberLt = [251, 191, 36, 255]; // #fbbf24 (amber-400)
  const darkCut = [15, 23, 42, 255];   // #0f172a

  // Scale factor: maskable keeps content inside central 70% safe zone
  const contentScale = maskable ? 0.68 : 0.86;
  const aa = 1.5 / size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Normalized coords in [-1, 1]
      const nx = ((x + 0.5) / size) * 2 - 1;
      const ny = ((y + 0.5) / size) * 2 - 1;

      let color = [...bgDeep];

      if (!maskable && !opaque) {
        // Transparent outer corners for 'any' icon, rounded squircle card
        const cardDist = sdRoundedBox(nx, ny, 0, 0, 0.92, 0.92, 0.36);
        if (cardDist > aa) {
          color = [0, 0, 0, 0];
        } else {
          const alpha = Math.max(0, Math.min(1, 0.5 - cardDist / (2 * aa)));
          const gradT = (ny + 1) * 0.5;
          const cardCol = mixColor(bgCard, bgDeep, gradT * 0.7);
          const borderDist = Math.abs(cardDist + 0.02);
          const withBorder = borderDist < 0.025 ? mixColor(cardCol, border, 0.6) : cardCol;
          color = [withBorder[0], withBorder[1], withBorder[2], Math.round(alpha * 255)];
        }
      } else {
        // Full-bleed background for maskable & Apple touch icon
        const gradT = (ny + 1) * 0.5;
        color = mixColor(bgCard, bgDeep, gradT * 0.75);
      }

      if (color[3] > 0) {
        // Transform into content space
        const gx = nx / contentScale;
        const gy = ny / contentScale;

        // Subtle glowing amber badge behind gamepad
        const haloDist = sdCircle(gx, gy, 0, 0, 0.68);
        if (haloDist < 0) {
          const glow = Math.pow(1 - Math.abs(haloDist) / 0.68, 1.5) * 0.14;
          color = mixColor(color, amber, glow);
        }

        // Gamepad silhouette: center body + left/right rounded grips
        const bodyDist = sdRoundedBox(gx, gy, 0, -0.02, 0.44, 0.25, 0.16);
        const leftGrip = sdRoundedBox(gx, gy, -0.34, 0.10, 0.18, 0.26, 0.15);
        const rightGrip = sdRoundedBox(gx, gy, 0.34, 0.10, 0.18, 0.26, 0.15);
        const padDist = Math.min(bodyDist, leftGrip, rightGrip);

        if (padDist < aa) {
          const padCov = Math.max(0, Math.min(1, 0.5 - padDist / (2 * aa)));
          const padGrad = (gy + 0.3) * 1.1;
          const padCol = mixColor(amberLt, amber, padGrad);
          color = mixColor(color, padCol, padCov * (color[3] / 255));

          // D-pad on left
          const dpadH = sdRoundedBox(gx, gy, -0.26, -0.02, 0.11, 0.036, 0.015);
          const dpadV = sdRoundedBox(gx, gy, -0.26, -0.02, 0.036, 0.11, 0.015);
          const dpadDist = Math.min(dpadH, dpadV);
          if (dpadDist < aa) {
            const dCov = Math.max(0, Math.min(1, 0.5 - dpadDist / (2 * aa)));
            color = mixColor(color, darkCut, dCov);
          }

          // Action buttons on right (top, right, bottom, left diamond)
          const btn1 = sdCircle(gx, gy, 0.26, -0.10, 0.042);
          const btn2 = sdCircle(gx, gy, 0.34, -0.02, 0.042);
          const btn3 = sdCircle(gx, gy, 0.26, 0.06, 0.042);
          const btn4 = sdCircle(gx, gy, 0.18, -0.02, 0.042);
          const btnDist = Math.min(btn1, btn2, btn3, btn4);
          if (btnDist < aa) {
            const bCov = Math.max(0, Math.min(1, 0.5 - btnDist / (2 * aa)));
            color = mixColor(color, darkCut, bCov);
          }
        }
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
  <rect width="512" height="512" rx="112" fill="#0f172a"/>
  <rect x="16" y="16" width="480" height="480" rx="100" fill="none" stroke="#334155" stroke-width="8"/>
  <path d="M168 188h176c34 0 62 24 68 58l14 78c6 34-18 64-50 64-18 0-34-10-44-24l-24-32H204l-24 32c-10 14-26 24-44 24-32 0-56-30-50-64l14-78c6-34 34-58 68-58z" fill="#f59e0b"/>
  <rect x="150" y="246" width="60" height="18" rx="6" fill="#0f172a"/>
  <rect x="171" y="225" width="18" height="60" rx="6" fill="#0f172a"/>
  <circle cx="332" cy="232" r="12" fill="#0f172a"/>
  <circle cx="356" cy="256" r="12" fill="#0f172a"/>
  <circle cx="332" cy="280" r="12" fill="#0f172a"/>
  <circle cx="308" cy="256" r="12" fill="#0f172a"/>
</svg>
`;
fs.writeFileSync(path.join(iconsDir, 'icon.svg'), svg);

console.log('Generated PWA icons in', iconsDir);
