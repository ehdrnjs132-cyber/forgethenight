// Sale vs. cost balance by level (user 2026-12-01: "무기 +30 넘겨 팔면 돈이 기하급수적으로 많아져서 너무 쉬워져").
//   npx tsx tools/sim/sell-balance.ts
import { ENHANCE_TABLE } from '../../src/config/enhancement';
import { ITEMS, RENT, SALE_AWAKEN, SALE_MULTIPLIER, ENHANCE_COST_RATE } from '../../src/config/economy';
import { salePrice } from '../../src/core/systems/economy';
import { levelAfter, rollOutcome } from '../../src/core/systems/enhancement';
import { TREE } from '../../src/config/skillTree';
import { starPrice } from '../../src/config/skillTree';

const sell = (l: number) => (l <= 0 ? 0 : salePrice(l) * SALE_MULTIPLIER * (l >= SALE_AWAKEN.level ? SALE_AWAKEN.mul : 1));
const cost = (l: number) => Math.max(1, Math.round(salePrice(l) * ENHANCE_COST_RATE));
const rent = (day: number) => Math.round((RENT.base * RENT.growth ** (day - 1)) / 10) * 10;
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

console.log('level | great/succ/keep/down/destroy | sale | cost/strike | sale/cost');
for (const l of [5, 10, 15, 20, 25, 28, 30, 32, 35, 38, 40, 45, 50]) {
  const r = ENHANCE_TABLE[l];
  console.log(`+${l} | ${r.great}/${r.success}/${r.keep}/${r.down}/${r.destroy} | ${fmt(sell(l))} | ${fmt(cost(l))} | ${(sell(l) / cost(l)).toFixed(0)}`);
}

// Monte Carlo: one fresh weapon pushed to a target and sold (no items, no skills); gold spent counted
let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
console.log('\ntarget | reach% | strikes (avg) | spent (avg) | net per weapon | net per strike');
for (const t of [10, 15, 20, 25, 30, 35, 40]) {
  const N = 40000;
  let net = 0, strikes = 0, reached = 0;
  for (let i = 0; i < N; i++) {
    let l = 0, s = 0, spent = 0;
    while (l < t) {
      spent += cost(l); s++;
      const o = rollOutcome(ENHANCE_TABLE[l], rnd());
      const next = levelAfter(l, o);
      if (next === null) { l = -1; break; }
      l = next;
    }
    strikes += s;
    if (l >= t) { reached++; net += sell(l) - spent; } else net -= spent;
  }
  console.log(`+${t} | ${((reached / N) * 100).toFixed(1)}% | ${(strikes / N).toFixed(1)} | — | ${fmt(net / N)} | ${fmt(net / strikes)}`);
}

console.log('\nday | rent');
for (const d of [6, 11, 16, 21, 26, 31, 36, 41, 46, 51, 61]) console.log(`${d} | ${fmt(rent(d))}`);

let tree = 0;
const perLine = new Map<string, number>();
for (const n of TREE) {
  if (n.id === 'root') continue;
  const line = (n as { dir?: string }).dir ?? 'x';
  const k = (perLine.get(line) ?? 0) + 1;
  perLine.set(line, k);
  tree += starPrice(k, !!(n as { major?: boolean }).major);
}
console.log(`\nskill tree: ${TREE.length - 1} stars, roughly ${fmt(tree)}G for all (line-order estimate)`);
console.log('items:', Object.entries(ITEMS).map(([k, v]) => `${k} ${fmt(v.price)}`).join(', '));
