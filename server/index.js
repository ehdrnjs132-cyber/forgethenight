// FORGE THE NIGHT online service: accounts (guest or Google) and the best-enhancement ranking.
// The game itself stays a static site; this small API runs as its own Render web service.
//
//   npm run server          (http://127.0.0.1:8787)
//
// Environment (Render → Environment):
//   GOOGLE_CLIENT_ID  OAuth web client id (…apps.googleusercontent.com). Google sign-in is hidden without it.
//   DATABASE_URL      Postgres (Neon / Supabase / Render). Without it records live in a JSON file,
//                     which Render's free web service wipes on every restart.
//   ALLOWED_ORIGINS   Extra comma-separated origins allowed to call the API.
import crypto from 'node:crypto';
import express from 'express';
import { store } from './store.js';
import { attachDuels } from './duel.js';
import { GIFTS } from './gifts.js';

const PORT = Number(process.env.PORT || 8787);
const clean = (v) => String(v || '').trim().replace(/^[A-Z_]+\s*=\s*/, '').replace(/^(['"])(.*)\1$/, '$2').trim();
const GOOGLE_CLIENT_ID = clean(process.env.GOOGLE_CLIENT_ID);
const ORIGINS = new Set([
  'https://forge-the-night.onrender.com',
  'http://127.0.0.1:5173',
  'http://localhost:5173',
  ...clean(process.env.ALLOWED_ORIGINS).split(',').map((s) => s.trim()).filter(Boolean),
]);
const MAX_LEVEL = 100; // must match src/config/weapons.ts (cap raised 2026-11-26)
const MAX_DEVICES = 10;
const RANK_SIZE = 50;
/**
 * Ranking season. Raising it wipes every best record once at start-up (accounts and names stay), and
 * records sent by clients built for an older season are ignored, so old bests cannot come back.
 * Season 2 = reset of 2026-11-19, season 3 = reset of 2026-11-26, season 4 = reset of 2026-12-02 (user requests).
 * Season 5 = reset of 2026-12-04, shown to players as 시즌 2; season 4's final ranking is kept and shown as
 * 시즌 1 (user: "지금 랭킹은 시즌1 랭킹으로 남겨주고 … 시즌2로 초기화"). A season that ends from now on is kept
 * the same way (rank:archive:<season>).
 * The game's RANK_SEASON (src/online/account.ts) must match.
 */
const SEASON = 5;

/** The live duel room (set once the server listens): who is online and where. */
let duels = null;

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  const o = req.headers.origin;
  if (o && ORIGINS.has(o)) {
    res.set('Access-Control-Allow-Origin', o);
    res.set('Vary', 'Origin');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
});
// small bodies everywhere, except the saved game (2026-12-03: saves live in the database too)
const smallJson = express.json({ limit: '8kb' });
const saveJson = express.json({ limit: '512kb' });
app.use((req, res, next) => (req.path === '/api/save/put' ? saveJson : smallJson)(req, res, next));

// Light abuse guard: 120 requests a minute per address.
const hits = new Map();
app.use((req, res, next) => {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.t > 60_000) hits.set(ip, { t: now, n: 1 });
  else if (++h.n > 120) return res.status(429).json({ ok: false, error: 'slow-down' });
  next();
});
setInterval(() => hits.clear(), 10 * 60_000).unref();

const startedAt = Date.now();
app.get('/healthz', (_req, res) => res.send('ok'));
app.get('/config.json', (_req, res) => res.json({ googleClientId: GOOGLE_CLIENT_ID || null, season: SEASON }));
app.get('/status', (_req, res) =>
  res.json({
    storage: store.backend,
    players: [...store.entries('u:')].length,
    dbError: store.lastError,
    googleLogin: !!GOOGLE_CLIENT_ID,
    uptimeSec: Math.round((Date.now() - startedAt) / 1000),
  }),
);

// ───────────────────────── accounts

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const newId = () => crypto.randomBytes(8).toString('hex');
const newToken = () => crypto.randomBytes(24).toString('base64url');

function cleanName(n) {
  const s = String(n || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
  return s.length >= 2 ? s : null;
}

/** The account a request speaks for, or null. */
function auth(body) {
  const uid = String(body?.uid || '');
  const token = String(body?.token || '');
  const u = uid && store.get(`u:${uid}`);
  return u && token && u.tokens.includes(sha(token)) ? u : null;
}

function issueToken(u) {
  const token = newToken();
  u.tokens = [sha(token), ...u.tokens].slice(0, MAX_DEVICES);
  return token;
}

const view = (u) => ({ uid: u.uid, name: u.name, google: !!u.google, best: u.best || null, throne: u.throne || null });

async function verifyGoogle(credential) {
  if (!GOOGLE_CLIENT_ID || typeof credential !== 'string' || credential.length > 4096) return null;
  try {
    const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    if (!r.ok) return null;
    const info = await r.json();
    const issOk = info.iss === 'accounts.google.com' || info.iss === 'https://accounts.google.com';
    if (info.aud !== GOOGLE_CLIENT_ID || !issOk || Number(info.exp) * 1000 < Date.now() || !info.sub) return null;
    return { sub: String(info.sub), gname: info.given_name || info.name || '' };
  } catch {
    return null;
  }
}

// Guest: nickname only. The token stays in the browser; the server keeps only its hash.
app.post('/api/guest', (req, res) => {
  const name = cleanName(req.body?.name);
  if (!name) return res.status(400).json({ ok: false, error: 'name' });
  const u = { uid: newId(), name, google: null, tokens: [], best: null, created: Date.now() };
  const token = issueToken(u);
  store.set(`u:${u.uid}`, u);
  res.json({ ok: true, token, user: view(u) });
});

// Google: an account already linked to this Google id opens on this device; otherwise the current guest
// profile (if any) is linked, or a new one is made. Only Google's account number (sub) is stored.
app.post('/api/google', async (req, res) => {
  const g = await verifyGoogle(req.body?.credential);
  if (!g) return res.status(401).json({ ok: false, error: 'google' });
  const linked = store.get(`g:${g.sub}`);
  let u = linked ? store.get(`u:${linked}`) : null;
  let switched = false;
  if (u) switched = req.body?.uid !== u.uid;
  else {
    u = auth(req.body);
    if (u && u.google) u = null; // that profile belongs to another Google account
    if (!u) u = { uid: newId(), name: cleanName(g.gname) || `대장장이 ${1 + crypto.randomInt(999)}`, google: null, tokens: [], best: null, created: Date.now() };
    u.google = g.sub;
    store.set(`g:${g.sub}`, u.uid);
  }
  const token = issueToken(u);
  store.set(`u:${u.uid}`, u);
  res.json({ ok: true, token, switched, user: view(u) });
});

app.post('/api/me', (req, res) => {
  const u = auth(req.body);
  if (!u) return res.status(401).json({ ok: false, error: 'auth' });
  res.json({ ok: true, user: view(u) });
});

app.post('/api/name', (req, res) => {
  const u = auth(req.body);
  const name = cleanName(req.body?.name);
  if (!u) return res.status(401).json({ ok: false, error: 'auth' });
  if (!name) return res.status(400).json({ ok: false, error: 'name' });
  u.name = name;
  store.set(`u:${u.uid}`, u);
  res.json({ ok: true, user: view(u) });
});

// A new personal best. Only ever goes up. (The game runs in the browser, so this trusts the client.)
app.post('/api/record', (req, res) => {
  const u = auth(req.body);
  if (!u) return res.status(401).json({ ok: false, error: 'auth' });
  // what the player's build sent, for /api/lookup (2026-12-03)
  u.lastSeason = Number(req.body?.season) || 0;
  u.lastRecordAt = Date.now();
  store.set(`u:${u.uid}`, u);
  // a game built before this season would re-send an old best: accept nothing from it (it reloads itself
  // when it sees `stale`, since 2026-12-03)
  if (Number(req.body?.season) !== SEASON) return res.json({ ok: true, stale: true, season: SEASON, user: view(u) });
  const level = Math.floor(Number(req.body?.level));
  if (!Number.isFinite(level) || level < 0 || level > MAX_LEVEL) return res.status(400).json({ ok: false, error: 'level' });
  const weapon = String(req.body?.weapon || '').replace(/[\u0000-\u001f<>]/g, '').slice(0, 30);
  const day = Math.max(1, Math.min(9999, Math.floor(Number(req.body?.day) || 1)));
  if (!u.best || level > u.best.level) {
    u.best = { level, weapon, day, at: Date.now() };
    store.set(`u:${u.uid}`, u);
  }
  res.json({ ok: true, user: view(u) });
});

// ───────────────────────── profiles (user 2026-12-01: "랭킹에서 친구들 프로필 보기 — 보유 검, 지금 강화하는 검, 플레이시간")

const RACK_MAX = 8;
const ELEMENTS = ['fire', 'earth', 'lightning', 'water', 'ice'];
const HEROES = ['ruby', 'sera', 'mio', 'rei'];
const cleanText = (s, n) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').slice(0, n);
const int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));

