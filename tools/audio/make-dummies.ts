// Dummy sound files for every ID in src/config/sounds.ts (user 2026-11-27: "더미로 만들어줄수있나").
// Effects: a short beep, pitched by ID so different sounds are told apart; music: a quiet 16 s chord loop;
// ambience: 8 s of soft brown noise. Existing files are never overwritten (real sounds stay).
//
//   npx tsx tools/audio/make-dummies.ts            → only missing files
//   npx tsx tools/audio/make-dummies.ts --force    → every file, real ones included (careful)
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { SOUNDS, soundFile } from '../../src/config/sounds';

const OUT = 'public/assets/audio';
const force = process.argv.includes('--force');
mkdirSync(OUT, { recursive: true });

let made = 0;
SOUNDS.forEach((s, i) => {
  const path = `${OUT}/${soundFile(s)}`;
  if (existsSync(path) && !force) return;
  let src: string;
  if (s.kind === 'bgm') {
    const f = 110 + (i % 10) * 11;
    src = `aevalsrc=0.12*sin(2*PI*${f}*t)+0.08*sin(2*PI*${f * 1.5}*t)+0.05*sin(2*PI*${f * 2}*t):d=16:s=44100,tremolo=f=0.5:d=0.4`;
  } else if (s.kind === 'amb') {
    src = `anoisesrc=d=8:c=brown:a=0.08,lowpass=f=${400 + i * 40}`;
  } else {
    const f = 300 + ((i * 97) % 1500);
    const d = s.id.startsWith('GOV') || s.id.startsWith('KNG-05') ? 1.2 : s.id.startsWith('ENH-07') || s.id.startsWith('ENH-09') ? 0.5 : 0.18;
    src = `sine=f=${f}:d=${d},volume=0.35,afade=t=out:st=${Math.max(0, d - 0.08).toFixed(2)}:d=0.08`;
  }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', src, '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '64k', path], { stdio: 'inherit' });
  made++;
});
// the IDs whose file is a real sound: empty until the team swaps files in
const ready = `${OUT}/ready.json`;
if (!existsSync(ready)) writeFileSync(ready, '[]\n');
console.log(`made ${made} dummy files in ${OUT} (${SOUNDS.length} sounds in the catalog)`);
