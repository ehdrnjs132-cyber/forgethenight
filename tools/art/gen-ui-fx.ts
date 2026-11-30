// UI effects painted with Higgsfield (user 2026-11-30: "무기걸이 하이라이트 연출이 좀 약해, 클로드 말고
// 힉스필드에서 가져와줘"). Drawn on pure black so the game can add them with an ADD blend.
//   npx.cmd tsx tools/art/gen-ui-fx.ts [rack_select ...]  → art-samples/fx_<key>.png
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CLI = process.platform === 'win32' ? 'higgsfield.cmd' : 'higgsfield';

const JOBS: Record<string, { prompt: string; aspect: string }> = {
  spark: {
    aspect: '1:1',
    prompt:
      "ONE single forge spark: a short bright yellow-orange streak of hot metal with a white-hot head and a fading orange tail, lying horizontally, pointing right, thin and sharp. Hand-painted 2D fantasy game VFX, warm storybook style. Centered with empty black margin. Pure solid black background, nothing else, no text.",
  },
  ember: {
    aspect: '1:1',
    prompt:
      "ONE single small glowing round ember: a soft orange-gold glowing dot with a gentle halo, like a floating forge cinder. Hand-painted 2D fantasy game VFX, warm storybook style. Centered with empty black margin. Pure solid black background, nothing else, no text.",
  },
  dust: {
    aspect: '1:1',
    prompt:
      "ONE soft round puff of grey-brown smoke and soot dust, light and wispy, slightly lit warm at the bottom, semi-transparent edges, not dense. Hand-painted 2D fantasy game VFX, warm storybook style. Centered with empty black margin. Pure solid black background, nothing else, no text.",
  },
  enh2_great: {
    aspect: '1:1',
    prompt:
      "A celebratory golden halo for a great success: a wide soft golden ring of light around an empty centre, short golden rays pointing outward from the ring, a few gold sparkles and tiny stars drifting outward. Hand-painted 2D fantasy game VFX in a warm storybook style, soft and moderate brightness, no blinding white core, THE CENTRE IS EMPTY AND DARK (a weapon lies there and must stay fully visible), all the effect lives in a ring around the middle. Fully inside the frame with empty black margin. Pure solid black background, nothing else, no text, no objects, no weapon.",
  },
  enh2_success: {
    aspect: '1:1',
    prompt:
      "A warm orange spark ring for a successful hammer strike: a thin glowing orange ring around an empty centre with small forge sparks flying outward from it. Hand-painted 2D fantasy game VFX in a warm storybook style, soft and moderate brightness, no blinding white core, THE CENTRE IS EMPTY AND DARK (a weapon lies there and must stay fully visible), all the effect lives in a ring around the middle. Fully inside the frame with empty black margin. Pure solid black background, nothing else, no text, no objects, no weapon.",
  },
  enh2_down: {
    aspect: '1:1',
    prompt:
      "A gloomy dim red ring for a failure: a thin dull crimson ring around an empty centre with a few short dark-red cracks and falling dim embers outside it. Hand-painted 2D fantasy game VFX in a warm storybook style, soft and moderate brightness, no blinding white core, THE CENTRE IS EMPTY AND DARK (a weapon lies there and must stay fully visible), all the effect lives in a ring around the middle. Fully inside the frame with empty black margin. Pure solid black background, nothing else, no text, no objects, no weapon.",
  },
  enh2_destroy: {
    aspect: '1:1',
    prompt:
      "A modest breaking effect for a destroyed sword: a ring of small grey-silver metal shards and a few red embers scattering outward from an empty centre, faint grey smoke wisps at the edge, restrained and not explosive. Hand-painted 2D fantasy game VFX in a warm storybook style, soft and moderate brightness, no blinding white core, THE CENTRE IS EMPTY AND DARK (a weapon lies there and must stay fully visible), all the effect lives in a ring around the middle. Fully inside the frame with empty black margin. Pure solid black background, nothing else, no text, no objects, no weapon.",
  },
  enh_great: {
    aspect: '1:1',
    prompt:
      'A huge radiant golden starburst explosion for a legendary success: a blinding white-gold core, long sharp golden light rays shooting out in all directions, a bright shock ring, golden sparkles and star twinkles. Hand-painted 2D fantasy game VFX, bright glowing core, soft bloom, crisp sparks. Centered, fully inside the frame with empty black margin. Pure solid black background, nothing else, no text, no objects, no weapon.',
  },
  enh_success: {
    aspect: '1:1',
    prompt:
      'A hot orange forge impact flash for a successful hammer strike: a bright orange-yellow burst at the centre with fiery sparks and small flame tongues flying outward in a ring, a thin glowing shock ring. Hand-painted 2D fantasy game VFX, bright glowing core, soft bloom, crisp sparks. Centered, fully inside the frame with empty black margin. Pure solid black background, nothing else, no text, no objects, no weapon.',
  },
  enh_down: {
    aspect: '1:1',
    prompt:
      'A cracked red impact flash for a failure: a dark red and crimson burst at the centre with jagged glowing red crack lines spreading outward like broken glass, a few dim red embers. Hand-painted 2D fantasy game VFX, bright glowing core, soft bloom, crisp sparks. Centered, fully inside the frame with empty black margin. Pure solid black background, nothing else, no text, no objects, no weapon.',
  },
  enh_destroy: {
    aspect: '1:1',
    prompt:
      'A violent shattering explosion for a destroyed sword: a red-white blast at the centre, sharp glowing metal shards and red-hot fragments flying outward, jagged crimson crack lightning, dark smoke edges glowing red. Hand-painted 2D fantasy game VFX, bright glowing core, soft bloom, crisp sparks. Centered, fully inside the frame with empty black margin. Pure solid black background, nothing else, no text, no objects, no weapon.',
  },
  enh_pillar: {
    aspect: '9:16',
    prompt:
      'A tall vertical pillar of holy golden-white light beaming down from the very top to a bright glowing pool at the bottom centre, sparkling motes rising inside the beam, soft wide golden glow around it. Hand-painted 2D fantasy game VFX, bright glowing core, soft bloom, crisp sparks. Centered, fully inside the frame with empty black margin. Pure solid black background, nothing else, no text, no objects, no weapon.',
  },
  enh_rune: {
    aspect: '1:1',
    prompt:
      'A glowing golden magic summoning circle seen from straight above: concentric rings, Norse runes and Celtic knot patterns around the edge, a hexagram star inside, bright gold lines with a soft glow. Hand-painted 2D fantasy game VFX, bright glowing core, soft bloom, crisp sparks. Centered, fully inside the frame with empty black margin. Pure solid black background, nothing else, no text, no objects, no weapon.',
  },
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
