// HTML overlays for the online part: the first-launch login screen (Google / guest nickname / later)
// and the ranking page (best enhancement level, top 50 + my rank, my account).
import { canOfferInstall, installApp } from '../install';
import { account, fetchProfile, googleLogin, RANK_SEASON, RANK_TABS, ranking, refreshMe, rename, serverConfig, signOut, throneRanking, whenRecorded, type Profile, type ProfileSword, type RankRow } from './account';
import { APP_NAME, autoOpenOutside, copyLink, inAppBrowser, isIOS, openOutside, type InApp } from './inApp';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize(o: { client_id: string; callback: (r: { credential: string }) => void; auto_select?: boolean; cancel_on_tap_outside?: boolean }): void;
          renderButton(el: HTMLElement, o: Record<string, unknown>): void;
          disableAutoSelect(): void;
        };
      };
    };
  }
}

const CSS = `
.ol-back { position: fixed; inset: 0; z-index: 25; display: grid; place-items: center; background: rgba(4,3,6,.78); font-family: "Noto Sans KR", sans-serif; }
.ol-back * { box-sizing: border-box; }
/* border-box (2026-12-01, user: "핸드폰에서 구글 로그인창 규격이 안 맞아"): padding and border used to add 52 px to the
   width, so on a 375 px phone the card ran off the right edge */
.ol-card { width: min(560px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); overflow: auto; padding: 22px 24px; border-radius: 16px;
  background: linear-gradient(#21170f, #160f0a); border: 2px solid #b8873f; color: #f1e3c2; box-shadow: 0 20px 60px rgba(0,0,0,.6); }
.ol-title { font: 800 26px Cinzel, serif; color: #ffd27a; text-align: center; letter-spacing: .04em; }
.ol-sub { text-align: center; color: #bfae8c; font-size: 14px; margin: 6px 0 18px; }
.ol-row { display: flex; gap: 8px; margin-top: 10px; }
.ol-input { flex: 1; min-width: 0; padding: 11px 12px; border-radius: 10px; border: 1px solid #6d5434; background: #0f0a06; color: #fff; font: 600 15px "Noto Sans KR", sans-serif; }
.ol-btn { padding: 11px 16px; border-radius: 10px; border: 0; background: #e9b65c; color: #1b1410; font: 800 15px "Noto Sans KR", sans-serif; cursor: pointer; white-space: nowrap; }
.ol-btn.ghost { background: transparent; color: #d8c59c; border: 1px solid #6d5434; }
.ol-btn:disabled { opacity: .5; }
.ol-or { text-align: center; color: #8a7a5c; font-size: 12px; margin: 14px 0 4px; }
.ol-g { display: flex; justify-content: center; min-height: 44px; }
.ol-msg { min-height: 18px; margin-top: 10px; text-align: center; font-size: 13px; color: #ff9a7a; }
.ol-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.ol-x { background: none; border: 0; color: #d8c59c; font-size: 26px; cursor: pointer; line-height: 1; }
.ol-table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 14px; }
.ol-table td { padding: 7px 6px; border-bottom: 1px solid rgba(184,135,63,.18); }
.ol-table td.r { width: 34px; text-align: center; font: 800 15px Cinzel, serif; color: #bfae8c; }
.ol-table tr.top1 td.r { color: #ffd34d; } .ol-table tr.top2 td.r { color: #d8dde6; } .ol-table tr.top3 td.r { color: #e0a070; }
.ol-table tr.me td { background: rgba(233,182,92,.14); }
.ol-table td.lv { text-align: right; font: 900 18px "Noto Sans KR", sans-serif; color: #ffcf5a; white-space: nowrap; }
.ol-table td.w { color: #bfae8c; font-size: 12px; }
.ol-me { margin-top: 14px; padding: 12px; border-radius: 10px; background: rgba(0,0,0,.28); font-size: 14px; }
.ol-small { font-size: 12px; color: #8a7a5c; }
@media (max-width: 420px) { .ol-card { padding: 18px 16px; } .ol-title { font-size: 22px; } }
.ol-pick { cursor: pointer; }
.ol-pick:hover td { background: rgba(233,182,92,.08); }
.ol-stats td { font-size: 14px; }
.ol-stats td.k { width: 92px; color: #bfae8c; font-size: 13px; }
.ol-sec { margin: 16px 0 8px; font-weight: 800; color: #ffd27a; font-size: 15px; }
.ol-cur { padding: 12px; border-radius: 10px; background: rgba(233,182,92,.14); border: 1px solid rgba(233,182,92,.45); font-size: 16px; font-weight: 700; }
.ol-rack { display: flex; flex-direction: column; gap: 6px; }
.ol-sw { padding: 9px 12px; border-radius: 9px; background: rgba(0,0,0,.28); font-size: 14px; }
.ol-sw-lv { display: inline-block; min-width: 44px; font: 900 16px "Noto Sans KR", sans-serif; color: #ffcf5a; }
.ol-inapp { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; }
.ol-warn { padding: 10px 12px; border-radius: 10px; background: rgba(255,154,122,.12); border: 1px solid rgba(255,154,122,.45); color: #ffd9c8; font-size: 14px; line-height: 1.5; }
.ol-wide { width: 100%; max-width: 320px; white-space: normal; }
.ol-how { line-height: 1.5; }
.ol-how b { color: #f1e3c2; }
.ol-link { background: none; border: 0; color: #8a7a5c; font-size: 12px; text-decoration: underline; cursor: pointer; margin-top: 2px; }
`;