/** One sword as the profile shows it. */
function cleanSword(w) {
  if (!w || typeof w !== 'object') return null;
  return {
    name: cleanText(w.name, 30),
    level: int(w.level, 0, MAX_LEVEL),
    element: ELEMENTS.includes(w.element) ? w.element : 'fire',
    cls: ['sword', 'spear', 'axe'].includes(w.cls) ? w.cls : 'sword',
    ...(['dog', 'snake'].includes(w.special) ? { special: w.special } : {}),
  };
}

/**
 * What the player's game is like right now: the swords on the rack, the one on the anvil, the day, the
 * character and the play time. The run's seconds restart with a new run, so the total adds what grew.
 */
app.post('/api/profile', (req, res) => {
  const u = auth(req.body);
  if (!u) return res.status(401).json({ ok: false, error: 'auth' });
  const p = req.body?.profile || {};
  const rack = (Array.isArray(p.rack) ? p.rack : []).slice(0, RACK_MAX).map(cleanSword).filter(Boolean);
  const runSec = int(p.runSec, 0, 1e8);
  const prev = u.profile || { runSec: 0, totalSec: 0 };
  const grown = runSec >= prev.runSec ? runSec - prev.runSec : runSec; // smaller = a new run started
  // gold by day (2026-12-02, for the skill tree balance): the last report of each day; a new run starts a new log
  const day = int(p.day, 1, 9999);
  const gold = int(p.gold, 0, 1e12);
  const newRun = runSec < (prev.runSec || 0) || day < (prev.day || 0);
  const runs = Array.isArray(prev.runs) ? prev.runs.slice(-4) : [];
  const log = newRun || !prev.goldByDay ? {} : { ...prev.goldByDay };
  if (newRun && prev.goldByDay && Object.keys(prev.goldByDay).length) runs.push(prev.goldByDay);
  log[day] = gold;
  u.profile = {
    day,
    hero: HEROES.includes(p.hero) ? p.hero : 'ruby',
    gold,
    goldByDay: log,
    runs,
    current: cleanSword(p.current),
    rack,
    runSec,
    totalSec: (prev.totalSec || 0) + Math.min(grown, 6 * 3600), // never more than a few hours in one report
    at: Date.now(),
  };
  store.set(`u:${u.uid}`, u);
  res.json({ ok: true });
});

