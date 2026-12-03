// WeaponManager: daily grant, equip, lookup (§4, §24). Pure functions over GameState.
import { DAILY_GRANT, DROP_CLASSES, ELEMENTS, type Element, type WeaponClass } from '../../config/weapons';
import { DAILY_WEAPON_LIMIT, SALE_PRICES, WEAPON_BASE_PRICE } from '../../config/economy';
import { daily, withDaily } from './forgeSkills';
import { treeEffects } from './skillTree';
import { godHammer } from './godHammer';
import { Rng } from '../rng';
import type { GameState, Weapon } from '../state/types';
import type { SpecialLine } from '../../config/specialWeapons';

export function findWeapon(state: GameState, id: string): Weapon | undefined {
  return state.weapons.find((w) => w.id === id);
}

export function equippedWeapon(state: GameState): Weapon | undefined {
  return state.equippedId ? findWeapon(state, state.equippedId) : undefined;
}

/**
 * The weapon taken into a fight (the king's arena, online duels): the highest-level one on the rack.
 * There is no 장착 button any more (user 2026-11-27); the best weapon always goes.
 */
export function bestWeapon(state: GameState): Weapon | undefined {
  return [...state.weapons].sort((a, b) => b.level - a.level)[0];
}

/** True when `id` is the only weapon left (the starter hammer, added in M3, does not count). */
export function isLastWeapon(state: GameState, id: string): boolean {
  return state.weapons.length === 1 && state.weapons[0].id === id;
}

/**
 * From the king's 5th paid visit the forge's fresh weapons (the morning delivery and the forge button) come
 * already at +10 (user 2026-12-03: "왕의 5번째 방문부터는 기본 무기 +15 지급", then "+10으로 낮춰줘").
 */
export const KING_GRADE = { fromVisit: 5, level: 10 };

/** The level a fresh weapon starts at in this run. */
export function freshLevel(state: GameState): number {
  return godHammer(state).rentsPaid >= KING_GRADE.fromVisit ? KING_GRADE.level : 0;
}

function makeWeapon(state: GameState, cls: WeaponClass, element: Element, rng?: Rng): Weapon {
  state.weaponSeq += 1;
  const w: Weapon = { id: `w${state.weaponSeq}`, cls, element, level: freshLevel(state), bornDay: state.day };
  // 황금 무기 (skill tree): drawn only when that node is owned, so other runs keep their sequence
  const golden = treeEffects(state).golden;
  if (rng && golden > 0 && rng.next() * 100 < golden) w.golden = true;
  return w;
}

/**
 * Put the king's waiting cursed weapons on the rack while there is room (a +0 sword of a random element with
 * the line's own art). Returns the weapons that went on.
 */
export function deliverCursed(prev: GameState): { state: GameState; given: Weapon[] } {
  const waiting = prev.cursedPending ?? [];
  if (!waiting.length || prev.weapons.length >= prev.inventoryCap) return { state: prev, given: [] };
  const state: GameState = { ...prev, weapons: [...prev.weapons] };
  const rng = new Rng(state.rng);
  const given: Weapon[] = [];
  const left: SpecialLine[] = [];
  for (const line of waiting) {
    if (state.weapons.length >= state.inventoryCap) {
      left.push(line);
      continue;
    }
    state.weaponSeq += 1;
    const w: Weapon = { id: `w${state.weaponSeq}`, cls: 'sword', element: rng.pick(ELEMENTS), level: 0, bornDay: state.day, special: line };
    state.weapons.push(w);
    given.push(w);
  }
  state.rng = rng.state;
  state.cursedPending = left;
  return { state, given };
}

export interface GrantResult {
  state: GameState;
  granted: Weapon[];
  /** Weapons that did not fit in the inventory; they are sold at the +0 price. */
  overflow: number;
  overflowGold: number;
}

/**
 * Hand out today's three weapons once per day (§4, decision #3: one per class, random element).
 * Calling it again on the same day — e.g. after dying and retrying — gives nothing.
 */
export function grantDaily(prev: GameState): GrantResult {
  if (prev.grantedDays.includes(prev.day)) return { state: prev, granted: [], overflow: 0, overflowGold: 0 };
  // the king's cursed weapon that did not fit last time comes in first
  const cursed = deliverCursed(prev);
  const state: GameState = { ...cursed.state, weapons: [...cursed.state.weapons], grantedDays: [...prev.grantedDays, prev.day] };
  const rng = new Rng(state.rng);
  const granted: Weapon[] = [...cursed.given];
  let overflow = 0;
  for (const cls of DAILY_GRANT) {
    const element = rng.pick(ELEMENTS);
    if (state.weapons.length >= state.inventoryCap) {
      overflow++;
      continue;
    }
    const w = makeWeapon(state, cls, element, rng);
    state.weapons.push(w);
    granted.push(w);
  }
  state.rng = rng.state;
  // A full inventory sells the extra deliveries straight away (+0 price), so nothing silently vanishes.
  const overflowGold = overflow * SALE_PRICES[0][1];
  if (overflowGold) state.gold += overflowGold;
  return { state, granted, overflow, overflowGold };
}

/** Price of the next weapon bought at the forge: base × 2^(weapons already bought this run). */
export function weaponPrice(state: GameState): number {
  return WEAPON_BASE_PRICE * 2 ** (state.weaponsBought ?? 0);
}

export type WeaponBuyBlock = 'night' | 'full' | 'gold' | 'daily';

/** Weapons a day: the base limit plus 추가 배달 / 큰 배달. */
export function dailyWeaponLimit(state: GameState): number {
  return DAILY_WEAPON_LIMIT + treeEffects(state).extraWeapons;
}

/** Extra weapons the forge button can still give today (the morning delivery counts toward the day's 6). */
export function freeWeaponsLeft(state: GameState): number {
  return Math.max(0, dailyWeaponLimit(state) - DAILY_GRANT.length - daily(state).freeWeapons);
}

/** Take one fresh +0 weapon: random class and element, like the daily delivery. */
export function buyWeapon(prev: GameState): { ok: true; state: GameState; weapon: Weapon; price: number } | { ok: false; reason: WeaponBuyBlock } {
  if (prev.phase !== 'day') return { ok: false, reason: 'night' };
  if (freeWeaponsLeft(prev) <= 0) return { ok: false, reason: 'daily' };
  if (prev.weapons.length >= prev.inventoryCap) return { ok: false, reason: 'full' };
  const price = weaponPrice(prev);
  if (prev.gold < price) return { ok: false, reason: 'gold' };
  const counted = withDaily(prev, { freeWeapons: daily(prev).freeWeapons + 1 });
  const state: GameState = { ...counted, weapons: [...prev.weapons], gold: prev.gold - price, weaponsBought: (prev.weaponsBought ?? 0) + 1 };
  const rng = new Rng(state.rng);
  const w = makeWeapon(state, rng.pick(DROP_CLASSES), rng.pick(ELEMENTS), rng);
  state.rng = rng.state;
  state.weapons.push(w);
  return { ok: true, state, weapon: w, price };
}

export function equip(prev: GameState, id: string): GameState {
  if (!findWeapon(prev, id) || prev.equippedId === id) return prev;
  return { ...prev, equippedId: id };
}

/** Remove a weapon from the inventory and unequip it if needed. */
export function removeWeapon(prev: GameState, id: string): GameState {
  return {
    ...prev,
    weapons: prev.weapons.filter((w) => w.id !== id),
    equippedId: prev.equippedId === id ? null : prev.equippedId,
  };
}
