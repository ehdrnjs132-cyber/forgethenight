// The profile other players see from the ranking (user 2026-12-01). Pure: no browser or network.
import type { GameCore } from '../core/game';
import type { Weapon } from '../core/state/types';
import { bestWeapon, findWeapon } from '../core/systems/weapons';
import { weaponDisplayName } from '../config/swordNames';
import { heroOf } from '../config/heroes';
import type { MyProfile, ProfileSword } from './account';

const sword = (w: Weapon): ProfileSword => ({
  name: weaponDisplayName(w),
  level: w.level,
  element: w.element,
  cls: w.cls,
  ...(w.special ? { special: w.special } : {}),
});

/** The swords, highest first; "current" is the last one struck (else the best). */
export function profileOf(core: GameCore, currentId: string | null): MyProfile {
  const s = core.state;
  const cur = (currentId && findWeapon(s, currentId)) || bestWeapon(s);
  return {
    day: s.day,
    hero: heroOf(s).id,
    gold: s.gold,
    current: cur ? sword(cur) : null,
    rack: [...s.weapons].sort((a, b) => b.level - a.level).map(sword),
    runSec: Math.round(s.playSeconds ?? 0),
  };
}
