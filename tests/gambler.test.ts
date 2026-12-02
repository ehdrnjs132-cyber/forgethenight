// The gambler's help before an unpayable rent (user 2026-11-30).
import { describe, expect, it } from 'vitest';
import { GAMBLER } from '../src/config/economy';
import type { GameState } from '../src/core/state/types';
import { collectLoan, gamblerOffer, playRescue, rentShortTomorrow, takeLoan } from '../src/core/systems/gambler';
import { collectRent, rentFor, rentTotal } from '../src/core/systems/rent';
import { runWith } from './helpers';

/** The evening before the king's visit with `gold` in the purse. */
function eve(gold: number, extra: Partial<GameState> = {}): GameState {
  const s = runWith([{}]);
  return { ...s, day: 12, rentDueDay: 13, gold, ...extra };
}

/** The same evening early in the run, when the free rescue is still on offer. */
const EARLY = { day: 9, rentDueDay: 10 };

/** Play rescue cards until one wins or the tries run out, always picking the left card. */
function playUntilDone(s: GameState) {
  let st = s;
  for (let i = 0; i < GAMBLER.rescueTries; i++) {
    const r = playRescue(st, 0);
    if (!r.ok) throw new Error('blocked');
    st = r.state;
    if (r.over) return { state: st, win: r.win, losses: r.losses };
  }
  throw new Error('never over');
}

describe('gambler', () => {
  it('nothing when the purse is enough, or the king is not due tomorrow', () => {
    const need = rentFor(eve(0), 13);
    expect(gamblerOffer(eve(need))).toBeNull();
    expect(gamblerOffer(eve(0, { rentDueDay: 15 }))).toBeNull();
    expect(rentShortTomorrow(eve(10))?.missing).toBe(need - 10);
  });

  it('first time: a rescue bet; a win pays the whole rent and the purse stays (2026-11-30)', () => {
    // find a seed whose first card is O at the left
    for (let seed = 1; seed < 50; seed++) {
      const s = eve(10, { rng: seed, ...EARLY });
      const r = playRescue(s, 0);
      if (!r.ok || !r.win) continue;
      expect(r.state.gold).toBe(s.gold + rentFor(s, 10));
      expect(collectRent({ ...r.state, day: 10 }).state.gold).toBe(s.gold);
      expect(r.state.gamblerRescue?.result).toBe('won');
      expect(collectRent({ ...r.state, day: 10 }).notice?.lifeLost).toBe(false);
      return;
    }
    throw new Error('no winning seed');
  });

  it('up to GAMBLER.rescueTries tries; all X in a row and the run ends at the rent', () => {
    for (let seed = 1; seed < 400; seed++) {
      const r = playUntilDone(eve(10, { rng: seed, ...EARLY }));
      if (r.win) continue;
      expect(r.losses).toBe(GAMBLER.rescueTries);
      expect(r.state.gamblerRescue?.result).toBe('lost');
      expect(gamblerOffer(r.state)).not.toBe('rescue');
      expect(collectRent({ ...r.state, day: 10 }).notice?.lifeLost).toBe(true);
      return;
    }
    throw new Error('no losing seed');
  });

  it('the free rescue only up to day ' + GAMBLER.rescueUntilDay + '; later the cards or a loan', () => {
    expect(gamblerOffer(eve(10, { day: GAMBLER.rescueUntilDay, rentDueDay: GAMBLER.rescueUntilDay + 1 }))).toBe('rescue');
    expect(gamblerOffer(eve(10, { day: GAMBLER.rescueUntilDay + 1, rentDueDay: GAMBLER.rescueUntilDay + 2 }))).toBe('loan');
  });

  it('after the rescue: points to the cards when they can save you, else lends once', () => {
    const used = { gamblerRescue: { day: 3, losses: 0, result: 'won' as const } };
    const need = rentFor(eve(0), 13);
    // half the purse doubled covers it → "win at cards"
    expect(gamblerOffer(eve(Math.ceil(need * 0.7), used))).toBe('tryCards');
    // far too little → a loan
    const poor = eve(10, used);
    expect(gamblerOffer(poor)).toBe('loan');
    const l = takeLoan(poor);
    expect(l.ok).toBe(true);
    if (!l.ok) return;
    expect(l.state.gold).toBeGreaterThanOrEqual(need);
    expect(l.dueDay).toBe(12 + GAMBLER.loanDays);
    // once a run
    expect(gamblerOffer({ ...l.state, gold: 10 })).toBeNull();
  });

  it('from DAY 25 the loan covers what the king really takes, the last visit floor too (bug 2026-12-02)', () => {
    // DAY 26 paid 10,800G with 재산세: on DAY 31 he asks at least that ×1.16⁵, far above the plain rent
    const s = eve(2822, { day: 30, rentDueDay: 31, loanUsed: false, gamblerRescue: { day: 9, losses: 0, result: 'won' }, lastRent: { day: 26, amount: 10_800, paid: 10_800, lifeLost: false, wealth: 4_000 } });
    const total = rentTotal(s, 31, 0);
    expect(total).toBeGreaterThan(rentFor(s, 31));
    expect(rentShortTomorrow(s)?.need).toBe(total);
    expect(gamblerOffer(s)).toBe('loan');
    const l = takeLoan(s);
    if (!l.ok) throw new Error('no loan');
    // next morning the king is paid and the run goes on
    const morning = collectRent({ ...l.state, day: 31 });
    expect(morning.notice?.lifeLost).toBe(false);
    expect(morning.state.lives).toBeGreaterThan(0);
    // and with the gold in hand there is nothing to offer
    expect(gamblerOffer({ ...s, gold: total })).toBeNull();
  });

  it('the loan comes back on its day; without the gold the run ends', () => {
    const s = eve(5000, { loan: { amount: 800, dueDay: 15 }, loanUsed: true });
    expect(collectLoan({ ...s, day: 14 }).notice).toBeNull();
    const paid = collectLoan({ ...s, day: 15 });
    expect(paid.notice).toEqual({ amount: 800, paid: true });
    expect(paid.state.gold).toBe(4200);
    expect(paid.state.loan).toBeNull();
    const broke = collectLoan({ ...s, day: 15, gold: 100 });
    expect(broke.notice?.paid).toBe(false);
    expect(broke.state.lives).toBe(0);
  });
});
