// Selling (§14), the merchant Morr (§15) and the consumables he sells. Pure functions over GameState.
import { SALE_AWAKEN, KEY_BASE_PRICE, ENHANCE_COST_MIN, ENHANCE_COST_RATE, ENHANCE_ITEMS, ITEMS, MERCHANT, SALE_MULTIPLIER, SALE_PRICES, SHOP_ORDER, TIME_STONE, WEALTH, roundGold, type EnhanceItem, type ItemId } from '../../config/economy';
import { INVENTORY_CAP, INVENTORY_START, INVENTORY_STEP } from '../../config/weapons';
import { Rng } from '../rng';
import type { GameState, StockEntry } from '../state/types';
import { findWeapon, removeWeapon } from './weapons';
import { skillTotals } from './skills';
import { treeEffects } from './skillTree';
import { GOLDEN_SELL_MUL } from '../../config/skillTree';
import { SPECIAL_SELL_MUL } from '../../config/specialWeapons';
import { dayLog, logSale } from './dayLog';
import { daily } from './forgeSkills';

/** §14 price, log-interpolated between table rows and rounded to a readable number. */
export function salePrice(level: number): number {
  const rows = SALE_PRICES;
  if (level <= rows[0][0]) return rows[0][1];
  for (let i = 1; i < rows.length; i++) {
    const [l1, p1] = rows[i];
    if (level <= l1) {
      const [l0, p0] = rows[i - 1];
      const t = (level - l0) / (l1 - l0);
      return roundPrice(Math.exp(Math.log(p0) + t * (Math.log(p1) - Math.log(p0))));
    }
  }
  return rows[rows.length - 1][1];
}

function roundPrice(p: number): number {
  const step = p < 100 ? 1 : p < 1_000 ? 5 : p < 10_000 ? 50 : p < 100_000 ? 500 : 5_000;
  return Math.round(p / step) * step;
}

export type SellBlock = 'no-weapon' | 'night';

/** `lucky`: 동전 주머니 doubled the price. */
export type SellAttempt = { ok: true; state: GameState; price: number; lucky?: boolean } | { ok: false; reason: SellBlock };

/** Sell a weapon for gold. It is removed for good; the sale is saved at once like any day action. */
export function sell(prev: GameState, weaponId: string): SellAttempt {
  if (prev.phase !== 'day') return { ok: false, reason: 'night' };
  const w = findWeapon(prev, weaponId);
  if (!w) return { ok: false, reason: 'no-weapon' };
  let price = sellPriceNow(prev, w);
  const e = treeEffects(prev);
  // 동전 주머니: sometimes double (drawn only when owned)
  let rngState = prev.rng;
  let lucky = false;
  if (price > 0 && e.saleDouble > 0) {
    const rng = new Rng(prev.rng);
    lucky = rng.next() * 100 < e.saleDouble;
    rngState = rng.state;
    if (lucky) price *= 2;
  }
  const state = removeWeapon(prev, weaponId);
  return {
    ok: true,
    price,
    lucky,
    state: logSale(
      {
        ...state,
        rng: rngState,
        gold: prev.gold + price,
        // A sold weapon can no longer be brought back by the time stone.
        lastEnhance: null,
        stats: { ...state.stats, sold: state.stats.sold + 1, goldEarned: state.stats.goldEarned + price },
      },
      price,
    ),
  };
}

/**
 * 첫 손님 (왕의 하사품): the day's first PAID sale pays more. A 0G +0 clean-up does not count (2026-12-03 bug: it
 * used the bonus up, so the +24 sold after it paid the plain price).
 */
export function firstSaleBonus(state: GameState): number {
  const e = treeEffects(state);
  return e.firstSale > 0 && dayLog(state).earned === 0 ? e.firstSale : 0;
}

/** What selling `w` pays right now: the sale price with today's 첫 손님 bonus (동전 주머니's double is luck, not shown). */
export function sellPriceNow(state: GameState, w: { level: number; golden?: boolean; special?: unknown }): number {
  const base = sellPrice(state, w.level, w.golden, !!w.special);
  const b = base > 0 ? firstSaleBonus(state) : 0;
  return b > 0 ? roundPrice(base * (1 + b)) : base;
}

