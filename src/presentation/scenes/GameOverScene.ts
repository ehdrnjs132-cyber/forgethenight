// §20 game over: shown when the last life is lost. The run has already been wiped and a
// fresh DAY 1 saved (so quitting here cannot bring the old run back); the button just enters it.
// An unpaid gambler's loan has its own ending (user 2026-11-30: "도박꾼에게 돈을 갚지 못해 어디론가
// 끌려갔습니다"): his lines in the dark first, then the run's summary in his violet.
import Phaser from 'phaser';
import { bindMusic } from '../audio/bank';
import type { GameOverSummary } from '../../core/state/types';
import type { LoanNotice } from '../../core/systems/gambler';
import { C, H, W, label } from '../theme';
import { Button } from '../ui/button';
import { Sfx } from '../audio/sfx';
import { playTime } from '../format';

export interface GameOverData {
  summary: GameOverSummary;
  /** 'closed' when the run ended because the game was closed during the last night; 'debt' for the gambler's unpaid loan. */
  reason?: 'died' | 'closed' | 'debt';
  loan?: LoanNotice | null;
}

/** What the gambler says when he comes to collect and the purse is empty. */
const DEBT_LINES = ['약속한 날이다, 대장장이.', '…없다고? 흐흐.', '그럼 이 대장간이랑 망치, 전부 내 거다. 넌 나가.'];

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOver');
  }

  create(data: GameOverData) {
    const debt = data.reason === 'debt';
    bindMusic(this, debt ? 'BGM-07' : 'BGM-09', null);
    const sfx = new Sfx();
    this.cameras.main.fadeIn(900, 0, 0, 0);
    const g = this.add.graphics();
    if (debt) g.fillGradientStyle(0x050407, 0x050407, 0x140a22, 0x140a22, 1);
    else g.fillGradientStyle(0x050407, 0x050407, 0x1a0606, 0x1a0606, 1);
    g.fillRect(0, 0, W, H);
    // the painted backdrop (2026-11-30): the forge the king took, or the gambler's alley; dimmed under the text
    const bgKey = debt ? 'art-defeat_debt' : 'art-defeat_fallen';
    if (this.textures.exists(bgKey)) {
      const bg = this.add.image(W / 2, H / 2, bgKey);
      bg.setScale(Math.max(W / bg.width, H / bg.height)).setAlpha(0);
      this.tweens.add({ targets: bg, alpha: 1, duration: 1400, ease: 'Sine.easeOut' });
      this.tweens.add({ targets: bg, scale: bg.scale * 1.04, duration: 14000, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
      this.add.rectangle(W / 2, H / 2, W, H, 0x050308, 0.55);
    }
    // a dying ember where the forge used to burn (violet for the gambler's den)
    const ember = this.add.graphics();
    for (let i = 6; i >= 1; i--) {
      ember.fillStyle(debt ? 0x8a4aff : 0xff4a1a, 0.02 * i);
      ember.fillEllipse(W / 2, H + 40, 200 + i * 90, 120 + i * 40);
    }
    this.tweens.add({ targets: ember, alpha: 0.35, duration: 2400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    if (!debt) {
      new Sfx().cue('GOV-01');
      this.summary(data, 500);
      this.time.delayedCall(300, () => sfx.fall());
      return;
    }

    // ── the gambler collects: his lines one by one, then he drags the smith off into the dark
    const narrow = W < 1000;
    const LY = H * 0.68;
    // the gambler himself (2026-11-30), standing over the line
    const who = this.textures.exists('art-gambler') ? this.add.image(W / 2, LY - 34, 'art-gambler').setOrigin(0.5, 1).setAlpha(0) : null;
    if (who) {
      who.setScale(Math.min(H * 0.42, 420) / who.height);
      this.tweens.add({ targets: who, alpha: 1, y: who.y - 10, duration: 700, delay: 300, ease: 'Cubic.easeOut' });
    }
    const name = label(this, W / 2, LY, '도박꾼', narrow ? 22 : 20, 0xb48cff, { weight: 900, origin: [0.5, 0.5] }).setAlpha(0);
    const say = label(this, W / 2, LY + 44, '', narrow ? 30 : 28, 0xf1e3ff, { weight: 900, origin: [0.5, 0.5], align: 'center', wrap: W - 80 }).setAlpha(0);
    say.setStroke('#0a0612', 6);
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      this.tweens.killTweensOf([name, say]);
      this.tweens.add({ targets: [name, say], alpha: 0, duration: 300 });
      if (who) this.tweens.add({ targets: who, alpha: 0, x: W / 2 + 160, duration: 900, ease: 'Sine.easeIn' });
      sfx.cue('GOV-01');
      this.cameras.main.shake(260, 0.006);
      // chains dragging away: a few heavy links sliding off the screen
      const chain = this.add.graphics();
      for (let i = 0; i < 9; i++) chain.lineStyle(7, 0x6a6a78, 1).strokeEllipse(W / 2 - 160 + i * 40, H * 0.5, 34, 20);
      this.tweens.add({ targets: chain, x: W + 400, alpha: 0, duration: 1400, ease: 'Cubic.easeIn' });
      this.time.delayedCall(700, () => sfx.fall());
      this.summary(data, 900);
    };
    DEBT_LINES.forEach((t, i) =>
      this.time.delayedCall(700 + i * 1700, () => {
        if (done) return;
        say.setText(t);
        name.setAlpha(1);
        say.setAlpha(0).setY(LY + 54);
        this.tweens.add({ targets: say, alpha: 1, y: LY + 44, duration: 280, ease: 'Cubic.easeOut' });
        sfx.cue('STY-03-gambler');
      }),
    );
    this.time.delayedCall(700 + DEBT_LINES.length * 1700, end);
    this.time.delayedCall(600, () => this.input.once('pointerdown', end));
  }

  /** Title, the reason, the run's numbers and the new-forge button. */
  private summary(data: GameOverData, delay: number) {
    const debt = data.reason === 'debt';
    const s = data.summary;
    // portrait (narrow, tall): the block sits lower and the long lines wrap
    const narrow = W < 1000;
    const OY = narrow ? Math.round((H - 720) / 2) - 40 : 0;
    const wrap = { align: 'center' as const, wrap: W - 60 };
    const title = label(this, W / 2, 132 + OY, debt ? 'TAKEN AWAY' : 'YOUR FORGE HAS FALLEN', narrow ? 38 : 46, debt ? 0xb48cff : C.dangerHi, { display: true, weight: 900, origin: [0.5, 0.5] });
    // 2026-11-30 (user): no more "아버지의 맹세" here — the hero is the apprentice girl now
    const line = label(
      this,
      W / 2,
      190 + OY,
      debt ? '도박꾼에게 돈을 갚지 못해 어디론가 끌려갔다.' : '불꽃은 꺼졌다. 하지만 망치를 다시 쥐는 손은 멈추지 않는다.',
      19,
      C.text,
      { weight: 700, origin: [0.5, 0.5], ...wrap },
    );
    const owed = data.loan?.amount;
    const why = label(
      this,
      W / 2,
      222 + OY + (narrow ? 14 : 0),
      debt
        ? `빌린 ${owed ? `${owed.toLocaleString()}G` : '돈'}를 약속한 날까지 갚지 못했습니다. 무기와 골드, 스킬트리가 모두 초기화되었습니다.`
        : '왕에게 세금을 내지 못해 대장간을 빼앗겼습니다. 무기와 골드, 스킬트리가 모두 초기화되었습니다.',
      14,
      C.mute,
      { origin: [0.5, 0.5], ...wrap },
    );

    // 2026-11-27 (user): no monster / boss counts; the run's real play time and the gold it made
    const rows: [string, string][] = [
      ['최종 도달 날짜', `DAY ${s.day}`],
      ['최고 강화 단계', `+${s.bestLevel}`],
      ['최종 획득 금액', `${(s.goldEarned ?? 0).toLocaleString()}G`],
      ['플레이 시간', playTime(s.playSeconds ?? 0)],
    ];
    const items: Phaser.GameObjects.GameObject[] = [title, line, why];
    const panel = this.add.graphics();
    panel.fillStyle(0x000000, 0.45);
    const py = 262 + OY + (narrow ? 30 : 0);
    panel.fillRoundedRect(W / 2 - 260, py, 520, rows.length * 44 + 28, 12);
    panel.lineStyle(1, debt ? 0x3a2a5a : 0x5a1a1a, 1);
    panel.strokeRoundedRect(W / 2 - 259.5, py + 0.5, 519, rows.length * 44 + 27, 12);
    items.push(panel);
    rows.forEach(([k, v], i) => {
      const y = py + 34 + i * 44;
      items.push(label(this, W / 2 - 220, y, k, 17, C.mute, { weight: 700, origin: [0, 0.5] }));
      items.push(label(this, W / 2 + 220, y, v, 22, C.text, { weight: 900, origin: [1, 0.5] }));
    });
    const btn = new Button(this, W / 2, H - 92, 320, 60, 'BEGIN A NEW FORGE', { variant: 'gold', size: 20, sub: 'Enter · DAY 1부터', onClick: () => this.begin() });
    items.push(btn);
    items.forEach((o, i) => {
      (o as unknown as Phaser.GameObjects.Components.Alpha).setAlpha(0);
      this.tweens.add({ targets: o, alpha: 1, delay: delay + i * 70, duration: 600 });
    });
    this.input.keyboard!.once('keydown-ENTER', () => this.begin());
  }

  private begin() {
    this.cameras.main.fadeOut(400, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Forge'));
  }
}
