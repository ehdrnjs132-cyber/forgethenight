// DAY 25+: rent, stars and Morr's goods priced by the purse (user 2026-12-01, config WEALTH).
import { describe, expect, it } from 'vitest';
import { WEALTH, roundGold } from '../src/config/economy';
import { collectRent, rentAmount, rentFor, rentTotal, wealthTax } from '../src/core/systems/rent';
import { buyNode, nodeBaseCost, nodeCost, ownedCount, starWealthShare, treeSpent } from '../src/core/systems/skillTree';
import { openMerchant, shopPrice } from '../src/core/systems/economy';
import { TREE } from '../src/config/skillTree';
import { withNodes } from './helpers';

// a star straight off the anvil
const FIRST = TREE.find((n) => n.from === 'root')!.id;

const at = (day: number, gold: number) => ({ ...withNodes([]), day, gold, rentDueDay: day });

describe('재산 비례 가격 (DAY 25+)', () => {
  it('prices round to tens under 1,000G and to hundreds above', () => {
    expect(roundGold(950)).toBe(950);
    expect(roundGold(1_080)).toBe(1_100);
    expect(roundGold(12_880)).toBe(12_900);
    expect(rentAmount(31) % 100).toBe(0);
  });

  it('nothing changes before DAY 25', () => {
    const s = at(24, 1_000_000);
    expect(wealthTax(s, 24)).toBe(0);
    expect(nodeCost(s, FIRST)).toBe(nodeBaseCost(s, FIRST));
    expect(shopPrice(s, { item: 'protect', price: 1_200, left: 1 })).toBe(1_200);
  });

  it('the king taxes only the gold above three rents, a fifth of it', () => {
    const rent = rentFor(at(31, 0), 31);
    expect(wealthTax(at(31, rent * 3), 31)).toBe(0);
    expect(wealthTax(at(31, 100_000), 31)).toBe(roundGold((100_000 - rent * 3) * WEALTH.rentShare));
  });

  it('collects the rent plus the 재산세 and says so', () => {
    const s = at(31, 375_000);
    const want = rentTotal(s, 31);
    const r = collectRent(s);
    expect(r.notice?.amount).toBe(want);
    expect(r.notice?.wealth).toBe(want - rentFor(s, 31));
    expect(r.state.gold).toBeLessThanOrEqual(375_000 - want + Math.round(want)); // kickbacks may add a little back
    expect(r.state.lives).toBeGreaterThan(0);
  });

  it('never turns a payable rent into an unpayable one', () => {
    for (const day of [25, 31, 41, 51]) {
      const rent = rentFor(at(day, 0), day);
      for (const gold of [rent, rent * 2, rent * 3 + 1, rent * 10, rent * 100]) expect(rentTotal(at(day, gold), day)).toBeLessThanOrEqual(gold);
    }
  });

  it('a star costs at least a share of the gold, more the more stars are owned', () => {
    const s = at(30, 1_000_000);
    expect(starWealthShare(s)).toBeCloseTo(WEALTH.starShare + WEALTH.starStep * ownedCount(s));
    expect(nodeCost(s, FIRST)).toBe(roundGold(1_000_000 * starWealthShare(s)));
    const r = buyNode(s, FIRST);
    if (!r.ok) throw new Error(r.reason);
    expect(starWealthShare(r.state)).toBeGreaterThan(starWealthShare(s));
    // the reset book gives back only the star's own price
    expect(treeSpent(r.state)).toBe(nodeBaseCost(s, FIRST));
  });

  it('Morr asks a share of a rich purse for his stones', () => {
    const s = at(30, 375_000);
    expect(shopPrice(s, { item: 'protect', price: 1_200, left: 1 })).toBe(roundGold(375_000 * 0.03));
    expect(shopPrice(s, { item: 'key', price: 600, left: 1 })).toBe(600); // keys keep their own price
    expect(shopPrice(at(30, 20_000), { item: 'protect', price: 1_200, left: 1 })).toBe(1_200);
  });

  it('a line never gets cheaper: its next star costs at least 1.5× the last one the purse priced', () => {
    const first = TREE.find((n) => n.id === FIRST)!;
    const next = TREE.find((n) => n.from === FIRST && n.dir === first.dir)!;
    const other = TREE.find((n) => n.from === 'root' && n.dir !== first.dir)!;
    const r = buyNode(at(30, 1_000_000), FIRST);
    if (!r.ok) throw new Error(r.reason);
    expect(r.state.treeLinePaid?.[FIRST]).toBe(r.cost); // remembered per star since 2026-12-03
    // the gold drops: the same line still costs 1.5× what was paid; another line only its usual price
    const poor = { ...r.state, gold: 200_000 };
    expect(nodeCost(poor, next.id)).toBe(roundGold(r.cost * WEALTH.lineStep));
    expect(nodeCost(poor, other.id)).toBeLessThan(r.cost);
  });

  it('Morr brings a time stone every second visit, for half the gold held', () => {
    const shelf = (day: number) => openMerchant({ ...at(day, 400_000), merchant: null }).merchant!.stock.map((e) => e.item);
    expect(shelf(16)).toContain('timeStone');
    expect(shelf(24)).toContain('timeStone');
    expect(shelf(20)).not.toContain('timeStone');
    expect(shelf(12)).not.toContain('timeStone'); // from DAY 15
    expect(shopPrice(at(16, 400_000), { item: 'timeStone', price: 3_000, left: 1 })).toBe(200_000);
    expect(shopPrice(at(16, 2_000), { item: 'timeStone', price: 3_000, left: 1 })).toBe(3_000);
  });

  // 2026-12-02 (user: "왕이 내 돈을 뺏어가는 … 그거땜에 죽는다? … 이탈"): no floor from past payments, a cap,
  // and only the plain rent can end a run
  it('a past wealth payment sets no floor: poorer later, only the plain rent and today\'s share', () => {
    const paid = collectRent(at(31, 375_000));
    expect(paid.notice!.wealth).toBeGreaterThan(0);
    const later = { ...paid.state, day: 36, gold: 50_000 };
    expect(rentTotal(later, 36)).toBe(rentFor(later, 36) + wealthTax(later, 36));
    expect(rentTotal({ ...later, gold: 0 }, 36)).toBe(rentFor(later, 36));
  });

  it('the wealth share is never more than WEALTH.capMul plain rents', () => {
    expect(WEALTH.capMul).toBe(2);
    const rent = rentFor(at(40, 0), 40);
    expect(wealthTax(at(40, 100_000_000), 40)).toBe(roundGold(rent * WEALTH.capMul));
    expect(rentTotal(at(40, 100_000_000), 40)).toBe(rent + roundGold(rent * WEALTH.capMul));
  });

  it('the plain rent decides: with it in the purse the run goes on, without it the run ends', () => {
    for (const day of [25, 31, 41, 51]) {
      const rent = rentFor(at(day, 0), day);
      const ok = collectRent({ ...at(day, rent), rentDueDay: day });
      expect(ok.notice?.lifeLost).toBe(false);
      expect(ok.state.lives).toBeGreaterThan(0);
      const short = collectRent({ ...at(day, rent - 100), rentDueDay: day, mercyUsed: true });
      expect(short.notice?.lifeLost).toBe(true);
    }
  });
});
