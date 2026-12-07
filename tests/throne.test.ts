// The final direction (docs/FINAL_DIRECTION.md, 2026-12-07): 진격, 살찐 왕, the king's fall, no tax after it,
// and the run ending in triumph on DAY 60.
import { describe, expect, it } from 'vitest';
import { STAGES, STAGE_UNLOCK_DAY } from '../src/config/stages';
import { THRONE } from '../src/config/throne';
import { clearStage, enterStage, failStage, fatMul, retreatStage, stageBlock, stageWaves } from '../src/core/systems/stages';
import { collectRent } from '../src/core/systems/rent';
import { GameCore } from '../src/core/game';
import { runWith } from './helpers';
import type { GameState } from '../src/core/state/types';

const at = (day: number, cleared = 0): GameState => ({ ...runWith([{ level: 60 }, { level: 9 }]), day, stages: { cleared } });

describe('진격 (2026-12-07)', () => {
  it('a win lets the next stage of the same land follow tonight, with stones for the streak', () => {
    const s = at(STAGE_UNLOCK_DAY);
    const e = enterStage(s);
    if (!e.ok) throw new Error(e.reason);
    const c1 = clearStage(e.state, '1-1');
    expect(c1.canAdvance).toBe(true);
    expect(c1.streak).toBe(1);
    expect(c1.streakStones).toBe(0);
    expect(stageBlock(c1.state)).toBeNull();
    const e2 = enterStage(c1.state);
    if (!e2.ok) throw new Error(e2.reason);
    expect(e2.stage.id).toBe('1-2');
    const before = e2.state.items.protect ?? 0;
    const c2 = clearStage(e2.state, '1-2');
    expect(c2.streak).toBe(2);
    expect(c2.streakStones).toBe(1);
    expect(c2.state.items.protect).toBe(before + (STAGES[1].reward.protect ?? 0) + 1);
  });

  it('the land boss ends the night; a loss or 후퇴 ends it too', () => {
    const boss = clearStage({ ...at(STAGE_UNLOCK_DAY, 3), stages: { cleared: 3, triedDay: STAGE_UNLOCK_DAY } }, '1-4');
    expect(boss.canAdvance).toBe(false);
    expect(stageBlock(boss.state)).toBe('today');
    const won = clearStage({ ...at(STAGE_UNLOCK_DAY), stages: { cleared: 0, triedDay: STAGE_UNLOCK_DAY } }, '1-1');
    expect(stageBlock(retreatStage(won.state))).toBe('today');
    const id = won.state.weapons[0].id;
    expect(stageBlock(failStage(won.state, id).state)).toBe('today');
  });
});

describe('살찐 왕', () => {
  it('only lands 8 and 9 grow with the tax paid, up to the cap', () => {
    const king = STAGES.findIndex((x) => x.id === THRONE.kingStage);
    expect(fatMul({ ...at(50, 0), taxPaid: 900_000 })).toBe(1); // land 1
    expect(fatMul({ ...at(50, king), taxPaid: 0 })).toBe(1);
    expect(fatMul({ ...at(50, king), taxPaid: THRONE.fatPer })).toBeCloseTo(2);
    expect(fatMul({ ...at(50, king), taxPaid: 1e9 })).toBe(THRONE.fatMax);
    const plain = stageWaves(STAGES[king]);
    const fat = stageWaves(STAGES[king], 2);
    expect(fat.at(-1)![0].hits).toBe(plain.at(-1)![0].hits! * 2);
  });

  it('every coin the king takes is counted', () => {
    const s: GameState = { ...at(10), gold: 1_000_000, rentDueDay: 10 };
    const r = collectRent(s);
    expect(r.notice?.paid).toBeGreaterThan(0);
    expect(r.state.taxPaid).toBe(r.notice!.paid);
  });
});

describe('the king falls', () => {
  const king = STAGES.findIndex((x) => x.id === THRONE.kingStage);
  const before = (): GameState => ({ ...at(40, king), taxPaid: 200_000, gold: 1000 });

  it('opens his vault, records the sword and stops the tax', () => {
    const s = before();
    const r = clearStage(s, THRONE.kingStage, s.weapons[0].id);
    expect(r.kingSlain).toBe(true);
    const k = r.state.kingSlain!;
    expect(k.day).toBe(40);
    expect(k.level).toBe(60);
    expect(k.treasury).toBe(100_000);
    expect(k.endDay).toBe(THRONE.endDay);
    expect(r.state.gold).toBe(1000 + r.gold + 100_000);
    const rent = collectRent({ ...r.state, day: 45, rentDueDay: 45, gold: 0 });
    expect(rent.notice).toBeNull();
    expect(rent.state.lives).toBe(r.state.lives);
  });

  it('a late king still leaves a few tax-free days', () => {
    const r = clearStage({ ...before(), day: 59 }, THRONE.kingStage);
    expect(r.state.kingSlain!.endDay).toBe(59 + THRONE.minDaysAfter);
  });

  it('the run ends in triumph on the morning of the end day', () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    const core = new GameCore(storage, 7);
    const slain = clearStage({ ...core.state, ...before(), day: THRONE.endDay - 1, phase: 'day' }, THRONE.kingStage).state;
    core.state = { ...slain, kingSlain: { ...slain.kingSlain!, endDay: THRONE.endDay } };
    const r = core.dispatch({ type: 'SLEEP' } as never);
    expect(r.type).toBe('slept');
    if (r.type !== 'slept') return;
    expect(r.gameOver?.throne?.killDay).toBe(THRONE.endDay - 1);
    expect(core.state.day).toBe(1);
  });
});
