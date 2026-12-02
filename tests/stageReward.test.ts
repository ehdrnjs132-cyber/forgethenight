// Stage clears give their stones every time and a time stone only by luck (user 2026-12-02: "1퍼센트 확률로").
import { describe, expect, it } from 'vitest';
import { STAGES } from '../src/config/stages';
import { STAGE_TIME_STONE_CHANCE, clearStage } from '../src/core/systems/stages';
import { runWith } from './helpers';

describe('stage clear rewards', () => {
  it('no stage gives a time stone for sure any more', () => {
    for (const s of STAGES) expect(s.reward.timeStone ?? 0).toBe(0);
  });

  it('a time stone drops about 1% of the time, and is added to the items', () => {
    expect(STAGE_TIME_STONE_CHANCE).toBe(0.01);
    const base = runWith([{ level: 10 }]);
    let drops = 0;
    const N = 5000;
    for (let seed = 1; seed <= N; seed++) {
      const r = clearStage({ ...base, rng: seed, items: {} }, STAGES[0].id);
      if (r.reward.timeStone) {
        drops++;
        expect(r.state.items.timeStone).toBe(1);
      }
      for (const [k, n] of Object.entries(STAGES[0].reward)) expect(r.reward[k as keyof typeof r.reward]).toBe(n);
    }
    expect(drops / N).toBeGreaterThan(0.004);
    expect(drops / N).toBeLessThan(0.02);
  });
});
