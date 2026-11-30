// Higgsfield VFX on black → game textures (2026-11-30).
//   npx.cmd tsx tools/art/process-fx.ts <in.png> <out.png> <maxW> [alpha]
// Trims to the lit pixels. With `alpha`, the black becomes transparency (brightness → alpha, colour
// un-premultiplied) for effects drawn with the normal blend (the soot puff); without it the picture stays
// on black for an ADD blend (sparks, embers).
import { readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';

const [inPath, outPath, maxW, mode] = process.argv.slice(2);
const p = PNG.sync.read(readFileSync(inPath));
let x0 = p.width, y0 = p.height, x1 = -1, y1 = -1;
for (let y = 0; y < p.height; y++)
  for (let x = 0; x < p.width; x++) {
    const i = (y * p.width + x) * 4;
    if (Math.max(p.data[i], p.data[i + 1], p.data[i + 2]) > 14) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
const pad = 6;
x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
x1 = Math.min(p.width - 1, x1 + pad); y1 = Math.min(p.height - 1, y1 + pad);
const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
const k = Math.min(1, Number(maxW) / bw);
const ow = Math.max(1, Math.round(bw * k)), oh = Math.max(1, Math.round(bh * k));
const out = new PNG({ width: ow, height: oh });
for (let y = 0; y < oh; y++)
  for (let x = 0; x < ow; x++) {
    const sx = x0 + Math.min(bw - 1, Math.floor(x / k));
    const sy = y0 + Math.min(bh - 1, Math.floor(y / k));
    const i = (sy * p.width + sx) * 4;
    const o = (y * ow + x) * 4;
    let r = p.data[i], g = p.data[i + 1], b = p.data[i + 2];
    let a = 255;
    if (mode === 'alpha') {
      const m = Math.max(r, g, b);
      a = Math.min(255, Math.round(m * 1.15));
      if (a > 0) {
        r = Math.min(255, Math.round((r * 255) / a));
        g = Math.min(255, Math.round((g * 255) / a));
        b = Math.min(255, Math.round((b * 255) / a));
      }
    }
    out.data[o] = r; out.data[o + 1] = g; out.data[o + 2] = b; out.data[o + 3] = a;
  }
writeFileSync(outPath, PNG.sync.write(out, { colorType: 6 }));
console.log(`${outPath} ${ow}x${oh}`);
