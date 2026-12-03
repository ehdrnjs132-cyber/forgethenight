// EnhancementSystem (§6). Decides outcomes only; presentation is separate (§6.4).
import { heroMods, heroOf } from '../../config/heroes';
import { DESTROY_FLOOR, ENHANCE_TABLE, OUTCOMES, OUTCOME_INFO, type EnhanceRow, type Outcome } from '../../config/enhancement';
import { MAX_LEVEL } from '../../config/weapons';
import { appearanceStage, milestoneCrossed, type Milestone } from '../../config/appearance';
import { Rng } from '../rng';
import type { EnhanceCandidate, GameState, Weapon } from '../state/types';
import { candidateScore, daily, fateSplitLeft, phoenixLeft, phoenixLevel, rollCandidate, staminaLeft, strike, withDaily } from './forgeSkills';
import { treeEffects } from './skillTree';
import { findWeapon, removeWeapon } from './weapons';
import { isTutorialDone } from './tutorial';
import { apprenticeFree, consume, enhanceCostFor, festivalToday, isArmed, sellPrice } from './economy';
import { skillTotals } from './skills';
import { MASTER_DESTROY_MUL, type EnhanceItem } from '../../config/economy';
import { DIVINE_STEP, GOD_HAMMER } from '../../config/forgeSkills';
import { PERK_SUCCESS_CAP, REFUND_CAP } from '../../config/skillTree';
import { spendGodHammer } from './godHammer';
import { logOutcome, logStrike } from './dayLog';

/** Percentage-point adjustments from totems, skills and items (§16). Keep absorbs the rest. */
export interface EnhanceMods {
  great?: number;
  success?: number;
  down?: number;
  destroy?: number;
}

/** Bonuses for the next attempt: switched-on stones now; totems and skills hook in here (M5, M6). */
export function collectEnhanceMods(state: GameState, weapon: Weapon, rhythm = false): EnhanceMods {
  const sk = skillTotals(state, null);
  const t = treeEffects(state);
  const great = (sk.enhanceGreat ?? 0) + t.great;
  const streak = weapon.streak ?? 0;
  // 왕의 하사품: 대성공의 여운, 연속 타격 (every 3rd success in a row), 연쇄 성공 (per success in a row)
  // together they stop at PERK_SUCCESS_CAP (2026-12-02: no endless guaranteed successes)
  const perk = Math.min(PERK_SUCCESS_CAP, (state.afterGreat ? t.greatEcho : 0) + (streak > 0 && streak % 3 === 0 ? t.comboStrike : 0) + Math.min(streak, 5) * t.chainSuccess);
  const success = (sk.enhanceSuccess ?? 0) + t.success + (rhythm ? t.rhythm : 0) + perk;
  const destroy = -(sk.enhanceSafety ?? 0) - t.destroy;
  const mods: EnhanceMods = {
    ...(great ? { great } : {}),
    ...(success ? { success } : {}),
    ...(destroy ? { destroy } : {}),
  };
  // the character's stats (2026-12-03: 솜씨·행운·신중·침착 bars, config/heroes.ts)
  // (only once chosen: runs from before the choice keep their odds)
  const hm: Partial<ReturnType<typeof heroMods>> = state.hero ? heroMods(heroOf(state)) : {};
  if (hm.great) mods.great = (mods.great ?? 0) + hm.great;
  if (hm.success) mods.success = (mods.success ?? 0) + hm.success;
  if (hm.down) mods.down = (mods.down ?? 0) + hm.down;
  if (hm.destroy) mods.destroy = (mods.destroy ?? 0) + hm.destroy;
  if (isArmed(state, 'master')) {
    const base = ENHANCE_TABLE[Math.min(weapon.level, ENHANCE_TABLE.length - 1)].destroy;
    mods.destroy = (mods.destroy ?? 0) - base * (1 - MASTER_DESTROY_MUL);
  }
  return mods;
}

/**
 * The row actually used for a roll: base row + percentage-point mods,
 * destroy clamped to the floor, keep recomputed so the total is exactly 100.
 */
