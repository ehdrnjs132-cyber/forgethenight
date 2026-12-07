// Bandwidth (2026-12-07: the Render workspace ran out of its 5 GB of free bandwidth): every PNG/JPG the game
// loads also gets a smaller WebP copy next to it, and the game loads the copy (src/presentation/webp.ts reads
// the list this writes). The originals stay for the art tools; a PNG without a copy still loads as before.
//
//   node tools/art/to-webp.mjs          converts new or changed images (needs ffmpeg with libwebp)
//
// Not converted: assets/share (KakaoTalk fetches those cards itself). The list keeps each original's hash:
// tests/webp.test.ts fails when an original was redrawn without running this again (the old copy would show).
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

/** Same hash as tests/webp.test.ts. */
const hashOf = (file) => crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 12);

const run = promisify(execFile);
const ROOT = 'public/assets';
const SKIP = new Set(['share', 'audio']);
const LIST = 'src/config/webp-assets.json';

function* images(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!SKIP.has(e.name)) yield* images(p);
    } else if (/\.(png|jpe?g)$/i.test(e.name)) yield p;
  }
}

const files = [...images(ROOT)];
const kept = [];
const old = fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST, 'utf8')) : {};
let before = 0;
let after = 0;
let made = 0;
const queue = [...files];
async function worker() {
  for (let f = queue.shift(); f; f = queue.shift()) {
    const out = f.replace(/\.(png|jpe?g)$/i, '.webp');
    const png = /\.png$/i.test(f);
    const rel = path.relative('public', f).split(path.sep).join('/');
    const hash = hashOf(f);
    if (!fs.existsSync(out) || old[rel] !== hash) {
      // paintings: lossy 85; PNGs keep their transparency
      const args = ['-y', '-loglevel', 'error', '-i', f, '-c:v', 'libwebp', '-quality', '85', '-compression_level', '6'];
      if (png) args.push('-pix_fmt', 'yuva420p');
      await run('ffmpeg', [...args, out]);
      made++;
    }
    const a = fs.statSync(f).size;
    const b = fs.statSync(out).size;
    // only worth it when clearly smaller
    if (b < a * 0.9) {
      kept.push([rel, hash]);
      before += a;
      after += b;
    } else fs.rmSync(out);
  }
}
await Promise.all(Array.from({ length: Math.max(2, os.cpus().length - 1) }, worker));
kept.sort((a, b) => (a[0] < b[0] ? -1 : 1));
fs.writeFileSync(LIST, JSON.stringify(Object.fromEntries(kept), null, 1) + '\n');
const mb = (n) => (n / 1048576).toFixed(1) + 'MB';
console.log(`${files.length} images, ${made} converted now, ${kept.length} use WebP: ${mb(before)} → ${mb(after)}`);
