// New patch → tell the player and reload (user 2026-12-03: "패치되면 유저들에게 패치 내역이 있습니다 하고 자동
// 새로고침"), and the lobby's update notes (src/config/changelog.ts).
//
// The game asks version.json every 30 s while it is on screen (and when it comes back to it); when the build id there differs from its own,
// a banner says a patch is out and the page reloads a few seconds later. Never in the middle of a fight, a
// roulette or a cutscene: it waits until the player is back in the lobby, forge or evening. The save lives in
// the browser and is written on every action, so a reload loses nothing.
import Phaser from 'phaser';
import { CHANGELOG, LATEST_CHANGE } from '../config/changelog';

declare const __BUILD_ID__: string;

/** Screens where a reload would cut something short. */
const BUSY = ['Night', 'Roulette', 'KingWrath', 'Story', 'Modal', 'Perk', 'Card', 'GameOver'];
const SEEN_KEY = 'ftn.changelogSeen';
const PATCH_OUT = '🔧 새 패치가 있습니다';
const CLOSE = '닫기';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const CSS = `
.pt-bar { position: fixed; left: 50%; top: max(12px, env(safe-area-inset-top)); transform: translateX(-50%); z-index: 40;
  background: #2a1608; border: 2px solid #e2a54a; border-radius: 14px; padding: 12px 18px; color: #ffe7b0;
  font: 700 15px "Noto Sans KR", sans-serif; box-shadow: 0 8px 30px #000a; text-align: center; max-width: calc(100vw - 32px); }
.pt-bar b { color: #ffd27a; font-size: 17px; display: block; margin-bottom: 2px; }
.pt-back { position: fixed; inset: 0; z-index: 30; background: #000b; display: grid; place-items: center; }
.pt-card { width: min(560px, calc(100vw - 32px)); max-height: calc(100dvh - 48px); overflow: auto; padding: 20px 22px;
  border-radius: 16px; background: linear-gradient(#1d130b, #120b06); border: 2px solid #8a6430; color: #f1e3c4;
  font: 500 15px "Noto Sans KR", sans-serif; box-shadow: 0 20px 60px #000c; }
.pt-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
.pt-title { font: 800 24px Cinzel, "Noto Sans KR", serif; color: #ffd27a; }
.pt-x { background: none; border: 0; color: #bfae8c; font-size: 30px; cursor: pointer; line-height: 1; }
.pt-day { margin: 16px 0 6px; color: #e2a54a; font-weight: 900; font-size: 16px; border-bottom: 1px solid #4a3420; padding-bottom: 4px; }
.pt-entry { margin: 8px 0 12px; }
.pt-time { display: inline-block; min-width: 46px; color: #9a8a70; font-weight: 700; font-size: 13px; }
.pt-name { color: #ffe7b0; font-weight: 900; }
.pt-new { margin-left: 6px; background: #c0391b; color: #fff; border-radius: 6px; padding: 1px 6px; font-size: 11px; font-weight: 900; }
.pt-entry ul { margin: 4px 0 0 0; padding-left: 20px; }
.pt-entry li { margin: 3px 0; line-height: 1.45; }
`;
let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const s = document.createElement('style');
  s.textContent = CSS;
  document.head.append(s);
}

function seen(): string {
  try {
    return localStorage.getItem(SEEN_KEY) ?? '';
  } catch {
    return '';
  }
}

/** The lobby's update notes, by day and time; entries newer than what this device saw are marked NEW. */
export function openChangelog() {
  style();
  document.querySelector('.pt-back')?.remove();
  // a 'seen' mark that is no entry's time any more (times were corrected on 2026-12-03) marks only the newest NEW
  const raw = seen();
  const last = !raw || CHANGELOG.some((e) => e.at === raw) ? raw : (CHANGELOG[1]?.at ?? '');
  const back = document.createElement('div');
  back.className = 'pt-back';
  const days = new Map<string, typeof CHANGELOG[number][]>();
  for (const e of CHANGELOG) {
    const d = e.at.slice(0, 10);
    if (!days.has(d)) days.set(d, []);
    days.get(d)!.push(e);
  }
  const dayName = (d: string) => {
    const [, m, dd] = d.split('-').map(Number);
    return `${m}월 ${dd}일`;
  };
  const title = '📜 업데이트 내역';
  back.innerHTML = `<div class="pt-card">
    <div class="pt-head"><div class="pt-title">${title}</div><button class="pt-x" aria-label="${CLOSE}">×</button></div>
    ${[...days.entries()]
      .map(
        ([d, list]) => `<div class="pt-day">${dayName(d)}</div>${list
          .map(
            (e) => `<div class="pt-entry"><span class="pt-time">${e.at.slice(11)}</span><span class="pt-name">${esc(e.title)}</span>${
              !last || e.at > last ? '<span class="pt-new">NEW</span>' : ''
            }<ul>${e.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`,
          )
          .join('')}`,
      )
      .join('')}
  </div>`;
  document.body.append(back);
  const close = () => back.remove();
  back.querySelector('.pt-x')!.addEventListener('click', close);
  back.addEventListener('click', (e) => e.target === back && close());
  try {
    localStorage.setItem(SEEN_KEY, LATEST_CHANGE);
  } catch {
    /* ignore */
  }
}

/** True once: there is a note newer than the one this device last opened (the lobby opens the list then). */
export function hasUnseenChanges(): boolean {
  const last = seen();
  if (!last) {
    // first launch ever: nothing to catch up on; remember where we are
    try {
      localStorage.setItem(SEEN_KEY, LATEST_CHANGE);
    } catch {
      /* ignore */
    }
    return false;
  }
  return LATEST_CHANGE !== last;
}

/** Poll version.json; when a new build is out, announce it and reload as soon as nothing is being played out. */
export function watchPatches(game: Phaser.Game) {
  const own = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : '';
  let found = false;
  const check = async () => {
    if (found || document.visibilityState !== 'visible') return;
    try {
      const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) return; // dev server: no version.json
      const v = (await r.json()) as { build?: string };
      if (v.build && own && v.build !== own) {
        found = true;
        announce(game);
      }
    } catch {
      /* offline */
    }
  };
  // soon after launch, every 30 s, and whenever the game comes back to the screen (a phone app resumed from
  // the background fires pageshow / focus rather than a timer; 2026-12-03: "자동 새로고침이 안 돼")
  window.setTimeout(() => void check(), 5_000);
  window.setInterval(() => void check(), 30_000);
  document.addEventListener('visibilitychange', () => void check());
  window.addEventListener('focus', () => void check());
  window.addEventListener('pageshow', () => void check());
}

function announce(game: Phaser.Game) {
  style();
  const bar = document.createElement('div');
  bar.className = 'pt-bar';
  document.body.append(bar);
  let left = 5;
  const busy = () => game.scene.getScenes(true).some((s) => BUSY.includes(s.sys.settings.key));
  const tick = () => {
    if (busy()) {
      bar.innerHTML = `<b>${PATCH_OUT}</b>${'지금 하던 것을 마치면 새로고침됩니다'}`;
      left = 5;
    } else {
      bar.innerHTML = `<b>${PATCH_OUT}</b>${`${left}초 후 새로고침 · 업데이트 내역은 로비에서`}`;
      if (left-- <= 0) {
        window.clearInterval(timer);
        location.reload();
      }
    }
  };
  const timer = window.setInterval(tick, 1000);
  tick();
}
