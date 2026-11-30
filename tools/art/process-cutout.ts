// A character on a flat green screen → a trimmed transparent PNG for the game (the gambler, 2026-11-30).
//   npx.cmd tsx tools/art/process-cutout.ts <in.png> <out.png> <width>
import { readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { bbox, cropResize } from './png-util';

const [inPath, outPath, w] = process.argv.slice(2);
const p = PNG.sync.read(readFileSync(inPath));
const c = (4 * p.width + 4) * 4;
const [kr, kg, kb] = [p.data[c], p.data[c + 1], p.data[c + 2]];
for (let i = 0; i < p.data.length; i += 4) {
  const r = p.data[i], g = p.data[i + 1], b = p.data[i + 2];
  let a = Math.max(0, Math.min(1, (Math.hypot(r - kr, g - kg, b - kb) - 95) / 80));
  const excess = g - Math.max(r, b);
  if (excess > 18) a = Math.min(a, Math.max(0, 1 - (excess - 18) / 30));
  if (a <= 0) {
    p.data[i + 3] = 0;
    continue;
  }
  if (a < 1) {
    p.data[i] = Math.max(0, Math.min(255, Math.round((r - kr * (1 - a)) / a)));
    p.data[i + 1] = Math.max(0, Math.min(255, Math.round((g - kg * (1 - a)) / a)));
    p.data[i + 2] = Math.max(0, Math.min(255, Math.round((b - kb * (1 - a)) / a)));
  }
  p.data[i + 1] = Math.min(p.data[i + 1], Math.max(p.data[i], p.data[i + 2]) + 4);
  p.data[i + 3] = Math.round(a * 255);
}
const out = cropResize(p, bbox(p), Number(w));
writeFileSync(outPath, PNG.sync.write(out, { colorType: 6 }));
console.log(`${outPath} ${out.width}x${out.height}`);
