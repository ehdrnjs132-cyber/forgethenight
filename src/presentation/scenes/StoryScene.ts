// Dialogue cutscenes (user requests 2026-11-27; lines in config/story.ts). The first-time story by
// default; the merchant's visits pass their own lines and play over the paused forge (`overlay`).
// Scene 1 at night: the king (the same code-drawn king as the wrath scene) says why he collects rent.
// Scene 2 in the morning: the merchant Morr explains enhancing, selling, the skill tree at night and
// the rent D-day. One sentence at a time in a dialogue box; click / Space / Enter: it fades and the next one comes.
// 「건너뛰기」 or Esc ends it. Then "DAY 1" and the forge.
import Phaser from 'phaser';
import { bindMusic } from '../audio/bank';
import type { GameCore } from '../../core/game';
import { SPEAKER_NAME, STORY, STORY_SEEN_ID, type Beat, type StoryLine } from '../../config/story';
import { C, DISPLAY, FONT, H, W, label } from '../theme';
import { Button } from '../ui/button';
import { Sfx } from '../audio/sfx';
import { PORTRAIT } from '../layout';
import { RENT } from '../../config/economy';
import { drawKing, type KingParts } from '../fx/kingArt';
import { KINGDOM_MAP } from '../../config/worldMap';

export interface StoryData {
  /** Scene to start afterwards (or, with `overlay`, the paused scene to resume). */
  next: string;
  /** Lines to play; the first-time story when absent. */
  lines?: readonly StoryLine[];
  /** Record id marked as watched at the end (the first-time story uses STORY_SEEN_ID). */
  seenId?: string;
  /** Played over a paused scene (the merchant's visit): no "DAY 1", resume `next` at the end. */
  overlay?: boolean;
  /** Start in daylight (no night opening). */
  morning?: boolean;
  /** Called once when it ends (played to the end or skipped). */
  onDone?: () => void;
  /** The king is already in the room (it carries on from his visit): no door bursting open again. */
  kingPresent?: boolean;
  /** Instead of resuming `next`: call this at the end (it opens the next screen itself) with the screen dark. */
  then?: () => void;
  /** Over another picture (the world map): no forge behind it, only a light shade. */
  noBackdrop?: boolean;
}

const BOX = PORTRAIT ? { x: 24, w: W - 48, h: 250, y: H - 280 } : { x: 120, w: W - 240, h: 170, y: H - 196 };
const NAME_COLOR: Record<string, number> = { king: 0xff5a4a, me: 0x9ad0ff, morr: C.goldHi, gambler: 0xb48cff, narration: C.mute };

export class StoryScene extends Phaser.Scene {
  private next = 'Forge';
  private lines: readonly StoryLine[] = STORY;
  private opts: StoryData = { next: 'Forge' };
  private index = -1;
  private done = false;
  private sfx = new Sfx();
  private night!: Phaser.GameObjects.Rectangle;
  private morningTint!: Phaser.GameObjects.Rectangle;
  private glow!: Phaser.GameObjects.Graphics;
  private king!: KingParts;
  private kingBg: Phaser.GameObjects.Image | null = null;
  private kingScale = 1;
  private morr: Phaser.GameObjects.Image | null = null;
  /** The gambler's portrait (2026-11-30), in when he first speaks. */
  private gambler: Phaser.GameObjects.Image | null = null;
  private nameTag!: Phaser.GameObjects.Container;
  private nameText!: Phaser.GameObjects.Text;
  private nameBg!: Phaser.GameObjects.Graphics;
  private body_!: Phaser.GameObjects.Text;
  private topic!: Phaser.GameObjects.Container;
  private topicText!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;

  constructor() {
    super('Story');
  }

