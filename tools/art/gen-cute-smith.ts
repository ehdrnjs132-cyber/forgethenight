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
  // the two friends (2026-11-30: "게임 첫 시작시 3명 중 선택"), from their approved samples
  // 세라 became 유미 with another friend's look (2026-12-01: "세라를 이 캐릭터 이미지로 바꿔주고 유미로"); the id stays 'sera'
  sera:
    'the cute chibi apprentice blacksmith girl from the second reference image (keep her face exactly: dark-brown hair to the shoulders with loose strands, ' +
    'tied loosely at the back, bright almond eyes, rosy blushing cheeks, a big cheerful toothy grin), brass goggles on the head, cream shirt, oversized leather apron with tools, thick brown gloves, buckled boots',
  mio:
    'the cute chibi apprentice blacksmith girl from the second reference image (keep her face exactly: short wavy dark-brown bob to the jaw with side-swept bangs, ' +
    'calm gentle eyes, small soft smile), brass goggles on the head, cream shirt, oversized leather apron with tools, thick brown gloves, buckled boots',
  // the fourth (2026-12-01: "이 캐릭터 이름 레이로")
  rei:
    'the cute chibi apprentice blacksmith girl from the second reference image (keep her face exactly: long straight black hair past the shoulders with long side-parted bangs, ' +
    'round full cheeks with a light blush, eyes that curve into crescents, relaxed easy-going smile), brass goggles on the head, cream shirt, oversized leather apron with tools, thick brown gloves, buckled boots',
};
/** Look reference per character. */
const KEY_REF: Record<string, string> = { sera: 'art-samples/hero_yumi_sample.png', mio: 'art-samples/hero_mio_sample.png', rei: 'art-samples/hero_rei_sample.png' };
if (process.argv[2] === 'key') {
  const who = process.argv[3] ?? 'C';
  const prompt =
    'Redraw the first reference image exactly (same canvas, same flat solid pure green #00b050 background, same composition: ' +
    'the character on the left facing right with the hammer raised high over the head with both hands ready to strike, ' +
    'the same anvil on the same wooden stump at the right, same positions and sizes, feet on the same ground line), ' +
    `but replace the character with ${KEY_LOOK[who]}, the same size and pose. ` +
    'Keep the hand-drawn game art style with thick dark ink outlines and cel shading. Nothing else in the image, no shadow on the background, no text.';
  const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${prompt}"`, '--aspect_ratio', '1:1', '--resolution', '2k', '--quality', 'high', '--output_format', 'png', '--image-references', 'tools/art/out/keys/smith_side.png', '--image-references', KEY_REF[who] ?? `art-samples/cute_smith_${who}.png`, '--wait', '--wait-timeout', '15m'];
  const url = await run(args);
  const res = await fetch(url);
  writeFileSync(`art-samples/smith_side_key_${who}.png`, Buffer.from(await res.arrayBuffer()));
  console.log('done key');
  process.exit(0);
}