app.get('/api/profile/:uid', (req, res) => {
  const u = store.get(`u:${String(req.params.uid).slice(0, 32)}`);
  if (!u) return res.status(404).json({ ok: false, error: 'none' });
  const live = duels?.players.get(u.uid);
  res.json({
    ok: true,
    profile: { uid: u.uid, name: u.name, best: u.best || null, since: u.created || null, ...(u.profile || {}), online: live ? live.where : null },
  });
});

/**
 * Who goes by this nickname (2026-12-03, user: "Fe라는 유저 랭킹 기록이 안 떠"): whether they have a record this
 * season, when their game last reported, the season its build sent, and the sword on the anvil. The same things
 * the public profile shows, found by name instead of id.
 */
app.get('/api/lookup', (req, res) => {
  const name = String(req.query.name || '').trim().toLowerCase();
  if (!name) return res.status(400).json({ ok: false, error: 'name' });
  // ?part=1: every name that contains it (a nickname told by ear may not be exact)
  const part = req.query.part === '1';
  const found = [];
  for (const [, u] of store.entries('u:')) {
    const n = String(u.name || '').trim().toLowerCase();
    if (part ? n.includes(name) : n === name)
      found.push({
        uid: u.uid,
        name: u.name,
        google: !!u.google,
        best: u.best || null,
        lastSeason: u.lastSeason ?? null,
        lastRecordAt: u.lastRecordAt ?? null,
        profileAt: u.profile?.at ?? null,
        day: u.profile?.day ?? null,
        current: u.profile?.current ?? null,
      });
  }
  res.json({ ok: true, found: found.slice(0, 20) });
});

/**
 * Gold held by day across all players (2026-12-02, for the skill tree balance): count, average, median, min
 * and max per day, from every run's day-by-day log (and the current day of players with no log yet).
 * Numbers only: no names or ids leave the server.
 */
