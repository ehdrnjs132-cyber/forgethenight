import Phaser from 'phaser';
import { C, label } from '../theme';
import { playSound } from '../audio/bank';
import { skinBox } from './skin';
import { t } from '../../i18n';

/**
 * Keyboard hints are not shown on the buttons any more (user 2026-11-30: "단축키 표시 없어도 되고"); the keys
 * still work. Strips " · S", " · Space", "Esc", "K · Esc"… from the end of a sub line.
 */
export function stripKeys(sub: string): string {
  let t = sub;
  for (let i = 0; i < 3; i++) t = t.replace(/\s*·\s*(Space|Esc|Enter|[A-Z])$/, '').replace(/^(Space|Esc|Enter|[A-Z])(\s*·\s*Esc)?$/, '');
  return t;
}

/** Every button press clicks (user 2026-11-30: "버튼 누를때 버튼음 추가"). */
function pressSound() {
  playSound('UI-01');
}

export type Variant = 'gold' | 'dark' | 'danger' | 'ghost';

export interface ButtonOpts {
  variant?: Variant;
  sub?: string;
  size?: number;
  /** Font size of the sub line (default 12). */
  subSize?: number;
  onClick: () => void;
}

const LOOK: Record<Variant, { fill: number; hover: number; edge: number; text: number; sub: number }> = {
  gold: { fill: 0xc98a2e, hover: 0xe3a443, edge: 0xffe2a0, text: 0x1a0f05, sub: 0x3a2208 },
  dark: { fill: 0x1f1a16, hover: 0x2b241e, edge: 0x5a4632, text: C.text, sub: C.mute },
  danger: { fill: 0x9e1c22, hover: 0xc02830, edge: 0xff8a8a, text: 0xfff1f1, sub: 0xffcaca },
  ghost: { fill: 0x000000, hover: 0x1a1612, edge: 0x4a3c2c, text: C.mute, sub: C.dim },
};

// ───────────────────────── keyboard and screen-reader access (QA 2026-11-20)
// The buttons are drawn on the canvas, which Tab and screen readers cannot see. Each Button therefore
// gets a real, visually hidden <button> in the page: Tab moves through them, the canvas draws the focus
// ring, Enter/Space press the button, and the accessibility tree lists them with their labels.
const live = new Set<Button>();
let layer: HTMLDivElement | null = null;
let orderDirty = false;
const syncedGames = new WeakSet<Phaser.Game>();

function a11yLayer(): HTMLDivElement {
  if (layer) return layer;
  layer = document.createElement('div');
  layer.id = 'a11y-buttons';
  // visually hidden but focusable and readable (not display:none)
  layer.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;';
  document.body.appendChild(layer);
  return layer;
}

/** Called once per rendered frame: hide buttons of paused or hidden scenes, keep Tab order top-to-bottom. */
function syncA11y(game: Phaser.Game) {
  const keys = game.scene.getScenes(false).map((s) => s.sys.settings.key);
  for (const b of live) if (b.scene?.game === game) b.syncDom();
  if (!orderDirty || !layer || layer.contains(document.activeElement)) return;
  orderDirty = false;
  const list = [...live].filter((b) => b.scene?.game === game);
  list.sort((a, b) => b.sceneOrder(keys) - a.sceneOrder(keys) || a.worldY() - b.worldY() || a.worldX() - b.worldX());
  for (const b of list) layer.appendChild(b.dom);
}

