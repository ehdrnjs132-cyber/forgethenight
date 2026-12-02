// KakaoTalk share pictures for every sword form and every king's-line form (2026-12-02, user: "카톡 공유할 때 어떤
// 레벨 검이든 레벨 1 이미지로밖에 안 가네, 현재 가지고 있는 검 이미지 그대로"). The same 800×400 card as
// gen-share-cards.ts (dark forge background, the element's glow, the whole weapon fitted), one per form picture:
//   public/assets/swords/<element>_<nn>.webp   → public/assets/share/sword_<element>_<nn>.jpg
//   public/assets/specials/<line>_<nn>.webp    → public/assets/share/<line>_<nn>.jpg
//   npx tsx tools/art/gen-share-forms.ts        (needs ffmpeg on PATH for the webp → png → jpg steps)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { PNG } from 'pngjs';

const W = 800;
const H = 400;
const FIT_W = 700;
const FIT_H = 280;
const OUT = 'public/assets/share';
const GLOW: Record<string, [number, number, number]> = {
  fire: [255, 120, 40],
  earth: [190, 150, 80],
  lightning: [255, 220, 90],
  water: [70, 150, 255],
  ice: [150, 220, 255],
  dog: [255, 194, 74],
  snake: [93, 255, 106],
};

function sample(src: PNG, fx: number, fy: number): [number, number, number, number] {
  const x0 = Math.max(0, Math.min(src.width - 1, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(src.height - 1, Math.floor(fy)));
  const x1 = Math.min(src.width - 1, x0 + 1);
  const y1 = Math.min(src.height - 1, y0 + 1);
  const tx = Math.max(0, Math.min(1, fx - x0));
  const ty = Math.max(0, Math.min(1, fy - y0));
  const acc = [0, 0, 0, 0];
  for (const [x, y, wgt] of [
    [x0, y0, (1 - tx) * (1 - ty)],
    [x1, y0, tx * (1 - ty)],
    [x0, y1, (1 - tx) * ty],
    [x1, y1, tx * ty],
  ] as const) {
    const i = (y * src.width + x) * 4;
    const a = src.data[i + 3] / 255;
    acc[0] += src.data[i] * a * wgt;
    acc[1] += src.data[i + 1] * a * wgt;
    acc[2] += src.data[i + 2] * a * wgt;
    acc[3] += a * wgt;
  }
  return acc[3] > 0 ? [acc[0] / acc[3], acc[1] / acc[3], acc[2] / acc[3], acc[3]] : [0, 0, 0, 0];
}

function bounds(p: PNG) {
  let x0 = p.width, y0 = p.height, x1 = -1, y1 = -1;
  for (let y = 0; y < p.height; y++)
    for (let x = 0; x < p.width; x++)
      if (p.data[(y * p.width + x) * 4 + 3] > 16) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  return { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function card(src: PNG, glow: [number, number, number]): PNG {
  const out = new PNG({ width: W, height: H });
  const b = bounds(src);
  const s = Math.min(FIT_W / b.w, FIT_H / b.h, 1.6);
  const ox = (W - b.w * s) / 2;
  const oy = (H - b.h * s) / 2;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const nx = (x - W / 2) / (W / 2);
      const ny = (y - H / 2) / (H / 2);
      const vig = Math.max(0, 1 - 0.55 * (nx * nx + ny * ny));
      const g = Math.exp(-((nx * nx) / 0.35 + (ny * ny) / 0.25)) * 0.42;
      let r = 22 * vig + glow[0] * g;
      let gg = 16 * vig + glow[1] * g;
      let bl = 12 * vig + glow[2] * g;
      const sx = (x + 0.5 - ox) / s + b.x0 - 0.5;
      const sy = (y + 0.5 - oy) / s + b.y0 - 0.5;
      if (sx >= b.x0 - 1 && sx <= b.x0 + b.w && sy >= b.y0 - 1 && sy <= b.y0 + b.h) {
        const [cr, cg, cb, a] = sample(src, sx, sy);
        r = r * (1 - a) + cr * a;
        gg = gg * (1 - a) + cg * a;
        bl = bl * (1 - a) + cb * a;
      }
      const i = (y * W + x) * 4;
      out.data[i] = Math.min(255, Math.round(r));
      out.data[i + 1] = Math.min(255, Math.round(gg));
      out.data[i + 2] = Math.min(255, Math.round(bl));
      out.data[i + 3] = 255;
    }
  }
  return out;
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'share-'));
fs.mkdirSync(OUT, { recursive: true });
let n = 0;
for (const [dir, prefix] of [['public/assets/swords', 'sword_'], ['public/assets/specials', '']] as const) {
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.webp')).sort()) {
    const name = f.replace('.webp', ''); // <element|line>_<nn>
    const kind = name.split('_')[0];
    const glow = GLOW[kind];
    if (!glow) continue;
    const png = path.join(tmp, `${name}.png`);
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', path.join(dir, f), png]);
    const outPng = path.join(tmp, `${name}_card.png`);
    fs.writeFileSync(outPng, PNG.sync.write(card(PNG.sync.read(fs.readFileSync(png)), glow)));
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', outPng, '-q:v', '4', path.join(OUT, `${prefix}${name}.jpg`)]);
    n++;
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${n} share cards`);
