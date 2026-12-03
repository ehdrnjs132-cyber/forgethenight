// Skill tree screen — the star disc (user request 2026-11-26, after a constellation-style reference):
// a round stone disc split into five sectors (확률 · 속도 · 체력 · 골드 · 보험), each a constellation of
// small stars (+5% / +0.5%p) and big stars (special skills). The whole disc is visible at once; learned
// stars and the lines between them glow. Drag to look around, wheel or ＋/− to zoom, tap a star for its
// effect and price. Our own drawing: stone, lines and dots, no copied art.
import Phaser from 'phaser';
import type { GameCore } from '../../core/game';
import { ACTIVE_DIRS, DIRECTION_INFO, FINAL_STARS, RING_PX, SECTOR_DEG, TREE, TREE_BY_ID, type TreeNode } from '../../config/skillTree';
import { checkBuyNode, nodeCost, nodeVisible, ownedCount, ownsNode, treeSpent, type NodeBuyBlock } from '../../core/systems/skillTree';
import { itemCount } from '../../core/systems/economy';
import type { ModalData } from './ModalScene';
import { C, H, W, css, label } from '../theme';
import { Button } from '../ui/button';
import { Sfx } from '../audio/sfx';
import { PORTRAIT } from '../layout';
import { PERKS, TIER_NAME, type PerkTier } from '../../config/rentPerks';
import { TIER_COLOR, drawPerkIcon } from '../ui/perkIcons';

const PANEL_W = PORTRAIT ? W : 400;
const PANEL_H = PORTRAIT ? 360 : H;
const PANEL_X = PORTRAIT ? 0 : W - PANEL_W;
const PANEL_Y = PORTRAIT ? H - PANEL_H : 0;
const MAP_W = PORTRAIT ? W : W - PANEL_W;
const TOP_H = PORTRAIT ? 96 : 70;
const MAP_TOP = TOP_H;
const MAP_BOTTOM = PORTRAIT ? PANEL_Y : H;
const MAP_CX = MAP_W / 2;
const MAP_CY = (MAP_TOP + MAP_BOTTOM) / 2;

/** Disc geometry in world px (the map container is scaled by the zoom). */
const MAX_RING = Math.max(...TREE.map((n) => n.ring));
const STAR_R = RING_PX.first + (MAX_RING - 1) * RING_PX.step;
const DISC_R = STAR_R + 70;
const INNER_R = RING_PX.first - 40;
/** Star sizes in world px. */
const SMALL = 13;
const BIG = 24;
const ROOT = 40;
// three lines fanned upward since 2026-12-03 (골드 and 보험 removed): each sector spans 60° of the upper half
const SECTOR_HALF = 30;
/** The fan: from the anvil (at 0, 0) up and out to DISC_R; its middle sits this far above the anvil. */
const FAN_MID_Y = -(DISC_R + 300) / 2;

const FIT = Math.min(MAP_W / (DISC_R * 2 + 300), (MAP_BOTTOM - MAP_TOP) / (DISC_R + 420));
const ZOOM = { min: FIT, max: 1.4 };

const BLOCK_TEXT: Record<NodeBuyBlock, string> = {
  unknown: '',
  owned: '이미 배웠습니다',
  locked: '이어진 별을 먼저 배워야 합니다',
  gold: '골드가 부족합니다 · 무기를 팔아 마련하세요',
  night: '밤에는 배울 수 없습니다',
  day: '해가 진 뒤에 배울 수 있습니다 · 「다음 날」을 누르세요',
};

/** Where the tree was opened: the forge shows it (view-only), the evening screen lets you learn. */
export interface SkillData {
  from?: 'Forge' | 'Evening';
}

/** Unlearned stars keep a dim dot of their sector colour, like gems not yet lit. */
const mixDot = (col: number) => Phaser.Display.Color.ValueToColor(col).darken(35).color;
const colorOf = (n: TreeNode) => (n.dir === 'root' ? C.gold : DIRECTION_INFO[n.dir].color);
const radiusOf = (n: TreeNode) => (n.id === 'root' ? ROOT : n.major ? BIG : SMALL);

interface NodeView {
  node: TreeNode;
  g: Phaser.GameObjects.Graphics;
  name: Phaser.GameObjects.Text | null;
}

export class SkillScene extends Phaser.Scene {
  private core!: GameCore;
  private sfx = new Sfx();
  private map!: Phaser.GameObjects.Container;
  private links!: Phaser.GameObjects.Graphics;
  private views: NodeView[] = [];
  private detail!: Phaser.GameObjects.Container;
  private goldText!: Phaser.GameObjects.Text;
  private countText!: Phaser.GameObjects.Text;
  private selected = 'root';
  private buyable = new Set<string>();
  private closing = false;
  private from: 'Forge' | 'Evening' = 'Forge';
  private zoom = FIT;
  private drag: { x: number; y: number; mx: number; my: number; moved: boolean } | null = null;
  /** Two fingers down: the distance and zoom when the pinch began, and the disc point between them. */
  private pinch: { dist: number; zoom: number; wx: number; wy: number } | null = null;
  private pulse = 0;