export function effectiveRow(level: number, mods: EnhanceMods = {}): EnhanceRow {
  const base = ENHANCE_TABLE[Math.min(level, ENHANCE_TABLE.length - 1)];
  let great = Math.max(0, base.great + (mods.great ?? 0));
  let success = Math.max(0, base.success + (mods.success ?? 0));
  const down = Math.max(0, base.down + (mods.down ?? 0));
  const destroy = Math.max(DESTROY_FLOOR, base.destroy + (mods.destroy ?? 0));
  let keep = 100 - (great + success + down + destroy);
  if (keep < 0) {
    // Positive bonuses overflowed: shrink the upward outcomes proportionally.
    const room = Math.max(0, 100 - down - destroy);
    const scale = great + success > 0 ? room / (great + success) : 0;
    great *= scale;
    success *= scale;
    keep = 100 - (great + success + down + destroy);
  }
  return { great, success, keep, down, destroy };
}

/** Map a uniform roll in [0,1) to an outcome, in table order. */
export function rollOutcome(row: EnhanceRow, roll: number): Outcome {
  let acc = 0;
  const x = roll * 100;
  for (const o of OUTCOMES) {
    acc += row[o];
    if (x < acc) return o;
  }
  return 'destroy';
}

/** New level after an outcome, or null when destroyed. Clamped to 0..50 (§6.2). */
export function levelAfter(level: number, outcome: Outcome): number | null {
  if (outcome === 'destroy') return null;
  return Math.min(MAX_LEVEL, Math.max(0, level + OUTCOME_INFO[outcome].delta));
}

export type EnhanceBlock = 'no-weapon' | 'max-level' | 'tutorial' | 'gold' | 'confirm-last' | 'stamina';

export interface EnhanceOptions {
  /** Player confirmed enhancing their last remaining weapon (§7.5). */
  confirmLast?: boolean;
  /** Scripted result (first-day prologue); skips the roll. */
  force?: Outcome;
  /** 리듬: the player enhanced again within RHYTHM_SECONDS (decided by the presentation clock). */
  rhythm?: boolean;
}

/** Steps 1–3 of §6.4. Returns why the attempt must not run, or null. */
export function checkEnhance(state: GameState, weaponId: string, opts: EnhanceOptions = {}): EnhanceBlock | null {
  const weapon = findWeapon(state, weaponId);
  if (!weapon) return 'no-weapon';
  if (weapon.level >= MAX_LEVEL) return 'max-level';
  if (!isTutorialDone(state, 'firstEnhance')) return 'tutorial';
  if (state.gold < enhanceCostFor(state, weapon.level)) return 'gold';
  // stamina drains while working (2026-11-26); at 0 the hammer stops. The scripted prologue ignores it.
  if (!opts.force && staminaLeft(state) <= 0) return 'stamina';
  // (2026-11-19: no "last weapon" warning any more; weapons are free and the forge always gives more)
  return null;
}

export interface EnhanceResult {
  outcome: Outcome;
  weaponBefore: Weapon;
  /** The weapon after the attempt, or null if it was destroyed (and not revived). */
  weaponAfter: Weapon | null;
  /** The row used for the roll, for display. */
  row: EnhanceRow;
  stageChanged: boolean;
  milestone: Milestone | null;
  /** The roll that the protection stone turned into 'keep', if it fired. */
  protectedFrom: Outcome | null;
  /** Stones spent on this attempt. */
  used: EnhanceItem[];
  /** 기적의 불꽃 / 과열 단조 turned a success into a great success. */
  miracle: boolean;
  /** 신의 망치: +5 (the chosen charge landed on a success or great success). */
  divine: boolean;
  /** A 신의 망치 charge was spent on this strike (whether or not it landed). */
  godHammer: boolean;
  /** 불사조의 모루 revived the destroyed weapon at this level (outcome stays 'destroy'). */
  phoenix: number | null;
  /** 두 번 내려치기 rolled twice and kept the better result. */
  doubled: boolean;
  /** 파편 줍기 paid this much back for a destroyed weapon. */
  refund: number;
  /** The attempt was free (몰아치기). */
  free: boolean;
  /** 몰아치기 made the NEXT attempt free. */
  nextFree: boolean;
  /** Stamina won back by a lucky strike (굳은 살 / 아끼기 / 불굴), 0 otherwise. */
  staminaRefund: number;
}

