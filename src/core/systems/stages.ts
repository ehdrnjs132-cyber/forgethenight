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
  if (state.stages?.triedDay === state.day) return 'today';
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

/** The stage's foes as the arena's fighters, wave by wave. */
export function stageWaves(stage: StageDef): Doppelganger[][] {
  return stage.waves.map((wave, w) =>
    wave.map((f, i) => ({
      id: `s${stage.id}-${w}-${i}`,
      name: f.name,
      temperament: 'stable' as const,
      weapon: { cls: f.cls, element: f.element, level: f.level },
      record: { attempts: 0, great: 0, success: 0, keep: 0, down: 0, destroyedWeapons: 0, lostAttempts: 0, lastStep: null, path: [] },
      hits: f.hits,
      ...(f.art ? { art: f.art } : {}),
    })),
  );
}

/** A boss stage's reinforcements, group by group (same fighters as stageWaves). */
export function stageSummons(stage: StageDef): Doppelganger[][] {
  return stageWaves({ ...stage, id: `${stage.id}s`, waves: (stage.summons ?? []).map((g) => g.foes) });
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

/** Cleared: the reward stones and the next stage. */
export function clearStage(prev: GameState, id: string): { state: GameState; reward: Partial<Record<ItemId, number>>; gold: number } {
  const stage = nextStage(prev);
  if (!stage || stage.id !== id) return { state: prev, reward: {}, gold: 0 };
  const gold = stageGold(prev, stage);
  // the stones it always gives, and a time stone only by luck (2026-12-02, user: "시간역행석 1퍼센트 확률로")
  const rng = new Rng(prev.rng);
  const reward: Partial<Record<ItemId, number>> = { ...stage.reward };
  if (rng.next() < STAGE_TIME_STONE_CHANCE) reward.timeStone = (reward.timeStone ?? 0) + 1;
  const items = { ...prev.items };
  for (const [k, n] of Object.entries(reward) as [ItemId, number][]) items[k] = (items[k] ?? 0) + n;
  // the day it was cleared: a land's change on the map (land 2's bridge) shows from the next day on
  const clearedOn = { ...(prev.stages?.clearedOn ?? {}), [id]: prev.day };
  const stats = { ...prev.stats, goldEarned: (prev.stats.goldEarned ?? 0) + gold };
  return { state: { ...prev, gold: prev.gold + gold, stats, rng: rng.state, items, stages: { cleared: (prev.stages?.cleared ?? 0) + 1, triedDay: prev.day, clearedOn } }, reward, gold };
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
  const stages = prev.stages ? { ...prev.stages, ...(wrongFail ? { wrongFail } : {}) } : prev.stages;
  return { state: { ...prev, stages, weapons: prev.weapons.map((x) => (x.id === weaponId ? { ...x, level: after } : x)) }, levelBefore: w.level, levelAfter: after };
}