let styled = false;
/** The overlays' style sheet (also used by the save choice, online/cloudSave.ts). */
export function onlineStyle() {
  style();
}
function style() {
  if (styled) return;
  styled = true;
  const s = document.createElement('style');
  s.textContent = CSS;
  document.head.append(s);
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ───────────────────────── Google button

let gisClient: string | null | undefined;
let gisLoading: Promise<boolean> | null = null;

function loadGoogle(): Promise<boolean> {
  if (gisLoading) return gisLoading;
  gisLoading = serverConfig()
    .then((cfg) => {
      gisClient = cfg.googleClientId;
      if (!gisClient) return false;
      return new Promise<boolean>((resolve) => {
        const s = document.createElement('script');
        s.src = 'https://accounts.google.com/gsi/client';
        s.async = true;
        s.onload = () => {
          window.google!.accounts.id.initialize({ client_id: gisClient!, callback: onCredential, auto_select: false, cancel_on_tap_outside: true });
          resolve(true);
        };
        s.onerror = () => resolve(false);
        document.head.append(s);
      });
    })
    .catch(() => {
      gisLoading = null; // server asleep or unreachable: try again next time
      return false;
    });
  return gisLoading;
}

let afterGoogle: ((msg?: string) => void) | null = null;
async function onCredential(r: { credential: string }) {
  try {
    const res = await googleLogin(r.credential);
    afterGoogle?.(res.switched ? '구글 계정의 기존 기록을 불러왔습니다' : undefined);
  } catch {
    afterGoogle?.('구글 로그인에 실패했습니다');
  }
}

/**
 * Inside KakaoTalk, Instagram … Google sign-in cannot work (see online/inApp.ts): instead of the Google
 * button, a way out to Safari/Chrome — the button, the menu path, and the link to copy.
 */
function mountInAppHelp(el: HTMLElement, app: InApp, tryHere: () => void) {
  const ios = isIOS(navigator.userAgent);
  const browser = ios ? 'Safari' : 'Chrome';
  const menu =
    app === 'kakao'
      ? `화면 오른쪽 아래 <b>⋮</b> 메뉴 → <b>${ios ? 'Safari로 열기' : '다른 브라우저로 열기'}</b>`
      : `화면 위쪽 <b>⋯</b> 메뉴 → <b>${ios ? 'Safari로 열기' : '브라우저로 열기'}</b>`;
  el.innerHTML = `<div class="ol-inapp">
    <div class="ol-warn">${esc(APP_NAME[app])} 안에서는 구글 로그인이 막혀 있어요.<br><b>${browser}</b>에서 열어 주세요.</div>
    <button class="ol-btn ol-wide" id="ol-ext">🌐 ${browser}에서 열기</button>
    <div class="ol-small ol-how">안 열리면: ${menu}</div>
    <button class="ol-btn ghost ol-wide" id="ol-copy">🔗 링크 복사해서 ${browser}에 붙여넣기</button>
    <button class="ol-link" id="ol-here">그래도 여기서 로그인해 보기</button>
  </div>`;
  el.querySelector('#ol-ext')!.addEventListener('click', () => openOutside(app));
  const copy = el.querySelector<HTMLButtonElement>('#ol-copy')!;
  copy.addEventListener('click', () =>
    void copyLink().then((ok) => (copy.textContent = ok ? `✅ 복사했어요 · ${browser} 주소창에 붙여넣기` : '복사하지 못했어요 · 메뉴로 열어 주세요')),
  );
  el.querySelector('#ol-here')!.addEventListener('click', tryHere);
}

async function mountGoogle(el: HTMLElement, text: 'continue_with' | 'signin_with', anyway = false) {
  const app = inAppBrowser();
  if (app && !anyway) {
    mountInAppHelp(el, app, () => void mountGoogle(el, text, true));
    return;
  }
  el.innerHTML = '<span class="ol-small">구글 로그인 준비 중…</span>';
  let ok = await loadGoogle();
  // the free server sleeps: keep trying while this button is still on screen
  while (!ok && gisClient !== null && el.isConnected) {
    el.innerHTML = '<span class="ol-small">서버를 깨우는 중이에요… (처음엔 30초쯤 걸려요)</span>';
    await new Promise((r) => setTimeout(r, 4000));
    ok = await loadGoogle();
  }
  if (!ok) {
    if (el.isConnected) el.innerHTML = '<span class="ol-small">구글 로그인을 준비하지 못했습니다. 잠시 후 다시 열어 주세요.</span>';
    return;
  }
  el.innerHTML = '';
  // never wider than the card on a narrow phone
  const width = Math.max(200, Math.min(280, Math.floor(el.clientWidth || 280)));
  window.google!.accounts.id.renderButton(el, { theme: 'filled_blue', size: 'large', shape: 'pill', text, width, locale: 'ko' });
}

// ───────────────────────── login screen (first launch)

/** Google sign-in is required to play (user decision 2026-11-20); the test slot skips it. */
export function needsGoogle(): boolean {
  const q = new URLSearchParams(location.search);
  // `&gate` keeps the check on a test slot, to try the sign-in wall without touching the real save
  if (q.has('slot') && !q.has('gate')) return false;
  return !account.user?.google;
}

export async function showLoginIfNeeded(): Promise<void> {
  if (account.user) void refreshMe();
  if (!needsGoogle()) return;
  openLogin();
  // KakaoTalk / LINE: straight out to the phone's browser, where Google sign-in works (the card stays
  // here with the button and the menu path in case the app does not let go)
  const app = inAppBrowser();
  if (app) autoOpenOutside(app);
}

/**
 * The login card: Google only, and it cannot be dismissed until a Google account is signed in
 * (user decision 2026-11-20: no guest play, no "later"). A guest profile on this device is linked to
 * the Google account, so its name carries over.
 */
export function openLogin(): void {
  if (!needsGoogle()) return;
  style();
  document.querySelector('.ol-back')?.remove();
  const back = document.createElement('div');
  back.className = 'ol-back';
  back.style.background = 'rgba(4,3,6,.92)';
  back.innerHTML = `<div class="ol-card">
    <div class="ol-title">FORGE THE NIGHT</div>
    <div class="ol-sub">구글 계정으로 로그인해야 플레이할 수 있습니다<br>기록은 계정에 저장되고 랭킹에 올라갑니다</div>
    <div class="ol-g" id="ol-g"></div>
    <div class="ol-msg" id="ol-msg"></div>
    ${canOfferInstall() && !inAppBrowser() ? '<div class="ol-or">홈 화면에 설치하면 주소창 없이 꽉 찬 화면으로 즐길 수 있어요</div><div class="ol-row" style="justify-content:center"><button class="ol-btn" id="ol-install" style="background:#2f7bff;color:#fff">📲 앱 설치하기</button></div>' : ''}
  </div>`;
  document.body.append(back);
  const $ = <T extends HTMLElement>(id: string) => back.querySelector<T>(`#${id}`)!;
  const close = () => back.remove();
  const msg = (t: string) => ($('ol-msg').textContent = t);
  afterGoogle = (m) => (needsGoogle() ? msg(m ?? '구글 로그인에 실패했습니다') : close());
  void mountGoogle($('ol-g'), 'continue_with');
  back.querySelector('#ol-install')?.addEventListener('click', () => void installApp());
  // keep keyboard input out of the game while this is open
  back.addEventListener('keydown', (e) => e.stopPropagation());
}

// ───────────────────────── ranking page

// The ranking is fetched ahead of time (2026-11-30, user: "랭킹 열 때마다 로딩, 미리 로드해서 바로 보여줘"): at
// boot, every 90 s while the page is visible, and on each open; the popup shows the last copy at once and
// swaps in the fresh one when it arrives.
type RankData = Awaited<ReturnType<typeof ranking>>;
let rankCache: RankData | null = null;
type ThroneData = Awaited<ReturnType<typeof throneRanking>>;
let throneCache: ThroneData | null = null;
let rankLoading: Promise<RankData> | null = null;
/** Ended seasons' final rankings never change: fetched once (2026-12-04). */
const pastRank = new Map<number, Promise<RankData>>();
function pastRanking(season: number): Promise<RankData> {
  let p = pastRank.get(season);
  if (!p) {
    p = ranking(season);
    pastRank.set(season, p);
    p.catch(() => pastRank.delete(season));
  }
  return p;
}

/** `fresh`: a copy fetched from now on (a request already on its way may predate the latest best). */
export function prefetchRanking(fresh = false): Promise<RankData> {
  if (fresh && rankLoading) return rankLoading.catch(() => undefined).then(() => prefetchRanking());
  rankLoading ??= ranking()
    .then((d) => (rankCache = d))
    .finally(() => (rankLoading = null));
  return rankLoading;
}

/**
 * Keep a fresh copy around: now, every 30 s while the game is on screen (90 s until 2026-12-03), and right after
 * this player's own new best reaches the server.
 */
export function keepRankingWarm() {
  const tick = () => {
    if (document.visibilityState === 'visible') void prefetchRanking().catch(() => undefined);
  };
  tick();
  window.setInterval(tick, 30_000);
  whenRecorded(() => void prefetchRanking(true).catch(() => undefined));
}

// ───────────────────────── a player's profile (user 2026-12-01: "랭킹에서 친구들 프로필 보기")

const ELEMENT_ICON: Record<string, string> = { fire: '🔥', earth: '🪨', lightning: '⚡', water: '💧', ice: '❄️' };
const HERO_NAME: Record<string, string> = { ruby: '루비', sera: '유미', mio: '미오', rei: '레이' };
const WHERE_TEXT: Record<string, string> = { lobby: '🟢 접속 중 · 로비', duel: '🟢 접속 중 · 결투장', game: '🟢 접속 중 · 대장간' };

/** 3시간 12분 / 45분 / 1분 미만 */
export function playTimeText(sec: number): string {
  const m = Math.floor(sec / 60);
  if (m < 1) return '1분 미만';
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}시간 ${m % 60}분` : `${m}분`;
}

/** "방금 전 / 5분 전 / 3시간 전 / 2일 전" */
function agoText(at: number): string {
  const m = Math.floor((Date.now() - at) / 60_000);
  if (m < 1) return '방금 전';
  if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}시간 전` : `${Math.floor(h / 24)}일 전`;
}

