// Online account (guest nickname or Google) and the best-level ranking. Talks to server/index.js.
// Everything here is optional: if the server is asleep or unreachable the game plays on offline.

export interface User {
  uid: string;
  name: string;
  google: boolean;
  best: { level: number; weapon: string; day: number; at: number } | null;
  /** 「왕좌의 검」: this season's best run that slew the king (2026-12-07). */
  throne?: { level: number; killDay: number; weapon: string; at: number } | null;
}

export interface RankRow {
  rank: number;
  uid: string;
  name: string;
  google?: boolean;
  level: number;
  weapon: string;
  day: number;
  /** 「왕좌의 검」 board: the DAY the king fell */
  killDay?: number;
}

/**
 * Ranking season; must match SEASON in server/index.js. Season 2 started with the reset of 2026-11-19,
 * season 3 with the reset of 2026-11-26, season 4 with the reset of 2026-12-02: only enhancements made from
 * then on count (see seasonBest). Season 5 (2026-12-04) is shown to players as 시즌 2, and season 4's final
 * ranking as 시즌 1 (RANK_TABS).
 */
export const RANK_SEASON = 5;

/** The ranking popup's season buttons, newest first: the season number on the server and its name. */
export const RANK_TABS: readonly { season: number; label: string }[] = [
  { season: 5, label: '시즌 2' },
  { season: 4, label: '시즌 1' },
];
const SEASON_KEY = 'ftn.seasonBest';

/** This device's best of the current season (the lifetime best in records may be from an old season). */
export function seasonBest(): { level: number; weapon: string } {
  try {
    const v = JSON.parse(localStorage.getItem(SEASON_KEY) || 'null');
    if (v && v.season === RANK_SEASON) return { level: Number(v.level) || 0, weapon: String(v.weapon || '') };
  } catch {
    /* ignore */
  }
  return { level: 0, weapon: '' };
}

export function noteSeasonBest(level: number, weapon: string): void {
  if (level <= seasonBest().level) return;
  try {
    localStorage.setItem(SEASON_KEY, JSON.stringify({ season: RANK_SEASON, level, weapon }));
  } catch {
    /* ignore */
  }
}

const KEY = 'ftn.account';
const SKIP_KEY = 'ftn.account.skip';

/** API base: VITE_API_URL at build time, the local server in dev, else the Render service. */
export const API: string =
  (import.meta.env.VITE_API_URL as string | undefined) ??
  (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'http://127.0.0.1:8787' : 'https://forge-the-night-api.onrender.com');

interface Saved {
  uid: string;
  token: string;
  user: User;
}

function read(): Saved | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    return v && v.uid && v.token ? v : null;
  } catch {
    return null;
  }
}

function write(v: Saved | null) {
  try {
    if (v) localStorage.setItem(KEY, JSON.stringify(v));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: stays signed in for this page only */
  }
}

let saved = read();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

export const account = {
  get user(): User | null {
    return saved?.user ?? null;
  },
  onChange(fn: () => void) {
    listeners.add(fn);
  },
  offChange(fn: () => void) {
    listeners.delete(fn);
  },
  get skipped(): boolean {
    try {
      return localStorage.getItem(SKIP_KEY) === '1';
    } catch {
      return false;
    }
  },
  skip() {
    try {
      localStorage.setItem(SKIP_KEY, '1');
    } catch {
      /* ignore */
    }
  },
};

