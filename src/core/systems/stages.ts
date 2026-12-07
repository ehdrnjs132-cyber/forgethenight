// 왕성 잠입 stages (config/stages.ts): which one is next, entering, clearing, failing. Pure functions over GameState.
import { LAND_NEEDS, OFF_COUNTER_MUL, STAGES, STAGE_UNLOCK_DAY, type StageDef, type WeaponKind } from '../../config/stages';
import type { ItemId } from '../../config/economy';
import type { GameState, Weapon } from '../state/types';
import type { Doppelganger } from './doppelganger';
import { bestWeapon } from './weapons';
import { Rng } from '../rng';
import { MAX_LEVEL } from '../../config/weapons';
import { rentFor } from './rent';
import { roundGold } from '../../config/economy';
import { THRONE } from '../../config/throne';
import { weaponDisplayName } from '../../config/swordNames';

/** A stage clear gives a time stone this often (2026-12-02; the stages used to give one or two every time). */
export const STAGE_TIME_STONE_CHANCE = 0.01;

/**
 * Gold for a stage clear (2026-12-03, user: "돌파 스테이지 깨면 돈 주기"): a share of the day's plain rent, so it
 * keeps pace with the king whenever the stage is cleared. By the stage's place in its land (1st … 4th, the 4th
 * being the land's boss). One stage a day at most, so a land is worth about 2.2 rents over four days: help
 * towards the tax, not a replacement for selling swords.
 */
export const STAGE_GOLD_SHARE = [0.3, 0.4, 0.5, 1.0];

/** The gold `stage` pays when cleared on `day`. */
export function stageGold(state: GameState, stage: StageDef, day = state.day): number {
  const k = Math.max(0, Math.min(STAGE_GOLD_SHARE.length - 1, Number(stage.id.split('-')[1]) - 1));
  return roundGold(rentFor(state, day) * STAGE_GOLD_SHARE[k]);
}

/** The stage to play next, or null when every stage made so far is cleared. */
export function nextStage(state: GameState): StageDef | null {
  return STAGES[state.stages?.cleared ?? 0] ?? null;
}

export type StageBlock = 'early' | 'today' | 'none' | 'no-weapon' | 'night';

export function stageBlock(state: GameState): StageBlock | null {
  if (state.day < STAGE_UNLOCK_DAY) return 'early';
  if (state.phase !== 'day') return 'night';
  if (!nextStage(state)) return 'none';
  // 진격 (2026-12-07): after a win the next stage of the same land may follow the same night
  if (state.stages?.triedDay === state.day && state.stages?.advanceDay !== state.day) return 'today';
  if (!stageWeapons(state).length) return 'no-weapon';
  return null;
}

/** A weapon's kind for the 상성: the king's dog / snake line, else its element. */
export function weaponKind(w: Weapon): WeaponKind {
  return w.special ?? w.element;
}

/** The land a stage is in ('3-2' → 3). */
export function stageLand(stage: StageDef): number {
  return Number(stage.id.split('-')[0]) || 1;
}

/** The weapon kind that bites in this stage's land, if the land asks for one (never shown to the player). */
export function stageNeeds(stage: StageDef): WeaponKind | null {
  return LAND_NEEDS[stageLand(stage)] ?? null;
}

/** The snake line may only be taken to the king (user 2026-12-02: "뱀 무기는 맨 마지막 왕 잡을 때만"). */
export function canBring(stage: StageDef | null, w: Weapon): boolean {
  return w.special !== 'snake' || (!!stage && stageNeeds(stage) === 'snake');
}

/** Damage share of this weapon here: full for the counter (or any weapon where none is needed), a scratch otherwise. */
export function counterMul(stage: StageDef, w: Weapon): number {
  const need = stageNeeds(stage);
  return !need || weaponKind(w) === need ? 1 : OFF_COUNTER_MUL;
}

/** The rack's swords that may go on the next stage, highest first. */
export function stageWeapons(state: GameState): Weapon[] {
  const stage = nextStage(state);
  return state.weapons.filter((w) => canBring(stage, w)).sort((a, b) => b.level - a.level);
}

/** The sword picked by default: the highest that may go. */
export function stageWeapon(state: GameState): Weapon | undefined {
  return stageWeapons(state)[0] ?? (nextStage(state) ? undefined : bestWeapon(state));
}

