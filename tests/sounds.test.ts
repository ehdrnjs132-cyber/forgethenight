import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { SOUNDS, soundFile } from '../src/config/sounds';

describe('sound catalog (docs/sound-list.md, 2026-11-27)', () => {
  it('every ID is unique and has its file in public/assets/audio', () => {
    expect(new Set(SOUNDS.map((s) => s.id)).size).toBe(SOUNDS.length);
    for (const s of SOUNDS) expect(existsSync(`public/assets/audio/${soundFile(s)}`), soundFile(s)).toBe(true);
  });

  it('ready.json lists only known IDs', () => {
    const ready = JSON.parse(readFileSync('public/assets/audio/ready.json', 'utf8')) as string[];
    const ids = new Set(SOUNDS.map((s) => s.id));
    for (const id of ready) expect(ids.has(id), id).toBe(true);
  });
});
