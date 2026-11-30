// UI effects painted with Higgsfield (user 2026-11-30: "무기걸이 하이라이트 연출이 좀 약해, 클로드 말고
// 힉스필드에서 가져와줘"). Drawn on pure black so the game can add them with an ADD blend.
//   npx.cmd tsx tools/art/gen-ui-fx.ts [rack_select ...]  → art-samples/fx_<key>.png
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CLI = process.platform === 'win32' ? 'higgsfield.cmd' : 'higgsfield';

const JOBS: Record<string, { prompt: string; aspect: string }> = {
  rack_select: {
    aspect: '21:9',
    prompt:
      'Game UI selection highlight effect for a wide horizontal weapon-rack slot: a glowing magical golden-orange forge-fire frame, ' +
      'a rounded wide rectangle outline of warm light with soft inner glow, small flame licks and bright ember sparks rising off the top edge, ' +
      'tiny star twinkles at the corners, a gentle light bloom filling the inside very faintly. Hand-painted 2D game VFX, crisp bright core lines. ' +
      'Centered, the frame fills about 90% of the width and 70% of the height, empty middle. Pure solid black background, nothing else, no text.',
  },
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
await Promise.all(
  keys.map(async (k) => {
    const j = JOBS[k];
    const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${j.prompt}"`, '--aspect_ratio', j.aspect, '--resolution', '2k', '--quality', 'high', '--output_format', 'png', '--wait', '--wait-timeout', '15m'];
    try {
      const url = await run(args);
      const res = await fetch(url);
      writeFileSync(`art-samples/fx_${k}.png`, Buffer.from(await res.arrayBuffer()));
      console.log(`done ${k}`);
    } catch (e) {
      console.log(`FAIL ${k}: ${(e as Error).message}`);
    }
  }),
);
console.log('ALL DONE');
