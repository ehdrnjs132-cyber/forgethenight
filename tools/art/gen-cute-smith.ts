// Cute smith samples (user 2026-11-30: "치이카와처럼 귀엽고 정감가는 느낌, 이 배경과 어울리게").
// Two directions, one image each, in the current forge for a fit check:
//   A: a tiny chibi dwarf smith (the current hero, made cute)
//   B: a small animal smith (mole) in apron and goggles
//   npx.cmd tsx tools/art/gen-cute-smith.ts [A|B ...]   → art-samples/cute_smith_<k>.png
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CLI = process.platform === 'win32' ? 'higgsfield.cmd' : 'higgsfield';

const COMMON =
  'Scene: the same cozy fantasy blacksmith forge as the reference painting (stone furnace with Celtic knot carvings, warm orange fire glow, tools on the walls), ' +
  'a red anvil on a wooden stump at the right. Match the reference exactly in rendering: bold hand-painted 2D game art, thick dark ink outlines, ' +
  'two-tone cel shading, warm saturated colors. The character stands at the left of the anvil holding a hammer, full body visible, ' +
  'facing right in a 3/4 side view, about 40% of the image height. Original character design, cute and heart-warming, ' +
  'big round head, small body, rosy cheeks, simple dot-like shining eyes, soft rounded shapes. No text.';

const SAMPLES: Record<string, string> = {
  A:
    'Character: a tiny chibi dwarf blacksmith, about 2.5 heads tall, chubby and round, short fluffy braided ginger beard, bald round head with a small headband, ' +
    'cream shirt with rolled sleeves, brown leather apron, little boots, holding a hammer that is big for his size with both hands, cheerful determined smile. ' +
    COMMON,
  B:
    'Character: a small round mole blacksmith, soft brown fur, pink nose, tiny paws, wearing a brown leather apron and brass goggles pushed up on the head, ' +
    'holding a hammer that is big for its size with both paws, proud happy expression. ' +
    COMMON,
  C:
    'Character: a chubby little bear cub blacksmith, round fluffy honey-brown fur, small round ears, cream muzzle, wearing a scorched leather apron ' +
    'and a red bandana around the neck, holding a hammer that is big for its size with both paws, sleepy-sweet happy face. ' +
    COMMON,
  D:
    'Character: a tiny chibi apprentice blacksmith girl, about 2.5 heads tall, messy short copper-orange hair with a soot smudge on the cheek, ' +
    'oversized leather apron and thick gloves, brass goggles on the forehead, holding a hammer that is big for her size with both hands, bright confident grin. ' +
    COMMON,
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

const keys = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SAMPLES);
await Promise.all(
  keys.map(async (k) => {
    const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${SAMPLES[k].replace(/"/g, "'")}"`, '--aspect_ratio', '3:4', '--resolution', '2k', '--quality', 'high', '--output_format', 'png', '--image-references', 'public/assets/world/forge_bg_portrait.jpg', '--wait', '--wait-timeout', '15m'];
    try {
      const url = await run(args);
      const res = await fetch(url);
      writeFileSync(`art-samples/cute_smith_${k}.png`, Buffer.from(await res.arrayBuffer()));
      console.log(`done ${k}`);
    } catch (e) {
      console.log(`FAIL ${k}: ${(e as Error).message}`);
    }
  }),
);
console.log('ALL DONE');
