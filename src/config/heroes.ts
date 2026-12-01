// Playable characters (user 2026-11-30: "게임 첫 시작시 3명 중 선택해서 플레이, 각자 능력은 확률 조금씩 다르게").
// Each is a forge apprentice with her own art and a small, permanent change to the enhancement odds.
// The names were picked for now ("이름은 일단 랜덤으로").

export type HeroId = 'ruby' | 'sera' | 'mio' | 'rei';

export interface Hero {
  id: HeroId;
  name: string;
  /** One-line flavour under the name. */
  title: string;
  /** What the ability does, shown on the selection card. */
  ability: string;
  /** Percentage points added to the enhancement row (src/core/systems/enhancement.ts). */
  mods: { great?: number; success?: number; down?: number; destroy?: number };
  /** Suffix of her animation sheets and fighter picture ('' = the original ones). */
  suffix: string;
  /** The duel picture's front fist (share of the picture), where the forged weapon is held. */
  fist: { fx: number; fy: number };
}

export const HEROES: readonly Hero[] = [
  {
    id: 'ruby',
    name: '루비',
    title: '불꽃머리 견습생',
    ability: '성공 확률 +3%p',
    mods: { success: 3 },
    suffix: '',
    fist: { fx: 0.9, fy: 0.5 },
  },
  {
    id: 'sera',
    name: '유미',
    title: '행운을 부르는 손',
    ability: '대성공 확률 +2%p',
    mods: { great: 2 },
    suffix: '_sera',
    fist: { fx: 0.912, fy: 0.465 },
  },
  {
    id: 'mio',
    name: '미오',
    title: '꼼꼼한 마무리',
    ability: '파괴 확률 −1.5%p · 하락 확률 −1%p',
    mods: { destroy: -1.5, down: -1 },
    suffix: '_mio',
    fist: { fx: 0.9, fy: 0.43 },
  },
  // the fourth (2026-12-01: "이 캐릭터 이름 레이로")
  {
    id: 'rei',
    name: '레이',
    title: '느긋한 행운아',
    ability: '대성공 확률 +1%p · 하락 확률 −1.5%p',
    mods: { great: 1, down: -1.5 },
    suffix: '_rei',
    fist: { fx: 0.878, fy: 0.473 },
  },
];

export const HERO_BY_ID: Readonly<Record<HeroId, Hero>> = Object.fromEntries(HEROES.map((h) => [h.id, h])) as Record<HeroId, Hero>;

/** The character of a run; runs from before the choice existed are 루비. */
export function heroOf(state: { hero?: HeroId }): Hero {
  return HERO_BY_ID[state.hero ?? 'ruby'] ?? HERO_BY_ID.ruby;
}

/** The character an animation sheet belongs to ('forge_rest_mio' → 'mio'); 루비's sheets have no suffix (null). */
export function sheetHero(key: string): HeroId | null {
  const m = /_(sera|mio|rei)$/.exec(key);
  return m ? (m[1] as HeroId) : null;
}

/** A hero by an id from anywhere (the network): unknown ones are 루비. */
export function heroById(id: unknown): Hero {
  return HERO_BY_ID[id as HeroId] ?? HERO_BY_ID.ruby;
}

/**
 * A run asks for its character when it is brand new (DAY 1, nothing forged yet) and none was chosen.
 * Runs already under way before this existed carry on as 루비.
 */
export function needsHeroChoice(state: { hero?: HeroId; day: number; stats: { enhanceAttempts: number } }): boolean {
  return !state.hero && state.day === 1 && state.stats.enhanceAttempts === 0;
}
