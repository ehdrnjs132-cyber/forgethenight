// The four-direction skill tree (config/skillTree.ts): owned nodes, what they add up to, and buying.
// Pure functions over GameState.
import { FINAL_STARS, TREE, TREE_BY_ID, baseEffects, starPrice, type TreeEffects, type TreeNode } from '../../config/skillTree';
import type { GameState } from '../state/types';
import { applyPerks } from '../../config/rentPerks';
import { consume, itemCount } from './economy';
import { daily, withDaily } from './forgeSkills';
import { godHammerCap } from './godHammer';
import { WEALTH, roundGold } from '../../config/economy';
import { heroOf, statEffect } from '../../config/heroes';

export function ownsNode(state: GameState, id: string): boolean {
  return id === 'root' || (state.treeNodes ?? []).includes(id);
}

/** Stars owned in one line (확률 · 속도 · 체력 · 골드 · 보험). */
export function ownedInLine(state: GameState, dir: TreeNode['dir']): number {
  return (state.treeNodes ?? []).filter((id) => TREE_BY_ID[id]?.dir === dir).length;
}

/**
 * The stars of its own line that `id` grows from (its parent, the parent's parent, … back to the anvil).
 * Where a line splits in two, each branch is its own path from there (user 2026-12-03: "방향이 나뉘면 그 방향대로
 * 각자 가는 거야, 가격 올라가는 거 없이"): stars on the other branch are not on it.
 */
function pathOf(id: string): TreeNode[] {
  const n = TREE_BY_ID[id];
  const out: TreeNode[] = [];
  let at = n?.from ? TREE_BY_ID[n.from] : undefined;
  while (at && at.id !== 'root') {
    if (at.dir === n!.dir) out.push(at);
    at = at.from ? TREE_BY_ID[at.from] : undefined;
  }
  return out;
}

/**
 * What star `id` costs right now: the price of the next star along its own path (user 2026-11-27: each line
 * gets dearer only as that line is learned; 2026-12-03: and a branch only as that branch is learned).
 */
export function nodeCost(state: GameState, id: string): number {
  // (the ×1.5 floor of the last price on the path is gone, 2026-12-03: it outgrew the purse — a 33B star on 23B)
  // fixed prices only since 2026-12-03 (no share of the purse; config/skillTree.ts STAR_PRICE)
  return nodeBaseCost(state, id);
}

/**
 * Once the purse has set a star's price on a path, that path never gets cheaper: its next star costs at least
 * ×1.5 the last one paid on it (WEALTH.lineStep), whatever the gold is now. Other lines and the other branch
 * of a split are not affected. The price is remembered per star (treeLinePaid[star id]).
 */
export function lineFloor(state: GameState, id: string): number {
  const paid = state.treeLinePaid ?? {};
  const last = pathOf(id).find((p) => paid[p.id] !== undefined); // nearest first
  const v = last ? paid[last.id] : undefined;
  return v ? roundGold(v * WEALTH.lineStep) : 0;
}

/** The star's own price, before the purse is looked at (what 스킬 초기화 서적 gives back). */
export function nodeBaseCost(state: GameState, id: string): number {
  const n = TREE_BY_ID[id];
  if (!n || id === 'root') return 0;
  const owned = pathOf(id).filter((p) => ownsNode(state, p.id)).length;
  return starPrice(owned + 1, n.major, FINAL_STARS.has(id));
}

/** DAY 25+: the share of the gold a star costs at least, rising with every star owned (config WEALTH). */
export function starWealthShare(state: GameState): number {
  return state.day < WEALTH.fromDay ? 0 : WEALTH.starShare + WEALTH.starStep * ownedCount(state);
}

/**
 * The purse's floor under any star's price right now (0 before DAY 25). Measured on the gold held before the day's
 * first star (or more, if the purse has grown since), so buying a star does not make the next one cheaper
 * (2026-12-03, user: "스킬을 배울수록 가격이 낮아지는데?"); the share still rises with every star owned.
 */
export function starWealthPrice(state: GameState): number {
  const share = starWealthShare(state);
  const base = Math.max(state.gold, daily(state).treeGold ?? 0);
  return share > 0 && base > 0 ? roundGold(base * share) : 0;
}

/** Owned nodes other than the anvil. */
export function ownedCount(state: GameState): number {
  return (state.treeNodes ?? []).length;
}

/** Everything the owned nodes give (in tree order, so a later node of a line overrides an earlier one). */
// (2026-11-26: prepaying rent and its speed/success bonus were removed at the user's request.)
export function treeEffects(state: GameState): TreeEffects {
  const e = baseEffects();
  for (const n of TREE) if (n.id !== 'root' && ownsNode(state, n.id)) n.apply(e);
  applyPerks(e, state.perks); // 왕의 하사품 add onto the same effects (2026-11-27)
  // the chosen character: her 체력 stat and her special ability (2026-12-03)
  if (state.hero) {
    const h = heroOf(state);
    e.staminaMax += statEffect('grit', h.stats.grit);
    h.special.apply(e);
  }
  return e;
}

