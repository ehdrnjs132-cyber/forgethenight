// Even out loudness (user 2026-11-30: "성공·대성공·유지·하락·파괴 소리의 다이나믹이 명확하게, 볼륨값 비슷하게").
// Measures each file's integrated loudness (EBU R128) and applies a fixed gain to the group's target, with a
// limiter at -1 dBTP so loud ones don't clip. Overwrites public/assets/audio/<file> in place.
//   node tools/audio/normalize.cjs            # every ID with a target below
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const dir = path.join(root, 'public', 'assets', 'audio');
const prompts = JSON.parse(fs.readFileSync(path.join(__dirname, 'elevenlabs-prompts.json'), 'utf8'));

/** LUFS target per ID (regex). First match wins; IDs without a match are left alone. */
const TARGETS = [
  [/^ENH-01$/, -26], // the lift is a quiet swish under the strike
  [/^ENH-02-/, -17], // strikes
  [/^ENH-0[3-7]$/, -16], // the five results sit at the same loudness; their character tells them apart
  [/^ENH-(0[89]|1\d)$/, -15],
  [/^SKL-/, -16],
  [/^UI-0[12]$/, -22],
  // 2026-12-01: a hit under a crit, both clear over the swings
  [/^DUL-02$/, -19],
  [/^DUL-10-crit$/, -14],
  [/^DUL-0[6-9]/, -22], // duel stings and throw sounds: present but never blaring (2026-11-30)
  // the king's roulette (2026-12-02): the shot loudest, the clicks close and dry, the rest under them
  [/^RUL-04$/, -14],
  [/^RUL-0[2356]$/, -18],
  [/^RUL-/, -20],
  [/^BGM-04$/, -26], // quiet night bed
  [/^AMB-02$/, -32],
];
/** Hard trims (seconds) with a short fade, for sounds that must stay shorter than the API minimum. */
const TRIM = { 'ENH-01': 0.32, 'UI-01': 0.18, 'DUL-02': 0.34 };

function ff(args) {
  return execFileSync('ffmpeg', ['-hide_banner', '-nostats', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}
function loudness(file) {
  // loudnorm prints its measurement as JSON on stderr
  const out = require('child_process').spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const j = JSON.parse(out.slice(out.lastIndexOf('{'), out.lastIndexOf('}') + 1));
  const i = Number(j.input_i);
  if (Number.isFinite(i)) return i;
  // under 0.4 s there is no integrated loudness: use the mean level instead (about 2 dB under LUFS on these)
  const vd = require('child_process').spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  return Number(vd.match(/mean_volume: (\S+)/)?.[1]) + 2;
}

// node tools/audio/normalize.cjs ENH-09 …  → only those (each run re-encodes, so don't redo the rest)
const only = process.argv.slice(2);
for (const [id, p] of Object.entries(prompts)) {
  if (only.length && !only.includes(id)) continue;
  const t = TARGETS.find(([re]) => re.test(id));
  if (!t) continue;
  const file = path.join(dir, `${id}_${p.slug}.mp3`);
  const tmp = file + '.tmp.mp3';
  const filters = [];
  const cut = TRIM[id];
  if (cut) filters.push(`atrim=0:${cut}`, `afade=t=out:st=${(cut - 0.08).toFixed(2)}:d=0.08`);
  const pre = path.join(dir, `.pre-${id}.wav`);
  ff(['-y', '-i', file, ...(filters.length ? ['-af', filters.join(',')] : []), pre]);
  const now = loudness(pre);
  const gain = Number.isFinite(now) ? t[1] - now : 0;
  ff(['-y', '-i', pre, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.89:level=false`, '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '128k', tmp]);
  fs.rmSync(pre);
  fs.renameSync(tmp, file);
  console.log(`${id}: ${now.toFixed(1)} → ${t[1]} LUFS (${gain >= 0 ? '+' : ''}${gain.toFixed(1)} dB)${cut ? `, cut ${cut}s` : ''}`);
}