/**
 * 살찐 왕 (2026-12-07): the king and his wall guards grow on the tax the run has paid — 1 + taxPaid / fatPer,
 * at most fatMax — in lands 8 and 9 only. Late runs pay dearer and fight a fatter king.
 */
export function fatMul(state: GameState, stage: StageDef | null = nextStage(state)): number {
  if (!stage || !THRONE.fatLands.includes(stageLand(stage))) return 1;
  return Math.min(THRONE.fatMax, 1 + (state.taxPaid ?? 0) / THRONE.fatPer);
}

/** The stage's foes as the arena's fighters, wave by wave; `hpMul` scales their health (살찐 왕). */
export function stageWaves(stage: StageDef, hpMul = 1): Doppelganger[][] {
  return stage.waves.map((wave, w) =>
    wave.map((f, i) => ({
      id: `s${stage.id}-${w}-${i}`,
      name: f.name,
      temperament: 'stable' as const,
      weapon: { cls: f.cls, element: f.element, level: f.level },
      record: { attempts: 0, great: 0, success: 0, keep: 0, down: 0, destroyedWeapons: 0, lostAttempts: 0, lastStep: null, path: [] },
      hits: hpMul !== 1 ? Math.max(1, Math.round(f.hits * hpMul)) : f.hits,
      ...(f.art ? { art: f.art } : {}),
    })),
  );
}

/** A boss stage's reinforcements, group by group (same fighters as stageWaves). */
export function stageSummons(stage: StageDef, hpMul = 1): Doppelganger[][] {
  return stageWaves({ ...stage, id: `${stage.id}s`, waves: (stage.summons ?? []).map((g) => g.foes) }, hpMul);
}

/** Entering uses today's try, so leaving the game mid-stage does not give a free retry. */
export function enterStage(prev: GameState, weaponId?: string): { ok: true; state: GameState; stage: StageDef; weapon: Weapon } | { ok: false; reason: StageBlock } {
  const block = stageBlock(prev);
  if (block) return { ok: false, reason: block };
  const stage = nextStage(prev)!;
  // the sword the player picked (2026-12-02: "전투 들어가기 전에 가지고 있는 검을 고를 수 있는 창"), else the highest
  const picked = weaponId ? prev.weapons.find((w) => w.id === weaponId) : undefined;
  const weapon = picked && canBring(stage, picked) ? picked : stageWeapon(prev);
  if (!weapon) return { ok: false, reason: 'no-weapon' };
  return { ok: true, state: { ...prev, stages: { ...prev.stages, cleared: prev.stages?.cleared ?? 0, triedDay: prev.day } }, stage, weapon };
}

export interface StageClear {
  state: GameState;
  reward: Partial<Record<ItemId, number>>;
  gold: number;
  /** Wins in a row tonight (진격); 1 for the first. */
  streak: number;
  /** Protect stones the streak added (already in `reward`). */
  streakStones: number;
  /** The next stage is in the same land: 진격 may follow tonight. */
  canAdvance: boolean;
  /** The king fell with this clear. */
  kingSlain: boolean;
}

/** Cleared: the reward stones and the next stage. With `weaponId` the king's fall names the sword that did it. */
export function clearStage(prev: GameState, id: string, weaponId?: string): StageClear {
  const stage = nextStage(prev);
  if (!stage || stage.id !== id) return { state: prev, reward: {}, gold: 0, streak: 0, streakStones: 0, canAdvance: false, kingSlain: false };
  const gold = stageGold(prev, stage);
  // the stones it always gives, and a time stone only by luck (2026-12-02, user: "시간역행석 1퍼센트 확률로")
  const rng = new Rng(prev.rng);
  const reward: Partial<Record<ItemId, number>> = { ...stage.reward };
  if (rng.next() < STAGE_TIME_STONE_CHANCE) reward.timeStone = (reward.timeStone ?? 0) + 1;
  // 진격 연승 보너스: the 2nd win of a night on adds protect stones
  const streak = (prev.stages?.advanceDay === prev.day ? (prev.stages?.streak ?? 1) : 0) + 1;
  const streakStones = Math.min(THRONE.streakStonesMax, streak - 1);
  if (streakStones > 0) reward.protect = (reward.protect ?? 0) + streakStones;
  const items = { ...prev.items };
  for (const [k, n] of Object.entries(reward) as [ItemId, number][]) items[k] = (items[k] ?? 0) + n;
  // the day it was cleared: a land's change on the map (land 2's bridge) shows from the next day on
  const clearedOn = { ...(prev.stages?.clearedOn ?? {}), [id]: prev.day };
  const stats = { ...prev.stats, goldEarned: (prev.stats.goldEarned ?? 0) + gold };
  const cleared = (prev.stages?.cleared ?? 0) + 1;
  const next = STAGES[cleared] ?? null;
  const canAdvance = !!next && stageLand(next) === stageLand(stage);
  let state: GameState = {
    ...prev,
    gold: prev.gold + gold,
    stats,
    rng: rng.state,
    items,
    stages: { cleared, triedDay: prev.day, clearedOn, ...(canAdvance ? { advanceDay: prev.day, streak } : {}) },
  };
  const kingSlain = id === THRONE.kingStage && !prev.kingSlain;
  if (kingSlain) state = slayKing(state, weaponId);
  return { state, reward, gold, streak, streakStones, canAdvance, kingSlain };
}