  create(data: StoryData) {
    const who = new Set((data?.lines ?? []).map((l) => l.speaker));
    bindMusic(this, !data?.lines || who.has('king') ? 'BGM-05' : who.has('gambler') ? 'BGM-07' : who.has('morr') ? 'BGM-06' : undefined);
    this.opts = data ?? { next: 'Forge' };
    this.next = this.opts.next ?? 'Forge';
    this.lines = this.opts.lines ?? STORY;
    this.index = -1;
    this.done = false;
    this.morr = null;
    this.gambler = null;
    this.stampObj = null;
    this.switching = false;
    this.table = [];

    // the forge behind everything; night over it first, a warm morning later
    const bgKey = this.textures.exists('art-forge_rack_bg') ? 'art-forge_rack_bg' : 'art-forge_bg';
    if (this.textures.exists(bgKey) && !this.opts.noBackdrop) {
      const bg = this.add.image(W / 2, H / 2, bgKey);
      bg.setScale(Math.max(W / bg.width, H / bg.height));
    }
    this.morningTint = this.add.rectangle(W / 2, H / 2, W, H, 0xffb36a, 0).setBlendMode(Phaser.BlendModes.ADD);
    this.night = this.add.rectangle(W / 2, H / 2, W, H, 0x05030a, this.opts.noBackdrop ? 0.35 : this.opts.morning ? 0.25 : 0.86);
    // when the king bursts in, the forge turns into his scene: door broken, red light, guards (2026-11-30)
    this.kingBg = null;
    if (this.textures.exists('art-king_bg')) {
      this.kingBg = this.add.image(W / 2, H / 2, 'art-king_bg').setAlpha(0);
      this.kingBg.setScale(Math.max(W / this.kingBg.width, H / this.kingBg.height));
    }
    if (this.opts.morning) this.morningTint.setAlpha(0.12);
    this.add.rectangle(W / 2, H / 2, W, H, 0, 0).setInteractive().on('pointerdown', () => this.advance());

    // the king, hidden until the door bursts open
    const k = Math.min(W / 1280, H / 720) * (PORTRAIT ? 0.95 : 0.62);
    this.kingScale = k;
    const kingY = PORTRAIT ? H * 0.52 : H * 0.6;
    this.glow = this.add.graphics().setAlpha(0);
    for (let i = 24; i >= 1; i--) this.glow.fillStyle(0x7a0808, 0.022).fillEllipse(W / 2, kingY - 160 * k, 240 * k + i * 48 * k, 200 * k + i * 36 * k);
    this.king = drawKing(this, W / 2, kingY);
    this.king.king.setScale(k * 0.85).setAlpha(0);
    if (this.opts.kingPresent) {
      const { king, rim, eyes, eyeGlow } = this.king;
      this.kingBg?.setAlpha(0.85);
      this.glow.setAlpha(1);
      king.setScale(k).setAlpha(1);
      eyes.setScale(eyes.scaleX, 1);
      eyeGlow.setAlpha(1);
      this.tweens.add({ targets: rim, alpha: { from: 0.6, to: 1 }, duration: 160, yoyo: true, repeat: -1 });
      this.tweens.add({ targets: eyeGlow, alpha: 0.55, duration: 420, yoyo: true, repeat: -1 });
    }

    this.buildBox();
    new Button(this, W - (PORTRAIT ? 100 : 90), PORTRAIT ? 50 : 34, PORTRAIT ? 170 : 150, PORTRAIT ? 52 : 40, '건너뛰기 ▶▶', {
      variant: 'ghost',
      size: PORTRAIT ? 17 : 15,
      sub: PORTRAIT ? undefined : 'Esc',
      onClick: () => this.finish(),
    }).setDepth(50);
    const kb = this.input.keyboard!;
    kb.on('keydown-SPACE', () => this.advance());
    kb.on('keydown-ENTER', () => this.advance());
    kb.on('keydown-ESC', () => this.finish());

    this.cameras.main.fadeIn(500, 0, 0, 0);
    this.time.delayedCall(500, () => this.advance());
  }

