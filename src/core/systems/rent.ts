// The king's rent (user decisions 2026-11-19/20): he comes every 5 days (7 from 2026-11-26, 5 since 2026-11-27) and the rent rises every day.
// Rent that cannot be paid ENDS THE RUN (2026-11-20, like Bills Must Be Paid; it used to cost a life),
// unless 왕의 자비 puts it off once. Pure functions over GameState.
import { RENT, WEALTH, roundGold } from '../../config/economy';
import { Rng } from '../rng';
import type { GameState, RentNotice } from '../state/types';
import { treeEffects } from './skillTree';
import { countRentPaid } from './godHammer';
import { offerPerks } from './rentPerks';
import { godHammer } from './godHammer';
import { SPECIAL_LINES, specialGrantDue } from '../../config/specialWeapons';
import { deliverCursed } from './weapons';

/**
 * A visit was paid: 신의 망치 counts it, then the 왕의 하사품 — the kickback, the stones, and the three
 * cards to pick from (2026-11-27). `paid` is what actually left the purse for this visit.
 */
function rentPaid(state: GameState, day: number, paid: number): GameState {
  let s = countRentPaid(state, day);
  // 왕의 저주받은 무기 (user 2026-11-30): every odd-numbered paid visit, a dog or a snake one at random
  // It waits while the 하사품 cards are open and comes with the pick (user 2026-11-30: "하사품 받고나서 무기
  // 주는걸로"); with no cards to pick it comes at once. A full rack keeps it for the next morning.
  let cursedLine: (typeof SPECIAL_LINES)[number] | null = null;
  if (specialGrantDue(godHammer(s).rentsPaid)) {
    const rng = new Rng(s.rng);
    cursedLine = rng.pick(SPECIAL_LINES);
    s = { ...s, rng: rng.state, cursedPending: [...(s.cursedPending ?? []), cursedLine] };
    if (s.lastRent) s = { ...s, lastRent: { ...s.lastRent, cursed: cursedLine } };
  }
  const e = treeEffects(s);
  const back = Math.round(paid * e.rentKickback);
  if (back > 0) s = { ...s, gold: s.gold + back };
  if (e.rentProtect > 0 || e.rentLuck > 0)
    s = { ...s, items: { ...s.items, protect: (s.items.protect ?? 0) + e.rentProtect, master: (s.items.master ?? 0) + e.rentLuck } };
  s = offerPerks(s, paid);
  if (cursedLine && !s.perkOffer) {
    const d = deliverCursed(s);
    s = d.state;
    if (!d.given.length && s.lastRent) s = { ...s, lastRent: { ...s.lastRent, cursedWaits: true } };
  }
  return s;
}

/** Base rent the king asks on `day` (before the tree's discount). */
export function rentAmount(day: number): number {
  return roundGold(RENT.base * Math.pow(RENT.growth, Math.max(0, day - 1)));
}

/** Rent on `day` for this run, after 왕과의 거래. */
export function rentFor(state: GameState, day: number): number {
  const cut = Math.min(0.8, treeEffects(state).rentCut);
  return roundGold(rentAmount(day) * (1 - cut));
}

/**
 * 재산세 (DAY 25+, config WEALTH): a share of the gold above a few rents' reserve, on top of the rent.
 * It never makes a payable rent unpayable (the reserve is three rents and the share a fifth).
 */
export function wealthTax(state: GameState, day: number, gold = state.gold): number {
  if (day < WEALTH.fromDay) return 0;
  const over = gold - WEALTH.rentFree * rentFor(state, day);
  return over > 0 ? roundGold(over * WEALTH.rentShare) : 0;
}

/**
 * Once the purse has set the king's price (a paid visit with 재산세), it never comes down: the next visit asks at
 * least that payment grown day by day at the rent's own rate (RENT.growth, as before DAY 25), however much gold
 * was spent since (2026-12-02, user: "재산이 줄어들어도 그대로 올라가야 해, 예전의 day25 전 올라가는 비율과 같이").
 */
export function rentFloor(state: GameState, day: number): number {
  const last = state.lastRent;
  if (day < WEALTH.fromDay || !last || !last.wealth || last.paid <= 0 || last.prepaid) return 0;
  return roundGold(last.amount * Math.pow(RENT.growth, Math.max(0, day - last.day)));
}