  constructor() {
    super('Skills');
  }

  preload() {
    // the fan's sky and the emblems (Higgsfield, 2026-12-03), loaded the first time the tree opens
    for (const k of ['bg', 'odds', 'speed', 'stamina', 'anvil']) {
      const key = `art-skill_${k}`;
      if (!this.textures.exists(key)) this.load.image(key, `assets/skill/${k}.jpg`);
    }
  }

  create(data: SkillData = {}) {
    // no music of its own: the track that was playing goes on (user 2026-11-30)
    this.core = this.registry.get('core') as GameCore;
    this.from = data.from ?? 'Forge';
    this.closing = false;
    this.views = [];
    this.buyable = new Set();
    this.zoom = FIT;
    // start on the cheapest star that can be bought next, else the anvil
    const open = TREE.filter((n) => n.id !== 'root' && nodeVisible(this.core.state, n) && !ownsNode(this.core.state, n.id)).sort((a, b) => nodeCost(this.core.state, a.id) - nodeCost(this.core.state, b.id));
    this.selected = open[0]?.id ?? 'root';

    // night sky behind the fan (Higgsfield, 2026-12-03), else a drawn one
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x05060c, 0x05060c, 0x120a10, 0x120a10, 1).fillRect(0, 0, W, H);
    if (this.textures.exists('art-skill_bg')) {
      const sky = this.add.image(MAP_CX, (MAP_TOP + MAP_BOTTOM) / 2, 'art-skill_bg');
      sky.setScale(Math.max(MAP_W / sky.width, (MAP_BOTTOM - MAP_TOP) / sky.height)).setAlpha(0.9);
    } else {
      const rnd = new Phaser.Math.RandomDataGenerator(['forge-stars']);
      for (let i = 0; i < 160; i++) {
        bg.fillStyle(0xffffff, rnd.realInRange(0.06, 0.35));
        bg.fillCircle(rnd.between(0, W), rnd.between(0, H), rnd.realInRange(0.5, 1.4));
      }
    }

    // open close enough to read the stars (the disc doubled on 2026-11-27), on the star to buy next
    this.zoom = Math.max(FIT, PORTRAIT ? 0.72 : 0.6);
    const focus = TREE_BY_ID[this.selected];
    // the fan grows upward from the anvil, so the star in focus sits a little below the middle (less empty sky under it)
    this.map = this.add.container(MAP_CX - focus.x * this.zoom, MAP_CY + (MAP_BOTTOM - MAP_TOP) * 0.18 - focus.y * this.zoom).setScale(this.zoom);
    this.drawDisc();
    this.links = this.add.graphics();
    this.map.add(this.links);
    for (const node of TREE) {
      const g = this.add.graphics({ x: node.x, y: node.y });
      const r = radiusOf(node);
      // big stars carry their name; small ones say what they do only when zoomed in
      const name = label(this, node.x, node.y + r + (node.major ? 20 : 14), node.name, node.major ? 22 : 15, C.text, { weight: 900, origin: [0.5, 0.5] }).setStroke('#05060c', 6);
      this.map.add([g, name]);
      this.views.push({ node, g, name });
    }

