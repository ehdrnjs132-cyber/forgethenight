// A line that splits: each branch goes on at its own price (user 2026-12-03: "방향이 나뉘면 그 방향대로 각자 가는
// 거야, 가격 올라가는 거 없이").
import { describe, expect, it } from 'vitest';
import { TREE, TREE_BY_ID } from '../src/config/skillTree';
import { buyNode, nodeBaseCost, nodeCost } from '../src/core/systems/skillTree';
import type { GameState } from '../src/core/state/types';
import { withNodes } from './helpers';

/** The path from the anvil to `id`, root excluded. */
function chain(id: string): string[] {
  const out: string[] = [];
  let at: string | null = id;
  while (at && at !== 'root') {
    out.unshift(at);
    at = TREE_BY_ID[at].from;
  }
  return out;
}

// the first split of the 확률 line: od3 → hardenn | od5n
const [A, B] = ['hardenn', 'od5n'];

describe('split lines', () => {
  it('the two branches start from the same price', () => {
    expect(TREE_BY_ID[A].from).toBe(TREE_BY_ID[B].from);
    const s = { ...withNodes(chain(TREE_BY_ID[A].from!)), day: 10, gold: 1e9 } as GameState;
    expect(nodeBaseCost(s, A)).toBe(nodeBaseCost(s, B));
  });

  it('learning one branch does not make the other dearer', () => {
    const s = { ...withNodes(chain(TREE_BY_ID[A].from!)), day: 10, gold: 1e9 } as GameState;
    const before = nodeCost(s, B);
    const r = buyNode(s, A);
    if (!r.ok) throw new Error(r.reason);
    expect(nodeCost(r.state, B)).toBe(before);
    // further down the bought branch it does get dearer
    const next = TREE.find((n) => n.from === A && n.dir === TREE_BY_ID[A].dir);
    if (next) expect(nodeBaseCost(r.state, next.id)).toBeGreaterThan(nodeBaseCost(s, A));
  });

  it('with a rich purse (DAY 25+), the price set on one branch does not carry to the other', () => {
    const s = { ...withNodes(chain(TREE_BY_ID[A].from!)), day: 30, gold: 5_000_000 } as GameState;
    const before = nodeCost(s, B);
    const r = buyNode(s, A);
    if (!r.ok) throw new Error(r.reason);
    // same purse again: the other branch costs what it did (only the 'stars owned' share moved a little)
    const again = { ...r.state, gold: 5_000_000 };
    expect(nodeCost(again, B)).toBeLessThan(before * 1.1);
  });
});

describe('star prices never fall as you learn the same day (2026-12-03)', () => {
  it('several stars in a row: each small star costs more than the small one before', () => {
    let s = { ...withNodes([]), day: 40, gold: 50_000_000 } as GameState;
    const path = ['od1n', 'od1m', 'od1', 'od2n', 'od2m', 'od2'];
    let last = 0;
    for (const id of path) {
      const r = buyNode(s, id);
      if (!r.ok) throw new Error(r.reason);
      if (!TREE_BY_ID[id].major) {
        expect(r.cost).toBeGreaterThan(last);
        last = r.cost;
      }
      s = r.state;
    }
  });
});
