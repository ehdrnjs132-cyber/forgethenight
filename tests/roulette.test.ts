// The king's Russian roulette (user 2026-12-02): from DAY 20 an unpaid tax ends the run with one last game,
// once a run; surviving it brings the run back with that tax waived.
import { describe, expect, it } from 'vitest';
import { ROULETTE_FROM_DAY } from '../src/config/economy';
import { GameCore } from '../src/core/game';
import { MemoryStorage, SaveManager } from '../src/core/save/save';

/** A core whose next morning (DAY `day` + 1) brings a tax it cannot pay. */
function broke(day: number, extra: Record<string, unknown> = {}) {
  const storage = new MemoryStorage();
  const core = new GameCore(storage, 9);
  core.state = { ...core.state, day, gold: 0, lives: 1, mercyUsed: true, rentDueDay: day + 1, ...extra };
  const r = core.dispatch({ type: 'SLEEP' });
  if (r.type !== 'slept') throw new Error(r.type);
  return { core, storage, r };
}

describe("the king's roulette", () => {
  it('is offered for an unpaid tax from DAY 20, not before', () => {
    expect(ROULETTE_FROM_DAY).toBe(20);
    const early = broke(ROULETTE_FROM_DAY - 2);
    expect(early.r.gameOver).toBeTruthy();
    expect(early.core.rouletteOffer).toBeNull();
    const late = broke(ROULETTE_FROM_DAY);
    expect(late.r.gameOver).toBeTruthy();
    expect(late.core.rouletteOffer).not.toBeNull();
  });

  it('surviving brings the old run back with the tax waived, saved', () => {
    const { core, storage } = broke(24, { weapons: [{ id: 'w9', cls: 'sword', element: 'fire', level: 17 }] });
    expect(core.state.day).toBe(1); // the fresh run the game over started
    const r = core.dispatch({ type: 'ROULETTE_RESULT', lived: true });
    expect(r.type).toBe('revived');
    expect(core.state.day).toBe(25);
    expect(core.state.lives).toBe(1);
    expect(core.state.rouletteUsed).toBe(true);
    expect(core.state.weapons.some((w) => w.id === 'w9' && w.level === 17)).toBe(true);
    expect(core.state.rentDueDay).toBeGreaterThan(25); // the king's next visit is later; this one is forgiven
    expect(core.rouletteOffer).toBeNull();
    expect(new SaveManager(storage).loadRun().state!.day).toBe(25);
  });

  it('losing (or walking away) leaves the fresh run; the offer is gone', () => {
    const { core } = broke(24);
    expect(core.dispatch({ type: 'ROULETTE_RESULT', lived: false }).type).toBe('noRevive');
    expect(core.state.day).toBe(1);
    expect(core.dispatch({ type: 'ROULETTE_RESULT', lived: true }).type).toBe('noRevive');
    expect(core.state.day).toBe(1);
  });

  it('only once a run: a run that already played it just ends', () => {
    const { core } = broke(30, { rouletteUsed: true });
    expect(core.rouletteOffer).toBeNull();
  });
});
