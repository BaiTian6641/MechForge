import fs from 'node:fs';
import path from 'node:path';
import { createBlankBuffer, type PixelBuffer, type RGB } from '../packages/art-pipeline/src/index.js';
import { encodePngBytes } from '../packages/art-pipeline/src/node-png.js';

function setPx(buf: PixelBuffer, x: number, y: number, r: number, g: number, b: number, a = 255) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= buf.width || iy >= buf.height) return;
  const i = (iy * buf.width + ix) * 4;
  buf.data[i] = r;
  buf.data[i + 1] = g;
  buf.data[i + 2] = b;
  buf.data[i + 3] = a;
}

function fillRect(
  buf: PixelBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  rgb: RGB,
  border?: RGB,
  borderPx = 4,
) {
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      const isEdge =
        border &&
        (px - x < borderPx ||
          x + w - 1 - px < borderPx ||
          py - y < borderPx ||
          y + h - 1 - py < borderPx);
      const c = isEdge ? border : rgb;
      setPx(buf, px, py, c[0], c[1], c[2], 255);
    }
  }
}

function fillCircle(
  buf: PixelBuffer,
  cx: number,
  cy: number,
  r: number,
  rgb: RGB,
  border?: RGB,
  borderPx = 4,
) {
  const r2 = r * r;
  const inner = Math.max(0, r - borderPx);
  const inner2 = inner * inner;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (d2 > r2) continue;
      const c = border && d2 >= inner2 ? border : rgb;
      setPx(buf, x, y, c[0], c[1], c[2], 255);
    }
  }
}

const OUTLINE: RGB = [26, 30, 34];
const HULL_LIGHT: RGB = [212, 218, 222];
const HULL_MID: RGB = [166, 174, 180];
const TREAD: RGB = [64, 70, 76];
const ACCENT: RGB = [230, 232, 235];
const VISOR: RGB = [42, 210, 224];
const RED: RGB = [255, 0, 0];
const GREEN: RGB = [0, 255, 0];
const BLACK: RGB = [0, 0, 0];

function drawMechTurnaround(): { base: PixelBuffer; mask: PixelBuffer } {
  const base = createBlankBuffer(1024, 256);
  const mask = createBlankBuffer(1024, 256);

  // Panel 0: SOUTH (front view)
  {
    const ox = 0;
    // Tracks
    fillRect(base, ox + 52, 74, 34, 134, TREAD, OUTLINE, 5);
    fillRect(base, ox + 170, 74, 34, 134, TREAD, OUTLINE, 5);
    fillRect(mask, ox + 52, 74, 34, 134, BLACK);
    fillRect(mask, ox + 170, 74, 34, 134, BLACK);
    // Main armored hull (primary tintable -> Red in mask)
    fillRect(base, ox + 78, 56, 100, 140, HULL_LIGHT, OUTLINE, 6);
    fillRect(mask, ox + 84, 62, 88, 128, RED);
    // Secondary shoulder stripe (Green in mask)
    fillRect(base, ox + 88, 152, 80, 26, ACCENT, OUTLINE, 3);
    fillRect(mask, ox + 91, 155, 74, 20, GREEN);
    // Front visor (uncolored cyan glow -> Black in mask)
    fillRect(base, ox + 98, 110, 60, 20, VISOR, OUTLINE, 4);
    fillRect(mask, ox + 98, 110, 60, 20, BLACK);
    // Turret ring
    fillCircle(base, ox + 128, 86, 20, HULL_MID, OUTLINE, 4);
    fillCircle(mask, ox + 128, 86, 16, GREEN);
  }

  // Panel 1: EAST (side profile facing right)
  {
    const ox = 256;
    // Lower track assembly
    fillRect(base, ox + 48, 146, 156, 56, TREAD, OUTLINE, 5);
    fillRect(mask, ox + 48, 146, 156, 56, BLACK);
    // Hull
    fillRect(base, ox + 64, 72, 124, 86, HULL_LIGHT, OUTLINE, 6);
    fillRect(mask, ox + 70, 78, 112, 74, RED);
    // Side accent stripe
    fillRect(base, ox + 80, 120, 88, 20, ACCENT, OUTLINE, 3);
    fillRect(mask, ox + 83, 123, 82, 14, GREEN);
    // Right-facing visor sensor
    fillRect(base, ox + 162, 92, 24, 18, VISOR, OUTLINE, 4);
    fillRect(mask, ox + 162, 92, 24, 18, BLACK);
    // Rear antenna
    fillRect(base, ox + 76, 38, 10, 38, HULL_MID, OUTLINE, 2);
    fillRect(mask, ox + 76, 38, 10, 38, BLACK);
  }

  // Panel 2: NORTH (rear view with vents)
  {
    const ox = 512;
    fillRect(base, ox + 52, 74, 34, 134, TREAD, OUTLINE, 5);
    fillRect(base, ox + 170, 74, 34, 134, TREAD, OUTLINE, 5);
    fillRect(mask, ox + 52, 74, 34, 134, BLACK);
    fillRect(mask, ox + 170, 74, 34, 134, BLACK);
    fillRect(base, ox + 78, 56, 100, 140, HULL_LIGHT, OUTLINE, 6);
    fillRect(mask, ox + 84, 62, 88, 128, RED);
    // Rear cooling slats (black unmasked)
    for (let s = 0; s < 3; s++) {
      fillRect(base, ox + 96, 120 + s * 20, 64, 12, TREAD, OUTLINE, 2);
      fillRect(mask, ox + 96, 120 + s * 20, 64, 12, BLACK);
    }
    fillRect(base, ox + 92, 72, 72, 22, ACCENT, OUTLINE, 3);
    fillRect(mask, ox + 95, 75, 66, 16, GREEN);
  }

  // Panel 3: WEST (mirrored side profile facing left)
  {
    const ox = 768;
    fillRect(base, ox + 52, 146, 156, 56, TREAD, OUTLINE, 5);
    fillRect(mask, ox + 52, 146, 156, 56, BLACK);
    fillRect(base, ox + 68, 72, 124, 86, HULL_LIGHT, OUTLINE, 6);
    fillRect(mask, ox + 74, 78, 112, 74, RED);
    fillRect(base, ox + 88, 120, 88, 20, ACCENT, OUTLINE, 3);
    fillRect(mask, ox + 91, 123, 82, 14, GREEN);
    fillRect(base, ox + 70, 92, 24, 18, VISOR, OUTLINE, 4);
    fillRect(mask, ox + 70, 92, 24, 18, BLACK);
    fillRect(base, ox + 170, 38, 10, 38, HULL_MID, OUTLINE, 2);
    fillRect(mask, ox + 170, 38, 10, 38, BLACK);
  }

  return { base, mask };
}