export type EnhanceAttempt =
  | { ok: true; state: GameState; result: EnhanceResult }
  | { ok: false; state: GameState; blocked: EnhanceBlock };

/** Cost, stones and RNG of an attempt that passed its checks; shared by a normal attempt and 운명 분열. */
interface Prepared {
  state: GameState;
  before: Weapon;
  row: EnhanceRow;
  rng: Rng;
  /** Stones spent on this strike (each one switched on goes, whatever it rolls). */
  used: EnhanceItem[];
  free: boolean;
  doubled?: boolean;
  staminaRefund: number;
  /** An armed 신의 망치 charge was spent on this strike. */
  godHammer?: boolean;
  /** A 강화 보호석 was switched on (and already spent) for this strike. */
  protect?: boolean;
}

function prepare(prev: GameState, weaponId: string, opts: EnhanceOptions = {}, allowGodHammer = false): Prepared {
  const before = findWeapon(prev, weaponId)!;
  const row = effectiveRow(before.level, collectEnhanceMods(prev, before, opts.rhythm));
  // every stone switched on is spent on this strike, whatever it rolls, and switches off (like 신의 망치)
  const used: EnhanceItem[] = [];
  if (isArmed(prev, 'master')) used.push('master');
  const protect = isArmed(prev, 'protect');
  if (protect) used.push('protect');
  const cost = enhanceCostFor(prev, before.level);
  // 견습생: this free strike uses one of the day's (몰아치기 and 대장간 축제 come first and keep it)
  const apprentice = !prev.freeEnhance && !festivalToday(prev) && apprenticeFree(prev);
  let state: GameState = {
    ...prev,
    freeEnhance: false,
    gold: prev.gold - cost,
    stats: { ...prev.stats, enhanceAttempts: prev.stats.enhanceAttempts + 1, goldSpentEnhancing: prev.stats.goldSpentEnhancing + cost },
  };
  for (const item of used) state = consume(state, item);
  state = { ...state, armed: {} };
  if (apprentice) state = withDaily(state, { freeUsed: (daily(state).freeUsed ?? 0) + 1 });
  state = logStrike(state, cost); // today's record (the evening summary)
  const rng = new Rng(prev.rng);
  // the strike starts the day's stamina drain (the scripted prologue strikes do not)
  let staminaRefund = 0;
  if (!opts.force) {
    const s = strike(state, rng);
    state = s.state;
    staminaRefund = s.refund;
  }
  // 신의 망치: the armed charge is spent with the strike, in the same saved state as the cost and the roll
  let god = false;
  if (allowGodHammer && !opts.force) {
    const g = spendGodHammer(state);
    state = g.state;
    god = g.used;
  }
  return { state, before, row, rng, used, free: prev.freeEnhance === true, staminaRefund, godHammer: god, protect };
}

/**
 * Make a candidate real: protection stone, 불사조의 모루, the 과열 단조 streak, stats and the undo record.
 * Exactly one call per attempt, so a destruction or a counter can never be applied twice.
 */
