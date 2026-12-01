// The 왕성 잠입 world map (user 2026-12-01: "1-1…1-4 각각의 점들로 이런 스타일의 스테이지 월드맵", two pixel-art
// castle-valley references). No text in the picture: the stage dots and names are drawn in code.
//   npx.cmd tsx tools/art/gen-worldmap.ts world1      → art-samples/worldmap_world1.png
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CLI = process.platform === 'win32' ? 'higgsfield.cmd' : 'higgsfield';
const PROMPTS: Record<string, string> = {
  world1:
    'Detailed 16-bit pixel art landscape painting, tall vertical composition, at golden dusk with dramatic purple clouds. ' +
    'At the very bottom, the foreground: a small blacksmith forge hut with a glowing chimney at the start of a winding dirt road. ' +
    'The road winds upward through a cosy village of red-roofed cottages (lower third), then through a busy village market square with colourful stalls and tents (middle), ' +
    'then up to a massive stone castle gate with a drawbridge and towers set into a high castle wall (upper middle), ' +
    'and behind the wall at the top a huge dark gothic royal castle with many spires on a rocky mountain, one glowing golden treasury tower. ' +
    'Forested hills and mountains on the sides, torches along the road. The four places (village, market, gate, castle) are clearly separate along the road, from bottom to top. ' +
    'Rich colours, crisp pixel clusters, painterly retro game key art. No text, no letters, no numbers, no characters, no UI.',
};

const key = process.argv[2] ?? 'world1';
const prompt = PROMPTS[key];
if (!prompt) throw new Error(`unknown map ${key}`);
const args = ['generate', 'create', 'gpt_image_2_6', '--prompt', `"${prompt.replace(/"/g, "'")}"`, '--aspect_ratio', '9:16', '--resolution', '2k', '--quality', 'high', '--output_format', 'png', '--wait', '--wait-timeout', '15m'];
const url = await new Promise<string>((resolve, reject) => {
  const p = spawn(CLI, args, { shell: true });
  let out = '';
  p.stdout.on('data', (d) => (out += d));
  p.stderr.on('data', (d) => (out += d));
  p.on('close', (code) => {
    const u = out.match(/https:\/\/\S+?\.(png|jpg|jpeg|webp)/)?.[0];
    if (code === 0 && u) resolve(u);
    else reject(new Error(`exit ${code}\n${out.slice(-600)}`));
  });
});
const res = await fetch(url);
writeFileSync(`art-samples/worldmap_${key}.png`, Buffer.from(await res.arrayBuffer()));
console.log(`done art-samples/worldmap_${key}.png`);
