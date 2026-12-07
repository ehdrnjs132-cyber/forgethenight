// Gold and the merchant (§14, §15). Every number is a tunable balance value.

/** §14 sale prices: [level, gold]. Levels between rows are log-interpolated. */
export const SALE_PRICES: readonly [number, number][] = [
  [0, 10],
  [5, 40],
  [10, 150],
  [15, 500],
  [20, 1_500],
  [25, 5_000],
  [30, 15_000],
  [35, 50_000],
  [40, 150_000],
  // 2026-12-03 (DAY 1-100 analysis: the sale price grew ×1.25 a level against the rent's ×1.16 a day, so one
  // high sword bought the whole game): from +40 ×2 every 5 levels (≈ ×1.15 a level), was ×3
  [45, 300_000],
  [50, 600_000],
  [55, 1_200_000],
  [60, 2_400_000],
  [65, 4_800_000],
  [70, 9_600_000],
  [75, 19_200_000],
  [80, 38_400_000],
  [85, 76_800_000],
  [90, 153_600_000],
  [95, 307_200_000],
  [100, 614_400_000],
];

/**
 * Selling pays this multiple of SALE_PRICES (user feedback 2026-11-18: selling and re-enhancing went
 * round in circles at ~+11 with the gold always running out). Enhancement cost stays on the base table,
 * so a weapon pushed a few levels and sold now clearly pays for the next one.
 */
export const SALE_MULTIPLIER = 3;

/**
 * Awakened weapons (+10 and up: a new form and name) sell for `mul` times more (2026-11-27: players went
 * broke at the third rent; pushing to +10 paid no better per strike than selling at +8). An object so the
 * balance simulations can try other values; the game never changes it.
 */
// ×2.5 (docs/sim/rent-report.md): selling at +8..+12 pays the third rent in ~90% of runs (was ~22%), the
// fourth rent stays a real hurdle (37–75%), and selling only at +3 still cannot carry the third.
export const SALE_AWAKEN = { level: 10, mul: 2.5 };

/** Selling a weapon at or above this level asks for confirmation. */
export const SALE_CONFIRM_LEVEL = 10;

/**
 * Enhancing costs gold (user decision 2026-11-18, replacing §5 "강화 골드 비용 없음"):
 * each attempt costs this share of the weapon's current sale price, at least ENHANCE_COST_MIN.
 */
// User decision 2026-11-18 (after the reboot spec said free): enhancing costs gold again.
// Set both to 0 to make the Heart Anvil free.
export const ENHANCE_COST_RATE = 0.1;
export const ENHANCE_COST_MIN = 1;

/**
 * A fresh +0 weapon from the forge button (user decisions 2026-11-19): first "100G, doubling each time",
 * then changed to free, as many as the rack holds. With a price of 0 the doubling does nothing.
 * Because they are free, a +0 weapon sells for nothing (see sellPrice), so taking and selling never pays.
 */
export const WEAPON_BASE_PRICE = 0;

/**
 * The king's rent (user decision 2026-11-19): first visit on day 1 + firstAfter, then every minGap..maxGap
 * days; the amount is base × growth^(day−1), rounded to 10G. Unpaid rent ends the run (2026-11-20).
 */
// 2026-11-26 (user): the king comes once every 7 days (was every 3–5 days).
// 2026-11-27 (user: "세금 4일마다", then "세금주기 5일로"): every 5 days.
// 2026-11-27 (user, problem #2): 22%/day (×4 a week) outran any steady income, so the rent was
// settled by an all-in coin flip; 16%/day is about ×2.8 a week.
// 2026-12-07 (user: "세금 곡선은 시간이 지날수록 조금만 더 걷게"): from DAY lateFrom the rent grows lateGrowth a day
// (17% instead of 16%): about +9% by DAY 30, +19% by DAY 40, +29% by DAY 50 — the wall the king must die before.
export const RENT = { base: 150, growth: 1.16, lateFrom: 20, lateGrowth: 1.17, firstAfter: 5, minGap: 5, maxGap: 5 };
/** From this day an unpaid tax ends the run with the king's Russian roulette first (once a run, 2026-12-02). */
export const ROULETTE_FROM_DAY = 20;