export class Button extends Phaser.GameObjects.Container {
  private readonly bg: Phaser.GameObjects.Graphics;
  /** The painted plate (gold or carved wood), when the skin art is loaded. */
  private readonly plate: Phaser.GameObjects.NineSlice | null;
  private readonly main: Phaser.GameObjects.Text;
  private readonly subText: Phaser.GameObjects.Text | null;
  private enabled = true;
  private hover = false;
  private pressed = false;
  private focused = false;
  /** The hidden page button that stands in for this one for Tab and screen readers. */
  readonly dom: HTMLButtonElement;
  private domShown = false;
  private keyAt = -1e9;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly bw: number,
    private readonly bh: number,
    text: string,
    private readonly opts: ButtonOpts,
  ) {
    super(scene, x, y);
    const look = LOOK[opts.variant ?? 'dark'];
    const size = opts.size ?? 18;
    this.bg = scene.add.graphics();
    this.plate = skinBox(scene, opts.variant === 'gold' ? 'gold' : 'wood', 0, 0, bw, bh);
    const subSize = opts.subSize ?? 12;
    this.main = label(scene, 0, opts.sub ? -Math.round(subSize * 0.75) : 0, text, size, look.text, { weight: 700, origin: [0.5, 0.5] });
    this.subText = opts.sub ? label(scene, 0, size * 0.55 + subSize / 3, stripKeys(t(opts.sub)), subSize, look.sub, { weight: subSize > 12 ? 700 : 400, origin: [0.5, 0.5] }) : null;
    this.add([...(this.plate ? [this.plate] : []), this.bg, this.main, ...(this.subText ? [this.subText] : [])]);
    this.mainSize = size;
    this.subSize = subSize;
    if (this.plate) {
      // painted plates: dark brown on gold, warm cream with a dark edge on wood, both fully opaque
      const gold = opts.variant === 'gold';
      this.main.setColor(gold ? '#2a1204' : '#fff1d6').setStroke(gold ? '#ffe2a0' : '#140904', gold ? 2 : 5);
      this.subText?.setColor(gold ? '#4a2408' : '#f3d9a6').setStroke(gold ? '#ffe2a0' : '#140904', gold ? 1.5 : 4);
      this.subText?.setFontStyle('700');
    }
    this.fit();
    this.setSize(bw, bh);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerover', () => { this.hover = true; this.redraw(); });
    this.on('pointerout', () => { this.hover = false; this.pressed = false; this.redraw(); });
    this.on('pointerdown', () => { this.pressed = true; this.redraw(); });
    this.on('pointerup', () => {
      const fire = this.pressed && this.enabled;
      this.pressed = false;
      this.redraw();
      if (fire) {
        pressSound();
        this.opts.onClick();
      }
    });
    scene.add.existing(this);

    this.dom = document.createElement('button');
    this.dom.type = 'button';
    this.dom.hidden = true;
    this.updateDomLabel();
    this.dom.addEventListener('focus', () => { this.focused = true; this.redraw(); });
    this.dom.addEventListener('blur', () => { this.focused = false; this.redraw(); });
    this.dom.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      // the scene's own Space/Enter shortcuts must not fire a second time
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) {
        this.keyAt = performance.now();
        this.activate();
      }
    });
    this.dom.addEventListener('keyup', (e) => {
      if (e.key === ' ') e.preventDefault();
    });
    // screen readers press buttons with a click, not a key; a click right after our own key press is its echo
    this.dom.addEventListener('click', () => {
      if (performance.now() - this.keyAt > 400) this.activate();
    });
    a11yLayer().appendChild(this.dom);
    live.add(this);
    orderDirty = true;
    if (!syncedGames.has(scene.game)) {
      syncedGames.add(scene.game);
      const game = scene.game;
      game.events.on(Phaser.Core.Events.POST_RENDER, () => syncA11y(game));
    }
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      live.delete(this);
      this.dom.remove();
    });
    this.redraw();
  }

  private activate() {
    if (!this.enabled || !this.domShown) return;
    // a short pressed look, like a click
    this.pressed = true;
    this.redraw();
    this.scene?.time.delayedCall(90, () => { this.pressed = false; this.redraw(); });
    pressSound();
    this.opts.onClick();
  }

  private updateDomLabel() {
    const sub = this.subText?.text.trim();
    const text = sub ? `${this.main.text} · ${sub}` : this.main.text;
    if (this.dom.textContent !== text) this.dom.textContent = text;
  }

  /** Index of the scene in the draw order (higher = on top, comes first for Tab). */
  sceneOrder(keys: string[]) {
    return keys.indexOf(this.scene?.sys.settings.key ?? '');
  }

  worldY() {
    return this.getWorldTransformMatrix().ty;
  }

  worldX() {
    return this.getWorldTransformMatrix().tx;
  }

  /** Mirror visibility, enabled state and label into the hidden page button. */
  syncDom() {
    let shown = this.active && this.scene?.sys.settings.status === Phaser.Scenes.RUNNING && this.scene.sys.settings.visible;
    for (let o: Phaser.GameObjects.Container | null = this; shown && o; o = o.parentContainer) if (!o.visible || o.alpha < 0.05) shown = false;
    shown = !!shown;
    if (shown !== this.domShown) {
      this.domShown = shown;
      this.dom.hidden = !shown;
      if (!shown && document.activeElement === this.dom) this.dom.blur();
      orderDirty = true;
    }
    const dis = String(!this.enabled);
    if (this.dom.getAttribute('aria-disabled') !== dis) this.dom.setAttribute('aria-disabled', dis);
    this.updateDomLabel();
  }

  private redraw() {
    const look = LOOK[this.opts.variant ?? 'dark'];
    const fill = this.enabled && this.hover ? look.hover : look.fill;
    const g = this.bg;
    g.clear();
    const dy = this.pressed && this.enabled ? 2 : 0;
    if (this.plate) {
      // painted plate: brighter on hover, darker while pressed; red lacquer for danger, faded for ghost
      const v = this.opts.variant ?? 'dark';
      // carved wood a shade darker than the gold plates, so the gold buttons lead
      const base = v === 'danger' ? 0xff6a5a : v === 'ghost' ? 0xa89888 : v === 'gold' ? 0xffffff : 0xb89c88;
      const shade = this.pressed && this.enabled ? 0.78 : this.hover && this.enabled ? 1 : 0.92;
      const c = Phaser.Display.Color.IntegerToColor(base);
      this.plate.setTint(Phaser.Display.Color.GetColor(c.red * shade, c.green * shade, c.blue * shade));
      this.plate.setAlpha(v === 'ghost' ? 0.7 : 1).setY(dy);
      if (this.focused) {
        g.lineStyle(3, 0x7fd4ff, 1);
        g.strokeRoundedRect(-this.bw / 2 - 4, -this.bh / 2 - 4 + dy, this.bw + 8, this.bh + 8, 12);
      }
      this.main.y = this.mainY + dy;
      if (this.subText) this.subText.y = this.subY + dy;
      return;
    }
    if (this.opts.variant === 'gold' && this.enabled) {
      g.fillStyle(0x000000, 0.35);
      g.fillRoundedRect(-this.bw / 2, -this.bh / 2 + 4, this.bw, this.bh, 9);
    }
    g.fillStyle(fill, this.opts.variant === 'ghost' ? 0.6 : 1);
    g.fillRoundedRect(-this.bw / 2, -this.bh / 2 + dy, this.bw, this.bh, 9);
    g.lineStyle(this.hover && this.enabled ? 2 : 1, look.edge, this.enabled ? 1 : 0.4);
    g.strokeRoundedRect(-this.bw / 2 + 0.5, -this.bh / 2 + 0.5 + dy, this.bw - 1, this.bh - 1, 9);
    if (this.focused) {
      // keyboard focus ring, outside the button so it reads on every variant
      g.lineStyle(3, 0x7fd4ff, 1);
      g.strokeRoundedRect(-this.bw / 2 - 4, -this.bh / 2 - 4 + dy, this.bw + 8, this.bh + 8, 12);
    }
    this.main.y = this.mainY + dy;
    if (this.subText) this.subText.y = this.subY + dy;
  }

  private mainSize = 18;
  private subSize = 12;
  private mainY = 0;
  private subY = 0;

  /**
   * Fit the label inside the frame: the painted border is measured off the plate's scale, the fonts shrink
   * until both lines fit the inner box, and the pair is centred in it (2026-11-30: text ran over the frame).
   */
  private fit() {
    // the plate art has a ~24 px border top/bottom and ~40 px at the sides (152 px tall source)
    const by = this.plate ? Math.max(3, 22 * this.plate.scaleY) : 3;
    const bx = this.plate ? Math.max(8, 36 * this.plate.scaleX) : 8;
    const innerW = this.bw - bx * 2;
    const innerH = this.bh - by * 2;
    const sub = this.subText && this.subText.text.trim() ? this.subText : null;
    const MIN_SUB = 11;
    // 1. two lines, shrinking together
    let ms = this.mainSize;
    let ss = this.subSize;
    const stackH = () => ms * 1.08 + (sub ? 1 + ss * 1.1 : 0);
    const fits = () => {
      this.main.setFontSize(ms);
      sub?.setFontSize(ss);
      return this.main.width <= innerW && (!sub || sub.width <= innerW) && stackH() <= innerH;
    };
    for (let i = 0; i < 40 && !fits() && ms > 9; i++) {
      ms -= 1;
      ss = Math.max(8, ss - 0.6);
    }
    // 2. a flat button whose second line got too small: one line, side by side ("판매 · 1,700G · S")
    if (sub && (ss < MIN_SUB || ms < this.mainSize * 0.75)) {
      let im = Math.min(this.mainSize, innerH / 1.12);
      let is = Math.max(MIN_SUB, Math.min(this.subSize + 1, im * 0.72));
      const gap = 8;
      const widthAt = () => {
        this.main.setFontSize(im);
        sub.setFontSize(is);
        return this.main.width + gap + sub.width;
      };
      for (let i = 0; i < 40 && widthAt() > innerW && im > 10; i++) {
        im -= 1;
        is = Math.max(10, is - 0.5);
      }
      // only when it really fits (long English labels may not: then the two shrunk lines stay)
      if ((im >= ms || is > ss) && widthAt() <= innerW) {
        const total = this.main.width + gap + sub.width;
        this.main.setOrigin(0, 0.5).setX(-total / 2);
        sub.setOrigin(0, 0.5).setX(-total / 2 + this.main.width + gap);
        this.mainY = 0;
        this.subY = 1;
        sub.setVisible(true);
        return;
      }
      this.main.setFontSize(ms);
      sub.setFontSize(ss);
    }
    this.main.setOrigin(0.5, 0.5).setX(0);
    sub?.setOrigin(0.5, 0.5).setX(0);
    const top = -stackH() / 2;
    this.mainY = sub ? top + (ms * 1.08) / 2 : 0;
    this.subY = top + ms * 1.08 + 1 + (ss * 1.1) / 2;
    this.subText?.setVisible(!!sub);
  }



  setEnabled(on: boolean): this {
    this.enabled = on;
    // disabled: dimmed but still readable (0.42 made the labels vanish on the painted plates)
    this.setAlpha(on ? 1 : this.plate ? 0.62 : 0.42);
    if (this.input) this.input.cursor = on ? 'pointer' : 'default';
    this.redraw();
    return this;
  }

  isEnabled() {
    return this.enabled;
  }

  private halo: Phaser.GameObjects.Graphics | null = null;
  private haloTweens: Phaser.Tweens.Tween[] = [];

  /** A pulsing gold glow and a gentle beat: "press me next" (stamina gone → 다음 날). */
  setHighlight(on: boolean): this {
    if (on === !!this.halo) return this;
    for (const t of this.haloTweens) t.stop();
    this.haloTweens = [];
    this.halo?.destroy();
    this.halo = null;
    this.setScale(1);
    if (!on) return this;
    const g = this.scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    for (let i = 6; i >= 1; i--) g.fillStyle(0xffc24a, 0.06 * i).fillRoundedRect(-this.bw / 2 - i * 5, -this.bh / 2 - i * 5, this.bw + i * 10, this.bh + i * 10, 14 + i * 4);
    this.addAt(g, 0);
    this.halo = g;
    this.haloTweens.push(this.scene.tweens.add({ targets: g, alpha: { from: 0.35, to: 1 }, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    this.haloTweens.push(this.scene.tweens.add({ targets: this, scale: 1.05, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    return this;
  }

  setLabel(text: string, sub?: string): this {
    if (this.main.text === t(text) && (sub === undefined || this.subText?.text === stripKeys(t(sub)))) return this;
    this.main.setText(text);
    if (this.subText && sub !== undefined) this.subText.setText(stripKeys(t(sub)));
    this.fit();
    this.redraw();
    return this;
  }
}