/** Shown on the tree: owned nodes and the ones growing straight out of them. */
export function nodeVisible(state: GameState, node: TreeNode): boolean {
  return node.id === 'root' || ownsNode(state, node.id) || (node.from !== null && ownsNode(state, node.from));
}

// 'day': stars are learned only once the day's work is over, from the evening screen
// (user 2026-11-27: "스킬트리는 밤넘어갔을때만 찍을수있게"). In the forge the tree is view-only.
export type NodeBuyBlock = 'unknown' | 'owned' | 'locked' | 'gold' | 'night' | 'day';

export function checkBuyNode(state: GameState, id: string, atEvening = true): NodeBuyBlock | null {
  const n = TREE_BY_ID[id];
  if (!n || id === 'root') return 'unknown';
  if (ownsNode(state, id)) return 'owned';
  if (state.phase !== 'day') return 'night';
  if (!atEvening) return 'day';
  if (n.from && !ownsNode(state, n.from)) return 'locked';
  if (state.gold < nodeCost(state, id)) return 'gold';
  return null;
}

export function buyNode(prev: GameState, id: string, atEvening = true): { ok: true; state: GameState; cost: number } | { ok: false; reason: NodeBuyBlock } {
  const block = checkBuyNode(prev, id, atEvening);
  if (block) return { ok: false, reason: block };
  const cost = nodeCost(prev, id);
  // only the star's own price is kept for 스킬 초기화 서적: what the purse added is gone (else learning
  // stars before the king's visit and forgetting them after would dodge the 재산세)
  const refundable = nodeBaseCost(prev, id);
  // the star remembers a price the purse set (or that its own floor set), for the next star on its path
  const linePaid = cost > refundable ? { ...(prev.treeLinePaid ?? {}), [id]: cost } : prev.treeLinePaid;
  const next: GameState = { ...prev, gold: prev.gold - cost, treeNodes: [...(prev.treeNodes ?? []), id], treeSpent: treeSpent(prev) + refundable, ...(linePaid ? { treeLinePaid: linePaid } : {}) };
  // the purse the day's stars are priced on: the gold before the first one (kept if it has grown since)
  const base = Math.max(prev.gold, daily(prev).treeGold ?? 0);
  return { ok: true, state: withDaily(next, { treeGold: base }), cost };
}

/**
 * Gold paid for the owned stars. Saves from before 2026-11-27 did not keep it: then each line's stars are
 * priced in tree order at today's per-line prices (stars given free by the migration count too).
 */
export function treeSpent(state: GameState): number {
  if (state.treeSpent !== undefined) return state.treeSpent;
  const owned = new Set(state.treeNodes ?? []);
  const perLine = new Map<string, number>();
  let sum = 0;
  for (const n of TREE) {
    if (n.id === 'root' || !owned.has(n.id)) continue;
    const k = (perLine.get(n.dir) ?? 0) + 1;
    perLine.set(n.dir, k);
    sum += starPrice(k, n.major, FINAL_STARS.has(n.id));
  }
  return sum;
}

export type TreeResetBlock = 'no-book' | 'nothing' | 'night' | 'day';

/**
 * 스킬 초기화 서적 (user 2026-11-27: "Refund tree gold"): every star is forgotten and all the gold paid for
 * them comes back; one book is used. Like learning, only after sunset (`atEvening`).
 */
export function resetTree(prev: GameState, atEvening = true): { ok: true; state: GameState; refunded: number } | { ok: false; reason: TreeResetBlock } {
  if (prev.phase !== 'day') return { ok: false, reason: 'night' };
  if (!atEvening) return { ok: false, reason: 'day' };
  if (itemCount(prev, 'resetBook') <= 0) return { ok: false, reason: 'no-book' };
  if (ownedCount(prev) === 0) return { ok: false, reason: 'nothing' };
  const refunded = treeSpent(prev);
  let state: GameState = consume({ ...prev, gold: prev.gold + refunded, treeNodes: [], treeSpent: 0, treeLinePaid: {}, splitArmed: false }, 'resetBook');
  // a 신의 망치 charge above the cap the tree gave goes (the charges themselves came from rent)
  const g = state.godHammer;
  if (g && g.charges > godHammerCap(state)) state = { ...state, godHammer: { ...g, charges: godHammerCap(state) } };
  return { ok: true, state, refunded };
}

/** Something on the tree can be bought right now (the forge's button pulses). */
export function anyNodeAffordable(state: GameState): boolean {
  return TREE.some((n) => nodeVisible(state, n) && checkBuyNode(state, n.id) === null);
}

/** Cheapest node not owned yet (for the day-1 hint). */
export function cheapestOpenNode(state: GameState): number {
  return Math.min(...TREE.filter((n) => n.id !== 'root' && nodeVisible(state, n) && !ownsNode(state, n.id)).map((n) => nodeCost(state, n.id)), Infinity);
}
