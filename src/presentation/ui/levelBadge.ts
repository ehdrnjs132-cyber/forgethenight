// "+N" enhancement badge (user feedback 2026-11-18: the serif numbers looked unfamiliar).
// The look players know from enhancement games: a rounded pill in a tier colour with a bright rim and
// heavy white Noto Sans KR numbers with a dark outline.
import Phaser from 'phaser';
import { FONT } from '../theme';
import { shapeTexture } from './bake';

export interface Tier {
  fill: number;
  rim: number;
  name: string;
}

/** Colour grade by level: grey, blue, purple, orange, red, gold. */
export function levelTier(level: number): Tier {
  // above +50 (cap raised to +100 on 2026-11-26)
  if (level >= 100) return { fill: 0xf2f2f2, rim: 0xffd34d, name: '절대' };
  if (level >= 90) return { fill: 0x2b0a3d, rim: 0xff7ad9, name: '신살' };
  if (level >= 80) return { fill: 0x0f6b6b, rim: 0x8affe8, name: '창세' };
  if (level >= 70) return { fill: 0x1a1a4a, rim: 0x9fa8ff, name: '차원' };
  if (level >= 60) return { fill: 0x0d5aa0, rim: 0x9fe8ff, name: '초월' };
  if (level >= 50) return { fill: 0xb8860b, rim: 0xffe27a, name: '궁극' };
  if (level >= 40) return { fill: 0xa3122a, rim: 0xff6a7a, name: '신화' };
  if (level >= 30) return { fill: 0xb5530d, rim: 0xffb24a, name: '전설' };
  if (level >= 20) return { fill: 0x5b23a8, rim: 0xc69bff, name: '영웅' };
  if (level >= 10) return { fill: 0x1d4fa8, rim: 0x7fb8ff, name: '희귀' };
  return { fill: 0x3a4250, rim: 0xaab4c4, name: '일반' };
}

/**
 * A badge centred on (x, y). `size` is the number's font size in px.
 * Returns a container; call `setLevel` to change it.
 */
export class LevelBadge extends Phaser.GameObjects.Container {
  /** The pill, a texture shared by every badge of the same tier and width (drawn once, 2026-11-30). */
  private readonly g: Phaser.GameObjects.Image;
  private readonly t: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, x: number, y: number, level: number, private readonly size: number) {
    super(scene, x, y);
    this.g = scene.add.image(0, 0, '__DEFAULT').setOrigin(0, 0);
    this.t = scene.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: `${size}px`, fontStyle: '900', color: '#ffffff', stroke: '#0b0705', strokeThickness: Math.max(4, Math.round(size / 7)), resolution: 2 })
      .setOrigin(0.5, 0.52);
    this.add([this.g, this.t]);
    scene.add.existing(this);
    this.setLevel(level);
  }

  setLevel(level: number): this {
    const tier = levelTier(level);
    this.t.setText(`+${level}`);
    const w = this.t.width + this.size * 0.9;
    const h = this.size * 1.32;
    const r = h / 2;
    const lw = Math.max(2, this.size / 14);
    const pad = Math.ceil(lw);
    const key = shapeTexture(this.scene, `badge|${tier.fill}|${tier.rim}|${this.size}|${Math.round(w)}`, w + pad * 2 + 2, h + pad * 2 + 3, (g) => {
      const ox = pad;
      const oy = pad;
      g.fillStyle(0x000000, 0.35).fillRoundedRect(ox + 2, oy + 3, w, h, r);
      g.fillStyle(tier.fill, 1).fillRoundedRect(ox, oy, w, h, r);
      g.fillStyle(0xffffff, 0.16).fillRoundedRect(ox + 3, oy + 3, w - 6, h * 0.42, { tl: r - 3, tr: r - 3, bl: 4, br: 4 });
      g.lineStyle(lw, tier.rim, 1).strokeRoundedRect(ox, oy, w, h, r);
    });
    this.g.setTexture(key).setPosition(-w / 2 - pad, -h / 2 - pad);
    return this;
  }
}