function apply(prepared: Prepared, cand: EnhanceCandidate): { state: GameState; result: EnhanceResult } {
  const { before, row } = prepared;
  let state = prepared.state;
  const used = [...prepared.used];
  // Protection stone (spent in prepare): a drop or destruction becomes keep.
  const protectedFrom = (cand.outcome === 'down' || cand.outcome === 'destroy') && prepared.protect ? cand.outcome : null;
  let outcome: Outcome = protectedFrom ? 'keep' : cand.outcome;
  let newLevel = protectedFrom ? before.level : cand.level;
  const upward = outcome === 'success' || outcome === 'great';
  // 신의 망치 (chosen one-shot): its own roll (enhance) — +5 when it lands big, else a plain +1
  const godHammer = prepared.godHammer === true && upward && cand.divine;
  if (godHammer) {
    newLevel = Math.min(MAX_LEVEL, before.level + DIVINE_STEP);
    outcome = 'great'; // shown like the old 신의 망치: the great-success beat with its own banner
  }
  let phoenix: number | null = null;
  const perks = treeEffects(state);
  // 두 번째 기회 (왕의 하사품): a destruction becomes a drop, a few times a day
  if (newLevel === null && (daily(state).secondChance ?? 0) < perks.secondChance) {
    outcome = 'down';
    newLevel = Math.max(0, before.level - 1);
    state = withDaily(state, { secondChance: (daily(state).secondChance ?? 0) + 1 });
  }
  // 마지막 손질 (미오, 2026-12-03): sometimes a destruction is only a drop (drawn only when she is the hero)
  if (newLevel === null && perks.rescueDrop > 0) {
    const rng = new Rng(state.rng);
    if (rng.next() * 100 < perks.rescueDrop) {
      outcome = 'down';
      newLevel = Math.max(0, before.level - 1);
    }
    state = { ...state, rng: rng.state };
  }
  // 불사조의 모루 guards only the weapon the player chose to protect (QA 2026-11-27)
  if (newLevel === null && phoenixLeft(state) > 0 && state.phoenixTarget === before.id) {
    // 불사조의 모루: the weapon comes back (same class and element) instead of being lost
    phoenix = phoenixLevel(state, before.level);
    newLevel = phoenix;
    state = withDaily(state, { phoenix: daily(state).phoenix + 1 });
  }
  // 불사조 깃털 (왕의 하사품): any destroyed weapon comes back at half its level, a few times a day
  if (newLevel === null && (daily(state).feather ?? 0) < perks.feather) {
    phoenix = Math.floor(before.level / 2);
    newLevel = phoenix;
    state = withDaily(state, { feather: (daily(state).feather ?? 0) + 1 });
  }
  // 근성 (왕의 하사품): sometimes the weapon survives at +0 (drawn only when owned)
  if (newLevel === null && perks.grit > 0) {
    const rng = new Rng(state.rng);
    if (rng.next() * 100 < perks.grit) {
      phoenix = 0;
      newLevel = 0;
    }
    state = { ...state, rng: rng.state };
  }
  state = {
    ...state,
    lastEnhance: {
      day: state.day,
      weaponBefore: { ...before },
      wasEquipped: state.equippedId === before.id,
      outcome,
      index: state.weapons.findIndex((w) => w.id === before.id),
    },
  };
  let after: Weapon | null = null;
  let refund = 0;
  const t = treeEffects(state);
  if (newLevel === null) {
    // 파편 줍기: part of what the weapon would have sold for comes back
    const share = Math.min(REFUND_CAP, t.destroyRefund);
    refund = share > 0 ? Math.round((sellPrice(state, before.level, before.golden, !!before.special) * share) / 100) : 0;
    state = removeWeapon(state, before.id);
    state = { ...state, gold: state.gold + refund, stats: { ...state.stats, destroyed: state.stats.destroyed + 1 } };
    if (refund > 0 && state.lastEnhance) state = { ...state, lastEnhance: { ...state.lastEnhance, refund } };
  } else {
    after = { ...before, level: newLevel, streak: upward && phoenix === null ? (before.streak ?? 0) + 1 : 0 };
    state = {
      ...state,
      weapons: state.weapons.map((w) => (w.id === before.id ? after! : w)),
      stats: {
        ...state.stats,
        bestLevel: Math.max(state.stats.bestLevel, newLevel),
        ...(phoenix !== null ? { destroyed: state.stats.destroyed + 1 } : {}),
      },
    };
  }
  // 몰아치기: every third success in a row makes the next attempt free
  const nextFree = t.comboFree && after !== null && upward && phoenix === null && (after.streak ?? 0) > 0 && (after.streak ?? 0) % 3 === 0;
  if (nextFree) state = { ...state, freeEnhance: true };
  state = { ...state, afterGreat: outcome === 'great' }; // 대성공의 여운
  state = logOutcome(state, outcome, after); // today's record (the evening summary)
  const stageChanged = after !== null && appearanceStage(after.level) !== appearanceStage(before.level);
  const milestone = after && phoenix === null ? milestoneCrossed(before.level, after.level) : null;
  return {
    state,
    result: {
      outcome,
      weaponBefore: before,
      weaponAfter: after,
      row,
      stageChanged,
      milestone,
      protectedFrom,
      used,
      miracle: !protectedFrom && !godHammer && cand.miracle,
      divine: godHammer || (!protectedFrom && cand.divine),
      godHammer: prepared.godHammer === true,
      phoenix,
      doubled: prepared.doubled === true,
      refund,
      free: prepared.free,
      nextFree,
      staminaRefund: prepared.staminaRefund,
    },
  };
}