const swordLine = (w: ProfileSword) =>
  `<span class="ol-sw-lv">+${w.level}</span> ${ELEMENT_ICON[w.element] ?? ''} ${esc(w.name)}`;

/** Swap the ranking card for one player's profile; "← 랭킹" brings the list back. */
async function showProfile(back: HTMLElement, uid: string, name: string) {
  const card = back.querySelector<HTMLElement>('.ol-card')!;
  const saved = [...card.children] as HTMLElement[];
  saved.forEach((c) => (c.style.display = 'none'));
  const pane = document.createElement('div');
  pane.className = 'ol-prof';
  pane.innerHTML = `<div class="ol-head"><button class="ol-btn ghost" id="ol-pback">← 랭킹</button><button class="ol-x" aria-label="닫기">×</button></div>
    <div class="ol-title" style="margin-top:8px">${esc(name)}</div>
    <div id="ol-pbody"><div class="ol-msg" style="color:#bfae8c">불러오는 중…</div></div>`;
  card.append(pane);
  card.scrollTop = 0;
  const leave = () => {
    pane.remove();
    saved.forEach((c) => (c.style.display = ''));
  };
  pane.querySelector('#ol-pback')!.addEventListener('click', leave);
  pane.querySelector('.ol-x')!.addEventListener('click', () => back.remove());
  const body = pane.querySelector<HTMLElement>('#ol-pbody')!;
  let p: Profile;
  try {
    p = await fetchProfile(uid);
  } catch {
    if (pane.isConnected) body.innerHTML = '<div class="ol-msg">프로필을 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.</div>';
    return;
  }
  if (!pane.isConnected) return;
  const status = p.online ? WHERE_TEXT[p.online] ?? '🟢 접속 중' : p.at ? `⚪ 마지막 플레이 ${agoText(p.at)}` : '⚪ 접속 기록 없음';
  const stats = [
    ['최고 기록', p.best ? `+${p.best.level} ${esc(p.best.weapon)}` : '아직 없음'],
    ['진행', p.day ? `DAY ${p.day}${p.hero ? ` · ${HERO_NAME[p.hero] ?? ''}` : ''}` : '—'],
    ['플레이 시간', p.totalSec ? `총 ${playTimeText(p.totalSec)}${p.runSec ? ` · 이번 판 ${playTimeText(p.runSec)}` : ''}` : '—'],
  ];
  const rack = p.rack ?? [];
  body.innerHTML = `<div class="ol-small" style="text-align:center;margin:4px 0 12px">${status}</div>
    <table class="ol-table ol-stats">${stats.map(([k, v]) => `<tr><td class="k">${k}</td><td>${v}</td></tr>`).join('')}</table>
    <div class="ol-sec">⚒ 지금 강화하고 있는 검</div>
    <div class="ol-cur">${p.current ? swordLine(p.current) : '<span class="ol-small">아직 없음</span>'}</div>
    <div class="ol-sec">🗡 보유한 검 ${rack.length ? `${rack.length}자루` : ''}</div>
    ${rack.length ? `<div class="ol-rack">${rack.map((w) => `<div class="ol-sw">${swordLine(w)}</div>`).join('')}</div>` : '<div class="ol-small">아직 보여 줄 검이 없어요 (이 기능이 생긴 뒤 한 번 플레이하면 보여요)</div>'}`;
}

