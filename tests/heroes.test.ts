// Playable characters (2026-11-30): each shifts the enhancement odds a little, once chosen.
import { describe, expect, it } from 'vitest';
import { HEROES, needsHeroChoice } from '../src/config/heroes';
import { collectEnhanceMods, effectiveRow } from '../src/core/systems/enhancement';
import { runWith } from './helpers';

describe('heroes', () => {
  it('three to pick from, each with a different touch', () => {
    expect(HEROES.map((h) => h.id)).toEqual(['ruby', 'sera', 'mio', 'rei']);
    const s = runWith([{ level: 5 }]);
    const row = (hero?: 'ruby' | 'sera' | 'mio' | 'rei') => effectiveRow(5, collectEnhanceMods({ ...s, hero }, s.weapons[0]));
    const base = row();
    expect(row('ruby').success).toBeCloseTo(base.success + 3);
    expect(row('sera').great).toBeCloseTo(base.great + 2);
    expect(row('rei').great).toBeCloseTo(base.great + 1);
    expect(row('rei').down).toBeLessThan(base.down);
    expect(row('mio').down).toBeCloseTo(base.down - 1);
    expect(row('mio').destroy).toBeLessThanOrEqual(base.destroy);
  });

  it('a brand-new run asks; a run under way (or already chosen) does not', () => {
    const s = runWith([{}]);
    expect(needsHeroChoice({ ...s, day: 1, stats: { ...s.stats, enhanceAttempts: 0 } })).toBe(true);
    expect(needsHeroChoice({ ...s, day: 3 })).toBe(false);
    expect(needsHeroChoice({ ...s, day: 1, stats: { ...s.stats, enhanceAttempts: 4 } })).toBe(false);
    expect(needsHeroChoice({ ...s, hero: 'sera' })).toBe(false);
  });
});
