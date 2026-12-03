// Skill tree art (user 2026-12-03: "힉스필드 이용해서 스킬트리 좀 더 멋있게 … 체력 속도 확률 3갈래 방향"): a night-sky
// backdrop for the fan of stars, the three line emblems and the anvil at its root — thin glowing line art on
// pure black, drawn with an ADD blend in the game (src/presentation/scenes/SkillScene.ts).
//   npx.cmd tsx tools/art/gen-skilltree.ts [bg|odds|speed|stamina|anvil ...]  → art-samples/skill_<key>.png
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CLI = process.platform === 'win32' ? 'higgsfield.cmd' : 'higgsfield';
const LINE =
  'Minimal elegant emblem drawn in thin glowing luminous lines, like a constellation or a holographic rune: a single centred symbol, ' +
  'soft white-gold light with a faint coloured glow, delicate thin strokes, symmetric, no fill, no background details. ' +
  'Flat solid pure black #000000 background filling the whole square, no vignette, no frame, no text, no letters, no watermark.';

const JOBS: Record<string, { prompt: string; aspect: string }> = {
  bg: {
    aspect: '16:9',
    prompt:
      'Dark atmospheric background for a game skill-tree screen: a deep night sky of soft indigo and black with fine scattered stars and ' +
      'faint nebula dust, a very subtle warm ember glow rising from the bottom centre as if from a distant blacksmith forge, faint ' +
      'concentric half-circle arcs of light fanning out upward from the bottom centre like an astrolabe, extremely subtle and dim so ' +
      'that bright UI drawn on top stays readable. Painterly, cinematic, mysterious. No characters, no icons, no text, no letters, no watermark.',
  },
  odds: { aspect: '1:1', prompt: `A four-pointed guiding star with a small diamond in its heart, surrounded by a thin circle — the emblem of luck and precision. Faint cyan glow. ${LINE}` },
  speed: { aspect: '1:1', prompt: `A blacksmith hammer crossed by a lightning bolt, with three thin motion lines — the emblem of speed. Faint golden-yellow glow. ${LINE}` },
  stamina: { aspect: '1:1', prompt: `A heart shape formed by two flames meeting, with a small ember spark inside — the emblem of stamina and endurance. Faint green glow. ${LINE}` },
  anvil: { aspect: '1:1', prompt: `A blacksmith anvil seen from the front with a small radiant star rising above it and a thin circle around both — the root of all skills. Faint warm gold glow. ${LINE}` },
};

function run(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(CLI, args, { shell: true });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => {
      const url = out.match(/https:\/\/\S+?\.(png|jpg|jpeg|webp)/)?.[0];
      if (code === 0 && url) resolve(url);
      else reject(new Error(`exit ${code}\n${out.slice(-400)}`));
    });
  });
}

const keys = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(JOBS);
// two at a time (a third at once has hit "Session expired" while the token refreshed)
const queue = [...keys];
await Promise.all(
  [0, 1].map(async () => {
    while (queue.length) {
      const k = queue.shift()!;
      const j = JOBS[k];
      const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${j.prompt.replace(/"/g, "'")}"`, '--aspect_ratio', j.aspect, '--resolution', '2k', '--quality', 'high', '--output_format', 'png', '--wait', '--wait-timeout', '15m'];
      try {
        const url = await run(args);
        const res = await fetch(url);
        writeFileSync(`art-samples/skill_${k}.png`, Buffer.from(await res.arrayBuffer()));
        console.log(`done ${k}`);
      } catch (e) {
        console.log(`FAIL ${k}: ${(e as Error).message}`);
      }
    }
  }),
);
console.log('ALL DONE');
