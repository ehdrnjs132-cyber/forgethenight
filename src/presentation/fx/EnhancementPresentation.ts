// EnhancementPresentation (§7, §24): hammer, impact, result effects and banners.
// It only plays back a result the core already decided and saved (§6.4); it never rolls anything.
import Phaser from 'phaser';
import { OUTCOME_INFO } from '../../config/enhancement';
import { ELEMENT_INFO } from '../../config/weapons';
import { weaponDisplayName } from '../../config/swordNames';
import { MILESTONES, milestoneTier } from '../../config/appearance';
import type { EnhanceResult } from '../../core/systems/enhancement';
import { C, DISPLAY, FONT, css } from '../theme';
import type { Sfx } from '../audio/sfx';
import type { WeaponView } from '../ui/weaponView';

/** Whoever swings the hammer: the blacksmith sprite, or the drawn hammer as a fallback. */
export interface Swing {
  /** `great`: the strike that is about to land is a great success (the forge jumps for it). */
  raise(great?: boolean): Promise<void>;
  strike(): Promise<void>;
  recover(): void;
}

export interface PresentationParts {
  weapon: WeaponView;
  swing: Swing;
  /** World point where the hammer meets the weapon. */
  impact: { x: number; y: number };
  /** Where result banners appear. */
  bannerAt: { x: number; y: number };
  sfx: Sfx;
}

export interface PlayHooks {
  /** Called on the impact frame, so the new level appears exactly as the hammer lands. */
  onImpact: () => void;
  /**
   * The awakening holds the input longer than a normal strike: true when that extra wait starts, false
   * when it ends. The forge stops the stamina drain meanwhile (QA 2026-11-27: 40 → 31 during it).
   */
  onHold?: (held: boolean) => void;
}

export const HAMMER_IDLE = 32;

export class EnhancementPresentation {
  /** Accessibility: shake and flash can be reduced (§21.8). */
  reduceMotion = false;