function drawTurretTop(): PixelBuffer {
  const buf = createBlankBuffer(256, 256);
  // Rotating turret housing
  fillCircle(buf, 128, 134, 44, HULL_LIGHT, OUTLINE, 6);
  fillCircle(buf, 128, 134, 18, VISOR, OUTLINE, 4);
  // Twin barrels pointing upward (North default)
  fillRect(buf, 108, 36, 16, 80, TREAD, OUTLINE, 3);
  fillRect(buf, 132, 36, 16, 80, TREAD, OUTLINE, 3);
  fillRect(buf, 104, 28, 24, 14, HULL_MID, OUTLINE, 3);
  fillRect(buf, 128, 28, 24, 14, HULL_MID, OUTLINE, 3);
  return buf;
}

function drawWeaponsSheet2x2(): PixelBuffer {
  const buf = createBlankBuffer(512, 512);
  // Top-left: Pulse Carbine
  fillRect(buf, 36, 116, 176, 36, HULL_LIGHT, OUTLINE, 5);
  fillRect(buf, 180, 124, 48, 16, TREAD, OUTLINE, 4);
  fillRect(buf, 74, 148, 28, 44, TREAD, OUTLINE, 4);
  fillRect(buf, 132, 148, 24, 34, HULL_MID, OUTLINE, 4);
  fillRect(buf, 108, 124, 44, 12, VISOR, OUTLINE, 2);

  // Top-right: Plasma Blade (vertical/diagonal-like silhouette)
  fillRect(buf, 366, 32, 34, 146, [196, 232, 245], OUTLINE, 5);
  fillRect(buf, 344, 174, 78, 18, HULL_MID, OUTLINE, 4);
  fillRect(buf, 372, 190, 22, 46, TREAD, OUTLINE, 4);

  // Bottom-left: Heavy Cannon
  fillRect(buf, 32, 342, 148, 56, HULL_MID, OUTLINE, 6);
  fillRect(buf, 172, 354, 64, 28, TREAD, OUTLINE, 5);
  fillRect(buf, 62, 392, 42, 44, TREAD, OUTLINE, 4);
  fillRect(buf, 84, 356, 52, 18, [235, 160, 50], OUTLINE, 3);

  // Bottom-right: Energy Bolt projectile
  fillRect(buf, 344, 372, 82, 24, VISOR, OUTLINE, 4);
  fillRect(buf, 360, 378, 50, 12, [255, 255, 255]);

  return buf;
}

function drawApparelSheet3View(): PixelBuffer {
  const buf = createBlankBuffer(768, 256);
  // South chest armor
  fillRect(buf, 74, 58, 108, 136, HULL_LIGHT, OUTLINE, 6);
  fillRect(buf, 54, 62, 30, 52, HULL_MID, OUTLINE, 5);
  fillRect(buf, 172, 62, 30, 52, HULL_MID, OUTLINE, 5);
  fillRect(buf, 96, 86, 64, 44, TREAD, OUTLINE, 4);

  // East chest armor
  fillRect(buf, 342, 58, 84, 136, HULL_LIGHT, OUTLINE, 6);
  fillRect(buf, 358, 66, 48, 48, HULL_MID, OUTLINE, 5);
  fillRect(buf, 356, 126, 56, 36, TREAD, OUTLINE, 4);

  // North chest armor (backpack plate)
  fillRect(buf, 586, 58, 108, 136, HULL_LIGHT, OUTLINE, 6);
  fillRect(buf, 608, 80, 64, 86, HULL_MID, OUTLINE, 5);
  fillRect(buf, 620, 96, 40, 20, VISOR, OUTLINE, 3);
  return buf;
}

const outDir = path.resolve(process.cwd(), 'fixtures');
fs.mkdirSync(outDir, { recursive: true });

const mech = drawMechTurnaround();
fs.writeFileSync(path.join(outDir, 'mech_turnaround_4view.png'), encodePngBytes(mech.base));
fs.writeFileSync(path.join(outDir, 'mech_mask_4view.png'), encodePngBytes(mech.mask));
fs.writeFileSync(path.join(outDir, 'mech_turret_top.png'), encodePngBytes(drawTurretTop()));
fs.writeFileSync(path.join(outDir, 'weapons_sheet_2x2.png'), encodePngBytes(drawWeaponsSheet2x2()));
fs.writeFileSync(path.join(outDir, 'apparel_armor_3view.png'), encodePngBytes(drawApparelSheet3View()));

console.log('Generated 5 multi-view PNG fixtures in', outDir);