/** Sale price including 상인의 눈, the tree's sale bonuses, 황금 무기 and the king's cursed weapons. */
export function sellPrice(state: GameState, level: number, golden = false, cursed = false): number {
  // fresh weapons are free at the forge, so an untouched +0 one is worth nothing (no free-gold loop)
  if (level <= 0) return 0;
  const bonus = skillTotals(state, null).sellBonus + treeEffects(state).sell;
  const e = treeEffects(state);
  const awake = level >= SALE_AWAKEN.level;
  const awakened = awake ? SALE_AWAKEN.mul : 1;
  const extra = awake ? e.awakenSell : 0; // 각성 손질 / 각성의 값 / 각성의 불꽃
  return roundPrice(salePrice(level) * SALE_MULTIPLIER * awakened * (1 + bonus + extra) * e.saleMul * (golden ? GOLDEN_SELL_MUL : 1) * (cursed ? SPECIAL_SELL_MUL : 1));
}

/** What Morr asks today, after 단골 discounts. */
export function shopPrice(state: GameState, entry: StockEntry): number {
  const d = Math.min(0.5, skillTotals(state, null).discount + treeEffects(state).shopCut);
  const price = Math.max(entry.price, entry.item === 'timeStone' ? roundGold(state.gold * TIME_STONE.goldShare) : itemWealthPrice(state, entry.item));
  return d > 0 ? roundGold(price * (1 - d)) : price;
}

/** DAY 25+: the share of the gold this item costs at least (config WEALTH; 0 = a fixed price). */
export function itemWealthShare(state: GameState, item: ItemId): number {
  return state.day < WEALTH.fromDay ? 0 : (WEALTH.itemShare[item] ?? 0);
}

/** The purse's floor under the item's price right now (0 before DAY 25 or for fixed-price goods). */
export function itemWealthPrice(state: GameState, item: ItemId): number {
  const share = itemWealthShare(state, item);
  return share > 0 && state.gold > 0 ? roundGold(state.gold * share) : 0;
}

/** Gold for one enhancement attempt: a share of the weapon's sale value (user decision 2026-11-18). */
export function enhanceCost(level: number): number {
  return Math.max(ENHANCE_COST_MIN, Math.round(salePrice(level) * ENHANCE_COST_RATE));
}

/**
 * From +50 a strike costs a share of the gold held instead of the table (2026-12-03, user: "강화 비용이 60부터
 * 기하급수적으로 … 무기 레벨 50부터는 보유 골드의 일정 비율로"), and never less than a +50 strike, so a
 * nearly empty purse cannot strike +80 swords for pennies.
 */
export const COST_CAP = { fromLevel: 50, goldShare: 0.03 }; // 10% was "너무 많은데" (same day)

/** The strike's price before cuts: the table below COST_CAP.fromLevel, a share of the purse from there. */
export function cappedEnhanceCost(state: GameState, level: number): number {
  if (level < COST_CAP.fromLevel) return enhanceCost(level);
  return Math.max(enhanceCost(COST_CAP.fromLevel), roundGold(state.gold * COST_CAP.goldShare));
}

/** What this attempt actually costs: 절약 / 연금술 cuts, and nothing at all after 몰아치기. */
export function enhanceCostFor(state: GameState, level: number): number {
  if (state.freeEnhance || festivalToday(state) || apprenticeFree(state)) return 0;
  const cut = Math.min(0.8, treeEffects(state).costCut);
  return Math.max(ENHANCE_COST_MIN, Math.round(cappedEnhanceCost(state, level) * (1 - cut)));
}

/** 대장간 축제: today the king was paid, so strikes cost nothing all day. */
export function festivalToday(state: GameState): boolean {
  const r = state.lastRent;
  return treeEffects(state).festival > 0 && !!r && r.day === state.day && !r.lifeLost && !r.mercy;
}

/** 견습생: one of the day's first free strikes is still left. */
export function apprenticeFree(state: GameState): boolean {
  return (daily(state).freeUsed ?? 0) < treeEffects(state).freeStrikes;
}

/** Next rack key: doubles with every key already bought. */
export function keyPrice(state: GameState): number {
  const bought = Math.max(0, Math.round((state.inventoryCap - INVENTORY_START) / INVENTORY_STEP));
  return KEY_BASE_PRICE * 2 ** bought;
}

// ───────────────────────── merchant

export function isMerchantDay(day: number): boolean {
  return day % MERCHANT.every === 0;
}

