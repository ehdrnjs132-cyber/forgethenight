// The king's Russian roulette (user 2026-12-02, sample): after DAY 20, a player who cannot pay the rent is
// offered one last game by the king instead of dying outright. One bullet, six chambers; the player and the
// king take turns. On the player's turn: pull the trigger, or spin the cylinder once per game and then pull.
// The king pulls on his own turn. If the shot comes on his turn the bullet glances off his crown and he
// spares the forge; if it comes on the player's, the run ends.
//
// SAMPLE: opened with `?roulette` (see BootScene) and not yet wired into the real unpaid-rent death; the end
// screen offers "again" and "lobby".
import Phaser from 'phaser';
import { bindMusic } from '../audio/bank';
import { Sfx } from '../audio/sfx';
import { drawKing } from '../fx/kingArt';
import { FONT, H, W, label } from '../theme';

const CHAMBERS = 6;
type Turn = 'player' | 'king';

export class RouletteScene extends Phaser.Scene {
  private sfx = new Sfx();
  private bullet = 0; // chamber index holding the bullet
  private at = 0; // chamber under the hammer
  private fired = 0; // chambers already tried since the last spin
  private spinLeft = 1;
  private turn: Turn = 'player';
  private busy = false;
  private over = false;
  private cyl!: Phaser.GameObjects.Container;
  private holes: Phaser.GameObjects.Graphics[] = [];
  private say!: Phaser.GameObjects.Text;
  private odds!: Phaser.GameObjects.Text;
  private turnTag!: Phaser.GameObjects.Text;
  private buttons: Phaser.GameObjects.Container[] = [];
  private king!: Phaser.GameObjects.Container;
  private kingScale = 1;

  constructor() {
    super('Roulette');
  }