/** Step 4 of §6.4: decide and apply. The caller saves (step 5) before animating (6–8). */
export function enhance(prev: GameState, weaponId: string, opts: EnhanceOptions = {}): EnhanceAttempt {
  const blocked = checkEnhance(prev, weaponId, opts);
  if (blocked) return { ok: false, state: prev, blocked };
  const p = prepare(prev, weaponId, opts, true);
  let cand = rollCandidate(p.state, p.before, p.row, p.rng, opts.force);
  // 두 번 내려치기: sometimes a second roll, keeping the better one (drawn only when the node is owned)
  const dbl = treeEffects(p.state).doubleRoll;
  if (!opts.force && dbl > 0 && p.rng.next() * 100 < dbl) {
    const second = rollCandidate(p.state, p.before, p.row, p.rng);
    if (candidateScore(second) > candidateScore(cand)) cand = second;
    p.doubled = true;
  }
  // 신의 망치 (2026-12-02): no fail, no break — +5 at GOD_HAMMER.bigChance, otherwise +1
  if (p.godHammer) {
    const big = p.rng.next() < GOD_HAMMER.bigChance;
    const lv = p.before.level;
    cand = big
      ? { rolled: 'great', outcome: 'great', level: Math.min(MAX_LEVEL, lv + DIVINE_STEP), miracle: false, divine: true }
      : { rolled: 'success', outcome: 'success', level: Math.min(MAX_LEVEL, lv + 1), miracle: false, divine: false };
  }
  p.state = { ...p.state, rng: p.rng.state };
  const r = apply(p, cand);
  return { ok: true, state: r.state, result: r.result };
}

// ───────────────────────── 운명 분열 (Fate Split)

export type SplitBlock = EnhanceBlock | 'no-uses' | 'pending';

/**
 * Pay for the attempt and roll two independent candidates (skills included). The weapon is not touched
 * yet; the pick is saved, so closing the game keeps it waiting. The use is spent here.
 */
export function beginSplit(prev: GameState, weaponId: string, opts: EnhanceOptions = {}): { ok: true; state: GameState; candidates: [EnhanceCandidate, EnhanceCandidate] } | { ok: false; blocked: SplitBlock } {
  if (prev.pendingSplit) return { ok: false, blocked: 'pending' };
  const blocked = checkEnhance(prev, weaponId, opts);
  if (blocked) return { ok: false, blocked };
  if (fateSplitLeft(prev) <= 0) return { ok: false, blocked: 'no-uses' };
  const p = prepare(prev, weaponId, opts);
  const a = rollCandidate(p.state, p.before, p.row, p.rng);
  const b = rollCandidate(p.state, p.before, p.row, p.rng);
  const candidates: [EnhanceCandidate, EnhanceCandidate] = [a, b];
  let state: GameState = { ...p.state, rng: p.rng.state, splitArmed: false, pendingSplit: { weaponId, before: { ...p.before }, candidates } };
  state = withDaily(state, { fateSplit: daily(state).fateSplit + 1 });
  return { ok: true, state, candidates };
}

/** Commit the chosen candidate. Only now does the weapon change (and 불사조 spend a revival). */
export function chooseSplit(prev: GameState, index: 0 | 1): EnhanceAttempt {
  const pending = prev.pendingSplit;
  if (!pending || !findWeapon(prev, pending.weaponId)) return { ok: false, state: prev, blocked: 'no-weapon' };
  const p: Prepared = { state: { ...prev, pendingSplit: null }, before: { ...pending.before }, row: effectiveRow(pending.before.level), rng: new Rng(prev.rng), used: [], free: false, staminaRefund: 0 };
  // (the strike itself happened when the split was rolled)
  const r = apply(p, pending.candidates[index]);
  return { ok: true, state: r.state, result: r.result };
}
