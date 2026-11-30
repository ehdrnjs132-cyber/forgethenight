// Copy generated sounds (default C:\dev\elevenlabs-output) over the dummies in public/assets/audio and mark
// each copied ID ready in ready.json. Only files whose name matches a catalog entry are taken.
//   node tools/audio/install-generated.cjs [srcDir]
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const src = process.argv[2] || 'C:\\dev\\elevenlabs-output';
const dst = path.join(root, 'public', 'assets', 'audio');
const prompts = JSON.parse(fs.readFileSync(path.join(__dirname, 'elevenlabs-prompts.json'), 'utf8'));
const readyFile = path.join(dst, 'ready.json');
const ready = new Set(JSON.parse(fs.readFileSync(readyFile, 'utf8')));
let n = 0;
for (const [id, p] of Object.entries(prompts)) {
  const name = `${id}_${p.slug}.mp3`;
  const from = path.join(src, name);
  if (!fs.existsSync(from) || fs.statSync(from).size < 2000) continue;
  fs.copyFileSync(from, path.join(dst, name));
  ready.add(id);
  n++;
}
const order = Object.keys(prompts);
fs.writeFileSync(readyFile, JSON.stringify([...ready].sort((a, b) => order.indexOf(a) - order.indexOf(b)), null, 2) + '\n');
console.log(`installed ${n}, ready ${ready.size}/${order.length} — now run tools/audio/normalize.cjs (the copies are raw)`);