export async function openRanking(): Promise<void> {
  style();
  document.querySelector('.ol-back')?.remove();
  const back = document.createElement('div');
  back.className = 'ol-back';
  back.innerHTML = `<div class="ol-card">
    <div class="ol-head"><div class="ol-title" style="text-align:left">🏆 랭킹</div><button class="ol-x" aria-label="닫기">×</button></div>
    <div class="ol-row" id="ol-boards" style="margin:4px 0 6px"><button class="ol-btn" data-b="throne" style="padding:7px 14px">👑 왕좌의 검</button><button class="ol-btn ghost" data-b="best" style="padding:7px 14px">⚒ 최고 강화</button></div>
    <div class="ol-row" id="ol-tabs" style="margin:0 0 8px;display:none">${RANK_TABS.map((t) => `<button class="ol-btn ${t.season === RANK_SEASON ? '' : 'ghost'}" data-s="${t.season}" style="padding:7px 14px">${t.label}</button>`).join('')}</div>
    <div class="ol-small" id="ol-total">왕을 쓰러뜨린 판의 최종 검 순 · 같으면 더 빨리 쓰러뜨린 사람이 위</div>
    <div class="ol-small" id="ol-fast" style="margin-top:4px"></div>
    <div id="ol-list">${throneCache ? '' : '<div class="ol-msg" style="color:#bfae8c">불러오는 중… (서버가 자고 있으면 30초쯤 걸려요)</div>'}</div>
    <div class="ol-me" id="ol-me"></div>
  </div>`;
  document.body.append(back);
  const $ = <T extends HTMLElement>(id: string) => back.querySelector<T>(`#${id}`)!;
  const close = () => back.remove();
  back.querySelector('.ol-x')!.addEventListener('click', close);
  back.addEventListener('click', (e) => e.target === back && close());
  back.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') close();
  });

  const renderMe = () => {
    const u = account.user;
    const me = $('ol-me');
    if (!u) {
      me.innerHTML = `<b>구글로 로그인하면 내 기록이 랭킹에 올라갑니다</b>
        <div class="ol-g" id="ol-g" style="margin-top:10px"></div>
        <div class="ol-msg" id="ol-msg"></div>`;
      void mountGoogle($('ol-g'), 'continue_with');
      return;
    }
    me.innerHTML = `<div class="ol-head"><div><b>${esc(u.name)}</b> ${u.google ? '<span class="ol-small">· 구글 연결됨</span>' : '<span class="ol-small">· 게스트</span>'}<br>
        <span class="ol-small">👑 왕좌의 검 ${u.throne ? `+${u.throne.level} ${esc(u.throne.weapon)} · DAY ${u.throne.killDay} 처치` : '아직 없음'}</span><br>
        <span class="ol-small">⚒ 최고 강화 ${u.best ? `+${u.best.level} ${esc(u.best.weapon)}` : '아직 없음'}</span></div>
        <button class="ol-btn ghost" id="ol-out">로그아웃</button></div>
      <div class="ol-row"><input class="ol-input" id="ol-name" maxlength="12" value="${esc(u.name)}" /><button class="ol-btn ghost" id="ol-rename">이름 바꾸기</button></div>
      ${u.google ? '' : '<div class="ol-small" style="margin-top:10px">구글로 로그인하면 다른 기기에서도 같은 기록으로 이어집니다</div><div class="ol-g" id="ol-g" style="margin-top:8px"></div>'}
      <div class="ol-msg" id="ol-msg"></div>`;
    if (!u.google) void mountGoogle($('ol-g'), 'signin_with');
    $('ol-rename').addEventListener('click', async () => {
      try {
        await rename($<HTMLInputElement>('ol-name').value);
        void openRanking();
      } catch {
        $('ol-msg').textContent = '이름은 2~12자로 적어 주세요';
      }
    });
    $('ol-out').addEventListener('click', () => {
      try {
        window.google?.accounts.id.disableAutoSelect();
      } catch {
        /* ignore */
      }
      signOut();
      close();
      openLogin(); // no playing without a Google account

    });
  };
  afterGoogle = (m) => {
    if (m) $('ol-msg') && ($('ol-msg').textContent = m);
    void openRanking();
  };
  renderMe();

  /** The board on screen: 'throne' (「왕좌의 검」, 2026-12-07) or a season of the 최고 강화 board. */
  let view: number | 'throne' = 'throne';
  const row = (x: RankRow, me = false, sub = '') =>
    `<tr class="ol-pick ${x.rank <= 3 ? `top${x.rank}` : ''} ${me ? 'me' : ''}" data-uid="${esc(x.uid)}" data-name="${esc(x.name)}"><td class="r">${x.rank}</td><td><b>${esc(x.name)}</b> <span class="ol-small">›</span><div class="w">${esc(x.weapon || '')} · ${sub || `DAY ${x.day}`}</div></td><td class="lv">+${x.level}</td></tr>`;
  const list = (r: { top: RankRow[]; me: RankRow | null }, sub: (x: RankRow) => string, empty: string) => {
    const meId = account.user?.uid;
    const inTop = r.top.some((x) => x.uid === meId);
    $('ol-list').innerHTML = r.top.length
      ? `<table class="ol-table">${r.top.map((x) => row(x, x.uid === meId, sub(x))).join('')}${!inTop && r.me ? `<tr><td colspan="3" class="ol-small" style="text-align:center">⋯</td></tr>${row(r.me, true, sub(r.me))}` : ''}</table>`
      : `<div class="ol-msg" style="color:#bfae8c">${empty}</div>`;
    // a row opens that player's profile (2026-12-01)
    $('ol-list')
      .querySelectorAll<HTMLElement>('.ol-pick')
      .forEach((tr) => tr.addEventListener('click', () => void showProfile(back, tr.dataset.uid!, tr.dataset.name ?? '')));
  };
  const show = (r: RankData, season = RANK_SEASON) => {
    if (!back.isConnected || season !== view) return;
    const past = season !== RANK_SEASON;
    const label = RANK_TABS.find((t) => t.season === season)?.label ?? '';
    $('ol-total').textContent = past ? `${label} 최종 순위 · 참가자 ${r.total}명` : `참가자 ${r.total}명 · 최고 강화 단계 순 · 같은 단계면 먼저 달성한 사람이 위`;
    $('ol-fast').textContent = '';
    list(r, () => '', past ? '이 시즌에는 기록이 없습니다.' : '아직 기록이 없습니다. 첫 번째 주인공이 되어 보세요!');
  };
  const showThrone = (r: ThroneData) => {
    if (!back.isConnected || view !== 'throne') return;
    $('ol-total').textContent = `왕을 쓰러뜨린 사람 ${r.total}명 · 최종 검 순 · 같으면 더 빨리 쓰러뜨린 사람이 위`;
    $('ol-fast').textContent = r.fastest ? `🏃 최단 처치 · ${r.fastest.name} · DAY ${r.fastest.killDay}` : '';
    list(r, (x) => `DAY ${x.killDay ?? x.day} 처치`, '아직 왕을 쓰러뜨린 사람이 없습니다. 첫 번째 주인공이 되어 보세요!');
  };
  const loadThrone = async () => {
    if (throneCache) showThrone(throneCache);
    try {
      showThrone((throneCache = await throneRanking()));
    } catch {
      if (!throneCache && back.isConnected && view === 'throne') $('ol-list').innerHTML = '<div class="ol-msg">랭킹 서버에 연결하지 못했습니다. 잠시 후 다시 열어 주세요.</div>';
    }
  };
  const pickSeason = (s: number) => {
    view = s;
    $('ol-tabs')
      .querySelectorAll<HTMLButtonElement>('button[data-s]')
      .forEach((x) => x.classList.toggle('ghost', Number(x.dataset.s) !== s));
    if (s === RANK_SEASON) {
      if (rankCache) show(rankCache);
      else $('ol-list').innerHTML = '<div class="ol-msg" style="color:#bfae8c">불러오는 중…</div>';
      void prefetchRanking(true).then(
        (r) => show(r),
        () => !rankCache && view === s && back.isConnected && ($('ol-list').innerHTML = '<div class="ol-msg">랭킹 서버에 연결하지 못했습니다. 잠시 후 다시 열어 주세요.</div>'),
      );
      return;
    }
    $('ol-list').innerHTML = '<div class="ol-msg" style="color:#bfae8c">불러오는 중…</div>';
    pastRanking(s).then(
      (r) => show(r, s),
      () => view === s && back.isConnected && ($('ol-list').innerHTML = '<div class="ol-msg">지난 시즌 랭킹을 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.</div>'),
    );
  };
  // the two boards (2026-12-07): 👑 왕좌의 검 first, ⚒ 최고 강화 with its season buttons
  $('ol-boards')
    .querySelectorAll<HTMLButtonElement>('button[data-b]')
    .forEach((b) =>
      b.addEventListener('click', () => {
        const throne = b.dataset.b === 'throne';
        if (throne === (view === 'throne')) return;
        $('ol-boards')
          .querySelectorAll<HTMLButtonElement>('button[data-b]')
          .forEach((x) => x.classList.toggle('ghost', x !== b));
        $('ol-tabs').style.display = throne ? 'none' : '';
        if (throne) {
          view = 'throne';
          void loadThrone();
        } else pickSeason(RANK_SEASON);
      }),
    );
  // season buttons: an ended season's final ranking, or back to the current one
  $('ol-tabs')
    .querySelectorAll<HTMLButtonElement>('button[data-s]')
    .forEach((b) =>
      b.addEventListener('click', () => {
        const s = Number(b.dataset.s);
        if (s !== view) pickSeason(s);
      }),
    );
  await loadThrone();
}
