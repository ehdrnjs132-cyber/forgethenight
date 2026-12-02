// The streak gifts' success bonus stops at PERK_SUCCESS_CAP (user 2026-12-02: "한도 15~20퍼까지 … 무한으로 성공 가능").
import { describe, expect, it } from 'vitest';
import { PERK_SUCCESS_CAP } from '../src/config/skillTree';
import { collectEnhanceMods } from '../src/core/systems/enhancement';
import type { GameState } from '../src/core/state/types';
import { runWith } from './helpers';

const mods = (perks: Record<string, number>, streak: number, afterGreat = false) => {
  const base = runWith([{ level: 10 }]);
  const s: GameState = { ...base, perks, afterGreat, weapons: base.weapons.map((w) => ({ ...w, streak })) };
  const plain: GameState = { ...base, afterGreat: false, weapons: base.weapons.map((w) => ({ ...w, streak: 0 })) };
  return (collectEnhanceMods(s, s.weapons[0]).success ?? 0) - (collectEnhanceMods(plain, plain.weapons[0]).success ?? 0);
};

describe('streak gifts cap', () => {
  it('is 20%p', () => expect(PERK_SUCCESS_CAP).toBe(20));

  it('one gift alone still counts in full under the cap', () => {
    expect(mods({ s_combo: 3 }, 3)).toBe(15);
    expect(mods({ s_combo: 3 }, 2)).toBe(0); // only every third success in a row
  });

  it('all of them together stop at the cap', () => {
    // 대성공의 여운 3 (+9) + 연속 타격 3 (+15) + 연쇄 성공 (5 in a row) would be far over 20
    expect(mods({ s_echo: 3, s_combo: 3, g_chain: 3 }, 6, true)).toBe(PERK_SUCCESS_CAP);
  });
});
