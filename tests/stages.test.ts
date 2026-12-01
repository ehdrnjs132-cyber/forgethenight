// 왕성 잠입 stages (user 2026-12-01): a stage a day from DAY 30; clear → stones and the next stage; fail → the sword −1.
import { describe, expect, it } from 'vitest';
import { STAGES, STAGE_UNLOCK_DAY } from '../src/config/stages';
import { clearStage, enterStage, failStage, nextStage, stageBlock, stageWaves, stageWeapon } from '../src/core/systems/stages';
import { runWith } from './helpers';

const at = (day: number) => ({ ...runWith([{ level: 25 }, { level: 9 }]), day });

describe('왕성 잠입', () => {
  it('opens on DAY 30, once a day, with the highest sword', () => {
    expect(stageBlock(at(STAGE_UNLOCK_DAY - 1))).toBe('early');
    const s = at(STAGE_UNLOCK_DAY);
    expect(stageBlock(s)).toBeNull();
    expect(stageWeapon(s)?.level).toBe(25);
    const r = enterStage(s);
    if (!r.ok) throw new Error(r.reason);
    expect(r.stage.id).toBe('1-1');
    expect(stageBlock(r.state)).toBe('today');
    expect(stageBlock({ ...r.state, day: r.state.day + 1 })).toBeNull();
  });

  it('turns the stage into waves of fighters, the captain tougher', () => {
    const waves = stageWaves(STAGES[0]);
    expect(waves.length).toBe(STAGES[0].waves.length);
    expect(waves.at(-1)![0].hits).toBeGreaterThan(waves[0][0].hits!);
  });

  it('a clear gives the stones and moves on; nothing is left after the last stage', () => {
    const s = at(STAGE_UNLOCK_DAY);
    const before = s.items.protect ?? 0;
    const r = clearStage(s, '1-1');
    expect(r.state.items.protect).toBe(before + (STAGES[0].reward.protect ?? 0));
    expect(r.state.stages?.cleared).toBe(1);
    expect(nextStage(r.state)).toBe(STAGES[1] ?? null);
    // the wrong id changes nothing
    expect(clearStage(s, '9-9').state).toBe(s);
  });

  it('a failure costs the sword one level, never below +0', () => {
    const s = at(STAGE_UNLOCK_DAY);
    const id = stageWeapon(s)!.id;
    const r = failStage(s, id);
    expect(r.levelBefore).toBe(25);
    expect(r.state.weapons.find((w) => w.id === id)?.level).toBe(24);
    const zero = { ...s, weapons: s.weapons.map((w) => ({ ...w, level: 0 })) };
    expect(failStage(zero, id).levelAfter).toBe(0);
  });
});
