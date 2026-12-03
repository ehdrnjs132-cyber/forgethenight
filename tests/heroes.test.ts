// Playable characters (2026-11-30): each shifts the enhancement odds, once chosen. Since 2026-12-03 they have a
// five-stat sheet (sum 25, 5 = plain) and one special ability each (user: "폴아웃처럼 … 특별 능력 하나씩").
import { describe, expect, it } from 'vitest';
import { HEROES, STATS, heroMods, needsHeroChoice, statEffect } from '../src/config/heroes';
import { STAMINA } from '../src/config/skillTree';
import { collectEnhanceMods, effectiveRow } from '../src/core/systems/enhancement';
import { treeEffects } from '../src/core/systems/skillTree';
import { staminaMax } from '../src/core/systems/forgeSkills';
import { runWith } from './helpers';

describe('heroes', () => {
  it('four to pick from, every sheet worth the same 25 points, no two alike', () => {
    expect(HEROES.map((h) => h.id)).toEqual(['ruby', 'sera', 'mio', 'rei']);
    for (const h of HEROES) {
      expect(STATS.reduce((a, st) => a + h.stats[st.id], 0)).toBe(25);
      for (const st of STATS) expect(h.stats[st.id]).toBeGreaterThanOrEqual(1);
    }
    expect(new Set(HEROES.map((h) => JSON.stringify(h.stats))).size).toBe(4);
    expect(new Set(HEROES.map((h) => h.special.name)).size).toBe(4);
  });

  it('the stats move the odds: 루비 success, 유미 great, 미오 destroy, and so on', () => {
    const s = runWith([{ level: 5 }]);
    const row = (hero?: 'ruby' | 'sera' | 'mio' | 'rei') => effectiveRow(5, collectEnhanceMods({ ...s, hero }, s.weapons[0]));
    const base = row();
    expect(row('ruby').success).toBeCloseTo(base.success + 3);
    expect(row('sera').great).toBeCloseTo(base.great + 2);
    expect(row('mio').destroy).toBeLessThan(base.destroy);
    expect(row('rei').down).toBeLessThan(base.down);
    expect(heroMods(HEROES[0])).toEqual({ success: 3, great: -0.5, destroy: 0.4, down: 0.5 });
  });

  it('체력 changes the maximum stamina; each special lands in the effects', () => {
    const s = runWith([{ level: 5 }]);
    const ef = (hero: 'ruby' | 'sera' | 'mio' | 'rei') => treeEffects({ ...s, hero });
    expect(staminaMax({ ...s, hero: 'rei' })).toBe(STAMINA.max + statEffect('grit', 6));
    expect(staminaMax({ ...s, hero: 'mio' })).toBe(STAMINA.max + statEffect('grit', 3));
    // the specials as toned down the same day (user: 루비 속도 +10%, 유미 5%, 미오 7%, 레이 20%)
    expect(ef('ruby').speed).toBeCloseTo(treeEffects(s).speed + 0.1);
    expect(ef('sera').saleDouble).toBe(treeEffects(s).saleDouble + 5);
    expect(ef('mio').rescueDrop).toBe(7);
    expect(ef('rei').secondWind).toBe(treeEffects(s).secondWind + 20);
    // no hero chosen (an old run): nothing changes
    expect(treeEffects(s).rescueDrop).toBe(0);
  });

  it('a brand-new run asks; a run under way (or already chosen) does not', () => {
    const s = runWith([{}]);
    expect(needsHeroChoice({ ...s, day: 1, stats: { ...s.stats, enhanceAttempts: 0 } })).toBe(true);
    expect(needsHeroChoice({ ...s, day: 3 })).toBe(false);
    expect(needsHeroChoice({ ...s, day: 1, stats: { ...s.stats, enhanceAttempts: 4 } })).toBe(false);
    expect(needsHeroChoice({ ...s, hero: 'sera' })).toBe(false);
  });
});
