// Generate sounds with the ElevenLabs API (user 2026-11-30: "일레븐랩스로 효과음, 음악 다 만들어서 넣어줘").
// Reads the key from ELEVENLABS_API_KEY, prompts from tools/audio/elevenlabs-prompts.json, and writes
// <out>/<ID>_<slug>.mp3 (default out: C:\dev\elevenlabs-output). Existing files are skipped unless --force.
//   node tools/audio/elevenlabs-gen.cjs ENH-03 BGM-02      # just these
//   node tools/audio/elevenlabs-gen.cjs --all              # every prompt
const fs = require('fs');
const path = require('path');

const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) throw new Error('ELEVENLABS_API_KEY is not set');
const OUT = process.env.EL_OUT || 'C:\\dev\\elevenlabs-output';
const args = process.argv.slice(2);
const force = args.includes('--force');
const all = args.includes('--all');
const prompts = JSON.parse(fs.readFileSync(path.join(__dirname, 'elevenlabs-prompts.json'), 'utf8'));
const ids = all ? Object.keys(prompts) : args.filter((a) => !a.startsWith('--'));
fs.mkdirSync(OUT, { recursive: true });

async function gen(id) {
  const p = prompts[id];
  if (!p) throw new Error(`no prompt for ${id}`);
  const file = path.join(OUT, `${id}_${p.slug}.mp3`);
  if (!force && fs.existsSync(file)) return `${id}: skip (exists)`;
  let url, body;
  if (p.kind === 'bgm') {
    url = 'https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128';
    body = { prompt: p.prompt, music_length_ms: Math.round(p.seconds * 1000), force_instrumental: true };
  } else {
    url = 'https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128';
    body = { text: p.prompt, duration_seconds: p.seconds, prompt_influence: p.influence ?? 0.5, ...(p.loop ? { loop: true } : {}) };
  }
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, { method: 'POST', headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(file, buf);
      return `${id}: ok ${(buf.length / 1024).toFixed(0)} KB`;
    }
    const msg = (await res.text()).slice(0, 300);
    if (res.status !== 429 && res.status < 500) return `${id}: FAIL ${res.status} ${msg}`;
    await new Promise((r) => setTimeout(r, 4000 * attempt));
    if (attempt === 3) return `${id}: FAIL ${res.status} ${msg}`;
  }
}

(async () => {
  const queue = [...ids];
  // The Creator plan allows 2 requests at once (a 3rd gets 429 concurrent_limit_exceeded).
  const workers = Array.from({ length: 2 }, async () => {
    while (queue.length) console.log(await gen(queue.shift()));
  });
  await Promise.all(workers);
})();
