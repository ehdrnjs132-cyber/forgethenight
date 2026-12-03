// Stage clears pay gold (user 2026-12-03), and from the king's 5th paid visit fresh weapons come at +10.
import { describe, expect, it } from 'vitest';
import { STAGES } from '../src/config/stages';
import { roundGold } from '../src/config/economy';
import { STAGE_GOLD_SHARE, clearStage, stageGold } from '../src/core/systems/stages';
import { rentFor } from '../src/core/systems/rent';
import { KING_GRADE, buyWeapon, freshLevel, grantDaily } from '../src/core/systems/weapons';
import type { GameState } from '../src/core/state/types';
import { runWith } from './helpers';

describe('stage gold', () => {
  it('a share of the day\'s plain rent, by the stage\'s place in its land (the 4th is the boss)', () => {
    expect(STAGE_GOLD_SHARE).toEqual([0.3, 0.4, 0.5, 1.0]);
    const s = { ...runWith([{ level: 10 }]), day: 24 } as GameState;
    STAGES.slice(0, 4).forEach((st, i) => expect(stageGold(s, st)).toBe(roundGold(rentFor(s, 24) * STAGE_GOLD_SHARE[i])));
  });

  it('clearing adds it to the purse and to the run\'s gold earned', () => {
    const s = { ...runWith([{ level: 10 }]), day: 22, gold: 100 } as GameState;
    const r = clearStage(s, STAGES[0].id);
    expect(r.gold).toBe(stageGold(s, STAGES[0]));
    expect(r.state.gold).toBe(100 + r.gold);
    expect(r.state.stats.goldEarned).toBe((s.stats.goldEarned ?? 0) + r.gold);
  });
});

describe('fresh weapons at +10 from the king\'s 5th visit', () => {
  const paid = (n: number): GameState => ({ ...runWith([]), godHammer: { rentsPaid: n, charges: 0, armed: false, counted: [] } }) as GameState;

  it('+0 before, +10 from then on', () => {
    expect(KING_GRADE).toEqual({ fromVisit: 5, level: 10 });
    expect(freshLevel(paid(4))).toBe(0);
    expect(freshLevel(paid(5))).toBe(10);
  });

  it('the morning delivery and the forge button both give them', () => {
    const g = grantDaily({ ...paid(5), grantedDays: [] });
    expect(g.granted.length).toBeGreaterThan(0);
    for (const w of g.granted) if (!w.special) expect(w.level).toBe(10);
    const before = grantDaily({ ...paid(4), grantedDays: [] });
    for (const w of before.granted) if (!w.special) expect(w.level).toBe(0);
    const b = buyWeapon({ ...paid(5), gold: 1e9, phase: 'day' });
    if (b.ok) expect(b.weapon.level).toBe(10);
  });
});

describe('with +10 starters, +10 to +15 sell for nothing (2026-12-03)', () => {
  it('a plain sword at +10..+15 is 0G after the 5th paid visit; +16 and cursed swords keep their price', async () => {
    const { sellPrice, WORTHLESS_UP_TO } = await import('../src/core/systems/economy');
    const before = { ...runWith([]), godHammer: { rentsPaid: 4, charges: 0, armed: false, counted: [] } } as GameState;
    const after = { ...before, godHammer: { rentsPaid: 5, charges: 0, armed: false, counted: [] } } as GameState;
    expect(WORTHLESS_UP_TO).toBe(15);
    expect(sellPrice(before, 12)).toBeGreaterThan(0);
    for (const lv of [10, 12, 15]) expect(sellPrice(after, lv)).toBe(0);
    expect(sellPrice(after, 16)).toBeGreaterThan(0);
    expect(sellPrice(after, 9)).toBeGreaterThan(0);
    expect(sellPrice(after, 12, false, true)).toBeGreaterThan(0); // the king's dog / snake swords
  });
});
