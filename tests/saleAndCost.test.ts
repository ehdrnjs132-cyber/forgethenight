// 첫 손님 counts only paid sales and shows on the price; the DAY 1-100 economy fix (2026-12-03).
import { describe, expect, it } from 'vitest';
import { enhanceCost, enhanceCostFor, firstSaleBonus, sell, sellPrice, sellPriceNow } from '../src/core/systems/economy';
import { WEALTH, roundGold } from '../src/config/economy';
import { rentAmount, rentFor, wealthTax } from '../src/core/systems/rent';
import { nodeCost } from '../src/core/systems/skillTree';
import type { GameState } from '../src/core/state/types';
import { runWith } from './helpers';

describe('첫 손님 (first sale of the day)', () => {
  const withGift = (weapons: Parameters<typeof runWith>[0]): GameState => ({ ...runWith(weapons), perks: { s_first: 1 }, phase: 'day' }) as GameState;

  it('the price shown is the price paid: +30% on the first paid sale', () => {
    const s = withGift([{ level: 24 }, { level: 20 }]);
    const w = s.weapons[0];
    const plain = sellPrice(s, w.level, w.golden, !!w.special);
    expect(firstSaleBonus(s)).toBeCloseTo(0.15); // 30% a level until the nerf of 2026-12-03
    expect(sellPriceNow(s, w)).toBeGreaterThan(plain);
    const r = sell(s, w.id);
    if (!r.ok) throw new Error(r.reason);
    expect(r.price).toBe(sellPriceNow(s, w));
    // the second sale of the day is plain
    expect(firstSaleBonus(r.state)).toBe(0);
    expect(sellPriceNow(r.state, r.state.weapons[0])).toBe(sellPrice(r.state, 20));
  });

  it('clearing away a +0 weapon (0G) does not use the bonus up (the bug)', () => {
    const s = withGift([{ level: 0 }, { level: 24 }]);
    const cleared = sell(s, s.weapons[0].id);
    if (!cleared.ok) throw new Error(cleared.reason);
    expect(cleared.price).toBe(0);
    expect(firstSaleBonus(cleared.state)).toBeCloseTo(0.15);
    const w = cleared.state.weapons[0];
    const r = sell(cleared.state, w.id);
    if (!r.ok) throw new Error(r.reason);
    expect(r.price).toBeGreaterThan(sellPrice(cleared.state, 24));
  });
});

describe('the DAY 1-100 economy fix (2026-12-03)', () => {
  const at = (day: number, gold: number) => ({ ...runWith([]), day, gold }) as GameState;

  it('from +40 a sword sells ×2 every 5 levels: a level a day keeps pace with the rent', () => {
    const s = at(50, 0);
    expect(sellPrice(s, 45) / sellPrice(s, 40)).toBeCloseTo(2, 1);
    expect(sellPrice(s, 100) / sellPrice(s, 95)).toBeCloseTo(2, 1);
    // a sword of the day's level stays some 10-25 rents' worth, from DAY 50 to DAY 100 (since 2026-12-07 the
    // rent grows 17% a day from DAY 20, so late on it slowly gains on the sword: at least 5 rents by DAY 100)
    for (const d of [50, 60, 80, 100]) {
      const ratio = sellPrice(s, d) / rentAmount(d);
      expect(ratio, `DAY ${d}`).toBeGreaterThan(5);
      expect(ratio, `DAY ${d}`).toBeLessThan(30);
    }
  });

  it('a strike costs the table again (a 75th of the sale), whatever the purse', () => {
    expect(enhanceCostFor(at(60, 1e12), 60)).toBe(enhanceCost(60));
    expect(enhanceCostFor(at(60, 100), 60)).toBe(enhanceCost(60));
    expect(Math.round(sellPrice(at(60, 0), 60) / enhanceCost(60))).toBe(75);
  });

  it('the wealth share is capped at twice the rent or a tenth of the gold, whichever is larger', () => {
    expect(WEALTH.goldCap).toBe(0.1);
    const rich = at(60, 10_000_000_000);
    expect(wealthTax(rich, 60)).toBe(roundGold(10_000_000_000 * 0.1));
    const modest = at(60, 5_000_000);
    expect(wealthTax(modest, 60)).toBeLessThanOrEqual(roundGold(rentFor(modest, 60) * WEALTH.capMul));
  });

  it('a star costs its fixed price: no purse share, no floor from an older, richer purse', () => {
    const s = { ...at(40, 1_000_000), treeNodes: ['od1n', 'od1m', 'od1'], treeLinePaid: { od1: 900_000_000 } } as GameState;
    expect(nodeCost(s, 'od2n')).toBe(230);
    expect(nodeCost({ ...s, gold: 1e12 }, 'od2n')).toBe(230);
  });
});

describe('time stone takes the scrap money back (2026-12-03)', () => {
  it('a destroy that paid 고철 줍기 money, undone: the weapon returns and the money goes back', async () => {
    const { enhance } = await import('../src/core/systems/enhancement');
    const { undoEnhance } = await import('../src/core/systems/economy');
    const s = { ...runWith([{ level: 20 }]), perks: { b_scrap: 2 }, items: { timeStone: 1 }, gold: 1_000_000, phase: 'day' } as GameState;
    const r = enhance(s, s.weapons[0].id, { force: 'destroy' });
    if (!r.ok) throw new Error(r.blocked);
    expect(r.result.refund).toBeGreaterThan(0);
    const u = undoEnhance(r.state);
    if (!u.ok) throw new Error(u.reason);
    expect(u.state.weapons[0].level).toBe(20);
    expect(u.state.gold).toBe(r.state.gold - r.result.refund);
  });
});
