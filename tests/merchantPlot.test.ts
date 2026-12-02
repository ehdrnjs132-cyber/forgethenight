// Morr's secret passage (user 2026-12-01): visits 4–7 lead to 왕성 잠입 on DAY 30; visit 5 shows the map.
import { describe, expect, it } from 'vitest';
import { MERCHANT_PLOT } from '../src/config/story';
import { MERCHANT } from '../src/config/economy';
import { STAGE_UNLOCK_DAY, STAGES } from '../src/config/stages';
import { KINGDOM_MAP } from '../src/config/worldMap';
import { merchantVisitNo } from '../src/core/systems/merchantTalk';
import { runWith } from './helpers';

describe('모르의 비밀 통로', () => {
  it('visits 4 to 7 fall before the stages open, and each has its lines', () => {
    for (const n of [4, 5, 6, 7]) {
      const day = n * MERCHANT.every;
      expect(day).toBeLessThan(STAGE_UNLOCK_DAY);
      expect(merchantVisitNo({ ...runWith([]), day })).toBe(n);
      expect(MERCHANT_PLOT[n].length).toBeGreaterThan(0);
    }
    expect(MERCHANT_PLOT[4].some((l) => l.text.includes(`DAY ${STAGE_UNLOCK_DAY}`))).toBe(true);
  });

  it('visit 5 unrolls the map, which has a dot for every stage', () => {
    expect(MERCHANT_PLOT[5].some((l) => l.beat === 'worldmap')).toBe(true);
    // every stage has its dot on its own land's map (both the phone and the PC picture)
    for (const s of STAGES) {
      const d = KINGDOM_MAP.lands[Number(s.id.split('-')[0]) - 1].detail!;
      expect(d.points[s.id]).toBeDefined();
      expect(d.wide?.points[s.id]).toBeDefined();
    }
  });
});
