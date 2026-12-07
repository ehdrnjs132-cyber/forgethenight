// Bandwidth (2026-12-07): every image the WebP list names has its copy, made from the original as it is now
// (tools/art/to-webp.mjs; a redrawn original needs the script run again, or the old copy would show).
import crypto from 'node:crypto';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import list from '../src/config/webp-assets.json';

const entries = Object.entries(list as Record<string, string>);
const hashOf = (file: string) => crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 12);

describe('WebP copies', () => {
  it('exist for every listed image, are smaller, and match the original (else: node tools/art/to-webp.mjs)', () => {
    expect(entries.length).toBeGreaterThan(100);
    const stale: string[] = [];
    for (const [p, hash] of entries) {
      const src = `public/${p}`;
      const webp = src.replace(/\.(png|jpe?g)$/i, '.webp');
      expect(fs.existsSync(webp), webp).toBe(true);
      expect(fs.statSync(webp).size, webp).toBeLessThan(fs.statSync(src).size);
      if (hashOf(src) !== hash) stale.push(p);
    }
    expect(stale).toEqual([]);
  });

  it('leave the KakaoTalk share cards alone', () => {
    expect(entries.some(([p]) => p.startsWith('assets/share/'))).toBe(false);
  });
});
