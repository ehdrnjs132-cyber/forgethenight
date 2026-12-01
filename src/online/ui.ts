// HTML overlays for the online part: the first-launch login screen (Google / guest nickname / later)
// and the ranking page (best enhancement level, top 50 + my rank, my account).
import { canOfferInstall, installApp } from '../install';
import { account, googleLogin, ranking, refreshMe, rename, serverConfig, signOut, type RankRow } from './account';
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
.ol-inapp { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; }
.ol-warn { padding: 10px 12px; border-radius: 10px; background: rgba(255,154,122,.12); border: 1px solid rgba(255,154,122,.45); color: #ffd9c8; font-size: 14px; line-height: 1.5; }
.ol-wide { width: 100%; max-width: 320px; white-space: normal; }
.ol-how { line-height: 1.5; }
.ol-how b { color: #f1e3c2; }
.ol-link { background: none; border: 0; color: #8a7a5c; font-size: 12px; text-decoration: underline; cursor: pointer; margin-top: 2px; }
`;

let styled = false;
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
let rankLoading: Promise<RankData> | null = null;

export function prefetchRanking(): Promise<RankData> {
  rankLoading ??= ranking()
    .then((d) => (rankCache = d))
    .finally(() => (rankLoading = null));
  return rankLoading;
}

/** Keep a fresh copy around: now, then every 90 s while the game is on screen. */
export function keepRankingWarm() {
  const tick = () => {
    if (document.visibilityState === 'visible') void prefetchRanking().catch(() => undefined);
  };
  tick();
  window.setInterval(tick, 90_000);
}

export async function openRanking(): Promise<void> {
  style();
  document.querySelector('.ol-back')?.remove();
  const back = document.createElement('div');
  back.className = 'ol-back';
  back.innerHTML = `<div class="ol-card">
    <div class="ol-head"><div class="ol-title" style="text-align:left">🏆 강화 랭킹</div><button class="ol-x" aria-label="닫기">×</button></div>
    <div class="ol-small" id="ol-total">최고 강화 단계 순 · 같은 단계면 먼저 달성한 사람이 위</div>
    <div id="ol-list">${rankCache ? '' : '<div class="ol-msg" style="color:#bfae8c">불러오는 중… (서버가 자고 있으면 30초쯤 걸려요)</div>'}</div>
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
        <span class="ol-small">내 최고 기록 ${u.best ? `+${u.best.level} ${esc(u.best.weapon)}` : '아직 없음'}</span></div>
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

  const show = (r: RankData) => {
    if (!back.isConnected) return;
    const row = (x: RankRow, me = false) =>
      `<tr class="${x.rank <= 3 ? `top${x.rank}` : ''} ${me ? 'me' : ''}"><td class="r">${x.rank}</td><td><b>${esc(x.name)}</b><div class="w">${esc(x.weapon || '')} · DAY ${x.day}</div></td><td class="lv">+${x.level}</td></tr>`;
    const meId = account.user?.uid;
    const inTop = r.top.some((x) => x.uid === meId);
    $('ol-total').textContent = `참가자 ${r.total}명 · 최고 강화 단계 순 · 같은 단계면 먼저 달성한 사람이 위`;
    $('ol-list').innerHTML = r.top.length
      ? `<table class="ol-table">${r.top.map((x) => row(x, x.uid === meId)).join('')}${!inTop && r.me ? `<tr><td colspan="3" class="ol-small" style="text-align:center">⋯</td></tr>${row(r.me, true)}` : ''}</table>`
      : '<div class="ol-msg" style="color:#bfae8c">아직 기록이 없습니다. 첫 번째 주인공이 되어 보세요!</div>';
  };
  // the copy we already have, at once; then the fresh one
  if (rankCache) show(rankCache);
  try {
    show(await prefetchRanking());
  } catch {
    if (!rankCache && back.isConnected) $('ol-list').innerHTML = '<div class="ol-msg">랭킹 서버에 연결하지 못했습니다. 잠시 후 다시 열어 주세요.</div>';
  }
}
