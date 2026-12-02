// 왕성 잠입 stage art (user 2026-12-01: "1-1 그림부터"), with the Higgsfield CLI. Samples land in art-samples/.
//   npx.cmd tsx tools/art/gen-stage.ts guard <name> "<look>"     a foe in the duel fighters' weaponless stance, on green
//                                                               → process-fighter.ts art-samples/stage_<name>.png <fx> <fy> foe_<name>
//   npx.cmd tsx tools/art/gen-stage.ts ground <name> "<what>"    a seamless top-down ground tile in the night ground's style
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CLI = process.platform === 'win32' ? 'higgsfield.cmd' : 'higgsfield';
const STYLE = 'Hand-drawn game art with thick dark ink outlines and cel shading, warm colours, matching the reference style.';

function run(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(CLI, args, { shell: true });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => {
      const url = out.match(/https:\/\/\S+?\.(png|jpg|jpeg|webp)/)?.[0];
      if (code === 0 && url) resolve(url);
      else reject(new Error(`exit ${code}\n${out.slice(-600)}`));
    });
  });
}

async function save(url: string, path: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download ${res.status}`);
  writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  console.log(`done ${path}`);
}

const [mode, name, what] = process.argv.slice(2);
if (!mode || !name || !what) throw new Error('usage: guard|ground <name> "<description>"');

if (mode === 'guard') {
  const prompt =
    'Redraw the reference image (a weaponless fighter in a 3/4 side view facing right, knees bent in a ready fighting stance, ' +
    'the front fist forward at chest height and the back fist raised, both hands EMPTY and clenched) with exactly the same pose and size, ' +
    `but as ${what}. Full body, nothing cut off. ${STYLE} ` +
    'Flat solid pure green #00b050 background everywhere, no glow, no shadow, no weapon in the hands, no text.';
  const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${prompt.replace(/"/g, "'")}"`, '--aspect_ratio', '1:1', '--resolution', '2k', '--quality', 'high', '--output_format', 'png',
    '--image-references', 'public/assets/world/hero_fist.png', '--wait', '--wait-timeout', '15m'];
  await save(await run(args), `art-samples/stage_${name}.png`);
} else if (mode === 'ground') {
  const prompt =
    `Seamless tileable top-down ground texture for a game map: ${what}. Low contrast so characters stand out, no large objects, ` +
    `evenly distributed detail, edges wrap seamlessly, seen straight from above. ${STYLE} No characters, no text.`;
  const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${prompt.replace(/"/g, "'")}"`, '--aspect_ratio', '1:1', '--resolution', '2k', '--quality', 'high', '--output_format', 'png',
    '--image-references', 'public/assets/world/night_ground.png', '--wait', '--wait-timeout', '15m'];
  await save(await run(args), `art-samples/stage_${name}.png`);
} else if (mode === 'walkkey') {
  // the key frame for the map walk (2026-12-01, user: "캐릭터는 길에 자연스럽게 걷는 모션"): the apprentice in her own
  // look, relaxed mid-stride, side view facing right, on green → gen-anims map_walk<suffix>
  // name = hero suffix ('' → ruby), what = her picture to follow
  const prompt =
    'Redraw this exact character (same face, hair, outfit and colours) as a full body figure walking calmly, seen from the side facing right, ' +
    'in the middle of a natural walking stride: one foot forward, one back, arms swinging slightly, relaxed and cheerful, no weapon, empty hands. ' +
    `Full body, nothing cut off, feet clearly visible. ${STYLE} Flat solid pure green #00b050 background everywhere, no ground, no shadow, no glow, no text.`;
  const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${prompt.replace(/"/g, "'")}"`, '--aspect_ratio', '1:1', '--resolution', '2k', '--quality', 'high', '--output_format', 'png',
    '--image-references', what, '--wait', '--wait-timeout', '15m'];
  await save(await run(args), `tools/art/out/keys/walk${name === 'ruby' ? '' : `_${name}`}.png`);
} else if (mode === 'guardref') {
  // a foe in the fighters' stance who must look like an existing character (the king, 2026-12-02):
  // what = "<picture path>|<extra look>"; reference 1 = the pose, reference 2 = the look
  const [look, extra] = what.split('|');
  const prompt =
    'Redraw the FIRST reference image (a weaponless fighter in a 3/4 side view facing right, knees bent in a ready fighting stance, ' +
    'the front fist forward at chest height and the back fist raised, both hands EMPTY and clenched) with exactly the same pose and size, ' +
    `but as the character of the SECOND reference image: the same face, crown, clothes, armour and colours. ${extra ?? ''} Full body, nothing cut off. ${STYLE} ` +
    'Flat solid pure green #00b050 background everywhere, no glow, no shadow, no weapon in the hands, no text.';
  const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${prompt.replace(/"/g, "'")}"`, '--aspect_ratio', '1:1', '--resolution', '2k', '--quality', 'high', '--output_format', 'png',
    '--image-references', 'public/assets/world/hero_fist.png', '--image-references', look, '--wait', '--wait-timeout', '15m'];
  await save(await run(args), `art-samples/stage_${name}.png`);
} else if (mode === 'fx') {
  // a glowing effect on pure black, drawn with ADD blending in the fight (2026-12-01: the aim marker under the
  // apprentice — user: "화살표·원형 불빛 빼고 좋은 연출은 힉스필드로")
  const prompt = `${what} Centered, seen straight from above, glowing light only on a PURE BLACK #000000 background, nothing else in the picture, no text, no frame.`;
  const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${prompt.replace(/"/g, "'")}"`, '--aspect_ratio', '1:1', '--resolution', '1k', '--quality', 'high', '--output_format', 'png', '--wait', '--wait-timeout', '15m'];
  await save(await run(args), `art-samples/fx_${name}.png`);
} else throw new Error(`unknown mode ${mode}`);