/** Today's stock when Morr visits. Rolled once per visiting day and saved, so a retry sees the same shelf. */
export function openMerchant(prev: GameState): GameState {
  if (!isMerchantDay(prev.day) || prev.merchant?.day === prev.day) return prev;
  const rng = new Rng(prev.rng);
  const stock: StockEntry[] = [];
  for (const item of SHOP_ORDER) {
    const def = ITEMS[item];
    if (prev.day < def.fromDay) continue;
    if (item === 'timeStone' && (prev.day / MERCHANT.every) % TIME_STONE.everyVisits !== 0) continue;
    const chance = def.chance + (item === 'heart' ? skillTotals(prev, null).heartChance : 0);
    if (rng.next() >= chance) continue;
    if (item === 'key' && prev.inventoryCap >= INVENTORY_CAP) continue;
    stock.push({ item, price: item === 'key' ? keyPrice(prev) : def.price, left: def.perVisit });
  }
  return { ...prev, rng: rng.state, merchant: { day: prev.day, stock } };
}

/** Morr is in the forge today and the day has not turned to night. */
export function merchantHere(state: GameState): boolean {
  return state.phase === 'day' && state.merchant?.day === state.day;
}

export type BuyBlock = 'closed' | 'sold-out' | 'gold' | 'max-lives';

export type BuyAttempt = { ok: true; state: GameState } | { ok: false; reason: BuyBlock };

export function buy(prev: GameState, item: ItemId): BuyAttempt {
  if (!merchantHere(prev)) return { ok: false, reason: 'closed' };
  const entry = prev.merchant!.stock.find((s) => s.item === item);
  if (!entry || entry.left <= 0) return { ok: false, reason: 'sold-out' };
  const price = shopPrice(prev, entry);
  if (prev.gold < price) return { ok: false, reason: 'gold' };
  if (item === 'heart' && prev.lives >= MERCHANT.maxLives) return { ok: false, reason: 'max-lives' };
  const stock = prev.merchant!.stock.map((s) => (s.item === item ? { ...s, left: s.left - 1 } : s));
  let state: GameState = { ...prev, gold: prev.gold - price, merchant: { ...prev.merchant!, stock } };
  if (item === 'heart') state = { ...state, lives: state.lives + 1 };
  else if (item === 'key') state = { ...state, inventoryCap: Math.min(INVENTORY_CAP, state.inventoryCap + INVENTORY_STEP) };
  else state = { ...state, items: { ...state.items, [item]: itemCount(state, item) + 1 } };
  return { ok: true, state };
}

// ───────────────────────── consumables

export function itemCount(state: GameState, item: ItemId): number {
  return state.items[item] ?? 0;
}

export function consume(prev: GameState, item: ItemId): GameState {
  const n = itemCount(prev, item);
  if (n <= 0) return prev;
  const armed = ENHANCE_ITEMS.includes(item as EnhanceItem) && n === 1 ? { ...prev.armed, [item]: false } : prev.armed;
  return { ...prev, items: { ...prev.items, [item]: n - 1 }, armed };
}

/** An enhancement item counts only when it is switched on and owned. */
export function isArmed(state: GameState, item: EnhanceItem): boolean {
  return state.armed[item] === true && itemCount(state, item) > 0;
}

export function toggleArmed(prev: GameState, item: EnhanceItem): GameState {
  if (itemCount(prev, item) <= 0) return prev;
  return { ...prev, armed: { ...prev.armed, [item]: !prev.armed[item] } };
}

export type UndoBlock = 'no-stone' | 'nothing-to-undo';

/** Time stone (decision H): undo only the most recent attempt, before any other action. */
export function canUndo(state: GameState): UndoBlock | null {
  if (itemCount(state, 'timeStone') <= 0) return 'no-stone';
  const last = state.lastEnhance;
  if (!last || last.day !== state.day || state.phase !== 'day') return 'nothing-to-undo';
  return null;
}

export function undoEnhance(prev: GameState): { ok: true; state: GameState } | { ok: false; reason: UndoBlock } {
  const blocked = canUndo(prev);
  if (blocked) return { ok: false, reason: blocked };
  const last = prev.lastEnhance!;
  const restored = { ...last.weaponBefore };
  const exists = prev.weapons.some((w) => w.id === restored.id);
  let weapons: typeof prev.weapons;
  if (exists) weapons = prev.weapons.map((w) => (w.id === restored.id ? restored : w));
  else {
    weapons = [...prev.weapons];
    weapons.splice(Math.min(last.index, weapons.length), 0, restored);
  }
  // the weapon comes back, so the scrap money its destruction paid goes back too (2026-12-03: an undo used to keep
  // both, "역행석을 쓰면 돈을 돌려줘?")
  const gold = Math.max(0, prev.gold - (last.refund ?? 0));
  const state = consume({ ...prev, gold, weapons, equippedId: last.wasEquipped ? restored.id : prev.equippedId, lastEnhance: null }, 'timeStone');
  return { ok: true, state };
}