/**
 * From DAY fromDay the king and Morr price by the purse (user 2026-12-01: one +30–40 sale bought every
 * star and stone, tools/sim/sell-balance.ts and wealth-tax.ts). Only gold above a reserve is taxed, so a
 * smith who just keeps the rent at hand pays as before; the floor keeps prices from going below normal.
 * - rent: the visit's rent + rentShare × (gold − rentFree × that rent)
 * - star: at least (starShare + starStep × stars owned) × gold — dearer the more of the tree is learned
 * - Morr's goods: at least itemShare[item] × gold (about the old price at 40,000G held)
 */
export const WEALTH = {
  fromDay: 25,
  // 2026-12-01 (user: "그 비율 한번 설정되면 다음 건 1.5배 … 재산이 줄면 싸지는 경우도 없어, 각 라인별로만")
  lineStep: 1.5,
  // 0.3 since 2026-12-02 (user: "25부터 세금 비율 더 높여줘"; was 0.2)
  rentShare: 0.3,
  rentFree: 3,
  /** The wealth share is never more than this many plain rents (2026-12-02: a big purse is not a death sentence). */
  capMul: 2,
  /** …or this share of the gold held, whichever is larger (2026-12-03: a rich purse pays its part again). */
  goldCap: 0.1,
  // a little dearer (2026-12-02, user: "스킬 가격 좀만 더 올리자 25부터"; was 0.02 + 0.0005 per star)
  starShare: 0.025,
  starStep: 0.0007,
  // the time stone is priced on its own (TIME_STONE)
  itemShare: { protect: 0.03, master: 0.05, resetBook: 0.03 } as Partial<Record<ItemId, number>>,
};

/** Prices shown to the player: tens under 1,000G, hundreds above (user 2026-12-01: "백단위로 깔끔하게"). */
export function roundGold(v: number): number {
  return v < 1_000 ? Math.round(v / 10) * 10 : Math.round(v / 100) * 100;
}

/** Weapons per day (user decision 2026-11-19: up to 6): the morning delivery plus free ones from the forge button. */
// 2026-11-27: 4 with the rack cut to 4 slots (the morning brings 2, the forge button 2 more)
export const DAILY_WEAPON_LIMIT = 4;

/** Night gamble (user decision 2026-11-19): win → gold × winMul, lose → gold × loseMul. */
export const NIGHT_STAKE = { winMul: 1.5, loseMul: 0.5 };
/** The dwarf battle at night is offered from this day on (user 2026-11-26; the first-day prologue keeps its scripted night). */
export const NIGHT_UNLOCK_DAY = 20;
/**
 * The king's arena (the dwarf battle at night) was removed on 2026-11-27 (user: "밤결투기능 없애줘").
 * The online duel keeps its own fight. Set to true to bring the arena back.
 */
export const NIGHT_ARENA = { enabled: false };

/**
 * 운명의 카드 (user request 2026-11-26): from DAY unlockDay, once a day in the evening. Two cards, one O
 * and one X; O pays the bet × payoutMul (stake back plus the same again), X loses the bet.
 */
// maxShare (2026-11-27, problem #2): at most half the gold on one card, so the rent is never one coin flip.
// DAY 7 since 2026-11-30 (was 10)
export const CARD_GAME = { unlockDay: 7, payoutMul: 2, maxShare: 0.5 };

/**
 * The gambler's help the evening before an unpayable rent (user 2026-11-30, core/systems/gambler.ts):
 * the first time a free card bet, up to rescueTries tries; later a loan once a run, due loanDays days later.
 */
// rescueUntilDay: the free rescue bet only up to this day (user 2026-11-30); later only the cards / the loan
export const GAMBLER = { rescueTries: 2, rescueUntilDay: 10, loanDays: 3 };

/**
 * 운명의 무기 카드 (user request 2026-11-26): from DAY unlockDay, once a day. Same two cards, but the
 * stake is the weapons the player picks from the rack: O → those +levels, X → those destroyed.
 */
// levels 10 → 3 (2026-11-27, problem #1): the sale price triples every 5 levels, so +10 made a 50/50
// stake worth ~4.5× the weapon and beat enhancing every day. +3 (≈×1.9) keeps the expected value just under 1.
// enabled (2026-12-01, user: "무기 카드 게임은 없애줘"): off — the evening no longer offers it. The rules stay,
// so setting it back to true brings it back.
export const WEAPON_CARD = { unlockDay: 30, levels: 3, enabled: false };

