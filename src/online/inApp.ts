// In-app browsers (user 2026-12-01: "친구들이 구글로그인이 안된다고 하네, 둘다 아이폰"): a link opened inside
// KakaoTalk, LINE, Instagram, NAVER … runs in the app's own web view. Google refuses to sign in there
// (embedded web views are blocked, and the sign-in pop-up cannot hand the result back, so it stays on a
// blank accounts.google.com/gsi/transform page). So: notice the web view and send the page to the
// phone's real browser — automatically where the app allows it (KakaoTalk, LINE), else with a button.

export type InApp = 'kakao' | 'line' | 'naver' | 'instagram' | 'facebook' | 'daum' | 'band' | 'other';

const APPS: [InApp, RegExp][] = [
  ['kakao', /KAKAOTALK/i],
  ['line', /\bLine\//i],
  ['naver', /NAVER\(inapp/i],
  ['instagram', /Instagram/i],
  ['facebook', /FBAN|FBAV|FB_IAB|FBIOS/i],
  ['daum', /DaumApps/i],
  ['band', /\bBAND\//i],
];

export const APP_NAME: Record<InApp, string> = {
  kakao: '카카오톡',
  line: '라인',
  naver: '네이버 앱',
  instagram: '인스타그램',
  facebook: '페이스북',
  daum: '다음 앱',
  band: '밴드',
  other: '이 앱',
};

export const isIOS = (ua: string) => /iPhone|iPad|iPod/i.test(ua);

/** Which app's web view this is, or null in a real browser (or the installed home-screen app). */
export function detectInApp(ua: string, standalone = false): InApp | null {
  for (const [id, re] of APPS) if (re.test(ua)) return id;
  if (standalone) return null;
  // any other Android web view says "; wv)"; an iOS web view has no "Safari/" token (Safari, Chrome and
  // Firefox on iOS all have it)
  if (/Android/i.test(ua) && /; wv\)/.test(ua)) return 'other';
  if (isIOS(ua) && !/Safari\//.test(ua)) return 'other';
  return null;
}

function standalone(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
}

/** This page's in-app browser. `&inapp=kakao` (or any app id) fakes one to try the screen on a PC. */
export function inAppBrowser(): InApp | null {
  const forced = new URLSearchParams(location.search).get('inapp');
  if (forced !== null) return (Object.keys(APP_NAME) as InApp[]).includes(forced as InApp) ? (forced as InApp) : 'other';
  return detectInApp(navigator.userAgent, standalone());
}

/** Faked with `&inapp`: show the screen but never leave the page. */
const faked = () => new URLSearchParams(location.search).has('inapp');

/** Try to open this page in the phone's own browser. */
export function openOutside(app: InApp, url = location.href): void {
  if (faked()) return;
  if (app === 'kakao') {
    // KakaoTalk's own scheme: opens the default browser on iPhone and Android
    location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
    return;
  }
  if (app === 'line') {
    const u = new URL(url);
    u.searchParams.set('openExternalBrowser', '1');
    location.href = u.toString();
    return;
  }
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) {
    const u = new URL(url);
    location.href = `intent://${u.host}${u.pathname}${u.search}${u.hash}#Intent;scheme=${u.protocol.replace(':', '')};package=com.android.chrome;end`;
    return;
  }
  // iOS 17+: x-safari-https:// opens Safari from most apps (the guide text covers the rest)
  if (isIOS(ua)) location.href = `x-safari-${url}`;
}

/** Once per page load: KakaoTalk and LINE send the page out on their own. */
let tried = false;
export function autoOpenOutside(app: InApp): void {
  if (tried || faked() || (app !== 'kakao' && app !== 'line')) return;
  tried = true;
  openOutside(app);
}

/** Copy the link (for pasting into Safari/Chrome). */
export async function copyLink(url = location.href): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    const t = document.createElement('textarea');
    t.value = url;
    t.style.position = 'fixed';
    t.style.opacity = '0';
    document.body.append(t);
    t.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    t.remove();
    return ok;
  }
}
