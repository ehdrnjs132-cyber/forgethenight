// The king's Russian roulette pictures (user 2026-12-02: "리볼버 뒷모습 그림으로 잘 그려주고 왕을 겨눌땐 앞에 왕이
// 있고 주인공을 겨눌땐 총이 나를 겨누게 … 리볼버 리얼하게"). Same hand as the king (public/assets/world/king.png).
//   npx.cmd tsx tools/art/gen-roulette.ts [aim_king|aim_me|cylinder ...]  → art-samples/roulette_<key>.png
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CLI = process.platform === 'win32' ? 'higgsfield.cmd' : 'higgsfield';
const STYLE =
  'Hand-painted 2D dark fantasy game art in the style of the reference images: thick dark ink outlines, rich cel shading, ' +
  'deep crimson, black and gold palette, dramatic candle and firelight. No text, no letters, no watermark.';
const GUN =
  'a realistic heavy six-shot single-action revolver, blued dark steel with worn edges, a fluted six-chamber cylinder, a cocked hammer, ' +
  'a long octagonal barrel, a walnut grip with brass screws, accurate real-world gun proportions and mechanical detail';

const JOBS: Record<string, { prompt: string; aspect: string; refs: string[] }> = {
  aim_king: {
    aspect: '1:1',
    refs: ['public/assets/world/king.png', 'public/assets/world/king_bg.jpg'],
    prompt:
      `A tense card-table duel scene in a fantasy tavern game, first-person view: a gloved hand rests an antique prop revolver (${GUN}) on a long ` +
      'dark wooden table, the gun seen from directly behind: the back of the hammer, the rear sight notch, the back of the cylinder and the top of the ' +
      'barrel in the lower third of the picture, the barrel pointing down the length of the table. At the far end of the table, slightly soft in focus, ' +
      'sits the tyrant king of the reference image on his throne: the same spiked gold crown with red gems, red glowing eyes, wild white beard, fanged ' +
      'golden grin, red fur-trimmed cloak and gold rings; he leans forward grinning, unafraid, one ringed hand spread on the table. Candles and gold ' +
      'coins on the table, red banners behind him, warm red glow of the throne room. Dramatic standoff mood, no blood, no violence. ' +
      STYLE,
  },
  aim_me: {
    aspect: '1:1',
    // the first picture had a full cylinder (user 2026-12-02: "그림에 총알이 다 차있어"): same picture, chambers empty
    refs: ['art-samples/roulette_aim_me_v1.png', 'public/assets/world/king.png'],
    prompt:
      'Repaint the first reference image exactly (same composition, same king, same hand, same revolver, same throne room, same colours), with ' +
      'ONE change: the front of the revolver cylinder shows only EMPTY chambers — dark round empty holes in the steel, no bullets, no brass, no ' +
      'cartridge noses anywhere. ' +
      `The tyrant king points ${GUN} straight at the viewer: the muzzle and the dark hole of the barrel in the centre of the ` +
      'picture aimed right at the camera, the front of the cylinder with its empty dark chamber holes around the barrel, his big ringed hand ' +
      'with gold and ruby rings and a gold-trimmed gauntlet cuff gripping the gun. Behind the gun, a little out of focus, his face looms: the same spiked gold ' +
      'crown with red gems, the same red glowing eyes, wild white beard and fanged golden grin, red fur-trimmed cloak. Dark throne room with candles ' +
      'and red light. Menacing, tense, cinematic, strong perspective. ' +
      STYLE,
  },
  cylinder: {
    aspect: '1:1',
    refs: ['public/assets/world/king.png'],
    prompt:
      'A single revolver cylinder seen exactly from the back, perfectly front-on and centred, filling most of the square: a realistic blued dark ' +
      'steel six-shot cylinder with six round empty chambers evenly spaced in a ring (one straight at the top), the central ratchet star and pin in ' +
      'the middle, worn polished edges catching warm gold candlelight, subtle engraving around the rim. No gun frame, no hands, nothing else. ' +
      'Flat solid pure black #000000 background around the round cylinder, no shadow, no glow. ' +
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
      writeFileSync(`art-samples/roulette_${k}.png`, Buffer.from(await res.arrayBuffer()));
      console.log(`done ${k}`);
    } catch (e) {
      console.log(`FAIL ${k}: ${(e as Error).message}`);
    }
  }),
);
console.log('ALL DONE');
