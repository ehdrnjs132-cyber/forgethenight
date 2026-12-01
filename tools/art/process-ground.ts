// A stage ground tile → public/assets/world/<name>.png at 768 px (like night_ground).
//   npx tsx tools/art/process-ground.ts art-samples/stage_village.png stage_village
import { readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { cropResize } from './png-util';

const [inPath, name] = process.argv.slice(2);
const src = PNG.sync.read(readFileSync(inPath));
const out = cropResize(src, { x0: 0, y0: 0, x1: src.width - 1, y1: src.height - 1 }, 768);
writeFileSync(`public/assets/world/${name}.png`, PNG.sync.write(out));
console.log(`${name} ${out.width}x${out.height}`);
