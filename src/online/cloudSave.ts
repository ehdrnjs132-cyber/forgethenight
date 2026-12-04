// The saved game in the server's database (2026-12-04, user: "핸드폰에서 같은 아이디로 하다가 피시로 같은 아이디로
// 들어가면 저장되었던 게 없어져 있어"). The game still plays and saves in the browser at once; a signed-in player's
// save (the run and the records, exactly as the browser stores them) is also sent to the server a moment
// after every change, and the server's copy is brought in on another device.
//
// Which copy wins. The server counts saves (`rev`); this browser remembers the rev its copy came from and
// whether it changed since (`dirty`).
//  - same rev: nobody else saved since → this browser's copy goes up;
//  - another rev and this browser did not change since → the other device's copy comes in;
//  - otherwise (both changed, or this browser has never synced) → when both copies hold real progress and
//    differ, the player picks one (DAY, gold, best sword, play time shown); a fresh run never beats one with
//    progress. The copy not picked is kept in this browser (KEYS.replaced).
// The records (도감, cutscenes seen, gifts taken…) of both copies are merged, never lost.
//
// The first try of 2026-12-03 (rolled back) let the first device to sync overwrite the others and kept their
// run under `ftn.run.beforeCloud`; such a run is offered once more in the same choice.
import { KEYS, openEnvelope, sealEnvelope, type StorageLike } from '../core/save/save';
import type { GameState, Records } from '../core/state/types';
import { account, pullSave, pushSave, type CloudSave } from './account';
import { onlineStyle, playTimeText } from './ui';

const META = 'ftn.cloud2';
const OLD_META = 'ftn.cloud';
const REPLACED = 'ftn.run.replaced';
const LEGACY = 'ftn.run.beforeCloud';
const LEGACY_DONE = 'ftn.run.beforeCloud.done';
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

/** What a stored run shows in the choice, or null when it cannot be read. */
interface RunInfo {
  day: number;
  gold: number;
  best: number;
  sec: number;
}

function runInfo(text: string | null): RunInfo | null {
  const env = openEnvelope<GameState>(text);
  if (!env) return null;
  const s = env.data;
  return { day: Number(s.day) || 1, gold: Number(s.gold) || 0, best: Number(s.stats?.bestLevel) || 0, sec: Math.round(Number(s.playSeconds) || 0) };
}

/** A run that has barely begun (what a new device makes on its first start). */
const isFresh = (i: RunInfo | null) => !i || (i.day <= 1 && i.sec < 180 && i.best <= 1);

/** Records of several copies together: counts take the highest, lists everything in any of them. */
export function mergeRecords(texts: (string | null | undefined)[]): string | null {
  const all = texts.map((t) => openEnvelope<Records>(t ?? null)?.data).filter((r): r is Records => !!r);
  if (!all.length) return null;
  const out: Record<string, unknown> = { ...all[0] };
  for (const r of all.slice(1)) {
    for (const [k, v] of Object.entries(r)) {
      const cur = out[k];
      if (typeof v === 'number') out[k] = typeof cur === 'number' ? Math.max(cur, v) : v;
      else if (Array.isArray(v)) out[k] = [...new Set([...(Array.isArray(cur) ? cur : []), ...v])];
      else if (cur === undefined) out[k] = v;
    }
  }
  return sealEnvelope(out, 1);
}

interface Candidate {
  run: string | null;
  info: RunInfo | null;
  label: string;
}

/** The player picks the run to go on with (resolves with its index). */
function askWhich(cands: Candidate[]): Promise<number> {
  return new Promise((resolve) => {
    // the login card's look (online/ui.ts)
    onlineStyle();
    const back = document.createElement('div');
    back.className = 'ol-back';
    back.style.zIndex = '40';
    back.style.background = 'rgba(4,3,6,.94)';
    const line = (c: Candidate) =>
      c.info ? `DAY ${c.info.day} · ${c.info.gold.toLocaleString()}G · 최고 +${c.info.best} · 플레이 ${playTimeText(c.info.sec)}` : '새 게임';
    back.innerHTML = `<div class="ol-card">
      <div class="ol-title">어느 저장으로 할까요?</div>
      <div class="ol-sub">이 계정에 진행이 다른 저장이 있어요. 이어서 할 저장을 고르세요.<br>고르지 않은 저장은 이 기기에 따로 보관됩니다.</div>
      <div class="ol-rack">${cands
        .map(
          (c, i) => `<button class="ol-btn ${i ? 'ghost' : ''} ol-wide" data-i="${i}" style="max-width:none;text-align:left;line-height:1.5">
          <b>${c.label}</b><br><span style="font-weight:600">${line(c)}</span></button>`,
        )
        .join('')}</div>
    </div>`;
    document.body.append(back);
    back.addEventListener('keydown', (e) => e.stopPropagation());
    back.querySelectorAll<HTMLButtonElement>('button[data-i]').forEach((b) =>
      b.addEventListener('click', () => {
        back.remove();
        resolve(Number(b.dataset.i));
      }),
    );
  });
}

export interface CloudSync {
  /** The storage the game core saves into: the browser's, noting every change to send. */
  storage: StorageLike;
  /** Before the game core loads: settle with the server's copy (waits for the server at most `waitMs`). */
  pullFirst(waitMs: number): Promise<void>;
}