  constructor(private readonly scene: Phaser.Scene, private readonly p: PresentationParts) {}

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.scene.time.delayedCall(ms, () => resolve()));
  }

  private shake(ms: number, intensity: number) {
    if (!this.reduceMotion) this.scene.cameras.main.shake(ms, intensity);
  }

  private flash(ms: number, color: number) {
    if (this.reduceMotion) return;
    const c = Phaser.Display.Color.IntegerToColor(color);
    this.scene.cameras.main.flash(ms, c.red, c.green, c.blue, false);
  }

  /**
   * A Higgsfield painting (public/assets/fx/enh_*.jpg, drawn on black) added over the anvil: it blooms from
   * small to `size` px across and fades. All the glow of an enhancement is these paintings (2026-11-30).
   */
  private paint(key: string, size: number, ms: number, o: { tint?: number; alpha?: number; spin?: number; delay?: number; flat?: number; dy?: number; from?: number } = {}) {
    const tex = `fx-${key}`;
    if (!this.scene.textures.exists(tex)) return;
    const { x, y } = this.p.impact;
    const run = () => {
      const img = this.scene.add.image(x, y + (o.dy ?? 0), tex).setBlendMode(Phaser.BlendModes.ADD).setDepth(19);
      if (o.tint !== undefined) img.setTint(o.tint);
      const k = size / img.width;
      const flat = o.flat ?? 1;
      img.setScale(k * (o.from ?? 0.35), k * (o.from ?? 0.35) * flat).setAlpha(o.alpha ?? 1).setAngle(Phaser.Math.Between(-12, 12));
      this.scene.tweens.add({ targets: img, scaleX: k, scaleY: k * flat, duration: Math.min(220, ms * 0.35), ease: 'Cubic.easeOut' });
      if (o.spin) this.scene.tweens.add({ targets: img, angle: img.angle + o.spin, duration: ms, ease: 'Sine.easeOut' });
      this.scene.tweens.add({ targets: img, alpha: 0, delay: ms * 0.35, duration: ms * 0.65, ease: 'Sine.easeIn', onComplete: () => img.destroy() });
    };
    if (o.delay) this.scene.time.delayedCall(o.delay, run);
    else run();
  }

  /** Result texts still on screen; the next attempt clears them so two results never overlap. */
  private live: Phaser.GameObjects.Text[] = [];
  /** Weapons that already had their +10 awakening pause (bouncing around +10 only pauses once). */
  private awakened = new Set<string>();

  private clearBanners() {
    for (const o of this.live) {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    }
    this.live = [];
  }

  /**
   * Big result text, popped in on the impact frame; it fades on its own after `hold` ms.
   * `hold` is short for everyday results and longer for rare ones.
   */
  banner(title: string, sub: string, color: number, size = 54, dy = 0, hold = 950) {
    const { x } = this.p.bannerAt;
    const y = this.p.bannerAt.y + dy;
    const t = this.scene.add
      .text(x, y, title, { fontFamily: `${DISPLAY}`, fontSize: `${size}px`, fontStyle: '800', color: css(color), stroke: '#000000', strokeThickness: 8, resolution: 2 })
      .setOrigin(0.5)
      .setDepth(30);
    const s = this.scene.add
      .text(x, y + size * 0.72, sub, { fontFamily: FONT, fontSize: '18px', fontStyle: '700', color: css(C.text), stroke: '#000000', strokeThickness: 5, resolution: 2 })
      .setOrigin(0.5)
      .setDepth(30);
    for (const o of [t, s]) {
      this.live.push(o);
      o.setAlpha(0).setScale(0.6);
      this.scene.tweens.add({ targets: o, alpha: 1, scale: 1, duration: 140, ease: 'Back.easeOut' });
      this.scene.tweens.add({
        targets: o,
        alpha: 0,
        y: o.y - 14,
        delay: hold,
        duration: 260,
        onComplete: () => {
          this.live = this.live.filter((l) => l !== o);
          o.destroy();
        },
      });
    }
  }

  private shatter() {
    const { weapon } = this.p;
    weapon.setVisible(false);
    const cam = this.scene.cameras.main;
    const dim = this.scene.add.rectangle(cam.width / 2, cam.height / 2, cam.width, cam.height, 0x000000, 0).setDepth(18);
    this.scene.tweens.add({ targets: dim, fillAlpha: 0.45, duration: 90, yoyo: true, hold: 200, onComplete: () => dim.destroy() });
  }

  /** The camera leans in on the hit and springs back. */
  private punch(amount = 0.03, ms = 90) {
    if (this.reduceMotion) return;
    const cam = this.scene.cameras.main;
    // the forge camera rests at zoom 1; any lean-in still running is cut short by the hit
    this.scene.tweens.killTweensOf(cam);
    cam.setZoom(1 + amount);
    this.scene.tweens.add({ targets: cam, zoom: 1, duration: ms, ease: 'Quad.easeOut' });
  }

  /**
   * Awakening (+10, +20 …), user 2026-11-30: "각성시 마다 연출 더 화려하게". The room darkens, a painted pillar of
   * light drops onto the anvil, a rune circle spins flat round it and golden bursts go off. Grows with the tier.
   */
  private awakening(glow: number, tier: number) {
    const { x, y } = this.p.impact;
    const cam = this.scene.cameras.main;
    const s = 1 + Math.min(5, tier) * 0.12;

    // the room darkens for a moment so the light reads
    if (!this.reduceMotion) {
      const dim = this.scene.add.rectangle(cam.width / 2, cam.height / 2, cam.width, cam.height, 0x000000, 0).setDepth(16).setScrollFactor(0);
      this.scene.tweens.add({ targets: dim, fillAlpha: 0.5, duration: 120, yoyo: true, hold: 650, onComplete: () => dim.destroy() });
    }

    // the pillar of light, its glowing foot on the anvil
    if (this.scene.textures.exists('fx-enh_pillar')) {
      // its glowing pool (93% down the picture) sits on the anvil face
      const beam = this.scene.add.image(x, y + 10, 'fx-enh_pillar').setOrigin(0.5, 0.93).setBlendMode(Phaser.BlendModes.ADD).setDepth(19);
      const k = (cam.height * 1.05) / beam.height;
      beam.setScale(k * 0.2 * s, k).setAlpha(0);
      this.scene.tweens.add({ targets: beam, alpha: 1, scaleX: k * s, duration: 160, ease: 'Cubic.easeOut' });
      this.scene.tweens.add({ targets: beam, alpha: 0, scaleX: k * 0.1, delay: 620, duration: 560, ease: 'Cubic.easeIn', onComplete: () => beam.destroy() });
    }
    // the rune circle, flat on the floor round the anvil, turning
    this.paint('enh_rune', 300 * s, 1500, { flat: 0.38, spin: 160, dy: 14, from: 0.2 });
    // golden bursts: the element's colour, then gold
    this.paint('enh_great', 760 * s, 1300, { tint: glow, spin: 30 });
    this.paint('enh_great', 560 * s, 1100, { delay: 160, spin: -40 });
    this.paint('enh_great', 420 * s, 900, { delay: 320, alpha: 0.8 });

    this.flash(220, 0xffffff); // neutral, not the element colour
    this.shake(420, 0.012 + Math.min(5, tier) * 0.002);
    this.punch(0.06, 260);
  }

  /** The weapon jumps up in size and settles (bigger for bigger results), with a little twist. */
  private pop(scale: number, ms = 380) {
    const w = this.p.weapon;
    this.popTween?.stop();
    w.setScale(scale).setAngle(scale > 1.3 ? -4 : -2);
    this.popTween = this.scene.tweens.add({ targets: w, scale: 1, angle: 0, duration: ms, ease: 'Back.easeOut' });
  }

  private popTween: Phaser.Tweens.Tween | null = null;
  private joltTween: Phaser.Tweens.TweenChain | null = null;
  /** Where the weapon rests on the anvil (a jolt always returns it exactly there). */
  private rest: { x: number; y: number } | null = null;

  /**
   * The hammer lands: the weapon bounces on the anvil and rattles with it (user 2026-11-30: "모루 흔들리듯이
   * 무기도 흔들리는 연출"). Harder for heavier blows.
   */
  private jolt(tier: number) {
    const w = this.p.weapon;
    if (!this.rest) this.rest = { x: w.x, y: w.y };
    const { x, y } = this.rest;
    this.joltTween?.stop();
    w.setPosition(x, y);
    if (this.reduceMotion) return;
    const hop = 10 + tier * 3;
    const shake = 5 + tier * 1.5;
    this.joltTween = this.scene.tweens.chain({
      targets: w,
      tweens: [
        { y: y - hop, angle: -3, duration: 70, ease: 'Quad.easeOut' },
        { y, angle: 0, duration: 110, ease: 'Bounce.easeOut' },
        { x: { from: x - shake, to: x + shake }, duration: 40, yoyo: true, repeat: 2, ease: 'Sine.easeInOut' },
        { x, duration: 40 },
      ],
      onComplete: () => w.setPosition(x, y),
      onStop: () => w.setPosition(x, y),
    });
  }

  /** "N연속!" - successes in a row on this weapon, hotter as the run goes on. */
  private combo(n: number) {
    this.p.sfx.cue('ENH-08');
    // beside the anvil, clear of the result banner and the top bar
    const x = this.p.impact.x + 150;
    const y = this.p.impact.y - 110;
    const hot = n >= 7 ? 0xff4fd8 : n >= 5 ? 0xff5a2a : n >= 3 ? 0xffb02e : 0xffe2a0;
    const t = this.scene.add
      .text(x, y, '🔥 ' + n + '연속!', { fontFamily: DISPLAY, fontSize: Math.min(44, 26 + n * 2) + 'px', fontStyle: '900', color: css(hot), stroke: '#000000', strokeThickness: 7, resolution: 2 })
      .setOrigin(0.5)
      .setDepth(31)
      .setScale(1.8)
      .setAlpha(0);
    this.live.push(t);
    this.scene.tweens.add({ targets: t, scale: 1, alpha: 1, angle: { from: -8, to: 0 }, duration: 220, ease: 'Back.easeOut' });
    this.scene.tweens.add({
      targets: t,
      alpha: 0,
      y: y - 20,
      delay: 700,
      duration: 260,
      onComplete: () => {
        this.live = this.live.filter((l) => l !== t);
        t.destroy();
      },
    });
  }

  async play(result: EnhanceResult, hooks: PlayHooks): Promise<void> {
    const { swing, sfx, weapon } = this.p;
    const tier = milestoneTier(result.weaponBefore.level);
    const info = OUTCOME_INFO[result.outcome];
    const before = result.weaponBefore.level;
    const after = result.weaponAfter?.level ?? null;

    // A sword that reaches a new form shows its new name under the result.
    const newName = result.weaponAfter ? weaponDisplayName(result.weaponAfter) : '';
    const renamed = result.weaponAfter !== null && newName !== weaponDisplayName(result.weaponBefore) ? `  ·  「${newName}」` : '';

    // QA 2026-11-20: the previous result's text goes the moment a new attempt starts, so results never overlap
    this.clearBanners();

    // 1–2: raise (starts on the click itself), then a fast drop
    sfx.raise();
    await swing.raise(result.outcome === 'great');
    // (the slow suspense beat before the drop was removed 2026-11-27 at the user's request)
    await swing.strike();

    // 3–7: ONE frame — metal sound, shake, sparks, the new number and the result banner all land together
    sfx.strike(tier);
    this.shake(120 + tier * 30, 0.004 + tier * 0.0016);
    this.paint('enh_success', 200 + tier * 30, 260, { alpha: 0.85 });
    this.punch(0.02 + tier * 0.006);
    swing.recover();
    hooks.onImpact();
    this.jolt(tier);

    const density = 1 + tier * 0.35;
    // a +10 awakening the player has not seen on this weapon: the new look and name get a moment
    const m = result.milestone;
    const firstAwakening = !!m && m.level === MILESTONES[0].level && !this.awakened.has(result.weaponBefore.id);
    if (firstAwakening) this.awakened.add(result.weaponBefore.id);
    // how long the result stays before the next attempt may start (short for everyday results)
    let settle = 140;
    switch (result.outcome) {
      case 'great':
        // sharper: brighter metal, white-gold flash, a bigger number
        if (result.divine) sfx.either('ENH-10', () => sfx.great());
        else if (result.miracle) sfx.either('ENH-11', () => sfx.great());
        else sfx.great();
        this.flash(120, 0xffd34d);
        this.punch(0.06, 160);
        this.shake(200, 0.012 + tier * 0.002);
        this.paint('enh_great', (result.divine ? 860 : 680) * density ** 0.3, result.divine ? 1300 : 900, { spin: 25 });
        this.paint('enh_success', 380, 420, { delay: 60 });
        weapon.flare(0xffd34d, 1.4);
        this.pop(1.45, 520);
        // skill-made great successes say where they came from
        this.banner(
          result.divine ? '신의 망치!' : result.miracle ? '기적의 불꽃!' : `${info.name}!`,
          `+${before} → +${after}${renamed}`,
          result.divine ? 0xffe27a : info.color,
          result.divine ? 72 : 66,
          0,
          900,
        );
        // 기적의 불꽃 / 과열 단조 actually fired (QA 2026-11-27): its own tag and colour above the result,
        // so it never reads like a plain great success from the table
        if (result.miracle && !result.divine) {
          this.paint('enh_great', 460, 700, { tint: 0xff7ad9, delay: 120 });
          // under the result; further down when a milestone banner takes that spot
          this.banner('✦ 기적의 불꽃 발동', '성공이 대성공으로 바뀌었다', 0xff8ae0, 30, result.milestone ? 178 : 92, 1100);
        }
        settle = 220;
        break;
      case 'success':
        // short: one ping, a quick burst, the number
        sfx.success();
        this.pop(1.22);
        this.paint('enh_success', 400 * density ** 0.3, 460);
        weapon.flare(0xff9a3c, 0.7);
        if (tier >= 1) this.paint('enh_great', 420, 560, { tint: 0xff9a3c, alpha: 0.5 });
        this.banner(info.name, `+${before} → +${after}${renamed}`, info.color, 50, 0, 520);
        break;
      case 'keep':
        sfx.keep();
        this.paint('enh_success', 200, 320, { tint: 0x9a8d7a, alpha: 0.5 });
        this.banner(info.name, `+${before} 그대로`, info.color, 42, 0, 480);
        break;
      case 'down':
        sfx.down();
        this.paint('enh_down', 420, 560);
        // at +0 there is nothing lower: say so instead of "+0 → +0" (QA 2026-11-20)
        this.banner(info.name, before === after ? `+${before} · 최저 단계로 유지` : `+${before} → +${after}${renamed}`, info.color, 48, 0, 560);
        break;
      case 'destroy':
        // short and dry: crack, shards, a beat of silence
        sfx.shatter();
        sfx.silence(260);
        this.flash(160, C.danger);
        this.shake(240, 0.016);
        this.shatter();
        this.paint('enh_destroy', 820, 820, { spin: 12 });
        this.punch(0.07, 200);
        this.banner(
          info.name,
          result.phoenix !== null
            ? `불사조의 모루 — 잿더미에서 +${result.phoenix}으로 되살아난다`
            : `${weaponDisplayName(result.weaponBefore)} +${before}이(가) 영구히 사라졌습니다`,
          C.dangerHi,
          60,
          0,
          900,
        );
        settle = 420;
        if (result.phoenix !== null) {
          // the revived weapon rises from the ashes
          settle = 640;
          this.scene.time.delayedCall(420, () => {
            weapon.setVisible(true).setAlpha(0);
            this.scene.tweens.add({ targets: weapon, alpha: 1, duration: 360 });
            weapon.flare(0xff4fa0, 1.2);
            this.paint('enh_great', 460, 700, { tint: 0xff4fa0 });
          });
        }
        break;
    }

    if (result.protectedFrom) sfx.cue('ENH-13');
    // successes in a row on this weapon (from the second one)
    const streak = result.weaponAfter?.streak ?? 0;
    if ((result.outcome === 'success' || result.outcome === 'great') && streak >= 2) this.combo(streak);

    // the strike's own wait; anything a milestone adds on top is held time (no stamina drain)
    const normalSettle = settle;
    // §7.4: milestone on top, in the same moment (no second beat)
    if (m) {
      const glow = ELEMENT_INFO[result.weaponBefore.element].glow;
      sfx.awaken(m.tier);
      this.awakening(glow, m.tier);
      weapon.flare(glow, 2.2);
      this.pop(1.7, 900);
      if (firstAwakening) {
        // the first awakening: room to see the new form and its name
        this.banner(m.name, `+${m.level} 도달${renamed}`, 0xffe2a0, 54, 104, 1700);
        settle = Math.max(settle, 1500);
      } else {
        // every awakening gets its moment now (user 2026-11-30: "각성시 마다 연출 더 화려하게")
        this.banner(m.name, `+${m.level} 도달`, 0xffe2a0, 50, 104, 1200);
        settle = Math.max(settle, 1000);
      }
    }

    await this.wait(normalSettle);
    if (settle > normalSettle) {
      hooks.onHold?.(true);
      try {
        await this.wait(settle - normalSettle);
      } finally {
        hooks.onHold?.(false);
      }
    }
  }
}
