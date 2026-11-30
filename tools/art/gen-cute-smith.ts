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

// The chosen one (C, the bear cub, 2026-11-30) as the animation key frame: the same pose, place and flat
// chroma green as tools/art/out/keys/smith_side.png, so the strike / rest / tired clips can be made from it.
const KEY_LOOK: Record<string, string> = {
  C:
    'the chubby little bear cub blacksmith from the second reference image: round fluffy honey-brown fur, ' +
    'small round ears, cream muzzle, rosy cheeks, red bandana, scorched leather apron, cute determined face',
  // the user's pick in the end (2026-11-30: "얘가 더 귀엽네")
  D:
    'the tiny chibi apprentice blacksmith girl from the second reference image: about 2.5 heads tall, messy short copper-orange hair, ' +
    'a soot smudge on the cheek, brass goggles on the forehead, oversized leather apron with tools in the pocket, thick brown gloves, ' +
    'cream shirt, baggy trousers and buckled boots, bright confident grin',
};
if (process.argv[2] === 'key') {
  const who = process.argv[3] ?? 'C';
  const prompt =
    'Redraw the first reference image exactly (same canvas, same flat solid pure green #00b050 background, same composition: ' +
    'the character on the left facing right with the hammer raised high over the head with both hands ready to strike, ' +
    'the same anvil on the same wooden stump at the right, same positions and sizes, feet on the same ground line), ' +
    `but replace the dwarf with ${KEY_LOOK[who]}. ` +
    'Keep the hand-drawn game art style with thick dark ink outlines and cel shading. Nothing else in the image, no shadow on the background, no text.';
  const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${prompt}"`, '--aspect_ratio', '1:1', '--resolution', '2k', '--quality', 'high', '--output_format', 'png', '--image-references', 'tools/art/out/keys/smith_side.png', '--image-references', `art-samples/cute_smith_${who}.png`, '--wait', '--wait-timeout', '15m'];
  const url = await run(args);
  const res = await fetch(url);
  writeFileSync(`art-samples/smith_side_key_${who}.png`, Buffer.from(await res.arrayBuffer()));
  console.log('done key');
  process.exit(0);
}

// The duel fighter in her look: the same weaponless stance as the old hero_fist (the forged weapon is put in
// the front fist in code), transparent background → process-fighter.ts.
if (process.argv[2] === 'fighter') {
  const prompt =
    'Redraw the first reference image (a weaponless fighter in a 3/4 side view facing right, knees bent in a ready fighting stance, ' +
    'the front fist forward at chest height and the back fist raised, both hands EMPTY and clenched) with exactly the same pose, ' +
    `but as ${KEY_LOOK.D}. Determined but cute fighting face. Full body, nothing cut off. ` +
    'Hand-drawn game art with thick dark ink outlines and cel shading, warm colours. Flat solid pure green #00b050 background everywhere, no glow, no shadow, no weapon, no text.';
  const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${prompt}"`, '--aspect_ratio', '1:1', '--resolution', '2k', '--quality', 'high', '--output_format', 'png', '--image-references', 'public/assets/world/hero_fist.png', '--image-references', 'art-samples/cute_smith_D.png', '--wait', '--wait-timeout', '15m'];
  const url = await run(args);
  const res = await fetch(url);
  writeFileSync('art-samples/fighter_D.png', Buffer.from(await res.arrayBuffer()));
  console.log('done fighter');
  process.exit(0);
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
