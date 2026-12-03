// Playable characters (user 2026-11-30: "게임 첫 시작시 3명 중 선택해서 플레이, 각자 능력은 확률 조금씩 다르게").
// Each is a forge apprentice with her own art and a small, permanent change to the enhancement odds.
// The names were picked for now ("이름은 일단 랜덤으로").

import type { TreeEffects } from './skillTree';

export type HeroId = 'ruby' | 'sera' | 'mio' | 'rei';

/**
 * Five stats, 1..10 each and 25 in all, shown as bars like a character sheet (user 2026-12-03: "폴아웃처럼 확률을
 * 캐릭터별로 다르게"). 5 is plain; every point above or below moves the odds by STAT_STEP.
 */
export type StatId = 'skill' | 'luck' | 'care' | 'calm' | 'grit';
export const STATS: readonly { id: StatId; name: string; what: string }[] = [
  { id: 'skill', name: '솜씨', what: '성공 확률' },
  { id: 'luck', name: '행운', what: '대성공 확률' },
  { id: 'care', name: '신중', what: '파괴 확률' },
  { id: 'calm', name: '침착', what: '하락 확률' },
  { id: 'grit', name: '체력', what: '최대 체력' },
];
/** What one point away from 5 does: %p on the odds (care and calm lower destroy and down), + stamina. */
export const STAT_STEP: Record<StatId, number> = { skill: 1, luck: 0.5, care: -0.4, calm: -0.5, grit: 5 };
export const STAT_BASE = 5;

/** Each one's own trick (user 2026-12-03: "특별 능력 하나씩"), added onto the skill tree's effects. */
export interface HeroSpecial {
  name: string;
  desc: string;
  apply: (e: TreeEffects) => void;
}

export interface Hero {
  id: HeroId;
  name: string;
  /** One-line flavour under the name. */
  title: string;
  /** The five stats (sum 25). */
  stats: Record<StatId, number>;
  special: HeroSpecial;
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
    stats: { skill: 8, luck: 4, care: 4, calm: 4, grit: 5 },
    special: { name: '불꽃 연타', desc: '3연속 성공마다 다음 강화가 무료', apply: (e) => { e.comboFree = true; } },
    suffix: '',
    fist: { fx: 0.9, fy: 0.5 },
  },
  {
    id: 'sera',
    name: '유미',
    title: '행운을 부르는 손',
    stats: { skill: 4, luck: 9, care: 4, calm: 4, grit: 4 },
    special: { name: '황금 손님', desc: '무기를 팔 때 15% 확률로 2배', apply: (e) => { e.saleDouble += 15; } },
    suffix: '_sera',
    fist: { fx: 0.912, fy: 0.465 },
  },
  {
    id: 'mio',
    name: '미오',
    title: '꼼꼼한 마무리',
    stats: { skill: 4, luck: 4, care: 8, calm: 6, grit: 3 },
    special: { name: '마지막 손질', desc: '하루 1번, 파괴를 하락으로 바꿈', apply: (e) => { e.secondChance += 1; } },
    suffix: '_mio',
    fist: { fx: 0.9, fy: 0.43 },
  },
  // the fourth (2026-12-01: "이 캐릭터 이름 레이로")
  {
    id: 'rei',
    name: '레이',
    title: '느긋한 행운아',
    stats: { skill: 4, luck: 6, care: 3, calm: 6, grit: 6 },
    special: { name: '느긋한 숨', desc: '하루 1번, 체력이 바닥나면 절반을 되찾음', apply: (e) => { e.secondWind += 50; } },
    suffix: '_rei',
    fist: { fx: 0.878, fy: 0.473 },
  },
];

export const HERO_BY_ID: Readonly<Record<HeroId, Hero>> = Object.fromEntries(HEROES.map((h) => [h.id, h])) as Record<HeroId, Hero>;

/** What a stat value does, in its own unit (%p on the odds, or stamina). */
export function statEffect(id: StatId, value: number): number {
  return Math.round((value - STAT_BASE) * STAT_STEP[id] * 10) / 10;
}

/** Percentage points the hero adds to the enhancement row (src/core/systems/enhancement.ts). */
export function heroMods(h: Hero): { great: number; success: number; down: number; destroy: number } {
  return { success: statEffect('skill', h.stats.skill), great: statEffect('luck', h.stats.luck), destroy: statEffect('care', h.stats.care), down: statEffect('calm', h.stats.calm) };
}

/** "+3%p", "−0.5%p", "+5" — a stat's effect as the sheet shows it. */
export function statText(id: StatId, value: number): string {
  const v = statEffect(id, value);
  if (v === 0) return '±0';
  const sign = v > 0 ? '+' : '−';
  return `${sign}${Math.abs(v)}${id === 'grit' ? '' : '%p'}`;
}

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
