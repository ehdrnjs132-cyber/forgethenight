// The profile other players see from the ranking (user 2026-12-01).
import { describe, expect, it } from 'vitest';
import { GameCore } from '../src/core/game';
import { MemoryStorage } from '../src/core/save/save';
import { profileOf } from '../src/online/profileShape';
import { runWith } from './helpers';

describe('ranking profile', () => {
  it('lists the rack highest first, the struck sword as current, and the run time', () => {
    const core = new GameCore(new MemoryStorage());
    const s = runWith([{ level: 5 }, { level: 20 }, { level: 12 }]);
    core.state = { ...s, playSeconds: 125.4, hero: 'mio' };
    const ids = core.state.weapons.map((w) => w.id);
    const p = profileOf(core, ids[2]);
    expect(p.rack.map((w) => w.level)).toEqual([20, 12, 5]);
    expect(p.current?.level).toBe(12);
    expect(p.runSec).toBe(125);
    expect(p.hero).toBe('mio');
    // nothing struck yet (or it was sold): the best sword
    expect(profileOf(core, null).current?.level).toBe(20);
    expect(profileOf(core, 'gone').current?.level).toBe(20);
  });
});
