// Screen orientation for this session (user decision 2026-11-19: phones get a portrait version,
// PC stays landscape). Decided once at boot; the game canvas is 720×1280 in portrait, 1280×720 otherwise.
//
// Phones and tablets (touch-first screens) get portrait; PC keeps landscape. `?portrait` and
// `?landscape` force one or the other for testing.

function detect(): boolean {
  if (typeof window === 'undefined') return false;
  const q = new URLSearchParams(window.location.search);
  if (q.has('landscape')) return false;
  if (q.has('portrait')) return true;
  // 2026-11-30: a friend's iPhone got the wide PC layout. Some in-app browsers (and iPads in desktop mode)
  // do not report a coarse pointer, so any touch screen, or any window taller than it is wide, is portrait.
  const coarse = window.matchMedia?.('(pointer: coarse)').matches === true;
  const touch = (navigator.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in window;
  const tall = window.innerHeight > window.innerWidth;
  return coarse || (touch && tall) || /iPhone|iPod|Android.+Mobile/i.test(navigator.userAgent);
}

export const PORTRAIT = detect();

/**
 * Portrait canvas height: 720 wide, as tall as the phone's own shape (9:16 up to about 9:21), so a tall
 * phone gets no black bands. Layouts anchor their lower block to the bottom using `H - 1280`.
 */
export function portraitHeight(): number {
  if (typeof window === 'undefined') return 1280;
  // the game box sits inside the safe area (index.html #game), so measure that box, not the whole screen
  const box = document.getElementById('game')?.getBoundingClientRect();
  const w = box && box.width > 0 ? box.width : window.innerWidth;
  const h = box && box.height > 0 ? box.height : window.innerHeight;
  const ratio = h / Math.max(1, w);
  return Math.round(Math.min(1600, Math.max(1280, 720 * ratio)));
}