/** The king fell today: his vault opens (part of all the tax paid comes back) and the tax stops for good. */
export function slayKing(prev: GameState, weaponId?: string): GameState {
  const w = (weaponId ? prev.weapons.find((x) => x.id === weaponId) : undefined) ?? bestWeapon(prev);
  const taxPaid = prev.taxPaid ?? 0;
  const treasury = roundGold(taxPaid * THRONE.treasuryShare);
  const endDay = Math.max(THRONE.endDay, prev.day + THRONE.minDaysAfter);
  return {
    ...prev,
    gold: prev.gold + treasury,
    kingSlain: { day: prev.day, level: w?.level ?? 0, weapon: w ? weaponDisplayName(w) : '', taxPaid, treasury, endDay },
  };
}

/** 후퇴: the night's 진격 ends here (the next stage waits for tomorrow evening). */
export function retreatStage(prev: GameState): GameState {
  if (prev.stages?.advanceDay === undefined) return prev;
  const { advanceDay: _a, streak: _s, ...rest } = prev.stages;
  return { ...prev, stages: rest };
}

/**
 * The weapon level a stage asks for: its strongest foe's (a boss's reinforcements included). Foes hit harder
 * by ×1.12 per level their weapon is above yours, so at this level even its boss hits no harder than the
 * weakest guard (2026-12-03, user: "스테이지별 권장 무기 레벨").
 */
export function stageRecommended(stage: StageDef): number {
  const all = [...stage.waves.flat(), ...(stage.summons ?? []).flatMap((g) => g.foes)];
  // never above the enhancement cap: past it the counter sword has to carry the fight (lands 8-9)
  return Math.min(MAX_LEVEL, all.reduce((m, f) => Math.max(m, f.level), 0));
}

/** Lands lost with a sword that does not counter them: 모르 hints at the counter before the next try. */
export function counterHintDue(state: GameState, stage: StageDef | null): number | null {
  if (!stage) return null;
  const land = stageLand(stage);
  return stageNeeds(stage) && (state.stages?.wrongFail ?? []).includes(land) ? land : null;
}

/** Failed: the sword taken along loses one level (never below +0); a wrong-element loss is remembered. */
export function failStage(prev: GameState, weaponId: string): { state: GameState; levelBefore: number | null; levelAfter: number | null } {
  const w = prev.weapons.find((x) => x.id === weaponId);
  if (!w) return { state: prev, levelBefore: null, levelAfter: null };
  const after = Math.max(0, w.level - 1);
  const stage = nextStage(prev);
  const wrong = !!stage && counterMul(stage, w) < 1;
  const land = stage ? stageLand(stage) : 0;
  const wrongFail = wrong && !(prev.stages?.wrongFail ?? []).includes(land) ? [...(prev.stages?.wrongFail ?? []), land] : prev.stages?.wrongFail;
  // a loss ends the night's 진격 too
  const { advanceDay: _a, streak: _s, ...kept } = prev.stages ?? { cleared: 0 };
  const stages = prev.stages ? { ...kept, ...(wrongFail ? { wrongFail } : {}) } : prev.stages;
  return { state: { ...prev, stages, weapons: prev.weapons.map((x) => (x.id === weaponId ? { ...x, level: after } : x)) }, levelBefore: w.level, levelAfter: after };
}