// The selection-card portrait (2026-12-01: "표정이 똑같아서 다르게", "4명 모두 포즈도 좀 다르게"): her own pose and
// expression, full body on flat green → tools/art/process-fighter.ts (… hero_card_<id>). The duel fighters keep their
// shared stance (the forged weapon sits in the front fist there).
//   npx.cmd tsx tools/art/gen-cute-smith.ts card <who> "<pose and expression>"
if (process.argv[2] === 'card') {
  const who = process.argv[3] ?? 'D';
  const prompt =
    `Draw ${KEY_LOOK[who]} as a character-select portrait, in exactly the art style of the first reference (bold hand-painted 2D game art, thick dark ink outlines, ` +
    `cel shading, warm colours) and with exactly the face, hair and outfit of the second reference. Pose and expression: ${process.argv[4]} ` +
    'Full body from head to boots, nothing cut off, the whole figure centred and filling most of the height. ' +
    'Flat solid pure green #00b050 background everywhere, no glow, no shadow, no floor, no text.';
  const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${prompt.replace(/"/g, "'")}"`, '--aspect_ratio', '3:4', '--resolution', '2k', '--quality', 'high', '--output_format', 'png',
    '--image-references', 'art-samples/fighter_rei.png' /* on green: a transparent reference came back on black */, '--image-references', KEY_REF[who] ?? 'art-samples/cute_smith_D.png', '--wait', '--wait-timeout', '15m'];
  const url = await run(args);
  const res = await fetch(url);
  writeFileSync(`art-samples/card_${who}.png`, Buffer.from(await res.arrayBuffer()));
  console.log('done card ' + who);
  process.exit(0);
}

// The same picture on chroma green (a card that came back on black with a glow, 2026-12-01: "유미 수정한 거 좋아").
//   npx.cmd tsx tools/art/gen-cute-smith.ts greenbg <in.png> <out.png>
if (process.argv[2] === 'greenbg') {
  const [, , , inPath, outPath] = process.argv;
  const prompt =
    'Keep this image exactly the same: the same character, pose, face, expression, colours, outlines and proportions, nothing redrawn. ' +
    'Only replace the black background and the orange glow around her with a flat solid pure green #00b050 everywhere, clean edges, no glow, no shadow.';
  const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${prompt}"`, '--aspect_ratio', '3:4', '--resolution', '2k', '--quality', 'high', '--output_format', 'png',
    '--image-references', inPath, '--wait', '--wait-timeout', '15m'];
  const url = await run(args);
  const res = await fetch(url);
  writeFileSync(outPath, Buffer.from(await res.arrayBuffer()));
  console.log('done greenbg ' + outPath);
  process.exit(0);
}

// The duel fighter in her look: the same weaponless stance as the old hero_fist (the forged weapon is put in
// the front fist in code), transparent background → process-fighter.ts.
if (process.argv[2] === 'fighter') {
  const who = process.argv[3] ?? 'D';
  const prompt =
    'Redraw the first reference image (a weaponless fighter in a 3/4 side view facing right, knees bent in a ready fighting stance, ' +
    'the front fist forward at chest height and the back fist raised, both hands EMPTY and clenched) with exactly the same pose, ' +
    `but as ${KEY_LOOK[who]}. ${process.argv[4] ?? 'Determined but cute fighting face.'} Full body, nothing cut off. ` +
    'Hand-drawn game art with thick dark ink outlines and cel shading, warm colours. Flat solid pure green #00b050 background everywhere, no glow, no shadow, no weapon, no text.';
  const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${prompt}"`, '--aspect_ratio', '1:1', '--resolution', '2k', '--quality', 'high', '--output_format', 'png', '--image-references', 'public/assets/world/hero_fist.png', '--image-references', KEY_REF[who] ?? 'art-samples/cute_smith_D.png', '--wait', '--wait-timeout', '15m'];
  const url = await run(args);
  const res = await fetch(url);
  // an optional 4th argument: her own expression (2026-12-01: "표정이 똑같아서 다르게")
  writeFileSync(`art-samples/fighter_${who}${process.argv[4] ? '_expr' : ''}.png`, Buffer.from(await res.arrayBuffer()));
  console.log('done fighter');
  process.exit(0);
}

