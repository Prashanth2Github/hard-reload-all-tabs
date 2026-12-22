// Draws the icons (a refresh arrow over a small stack of tabs) with no dependencies.
// Run: node scripts/make-icons.js
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { encodePng } from './lib-binary.js';

const BLUE = [11, 87, 208];
const DEEP = [6, 52, 130];
const PALE = [168, 199, 250];
const WHITE = [255, 255, 255];

/** True when (x, y) is inside a rounded rectangle. Coordinates are 0..128. */
function inRect(x, y, left, top, right, bottom, r) {
  const dx = Math.max(left + r - x, 0, x - (right - r));
  const dy = Math.max(top + r - y, 0, y - (bottom - r));
  return x >= left && x <= right && y >= top && y <= bottom && dx * dx + dy * dy <= r * r;
}

/** A browser-tab silhouette: a body with a small tab on its top left. */
const inTab = (x, y, l, t, r, b) =>
  inRect(x, y, l, t + 12, r, b, 10) || inRect(x, y, l, t, l + (r - l) * 0.45, t + 28, 8);

function inArrow(x, y, size) {
  const cx = 58, cy = 78, radius = 27;
  const half = size <= 16 ? 8 : size <= 32 ? 7 : 6;
  const dx = x - cx, dy = y - cy;
  const dist = Math.hypot(dx, dy);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI; // 0 = right, 90 = down
  const ring = Math.abs(dist - radius) <= half && !(angle > -75 && angle < 5);
  // Arrow head at the upper end of the gap, pointing clockwise.
  const a = (-75 * Math.PI) / 180;
  const px = cx + radius * Math.cos(a), py = cy + radius * Math.sin(a);
  const tx = -Math.sin(a), ty = Math.cos(a);
  const along = (x - px) * tx + (y - py) * ty;
  const across = (x - px) * -ty + (y - py) * tx;
  const length = half * 2.9;
  const head = along >= -2 && along <= length && Math.abs(across) <= (length - along) * 0.72;
  return ring || head;
}

/** Colour of one sample point, or null for transparent. Painted back to front. */
function sample(x, y, size) {
  let color = null;
  if (inTab(x, y, 30, 4, 124, 82)) color = DEEP;
  if (inTab(x, y, 17, 17, 111, 100)) color = PALE;
  if (inTab(x, y, 4, 30, 112, 125)) color = BLUE;
  if (inArrow(x, y, size)) color = WHITE;
  return color;
}

function render(size) {
  const SS = 6;
  const pixels = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, hits = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          // The 128px store icon keeps a transparent margin, as the Web Store asks.
          const pad = size === 128 ? 12 : 0;
          const scale = 128 / (size - pad * 2);
          const x = (px + (sx + 0.5) / SS - pad) * scale;
          const y = (py + (sy + 0.5) / SS - pad) * scale;
          const c = sample(x, y, size);
          if (c) { r += c[0]; g += c[1]; b += c[2]; hits++; }
        }
      }
      if (!hits) continue;
      pixels.set([r / hits, g / hits, b / hits, (hits * 255) / (SS * SS)].map(Math.round), (py * size + px) * 4);
    }
  }
  return encodePng(size, size, pixels);
}

const dir = fileURLToPath(new URL('../icons/', import.meta.url));
mkdirSync(dir, { recursive: true });
for (const size of [16, 32, 48, 128]) writeFileSync(`${dir}icon${size}.png`, render(size));
console.log('Icons written to icons/');