/** `enabled` false (test slots) gives the browser storage untouched. */
export function cloudSync(local: StorageLike, enabled: boolean): CloudSync {
  if (!enabled) return { storage: local, pullFirst: async () => undefined };
  local.removeItem(OLD_META); // the rolled-back first try's bookkeeping

  /** Sending waits for the first look at the server's copy (so an older copy never overwrites it). */
  let ready = false;
  /** A choice or a check is in progress. */
  let settling = false;
  let timer = 0;
  let sending = false;
  let again = false;

  const uid = () => account.user?.uid ?? null;

  const schedule = (ms = PUSH_AFTER_MS) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void send(), ms);
  };

  const markDirty = () => {
    const id = uid();
    if (!id) return;
    const m = readMeta(local);
    writeMeta(local, m && m.uid === id ? { ...m, dirty: true } : { uid: id, rev: 0, dirty: true });
    schedule();
  };

  /** The server could not be asked: play on, send when it answers. */
  const offline = () => {
    ready = true;
    settling = false;
    if (readMeta(local)?.dirty) schedule(15_000);
  };

  /**
   * Settle this browser with the server's copy `s`. Returns true when the browser's save changed (a running
   * game then reloads to show it).
   */
  const settle = async (s: CloudSave | null): Promise<boolean> => {
    const id = uid();
    if (!id) return false;
    const m = readMeta(local);
    const mine = m && m.uid === id ? m : null;
    const localRun = local.getItem(KEYS.run);
    const legacy = local.getItem(LEGACY);

    let base: 'local' | 'server' | 'ask';
    if (!s) base = 'local';
    else if (mine && s.rev === mine.rev) base = 'local';
    else if (mine && !mine.dirty) base = 'server';
    else base = 'ask';

    // the runs in play: the authoritative one, or both when unknown; plus a run the first try set aside
    const cands: Candidate[] = [];
    const add = (run: string | null, label: string) => {
      if (cands.some((c) => c.run === run)) return;
      cands.push({ run, info: runInfo(run), label });
    };
    if (base !== 'server') add(localRun, '이 기기의 저장');
    if (base !== 'local' && s) add(s.run, '다른 기기의 저장 (서버)');
    if (legacy && runInfo(legacy)) add(legacy, '이 기기의 예전 저장');

    let pick: Candidate;
    // the most played first (the highlighted button)
    const real = cands.filter((c) => !isFresh(c.info)).sort((a, b) => (b.info?.sec ?? 0) - (a.info?.sec ?? 0));
    if (base !== 'ask' && cands.length === 1) pick = cands[0];
    else if (real.length > 1) pick = real[await askWhich(real)];
    else if (real.length === 1) pick = real[0];
    // nothing but fresh runs: the authoritative one, else the server's (a new device's own is the newer)
    else pick = base === 'local' ? cands[0] : (cands.find((c) => s && c.run === s.run) ?? cands[0]);

    if (legacy) {
      local.setItem(LEGACY_DONE, legacy);
      local.removeItem(LEGACY);
    }

    const records = mergeRecords([local.getItem(KEYS.records), s?.records]) ?? local.getItem(KEYS.records);
    const runChanged = pick.run !== localRun;
    const recChanged = !!records && records !== local.getItem(KEYS.records);
    if (runChanged) {
      if (localRun) local.setItem(REPLACED, localRun);
      if (pick.run) {
        local.setItem(KEYS.run, pick.run);
        local.setItem(KEYS.runBackup, pick.run);
      } else {
        local.removeItem(KEYS.run);
        local.removeItem(KEYS.runBackup);
      }
    }
    if (recChanged) local.setItem(KEYS.records, records!);
    // matches the server's copy exactly → nothing to send
    const same = !!s && s.run === pick.run && s.records === records;
    writeMeta(local, { uid: id, rev: s?.rev ?? 0, dirty: !same || (base === 'local' && !!mine?.dirty) });
    return runChanged || recChanged;
  };

  const send = async (keepalive = false) => {
    const id = uid();
    if (!ready || settling || !id) return;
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
    const run = local.getItem(KEYS.run);
    try {
      const r = await pushSave(m.rev, run, records);
      if (r.conflict) {
        // another device saved since this browser's copy: settle again (may ask), reload if it changed
        settling = true;
        const changed = await settle(r.save ?? null);
        settling = false;
        if (changed) location.reload();
        else again = true;
        return;
      }
      if (typeof r.rev === 'number') {
        const changed = local.getItem(KEYS.run) !== run || local.getItem(KEYS.records) !== records;
        writeMeta(local, { uid: id, rev: r.rev, dirty: changed });
        if (changed) again = true;
      }
    } catch {
      schedule(15_000); // offline or asleep
    } finally {
      sending = false;
      if (again) {
        again = false;
        schedule();
      }
    }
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

  /** Look at the server's copy. `running`: the game is loaded, so a changed save means a reload. */
  const check = async (running: boolean, waitMs?: number) => {
    if (!uid()) {
      ready = true;
      return;
    }
    settling = true;
    const p = pullSave();
    const r = waitMs === undefined ? await p : await Promise.race([p, new Promise<'late'>((ok) => window.setTimeout(() => ok('late'), waitMs))]);
    if (r === 'late') {
      // the server is waking up: the game starts from this browser's copy and settles when it answers
      void p
        .then(async (s) => {
          const changed = await settle(s);
          settling = false;
          ready = true;
          if (changed) location.reload();
          else schedule();
        })
        .catch(offline);
      return;
    }
    const changed = await settle(r);
    settling = false;
    ready = true;
    if (changed && running) location.reload();
    else schedule();
  };

  // signing in (or switching accounts) settles with that account's copy; the game is running by then
  let lastUid = uid();
  account.onChange(() => {
    const id = uid();
    if (id === lastUid) return;
    lastUid = id;
    if (id) void check(true).catch(offline);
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
        await check(false, waitMs);
      } catch {
        offline();
      }
    },
  };
}
