// Wealth-based rent and star prices from DAY 25 (user 2026-12-01). Run from the repo root:
//   npx tsx tools/sim/wealth-tax.ts
import { TREE, FINAL_STARS, starPrice } from '../../src/config/skillTree';
import { rentAmount } from '../../src/core/systems/rent';
import { ITEMS, WEALTH, roundGold, type ItemId } from '../../src/config/economy';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

// every star's base price in line order
const lines = new Map<string, number[]>();
for (const n of TREE) {
  if (n.id === 'root') continue;
  const arr = lines.get(n.dir) ?? [];
  arr.push(starPrice(arr.length + 1, n.major, FINAL_STARS.has(n.id)));
  lines.set(n.dir, arr);
}
const all = [...lines.values()].flat();
const total = all.reduce((a, b) => a + b, 0);
console.log(`tree: ${all.length} stars, ${fmt(total)}G at today's prices`);

/** Greedy: always the cheapest next star of any line; price = max(base, p × gold). Starts owning `own` cheapest. */
function buyStars(gold: number, p: number | ((owned: number) => number), own: number) {
  const idx = new Map<string, number>([...lines.keys()].map((k) => [k, 0]));
  const next = () => {
    let best: string | null = null;
    for (const [k, arr] of lines) {
      const i = idx.get(k)!;
      if (i < arr.length && (best === null || arr[i] < lines.get(best)![idx.get(best)!])) best = k;
    }
    return best;
  };
  for (let o = 0; o < own; o++) {
    const k = next();
    if (!k) break;
    idx.set(k, idx.get(k)! + 1);
  }
  let bought = 0, baseValue = 0, spent = 0;
  for (;;) {
    const k = next();
    if (!k) break;
    const base = lines.get(k)![idx.get(k)!];
    const share = typeof p === 'number' ? p : p(own + bought);
    const price = Math.max(base, roundGold(share * gold));
    if (price > gold) break;
    gold -= price; spent += price; baseValue += base; bought++;
    idx.set(k, idx.get(k)! + 1);
  }
  return { bought, baseValue, spent, left: gold };
}

console.log('\n── stars: one sale\'s gold spent on stars (already owning the 60 cheapest)');
console.log('gold | p | stars bought | base value bought | gold left');
for (const g of [37_500, 112_500, 375_000, 1_125_000]) {
  for (const p of [0, 0.02, 0.03, 0.05, 0.1]) {
    const r = buyStars(g, p, 60);
    console.log(`${fmt(g)} | ${p * 100}% | ${r.bought} | ${fmt(r.baseValue)} | ${fmt(r.left)}`);
  }
}

// the game's rule: the share rises with every star owned
const rising = (owned: number) => WEALTH.starShare + WEALTH.starStep * owned;
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
console.log(`\n── stars with the game's rule (${pct(WEALTH.starShare)} + ${WEALTH.starStep * 100}%p per star owned)`);
console.log('gold | owned before (share) | stars bought (share after) | gold left');
for (const own of [40, 80, 150])
  for (const g of [112_500, 375_000, 1_125_000]) {
    const r = buyStars(g, rising, own);
    console.log(`${fmt(g)} | ${own} (${pct(rising(own))}) | ${r.bought} (${pct(rising(own + r.bought))}) | ${fmt(r.left)}`);
  }

console.log("\n── Morr's goods by purse");
for (const g of [20_000, 40_000, 112_500, 375_000, 1_125_000])
  console.log(
    `${fmt(g)}: ` +
      Object.entries(WEALTH.itemShare)
        .map(([k, p]) => `${k} ${fmt(Math.max(ITEMS[k as ItemId].price, roundGold(g * (p ?? 0))))}`)
        .join(', '),
  );

// rent visits from DAY 26 (first visit DAY 6, every 5 days)
const visits = [26, 31, 36, 41, 46, 51, 56];
console.log('\nday | base rent');
for (const d of visits) console.log(`${d} | ${fmt(rentAmount(d))}`);

/** Tax on a visit: base rent + q × gold above (ex × base rent). */
const tax = (day: number, gold: number, q: number, ex: number) =>
  rentAmount(day) + Math.max(0, Math.round(q * (gold - ex * rentAmount(day))));

console.log('\n── an ordinary purse at the DAY 31 visit (base 12,880): what the king takes');
for (const ex of [0, 3]) {
  for (const gold of [20_000, 40_000, 80_000]) {
    const row = [0.1, 0.2, 0.3].map((q) => `${q * 100}% → ${fmt(tax(31, gold, q, ex))}`).join(' | ');
    console.log(`exempt ${ex}× rent, gold ${fmt(gold)}: ${row}`);
  }
}

console.log('\n── a windfall sold on DAY 26 (after the visit), then nothing earned or spent: visits survived');
for (const g of [112_500, 375_000, 1_125_000]) {
  for (const [q, ex] of [[0, 0], [0.1, 3], [0.2, 3], [0.3, 3], [0.3, 0]] as const) {
    let gold = g, n = 0, wealth = 0;
    for (const d of visits.slice(1)) {
      const t = tax(d, gold, q, ex);
      if (t > gold) break;
      wealth += t - rentAmount(d);
      gold -= t; n++;
    }
    console.log(`${fmt(g)} q=${q * 100}% ex=${ex}× : ${n} visits paid (to DAY ${visits[n]}), wealth part taken ${fmt(wealth)}`);
  }
}
