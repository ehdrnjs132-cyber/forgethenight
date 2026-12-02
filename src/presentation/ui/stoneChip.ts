import Phaser from 'phaser';
import { ITEMS, type EnhanceItem } from '../../config/economy';
import { C, css, label } from '../theme';
import { shapeTexture } from './bake';

/** A switchable stone, or the time stone (a one-tap undo, 2026-12-02). */
export type ChipItem = EnhanceItem | 'timeStone';
const SHORT: Record<ChipItem, string> = { protect: '보호석', master: '행운석', timeStone: '역행석' };

/** A small on/off switch for an enhancement stone, showing how many are owned. (x, y) is the top-left. */
export class StoneChip extends Phaser.GameObjects.Container {
  /** The plate: a texture shared per look (drawn once, 2026-11-30). */
  private readonly bg: Phaser.GameObjects.Image;
  private readonly text: Phaser.GameObjects.Text;
  private usable = false;
  private pulse: Phaser.Tweens.Tween | null = null;
  private glow: Phaser.FX.Glow | null = null;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly cw: number,
    private readonly ch: number,
    readonly item: ChipItem,
    onClick: () => void,
  ) {
    super(scene, x + cw / 2, y + ch / 2);
    this.bg = scene.add.image(0, 0, '__DEFAULT');
    this.text = label(scene, 0, 0, '', 13, C.text, { weight: 700, origin: [0.5, 0.5] });
    this.add([this.bg, this.text]);
    this.setSize(cw, ch);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerup', () => {
      if (this.usable) onClick();
    });
    scene.add.existing(this);
  }

  set(owned: number, on: boolean, usable: boolean) {
    this.usable = usable;
    const color = ITEMS[this.item].color;
    const key = shapeTexture(this.scene, 'chip|' + this.item + '|' + on + '|' + (owned > 0) + '|' + this.cw + 'x' + this.ch, this.cw + 2, this.ch + 2, (g) => {
      g.fillStyle(on ? color : 0x15110e, on ? 0.28 : 1);
      g.fillRoundedRect(1, 1, this.cw, this.ch, 8);
      g.lineStyle(on ? 2 : 1, on ? color : C.edge, owned > 0 ? 1 : 0.4);
      g.strokeRoundedRect(1.5, 1.5, this.cw - 1, this.ch - 1, 8);
    });
    this.bg.setTexture(key);
    this.text.setText(`${on ? '✔ ' : ''}${SHORT[this.item]} ${owned}`);
    this.text.setColor(css(on ? color : owned > 0 ? C.text : C.dim));
    this.setAlpha(owned > 0 ? 1 : 0.5);
    if (this.input) this.input.cursor = usable ? 'pointer' : 'default';
  }

  /** A glow and a pulse so a first stone on the shelf is impossible to miss (2026-11-30). */
  setHighlight(on: boolean) {
    if (on === !!this.pulse) return this;
    if (on) {
      this.glow = this.postFX?.addGlow(ITEMS[this.item].color, 6, 0, false, 0.1, 14) ?? null;
      this.pulse = this.scene.tweens.add({ targets: this, scale: 1.14, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    } else {
      this.pulse?.remove();
      this.pulse = null;
      this.setScale(1);
      if (this.glow) this.postFX?.remove(this.glow);
      this.glow = null;
    }
    return this;
  }
}
