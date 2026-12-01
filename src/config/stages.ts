// 왕성 잠입 (user 2026-12-01: "데이 30부터 1-1, 1-2, 1-3 … 왕을 암살하러 나가는 스테이지"). A prototype:
// stage 1-1 only, fought in the night arena's hack-and-slash. Once a day, from the evening screen, with the
// highest sword on the rack. Clear: stones (not gold — the economy was just reined in) and the next stage.
// Fail: that sword loses one level.
import type { Element, WeaponClass } from './weapons';
import type { ItemId } from './economy';

export const STAGE_UNLOCK_DAY = 30;

export interface StageFoe {
  name: string;
  level: number;
  cls: WeaponClass;
  element: Element;
  /**
   * Blows of the player's own sword it takes to fell (any sword: the fight is as long with +15 as with +40).
   * The level decides how hard it hits back: the further it is above the player's sword, the harder.
   */
  hits: number;
}

export interface StageDef {
  id: string;
  /** The world's place, shown with the number: "1-1 · 성 밖 마을". */
  place: string;
  /** One line under the title. */
  goal: string;
  /** Foes come in waves; the next wave once the last one is down. */
  waves: StageFoe[][];
  reward: Partial<Record<ItemId, number>>;
}

const guard = (level: number, cls: WeaponClass, element: Element, hits: number, name = '왕성 경비병'): StageFoe => ({ name, level, cls, element, hits });

export const STAGES: readonly StageDef[] = [
  {
    id: '1-1',
    place: '성 밖 마을',
    goal: '세금 징수소를 지키는 경비병을 쓰러뜨리고 성벽으로 가는 길을 연다',
    waves: [
      [guard(14, 'spear', 'earth', 3), guard(14, 'sword', 'fire', 3)],
      [guard(16, 'axe', 'earth', 4), guard(16, 'spear', 'water', 4), guard(16, 'sword', 'ice', 4)],
      [guard(22, 'axe', 'lightning', 14, '징수소 경비대장')],
    ],
    reward: { protect: 2, master: 1 },
  },
];
