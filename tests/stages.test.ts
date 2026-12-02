// 왕성 잠입 stages (user 2026-12-01): a stage a day from DAY 30; clear → stones and the next stage; fail → the sword −1.
import { describe, expect, it } from 'vitest';
import { OFF_COUNTER_MUL, STAGES, STAGE_UNLOCK_DAY, type StageDef } from '../src/config/stages';
import { canBring, clearStage, counterMul, enterStage, failStage, nextStage, stageBlock, stageWaves, stageWeapon } from '../src/core/systems/stages';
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

describe('상성 (hidden counters, 2026-12-02)', () => {
  const stage = (id: string) => ({ ...STAGES[0], id }) as StageDef;
  const sword = (element: 'fire' | 'earth' | 'lightning' | 'water' | 'ice', special?: 'dog' | 'snake') =>
    ({ ...runWith([{ level: 20 }]).weapons[0], element, ...(special ? { special } : {}) });

  it('lands 1–2 take any weapon; from land 3 only the counter really cuts', () => {
    expect(counterMul(stage('1-2'), sword('fire'))).toBe(1);
    expect(counterMul(stage('3-1'), sword('lightning'))).toBe(1); // water foes ← lightning
    expect(counterMul(stage('3-1'), sword('fire'))).toBe(OFF_COUNTER_MUL);
    expect(counterMul(stage('5-2'), sword('water'))).toBe(1); // fire foes ← water
    expect(counterMul(stage('8-1'), sword('fire', 'dog'))).toBe(1); // the royal guard ← the dog line
    expect(counterMul(stage('8-1'), sword('fire'))).toBe(OFF_COUNTER_MUL);
  });

  it('the snake line only goes to the king', () => {
    expect(canBring(stage('1-1'), sword('ice', 'snake'))).toBe(false);
    expect(canBring(stage('9-1'), sword('ice', 'snake'))).toBe(true);
    expect(counterMul(stage('9-4'), sword('ice', 'snake'))).toBe(1);
    expect(counterMul(stage('9-4'), sword('ice', 'dog'))).toBe(OFF_COUNTER_MUL);
  });

  it('enters with the sword the player picked', () => {
    const s = at(STAGE_UNLOCK_DAY);
    const low = s.weapons.find((w) => w.level === 9)!;
    const r = enterStage(s, low.id);
    if (!r.ok) throw new Error(r.reason);
    expect(r.weapon.id).toBe(low.id);
  });
});

describe('the nine lands', () => {
  it('36 stages, 1-1 … 9-4 in order, each land ending in a boss', () => {
    expect(STAGES.map((s) => s.id)).toEqual(Array.from({ length: 36 }, (_, i) => `${Math.floor(i / 4) + 1}-${(i % 4) + 1}`));
    for (const st of STAGES.filter((s) => s.id.endsWith('-4'))) expect(st.waves[st.waves.length - 1].some((f) => f.hits >= 18)).toBe(true);
  });
});

describe('a land changes the day after its stage', () => {
  it('remembers the day each stage was first cleared', () => {
    const s0 = { ...at(STAGE_UNLOCK_DAY + 6), stages: { cleared: 5 } };
    const r = clearStage(s0, '2-2');
    expect(r.state.stages?.clearedOn?.['2-2']).toBe(STAGE_UNLOCK_DAY + 6);
    const e = enterStage({ ...r.state, day: STAGE_UNLOCK_DAY + 7 });
    if (!e.ok) throw new Error(e.reason);
    expect(e.state.stages?.clearedOn?.['2-2']).toBe(STAGE_UNLOCK_DAY + 6); // kept on the next try
  });
});