app.get('/api/stats/gold-by-day', (req, res) => {
  // ?exclude=name1,name2 leaves those players out (e.g. the developers' own test accounts)
  const skip = new Set(String(req.query.exclude || '').split(',').map((s) => s.trim()).filter(Boolean));
  const byDay = new Map();
  const add = (day, gold) => {
    const d = Number(day);
    const g = Number(gold);
    if (!Number.isFinite(d) || !Number.isFinite(g)) return;
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(g);
  };
  let players = 0;
  for (const [, u] of store.entries('u:')) {
    const pr = u.profile;
    if (!pr || skip.has(String(u.name || '').trim())) continue;
    players++;
    const logs = [...(Array.isArray(pr.runs) ? pr.runs : []), pr.goldByDay || {}];
    let any = false;
    for (const log of logs)
      for (const [d, g] of Object.entries(log || {})) {
        add(d, g);
        any = true;
      }
    if (!any && pr.day) add(pr.day, pr.gold || 0);
  }
  const days = [...byDay.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([day, gs]) => {
      const v = [...gs].sort((a, b) => a - b);
      const sum = v.reduce((a, b) => a + b, 0);
      const mid = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
      return { day, count: v.length, avg: Math.round(sum / v.length), median: Math.round(mid), min: v[0], max: v[v.length - 1] };
    });
  res.json({ ok: true, players, days });
});

// ───────────────────────── gifts for particular players (server/gifts.js, 2026-12-02)

/** The signed-in player's gifts not claimed yet. */
app.post('/api/gifts', (req, res) => {
  const u = auth(req.body);
  if (!u) return res.status(401).json({ ok: false, error: 'auth' });
  const claimed = new Set(u.giftsClaimed || []);
  // a gold gift only to a game that can take gold (2026-12-03: an older open game claimed one and dropped the gold)
  const caps = new Set(Array.isArray(req.body?.caps) ? req.body.caps : []);
  res.json({ ok: true, gifts: GIFTS.filter((g) => g.uid === u.uid && !claimed.has(g.id) && (!g.gold || caps.has('gold'))).map(({ uid: _u, ...g }) => g) });
});

/** The game took the gift into its save: it is not handed out again. */
app.post('/api/gifts/claim', (req, res) => {
  const u = auth(req.body);
  if (!u) return res.status(401).json({ ok: false, error: 'auth' });
  const id = String(req.body?.id || '');
  if (!GIFTS.some((g) => g.uid === u.uid && g.id === id)) return res.status(404).json({ ok: false, error: 'none' });
  u.giftsClaimed = [...new Set([...(u.giftsClaimed || []), id])];
  store.set(`u:${u.uid}`, u);
  res.json({ ok: true });
});

// ───────────────────────── the saved game in the database (user 2026-12-03: "서버 db에 저장")
// The game still plays in the browser; its save (the run and the records, as the browser stores them) is
// kept here per account so it follows the player to another device. `rev` goes up with every save: a game
// sends the rev its copy came from, and a save made from an older copy (another device saved since) is
// refused with the newer one, which that game then loads.

// stored under save2: (2026-12-04): the first try's `save:` copies (rolled back) are not used
const SAVE_TEXT_MAX = 400_000;
const saveText = (v) => (typeof v === 'string' && v.length <= SAVE_TEXT_MAX ? v : null);

app.post('/api/save/get', (req, res) => {
  const u = auth(req.body);
  if (!u) return res.status(401).json({ ok: false, error: 'auth' });
  res.json({ ok: true, save: store.get(`save2:${u.uid}`) || null });
});

app.post('/api/save/put', (req, res) => {
  const u = auth(req.body);
  if (!u) return res.status(401).json({ ok: false, error: 'auth' });
  const cur = store.get(`save2:${u.uid}`) || null;
  const rev = Number(req.body?.rev) || 0;
  if ((cur?.rev || 0) !== rev) return res.json({ ok: true, conflict: true, save: cur });
  const run = req.body?.run === null ? null : saveText(req.body?.run);
  const records = saveText(req.body?.records);
  if ((req.body?.run !== null && run === null) || records === null) return res.status(400).json({ ok: false, error: 'save' });
  const next = { rev: rev + 1, run, records, at: Date.now() };
  store.set(`save2:${u.uid}`, next);
  res.json({ ok: true, rev: next.rev });
});

// 「왕좌의 검」 (2026-12-07, docs/FINAL_DIRECTION.md): runs that slew the king. The run's highest sword decides,
// then the earlier kill. A player keeps their best such run of the season. (Trusts the client, like /api/record.)
const betterThrone = (a, b) => !b || a.level > b.level || (a.level === b.level && a.killDay < b.killDay);
app.post('/api/throne', (req, res) => {
  const u = auth(req.body);
  if (!u) return res.status(401).json({ ok: false, error: 'auth' });
  if (Number(req.body?.season) !== SEASON) return res.json({ ok: true, stale: true, season: SEASON, user: view(u) });
  const level = Math.floor(Number(req.body?.level));
  if (!Number.isFinite(level) || level < 0 || level > MAX_LEVEL) return res.status(400).json({ ok: false, error: 'level' });
  const killDay = Math.max(1, Math.min(9999, Math.floor(Number(req.body?.killDay) || 1)));
  const weapon = String(req.body?.weapon || '').replace(/[\u0000-\u001f<>]/g, '').slice(0, 30);
  const run = { level, killDay, weapon, at: Date.now() };
  if (betterThrone(run, u.throne)) {
    u.throne = run;
    store.set(`u:${u.uid}`, u);
  }
  res.json({ ok: true, user: view(u) });
});

