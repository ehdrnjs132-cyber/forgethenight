// Who forges this run (user 2026-11-30: "게임 첫 시작시 3명 중 선택해서 플레이, 각자 능력은 확률 조금씩 다르게
// 보여주고 선택"). Three cards — picture, name, title and the odds she shifts — then on to `next`.
import Phaser from 'phaser';
import { bindMusic } from '../audio/bank';
import type { GameCore } from '../../core/game';
import { HEROES, HERO_BY_ID, STATS, statText, type HeroId } from '../../config/heroes';
import { C, H, W, label } from '../theme';
import { Button } from '../ui/button';
import { Sfx } from '../audio/sfx';
import { PORTRAIT } from '../layout';
import { skinBox } from '../ui/skin';

export interface HeroSelectData {
  /** Where to go once she is chosen (the first-time story, or the forge). */
  next: 'Story' | 'Forge';
}

export class HeroSelectScene extends Phaser.Scene {
  private picked: HeroId = 'ruby';
  private cards: { id: HeroId; root: Phaser.GameObjects.Container; frame: Phaser.GameObjects.Graphics }[] = [];
  private sheet = { x: 0, y: 0, w: 0, h: 0, big: 1 };
  private sheetLayer: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('HeroSelect');
  }

  create(data: HeroSelectData) {
    const core = this.registry.get('core') as GameCore;
    const sfx = new Sfx();
    bindMusic(this, 'BGM-01', 'AMB-01');
    this.cards = [];
    this.picked = 'ruby';
    this.sheetLayer = null;

    // the forge behind, dimmed
    const bgKey = PORTRAIT && this.textures.exists('art-forge_bg_portrait') ? 'art-forge_bg_portrait' : 'art-forge_bg';
    if (this.textures.exists(bgKey)) {
      const bg = this.add.image(W / 2, H / 2, bgKey);
      bg.setScale(Math.max(W / bg.width, H / bg.height));
    }
    this.add.rectangle(W / 2, H / 2, W, H, 0x07050a, 0.72);
    this.cameras.main.fadeIn(400, 0, 0, 0);

    const big = PORTRAIT ? 1.15 : 1;
    // a character sheet (2026-12-03, user: "폴아웃처럼 캐릭터별로 확률을 막대로"): four portraits to pick from on
    // top, and the picked one's five stats as bars of ten pips, her special ability, and the start button below
    const gap = PORTRAIT ? 12 : 18;
    const cols = 4;
    const cw = PORTRAIT ? (W - 32 - gap * (cols - 1)) / cols : 230;
    const ch = PORTRAIT ? 300 : 248;
    // phones: the cards, the sheet and the button as one block, centred in the tall screen
    const sheetH = PORTRAIT ? 80 + 5 * 52 + 10 + 110 + 24 : 226;
    const top = PORTRAIT ? Math.max(170, Math.round((H - (ch + 26 + sheetH + 120)) / 2) + 40) : 118;
    label(this, W / 2, PORTRAIT ? top - 90 : 46, '누구와 함께 대장간을 지킬까?', 34 * big, C.goldHi, { display: true, weight: 900, origin: [0.5, 0.5] }).setStroke('#140a05', 7);
    label(this, W / 2, PORTRAIT ? top - 44 : 84, '견습생마다 능력치와 특별 능력이 다릅니다 · 이번 판 내내 함께합니다', 16 * big, C.text, { weight: 700, origin: [0.5, 0.5], align: 'center', wrap: W - 60 });

    const x0 = W / 2 - (cw * cols + gap * (cols - 1)) / 2;
    HEROES.forEach((h, i) => {
      const cx = x0 + cw / 2 + i * (cw + gap);
      const root = this.add.container(cx, top + ch / 2);
      const plate = skinBox(this, 'panel', 0, 0, cw, ch, 22);
      plate?.setTint(0x6e5238);
      const frame = this.add.graphics();
      root.add([...(plate ? [plate] : []), frame]);
      const card = `art-hero_card${h.suffix}`;
      const key = this.textures.exists(card) ? card : `art-hero_fist${h.suffix}`;
      if (this.textures.exists(key)) {
        const img = this.add.image(0, -ch / 2 + 12, key).setOrigin(0.5, 0);
        img.setScale(Math.min((cw - 12) / img.width, (ch - 70) / img.height));
        root.add(img);
        this.tweens.add({ targets: img, y: img.y - 5, duration: 1600 + i * 200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      root.add(label(this, 0, ch / 2 - 30, h.name, 26 * big, C.goldHi, { display: true, weight: 900, origin: [0.5, 0.5] }).setStroke('#140a05', 6));
      const hit = this.add.zone(0, 0, cw, ch).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => {
        sfx.click();
        this.pick(h.id, cw, ch);
      });
      root.add(hit);
      this.cards.push({ id: h.id, root, frame });
    });

    // the sheet
    const sw = PORTRAIT ? W - 32 : 960;
    const sy = top + ch + (PORTRAIT ? 26 : 20);
    const sh = sheetH;
    this.sheet = { x: W / 2 - sw / 2, y: sy, w: sw, h: sh, big };
    this.pick('ruby', cw, ch);

    const by = PORTRAIT ? sy + sh + 66 : sy + sh + 36;
    new Button(this, W / 2, by, PORTRAIT ? 460 : 380, PORTRAIT ? 92 : 60, '이 견습생으로 시작', {
      variant: 'gold',
      size: PORTRAIT ? 32 : 26,
      onClick: () => {
        core.dispatch({ type: 'SET_HERO', hero: this.picked });
        this.cameras.main.fadeOut(300, 0, 0, 0);
        this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () =>
          data.next === 'Story' ? this.scene.start('Story', { next: 'Forge' }) : this.scene.start('Forge'),
        );
      },
    });
  }

  /** The chosen card glows and lifts; the others settle back; the sheet shows her stats. */
  private pick(id: HeroId, cw: number, ch: number) {
    this.picked = id;
    for (const c of this.cards) {
      const on = c.id === id;
      c.frame.clear();
      if (on) c.frame.lineStyle(5, C.goldHi, 1).strokeRoundedRect(-cw / 2 - 3, -ch / 2 - 3, cw + 6, ch + 6, 22);
      this.tweens.killTweensOf(c.root);
      this.tweens.add({ targets: c.root, scale: on ? 1.04 : 0.94, alpha: on ? 1 : 0.6, duration: 200, ease: 'Back.easeOut' });
    }
    this.drawSheet(HERO_BY_ID[id]);
  }

  /** Name and title, five stat bars (ten pips each) with what they do, and the special ability. */
  private drawSheet(h: (typeof HEROES)[number]) {
    this.sheetLayer?.destroy();
    const { x, y, w, h: sh, big } = this.sheet;
    const L = this.add.container(0, 0);
    this.sheetLayer = L;
    const bg = this.add.graphics();
    bg.fillStyle(0x0d0906, 0.9).fillRoundedRect(x, y, w, sh, 16);
    bg.lineStyle(2, 0x8a6430, 1).strokeRoundedRect(x, y, w, sh, 16);
    L.add(bg);
    const pad = 22;
    L.add(label(this, x + pad, y + 30, `${h.name}  ·  ${h.title}`, 22 * big, C.goldHi, { weight: 900, origin: [0, 0.5] }));
    // stats on the left (portrait: full width), the special on the right (portrait: under them)
    const statsW = PORTRAIT ? w - pad * 2 : w * 0.6;
    const rowH = PORTRAIT ? 52 : 32;
    const r0 = y + (PORTRAIT ? 80 : 62);
    const nameW = PORTRAIT ? 80 : 70;
    const fxW = PORTRAIT ? 190 : 150;
    const pipsW = statsW - nameW - fxW - 16;
    const pip = (pipsW - 9 * 4) / 10;
    STATS.forEach((st, i) => {
      const v = h.stats[st.id];
      const ry = r0 + i * rowH;
      L.add(label(this, x + pad, ry, st.name, 18 * big, C.text, { weight: 900, origin: [0, 0.5] }));
      const g = this.add.graphics();
      for (let k = 0; k < 10; k++) {
        const px = x + pad + nameW + k * (pip + 4);
        const on = k < v;
        g.fillStyle(on ? (v > 5 ? 0xf0c25a : v < 5 ? 0xb0663a : 0xd8c59a) : 0x2a2018, 1).fillRoundedRect(px, ry - 9, pip, 18, 4);
      }
      L.add(g);
      const fx = statText(st.id, v);
      // care and calm print the change to destroy / down: a minus there is good
      const col = fx === '±0' ? C.mute : (st.id === 'care' || st.id === 'calm' ? fx.startsWith('−') : fx.startsWith('+')) ? 0x8fe07a : 0xe07a5a;
      L.add(label(this, x + pad + nameW + pipsW + 12, ry, `${st.what} ${fx}`, 14 * big, col, { weight: 900, origin: [0, 0.5] }));
    });
    // the special ability
    const spX = PORTRAIT ? x + pad : x + w * 0.62;
    const spY = PORTRAIT ? r0 + STATS.length * rowH + 10 : y + 62;
    const spW = PORTRAIT ? w - pad * 2 : w * 0.38 - pad;
    const spH = PORTRAIT ? 110 : sh - 84;
    const box = this.add.graphics();
    box.fillStyle(0x2a1606, 1).fillRoundedRect(spX, spY, spW, spH, 12);
    box.lineStyle(2, 0xf0c25a, 1).strokeRoundedRect(spX, spY, spW, spH, 12);
    L.add(box);
    L.add(label(this, spX + spW / 2, spY + 26, '★ 특별 능력', 15 * big, 0xf0c25a, { weight: 900, origin: [0.5, 0.5] }));
    L.add(label(this, spX + spW / 2, spY + (PORTRAIT ? 56 : 62), h.special.name, 22 * big, C.goldHi, { weight: 900, origin: [0.5, 0.5] }));
    L.add(label(this, spX + spW / 2, spY + (PORTRAIT ? 88 : 104), h.special.desc, 15 * big, C.text, { weight: 700, origin: [0.5, 0.5], align: 'center', wrap: spW - 20 }));
    L.setAlpha(0);
    this.tweens.add({ targets: L, alpha: 1, duration: 180 });
  }
}