  private buildBox() {
    const g = this.add.graphics().setDepth(20);
    g.fillStyle(0x000000, 0.45).fillRoundedRect(BOX.x + 6, BOX.y + 8, BOX.w, BOX.h, 18);
    g.fillStyle(0x120c08, 0.94).fillRoundedRect(BOX.x, BOX.y, BOX.w, BOX.h, 18);
    g.lineStyle(3, 0x8a6a3a, 1).strokeRoundedRect(BOX.x, BOX.y, BOX.w, BOX.h, 18);
    g.lineStyle(1, 0xe9b65c, 0.3).strokeRoundedRect(BOX.x + 7, BOX.y + 7, BOX.w - 14, BOX.h - 14, 13);
    const big = PORTRAIT ? 1.2 : 1;
    // speaker name on a tab above the box
    this.nameBg = this.add.graphics();
    this.nameText = label(this, 0, 0, '', 20 * big, C.goldHi, { weight: 900, origin: [0, 0.5] });
    this.nameTag = this.add.container(BOX.x + 28, BOX.y).setDepth(21);
    this.nameTag.add([this.nameBg, this.nameText]);
    // one sentence at a time, centred in the box
    this.body_ = this.add
      .text(W / 2, BOX.y + BOX.h / 2, '', { fontFamily: FONT, fontSize: `${Math.round(26 * big)}px`, fontStyle: '700', color: '#fff4e2', align: 'center', lineSpacing: 10, wordWrap: { width: BOX.w - 90, useAdvancedWrap: true }, resolution: 2 })
      .setOrigin(0.5)
      .setDepth(21);
    this.hint = label(this, BOX.x + BOX.w - 26, BOX.y + BOX.h - 22, '클릭 · Space ▼', 13 * big, C.mute, { weight: 700, origin: [1, 0.5] }).setDepth(21);
    this.tweens.add({ targets: this.hint, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });
    // Morr's topic banner above the box
    const tg = this.add.graphics();
    this.topicText = label(this, 0, 0, '', 22 * big, 0x1a0f05, { weight: 900, origin: [0.5, 0.5] });
    this.topic = this.add.container(W / 2, BOX.y - (PORTRAIT ? 60 : 46)).setDepth(21).setAlpha(0);
    this.topic.add([tg, this.topicText]);
    this.topic.setData('g', tg);
  }

  /** Click: finish the line being typed, else go to the next one. */
  private advance() {
    if (this.done || this.switching) return;
    this.index++;
    const line = this.lines[this.index];
    if (!line) {
      this.finish();
      return;
    }
    this.sfx.either('STY-01', () => this.sfx.click());
    if (line.speaker !== 'narration') this.sfx.cue(`STY-03-${line.speaker}`);
    this.show(line);
  }

