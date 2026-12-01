// 왕성 잠입 stages (config/stages.ts): which one is next, entering, clearing, failing. Pure functions over GameState.
import { STAGES, STAGE_UNLOCK_DAY, type StageDef } from '../../config/stages';
import type { ItemId } from '../../config/economy';
import type { GameState, Weapon } from '../state/types';
import type { Doppelganger } from './doppelganger';
import { bestWeapon } from './weapons';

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
  if (!bestWeapon(state)) return 'no-weapon';
  return null;
}

/** The sword taken along: the highest on the rack. */
export function stageWeapon(state: GameState): Weapon | undefined {
  return bestWeapon(state);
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
export function enterStage(prev: GameState): { ok: true; state: GameState; stage: StageDef; weapon: Weapon } | { ok: false; reason: StageBlock } {
  const block = stageBlock(prev);
  if (block) return { ok: false, reason: block };
  const stage = nextStage(prev)!;
  const weapon = stageWeapon(prev)!;
  return { ok: true, state: { ...prev, stages: { cleared: prev.stages?.cleared ?? 0, triedDay: prev.day } }, stage, weapon };
}

/** Cleared: the reward stones and the next stage. */
export function clearStage(prev: GameState, id: string): { state: GameState; reward: Partial<Record<ItemId, number>> } {
  const stage = nextStage(prev);
  if (!stage || stage.id !== id) return { state: prev, reward: {} };
  const items = { ...prev.items };
  for (const [k, n] of Object.entries(stage.reward) as [ItemId, number][]) items[k] = (items[k] ?? 0) + n;
  return { state: { ...prev, items, stages: { cleared: (prev.stages?.cleared ?? 0) + 1, triedDay: prev.day } }, reward: stage.reward };
}

/** Failed: the sword taken along loses one level (never below +0). */
export function failStage(prev: GameState, weaponId: string): { state: GameState; levelBefore: number | null; levelAfter: number | null } {
  const w = prev.weapons.find((x) => x.id === weaponId);
  if (!w) return { state: prev, levelBefore: null, levelAfter: null };
  const after = Math.max(0, w.level - 1);
  return { state: { ...prev, weapons: prev.weapons.map((x) => (x.id === weaponId ? { ...x, level: after } : x)) }, levelBefore: w.level, levelAfter: after };
}
