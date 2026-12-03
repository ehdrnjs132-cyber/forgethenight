// Gifts for particular players (server/gifts.js, 2026-12-02): taken into the current run once the game is
// open and signed in, then a small notice over the screen.
import type { GameCore } from '../core/game';
import { claimGift, fetchGifts, type Gift } from './account';
import { t } from '../i18n';

let busy = false;

export async function deliverGifts(core: GameCore): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    const gifts = await fetchGifts().catch(() => [] as Gift[]);
    for (const g of gifts) {
      const before = core.records.gifts ?? [];
      if (!before.includes(g.id)) {
        core.dispatch({ type: 'GIFT', id: g.id, godHammer: g.godHammer, gold: g.gold });
        showNotice(g);
      }
      // taken (now or on an earlier visit whose claim did not reach the server): claimed
      await claimGift(g.id).catch(() => undefined);
    }
  } finally {
    busy = false;
  }
}

function showNotice(g: Gift) {
  if (typeof document === 'undefined') return;
  const box = document.createElement('div');
  box.style.cssText =
    'position:fixed;left:50%;top:18%;transform:translateX(-50%);z-index:60;max-width:min(88vw,420px);padding:18px 22px;' +
    'background:#1a120b;border:2px solid #e9b65c;border-radius:14px;color:#f1e6d2;font:700 16px "Noto Sans KR",sans-serif;' +
    'text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.6);line-height:1.5';
  const title = document.createElement('div');
  title.textContent = t('🎁 선물이 도착했습니다');
  title.style.cssText = 'color:#ffe2a0;font-size:20px;font-weight:900;margin-bottom:6px';
  const what = document.createElement('div');
  const parts: string[] = [];
  if (g.godHammer) parts.push(t(`⚡ 신의 망치 ×${g.godHammer}`));
  if (g.gold) parts.push(`💰 +${g.gold.toLocaleString()}G`);
  what.textContent = parts.join('  ·  ');
  const note = document.createElement('div');
  if (g.note) note.textContent = t(g.note);
  note.style.cssText = 'color:#c9bfae;font-size:14px;font-weight:400;margin-top:6px';
  const ok = document.createElement('button');
  ok.type = 'button';
  ok.textContent = t('확인');
  ok.style.cssText = 'margin-top:12px;padding:8px 28px;border-radius:10px;border:1px solid #ffe2a0;background:#c98a2e;color:#1a0f05;font:900 16px "Noto Sans KR",sans-serif;cursor:pointer';
  ok.onclick = () => box.remove();
  box.append(title, what, note, ok);
  document.body.appendChild(box);
}