async function call<T>(path: string, body?: unknown, timeoutMs = 40_000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(`${API}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctrl.signal,
    });
    const data = await r.json();
    if (!r.ok || data.ok === false) throw Object.assign(new Error(data.error || `http ${r.status}`), { code: data.error });
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

const creds = () => (saved ? { uid: saved.uid, token: saved.token } : {});

/** A gift for this player (server/gifts.js). */
export interface Gift {
  id: string;
  godHammer?: number;
  /** Gold for the current run (2026-12-03). */
  gold?: number;
  note?: string;
}

/** Gifts waiting for the signed-in player (none when signed out or offline). */
export async function fetchGifts(): Promise<Gift[]> {
  if (!saved) return [];
  // caps: what this build can take, so the server never hands a gold gift to a game that would drop it
  const r = await call<{ gifts: Gift[] }>('/api/gifts', { ...creds(), caps: ['gold'] });
  return Array.isArray(r.gifts) ? r.gifts : [];
}

/** Tell the server the gift is in the save now. */
export async function claimGift(id: string): Promise<void> {
  if (!saved) return;
  await call('/api/gifts/claim', { ...creds(), id });
}

/** The saved game kept on the server for this account (server/index.js /api/save, 2026-12-03). */
export interface CloudSave {
  rev: number;
  run: string | null;
  records: string;
  at: number;
}

export async function pullSave(timeoutMs?: number): Promise<CloudSave | null> {
  if (!saved) return null;
  const r = await call<{ save: CloudSave | null }>('/api/save/get', creds(), timeoutMs);
  return r.save ?? null;
}

/** Store this game's save on the server; `conflict` when another device saved since `rev`. */
export async function pushSave(rev: number, run: string | null, records: string, keepalive = false): Promise<{ rev?: number; conflict?: boolean; save?: CloudSave | null }> {
  if (!saved) return {};
  if (keepalive) {
    // the page is closing: fetch with keepalive outlives it (no answer is read)
    void fetch(`${API}/api/save/put`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...creds(), rev, run, records }), keepalive: true }).catch(() => undefined);
    return {};
  }
  return call('/api/save/put', { ...creds(), rev, run, records });
}

/** Signed-in account's id and token (for the duel connection), or null. */
export function accountCreds(): { uid: string; token: string } | null {
  return saved ? { uid: saved.uid, token: saved.token } : null;
}

/** A throwaway guest identity that is NOT saved (test slot only: two tabs can duel each other). */
export async function tempGuest(name: string): Promise<{ uid: string; token: string }> {
  const r = await call<{ token: string; user: User }>('/api/guest', { name });
  return { uid: r.user.uid, token: r.token };
}

function adopt(token: string, user: User) {
  saved = { uid: user.uid, token, user };
  write(saved);
  changed();
}

export async function serverConfig(): Promise<{ googleClientId: string | null }> {
  return call('/config.json', undefined, 45_000);
}

export async function startGuest(name: string): Promise<User> {
  const r = await call<{ token: string; user: User }>('/api/guest', { name });
  adopt(r.token, r.user);
  return r.user;
}

export async function googleLogin(credential: string): Promise<{ user: User; switched: boolean }> {
  const r = await call<{ token: string; user: User; switched: boolean }>('/api/google', { credential, ...creds() });
  adopt(r.token, r.user);
  return r;
}

export async function rename(name: string): Promise<User> {
  const r = await call<{ user: User }>('/api/name', { ...creds(), name });
  adopt(saved!.token, r.user);
  return r.user;
}

export function signOut() {
  saved = null;
  write(null);
  changed();
}

/** Refresh the cached profile (also tells us if the token was revoked). */
export async function refreshMe(): Promise<void> {
  if (!saved) return;
  try {
    const r = await call<{ user: User }>('/api/me', creds());
    adopt(saved.token, r.user);
  } catch (e) {
    if ((e as { code?: string }).code === 'auth') signOut();
  }
}

/**
 * A game left open across a ranking reset keeps sending the old season, which the server ignores (2026-12-03:
 * "Fe라는 유저 랭킹 기록이 안 떠"). Reload once to pick up the new build; the save lives in the browser.
 */
export function reloadForNewSeason() {
  try {
    if (sessionStorage.getItem('ftn.seasonReload') === String(RANK_SEASON)) return; // once per season, never a loop
    sessionStorage.setItem('ftn.seasonReload', String(RANK_SEASON));
  } catch {
    /* ignore */
  }
  location.reload();
}

/** Every few minutes: is the server on a newer ranking season than this build? Then reload (see above). */
export function watchSeason() {
  const check = async () => {
    if (document.visibilityState !== 'visible') return;
    try {
      const c = await call<{ season?: number }>('/config.json', undefined, 30_000);
      if ((c.season ?? RANK_SEASON) > RANK_SEASON) reloadForNewSeason();
    } catch {
      /* offline */
    }
  };
  window.setInterval(() => void check(), 5 * 60_000);
}

let sending = false;
/** The highest best made while a send was on its way: sent as soon as that one comes back. */
let queued: { level: number; weapon: string; day: number } | null = null;
/** Called after the server took a new best (the ranking popup refreshes its copy). */
let onRecorded: (() => void) | null = null;
export function whenRecorded(fn: () => void) {
  onRecorded = fn;
}

/**
 * Report a new personal best; ignored when it is not higher than what the server has.
 * 2026-12-03 (user: "강화 랭킹 업뎃이 많이 느린 것 같아"): a best made while the last one was still on its way
 * (a sleeping server can take ~30 s) used to be dropped until the next strike; now the highest one waits and
 * goes right after, and a failed send is retried a few seconds later.
 */
export async function submitBest(level: number, weapon: string, day: number): Promise<void> {
  if (!saved) return;
  if (saved.user.best && saved.user.best.level >= level) return;
  if (sending) {
    if (!queued || level > queued.level) queued = { level, weapon, day };
    return;
  }
  sending = true;
  let retry = false;
  try {
    const r = await call<{ user: User; stale?: boolean }>('/api/record', { ...creds(), level, weapon, day, season: RANK_SEASON });
    // this build is from an older ranking season: the server ignored the record, so load the new build
    // (the save lives in the browser and survives; 2026-12-03)
    if (r.stale) return reloadForNewSeason();
    if (saved) adopt(saved.token, r.user);
    onRecorded?.();
  } catch {
    retry = true; // offline or asleep: try again shortly (and the next launch tries too)
    if (!queued || level > queued.level) queued = { level, weapon, day };
  } finally {
    sending = false;
  }
  const next = queued;
  queued = null;
  if (next) {
    if (retry) window.setTimeout(() => void submitBest(next.level, next.weapon, next.day), 8_000);
    else void submitBest(next.level, next.weapon, next.day);
  }
}

/** One sword on a profile (server/index.js cleanSword). */
export interface ProfileSword {
  name: string;
  level: number;
  element: string;
  cls: string;
  special?: string;
}

/** What this player's game is like right now (sent by main.ts while playing). */
export interface MyProfile {
  day: number;
  hero: string;
  gold: number;
  current: ProfileSword | null;
  rack: ProfileSword[];
  runSec: number;
}

/** Another player's profile, from the ranking (user 2026-12-01). */
export interface Profile extends Partial<MyProfile> {
  uid: string;
  name: string;
  best: User['best'];
  totalSec?: number;
  /** Last report from their game (ms). */
  at?: number;
  /** In the duel room's connection right now: where they are; null = offline. */
  online: 'lobby' | 'duel' | 'game' | null;
}

/** Report this player's swords, day and play time (signed-in only; quiet when offline). */
export async function sendProfile(profile: MyProfile): Promise<void> {
  if (!saved) return;
  await call('/api/profile', { ...creds(), profile }).catch(() => undefined);
}

export async function fetchProfile(uid: string): Promise<Profile> {
  const r = await call<{ profile: Profile }>(`/api/profile/${encodeURIComponent(uid)}`);
  return r.profile;
}

/**
 * 「왕좌의 검」 (2026-12-07): a run that slew the king, with its highest sword so far. Sent whenever it beats what
 * the server holds (higher sword, or the same sword and an earlier kill); quiet when offline (retried on change).
 */
let throneSending = false;
export async function submitThrone(level: number, killDay: number, weapon: string): Promise<void> {
  if (!saved || throneSending) return;
  const t = saved.user.throne;
  if (t && (t.level > level || (t.level === level && t.killDay <= killDay))) return;
  throneSending = true;
  try {
    const r = await call<{ user: User; stale?: boolean }>('/api/throne', { ...creds(), level, killDay, weapon, season: RANK_SEASON });
    if (r.stale) return reloadForNewSeason();
    if (saved) adopt(saved.token, r.user);
    onRecorded?.();
  } catch {
    /* offline: the next change sends it again */
  } finally {
    throneSending = false;
  }
}

/** The 「왕좌의 검」 board and the season's fastest kill. */
export async function throneRanking(): Promise<{ total: number; top: RankRow[]; me: RankRow | null; fastest: { name: string; killDay: number; level: number } | null }> {
  const q = new URLSearchParams({ board: 'throne' });
  if (saved) q.set('uid', saved.uid);
  return call(`/api/ranking?${q.toString()}`);
}

/** The ranking; `season`: an ended season's final ranking (RANK_TABS). */
export async function ranking(season?: number): Promise<{ total: number; top: RankRow[]; me: RankRow | null }> {
  const q = new URLSearchParams();
  if (saved) q.set('uid', saved.uid);
  if (season && season !== RANK_SEASON) q.set('season', String(season));
  const s = q.toString();
  return call(`/api/ranking${s ? `?${s}` : ''}`);
}
