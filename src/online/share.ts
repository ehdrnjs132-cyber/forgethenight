// Sharing today's best piece (user 2026-12-01: "오늘의 최고 작품 … 카카오톡으로 공유, 공유 링크 포함").
//
// 1. KakaoTalk via the Kakao JavaScript SDK (`Kakao.Share.sendDefault`, a feed card) when a JavaScript key
//    is configured (VITE_KAKAO_JS_KEY at build time) and the SDK loads. The key's app must list this
//    page's origin under 플랫폼 › Web › 사이트 도메인, or Kakao refuses the card.
// 2. Otherwise the system share sheet (`navigator.share`): on phones KakaoTalk is one of its choices.
// 3. Otherwise the link (with a one-line brag) goes to the clipboard and the caller shows a toast.
//
// The SDK is loaded ahead of time (`prepareKakao` when the evening opens): loading it on the tap would
// spend the tap's user activation, and the browser then blocks the KakaoTalk pop-up on PC.

import { swordFormIndex } from '../config/swordNames';
import { t } from '../i18n';

const SDK_URL = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js';

/** The Kakao JavaScript key, or '' when none is configured. */
export function kakaoKey(): string {
  const k = (import.meta.env.VITE_KAKAO_JS_KEY as string | undefined) ?? '';
  return k.trim();
}

export interface ShareCard {
  title: string;
  description: string;
  /** Absolute http(s) URL of a PNG/JPG Kakao's servers can fetch. */
  imageUrl: string;
  /** The game's address (no query string: test slots and flags stay private). */
  url: string;
}

export type ShareResult = 'kakao' | 'native' | 'copied' | 'cancelled' | 'failed';

interface KakaoSdk {
  init(key: string): void;
  isInitialized(): boolean;
  Share: { sendDefault(settings: unknown): void };
}

declare global {
  interface Window {
    Kakao?: KakaoSdk;
  }
}

let loading: Promise<KakaoSdk | null> | null = null;

/** Loads and initialises the Kakao SDK once; resolves null without a key or when it fails to load. */
export function prepareKakao(): Promise<KakaoSdk | null> {
  const key = kakaoKey();
  if (!key || typeof document === 'undefined') return Promise.resolve(null);
  if (loading) return loading;
  loading = new Promise<KakaoSdk | null>((resolve) => {
    const ready = () => {
      const K = window.Kakao;
      if (!K) return resolve(null);
      try {
        if (!K.isInitialized()) K.init(key);
        resolve(K);
      } catch {
        resolve(null);
      }
    };
    if (window.Kakao) return ready();
    const s = document.createElement('script');
    s.src = SDK_URL;
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.onload = ready;
    s.onerror = () => {
      loading = null; // try again next evening
      resolve(null);
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** The SDK if it is already loaded and initialised (synchronous, so the tap's activation is kept). */
function kakaoNow(): KakaoSdk | null {
  const K = typeof window !== 'undefined' ? window.Kakao : undefined;
  try {
    return kakaoKey() && K?.isInitialized() ? K : null;
  } catch {
    return null;
  }
}

/** The deployed game: the card's link and picture when playing on this computer. */
export const PUBLIC_GAME_URL = 'https://forge-the-night.onrender.com/';

/**
 * The page's own address without query or hash: the link the card opens. On this computer (localhost,
 * 127.0.0.1) the deployed game instead: Kakao refuses local addresses in its 웹 도메인 list (user 2026-12-01,
 * "시스템에 예약된 URL 호스트입니다"), so a local link would fail with error 4019, and a friend could not open it.
 */
export function gameUrl(loc: { origin: string; pathname: string; hostname?: string } = location): string {
  const host = loc.hostname ?? new URL(loc.origin).hostname;
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host)) return PUBLIC_GAME_URL;
  return loc.origin + loc.pathname;
}

/**
 * The card's picture: an 800×400 share card of the weapon, published with the game
 * (public/assets/share/<cls>_<element>.png, made by tools/art/gen-share-cards.ts), so Kakao's servers fetch
 * it from the deployed site with no upload. The bare weapon PNGs are long strips (a spear is 7:1) and Kakao
 * showed only their middle (user 2026-12-01). Unknown kinds get the game icon.
 * (Played locally, `base` is already the deployed game, so the picture comes from there too.)
 */
export function shareImageUrl(look: ShareLook, base: string): string {
  return new URL(shareImagePath(look) ?? 'icons/icon-512.png', base).href;
}

/** What the card shows: the weapon as it looks right now (its form for the level, or the king's line). */
export interface ShareLook {
  cls: string;
  element: string;
  level?: number;
  special?: string;
}

/** Form pictures with a share card (tools/art/gen-share-forms.ts): 30 sword forms per element, 50 per king's line. */
const SWORD_FORM_CARDS = 30;
const SPECIAL_FORM_CARDS = 50;
const nn = (i: number) => String(i).padStart(2, '0');

/**
 * The card for the weapon's own form (2026-12-02, user: "어떤 레벨 검이든 레벨 1 이미지로밖에 안 가네, 현재 가지고 있는
 * 검 이미지 그대로"): the king's dog / snake line by level, a sword by its form for the level, else the old
 * class × element card.
 */
export function shareImagePath(look: ShareLook): string | null {
  const lv = Math.max(0, Math.floor(look.level ?? 0));
  if (look.special === 'dog' || look.special === 'snake') return `assets/share/${look.special}_${nn(Math.min(lv, SPECIAL_FORM_CARDS - 1))}.jpg`;
  const el = /^(fire|earth|lightning|water|ice)$/.test(look.element);
  if (look.cls === 'sword' && el && look.level !== undefined) return `assets/share/sword_${look.element}_${nn(Math.min(swordFormIndex(lv), SWORD_FORM_CARDS - 1))}.jpg`;
  const known = /^(sword|spear|axe)$/.test(look.cls) && el;
  return known ? `assets/share/${look.cls}_${look.element}.png` : null;
}

/** The share cards' size, so Kakao shows the whole 2:1 picture instead of cropping it. */
export const SHARE_IMAGE = { width: 800, height: 400 };

/** The feed template for `Kakao.Share.sendDefault`. */
export function kakaoFeed(card: ShareCard) {
  const link = { mobileWebUrl: card.url, webUrl: card.url };
  return {
    objectType: 'feed',
    content: {
      title: t(card.title),
      description: t(card.description),
      imageUrl: card.imageUrl,
      // the icon fallback is square; the share cards are 2:1
      ...(card.imageUrl.includes('/assets/share/') ? { imageWidth: SHARE_IMAGE.width, imageHeight: SHARE_IMAGE.height } : {}),
      link,
    },
    buttons: [{ title: t('나도 강화하러 가기'), link }],
  };
}

/** The one-line brag that goes with the link outside KakaoTalk. */
export function shareText(card: ShareCard): string {
  return `${t(card.title)} — ${t(card.description)}`;
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // older browsers / no permission: the hidden-textarea way
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/** Shares the card: KakaoTalk, else the share sheet, else the clipboard. Call straight from the tap. */
export async function shareCard(card: ShareCard): Promise<ShareResult> {
  const K = kakaoNow();
  if (K) {
    try {
      K.Share.sendDefault(kakaoFeed(card));
      return 'kakao';
    } catch {
      /* fall through to the share sheet */
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: t(card.title), text: shareText(card), url: card.url });
      return 'native';
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return 'cancelled';
      /* not allowed here: copy instead */
    }
  }
  return (await copy(`${shareText(card)}\n${card.url}`)) ? 'copied' : 'failed';
}
