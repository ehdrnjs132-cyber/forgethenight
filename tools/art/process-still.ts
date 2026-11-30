// One Higgsfield still for the game: trim to its pixels and downscale.
//   npx.cmd tsx tools/art/process-still.ts <in.png> <out.png> <width>
import { readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { bbox, cropResize } from './png-util';

const [inPath, outPath, w] = process.argv.slice(2);
const src = PNG.sync.read(readFileSync(inPath));
const out = cropResize(src, bbox(src), Number(w));
writeFileSync(outPath, PNG.sync.write(out, { colorType: 6 }));
console.log(`${outPath} ${out.width}x${out.height}`);