  create() {
    bindMusic(this, 'BGM-05', null);
    this.bullet = Phaser.Math.Between(0, CHAMBERS - 1);
    this.at = 0;
    this.fired = 0;
    this.spinLeft = 1;
    this.turn = 'player';
    this.busy = false;
    this.over = false;
    this.holes = [];
    this.buttons = [];
    const tall = W < H;
    const big = tall ? 1.25 : 1;

    // ── the room: black, a red glow behind the king, a table edge
    this.add.rectangle(W / 2, H / 2, W, H, 0x050304);
    if (this.textures.exists('art-king_bg')) {
      const bg = this.add.image(W / 2, H / 2, 'art-king_bg').setAlpha(0.35);
      bg.setScale(Math.max(W / bg.width, H / bg.height));
    }
    const kingY = tall ? H * 0.36 : H * 0.62;
    const kingX = tall ? W / 2 : W * 0.27;
    const glow = this.add.graphics();
    for (let i = 20; i >= 1; i--) glow.fillStyle(0x6a0606, 0.02).fillEllipse(kingX, kingY - 120, 200 + i * 40, 160 + i * 30);
    this.kingScale = Math.min(W / 1280, H / 720) * (tall ? 0.62 : 0.5);
    const { king, rim } = drawKing(this, kingX, kingY);
    king.setScale(this.kingScale);
    this.king = king;
    this.tweens.add({ targets: rim, alpha: { from: 0.6, to: 1 }, duration: 900, yoyo: true, repeat: -1 });
    const table = this.add.graphics();
    const tableY = tall ? H * 0.5 : H * 0.8;
    table.fillStyle(0x1a0f0a, 1).fillRect(0, tableY, W, H - tableY);
    table.fillStyle(0x3a2216, 1).fillRect(0, tableY, W, 6);

    label(this, W / 2, tall ? H * 0.045 : 36, '왕의 룰렛', 34 * big, 0xff4a3a, { weight: 900, origin: [0.5, 0.5] }).setStroke('#000000', 8);
    label(this, W / 2, tall ? H * 0.075 : 70, '탄환 하나 · 약실 여섯 · 번갈아 당긴다', 18 * big, 0xb8a8a0, { weight: 700, origin: [0.5, 0.5] });

    // the king's words
    const sayX = tall ? W / 2 : W * 0.27;
    const sayY = tall ? H * 0.125 : 130;
    this.say = this.add
      .text(sayX, sayY, '', { fontFamily: FONT, fontSize: `${Math.round(24 * big)}px`, fontStyle: '900', color: '#ffd8c8', stroke: '#000000', strokeThickness: 7, align: 'center', wordWrap: { width: tall ? W - 80 : W * 0.48 }, resolution: 2 })
      .setOrigin(0.5)
      .setDepth(10);

    // ── the revolver's cylinder (seen from behind): six chambers, the one at the top is under the hammer
    const cx = tall ? W / 2 : W * 0.72;
    const cy = tall ? H * 0.64 : H * 0.42;
    const R = tall ? 150 : 120;
    this.cyl = this.add.container(cx, cy);
    const body = this.add.graphics();
    body.fillStyle(0x0c0c0e, 1).fillCircle(0, 0, R + 14);
    body.fillStyle(0x4a4a52, 1).fillCircle(0, 0, R);
    body.lineStyle(4, 0x8a8a96, 1).strokeCircle(0, 0, R);
    // flutes between the chambers
    for (let i = 0; i < CHAMBERS; i++) {
      const a = ((i + 0.5) / CHAMBERS) * Math.PI * 2 - Math.PI / 2;
      body.fillStyle(0x2a2a30, 1).fillCircle(Math.cos(a) * R, Math.sin(a) * R, R * 0.16);
    }
    body.fillStyle(0x1a1a1e, 1).fillCircle(0, 0, R * 0.18);
    body.fillStyle(0x6a6a74, 1).fillCircle(0, 0, R * 0.08);
    this.cyl.add(body);
    for (let i = 0; i < CHAMBERS; i++) {
      const a = (i / CHAMBERS) * Math.PI * 2 - Math.PI / 2;
      const h = this.add.graphics({ x: Math.cos(a) * R * 0.6, y: Math.sin(a) * R * 0.6 });
      this.drawHole(h, R * 0.2, false);
      this.holes.push(h);
      this.cyl.add(h);
    }
    // the hammer: a red notch above the top chamber (does not turn)
    const ham = this.add.graphics({ x: cx, y: cy - R - 22 });
    ham.fillStyle(0xff3a2a, 1).fillTriangle(-18, -16, 18, -16, 0, 12);
    this.odds = label(this, cx, cy + R + (tall ? 46 : 38), '', 24 * big, 0xffe0a0, { weight: 900, origin: [0.5, 0.5] }).setStroke('#000000', 6);
    this.turnTag = label(this, cx, cy - R - (tall ? 64 : 56), '', 26 * big, 0xffffff, { weight: 900, origin: [0.5, 0.5] }).setStroke('#000000', 7);

    // ── buttons (the player's turn)
    const by = tall ? H * 0.86 : H * 0.84;
    const bw = tall ? 300 : 230;
    const gap = tall ? 330 : 250;
    const bx = tall ? W / 2 : W * 0.72;
    this.buttons.push(this.button(bx - gap / 2, by, bw, '방아쇠 당기기', 0xb02018, () => this.pull('player')));
    this.buttons.push(this.button(bx + gap / 2, by, bw, '실린더 돌리기', 0x3a4a6a, () => this.spin()));

    this.refresh();
    this.talk('세금 대신… 목숨을 걸어 보겠나?\n탄환은 하나. 네가 먼저 당겨라.');
    this.cameras.main.fadeIn(500, 0, 0, 0);
    this.input.keyboard?.on('keydown-ENTER', () => this.pull('player'));
    this.input.keyboard?.on('keydown-SPACE', () => this.pull('player'));
  }

  private drawHole(g: Phaser.GameObjects.Graphics, r: number, spent: boolean) {
    g.clear();
    g.fillStyle(0x050506, 1).fillCircle(0, 0, r);
    g.lineStyle(3, spent ? 0x3a3a40 : 0x9a9aa6, 1).strokeCircle(0, 0, r);
    if (spent) g.lineStyle(3, 0x5a1a14, 1).lineBetween(-r * 0.6, -r * 0.6, r * 0.6, r * 0.6).lineBetween(-r * 0.6, r * 0.6, r * 0.6, -r * 0.6);
  }

