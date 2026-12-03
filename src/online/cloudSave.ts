// The saved game in the server's database (user 2026-12-03: "서버 db에 저장").
// The game still plays and saves in the browser at once; a signed-in player's save (the run and the
// records, exactly as the browser stores them) is also sent to the server a moment after every change, and
// the server's copy is loaded on start when another device saved it later. Offline or with the server
// asleep the game plays on from the browser's copy and sends it once the server answers.
//
// Which copy wins: the server counts saves (`rev`). This browser remembers the rev its copy came from.
// The server's copy is loaded when its rev differs (another device saved since); this browser's copy is
// sent when the revs match and it has changed. A save from an older copy is refused by the server, and
// this game then loads the newer one (the browser's copy is kept aside under KEYS.beforeCloud).
import { KEYS, type StorageLike } from '../core/save/save';
import { account, pullSave, pushSave, type CloudSave } from './account';

const META = 'ftn.cloud';
const BEFORE = 'ftn.run.beforeCloud';
const SYNCED = new Set<string>([KEYS.run, KEYS.records]);
const PUSH_AFTER_MS = 2500;

interface Meta {
  uid: string;
  rev: number;
  dirty: boolean;
}

function readMeta(local: StorageLike): Meta | null {
  try {
    const m = JSON.parse(local.getItem(META) || 'null');
    return m && typeof m.uid === 'string' ? { uid: m.uid, rev: Number(m.rev) || 0, dirty: !!m.dirty } : null;
  } catch {
    return null;
  }
}

function writeMeta(local: StorageLike, m: Meta) {
  try {
    local.setItem(META, JSON.stringify(m));
  } catch {
    /* storage full or blocked */
  }
}

/**
 * Put the server's copy into the browser. Returns true when it differed from what the browser had (the
 * running game then needs a reload to show it).
 */
function adopt(local: StorageLike, uid: string, s: CloudSave): boolean {
  const run = local.getItem(KEYS.run);
  const same = run === s.run && local.getItem(KEYS.records) === s.records;
  if (!same) {
    if (run) local.setItem(BEFORE, run);
    if (s.run) {
      local.setItem(KEYS.run, s.run);
      local.setItem(KEYS.runBackup, s.run);
    } else {
      local.removeItem(KEYS.run);
      local.removeItem(KEYS.runBackup);
    }
    local.setItem(KEYS.records, s.records);
  }
  writeMeta(local, { uid, rev: s.rev, dirty: false });
  return !same;
}

export interface CloudSync {
  /** The storage the game core saves into: the browser's, noting every change to send. */
  storage: StorageLike;
  /** Before the game core loads: bring in the server's copy if it is newer (waits at most `waitMs`). */
  pullFirst(waitMs: number): Promise<void>;
}

/**
 * `enabled` false (test slots) gives the browser storage untouched. Otherwise every write to the run or the
 * records marks the save changed and sends it shortly after.
 */
export function cloudSync(local: StorageLike, enabled: boolean): CloudSync {
  if (!enabled) return { storage: local, pullFirst: async () => undefined };

  /** Sending waits until the first look at the server's copy (so an older copy never overwrites it). */
  let ready = false;
  let timer = 0;
  let sending = false;
  let again = false;

  const uid = () => account.user?.uid ?? null;
  /** The server could not be asked: play on, send when it answers. */
  const offline = () => {
    ready = true;
    if (readMeta(local)?.dirty) schedule();
  };

  const reloadWith = (s: CloudSave) => {
    const id = uid();
    if (id && adopt(local, id, s)) location.reload();
  };

  const send = async (keepalive = false) => {
    const id = uid();
    if (!ready || !id) return;
    let m = readMeta(local);
    if (!m || m.uid !== id) m = { uid: id, rev: 0, dirty: true };
    if (!m.dirty) return;
    const records = local.getItem(KEYS.records);
    if (!records) return;
    if (keepalive) {
      void pushSave(m.rev, local.getItem(KEYS.run), records, true);
      return;
    }
    if (sending) {
      again = true;
      return;
    }
    sending = true;
    // what is sent; a change made while it is on its way is sent after
    const run = local.getItem(KEYS.run);
    try {
      const r = await pushSave(m.rev, run, records);
      if (r.conflict && r.save) return reloadWith(r.save);
      if (r.conflict) {
        // the server lost its copy (or never had one under this rev): start over from this browser's
        writeMeta(local, { uid: id, rev: 0, dirty: true });
        again = true;
        return;
      }
      if (typeof r.rev === 'number') {
        const changed = local.getItem(KEYS.run) !== run || local.getItem(KEYS.records) !== records;
        writeMeta(local, { uid: id, rev: r.rev, dirty: changed });
        if (changed) again = true;
      }
    } catch {
      // offline or asleep: try again in a while
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void send(), 15_000);
    } finally {
      sending = false;
      if (again) {
        again = false;
        schedule();
      }
    }
  };

  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void send(), PUSH_AFTER_MS);
  };

  const markDirty = () => {
    const id = uid();
    if (!id) return;
    const m = readMeta(local);
    writeMeta(local, m && m.uid === id ? { ...m, dirty: true } : { uid: id, rev: 0, dirty: true });
    schedule();
  };

  const storage: StorageLike = {
    getItem: (k) => local.getItem(k),
    setItem: (k, v) => {
      local.setItem(k, v);
      if (SYNCED.has(k)) markDirty();
    },
    removeItem: (k) => {
      local.removeItem(k);
      if (SYNCED.has(k)) markDirty();
    },
  };

  /** Compare with the server's copy. `beforeGame`: the game has not loaded yet, so no reload is needed. */
  const check = async (beforeGame: boolean, waitMs?: number): Promise<'done' | 'late'> => {
    const id = uid();
    if (!id) {
      ready = true;
      return 'done';
    }
    const p = pullSave();
    const r = waitMs === undefined ? await p : await Promise.race([p, new Promise<'late'>((ok) => window.setTimeout(() => ok('late'), waitMs))]);
    if (r === 'late') {
      // the server is waking up: the game starts from the browser's copy, and the answer is used when it comes
      void p.then((s) => settle(s, false)).catch(offline);
      return 'late';
    }
    settle(r, beforeGame);
    return 'done';
  };

  const settle = (s: CloudSave | null, beforeGame: boolean) => {
    const id = uid();
    ready = true;
    if (!id) return;
    const m = readMeta(local);
    const mine = m && m.uid === id ? m : null;
    if (s && (!mine || s.rev !== mine.rev)) {
      // another device (or this account on another browser) saved since: its copy wins
      if (beforeGame) adopt(local, id, s);
      else reloadWith(s);
      return;
    }
    if (!s || mine?.dirty) markDirty();
  };

  // signing in (or switching accounts) looks at that account's copy; the page is running by then
  let lastUid = uid();
  account.onChange(() => {
    const id = uid();
    if (id === lastUid) return;
    lastUid = id;
    if (id) void check(false).catch(offline);
  });
  // leaving the page sends what is left
  window.addEventListener('pagehide', () => void send(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void send();
  });

  return {
    storage,
    pullFirst: async (waitMs) => {
      try {
        await check(true, waitMs);
      } catch {
        offline();
      }
    },
  };
}
