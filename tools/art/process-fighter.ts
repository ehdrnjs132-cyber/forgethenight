// The weaponless duel fighter (user 2026-11-30: "무기가 두개로 보여, 내가 강화한 무기로만 휘두르게"):
// trims the Higgsfield image and prints where the fist is, as a share of the trimmed image, for NightScene.
//   npx.cmd tsx tools/art/process-fighter.ts <in.png> <fistX> <fistY>   (fist in source pixels)
import { readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { bbox, cropResize } from './png-util';

const [inPath, fx, fy] = process.argv.slice(2);
const src = PNG.sync.read(readFileSync(inPath));
const b = bbox(src);
const out = cropResize(src, b, 360);
writeFileSync('public/assets/world/hero_fist.png', PNG.sync.write(out, { colorType: 6 }));
const bw = b.x1 - b.x0 + 1;
const bh = b.y1 - b.y0 + 1;
console.log(`hero_fist ${out.width}x${out.height}; fist at ${((Number(fx) - b.x0) / bw).toFixed(3)}, ${((Number(fy) - b.y0) / bh).toFixed(3)}`);