/** Rack keys at the merchant: each opens one locked slot; price doubles with each key bought. */
export const KEY_BASE_PRICE = 300;

// the old 행운 강화석 ('luck') is gone since 2026-12-02 (user: "기존 행운석은 삭제"); 'master' is now called 행운석
export type ItemId = 'heart' | 'protect' | 'revive' | 'master' | 'timeStone' | 'resetBook' | 'key';

/**
 * Items that can be switched on before an enhancement attempt. Since 2026-12-02 (user: "모든 석들은 한 번 켜고 한 번
 * 휘두르면 없어지는 걸로, 신의 망치처럼") a stone switched on is spent on the next strike, whatever it rolls, and
 * switches itself off.
 */
export type EnhanceItem = 'protect' | 'master';
export const ENHANCE_ITEMS: readonly EnhanceItem[] = ['protect', 'master'];

export interface ItemDef {
  name: string;
  desc: string;
  price: number;
  /** Most copies offered in one visit. */
  perVisit: number;
  /** Chance the item is in stock on a visit (1 = always considered). */
  chance: number;
  /** First day it can appear. */
  fromDay: number;
  color: number;
}

export const ITEMS: Record<ItemId, ItemDef> = {
  heart: { name: '생명의 심장', desc: '즉시 목숨 +1 (최대 10)', price: 3_000, perVisit: 1, chance: 0.3, fromDay: 1, color: 0xff5a6a },
  protect: { name: '강화 보호석', desc: '켜면 다음 강화 한 번의 하락·파괴를 유지로 · 한 번 휘두르면 사라짐', price: 1_200, perVisit: 2, chance: 1, fromDay: 1, color: 0x6fc3ff },
  revive: { name: '부활석', desc: '밤에 쓰러지면 목숨 감소 없이 HP 50% 부활', price: 1_500, perVisit: 1, chance: 0.8, fromDay: 1, color: 0xffd36b },
  master: { name: '행운석', desc: '켜면 다음 강화 한 번의 파괴 확률 절반 · 한 번 휘두르면 사라짐', price: 2_000, perVisit: 1, chance: 0.5, fromDay: 1, color: 0xc89bff },
  timeStone: { name: '시간 역행석', desc: '직전 강화 1회를 되돌림 · 파괴된 무기도 복원', price: 3_000, perVisit: 1, chance: 1, fromDay: 15, color: 0x7fe9e0 },
  key: { name: '무기보관함 열쇠', desc: '무기걸이의 잠긴 칸 하나를 엽니다 (최대 4칸)', price: KEY_BASE_PRICE, perVisit: 1, chance: 1, fromDay: 1, color: 0xc8a06a },
  resetBook: { name: '스킬 초기화 서적', desc: '스킬트리 별을 모두 지우고, 별의 원래 가격만큼 골드를 돌려받는다', price: 1_000, perVisit: 1, chance: 0.4, fromDay: 1, color: 0xd9c7a0 },
};

/** Display order in the shop. */
// no hearts any more (2026-11-20): unpaid rent ends the run, so lives no longer matter
// 부활석 left the shop on 2026-11-30 (user: "필요없으니 없애줘"); stones already bought still work
export const SHOP_ORDER: readonly ItemId[] = ['key', 'timeStone', 'protect', 'master', 'resetBook'];

/**
 * 시간 역행석 (2026-12-02, user: "2번 올 때마다 파는데, 가격이 재산의 절반"): Morr brings one on every
 * second visit (DAY 16, 24, 32 …) and asks half the gold held (never under its base price).
 */
export const TIME_STONE = { everyVisits: 2, goldShare: 0.5 };

/** The 행운석 (id master) multiplies the destroy chance by this. */
export const MASTER_DESTROY_MUL = 0.5;

export const MERCHANT = {
  name: 'Morr',
  /** Visits on DAY 4, 8, 12 … (every 3 days until 2026-11-30, user: "상인은 4일마다 한번씩"). */
  every: 4,
  maxLives: 10,
};

export const REVIVE = { hpFraction: 0.5, invuln: 3 };
