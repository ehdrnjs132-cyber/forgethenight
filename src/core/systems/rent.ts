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
  // every coin the king took this run feeds him (살찐 왕) and fills his vault (왕의 금고), 2026-12-07
  let s = countRentPaid({ ...state, taxPaid: (state.taxPaid ?? 0) + Math.max(0, paid) }, day);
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
  const early = Math.max(0, Math.min(day, RENT.lateFrom) - 1);
  const late = Math.max(0, day - RENT.lateFrom);
  return roundGold(RENT.base * Math.pow(RENT.growth, early) * Math.pow(RENT.lateGrowth, late));
}

/** Rent on `day` for this run, after 왕과의 거래. */
export function rentFor(state: GameState, day: number): number {
  const cut = Math.min(0.8, treeEffects(state).rentCut);
  return roundGold(rentAmount(day) * (1 - cut));
}

/**
 * 재산세 (DAY 25+, config WEALTH): a share of the gold above a few rents' reserve, on top of the rent, and
 * never more than WEALTH.capMul rents (2026-12-02). It is taken from what the purse holds that day only, so it
 * can never make a payable rent unpayable: only the plain rent can end a run.
 *
 * 2026-12-02 (user: "왕이 나타나서 내 돈을 뺏어가는 … 그거땜에 죽는다? … 이탈"): the old floor that kept the
 * tax at the last wealth payment × 1.16^days, whatever was spent since, is gone; so is the uncapped share.
 */
export function wealthTax(state: GameState, day: number, gold = state.gold): number {
  if (day < WEALTH.fromDay) return 0;
  const rent = rentFor(state, day);
  const over = gold - WEALTH.rentFree * rent;
  const cap = Math.max(rent * WEALTH.capMul, gold * WEALTH.goldCap);
  return over > 0 ? Math.min(roundGold(over * WEALTH.rentShare), roundGold(cap)) : 0;
}

/** Everything the king takes on `day` with `gold` in the purse. */
export function rentTotal(state: GameState, day: number, gold = state.gold): number {
  return rentFor(state, day) + wealthTax(state, day, gold);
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
  // the king is dead: nobody comes for the tax any more (2026-12-07)
  if (prev.kingSlain) return { state: prev, notice: null };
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
  // the plain rent decides life or death; the wealth share is only what the purse can spare on top
  const amount = Math.min(rentTotal(prev, prev.day), prev.gold);
  if (prev.gold >= base) {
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

/**
 * 세금 예보 (2026-12-07, docs/FINAL_DIRECTION.md 5.5): the first visit this run cannot pay if the gold keeps
 * coming in at the run's average so far (all gold earned ÷ days played) and only the plain tax goes out.
 * A rough guide, not a promise: null when the next `horizon` days look payable (or the king is dead).
 */
export function taxWall(state: GameState, horizon = 40): { day: number; amount: number } | null {
  if (state.kingSlain) return null;
  const income = (state.stats.goldEarned ?? 0) / Math.max(1, state.day - 1);
  let gold = state.gold;
  let prev = state.day;
  for (let d = rentDueDay(state); d <= state.day + horizon; d += RENT.minGap) {
    gold += income * Math.max(0, d - prev);
    const need = rentFor(state, d);
    if (gold < need) return { day: d, amount: need };
    gold -= need;
    prev = d;
  }
  return null;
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
