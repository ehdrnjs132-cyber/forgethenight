// 왕의 저주받은 무기 (user 2026-11-30): odd-numbered paid rents hand out a dog or snake sword that sells for more.
import { describe, expect, it } from 'vitest';
import { SPECIAL_FORMS, SPECIAL_LINES, SPECIAL_SELL_MUL } from '../src/config/specialWeapons';
import { weaponDisplayName } from '../src/config/swordNames';
import type { GameState } from '../src/core/state/types';
import { sellPrice } from '../src/core/systems/economy';
import { collectRent } from '../src/core/systems/rent';
import { grantDaily } from '../src/core/systems/weapons';
import { runWith } from './helpers';

const due = (s: GameState): GameState => ({ ...s, rentDueDay: s.day });
const rich = (): GameState => ({ ...runWith([{}]), gold: 10_000_000 });

describe('cursed weapons', () => {
  it('50 forms per line, and every form has a name and a look', () => {
    for (const line of SPECIAL_LINES) {
      expect(SPECIAL_FORMS[line]).toHaveLength(50);
      for (const f of SPECIAL_FORMS[line]) expect(f.name && f.look).toBeTruthy();
    }
  });

  it('the 1st, 3rd and 5th paid rents give one; the 2nd and 4th do not', () => {
    let s = rich();
    const got: boolean[] = [];
    for (let i = 0; i < 5; i++) {
      const before = s.weapons.length;
      const r = collectRent(due(s));
      got.push(!!r.notice?.cursed);
      if (r.notice?.cursed) {
        expect(r.state.weapons.length).toBe(before + 1);
        const w = r.state.weapons[r.state.weapons.length - 1];
        expect(w.special).toBe(r.notice.cursed);
        expect(w.cls).toBe('sword');
        expect(w.level).toBe(0);
      }
      s = { ...r.state, day: r.state.day + 1 };
    }
    expect(got).toEqual([true, false, true, false, true]);
  });

  it('a full rack keeps it for the next morning delivery', () => {
    const s0 = rich();
    const full = { ...s0, weapons: Array.from({ length: s0.inventoryCap }, (_, i) => ({ ...s0.weapons[0], id: `f${i}` })) };
    const r = collectRent(due(full));
    expect(r.notice?.cursed).toBeTruthy();
    expect(r.notice?.cursedWaits).toBe(true);
    expect(r.state.cursedPending).toHaveLength(1);
    const freed = { ...r.state, weapons: r.state.weapons.slice(1), day: r.state.day + 1 };
    const g = grantDaily(freed);
    expect(g.granted[0].special).toBe(r.notice!.cursed);
    expect(g.state.cursedPending).toHaveLength(0);
  });

  it('sells for 1.5× a normal weapon of the same level, and is named by its form', () => {
    const s = rich();
    const normal = sellPrice(s, 15);
    expect(sellPrice(s, 15, false, true)).toBeCloseTo(normal * SPECIAL_SELL_MUL, -2);
    expect(weaponDisplayName({ cls: 'sword', element: 'fire', level: 0, special: 'dog' })).toBe(SPECIAL_FORMS.dog[0].name);
    expect(weaponDisplayName({ cls: 'sword', element: 'fire', level: 80, special: 'snake' })).toBe(SPECIAL_FORMS.snake[49].name);
  });
});
