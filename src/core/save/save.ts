// SaveManager (§25). Versioned, checksummed saves with one rolling backup.
// The run and the permanent records are stored separately so a game over wipes only the run.
import { createRecords, createStats, STATE_VERSION } from '../state/initial';
import type { GameState, Records } from '../state/types';
import { INVENTORY_CAP, INVENTORY_START } from '../../config/weapons';
import { legacyRefund } from '../../config/forgeSkills';
import { LEGACY_TREE_COSTS, REMOVED_BIG, REMOVED_STARS, TREE_BY_ID, starPrice } from '../../config/skillTree';
import { sellPrice } from '../systems/economy';

/**
 * 2026-11-27: the rack shrank from 8 slots to 4. A save holding more keeps the equipped weapon and
 * the highest ones; the rest are sold at the usual price, so nothing is lost for nothing.
 */
export function fitRack(x: GameState): GameState {
  const cap = Math.min(INVENTORY_CAP, x.inventoryCap);
  if (x.weapons.length <= cap) return cap === x.inventoryCap ? x : { ...x, inventoryCap: cap };
  const keep = new Set(
    [...x.weapons]
      .sort((a, b) => Number(b.id === x.equippedId) - Number(a.id === x.equippedId) || b.level - a.level)
      .slice(0, cap)
      .map((w) => w.id),
  );
  const sold = x.weapons.filter((w) => !keep.has(w.id));
  const gold = sold.reduce((sum, w) => sum + sellPrice(x, w.level, w.golden, !!w.special), 0);
  return { ...x, inventoryCap: cap, weapons: x.weapons.filter((w) => keep.has(w.id)), gold: x.gold + gold };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const KEYS = {
  run: 'ftn.run',
  runBackup: 'ftn.run.bak',
  runCorrupt: 'ftn.run.corrupt',
  records: 'ftn.records',
} as const;

interface Envelope<T> {
  v: number;
  sum: string;
  data: T;
}

/** FNV-1a over the JSON text. Detects truncation and corruption, not tampering. */
export function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function wrap<T>(data: T, v: number): string {
  const body = JSON.stringify(data);
  return JSON.stringify({ v, sum: checksum(body), data } satisfies Envelope<T>);
}

function unwrap<T>(text: string | null): { data: T; v: number } | null {
  if (!text) return null;
  try {
    const env = JSON.parse(text) as Envelope<T>;
    if (typeof env !== 'object' || env === null || !('data' in env)) return null;
    if (checksum(JSON.stringify(env.data)) !== env.sum) return null;
    return { data: env.data, v: env.v };
  } catch {
    return null;
  }
}

/** For the server copy of the save (online/cloudSave.ts): read and write the stored envelope. */
export { wrap as sealEnvelope, unwrap as openEnvelope };

/** Upgrade older saves. Each version adds a step here. */
export function migrate(data: GameState, fromVersion: number): GameState | null {
  if (fromVersion > STATE_VERSION) return null;
  let s = data;
  if (fromVersion < 2) {
    // v2 (M3): run totals for the game over screen; snapshot is now typed.
    s = { ...s, version: 2, stats: { ...createStats(), ...s.stats }, nightSnapshot: null };
  }
  if (fromVersion < 3) {
    // v3 (M4): selling and the merchant. An old undo record has no index, so drop it.
    s = { ...s, version: 3, armed: {}, merchant: null, lastEnhance: null, stats: { ...createStats(), ...s.stats } };
    if (s.nightSnapshot) s.nightSnapshot = { ...s.nightSnapshot, version: 3, armed: {}, merchant: null, lastEnhance: null, stats: { ...createStats(), ...s.nightSnapshot.stats } };
  }
  // Defensive defaults: a field added by a later version must never load as undefined.
  if (typeof s.inventoryCap !== 'number') s = { ...s, inventoryCap: Math.min(INVENTORY_CAP, Math.max(INVENTORY_START, s.weapons.length)) };
  if (fromVersion < 4) {
    // v4: bought inventory slots. Older runs keep room for what they already hold.
    const cap = (x: GameState) => Math.min(INVENTORY_CAP, Math.max(INVENTORY_START, x.weapons.length));
    s = { ...s, version: 4, inventoryCap: cap(s), stats: { ...createStats(), ...s.stats } };
    if (s.nightSnapshot) s.nightSnapshot = { ...s.nightSnapshot, version: 4, inventoryCap: cap(s.nightSnapshot as GameState), stats: { ...createStats(), ...s.nightSnapshot.stats } };
  }
  // 2026-11-19: only swords exist now (they alone have a name and image per level). Spears and axes in
  // an older save become swords of the same element and level.
  // 2026-11-20: the five-skill chain became the four-direction tree. Gold spent on it comes back.
  const legacy = (x: GameState): GameState => {
    const refund = legacyRefund(x.forgeSkills);
    if (!x.forgeSkills) return x;
    const { forgeSkills: _old, ...rest } = x;
    void _old;
    return { ...rest, gold: x.gold + refund, treeNodes: x.treeNodes ?? [] } as GameState;
  };
  s = legacy(s);
  if (s.nightSnapshot) s = { ...s, nightSnapshot: legacy(s.nightSnapshot as GameState) as typeof s.nightSnapshot };
  // 2026-11-26: the four-direction tree became the star disc of small steps. Nodes of the old tree
  // are dropped and the gold paid for them comes back, so the player can rebuy on the new disc.
  const oldTree = (x: GameState): GameState => {
    const nodes = x.treeNodes ?? [];
    const gone = nodes.filter((id) => !TREE_BY_ID[id]);
    if (!gone.length) return x;
    const refund = gone.reduce((sum, id) => sum + (LEGACY_TREE_COSTS[id] ?? 0), 0);
    return { ...x, gold: x.gold + refund, treeNodes: nodes.filter((id) => TREE_BY_ID[id]) };
  };
  // 2026-12-03 (user: "보험 스킬과 골드 스킬을 없애야겠다"): the 골드 and 보험 lines left the disc. Their stars are
  // dropped and paid back at their own price (as 스킬 초기화 서적 would: the purse's share is not), counted
  // per line in the order they sit; the reset book's record shrinks by the same amount. Runs before oldTree,
  // which would otherwise drop them for nothing.
  const lines = (x: GameState): GameState => {
    const nodes = x.treeNodes ?? [];
    const gone = nodes.filter((id) => REMOVED_STARS.has(id));
    if (!gone.length) return x;
    const ofLine = (id: string) => (/^(gd|delivery|golden|bigDelivery|alchemy)/.test(id) ? 'gold' : 'insure');
    const nth: Record<string, number> = {};
    let refund = 0;
    for (const id of gone) {
      const line = ofLine(id);
      nth[line] = (nth[line] ?? 0) + 1;
      refund += starPrice(nth[line], REMOVED_BIG.has(id), false);
    }
    const spent = Math.max(0, (x.treeSpent ?? 0) - refund);
    return { ...x, gold: x.gold + refund, treeSpent: spent, treeNodes: nodes.filter((id) => !REMOVED_STARS.has(id)) };
  };
  s = lines(s);
  if (s.nightSnapshot) s = { ...s, nightSnapshot: lines(s.nightSnapshot as GameState) as typeof s.nightSnapshot };
  s = oldTree(s);
  if (s.nightSnapshot) s = { ...s, nightSnapshot: oldTree(s.nightSnapshot as GameState) as typeof s.nightSnapshot };
  // 2026-11-27: a star was added on every link of the disc. A save that owns both ends of a link gets the
  // new star in between for free, so everything it bought stays connected and keeps working.
  const bridges = (x: GameState): GameState => {
    const owned = new Set(x.treeNodes ?? []);
    const add = [...owned].map((id) => TREE_BY_ID[id]?.from).filter((f): f is string => !!f && f !== 'root' && !owned.has(f) && !!TREE_BY_ID[f]);
    return add.length ? { ...x, treeNodes: [...(x.treeNodes ?? []), ...add] } : x;
  };
  s = bridges(s);
  if (s.nightSnapshot) s = { ...s, nightSnapshot: bridges(s.nightSnapshot as GameState) as typeof s.nightSnapshot };
  const toSwords = (x: GameState): GameState =>
    x.weapons.some((w) => w.cls !== 'sword') ? { ...x, weapons: x.weapons.map((w) => (w.cls === 'sword' ? w : { ...w, cls: 'sword' })) } : x;
  s = toSwords(s);
  if (s.nightSnapshot) s = { ...s, nightSnapshot: toSwords(s.nightSnapshot as GameState) as typeof s.nightSnapshot };
  s = fitRack(s);
  if (s.nightSnapshot) s = { ...s, nightSnapshot: fitRack(s.nightSnapshot as GameState) as typeof s.nightSnapshot };
  return s;
}

export type LoadSource = 'saved' | 'backup' | 'none';

export interface LoadResult {
  state: GameState | null;
  source: LoadSource;
  /** True when the main save was unreadable (kept aside under KEYS.runCorrupt). */
  recovered: boolean;
}

export class SaveManager {
  constructor(private readonly storage: StorageLike) {}

  /** Persist the run. The previous good save becomes the backup first. */
  saveRun(state: GameState): void {
    const current = this.storage.getItem(KEYS.run);
    if (current && unwrap<GameState>(current)) this.storage.setItem(KEYS.runBackup, current);
    this.storage.setItem(KEYS.run, wrap(state, STATE_VERSION));
  }

  loadRun(): LoadResult {
    const raw = this.storage.getItem(KEYS.run);
    const main = unwrap<GameState>(raw);
    if (main) {
      const state = migrate(main.data, main.v);
      if (state) return { state, source: 'saved', recovered: false };
    }
    const recovered = raw !== null;
    if (recovered) this.storage.setItem(KEYS.runCorrupt, raw!);
    const bak = unwrap<GameState>(this.storage.getItem(KEYS.runBackup));
    if (bak) {
      const state = migrate(bak.data, bak.v);
      if (state) return { state, source: 'backup', recovered };
    }
    return { state: null, source: 'none', recovered };
  }

  /** Game over (§13): delete the current run only. Records are untouched. */
  clearRun(): void {
    this.storage.removeItem(KEYS.run);
    this.storage.removeItem(KEYS.runBackup);
  }

  saveRecords(records: Records): void {
    this.storage.setItem(KEYS.records, wrap(records, 1));
  }

  loadRecords(): Records {
    // merge with defaults so fields added later (e.g. `seen`) are never undefined
    return { ...createRecords(), ...(unwrap<Records>(this.storage.getItem(KEYS.records))?.data ?? {}) };
  }
}

/** In-memory storage for tests and for browsers that block localStorage. */
export class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
}

/**
 * localStorage, optionally under a separate save slot (`?slot=test` keeps test runs away from the real
 * save: every key gets a `slot:<name>:` prefix).
 */
export function browserStorage(slot: string | null = null): StorageLike {
  try {
    const probe = '__ftn_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    if (!slot) return window.localStorage;
    const ls = window.localStorage;
    const p = `slot:${slot}:`;
    return {
      getItem: (k) => ls.getItem(p + k),
      setItem: (k, v) => ls.setItem(p + k, v),
      removeItem: (k) => ls.removeItem(p + k),
    };
  } catch {
    return new MemoryStorage();
  }
}