    // input: one finger drags, two fingers pinch to zoom (user 2026-11-27: "사진 확대하듯이"), a tap selects,
    // a double tap shows the whole disc, the mouse wheel zooms on PC
    this.input.addPointer(1); // a second touch point for the pinch
    this.pinch = null;
    let lastTap = 0;
    const area = this.add.zone(MAP_CX, MAP_CY, MAP_W, MAP_BOTTOM - MAP_TOP).setInteractive();
    area.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.pinch || this.perkWin) return;
      this.drag = { x: p.x, y: p.y, mx: this.map.x, my: this.map.y, moved: false };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const a = this.input.pointer1;
      const b = this.input.pointer2;
      if (this.perkWin) return;
      if (a.isDown && b.isDown) {
        // pinch: scale around the point between the fingers, which also pans with them
        const dist = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        if (!this.pinch) {
          this.tweens.killTweensOf(this.map);
          this.pinch = { dist, zoom: this.zoom, wx: (mx - this.map.x) / this.zoom, wy: (my - this.map.y) / this.zoom };
          this.drag = null;
        }
        const z = Phaser.Math.Clamp((this.pinch.zoom * dist) / this.pinch.dist, ZOOM.min, ZOOM.max);
        this.zoom = z;
        this.map.setScale(z).setPosition(mx - this.pinch.wx * z, my - this.pinch.wy * z);
        return;
      }
      const d = this.drag;
      if (!d || !p.isDown) return;
      if (Math.hypot(p.x - d.x, p.y - d.y) > 10) d.moved = true;
      if (d.moved) this.map.setPosition(d.mx + p.x - d.x, d.my + p.y - d.y);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.pinch) {
        // the pinch ends when either finger lifts; the other one does not start a drag or a tap
        if (!this.input.pointer1.isDown || !this.input.pointer2.isDown) {
          this.pinch = null;
          this.drag = null;
          this.refresh();
        }
        return;
      }
      const d = this.drag;
      this.drag = null;
      if (!d || d.moved) return;
      const now = this.time.now;
      const hit = this.starAt(p.x, p.y);
      if (hit) this.select(hit.id);
      else if (now - lastTap < 320) this.zoomTo(FIT, undefined, undefined, true);
      lastTap = hit ? 0 : now;
    });
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      if (!this.perkWin && p.x < MAP_W && p.y > MAP_TOP) this.zoomTo(this.zoom * (dy > 0 ? 0.88 : 1.14), p.x, p.y);
    });

    // top bar (drawn over the map)
    const top = this.add.graphics();
    top.fillStyle(0x000000, 0.7).fillRect(0, 0, MAP_W, TOP_H);
    label(this, 20, PORTRAIT ? 30 : 26, '스킬트리', PORTRAIT ? 28 : 24, C.gold, { display: true, weight: 900, origin: [0, 0.5] });
    this.countText = label(this, 20, TOP_H - (PORTRAIT ? 22 : 14), '', PORTRAIT ? 14 : 12, C.mute, { weight: 700, origin: [0, 0.5] });
    this.goldText = label(this, MAP_W - 20, PORTRAIT ? 30 : 26, '', PORTRAIT ? 24 : 20, C.goldHi, { weight: 900, origin: [1, 0.5] });
    label(this, MAP_W - 20, TOP_H - (PORTRAIT ? 22 : 14), PORTRAIT ? '드래그로 둘러보기 · 두 손가락으로 확대 · 두 번 탭: 전체' : '드래그로 둘러보기 · 휠로 확대 · 더블클릭: 전체', PORTRAIT ? 13 : 11, C.dim, { weight: 700, origin: [1, 0.5] });
    // in the forge the tree is only a preview: stars are learned after sunset
    if (this.from === 'Forge') {
      label(this, MAP_W / 2, PORTRAIT ? 30 : 26, '🌙 보기 전용 · 해가 진 뒤에 배울 수 있다', PORTRAIT ? 15 : 14, 0xc9b8ff, { weight: 900, origin: [0.5, 0.5] });
    }
    // (the ＋ − ◎ zoom buttons were removed on 2026-11-27: phones pinch, PC uses the wheel)
    // 왕의 하사품 owned this run (user 2026-11-27: "스킬트리창에 패시브스킬 뭐가 적용되어있는지 볼수있는 창")
    const perkCount = PERKS.filter((pk) => (this.core.state.perks?.[pk.id] ?? 0) > 0).length;
    new Button(this, MAP_W - (PORTRAIT ? 120 : 110), TOP_H + (PORTRAIT ? 34 : 28), PORTRAIT ? 220 : 200, PORTRAIT ? 50 : 40, `👑 하사품 ${perkCount}개`, {
      variant: 'gold',
      size: PORTRAIT ? 18 : 15,
      sub: PORTRAIT ? undefined : 'P',
      onClick: () => this.openPerks(),
    }).setDepth(5);
    // 스킬 초기화 서적 (user 2026-11-27: refunds the gold paid for the stars), next to it
    this.resetBtn = new Button(this, MAP_W - (PORTRAIT ? 120 : 110), TOP_H + (PORTRAIT ? 34 : 28) + (PORTRAIT ? 60 : 50), PORTRAIT ? 220 : 200, PORTRAIT ? 50 : 40, '', {
      variant: 'dark',
      size: PORTRAIT ? 16 : 14,
      onClick: () => this.askReset(),
    }).setDepth(5);

    // detail panel
    const pg = this.add.graphics();
    pg.fillStyle(0x0f0c0a, 0.97).fillRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H);
    pg.lineStyle(1, C.edge, 1);
    if (PORTRAIT) pg.lineBetween(0, PANEL_Y + 0.5, W, PANEL_Y + 0.5);
    else pg.lineBetween(PANEL_X + 0.5, 0, PANEL_X + 0.5, H);
    this.detail = this.add.container(PANEL_X, PANEL_Y);
    new Button(this, PANEL_X + PANEL_W / 2, H - (PORTRAIT ? 44 : 40), PANEL_W - 48, PORTRAIT ? 64 : 52, this.from === 'Evening' ? '돌아가기' : '대장간으로', { variant: 'dark', size: PORTRAIT ? 22 : 18, sub: PORTRAIT ? undefined : 'K · Esc', onClick: () => this.close() });
    // test slot only: gold to try the tree quickly
    if (new URLSearchParams(location.search).get('slot') === 'test') {
      new Button(this, 120, TOP_H + 26, 200, 34, '테스트: 골드 +100만', {
        variant: 'ghost',
        size: 13,
        onClick: () => {
          this.core.state = { ...this.core.state, gold: this.core.state.gold + 1_000_000 };
          this.refresh();
        },
      });
    }

    const kb = this.input.keyboard!;
    kb.on('keydown-ESC', () => (this.perkWin ? this.closePerks() : this.close()));
    kb.on('keydown-K', () => (this.perkWin ? this.closePerks() : this.close()));
    kb.on('keydown-ENTER', () => !this.perkWin && this.buy());
    kb.on('keydown-P', () => (this.perkWin ? this.closePerks() : this.openPerks()));
    this.cameras.main.fadeIn(250, 0, 0, 0);
    this.refresh();
  }

  update(_t: number, dt: number) {
    // buyable stars breathe so the next step is easy to find
    this.pulse += dt / 1000;
    const a = 0.55 + 0.45 * Math.sin(this.pulse * 3.2);
    for (const v of this.views) if (this.buyable.has(v.node.id)) v.g.setAlpha(0.75 + 0.25 * a);
  }

  /**
   * The fan of stars (2026-12-03, user: "스킬트리 좀 더 멋있게 … 3갈래 방향"): thin glowing arcs every few rings
   * across the upper half, faint walls between the three lines, each line's emblem and name at its top, and the
   * anvil's emblem at the root. Emblems are Higgsfield line art on black, drawn with an ADD blend.
   */
  private drawDisc() {
    const g = this.add.graphics();
    this.map.add(g);
    const A0 = Math.PI; // left end of the fan
    const A1 = Math.PI * 2; // right end
    // a dark half-disc so the sky stays behind the stars
    g.fillStyle(0x07060d, 0.55).slice(0, 0, DISC_R + 30, A0, A1, false).fillPath();
    // faint colour per line
    for (const dir of ACTIVE_DIRS) {
      const c = SECTOR_DEG[dir];
      g.fillStyle(DIRECTION_INFO[dir].color, 0.045);
      g.slice(0, 0, DISC_R, Phaser.Math.DegToRad(c - SECTOR_HALF + 1), Phaser.Math.DegToRad(c + SECTOR_HALF - 1), false);
      g.fillPath();
    }
    // concentric arcs: a bright one every six rings, faint ones between
    const rings = Math.ceil((DISC_R - INNER_R) / RING_PX.step);
    for (let i = 0; i <= rings; i++) {
      const r = INNER_R + i * RING_PX.step;
      if (r > DISC_R) break;
      const major = i % 6 === 0;
      g.lineStyle(major ? 2.5 : 1, major ? 0xcfc6ff : 0x8a82b0, major ? 0.32 : 0.1);
      g.beginPath().arc(0, 0, r, A0, A1, false).strokePath();
    }
    g.lineStyle(3, 0xe8deff, 0.45).beginPath().arc(0, 0, DISC_R, A0, A1, false).strokePath();
    // walls between the lines (and the fan's two edges), fading outward
    const walls = [-180, ...ACTIVE_DIRS.map((d) => SECTOR_DEG[d] + SECTOR_HALF)];
    for (const deg of walls) {
      const a = Phaser.Math.DegToRad(deg);
      const [c, sn] = [Math.cos(a), Math.sin(a)];
      g.lineStyle(2, 0xcfc6ff, 0.22).lineBetween(c * INNER_R, sn * INNER_R, c * DISC_R, sn * DISC_R);
    }
    // the base line under the fan
    g.lineStyle(2, 0xcfc6ff, 0.28).lineBetween(-DISC_R, 0, -INNER_R, 0).lineBetween(INNER_R, 0, DISC_R, 0);
    // each line's emblem and name just outside its arc
    for (const dir of ACTIVE_DIRS) {
      const d = DIRECTION_INFO[dir];
      const ca = Phaser.Math.DegToRad(SECTOR_DEG[dir]);
      const [x, y] = [Math.cos(ca) * (DISC_R + 170), Math.sin(ca) * (DISC_R + 170)];
      const key = `art-skill_${dir}`;
      if (this.textures.exists(key)) {
        const em = this.add.image(x, y - 60, key).setBlendMode(Phaser.BlendModes.ADD);
        em.setScale(340 / em.width);
        this.map.add(em);
        this.tweens.add({ targets: em, alpha: { from: 0.75, to: 1 }, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      this.map.add(label(this, x, y + 110, d.name, 72, d.color, { display: true, weight: 900, origin: [0.5, 0.5] }).setStroke('#05060c', 8));
    }
    // the anvil at the root
    g.fillStyle(0x07060d, 1).fillCircle(0, 0, INNER_R);
    g.lineStyle(3, 0xe8c27a, 0.8).strokeCircle(0, 0, INNER_R);
    if (this.textures.exists('art-skill_anvil')) {
      const em = this.add.image(0, 0, 'art-skill_anvil').setBlendMode(Phaser.BlendModes.ADD);
      em.setScale((INNER_R * 2.6) / em.width).setAlpha(0.55);
      this.map.add(em);
    }
    // dust of tiny stars across the fan
    const rnd = new Phaser.Math.RandomDataGenerator(['disc-dust']);
    for (let i = 0; i < 220; i++) {
      const r = rnd.realInRange(INNER_R + 10, DISC_R - 10);
      const an = rnd.realInRange(A0, A1);
      g.fillStyle(0xd8cfff, rnd.realInRange(0.05, 0.22)).fillCircle(Math.cos(an) * r, Math.sin(an) * r, rnd.realInRange(0.8, 2));
    }
  }

  private starAt(px: number, py: number): TreeNode | null {
    let best: TreeNode | null = null;
    let bestD = Infinity;
    for (const v of this.views) {
      const n = v.node;
      const d = Math.hypot(px - (this.map.x + n.x * this.zoom), py - (this.map.y + n.y * this.zoom));
      if (d < Math.max(18, radiusOf(n) * this.zoom + 10) && d < bestD) {
        best = n;
        bestD = d;
      }
    }
    return best;
  }

  /** Zoom around a screen point (default: the map centre); `home` also brings the disc back to the middle. */
  private zoomTo(z: number, px = MAP_CX, py = MAP_CY, home = false) {
    const nz = Phaser.Math.Clamp(z, ZOOM.min, ZOOM.max);
    const wx = (px - this.map.x) / this.zoom;
    const wy = (py - this.map.y) / this.zoom;
    this.zoom = nz;
    const tx = home ? MAP_CX : px - wx * nz;
    const ty = home ? MAP_CY - FAN_MID_Y * nz : py - wy * nz;
    this.tweens.killTweensOf(this.map);
    this.tweens.add({ targets: this.map, x: tx, y: ty, scale: nz, duration: 180, ease: 'Cubic.easeOut', onComplete: () => this.refresh() });
  }

  private refresh() {
    const s = this.core.state;
    this.goldText.setText(`${s.gold.toLocaleString()} G`);
    if (this.resetBtn) this.refreshReset();
    this.countText.setText(`배운 별 ${ownedCount(s)} / ${TREE.length - 1} · 이어진 별만 배울 수 있습니다`);
    this.buyable = new Set();
    // lines first: learned ones glow warm white, the rest are faint threads
    const l = this.links;
    l.clear();
    for (const n of TREE) {
      if (!n.from) continue;
      const f = TREE_BY_ID[n.from];
      if (ownsNode(s, n.id)) {
        l.lineStyle(12, colorOf(n), 0.16).lineBetween(f.x, f.y, n.x, n.y);
        l.lineStyle(3.5, 0xfff1c8, 0.95).lineBetween(f.x, f.y, n.x, n.y);
      } else if (ownsNode(s, n.from)) {
        l.lineStyle(2.5, colorOf(n), 0.55).lineBetween(f.x, f.y, n.x, n.y);
      } else {
        l.lineStyle(2.5, 0xd8d0e8, 0.42).lineBetween(f.x, f.y, n.x, n.y);
      }
    }
    const zoomedIn = this.zoom >= 0.85;
    for (const v of this.views) {
      const n = v.node;
      const owned = ownsNode(s, n.id);
      const open = !owned && n.from !== null && ownsNode(s, n.from);
      if (open) this.buyable.add(n.id);
      const col = colorOf(n);
      const r = radiusOf(n);
      const g = v.g;
      g.clear().setAlpha(1);
      if (owned) {
        for (let k = 3; k >= 1; k--) g.fillStyle(col, 0.1 * k).fillCircle(0, 0, r + k * (n.major ? 7 : 4));
        g.fillStyle(col, 1).fillCircle(0, 0, r);
        g.fillStyle(0xffffff, 0.9).fillCircle(0, 0, r * 0.42);
      } else if (open) {
        g.fillStyle(0x100d16, 1).fillCircle(0, 0, r);
        g.lineStyle(n.major ? 4 : 3, col, 1).strokeCircle(0, 0, r);
        g.fillStyle(col, 0.3).fillCircle(0, 0, r * 0.55);
      } else {
        g.fillStyle(0x100d16, 1).fillCircle(0, 0, r);
        g.lineStyle(2.5, 0xd8d0e8, 0.8).strokeCircle(0, 0, r);
        g.fillStyle(mixDot(col), 0.9).fillCircle(0, 0, r * 0.35);
        if (n.major) g.lineStyle(1.5, 0xd8d0e8, 0.45).strokeCircle(0, 0, r - 6);
      }
      if (n.major && n.id !== 'root') g.lineStyle(1.5, owned ? 0xffffff : col, owned ? 0.7 : 0.35).strokeCircle(0, 0, r + 6);
      if (n.id === this.selected) g.lineStyle(3, 0xffffff, 1).strokeCircle(0, 0, r + (n.major ? 14 : 9));
      if (v.name) {
        v.name.setVisible(n.major || zoomedIn || n.id === this.selected);
        v.name.setColor(css(owned ? 0xffffff : open ? col : C.mute));
      }
    }
    this.renderDetail();
  }

  private renderDetail() {
    const d = this.detail;
    d.removeAll(true);
    const s = this.core.state;
    const n = TREE_BY_ID[this.selected];
    const col = colorOf(n);
    const pad = 26;
    const wrap = PANEL_W - pad * 2;
    const big = PORTRAIT ? 1.1 : 1;
    let y = PORTRAIT ? 20 : 36;
    const dirName = n.dir === 'root' ? '시작점' : `${DIRECTION_INFO[n.dir].arrow} ${DIRECTION_INFO[n.dir].name} · ${n.major ? '큰 별' : '작은 별'}`;
    d.add(label(this, pad, y, dirName, 14 * big, col, { weight: 900 }));
    y += 24 * big;
    d.add(label(this, pad, y, n.name, 28 * big, C.text, { weight: 900 }));
    y += 44 * big;
    const desc = label(this, pad, y, n.desc, 17 * big, C.goldHi, { weight: 700, wrap, lineSpacing: 6 });
    d.add(desc);
    y += desc.height + 14;
    if (n.id === 'root') return;
    const owned = ownsNode(s, n.id);
    const block = checkBuyNode(s, n.id, this.from === 'Evening');
    if (n.from && !ownsNode(s, n.from)) {
      d.add(label(this, pad, y, `먼저: ${TREE_BY_ID[n.from].name}`, 13 * big, C.dim, { weight: 700 }));
      y += 24 * big;
    }
    const btnY = PORTRAIT ? Math.min(y + 40, PANEL_H - 120) : y + 44;
    const btn = new Button(this, PANEL_W / 2, btnY, PANEL_W - pad * 2, 62 * big, owned ? '배웠습니다' : `배우기 · ${nodeCost(this.core.state, n.id).toLocaleString()}G${this.wealthNote(n.id)}`, {
      variant: block ? 'dark' : 'gold',
      size: 22 * big,
      sub: owned ? undefined : block ? BLOCK_TEXT[block] : PORTRAIT ? undefined : 'Enter',
      subSize: 13 * big,
      onClick: () => this.buy(),
    });
    btn.setEnabled(!block);
    d.add(btn);
  }

  private select(id: string) {
    this.selected = id;
    this.sfx.click();
    this.refresh();
  }

  private buy() {
    const r = this.core.dispatch({ type: 'BUY_NODE', id: this.selected, evening: this.from === 'Evening' });
    if (r.type !== 'nodeBought') {
      this.sfx.denied();
      return;
    }
    const n = TREE_BY_ID[r.id];
    // small, big and final stars each have a sound (the synth for all of them until the files are in)
    this.sfx.either(FINAL_STARS.has(n.id) ? 'SKL-03' : n.major ? 'SKL-02' : 'SKL-01', () => this.sfx.levelUp());
    const x = this.map.x + n.x * this.zoom;
    const y = this.map.y + n.y * this.zoom;
    const col = colorOf(n);
    const ring = this.add.image(x, y, 'ring').setTint(col).setBlendMode('ADD').setScale(0.2);
    this.tweens.add({ targets: ring, scale: n.major ? 1.4 : 0.8, alpha: 0, duration: 560, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    const burst = this.add.particles(x, y, 'spark', { speed: { min: 50, max: n.major ? 240 : 140 }, lifespan: 480, scale: { start: 0.5, end: 0 }, tint: col, blendMode: 'ADD', emitting: false });
    burst.explode(n.major ? 26 : 12);
    this.time.delayedCall(600, () => burst.destroy());
    // move on to the cheapest star that just opened up, if any
    const next = TREE.filter((m) => m.from === r.id).sort((a, b) => nodeCost(this.core.state, a.id) - nodeCost(this.core.state, b.id))[0];
    if (next) this.selected = next.id;
    this.refresh();
  }

  private perkWin: Phaser.GameObjects.Container | null = null;
  private resetBtn!: Button;

  private refreshReset() {
    const s = this.core.state;
    const books = itemCount(s, 'resetBook');
    this.resetBtn.setLabel(`📕 초기화 · 서적 ${books}권`);
    this.resetBtn.setEnabled(books > 0 && ownedCount(s) > 0 && this.from === 'Evening');
  }

  /** No note beside the price any more (2026-12-01, user: "옆에 재산세 굳이 안 써도 되니까 빼줘"). */
  private wealthNote(_id: string): string {
    return '';
  }

  /** Forget every star and get the gold back, after a confirm. */
  private askReset() {
    const s = this.core.state;
    if (itemCount(s, 'resetBook') <= 0 || ownedCount(s) === 0) return;
    if (this.from !== 'Evening') {
      this.sfx.denied();
      return;
    }
    const refund = treeSpent(s);
    const data: ModalData = {
      kind: 'confirm',
      returnTo: 'Skills',
      danger: true,
      title: '스킬트리를 초기화할까?',
      body: `배운 별 ${ownedCount(s)}개를 모두 지우고 ${refund.toLocaleString()}G를 돌려받는다.\n스킬 초기화 서적 1권을 쓴다. 왕의 하사품은 그대로 남는다.`,
      confirmLabel: '초기화',
      cancelLabel: '그만두기',
      onConfirm: () => {
        const r = this.core.dispatch({ type: 'RESET_TREE', evening: true });
        if (r.type !== 'treeReset') return;
        this.sfx.either('SKL-04', () => this.sfx.coin());
        this.refresh();
        const t = label(this, MAP_CX, MAP_CY, `+${r.refunded.toLocaleString()}G 돌려받았다`, PORTRAIT ? 30 : 26, C.goldHi, { weight: 900, origin: [0.5, 0.5] }).setDepth(50).setStroke('#000', 6);
        this.tweens.add({ targets: t, y: MAP_CY - 50, alpha: 0, delay: 900, duration: 600, onComplete: () => t.destroy() });
      },
    };
    this.scene.launch('Modal', data);
    this.scene.bringToTop('Modal'); // Modal is registered before Skills, so it would draw underneath
    this.scene.pause();
  }

  /** The 왕의 하사품 picked this run, rarest first; they are part of the run and go with it. */
  private openPerks() {
    if (this.perkWin) return;
    this.sfx.click();
    const owned = PERKS.filter((pk) => (this.core.state.perks?.[pk.id] ?? 0) > 0);
    const order: PerkTier[] = ['rainbow', 'gold', 'silver', 'bronze'];
    owned.sort((a, b) => order.indexOf(a.tier) - order.indexOf(b.tier));
    const win = this.add.container(0, 0).setDepth(100);
    this.perkWin = win;
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.72).setInteractive();
    const pw = PORTRAIT ? W - 32 : 760;
    const ph = PORTRAIT ? H - 200 : H - 80;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;
    dim.on('pointerup', (pt: Phaser.Input.Pointer) => {
      if (pt.x < px || pt.x > px + pw || pt.y < py || pt.y > py + ph) this.closePerks();
    });
    const g = this.add.graphics();
    g.fillStyle(0x120d09, 0.98).fillRoundedRect(px, py, pw, ph, 18);
    g.lineStyle(3, C.gold, 0.9).strokeRoundedRect(px, py, pw, ph, 18);
    g.lineStyle(1, C.goldHi, 0.25).strokeRoundedRect(px + 7, py + 7, pw - 14, ph - 14, 13);
    win.add([dim, g]);
    win.add(label(this, W / 2, py + 40, '👑 왕의 하사품', PORTRAIT ? 30 : 28, C.goldHi, { weight: 900, display: true, origin: [0.5, 0.5] }));
    win.add(label(this, W / 2, py + 78, `받은 하사품 ${owned.length}개 · 세금을 낼 때마다 하나씩 · 판이 끝나면 사라진다`, PORTRAIT ? 15 : 14, C.mute, { weight: 700, origin: [0.5, 0.5] }));

    const listTop = py + 104;
    const listH = ph - 104 - 86;
    const rowH = PORTRAIT ? 96 : 84;
    const list = this.add.container(0, listTop);
    const maskG = this.make.graphics({}).fillStyle(0xffffff).fillRect(px + 8, listTop, pw - 16, listH);
    list.setMask(maskG.createGeometryMask());
    win.add(list);
    if (!owned.length) {
      list.add(label(this, W / 2, listH / 2 - 20, '아직 받은 하사품이 없다.', PORTRAIT ? 22 : 20, C.text, { weight: 900, origin: [0.5, 0.5] }));
      list.add(label(this, W / 2, listH / 2 + 16, '세금을 내면 왕이 카드 세 장 중 하나를 골라 준다.', PORTRAIT ? 16 : 15, C.mute, { weight: 700, origin: [0.5, 0.5] }));
    }
    owned.forEach((pk, i) => {
      const lv = this.core.state.perks?.[pk.id] ?? 0;
      const t = TIER_COLOR[pk.tier];
      const y = i * rowH;
      const row = this.add.graphics();
      row.fillStyle(i % 2 ? 0x1a140f : 0x16110c, 1).fillRoundedRect(px + 18, y + 4, pw - 36, rowH - 8, 12);
      row.lineStyle(2, t.main, 0.7).strokeRoundedRect(px + 18, y + 4, pw - 36, rowH - 8, 12);
      const icon = this.add.graphics({ x: px + 18 + 44, y: y + rowH / 2 });
      drawPerkIcon(icon, pk.icon, pk.tier, PORTRAIT ? 62 : 56);
      const tx = px + 18 + 90;
      const name = label(this, tx, y + (PORTRAIT ? 28 : 24), pk.name, PORTRAIT ? 20 : 19, t.hi, { weight: 900, origin: [0, 0.5] });
      const tier = label(this, tx + name.width + 10, y + (PORTRAIT ? 28 : 24), `${TIER_NAME[pk.tier]}${pk.tradeoff ? ' · ⚖ 거래' : ''}`, PORTRAIT ? 13 : 12, pk.tradeoff ? 0xff9a7a : t.main, { weight: 700, origin: [0, 0.5] });
      const lvText = label(this, px + pw - 36, y + (PORTRAIT ? 28 : 24), `Lv ${lv}/${pk.max}`, PORTRAIT ? 17 : 16, lv >= pk.max ? C.goldHi : C.text, { weight: 900, origin: [1, 0.5] });
      const desc = label(this, tx, y + (PORTRAIT ? 62 : 56), pk.text(lv), PORTRAIT ? 16 : 15, C.text, { weight: 700, origin: [0, 0.5], wrap: pw - 160 });
      list.add([row, icon, name, tier, lvText, desc]);
    });

    // scroll: wheel on PC, a finger drag on phones
    const content = owned.length * rowH;
    const minY = Math.min(listTop, listTop + listH - content);
    let dragFrom: { y: number; ly: number } | null = null;
    const inList = (pt: Phaser.Input.Pointer) => pt.x > px && pt.x < px + pw && pt.y > listTop && pt.y < listTop + listH;
    const onWheel = (pt: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      if (inList(pt)) list.y = Phaser.Math.Clamp(list.y - dy * 0.6, minY, listTop);
    };
    const onDown = (pt: Phaser.Input.Pointer) => {
      if (inList(pt)) dragFrom = { y: pt.y, ly: list.y };
    };
    const onMove = (pt: Phaser.Input.Pointer) => {
      if (dragFrom && pt.isDown) list.y = Phaser.Math.Clamp(dragFrom.ly + pt.y - dragFrom.y, minY, listTop);
    };
    const onUp = () => (dragFrom = null);
    this.input.on('wheel', onWheel);
    this.input.on('pointerdown', onDown);
    this.input.on('pointermove', onMove);
    this.input.on('pointerup', onUp);
    win.once(Phaser.GameObjects.Events.DESTROY, () => {
      this.input.off('wheel', onWheel);
      this.input.off('pointerdown', onDown);
      this.input.off('pointermove', onMove);
      this.input.off('pointerup', onUp);
      maskG.destroy();
    });

    win.add(new Button(this, W / 2, py + ph - 44, PORTRAIT ? pw - 60 : 260, PORTRAIT ? 60 : 50, '닫기', { variant: 'dark', size: PORTRAIT ? 20 : 17, sub: PORTRAIT ? undefined : 'P · Esc', onClick: () => this.closePerks() }));
    win.setAlpha(0);
    this.tweens.add({ targets: win, alpha: 1, duration: 160 });
  }

  private closePerks() {
    const w = this.perkWin;
    if (!w) return;
    this.perkWin = null;
    this.sfx.click();
    w.destroy();
  }

  private close() {
    if (this.closing) return;
    this.closing = true;
    this.cameras.main.fadeOut(200, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.resume(this.from);
      this.scene.stop();
    });
  }
}
