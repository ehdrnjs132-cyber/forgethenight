// The gambler's help when the rent cannot be paid (user 2026-11-30). On the evening before the king's
// visit, with the purse short:
//   1. the first time in a run, up to day GAMBLER.rescueUntilDay: a free card bet. O → he pays what is missing. X → he lets you try again,
//      up to GAMBLER.rescueTries; the last X ends it ("죽는 게 운명이구나") and the king takes the forge.
//   2. after that: if tonight's card game can still win enough, he says so; if it cannot, he offers to lend
//      the missing gold (once a run), to be paid back GAMBLER.loanDays days later. Unpaid, the run ends.
// Pure functions over GameState.
import { CARD_GAME, GAMBLER } from '../../config/economy';
import { Rng } from '../rng';
import type { GameState } from '../state/types';
import { cardPlayedToday, cardUnlocked, maxBet, type CardFace } from './cards';
import { rentDueDay, rentTotal } from './rent';

/**
 * The king comes tomorrow morning and the purse is short: how much is due and missing.
 * `need` is what he really takes from DAY 25 on, not only the plain rent: the floor set by the last visit
 * that paid 재산세 (bug 2026-12-02: a player borrowed the plain rent's shortfall on DAY 30 and was still
 * executed on DAY 31, the floor being nearly twice that). With exactly `need` in the purse the visit is
 * always payable: 재산세 only taxes gold above three rents, at 30%.
 */
export function rentShortTomorrow(state: GameState): { need: number; missing: number } | null {
  if (state.phase !== 'day' || rentDueDay(state) !== state.day + 1) return null;
  const need = rentTotal(state, state.day + 1, 0);
  return state.gold < need ? { need, missing: need - state.gold } : null;
}

/** Tonight's card game can still bring the purse up to the rent (bet the most, win). */
export function cardsCanSave(state: GameState, need: number): boolean {
  if (!cardUnlocked(state) || cardPlayedToday(state)) return false;
  return state.gold + maxBet(state.gold) * (CARD_GAME.payoutMul - 1) >= need;
}

export type GamblerOffer = 'rescue' | 'tryCards' | 'loan';

/** What the gambler does tonight, if anything. */
export function gamblerOffer(state: GameState): GamblerOffer | null {
  const short = rentShortTomorrow(state);
  if (!short) return null;
  const r = state.gamblerRescue;
  // the free rescue: once a run, and only up to day GAMBLER.rescueUntilDay (user 2026-11-30)
  if ((!r && state.day <= GAMBLER.rescueUntilDay) || (r && r.day === state.day && !r.result)) return 'rescue';
  if (cardsCanSave(state, short.need)) return 'tryCards';
  if (!state.loanUsed) return 'loan';
  return null;
}

/** A rescue card: free. O → he pays the whole rent, your own gold stays; X → one more try, until the last. */
export function playRescue(
  prev: GameState,
  pick: 0 | 1,
): { ok: true; state: GameState; win: boolean; faces: [CardFace, CardFace]; gift: number; losses: number; over: boolean } | { ok: false } {
  if (gamblerOffer(prev) !== 'rescue') return { ok: false };
  const short = rentShortTomorrow(prev)!;
  const rng = new Rng(prev.rng);
  const oAt = rng.int(2) as 0 | 1;
  const faces: [CardFace, CardFace] = oAt === 0 ? ['O', 'X'] : ['X', 'O'];
  const win = pick === oAt;
  const before = prev.gamblerRescue?.day === prev.day ? prev.gamblerRescue.losses : 0;
  const losses = win ? before : before + 1;
  const over = win || losses >= GAMBLER.rescueTries;
  // he pays the WHOLE rent (user 2026-11-30: "가지고 있던 돈은 안 뺏기고 그대로"): the king takes his gold, yours stays
  const gift = win ? short.need : 0;
  const state: GameState = {
    ...prev,
    rng: rng.state,
    gold: prev.gold + gift,
    gamblerRescue: { day: prev.day, losses, ...(over ? { result: win ? 'won' : 'lost' } : {}) },
  };
  return { ok: true, state, win, faces, gift, losses, over };
}

/** Borrow the missing gold (once a run); due GAMBLER.loanDays days later. */
export function takeLoan(prev: GameState): { ok: true; state: GameState; amount: number; dueDay: number } | { ok: false } {
  if (gamblerOffer(prev) !== 'loan') return { ok: false };
  const amount = Math.ceil(rentShortTomorrow(prev)!.missing / 10) * 10;
  const dueDay = prev.day + GAMBLER.loanDays;
  return { ok: true, amount, dueDay, state: { ...prev, gold: prev.gold + amount, loan: { amount, dueDay }, loanUsed: true } };
}

export interface LoanNotice {
  amount: number;
  paid: boolean;
}

/** Morning: on (or after) the due day the gambler takes his gold back; without it, the run ends. */
export function collectLoan(prev: GameState): { state: GameState; notice: LoanNotice | null } {
  const loan = prev.loan;
  if (!loan || prev.day < loan.dueDay) return { state: prev, notice: null };
  if (prev.gold >= loan.amount) return { state: { ...prev, gold: prev.gold - loan.amount, loan: null }, notice: { amount: loan.amount, paid: true } };
  return { state: { ...prev, loan: null, lives: 0 }, notice: { amount: loan.amount, paid: false } };
}

/** Days left to pay the loan back (0 = tomorrow morning he collects), or null without a loan. */
export function loanDaysLeft(state: GameState): number | null {
  return state.loan ? Math.max(0, state.loan.dueDay - state.day - 1) : null;
}
