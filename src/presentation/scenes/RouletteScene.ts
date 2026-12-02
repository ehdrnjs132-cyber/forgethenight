// The king's Russian roulette (user 2026-12-02): from DAY 20, a run ended by an unpaid tax gets one last
// game, once a run — the king offers it on the game-over screen (GameOverScene.kingOffer). One bullet, six
// chambers; the player and the king take turns. On the player's turn: pull the trigger, or spin the cylinder
// once per game and then pull. The king pulls on his own turn. Whoever pulls aims at the other (user
// 2026-12-02): the picture shows the player's gun on the king on the player's turn, the king's gun on the
// player on his. A shot on the player's turn glances off the king's crown and he waives the tax (the run
// comes back); a shot on the king's turn hits the player and the run stays lost.
//
// `?roulette` (BootScene) opens a sample game whose result counts for nothing.
import Phaser from 'phaser';
import { bindMusic } from '../audio/bank';
import { Sfx } from '../audio/sfx';
import { drawKing } from '../fx/kingArt';
import { FONT, H, W, label } from '../theme';
import type { GameCore } from '../../core/game';
import type { GameOverSummary } from '../../core/state/types';

const CHAMBERS = 6;
/** Where the chambers sit on the painted cylinder: `ring` = their distance from the centre (share of R), `size` = the cylinder's share of the picture. */
const CYL_ART = { ring: 0.58, size: 0.97 };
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
  private panel!: Phaser.GameObjects.Container;
  private pics: Partial<Record<Turn, Phaser.GameObjects.Image>> = {};
  private R = 130;
  private real: { summary: GameOverSummary } | null = null;

  constructor() {
    super('Roulette');
  }

  preload() {
    // the painted pictures (Higgsfield, 2026-12-02); without them the drawn king and cylinder stand in
    for (const k of ['aim_me', 'aim_king', 'cylinder']) if (!this.textures.exists(`art-roulette_${k}`)) this.load.image(`art-roulette_${k}`, `assets/world/roulette_${k}.jpg`);
  }

  create(data?: { summary?: GameOverSummary }) {
    // from the game-over screen (a real unpaid tax) the result counts; from `?roulette` it is the sample
    this.real = data?.summary ? { summary: data.summary } : null;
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
    this.pics = {};
    const tall = W < H;
    const big = tall ? 1.25 : 1;

    this.add.rectangle(W / 2, H / 2, W, H, 0x050304);
    if (this.textures.exists('art-king_bg')) {
      const bg = this.add.image(W / 2, H / 2, 'art-king_bg').setAlpha(0.25);
      bg.setScale(Math.max(W / bg.width, H / bg.height));
    }

    // ── the picture: the gun on me (my turn) or the gun on the king (his turn). Phone: the top square; PC: the left.
    const P = tall ? W : H - 96;
    const px = tall ? W / 2 : 40 + P / 2;
    const py = tall ? 92 + P / 2 : 72 + P / 2;
    this.panel = this.add.container(px, py);
    const painted = this.textures.exists('art-roulette_aim_me') && this.textures.exists('art-roulette_aim_king');
    if (painted) {
      // user 2026-12-02: on my turn I hold the gun on the king; on his turn he holds it on me
      for (const [turn, key] of [['player', 'art-roulette_aim_king'], ['king', 'art-roulette_aim_me']] as const) {
        const img = this.add.image(0, 0, key);
        img.setScale(P / Math.max(img.width, img.height)).setAlpha(turn === 'player' ? 1 : 0);
        img.setData('base', img.scale);
        this.pics[turn] = img;
        this.panel.add(img);
      }
    } else {
      const { king } = drawKing(this, 0, P * 0.22);
      king.setScale((P / 1280) * 1.6);
      this.panel.add(king);
    }
    // dark edges so the picture sinks into the room, and a band at its foot for the king's words
    const shade = this.add.graphics();
    for (let i = 0; i < 12; i++) shade.lineStyle(18, 0x050304, 0.1).strokeRect(-P / 2 + i * 9, -P / 2 + i * 9, P - i * 18, P - i * 18);
    for (let i = 0; i < 20; i++) shade.fillStyle(0x050304, 0.04 + i * 0.02).fillRect(-P / 2, P / 2 - 200 + i * 10, P, 10);
    this.panel.add(shade);
    // the picture's zoom-in on a turn change stays inside its square
    this.panel.setMask(this.make.graphics({}, false).fillStyle(0xffffff).fillRect(px - P / 2, py - P / 2, P, P).createGeometryMask());

    label(this, W / 2, tall ? 34 : 30, '왕의 룰렛', 34 * big, 0xff4a3a, { weight: 900, origin: [0.5, 0.5] }).setStroke('#000000', 8).setDepth(12);
    label(this, W / 2, tall ? 70 : 60, '탄환 하나 · 약실 여섯 · 번갈아 당긴다', 18 * big, 0xb8a8a0, { weight: 700, origin: [0.5, 0.5] }).setDepth(12);

    // the king's words, at the foot of the picture
    this.say = this.add
      .text(px, py + P / 2 - (tall ? 80 : 64), '', { fontFamily: FONT, fontSize: `${Math.round(24 * big)}px`, fontStyle: '900', color: '#ffd8c8', stroke: '#000000', strokeThickness: 7, align: 'center', wordWrap: { width: P - 60 }, resolution: 2 })
      .setOrigin(0.5)
      .setDepth(10);

    // ── the cylinder seen from behind; the chamber at the top is under the hammer. Phone: under the picture; PC: right.
    const top = tall ? py + P / 2 : 0;
    const room = H - top;
    const cx = tall ? W / 2 : (40 + P + W) / 2;
    const cy = tall ? top + room * 0.4 : H * 0.44;
    const R = tall ? Math.min(140, room * 0.22) : 130;
    this.R = R;
    this.cyl = this.add.container(cx, cy);
    if (this.textures.exists('art-roulette_cylinder')) {
      const img = this.add.image(0, 0, 'art-roulette_cylinder');
      img.setScale((2 * R) / (Math.min(img.width, img.height) * CYL_ART.size));
      const m = this.make.graphics({}, false).fillStyle(0xffffff).fillCircle(cx, cy, R * 1.02);
      img.setMask(m.createGeometryMask());
      this.cyl.add(img);
    } else {
      const body = this.add.graphics();
      body.fillStyle(0x0c0c0e, 1).fillCircle(0, 0, R + 14);
      body.fillStyle(0x4a4a52, 1).fillCircle(0, 0, R);
      body.lineStyle(4, 0x8a8a96, 1).strokeCircle(0, 0, R);
      for (let i = 0; i < CHAMBERS; i++) {
        const a = ((i + 0.5) / CHAMBERS) * Math.PI * 2 - Math.PI / 2;
        body.fillStyle(0x2a2a30, 1).fillCircle(Math.cos(a) * R, Math.sin(a) * R, R * 0.16);
      }
      body.fillStyle(0x1a1a1e, 1).fillCircle(0, 0, R * 0.18);
      this.cyl.add(body);
    }
    for (let i = 0; i < CHAMBERS; i++) {
      const a = (i / CHAMBERS) * Math.PI * 2 - Math.PI / 2;
      const h = this.add.graphics({ x: Math.cos(a) * R * CYL_ART.ring, y: Math.sin(a) * R * CYL_ART.ring });
      this.drawHole(h, this.holeR(), false);
      this.holes.push(h);
      this.cyl.add(h);
    }
    const ham = this.add.graphics({ x: cx, y: cy - R - 18 });
    ham.fillStyle(0xff3a2a, 1).fillTriangle(-16, -14, 16, -14, 0, 10);
    this.odds = label(this, cx, cy + R + (tall ? 40 : 40), '', 24 * big, 0xffe0a0, { weight: 900, origin: [0.5, 0.5] }).setStroke('#000000', 6);
    this.turnTag = label(this, cx, cy - R - (tall ? 52 : 56), '', 26 * big, 0xffffff, { weight: 900, origin: [0.5, 0.5] }).setStroke('#000000', 7);

    // ── buttons (the player's turn)
    const by = tall ? H - Math.max(70, room * 0.14) : H * 0.86;
    const bw = tall ? 300 : 230;
    const gap = tall ? 330 : 250;
    this.buttons.push(this.button(cx - gap / 2, by, bw, '방아쇠 당기기', 0xb02018, () => this.pull('player')));
    this.buttons.push(this.button(cx + gap / 2, by, bw, '실린더 돌리기', 0x3a4a6a, () => this.spin()));

    // before the first pull the king loads one round and spins the cylinder — 쉬리릭 (2026-12-02, user: "리볼버 게임
    // 시작전 리볼버 탄창집 쉬리릭 돌아가는 연출"): the buttons wait until it stops
    this.busy = true;
    this.refresh();
    this.talk('탄환 하나를 넣고…');
    this.cameras.main.fadeIn(500, 0, 0, 0);
    const startY = this.cyl.y;
    this.cyl.setScale(0.6).setAlpha(0).setY(startY + 40);
    this.tweens.add({ targets: this.cyl, scale: 1, alpha: 1, y: startY, duration: 420, delay: 300, ease: 'Back.easeOut' });
    this.time.delayedCall(800, () => {
      this.sfx.spin();
      this.cameras.main.shake(900, 0.002);
      this.tweens.add({
        targets: this.cyl,
        angle: 360 * 6,
        duration: 1500,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          this.cyl.setAngle(0);
          this.sfx.cock();
          this.tweens.add({ targets: this.cyl, scale: 1.08, duration: 90, yoyo: true });
          this.busy = false;
          this.refresh();
          this.talk('세금 대신… 목숨을 걸어 보겠나?\n탄환은 하나. 네가 먼저 당겨라.');
        },
      });
    });
    this.input.keyboard?.on('keydown-ENTER', () => this.pull('player'));
    this.input.keyboard?.on('keydown-SPACE', () => this.pull('player'));
  }

  /** Whose turn the picture shows: the gun on me, or on the king. */
  private showTurn(turn: Turn) {
    const on = this.pics[turn];
    const off = this.pics[turn === 'player' ? 'king' : 'player'];
    if (!on || !off) return;
    const base = on.getData('base') as number;
    this.tweens.killTweensOf(on);
    this.tweens.killTweensOf(off);
    off.setScale(off.getData('base') as number);
    on.setScale(base * 1.06);
    this.tweens.add({ targets: on, alpha: 1, duration: 450 });
    this.tweens.add({ targets: off, alpha: 0, duration: 450 });
    this.tweens.add({ targets: on, scale: base, duration: 900, ease: 'Cubic.easeOut' });
  }

  private drawHole(g: Phaser.GameObjects.Graphics, r: number, spent: boolean) {
    g.clear();
    if (this.textures.exists('art-roulette_cylinder')) {
      // the painting has the chambers: a spent one gets a dark cross
      if (spent) g.fillStyle(0x000000, 0.55).fillCircle(0, 0, r).lineStyle(5, 0xc02a1a, 0.9).lineBetween(-r * 0.6, -r * 0.6, r * 0.6, r * 0.6).lineBetween(-r * 0.6, r * 0.6, r * 0.6, -r * 0.6);
      return;
    }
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
    return this.R * 0.22;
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
    // my empty shot at him: he laughs and takes the gun; his empty shot at me: I live, for now
    if (who === 'player') this.time.delayedCall(250, () => this.sfx.cue('RUL-07'));
    if (who === 'player') this.talk(Phaser.Utils.Array.GetRandom(['찰칵. 하하하! 빈 약실이다.\n이번엔 내가 겨눌 차례다.', '신은 왕의 편이지.\n어디, 이번엔 내가 쏴 볼까.', '찰칵. 손이 떨리는군.\n후후, 내 차례다.']));
    else this.talk(Phaser.Utils.Array.GetRandom(['찰칵. 쳇, 운 좋은 녀석.\n다시 네 차례다.', '살았군… 아직은.\n당겨라.', '찰칵. 다음엔 어떨까?\n네 차례다.']));
    this.turn = who === 'player' ? 'king' : 'player';
    this.showTurn(this.turn);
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
    if (who === 'player') {
      // my shot at the king glances off his crown: he lives, and so does the forge
      this.time.delayedCall(120, () => this.sfx.cue('RUL-06'));
      this.tweens.add({ targets: this.panel, angle: -2, duration: 90, yoyo: true, repeat: 2 });
      this.time.delayedCall(900, () => {
        this.tweens.add({ targets: boom, alpha: 0, duration: 300 });
        this.sfx.cue('RUL-07');
        this.talk('…총알이 왕관에 튕겨 나갔다.\n크하하! 재미있었다. 이번 세금은 봐주지.');
        this.time.delayedCall(1600, () => this.end(true));
      });
    } else {
      this.time.delayedCall(250, () => {
        this.sfx.cue('RUL-08');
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
    if (lived) this.sfx.cue('RUL-09');
    this.buttons.forEach((b) => b.destroy());
    this.buttons = [];
    const tall = W < H;
    const y = tall ? H * 0.78 : H * 0.62;
    label(this, W / 2, y, lived ? '살아남았다!' : '쓰러졌다…', 54 * (tall ? 1.2 : 1), lived ? 0xffd860 : 0xc04040, { weight: 900, origin: [0.5, 0.5] })
      .setStroke('#000000', 10)
      .setDepth(30);
    const by = y + (tall ? 170 : 130);
    if (this.real) {
      // the real thing: the result goes into the game (lived = the run comes back, tax waived)
      const core = this.registry.get('core') as GameCore | undefined;
      core?.dispatch({ type: 'ROULETTE_RESULT', lived });
      label(this, W / 2, y + (tall ? 64 : 52), lived ? '이번 세금은 면제됐다. 대장간은 아직 내 것이다.' : '대장간을 빼앗겼다.', 20 * (tall ? 1.2 : 1), 0xe0d0c0, { weight: 700, origin: [0.5, 0.5] }).setDepth(30);
      const summary = this.real.summary;
      const go = this.button(W / 2, by, tall ? 360 : 300, lived ? '대장간으로 돌아가기' : '계속', lived ? 0xb08020 : 0x3a3a46, () => {
        this.cameras.main.fadeOut(400, 0, 0, 0);
        this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () =>
          lived ? this.scene.start('Lobby') : this.scene.start('GameOver', { summary, reason: 'died' }),
        );
      });
      go.setDepth(30);
      return;
    }
    label(this, W / 2, y + (tall ? 64 : 52), '(샘플: 실제 게임 결과에는 반영되지 않습니다)', 18 * (tall ? 1.2 : 1), 0xb0a090, { weight: 700, origin: [0.5, 0.5] }).setDepth(30);
    // no second try (user 2026-12-02: "다시하기는 없애줘 그냥 죽은걸로"): one game, and it is over
    const lobby = this.button(W / 2, by, tall ? 300 : 240, '로비로', 0x3a3a46, () => this.scene.start('Lobby'));
    lobby.setDepth(30);
  }
}
