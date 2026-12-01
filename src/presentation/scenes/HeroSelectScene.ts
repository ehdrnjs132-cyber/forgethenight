// Who forges this run (user 2026-11-30: "게임 첫 시작시 3명 중 선택해서 플레이, 각자 능력은 확률 조금씩 다르게
// 보여주고 선택"). Three cards — picture, name, title and the odds she shifts — then on to `next`.
import Phaser from 'phaser';
import { bindMusic } from '../audio/bank';
import type { GameCore } from '../../core/game';
import { HEROES, type HeroId } from '../../config/heroes';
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

  constructor() {
    super('HeroSelect');
  }

  create(data: HeroSelectData) {
    const core = this.registry.get('core') as GameCore;
    const sfx = new Sfx();
    bindMusic(this, 'BGM-01', 'AMB-01');
    this.cards = [];
    this.picked = 'ruby';

    // the forge behind, dimmed
    const bgKey = PORTRAIT && this.textures.exists('art-forge_bg_portrait') ? 'art-forge_bg_portrait' : 'art-forge_bg';
    if (this.textures.exists(bgKey)) {
      const bg = this.add.image(W / 2, H / 2, bgKey);
      bg.setScale(Math.max(W / bg.width, H / bg.height));
    }
    this.add.rectangle(W / 2, H / 2, W, H, 0x07050a, 0.72);
    this.cameras.main.fadeIn(400, 0, 0, 0);

    const big = PORTRAIT ? 1.15 : 1;
    // four cards (2026-12-01, 레이): a 2 × 2 grid on phones, one row on wide screens; the button below,
    // everything centred on tall phones
    const cols = PORTRAIT ? 2 : 4;
    const rows = Math.ceil(HEROES.length / cols);
    const gap = PORTRAIT ? 16 : 20;
    const ch = PORTRAIT ? Math.min(500, Math.round((H - 440) / 2)) : 470;
    const gridH = rows * ch + (rows - 1) * gap;
    const top = PORTRAIT ? Math.max(190, Math.round((H - gridH - 170) / 2) + 40) : 132;
    label(this, W / 2, PORTRAIT ? top - 100 : 60, '누구와 함께 대장간을 지킬까?', 34 * big, C.goldHi, { display: true, weight: 900, origin: [0.5, 0.5] }).setStroke('#140a05', 7);
    label(this, W / 2, PORTRAIT ? top - 50 : 98, '견습생마다 강화 확률이 조금씩 다릅니다 · 이번 판 내내 함께합니다', 16 * big, C.text, { weight: 700, origin: [0.5, 0.5], align: 'center', wrap: W - 60 });

    const cw = PORTRAIT ? (W - 32 - gap * (cols - 1)) / cols : 280;
    const x0 = W / 2 - (cw * cols + gap * (cols - 1)) / 2;
    HEROES.forEach((h, i) => {
      const cx = x0 + cw / 2 + (i % cols) * (cw + gap);
      const root = this.add.container(cx, top + ch / 2 + Math.floor(i / cols) * (ch + gap));
      const plate = skinBox(this, 'panel', 0, 0, cw, ch, 26);
      plate?.setTint(0x6e5238);
      const frame = this.add.graphics();
      root.add([...(plate ? [plate] : []), frame]);
      // her own portrait (each in her own pose and mood, 2026-12-01); the duel picture as a fallback
      const card = `art-hero_card${h.suffix}`;
      const key = this.textures.exists(card) ? card : `art-hero_fist${h.suffix}`;
      let picBottom = -ch / 2 + 18 + ch * 0.5;
      if (this.textures.exists(key)) {
        const img = this.add.image(0, -ch / 2 + 18, key).setOrigin(0.5, 0);
        img.setScale(Math.min((cw - 16) / img.width, (ch * (PORTRAIT ? 0.52 : 0.6)) / img.height));
        root.add(img);
        picBottom = img.y + img.displayHeight;
        this.tweens.add({ targets: img, y: img.y - 6, duration: 1600 + i * 200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      const ny = picBottom + 36 * big;
      root.add(label(this, 0, ny, h.name, 30 * big, C.goldHi, { display: true, weight: 900, origin: [0.5, 0.5] }).setStroke('#140a05', 6));
      root.add(label(this, 0, ny + 38 * big, h.title, 15 * big, C.text, { weight: 700, origin: [0.5, 0.5], align: 'center', wrap: cw - 20 }));
      // the ability, on a little gold pill
      const ab = label(this, 0, ny + 84 * big, h.ability, 15 * big, 0x2a1606, { weight: 900, origin: [0.5, 0.5], align: 'center', wrap: cw - 36 });
      const pill = this.add.graphics();
      pill.fillStyle(0xf0c25a, 1).fillRoundedRect(-cw / 2 + 12, ab.y - ab.height / 2 - 8, cw - 24, ab.height + 16, 12);
      root.add([pill, ab]);
      const hit = this.add.zone(0, 0, cw, ch).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => {
        sfx.click();
        this.pick(h.id, cw, ch);
      });
      root.add(hit);
      this.cards.push({ id: h.id, root, frame });
    });
    this.pick('ruby', cw, ch);

    const by = PORTRAIT ? top + gridH + 80 : top + gridH + 60;
    new Button(this, W / 2, by, PORTRAIT ? 460 : 380, PORTRAIT ? 92 : 64, '이 견습생으로 시작', {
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

  /** The chosen card glows and lifts; the others settle back. */
  private pick(id: HeroId, cw: number, ch: number) {
    this.picked = id;
    for (const c of this.cards) {
      const on = c.id === id;
      c.frame.clear();
      if (on) c.frame.lineStyle(6, C.goldHi, 1).strokeRoundedRect(-cw / 2 - 3, -ch / 2 - 3, cw + 6, ch + 6, 26);
      this.tweens.killTweensOf(c.root);
      this.tweens.add({ targets: c.root, scale: on ? 1.04 : 0.96, alpha: on ? 1 : 0.72, duration: 200, ease: 'Back.easeOut' });
    }
  }
}