/** The throne board, best first, and the season's fastest kill (명예의 전당). */
function throneBoard(meId) {
  const all = [];
  for (const [, u] of store.entries('u:')) if (u.throne) all.push(u);
  all.sort((a, b) => b.throne.level - a.throne.level || a.throne.killDay - b.throne.killDay || a.throne.at - b.throne.at);
  const row = (u, i) => ({ rank: i + 1, uid: u.uid, name: u.name, google: !!u.google, level: u.throne.level, weapon: u.throne.weapon, day: u.throne.killDay, killDay: u.throne.killDay });
  const top = all.slice(0, RANK_SIZE).map(row);
  const idx = meId ? all.findIndex((u) => u.uid === meId) : -1;
  const fast = all.reduce((f, u) => (!f || u.throne.killDay < f.throne.killDay || (u.throne.killDay === f.throne.killDay && u.throne.at < f.throne.at) ? u : f), null);
  return { ok: true, total: all.length, top, me: idx >= 0 ? row(all[idx], idx) : null, fastest: fast ? { name: fast.name, killDay: fast.throne.killDay, level: fast.throne.level } : null };
}

app.get('/api/ranking', (req, res) => {
  if (req.query.board === 'throne') return res.json(throneBoard(String(req.query.uid || '')));
  // an ended season's final ranking (?season=4 = 시즌 1)
  const old = Number(req.query.season);
  if (old && old !== SEASON) {
    const a = store.get(`rank:archive:${old}`);
    if (!a) return res.status(404).json({ ok: false, error: 'season' });
    // names as they are now (a renamed player is found under the new name)
    const rows = a.rows.map((x) => ({ ...x, name: store.get(`u:${x.uid}`)?.name ?? x.name }));
    const meId = String(req.query.uid || '');
    return res.json({ ok: true, total: rows.length, top: rows.slice(0, RANK_SIZE), me: rows.find((x) => x.uid === meId) ?? null, season: old, ended: a.at });
  }
  const all = [];
  for (const [, u] of store.entries('u:')) if (u.best) all.push(u);
  all.sort((a, b) => b.best.level - a.best.level || a.best.at - b.best.at);
  const top = all.slice(0, RANK_SIZE).map((u, i) => ({ rank: i + 1, uid: u.uid, name: u.name, google: !!u.google, ...u.best }));
  const meId = String(req.query.uid || '');
  const idx = meId ? all.findIndex((u) => u.uid === meId) : -1;
  const me = idx >= 0 ? { rank: idx + 1, uid: meId, name: all[idx].name, ...all[idx].best } : null;
  res.json({ ok: true, total: all.length, top, me });
});

await store.init().catch((e) => console.error('store init failed', e.message));

// New season: clear every best record once (accounts, names and sign-ins stay).
if ((store.get('meta:season') ?? 1) < SEASON) {
  // the ending season's final ranking is kept first (every player with a record, best first)
  const ending = store.get('meta:season') ?? 1;
  const rows = [...store.entries('u:')]
    .map(([, u]) => u)
    .filter((u) => u.best)
    .sort((a, b) => b.best.level - a.best.level || a.best.at - b.best.at)
    .map((u, i) => ({ rank: i + 1, uid: u.uid, name: u.name, google: !!u.google, ...u.best }));
  if (!store.get(`rank:archive:${ending}`)) store.set(`rank:archive:${ending}`, { season: ending, at: Date.now(), rows });
  let cleared = 0;
  for (const [k, u] of [...store.entries('u:')]) {
    if (!u.best && !u.throne) continue;
    store.set(k, { ...u, best: null, throne: null });
    cleared++;
  }
  store.set('meta:season', SEASON);
  console.log(`Ranking season ${SEASON}: cleared ${cleared} records`);
}
const server = app.listen(PORT, () => console.log(`FORGE THE NIGHT online on :${PORT} (google ${GOOGLE_CLIENT_ID ? 'on' : 'off'})`));
// online duels over a WebSocket at /ws (server/duel.js)
duels = attachDuels(server, { auth, store });
