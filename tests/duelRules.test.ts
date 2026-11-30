// Duel balance (user 2026-11-30: "무기 강화별 데미지도 분석해서 밸런스 맞게"). The client rule must match the server.
import { describe, expect, it } from 'vitest';
import { duelDamage, hitsToWin, levelEdge } from '../src/online/duelRules';
// @ts-expect-error plain JS server module
import { levelEdge as serverEdge } from '../server/duel.js';

describe('duel damage', () => {
  it('even weapons take 12 plain hits; a lead helps but never one-shots', () => {
    expect(hitsToWin(10, 10)).toBe(12);
    expect(hitsToWin(20, 10)).toBe(9);
    expect(hitsToWin(30, 10)).toBe(8);
    expect(hitsToWin(40, 10)).toBe(6);
    expect(hitsToWin(100, 0)).toBe(5);
    // the weaker side still gets there
    expect(hitsToWin(10, 30)).toBeLessThanOrEqual(21);
  });

  it('throws hit hardest, punches softest', () => {
    expect(duelDamage(10, 10, 1.6)).toBe(16);
    expect(duelDamage(10, 10, 0.35)).toBe(4);
  });

  it('client and server agree', () => {
    for (const gap of [-60, -20, -5, 0, 5, 20, 60]) expect(levelEdge(gap)).toBeCloseTo(serverEdge(gap));
  });
});
