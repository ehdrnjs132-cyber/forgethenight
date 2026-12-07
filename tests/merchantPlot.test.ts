// Morr's plan against the king (2026-12-07: starts on DAY 12, 돌파하기 opens on DAY 16; the map is open from DAY 1):
// visit 3 the plan and the mask, visit 4 (the day the stages open) the mask is ready; visit 7 the 상성 hint.
import { describe, expect, it } from 'vitest';
import { MERCHANT_PLOT } from '../src/config/story';
import { MERCHANT } from '../src/config/economy';
import { STAGE_UNLOCK_DAY, STAGES } from '../src/config/stages';
import { KINGDOM_MAP } from '../src/config/worldMap';
import { merchantVisitNo } from '../src/core/systems/merchantTalk';
import { runWith } from './helpers';

describe('모르의 왕 암살 계획', () => {
  it('starts on DAY 12 with the mask, the mask is ready on the day the stages open (DAY 16)', () => {
    expect(3 * MERCHANT.every).toBe(12);
    expect(STAGE_UNLOCK_DAY).toBe(16);
    for (const n of [3, 4, 7]) {
      expect(merchantVisitNo({ ...runWith([]), day: n * MERCHANT.every })).toBe(n);
      expect(MERCHANT_PLOT[n].length).toBeGreaterThan(0);
    }
    expect(4 * MERCHANT.every).toBe(STAGE_UNLOCK_DAY);
    expect(MERCHANT_PLOT[3].some((l) => l.text.includes('가면'))).toBe(true);
    expect(MERCHANT_PLOT[3].some((l) => l.text.includes(`DAY ${STAGE_UNLOCK_DAY}`))).toBe(true);
    expect(MERCHANT_PLOT[4].some((l) => l.text.includes('돌파하기'))).toBe(true);
  });

  it('visit 3 points at the map, which has a dot for every stage', () => {
    expect(MERCHANT_PLOT[3].some((l) => l.beat === 'worldmap')).toBe(true);
    // every stage has its dot on its own land's map (both the phone and the PC picture)
    for (const s of STAGES) {
      const d = KINGDOM_MAP.lands[Number(s.id.split('-')[0]) - 1].detail!;
      expect(d.points[s.id]).toBeDefined();
      expect(d.wide?.points[s.id]).toBeDefined();
    }
  });
});