  private button(x: number, y: number, w: number, text: string, color: number, onClick: () => void) {
    const h = W < H ? 92 : 70;
    const c = this.add.container(x, y);
    const bg = this.add.graphics();
    bg.fillStyle(0x000000, 0.6).fillRoundedRect(-w / 2 + 4, -h / 2 + 6, w, h, 16);
    bg.fillStyle(color, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 16);
    bg.lineStyle(3, 0xffffff, 0.35).strokeRoundedRect(-w / 2, -h / 2, w, h, 16);
    const t = this.add.text(0, 0, text, { fontFamily: FONT, fontSize: `${W < H ? 30 : 24}px`, fontStyle: '900', color: '#ffffff', stroke: '#000000', strokeThickness: 5, resolution: 2 }).setOrigin(0.5);
    c.add([bg, t]);
    c.setSize(w, h).setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => {
      if (!c.getData('off')) onClick();
    });
    return c;
  }

  private refresh() {
    const left = CHAMBERS - this.fired;
    this.odds.setText(this.over ? '' : `이번 한 발: 1/${left} (${Math.round(100 / left)}%)`);
    this.turnTag.setText(this.over ? '' : this.turn === 'player' ? '당신의 차례' : '왕의 차례');
    this.turnTag.setColor(this.turn === 'player' ? '#ffe7a0' : '#ff6a5a');
    const mine = this.turn === 'player' && !this.busy && !this.over;
    this.buttons.forEach((b, i) => {
      const on = mine && (i === 0 || this.spinLeft > 0);
      b.setData('off', !on).setAlpha(on ? 1 : 0.35);
    });
    const spinText = this.buttons[1]?.list[1] as Phaser.GameObjects.Text | undefined;
    spinText?.setText(this.spinLeft > 0 ? '실린더 돌리기 (1회)' : '돌리기 끝');
  }

  private talk(text: string) {
    this.say.setText(text).setAlpha(0).setScale(0.92);
    this.tweens.add({ targets: this.say, alpha: 1, scale: 1, duration: 260, ease: 'Back.easeOut' });
  }

  /** Spin the cylinder (once a game, the player's turn only): the odds start again at 1/6. */
  private spin() {
    if (this.busy || this.over || this.turn !== 'player' || this.spinLeft <= 0) return;
    this.busy = true;
    this.spinLeft--;
    this.refresh();
    this.sfx.spin();
    this.bullet = Phaser.Math.Between(0, CHAMBERS - 1);
    this.at = 0;
    this.fired = 0;
    this.tweens.add({
      targets: this.cyl,
      angle: this.cyl.angle + 360 * 4,
      duration: 1100,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.cyl.setAngle(0);
        for (const h of this.holes) this.drawHole(h, this.holeR(), false);
        this.talk('후후… 운명을 다시 섞었군.\n그래도 당기는 건 너다.');
        this.busy = false;
        this.refresh();
      },
    });
  }

  private holeR() {
    return (W < H ? 150 : 120) * 0.2;
  }

  /** Whoever's turn it is pulls the trigger on the chamber under the hammer. */
  private pull(who: Turn) {
    if (this.busy || this.over || this.turn !== who) return;
    this.busy = true;
    this.refresh();
    const kingTurn = who === 'king';
    this.sfx.cock();
    this.talk(kingTurn ? '…' : '');
    // the tension: a heartbeat or two, the screen tightening
    const wait = kingTurn ? 1500 : 1100;
    this.sfx.heartbeat();
    this.time.delayedCall(wait / 2, () => this.sfx.heartbeat());
    this.tweens.add({ targets: this.cameras.main, zoom: 1.05, duration: wait, ease: 'Sine.easeIn' });
    this.time.delayedCall(wait, () => {
      this.cameras.main.setZoom(1);
      const shot = this.at === this.bullet;
      if (shot) this.bang(who);
      else this.click(who);
    });
  }

  private click(who: Turn) {
    this.sfx.dryClick();
    this.drawHole(this.holes[this.at], this.holeR(), true);
    this.fired++;
    this.at = (this.at + 1) % CHAMBERS;
    // the next chamber turns up under the hammer
    this.tweens.add({ targets: this.cyl, angle: -(this.at * 360) / CHAMBERS, duration: 260, ease: 'Back.easeOut' });
    this.cameras.main.shake(120, 0.004);
    if (who === 'player') this.talk(Phaser.Utils.Array.GetRandom(['…찰칵. 살았군.\n이번엔 내 차례다.', '운이 좋구나.\n어디, 나도 한 번.', '찰칵. 떨리나?\n후후, 내 차례다.']));
    else this.talk(Phaser.Utils.Array.GetRandom(['찰칵. 하하하!\n다시 네 차례다.', '신은 왕의 편이지.\n당겨라.', '봤느냐? 왕은 죽지 않는다.\n네 차례다.']));
    this.turn = who === 'player' ? 'king' : 'player';
    this.time.delayedCall(700, () => {
      this.busy = false;
      this.refresh();
      if (this.turn === 'king') this.time.delayedCall(900, () => this.pull('king'));
    });
  }

  private bang(who: Turn) {
    this.over = true;
    this.sfx.gunshot();
    this.cameras.main.flash(180, 255, 240, 220);
    this.cameras.main.shake(500, 0.03);
    this.refresh();
    const tall = W < H;
    const boom = this.add
      .text(W / 2, H * 0.45, '탕!', { fontFamily: FONT, fontSize: `${tall ? 180 : 150}px`, fontStyle: '900', color: '#ff2a1a', stroke: '#000000', strokeThickness: 16, resolution: 2 })
      .setOrigin(0.5)
      .setDepth(20)
      .setScale(2.4)
      .setAlpha(0);
    this.tweens.add({ targets: boom, scale: 1, alpha: 1, duration: 200, ease: 'Back.easeOut' });
    if (who === 'king') {
      // the bullet glances off his crown: he lives, and so does the forge
      this.sfx.slam();
      this.tweens.add({ targets: this.king, angle: -6, duration: 90, yoyo: true, repeat: 2 });
      this.time.delayedCall(900, () => {
        this.tweens.add({ targets: boom, alpha: 0, duration: 300 });
        this.talk('…총알이 왕관에 튕겨 나갔다.\n크하하! 재미있었다. 이번 세금은 봐주지.');
        this.time.delayedCall(1600, () => this.end(true));
      });
    } else {
      this.time.delayedCall(250, () => {
        const black = this.add.rectangle(W / 2, H / 2, W, H, 0x000000).setDepth(15).setAlpha(0);
        this.tweens.add({ targets: black, alpha: 0.92, duration: 900 });
        this.time.delayedCall(1100, () => {
          this.tweens.add({ targets: boom, alpha: 0, duration: 300 });
          this.say.setDepth(16);
          this.talk('대장간은 이제 왕의 것이다.');
          this.time.delayedCall(1400, () => this.end(false));
        });
      });
    }
  }

  private end(lived: boolean) {
    this.buttons.forEach((b) => b.destroy());
    this.buttons = [];
    const tall = W < H;
    const y = tall ? H * 0.78 : H * 0.62;
    label(this, W / 2, y, lived ? '살아남았다!' : '쓰러졌다…', 54 * (tall ? 1.2 : 1), lived ? 0xffd860 : 0xc04040, { weight: 900, origin: [0.5, 0.5] })
      .setStroke('#000000', 10)
      .setDepth(30);
    label(this, W / 2, y + (tall ? 64 : 52), '(샘플: 아직 실제 게임 결과에는 반영되지 않습니다)', 18 * (tall ? 1.2 : 1), 0xb0a090, { weight: 700, origin: [0.5, 0.5] }).setDepth(30);
    const by = y + (tall ? 170 : 130);
    const again = this.button(W / 2 - (tall ? 170 : 140), by, tall ? 300 : 240, '다시 하기', 0xb02018, () => this.scene.restart());
    const lobby = this.button(W / 2 + (tall ? 170 : 140), by, tall ? 300 : 240, '로비로', 0x3a3a46, () => this.scene.start('Lobby'));
    again.setDepth(30);
    lobby.setDepth(30);
  }
}
