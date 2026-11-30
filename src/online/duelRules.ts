// Duel damage (2026-11-30 rebalance). Must match server/duel.js DUEL.damage / levelEdge.

/** How much a weapon-level gap changes a hit: +3.5% per level ahead (at most ×2.6), the same factor divides when behind. */
export function levelEdge(gap: number): number {
  const k = Math.min(2.6, 1 + 0.035 * Math.abs(gap));
  return gap >= 0 ? k : 1 / k;
}

/** One hit's damage: 10 × the move (punch 0.35 · combo 1–1.5 · throw 1.6, clamped 0.3–2) × the level edge. */
export function duelDamage(attLv: number, defLv: number, mul: number): number {
  return Math.max(1, Math.round(10 * Math.max(0.3, Math.min(2, mul)) * levelEdge(attLv - defLv)));
}

/** Plain hits (×1) needed to take the duel's 120 HP. */
export function hitsToWin(attLv: number, defLv: number): number {
  return Math.ceil(120 / duelDamage(attLv, defLv, 1));
}
