// The gambler's portrait and the two game-over backdrops (user 2026-11-30: "패배했을때 배경 아트가 없어서
// 그려주고 도박꾼 캐릭터도 그려야할거같아"). Same hand as Morr and the tavern.
//   npx.cmd tsx tools/art/gen-defeat-art.ts [gambler|fallen|debt ...]  → art-samples/<key>.png
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CLI = process.platform === 'win32' ? 'higgsfield.cmd' : 'higgsfield';
const STYLE =
  'Hand-painted 2D fantasy game art exactly in the style of the reference images: thick dark ink outlines, two-tone cel shading, ' +
  'warm saturated colours, Celtic knot details, cozy medieval Norse village world. No text, no letters, no watermark.';

const JOBS: Record<string, { prompt: string; aspect: string; refs: string[] }> = {
  gambler: {
    aspect: '3:4',
    refs: ['public/assets/world/morr.png', 'public/assets/world/tavern_bg.jpg', 'art-samples/gambler_v1.png'],
    prompt:
      'Full-body character for a visual-novel dialogue, standing, 3/4 view facing left: the wandering GAMBLER, a lanky sly man in his forties ' +
      'with a thin curled moustache, a sly half-smile showing one gold tooth, narrow amused eyes, a wide-brimmed dark violet hat with a playing card ' +
      'tucked in the band, a long patched violet-and-plum coat with gold buttons, a scarf, rings on his fingers, a coin pouch and dice on his belt; ' +
      'one hand fans out a few playing cards marked O and X, the other flips a gold coin. Charming but untrustworthy, not scary. ' +
      'Same proportions and rendering as the merchant in the first reference, and the same look as the third reference image (keep his face, hat, coat and cards). Full body visible with empty margin, ' +
      'flat solid pure green #00b050 background filling the whole canvas, no glow, no vignette, no dark background, no shadow. ' +
      STYLE,
  },
  fallen: {
    aspect: '16:9',
    refs: ['public/assets/world/forge_bg.png', 'public/assets/world/king_bg.jpg'],
    prompt:
      'Background painting, no characters: the same blacksmith forge as the reference, taken by the king at night. The furnace is cold with only ' +
      'a few dying embers, the anvil stands empty in the middle, the tool racks are bare, the broken door hangs open with the king\'s red banner ' +
      'nailed over it and heavy chains with a royal padlock across it, cold blue moonlight through the window, dust in the air, a dropped pair of ' +
      'goggles on the floor. Sad, quiet, abandoned mood, dark with deep red and blue tones, the centre of the picture kept calm and dark for text. ' +
      STYLE,
  },
  debt: {
    aspect: '16:9',
    refs: ['public/assets/world/tavern_bg.jpg'],
    prompt:
      'Background painting, no characters: the gambler\'s den at night seen from its back door, a narrow foggy alley behind the tavern of the ' +
      'reference lit by violet lanterns, scattered playing cards and gold coins on the wet cobblestones, a dropped blacksmith hammer and a pair of ' +
      'brass goggles lying on the ground, a trail of chain marks leading away into the purple darkness, an open door spilling dim violet light. ' +
      'Ominous but not gory, dark with deep violet and plum tones, the centre of the picture kept calm and dark for text. ' +
      STYLE,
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
    const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${j.prompt.replace(/"/g, "'")}"`, '--aspect_ratio', j.aspect, '--resolution', '2k', '--quality', 'high', '--output_format', 'png', '--wait', '--wait-timeout', '15m'];
    for (const r of j.refs) args.push('--image-references', r);
    try {
      const url = await run(args);
      const res = await fetch(url);
      writeFileSync(`art-samples/${k}.png`, Buffer.from(await res.arrayBuffer()));
      console.log(`done ${k}`);
    } catch (e) {
      console.log(`FAIL ${k}: ${(e as Error).message}`);
    }
  }),
);
console.log('ALL DONE');
