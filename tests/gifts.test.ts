// Gifts for particular players (server/gifts.js, 2026-12-02): 신의 망치 charges into the current run, once.
import { describe, expect, it } from 'vitest';
import { GameCore } from '../src/core/game';
import { MemoryStorage } from '../src/core/save/save';
import { countRentPaid, godHammer, godHammerUnlocked } from '../src/core/systems/godHammer';
// @ts-expect-error plain JS server module without types
import { GIFTS } from '../server/gifts.js';
import { runWith } from './helpers';

describe('gifts', () => {
  it('adds 신의 망치 charges once per gift id, kept across reloads', () => {
    const storage = new MemoryStorage();
    const core = new GameCore(storage);
    const before = godHammer(core.state).charges;
    core.dispatch({ type: 'GIFT', id: 'test-gift', godHammer: 3 });
    expect(godHammer(core.state).charges).toBe(before + 3);
    core.dispatch({ type: 'GIFT', id: 'test-gift', godHammer: 3 });
    expect(godHammer(core.state).charges).toBe(before + 3);
    // a reloaded game remembers it took the gift
    const again = new GameCore(storage);
    again.dispatch({ type: 'GIFT', id: 'test-gift', godHammer: 3 });
    expect(godHammer(again.state).charges).toBe(before + 3);
  });

  it('gifted charges can be used before the unlock and are not cut by the cap', () => {
    let s = runWith([{}]);
    s = { ...s, godHammer: { rentsPaid: 0, charges: 3, armed: false, counted: [] } };
    expect(godHammerUnlocked(s)).toBe(true);
    s = countRentPaid(s, 8);
    s = countRentPaid(s, 15);
    expect(godHammer(s).charges).toBe(3);
  });

  it('every gift has a unique id', () => {
    const ids = GIFTS.map((g: { id: string }) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