// A sample with a real person's likeness, from photos kept out of git (art-samples/ref_face/, 2026-11-30)
// more friends' likenesses (2026-11-30): `face-of <photo> <out-name> "<features>"`
if (process.argv[2] === 'face-of') {
  const [, , , photo, outName, features] = process.argv;
  const prompt =
    'Make a game character sample in exactly the art style of the first reference (bold hand-painted 2D game art, thick dark ink outlines, ' +
    'cel shading, warm colours), a cute young apprentice blacksmith woman about 2.7 heads tall, whose face clearly looks like the woman in the ' +
    `second reference photo, drawn as a soft cartoon likeness that keeps her recognizable: ${features}. ` +
    'Keep her real eye shape and proportions (no big sparkly anime eyes), a gentle natural smile. ' +
    'Outfit: brass goggles pushed up on the head, cream shirt with rolled sleeves, oversized leather apron with tools in the pocket, thick brown ' +
    'gloves, holding a hammer that is big for her size with both hands. Full body, standing in the same cozy forge as the first reference ' +
    '(furnace with Celtic knots, red anvil on a wooden stump at the right). No text.';
  const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${prompt.replace(/"/g, "'")}"`, '--aspect_ratio', '3:4', '--resolution', '2k', '--quality', 'high', '--output_format', 'png',
    '--image-references', 'art-samples/cute_smith_D.png', '--image-references', photo, '--wait', '--wait-timeout', '15m'];
  const url = await run(args);
  const res = await fetch(url);
  writeFileSync(`art-samples/ref_face/${outName}.png`, Buffer.from(await res.arrayBuffer()));
  console.log(`done ${outName}`);
  process.exit(0);
}
if (process.argv[2] === 'face2') {
  // closer likeness (user: "얼굴 더 닮게"): her own features spelled out, less generic anime eyes
  const prompt =
    'Redraw the character of the first reference image in the same pose, outfit, forge and art style (bold hand-painted 2D game art, thick ink outlines, cel shading), ' +
    'but make her face look clearly like the woman in the photo references (photos 2-4). Copy her real facial features faithfully in a soft cartoon way: ' +
    'a round full face with soft full cheeks, a gently rounded chin, small almond-shaped eyes with single eyelids (monolid) and a calm warm gaze, ' +
    'thin softly arched straight eyebrows, a small rounded nose, full lips in a closed-mouth gentle smile, ' +
    'long straight dark-brown hair parted slightly off-centre falling over the shoulders with a few loose strands, tied low at the back. ' +
    'Do NOT give her big sparkly anime eyes or an open toothy grin; slightly less chibi (about 3 heads tall) so the face reads. No text.';
  const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${prompt}"`, '--aspect_ratio', '3:4', '--resolution', '2k', '--quality', 'high', '--output_format', 'png',
    '--image-references', 'art-samples/ref_face/smith_face_sample_v1.png', '--image-references', 'art-samples/ref_face/face1.png', '--image-references', 'art-samples/ref_face/face2.png', '--image-references', 'art-samples/ref_face/face3.png', '--wait', '--wait-timeout', '15m'];
  const url = await run(args);
  const res = await fetch(url);
  writeFileSync('art-samples/ref_face/smith_face_sample_v2.png', Buffer.from(await res.arrayBuffer()));
  console.log('done face2');
  process.exit(0);
}
if (process.argv[2] === 'face') {
  const prompt =
    'Make a game character sample in exactly the art style of the first reference (bold hand-painted 2D game art, thick dark ink outlines, ' +
    'cel shading, warm colours, cute chibi proportions about 2.5 heads tall): a young apprentice blacksmith girl whose face is a friendly ' +
    'stylized cartoon likeness of the woman in the other reference photos — keep her recognizable: her face shape, her eyes and gentle ' +
    'smile, her long straight dark-brown hair (here tied back in a low ponytail with loose strands), natural Korean features. ' +
    'Outfit: brass goggles on the forehead, cream shirt with rolled sleeves, oversized leather apron with tools in the pocket, thick brown ' +
    'gloves, holding a hammer that is big for her size with both hands, bright confident smile. Full body, standing in the same cozy forge ' +
    'as the first reference (furnace with Celtic knots, red anvil on a wooden stump at the right). No text.';
  const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${prompt}"`, '--aspect_ratio', '3:4', '--resolution', '2k', '--quality', 'high', '--output_format', 'png',
    '--image-references', 'art-samples/cute_smith_D.png', '--image-references', 'art-samples/ref_face/face1.png', '--image-references', 'art-samples/ref_face/face2.png', '--wait', '--wait-timeout', '15m'];
  const url = await run(args);
  const res = await fetch(url);
  writeFileSync('art-samples/ref_face/smith_face_sample.png', Buffer.from(await res.arrayBuffer()));
  console.log('done face');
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