/** Everything the king takes on `day` with `gold` in the purse. */
export function rentTotal(state: GameState, day: number, gold = state.gold): number {
  return Math.max(rentFor(state, day) + wealthTax(state, day, gold), rentFloor(state, day));
}

/** First visit for a run (or an older save): RENT.firstAfter days from `day`. */
export function rentDueDay(state: GameState): number {
  return state.rentDueDay ?? state.day + RENT.firstAfter;
}

/** 왕의 자비 is owned and not used yet this run. */
export function mercyLeft(state: GameState): boolean {
  return treeEffects(state).mercy && !state.mercyUsed;
}

/**
 * Morning check: on (or after) the due day the king collects, then sets his next visit RENT.minGap..maxGap (5) days later.
 * Short of gold: the run ends (lives go to 0, which GameCore.morning turns into the game over), or
 * 왕의 자비 lets it go once and nothing is taken.
 */
export function collectRent(prev: GameState): { state: GameState; notice: RentNotice | null } {
  const due = rentDueDay(prev);
  if (prev.day < due) return { state: prev.rentDueDay === undefined ? { ...prev, rentDueDay: due } : prev, notice: null };
  const base = rentFor(prev, prev.day);
  const rng = new Rng(prev.rng);
  // 왕의 총애: every next visit a day later
  const next = prev.day + RENT.minGap + rng.int(RENT.maxGap - RENT.minGap + 1) + treeEffects(prev).rentDelay;
  if (prev.rentPrepaid) {
    // paid in advance: the king leaves satisfied. The notice tells what was actually paid back then
    // (older saves did not keep it: 0 = unknown, and the notice then names no amount).
    const notice: RentNotice = {
      day: prev.day,
      amount: base,
      paid: prev.rentPrepaidAmount ?? 0,
      lifeLost: false,
      prepaid: true,
      ...(prev.rentPrepaidDay !== undefined ? { prepaidDay: prev.rentPrepaidDay } : {}),
    };
    const { rentPrepaidAmount: _a, rentPrepaidDay: _d, ...rest } = prev;
    // a paid visit counts toward 신의 망치 (once per visit day, in the same state as the payment)
    const st = rentPaid({ ...rest, rng: rng.state, rentDueDay: next, lastRent: notice, rentPrepaid: false }, prev.day, notice.paid);
    return { state: st, notice: st.lastRent ?? notice };
  }
  const amount = rentTotal(prev, prev.day);
  if (prev.gold >= amount) {
    // the part above the plain rent: the purse's share, or the floor the last such visit set
    const wealth = amount - base;
    const notice: RentNotice = { day: prev.day, amount, paid: amount, lifeLost: false, ...(wealth > 0 ? { wealth } : {}) };
    const st = rentPaid({ ...prev, gold: prev.gold - amount, rng: rng.state, rentDueDay: next, lastRent: notice }, prev.day, amount);
    return { state: st, notice: st.lastRent ?? notice };
  }
  if (mercyLeft(prev)) {
    const notice: RentNotice = { day: prev.day, amount: base, paid: 0, lifeLost: false, mercy: true };
    return { state: { ...prev, rng: rng.state, rentDueDay: next, lastRent: notice, mercyUsed: true }, notice };
  }
  const notice: RentNotice = { day: prev.day, amount: base, paid: 0, lifeLost: true };
  return { state: { ...prev, lives: 0, rng: rng.state, rentDueDay: next, lastRent: notice }, notice };
}

/** First line of the morning rent notice: always the amount that actually left the purse. */
export function rentPaidLine(n: RentNotice): string {
  if (!n.prepaid)
    return n.wealth
      ? `DAY ${n.day} 세금 ${n.amount.toLocaleString()}G를 냈습니다. (재산세 ${n.wealth.toLocaleString()}G 포함)`
      : `DAY ${n.day} 세금 ${n.amount.toLocaleString()}G를 냈습니다.`;
  if (n.paid <= 0) return `DAY ${n.day} 세금은 미리 내 두었습니다.`; // older save: amount not kept
  const when = n.prepaidDay !== undefined ? `DAY ${n.prepaidDay}에 ` : '';
  return `DAY ${n.day} 세금은 ${when}${n.paid.toLocaleString()}G로 미리 내 두었습니다.`;
}

// 세금 미리 내기 was removed on 2026-11-26 (user request). collectRent above still honours a visit that
// an older save already paid in advance, so nobody pays twice.