  private show(line: StoryLine) {
    if (this.stampObj && line.topic !== '④ 수금일') {
      const s = this.stampObj;
      this.stampObj = null;
      this.tweens.add({ targets: s, alpha: 0, duration: 300, onComplete: () => s.destroy() });
    }
    if (line.beat) this.beat(line.beat);
    if (line.speaker === 'gambler') this.gamblerIn();
    // name tab
    const name = SPEAKER_NAME[line.speaker];
    this.nameTag.setVisible(!!name);
    if (name) {
      const col = NAME_COLOR[line.speaker];
      this.nameText.setText(name).setColor(Phaser.Display.Color.IntegerToColor(col).rgba);
      const w = this.nameText.width + 40;
      const h = PORTRAIT ? 44 : 38;
      this.nameBg.clear().fillStyle(0x1e140c, 1).fillRoundedRect(-14, -h / 2, w, h, 10);
      this.nameBg.lineStyle(2, col, 1).strokeRoundedRect(-14, -h / 2, w, h, 10);
      this.nameText.setPosition(6, 0);
    }
    // topic banner (Morr's tips)
    const g = this.topic.getData('g') as Phaser.GameObjects.Graphics;
    if (line.topic) {
      const changed = this.topicText.text !== line.topic;
      this.topicText.setText(line.topic);
      const w = this.topicText.width + 60;
      const h = PORTRAIT ? 54 : 46;
      g.clear().fillStyle(0xe9b65c, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
      g.lineStyle(3, 0xffe7a8, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
      if (changed) {
        this.topic.setAlpha(0).setScale(0.7);
        this.tweens.add({ targets: this.topic, alpha: 1, scale: 1, duration: 260, ease: 'Back.easeOut' });
      }
    } else if (this.topic.alpha > 0) {
      this.tweens.add({ targets: this.topic, alpha: 0, duration: 200 });
      this.topicText.setText('');
    }
    // narration in grey italics, inner thoughts in light blue
    const color = line.speaker === 'narration' ? '#c9bfae' : line.speaker === 'me' ? '#d6ecff' : '#fff4e2';
    this.body_.setColor(color).setFontStyle(line.speaker === 'narration' ? 'italic 700' : '700');
    this.type(line.text);
  }

  /** One sentence per click: the last one fades away, the new one rises in (user 2026-11-27). */
  private type(text: string) {
    this.switching = true;
    this.hint.setVisible(false);
    const y = BOX.y + BOX.h / 2;
    this.tweens.killTweensOf(this.body_);
    this.tweens.add({
      targets: this.body_,
      alpha: 0,
      duration: this.body_.text ? 140 : 0,
      onComplete: () => {
        this.body_.setText(text).setY(y + 10);
        this.tweens.add({
          targets: this.body_,
          alpha: 1,
          y,
          duration: 240,
          ease: 'Cubic.easeOut',
          onComplete: () => {
            this.switching = false;
            this.hint.setVisible(true);
          },
        });
      },
    });
  }

  /**
   * The gambler slides in the first time he speaks: in the middle like Morr, or beside the king when the king is
   * there (the rescue at the collection), a little smaller and in front.
   */
  private gamblerIn() {
    if (this.gambler || !this.textures.exists('art-gambler')) return;
    // the king may be fading in on this very line (kingEnters)
    const withKing = this.king.king.alpha > 0.3 || this.tweens.isTweening(this.king.king);
    const x = withKing ? (PORTRAIT ? W * 0.78 : W * 0.76) : PORTRAIT ? W / 2 : W * 0.24;
    const img = this.add.image(x + 90, BOX.y + 14, 'art-gambler').setOrigin(0.5, 1).setDepth(12).setAlpha(0);
    // sized to the king and Morr (2026-11-30): a tall man a little shorter than the king
    img.setScale((PORTRAIT ? (withKing ? 540 : 560) : withKing ? 400 : 340) / img.height);
    // the king steps aside so the two stand side by side instead of overlapping
    if (withKing) this.tweens.add({ targets: this.king.king, x: PORTRAIT ? W / 2 - 80 : W / 2 - 120, duration: 600, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: img, x, alpha: 1, duration: 520, ease: 'Cubic.easeOut' });
    this.tweens.add({ targets: img, y: img.y - 4, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 600 });
    this.gambler = img;
  }

  /** A sentence is fading in or out: clicks wait for it. */
  private switching = false;

  private beat(b: Beat) {
    const { king, rim, eyes, eyeGlow, mouth } = this.king;
    const k = this.kingScale;
    switch (b) {
      case 'kingEnters':
        this.sfx.slam();
        this.cameras.main.shake(420, 0.016);
        this.cameras.main.flash(240, 120, 0, 0);
        this.glow.setAlpha(1);
        if (this.kingBg) this.tweens.add({ targets: this.kingBg, alpha: 0.85, duration: 380 });
        this.tweens.add({ targets: king, alpha: 1, scale: k, duration: 520, ease: 'Cubic.easeOut' });
        this.tweens.add({ targets: rim, alpha: { from: 0.6, to: 1 }, duration: 160, yoyo: true, repeat: -1 });
        this.time.delayedCall(600, () => {
          this.tweens.add({ targets: eyes, scaleY: 1, duration: 260, ease: 'Back.easeOut' });
          this.tweens.add({ targets: eyeGlow, alpha: 1, duration: 300 });
          this.tweens.add({ targets: eyeGlow, alpha: 0.55, duration: 420, yoyo: true, repeat: -1, delay: 300 });
        });
        break;
      case 'kingGrins':
        this.sfx.roar(1.2);
        this.tweens.add({ targets: mouth, alpha: 1, duration: 120 });
        this.cameras.main.shake(450, 0.014);
        this.cameras.main.flash(260, 170, 0, 0);
        this.tweens.add({ targets: king, scale: k * 1.12, y: king.y + 26 * k, duration: 1200, ease: 'Sine.easeIn' });
        break;
      case 'cards':
        this.layCards();
        break;
      case 'cardsFlip':
        this.flipCards();
        break;
      case 'perkCards':
        this.perkCards();
        break;
      case 'gamblerEnters': {
        // a card whirls in from the side and stops the blow; the king recoils, his glow dims
        this.sfx.slam();
        this.cameras.main.flash(220, 180, 140, 255);
        this.cameras.main.shake(260, 0.01);
        this.tweens.killTweensOf(king);
        this.tweens.add({ targets: king, scale: k * 0.94, y: king.y - 18 * k, duration: 380, ease: 'Back.easeOut' });
        this.tweens.add({ targets: this.glow, alpha: 0.55, duration: 400 });
        this.tweens.add({ targets: mouth, alpha: 0, duration: 200 });
        const cw = PORTRAIT ? 110 : 90;
        const card = this.textures.exists('art-card_back')
          ? this.add.image(-cw, H * 0.3, 'art-card_back').setDisplaySize(cw, cw * 1.45)
          : this.add.rectangle(-cw, H * 0.3, cw, cw * 1.45, 0x2a1640).setStrokeStyle(4, 0xb48cff);
        card.setDepth(16);
        this.tweens.add({
          targets: card,
          x: W / 2,
          y: PORTRAIT ? H * 0.4 : H * 0.42,
          angle: 720 + 14,
          duration: 420,
          ease: 'Cubic.easeOut',
          onComplete: () => {
            this.sfx.click();
            // it sticks for a moment between the king and you, then fades as the gambler takes the table
            this.tweens.add({ targets: card, alpha: 0, duration: 400, delay: 900, onComplete: () => card.destroy() });
          },
        });
        break;
      }
      case 'gamblerLeaves':
        if (this.gambler) this.tweens.add({ targets: this.gambler, alpha: 0, x: this.gambler.x + 80, duration: 700, ease: 'Sine.easeIn' });
        break;
      case 'execute': {
        // the blow: he looms, the room goes red, then dark; the game-over screen follows by itself
        this.sfx.roar(1.5);
        this.tweens.add({ targets: mouth, alpha: 1, duration: 120 });
        this.cameras.main.shake(600, 0.02);
        this.tweens.killTweensOf(king);
        this.tweens.add({ targets: king, scale: k * 1.3, y: king.y + 40 * k, duration: 900, ease: 'Cubic.easeIn' });
        const red = this.add.rectangle(W / 2, H / 2, W, H, 0x8a0000, 0).setDepth(30);
        const dark = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0).setDepth(31);
        this.tweens.add({ targets: red, fillAlpha: 0.6, duration: 450, delay: 500 });
        this.time.delayedCall(700, () => this.sfx.shriek());
        this.tweens.add({ targets: dark, fillAlpha: 1, duration: 800, delay: 1000 });
        this.time.delayedCall(2100, () => this.finish());
        break;
      }
      case 'kingLeaves':
        this.tweens.add({ targets: [king, this.glow, ...(this.kingBg ? [this.kingBg] : [])], alpha: 0, duration: 900, ease: 'Sine.easeIn' });
        break;
      case 'morning': {
        this.sfx.cue('STY-02');
        this.tweens.add({ targets: this.night, alpha: 0.25, duration: 1200 });
        this.tweens.add({ targets: this.morningTint, alpha: 0.12, duration: 1200 });
        if (!this.morr && this.textures.exists('art-morr')) {
          const x = PORTRAIT ? W / 2 : W * 0.24;
          this.morr = this.add.image(x - 80, BOX.y + 12, 'art-morr').setOrigin(0.5, 1).setDepth(10).setAlpha(0);
          // phones: as tall as a person in the forge painting (2026-11-30, was 0.8 ≈ 300 px)
          this.morr.setScale(PORTRAIT ? 520 / this.morr.height : 0.82);
          this.tweens.add({ targets: this.morr, x, alpha: 1, duration: 600, ease: 'Cubic.easeOut' });
        }
        break;
      }
      case 'worldmap':
        this.showWorldMap();
        break;
      case 'stamp': {
        // the same D-day the evening screen shows from now on
        const cx = PORTRAIT ? W / 2 : W * 0.62;
        const cy = PORTRAIT ? H * 0.3 : H * 0.36;
        const stamp = this.add.container(cx, cy).setDepth(30).setAngle(-8);
        const sg = this.add.graphics();
        sg.fillStyle(0x2a0808, 0.92).fillRoundedRect(-170, -90, 340, 180, 22);
        sg.lineStyle(6, 0xff3a2a, 1).strokeRoundedRect(-170, -90, 340, 180, 22);
        sg.lineStyle(2, 0xff3a2a, 0.6).strokeRoundedRect(-158, -78, 316, 156, 16);
        const head = label(this, 0, -54, '👑 왕의 수금까지', 20, 0xffb0a0, { weight: 900, origin: [0.5, 0.5] });
        const big = this.add
          .text(0, 12, `세금 D-${RENT.firstAfter}`, { fontFamily: DISPLAY, fontSize: '70px', fontStyle: '900', color: '#ff3a2a', stroke: '#000000', strokeThickness: 8, resolution: 2 })
          .setOrigin(0.5);
        stamp.add([sg, head, big]);
        stamp.setScale(2.4).setAlpha(0);
        this.tweens.add({
          targets: stamp,
          scale: 1,
          alpha: 1,
          duration: 240,
          ease: 'Back.easeOut',
          onComplete: () => {
            this.sfx.either('KNG-04', () => this.sfx.slam());
            this.cameras.main.shake(260, 0.012);
          },
        });
        this.stampObj = stamp; // stays while Morr talks about the D-day
        break;
      }
    }
  }

  /**
   * Morr's map to the royal castle (2026-12-01): it unrolls above the talk, then the road lights up from the
   * forge to each stage dot, ending on the gold treasury tower. It stays until the talk ends.
   */
  /**
   * Morr unrolls the kingdom map (2026-12-02, user: "상인이 지도 설명할 때 지도가 대사랑 안 맞아 — 1탄 지도라서, 왕국 지도
   * 보여 주면서"): the whole kingdom, the road drawn from the forge land by land up to the palace.
   */
  private showWorldMap() {
    const key = `art-${KINGDOM_MAP.image}`;
    if (!this.textures.exists(key)) {
      this.load.image(key, `assets/world/${KINGDOM_MAP.image}.jpg`);
      this.load.once(Phaser.Loader.Events.COMPLETE, () => this.textures.exists(key) && this.showWorldMap());
      this.load.start();
      return;
    }
    const top = PORTRAIT ? 70 : 24;
    const maxH = BOX.y - top - 24;
    const maxW = PORTRAIT ? W - 60 : W * 0.5;
    const img = this.add.image(0, 0, key);
    const k = Math.min(maxW / img.width, maxH / img.height);
    const w = img.width * k;
    const h = img.height * k;
    const cx = PORTRAIT ? W / 2 : W * 0.62;
    const cy = top + h / 2;
    const map = this.add.container(cx, cy).setDepth(25);
    img.setScale(k);
    const frame = this.add.graphics();
    frame.fillStyle(0x000000, 0.55).fillRoundedRect(-w / 2 - 8, -h / 2 - 8 + 10, w + 16, h + 16, 14);
    frame.fillStyle(0x3a2410, 1).fillRoundedRect(-w / 2 - 8, -h / 2 - 8, w + 16, h + 16, 14);
    frame.lineStyle(3, 0xe9b65c, 1).strokeRoundedRect(-w / 2 - 8, -h / 2 - 8, w + 16, h + 16, 14);
    map.add([frame, img]);
    const at = ([x, y]: [number, number]) => ({ x: (x - 0.5) * w, y: (y - 0.5) * h });
    const lands = KINGDOM_MAP.lands;
    const path = [at(KINGDOM_MAP.forge), ...lands.map((l) => at(l.at))];
    const road = this.add.graphics();
    map.add(road);
    const big = PORTRAIT ? 1.15 : 0.95;
    const home = this.add.container(path[0].x, path[0].y);
    home.add([this.add.circle(0, 0, 11 * big, 0xffd27a).setStrokeStyle(3, 0x2a1606), label(this, 0, -26 * big, '🔨 대장간', 14 * big, C.goldHi, { weight: 900, origin: [0.5, 0.5] }).setStroke('#140a05', 5)]);
    map.add(home);
    // unroll from the top
    map.setScale(1, 0.04).setAlpha(0);
    this.tweens.add({ targets: map, scaleY: 1, alpha: 1, duration: 650, ease: 'Cubic.easeOut' });
    this.sfx.either('STY-01', () => this.sfx.click());
    lands.forEach((l, i) => {
      const a = path[i];
      const b = path[i + 1];
      const last = i === lands.length - 1;
      this.time.delayedCall(800 + i * 420, () => {
        road.lineStyle(3.5 * big, 0xffe2a0, 0.9);
        const n = 9;
        for (let j = 0; j < n; j += 2) road.lineBetween(a.x + ((b.x - a.x) * j) / n, a.y + ((b.y - a.y) * j) / n, a.x + ((b.x - a.x) * (j + 1)) / n, a.y + ((b.y - a.y) * (j + 1)) / n);
        const dot = this.add.container(b.x, b.y);
        const r = (last ? 18 : 13) * big;
        const ring = this.add.circle(0, 0, r + 7, last ? 0xff4a3a : 0xffd27a, 0.35);
        const core = this.add.circle(0, 0, r, last ? 0xc0281e : 0xe9b65c).setStrokeStyle(3, 0x1a0c04);
        const num = label(this, 0, 1, last ? '👑' : String(l.n), (last ? 16 : 13) * big, last ? 0xffffff : 0x2a1606, { weight: 900, origin: [0.5, 0.5] });
        // names beside the dot, on the side with more room
        const right = l.at[0] < 0.55;
        const name = label(this, (right ? 1 : -1) * (r + 8), 0, l.name, 12 * big, last ? 0xffb0a0 : C.goldHi, { weight: 900, origin: [right ? 0 : 1, 0.5] }).setStroke('#140a05', 5);
        dot.add([ring, core, num, name]);
        map.add(dot);
        dot.setScale(0.2).setAlpha(0);
        this.tweens.add({ targets: dot, scale: 1, alpha: 1, duration: 300, ease: 'Back.easeOut' });
        this.tweens.add({ targets: ring, scale: 1.5, alpha: 0, duration: 1100, repeat: -1 });
        if (last) {
          this.cameras.main.shake(200, 0.006);
          this.sfx.either('KNG-04', () => this.sfx.slam());
        } else this.sfx.click();
      });
    });
  }

  private stampObj: Phaser.GameObjects.Container | null = null;
  private table: Phaser.GameObjects.Container[] = [];

  /** Two face-down cards for the gambler (O and X once they turn). */
  private layCards() {
    // with the king standing there, the cards go on the floor in front of him, not over his face
    const cy = this.king.king.alpha > 0.5 ? H * (PORTRAIT ? 0.66 : 0.7) : H * 0.36;
    const cw = PORTRAIT ? 150 : 130;
    const ch = cw * 1.45;
    [-1, 1].forEach((side, i) => {
      const c = this.add.container(W / 2 + side * (cw * 0.68), cy).setDepth(15);
      const g = this.add.graphics();
      g.fillStyle(0x2a1640, 1).fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 12);
      g.lineStyle(4, 0xb48cff, 1).strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 12);
      g.lineStyle(2, 0xb48cff, 0.4).strokeRoundedRect(-cw / 2 + 10, -ch / 2 + 10, cw - 20, ch - 20, 8);
      g.fillStyle(0xb48cff, 0.5).fillCircle(0, 0, cw * 0.18);
      const face = label(this, 0, 0, i === 0 ? 'O' : 'X', cw * 0.6, i === 0 ? 0x2bbf6a : 0xd03a3a, { weight: 900, display: true, origin: [0.5, 0.5] }).setVisible(false);
      c.add([g, face]);
      c.setData('g', g).setData('face', face).setData('w', cw).setData('h', ch);
      c.setAlpha(0).setY(cy + 80).setAngle(side * 6);
      this.tweens.add({ targets: c, alpha: 1, y: cy, duration: 420, delay: i * 140, ease: 'Back.easeOut' });
      this.table.push(c);
    });
    this.sfx.click();
  }

  private flipCards() {
    this.table.forEach((c, i) => {
      this.tweens.add({
        targets: c,
        scaleX: 0,
        duration: 160,
        delay: i * 220,
        yoyo: true,
        onYoyo: () => {
          const g = c.getData('g') as Phaser.GameObjects.Graphics;
          const w = c.getData('w') as number;
          const h = c.getData('h') as number;
          g.clear().fillStyle(0xf6ecd8, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 12);
          g.lineStyle(4, i === 0 ? 0x2bbf6a : 0xd03a3a, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
          (c.getData('face') as Phaser.GameObjects.Text).setVisible(true);
          if (i === 0) this.sfx.coin();
          else this.sfx.denied();
        },
      });
    });
  }

  /** Three reward cards glow up behind the king (bronze, silver, gold). */
  private perkCards() {
    const cols = [0xc98447, 0xc3ccd6, 0xf0bd4f];
    const cw = PORTRAIT ? 120 : 100;
    const ch = cw * 1.4;
    const cy = PORTRAIT ? H * 0.2 : H * 0.22;
    cols.forEach((col, i) => {
      const c = this.add.container(W / 2 + (i - 1) * (cw + 24), cy + 60).setDepth(16).setAlpha(0);
      const g = this.add.graphics();
      for (let r = 3; r >= 1; r--) g.fillStyle(col, 0.08 * r).fillRoundedRect(-cw / 2 - r * 6, -ch / 2 - r * 6, cw + r * 12, ch + r * 12, 14);
      g.fillStyle(0x140e0a, 1).fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 10);
      g.lineStyle(3, col, 1).strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 10);
      g.fillStyle(col, 0.85).fillCircle(0, -6, cw * 0.2);
      c.add([g, label(this, 0, ch / 2 - 22, '?', 22, col, { weight: 900, origin: [0.5, 0.5] })]);
      this.tweens.add({ targets: c, alpha: 1, y: cy, angle: (i - 1) * 6, duration: 520, delay: i * 160, ease: 'Back.easeOut' });
      this.tweens.add({ targets: c, y: cy - 8, duration: 1100, delay: 700 + i * 160, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });
    this.sfx.gem();
  }

  private finish() {
    if (this.done) return;
    this.done = true;
    const seen = this.opts.seenId ?? (this.opts.lines ? undefined : STORY_SEEN_ID);
    if (seen) (this.registry.get('core') as GameCore).markSeen(seen);
    if (this.opts.then) {
      const then = this.opts.then;
      this.cameras.main.fadeOut(250, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.stop();
        then();
      });
      return;
    }
    if (this.opts.overlay) {
      // back to the paused scene; onDone after it resumed, so it may open the next screen (왕의 하사품)
      this.tweens.killAll();
      this.cameras.main.fadeOut(250, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.resume(this.next);
        this.scene.stop();
        this.opts.onDone?.();
      });
      return;
    }
    this.opts.onDone?.();
    // "DAY 1", then the forge
    const black = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0).setDepth(60);
    const day = label(this, W / 2, H / 2, 'DAY 1', PORTRAIT ? 64 : 60, C.goldHi, { display: true, weight: 900, origin: [0.5, 0.5] }).setDepth(61).setAlpha(0);
    day.setStroke('#140a05', 8);
    this.tweens.add({ targets: black, fillAlpha: 1, duration: 500 });
    this.tweens.add({ targets: day, alpha: 1, duration: 500, delay: 400 });
    this.time.delayedCall(1900, () => {
      this.cameras.main.fadeOut(400, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(this.next));
    });
  }
}
