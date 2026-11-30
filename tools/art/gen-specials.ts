// The king's cursed weapons (src/config/specialWeapons.ts): dog and snake lines, 50 forms each.
// Style approved from art-samples/evo_dog.png and evo_snake.png (user 2026-11-30).
//   npx.cmd tsx tools/art/gen-specials.ts dog:0 snake:49   (only these)
//   npx.cmd tsx tools/art/gen-specials.ts all              (every missing one)
// Raw results go to tools/art/out/specials/<line>_<nn>.png (not committed); then process-specials.ts.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { SPECIAL_FORMS, SPECIAL_INFO, SPECIAL_LINES, type SpecialLine } from '../../src/config/specialWeapons';
import { NEGATIVE, STYLE, STYLE_REFERENCE, WEAPON_GEN } from './style';

const OUT = 'tools/art/out/specials';
const CLI = process.platform === 'win32' ? 'higgsfield.cmd' : 'higgsfield';
const CONCURRENCY = 6;
mkdirSync(OUT, { recursive: true });

/** How over-the-top a form is: 10 forms per tier, each tier a big jump ("궁극의 초진화" by the end). */
function grandeur(i: number): string {
  if (i < 10) return 'A small, humble, slightly silly early weapon, simple shapes.';
  if (i < 20) return 'A proper heroic weapon, bigger, clearly themed, bold decoration.';
  if (i < 30) return 'A legendary weapon, huge and ornate, strong glowing effects and particles.';
  if (i < 40) return 'A mythic divine weapon, absurdly big presence, radiant aura, extraordinary silhouette.';
  return 'An ULTIMATE super-evolved weapon beyond all limits, ridiculously over-the-top, cosmic scale, halos, overwhelming glow.';
}

export function specialPrompt(line: SpecialLine, i: number): string {
  return [
    'Single fantasy weapon lying horizontally, grip on the left, blade pointing right, game asset, the entire weapon fully visible with empty margin around it.',
    `It belongs to ${SPECIAL_INFO[line].theme}.`,
    `The weapon: ${SPECIAL_FORMS[line][i].look}.`,
    grandeur(i),
    'Its silhouette must be clearly different from the other tiers of the line.',
    STYLE,
    NEGATIVE,
  ].join(' ');
}

const args = process.argv.slice(2);
const jobs: { key: string; line: SpecialLine; i: number }[] = [];
for (const line of SPECIAL_LINES)
  for (let i = 0; i < SPECIAL_FORMS[line].length; i++) {
    const key = `${line}_${String(i).padStart(2, '0')}`;
    const wanted = args.includes('all') ? !existsSync(`${OUT}/${key}.png`) : args.includes(`${line}:${i}`);
    if (wanted) jobs.push({ key, line, i });
  }

function run(prompt: string): Promise<string> {
  const a = ['generate', 'create', WEAPON_GEN.model, '--prompt', `"${prompt.replace(/"/g, "'")}"`, '--image-references', STYLE_REFERENCE,
    '--aspect_ratio', WEAPON_GEN.aspectRatio, '--resolution', WEAPON_GEN.resolution, '--quality', WEAPON_GEN.quality,
    '--background', 'transparent', '--output_format', 'png', '--wait', '--wait-timeout', '15m'];
  return new Promise((resolve, reject) => {
    const p = spawn(CLI, a, { shell: true });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => {
      const url = out.match(/https:\/\/\S+?\.png/)?.[0];
      if (code === 0 && url) resolve(url);
      else reject(new Error(`exit ${code}\n${out.slice(-500)}`));
    });
  });
}

console.log(`generating ${jobs.length}`);
const queue = [...jobs];
await Promise.all(
  Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
    for (let j = queue.shift(); j; j = queue.shift()) {
      try {
        const url = await run(specialPrompt(j.line, j.i));
        const res = await fetch(url);
        if (!res.ok) throw new Error(`download ${res.status}`);
        writeFileSync(`${OUT}/${j.key}.png`, Buffer.from(await res.arrayBuffer()));
        console.log(`done  ${j.key}`);
      } catch (e) {
        console.log(`FAIL  ${j.key}: ${(e as Error).message}`);
      }
    }
  }),
);
console.log('ALL DONE');
