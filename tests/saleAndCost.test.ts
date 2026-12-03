// 첫 손님 counts only paid sales and shows on the price; strikes from +50 are capped by the purse (2026-12-03).
import { describe, expect, it } from 'vitest';
import { COST_CAP, cappedEnhanceCost, enhanceCost, firstSaleBonus, sell, sellPrice, sellPriceNow } from '../src/core/systems/economy';
import { roundGold } from '../src/config/economy';
import type { GameState } from '../src/core/state/types';
import { runWith } from './helpers';

describe('첫 손님 (first sale of the day)', () => {
  const withGift = (weapons: Parameters<typeof runWith>[0]): GameState => ({ ...runWith(weapons), perks: { s_first: 1 }, phase: 'day' }) as GameState;

  it('the price shown is the price paid: +30% on the first paid sale', () => {
    const s = withGift([{ level: 24 }, { level: 20 }]);
    const w = s.weapons[0];
    const plain = sellPrice(s, w.level, w.golden, !!w.special);
    expect(firstSaleBonus(s)).toBeCloseTo(0.3);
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
    expect(firstSaleBonus(cleared.state)).toBeCloseTo(0.3);
    const w = cleared.state.weapons[0];
    const r = sell(cleared.state, w.id);
    if (!r.ok) throw new Error(r.reason);
    expect(r.price).toBeGreaterThan(sellPrice(cleared.state, 24));
  });
});

describe('strike cost cap from +50', () => {
  const at = (gold: number) => ({ ...runWith([]), gold }) as GameState;

  it('below +50 nothing changes', () => {
    expect(cappedEnhanceCost(at(10), 49)).toBe(enhanceCost(49));
  });

  it('from +50: 3% of the gold held, whatever the level, never less than a +50 strike', () => {
    expect(COST_CAP).toEqual({ fromLevel: 50, goldShare: 0.03 });
    expect(cappedEnhanceCost(at(10_000_000), 60)).toBe(roundGold(300_000));
    expect(cappedEnhanceCost(at(10_000_000), 80)).toBe(roundGold(300_000));
    expect(cappedEnhanceCost(at(3_000_000), 60)).toBe(enhanceCost(50)); // 90,000 < the +50 floor
    // a near-empty purse still pays the +50 price
    expect(cappedEnhanceCost(at(100), 80)).toBe(enhanceCost(50));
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
