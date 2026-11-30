// The weaponless duel fighter (user 2026-11-30: "무기가 두개로 보여, 내가 강화한 무기로만 휘두르게"):
// keys out a flat chroma background (the apprentice girl came on green, 2026-11-30), trims the Higgsfield
// image and prints where the fist is, as a share of the trimmed image, for NightScene.
//   npx.cmd tsx tools/art/process-fighter.ts <in.png> <fistX> <fistY> [outName = hero_fist]   (fist in source pixels)
import { readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { bbox, cropResize } from './png-util';

const [inPath, fx, fy, outName = 'hero_fist'] = process.argv.slice(2);
const src = PNG.sync.read(readFileSync(inPath));

/** Green screen → alpha, with the green fringe taken off soft edges (as tools/art/process-anims.ts). */
function keyGreen(p: PNG) {
  const at = (x: number, y: number) => (y * p.width + x) * 4;
  const c = at(4, 4);
  const [kr, kg, kb] = [p.data[c], p.data[c + 1], p.data[c + 2]];
  if (!(kg > kr + 60 && kg > kb + 30)) return; // already transparent / not a green screen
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
}

keyGreen(src);
const b = bbox(src);
const out = cropResize(src, b, 360);
writeFileSync('public/assets/world/' + outName + '.png', PNG.sync.write(out, { colorType: 6 }));
const bw = b.x1 - b.x0 + 1;
const bh = b.y1 - b.y0 + 1;
console.log(`hero_fist ${out.width}x${out.height}; fist at ${((Number(fx) - b.x0) / bw).toFixed(3)}, ${((Number(fy) - b.y0) / bh).toFixed(3)}`);
