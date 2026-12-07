// 왕 처치 밸런스 표 (2026-12-07, docs/FINAL_DIRECTION.md §7): 세금 방문마다 낸 세금 누계,
// 그 누계로 살찐 왕 배율(8·9 지역), 지금 쓰러뜨리면 받는 금고, 그리고 최종 기록 날.
//
//   npx tsx tools/sim/throne-sim.ts
import { RENT } from '../../src/config/economy';
import { THRONE } from '../../src/config/throne';
import { rentAmount } from '../../src/core/systems/rent';

let paid = 0;
console.log('| DAY | 세금 | 낸 세금 누계 | 살찐 왕 | 금고 (지금 처치 시) | 최종 기록 날 |');
console.log('|---:|---:|---:|---:|---:|---:|');
for (let d = 1 + RENT.firstAfter; d <= THRONE.endDay; d += RENT.minGap) {
  const tax = rentAmount(d);
  paid += tax;
  const fat = Math.min(THRONE.fatMax, 1 + paid / THRONE.fatPer);
  const end = Math.max(THRONE.endDay, d + THRONE.minDaysAfter);
  console.log(`| ${d} | ${tax.toLocaleString()} | ${paid.toLocaleString()} | ×${fat.toFixed(2)} | ${Math.round(paid * THRONE.treasuryShare).toLocaleString()} | ${end} |`);
}
