// Night (reboot spec PART 3–4): direct-control hack-and-slash against blacksmiths from other worlds.
// Their weapons were really forged with the player's own odds, but how far is hidden ("+??") until the
// SHOWDOWN reveal. Beat every rival to reach dawn; fall and the night is lost (§13 lives and retries).
import { HEROES, heroById, heroOf, type Hero } from '../../config/heroes';
import { busyFrames, calmFrames } from '../perf';
import Phaser from 'phaser';
import { bindMusic } from '../audio/bank';
import type { GameCore } from '../../core/game';
import type { NightWeapon } from '../../core/systems/daynight';
import type { GameOverSummary } from '../../core/state/types';
import { weaponLabel, type Doppelganger } from '../../core/systems/doppelganger';
import { skillTotals } from '../../core/systems/skills';
import { formatDamage, hits, weaponDamage, xpToNext, addXp } from '../../combat/rules';
import { HAMMER, type AttackShape } from '../../config/combat';
import { ELEMENT_INFO, type Element } from '../../config/weapons';
import { weaponDisplayName } from '../../config/swordNames';
import { DOPPEL_COMBAT, REVEAL, TEMPERAMENTS } from '../../config/doppelganger';
import { COMBOS, COMBO_COUNTER_WINDOW, DASH, DOPPEL_AI, HEAVY, HITSTOP, PLAYER_COMBAT, type MoveClass } from '../../config/hackslash';
import { REVIVE } from '../../config/economy';
import { ARMOR_CAP, CRIT_BASE, LAST_STAND_HP, type SkillEffects } from '../../config/skills';
import { milestoneTier } from '../../config/appearance';
import { glowStrength } from '../weaponArt';
import type { WeaponClass } from '../../config/weapons';
import { C, DISPLAY, H, W, css, label } from '../theme';
import { Sfx } from '../audio/sfx';
import { TouchPad, isTouchDevice } from '../ui/touchPad';
import { PORTRAIT } from '../layout';
import { Bubble, RIVAL_STYLE, SMITH_STYLE } from '../ui/speech';
import { LevelBadge } from '../ui/levelBadge';
import { LAST_WORDS, NARRATOR_LINES, TAUNTS, pick } from '../../config/dialogue';
import { inPrologue } from '../../core/systems/prologue';
import { PROP_COUNT } from './BootScene';
import type { ModalData, ModalRequest } from './ModalScene';
import { DUEL_RULES, duel, type DuelFx, type DuelMsg, type MatchInfo } from '../../online/duel';
import { ChatBox } from '../ui/chat';
import { weaponLookTexture, type WeaponLook } from '../weaponArt';
import { FOE_ART, type StageDef } from '../../config/stages';
import { nextStage, stageLand, stageRecommended } from '../../core/systems/stages';
import { THRONE } from '../../config/throne';
import { KING_SLAIN_LINES } from '../../config/story';
import type { StoryData } from './StoryScene';
import { ITEMS as ITEM_DEFS } from '../../config/economy';

export interface NightData {
  weapon: NightWeapon;
  day: number;
  lineup: Doppelganger[];
  /** Online duel (2026-11-20): the same fight, against another player instead of AI rivals. */
  online?: MatchInfo;
  /** 왕성 잠입 (2026-12-01): a stage instead of the night; `lineup` is every wave in order. */
  stage?: {
    def: StageDef;
    waves: Doppelganger[][];
    summons?: Doppelganger[][];
    weaponId: string;
    /** 상성: 1, or a scratch for the wrong kind of weapon. */
    mul?: number;
    /** 살찐 왕 (2026-12-07): how much tougher the tax has made the king's men here. */
    fat?: number;
    /** 진격 (2026-12-07): the health carried over from the last stage tonight, as a share of the max. */
    hp?: number;
  };
}

type AiState = 'arrive' | 'approach' | 'circle' | 'windup' | 'recover' | 'stagger' | 'dash' | 'dead' | 'remote';

interface Rival {
  d: Doppelganger;
  sprite: Phaser.Physics.Arcade.Sprite;
  aura: Phaser.GameObjects.Graphics;
  telegraph: Phaser.GameObjects.Graphics;
  plate: Phaser.GameObjects.Text;
  /** Big "+23" badge over the head (user decision 2026-11-18: levels are shown openly, not hidden). */
  levelTag: Phaser.GameObjects.Container;
  /** Taunts (DAY 1 often, later now and then). */
  bubble: Bubble;
  nextTaunt: number;
  hpBar: Phaser.GameObjects.Graphics;
  sparks: Phaser.GameObjects.Particles.ParticleEmitter;
  hp: number;
  maxHp: number;
  state: AiState;
  t: number;
  heavy: boolean;
  aim: number;
  strafeDir: number;
  dodgeCd: number;
  flinch: number;
  revealed: boolean;
  engagedAt: number;
  shape: AttackShape;
  anim: string;
  /** The rival's own forged weapon, slung on its back and swung on attacks. */
  blade: Phaser.GameObjects.Image | null;
  /** The remote fighter's weapon was thrown: flying or stuck in the ground until they pick it up. */
  bladeOut?: boolean;
}

/** Portrait: a taller field, so the tall phone screen never runs past its bottom edge. */
const ARENA = PORTRAIT ? { width: 1400, height: 2300 } : DOPPEL_AI.arena;
/** HUD title box (DAY · rivals left): beside the HP box in landscape, under it in portrait. */
const TITLE_Y = PORTRAIT ? 112 : 0;
/** Other-world tint so rivals never read as the player. */
const RIVAL_TINT = 0xc9b2ff;
/**
 * The weaponless fighter (art-hero_fist, 2026-11-30): the forged weapon sits in his front fist, at this share
 * of the image (tools/art/process-fighter.ts). Body and blade move in code, every frame.
 */
// the apprentice girl since 2026-11-30, the weapon in her FRONT fist (the back one put the blade across her big
// head and face). The dwarf was 0.402, 0.543.
const FIST = { fx: 0.9, fy: 0.5 };
/** The fighter picture of a hero (falls back to 루비's), and where her fist is (2026-11-30, three heroes). */
function fighterOf(scene: Phaser.Scene, hero: Hero): string {
  const k = `art-hero_fist${hero.suffix}`;
  return scene.textures.exists(k) ? k : 'art-hero_fist';
}
/** The crescent slash pictures are off (2026-12-02). */
const NO_SLASH = false; // back on 2026-12-02 (user: "초승달 연출 추가해 주고")
/** The arc ribbon drawn along a sword's swing (off since 2026-12-02; the after-images stay). */
const SWING_RIBBON = false;

const FIST_BY_TEXTURE: Record<string, { fx: number; fy: number }> = {
  ...Object.fromEntries(HEROES.map((h) => [`art-hero_fist${h.suffix}`, h.fist])),
  // 왕성 잠입 foes (2026-12-01)
  ...Object.fromEntries(Object.entries(FOE_ART).map(([k, v]) => [`art-foe_${k}`, v])),
};
/** Blade angle at rest in the fist (radians, facing right): tip up and forward. */
const HOLD_ANGLE = -0.95;
/**
 * The thrown weapon (user 2026-11-30, like Olaf's axe): it flies to its full range, hurts whoever it passes,
 * sticks in the ground there and must be walked over to pick it up. Until then only punches.
 */
const THROW = { range: 520, speed: 1300, mul: 1.6, radius: 42, pickup: 64, spin: 24 };
/** Bare fists while the weapon is on the ground. */
const PUNCH = { range: 78, arcDeg: 100, mul: 0.35 };

export class NightScene extends Phaser.Scene {
  private core!: GameCore;
  private nd!: NightData;
  private sfx = new Sfx();
  private sk!: Required<SkillEffects>;
  private cls: MoveClass = 'sword';
  private element: Element | null = null;
  private baseDamage = 100;
  private levelGlow = 0;
  private touch: TouchPad | null = null;
  /** The scripted first night: rivals cannot really be beaten, and the loss costs no life. */
  private prologue = false;
  /** Online duel: the match, where the other player is according to the network, and the clock. */
  private online: MatchInfo | null = null;
  /** The stage being played, and which of its waves is on the field. */
  private stage: NightData['stage'] | null = null;
  private wave = 0;
  /** Boss reinforcements already called (index into the stage's summons). */
  private summoned = new Set<number>();
  private remote = { x: 0, y: 0, aim: 0, act: 'idle', held: true };
  private fightAt = 0;
  private endsAt = 0;
  private lastSend = 0;
  private countdown: Phaser.GameObjects.Text | null = null;
  /** The field: the night's own, or a fixed square for duels so both screens agree on positions. */
  private field: { width: number; height: number } = ARENA;
  /** The player's real weapon (user 2026-11-20: show each fighter's own weapon in battle). */
  private myBlade: Phaser.GameObjects.Image | null = null;
  private bladeBusy = new Set<Phaser.GameObjects.Image>();
  /** Weaponless fighters with the real blade in the fist (art-hero_fist loaded). */
  private rig = false;
  /** My thrown weapon: flying, or lying where it landed. */
  private thrown: { vx: number; vy: number; left: number; hit: Set<Rival>; ground: boolean; mark: Phaser.GameObjects.Graphics | null } | null = null;
  /** The aim marker on the ground under me: where the next swing or throw goes. */
  private aimMark!: Phaser.GameObjects.Graphics;
  /** Phones: the throw button is held and dragged (screen px), null otherwise. */
  private throwDrag: { dx: number; dy: number } | null = null;

  private player!: Phaser.Physics.Arcade.Sprite;
  private heroAnim: string | null = null;
  private heroLight!: Phaser.GameObjects.Graphics;
  private chargeRing!: Phaser.GameObjects.Graphics;
  private rivals: Rival[] = [];
  private keys!: Record<'W' | 'A' | 'S' | 'D' | 'SPACE' | 'Q' | 'E' | 'R' | 'ESC', Phaser.Input.Keyboard.Key>;
  private numbers: Phaser.GameObjects.Text[] = [];
  private numberIdx = 0;

  private hp: number = PLAYER_COMBAT.maxHp;
  private maxHp: number = PLAYER_COMBAT.maxHp;
  private invuln = 0;
  private aim = 0;
  private comboStep = 0;
  private swingT = 0;
  private comboWindow = 0;
  private queued = false;
  private charging = false;
  private chargeT = 0;
  private chargeLit = false;
  private heavyCd = 0;
  private dashT = 0;
  private dashCd = 0;
  private dashDir = new Phaser.Math.Vector2(1, 0);
  private skillCd = 0;
  private freeze = 0;
  private comboCount = 0;
  private comboTimer = 0;
  private bestCombo = 0;
  private elapsed = 0;
  private kills = 0;
  private level = 1;
  private xp = 0;
  private xpTotal = 0;
  private damageDealt = 0;
  private ended = false;
  private defeated: Doppelganger[] = [];
  private cards: Phaser.GameObjects.Container[] = [];

  private hud!: {
    hpBar: Phaser.GameObjects.Graphics;
    hpText: Phaser.GameObjects.Text;
    rivals: Phaser.GameObjects.Text;
    combo: Phaser.GameObjects.Text;
    xpBar: Phaser.GameObjects.Graphics;
    xpText: Phaser.GameObjects.Text;
    skills: Phaser.GameObjects.Graphics;
  };

  constructor() {
    super('Night');
  }

  init(data: NightData) {
    this.core = this.registry.get('core') as GameCore;
    this.nd = data;
    const w = data.weapon;
    this.cls = w.kind === 'weapon' ? w.weapon.cls : 'hammer';
    this.element = w.kind === 'weapon' ? w.weapon.element : null;
    this.sk = skillTotals(this.core.state, this.element);
    const raw = w.kind === 'weapon' ? weaponDamage(w.weapon.level, w.weapon.cls) : HAMMER.damage;
    const high = w.kind === 'weapon' && w.weapon.level >= 20 ? this.sk.highLevel : 0;
    this.baseDamage = Math.round(raw * (1 + this.sk.damage + this.sk.mastery + high));
    this.levelGlow = w.kind === 'weapon' ? glowStrength(w.weapon.level) : 0;
    this.online = data.online ?? null;
    this.stage = data.stage ?? null;
    this.wave = 0;
    this.summoned = new Set();
    this.field = this.online ? { width: DUEL_RULES.arena.w, height: DUEL_RULES.arena.h } : ARENA;
    this.prologue = !this.online && !this.stage && inPrologue(this.core.state);
    // duels: both players have the same HP, kept by the server
    this.maxHp = this.online ? DUEL_RULES.hp : Math.round(PLAYER_COMBAT.maxHp + this.sk.maxHp);
    this.myBlade = null;
    this.bladeBusy = new Set();
    const p = this.core.state.player;
    Object.assign(this, {
      hp: this.maxHp, invuln: 0, comboStep: 0, swingT: 0, comboWindow: 0, queued: false, charging: false, chargeT: 0, heavyCd: 0,
      dashT: 0, dashCd: 0, skillCd: 0, freeze: 0, comboCount: 0, comboTimer: 0, bestCombo: 0, elapsed: 0, kills: 0,
      level: p.level, xp: p.xp, xpTotal: 0, damageDealt: 0, ended: false, rivals: [], defeated: [], cards: [], numbers: [], numberIdx: 0,
    });
    // 진격: the next stage starts with what was left of the last one, plus a breather
    if (this.stage?.hp !== undefined) this.hp = Math.max(1, Math.round(this.maxHp * Math.min(1, this.stage.hp)));
  }

  /** A stage's own ground and foes, loaded only when that stage is played. */
  preload() {
    const st = this.nd?.stage;
    if (!st) return;
    if (st.def.ground && !this.textures.exists(`art-${st.def.ground}`)) this.load.image(`art-${st.def.ground}`, `assets/world/${st.def.ground}.jpg`);
    for (const d of [...st.waves.flat(), ...(st.summons ?? []).flat()]) if (d.art && !this.textures.exists(`art-foe_${d.art}`)) this.load.image(`art-foe_${d.art}`, `assets/world/foe_${d.art}.png`);
  }

  private get glowColor(): number {
    return this.element ? ELEMENT_INFO[this.element].glow : 0xd8d0bb;
  }

  // ───────────────────────── setup
  create() {
    // the fight at full frame rate; calm again once it is over (phones)
    busyFrames(this.game);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => calmFrames(this.game));
    bindMusic(this, 'BGM-08', null);
    const F = this.field;
    this.physics.world.setBounds(0, 0, F.width, F.height);
    const art = this.textures.exists('art-night_ground');
    if (this.online && this.textures.exists('art-duel_floor')) {
      // the dwarven dueling ring with its braziers (Higgsfield, 2026-11-30)
      this.add.tileSprite(0, 0, F.width, F.height, art ? 'art-night_ground' : 'ground').setOrigin(0).setAlpha(0.5);
      this.add.image(F.width / 2, F.height / 2, 'art-duel_floor').setDisplaySize(F.width, F.height);
    } else {
      const sg = this.stage?.def.ground ? `art-${this.stage.def.ground}` : null;
      this.add.tileSprite(0, 0, F.width, F.height, sg && this.textures.exists(sg) ? sg : art ? 'art-night_ground' : 'ground').setOrigin(0);
      // the night's props (graves, crystals) do not belong in a stage's village
      if (art && !sg) this.scatterProps();
    }
    const edge = this.add.graphics();
    edge.lineStyle(10, this.online ? 0xd13f3f : 0x6b3fd1, 0.35);
    edge.strokeRect(5, 5, F.width - 10, F.height - 10);

    // no glow disc under her any more (2026-12-01, user: "원형 불빛 … 빼고"): the graphics stays empty
    this.heroLight = this.add.graphics().setDepth(4);
    this.chargeRing = this.add.graphics().setDepth(11);
    this.aimMark = this.add.graphics().setDepth(5).setBlendMode(Phaser.BlendModes.ADD);
    this.thrown = null;
    this.throwDrag = null;

    this.rig = this.textures.exists('art-hero_fist');
    this.heroAnim = !this.rig && this.textures.exists(`anim-hero_${this.cls}_walk`) ? `hero_${this.cls}` : null;
    const start = this.online ? this.online.sides[this.online.you] : { x: F.width / 2, y: F.height / 2 + 120 };
    // real-time silhouette shadows (2026-12-02, user: "몬스터나 캐릭터 실시간 그림자"): one per body, synced every frame
    this.shadows = [];
    this.bladeShadows = [];
    this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncShadows, this);
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncShadows, this);
    this.player = this.physics.add.sprite(start.x, start.y, this.rig ? fighterOf(this, heroOf(this.core.state)) : this.heroAnim ? `anim-${this.heroAnim}_walk` : 'player', 0).setDepth(10);
    this.fitBody(this.player, 96, PLAYER_COMBAT.radius);
    this.addShadow(this.player);
    this.player.setCollideWorldBounds(true);
    const nw = this.nd.weapon;
    this.myBlade = nw.kind === 'weapon' ? this.makeBlade(nw.weapon) : null;
    if (this.myBlade) this.addBladeShadow(this.myBlade, this.player);

    for (let i = 0; i < 90; i++) {
      this.numbers.push(
        this.add
          .text(0, 0, '', { fontFamily: DISPLAY, fontSize: '28px', fontStyle: '900', color: '#ffffff', stroke: '#140a05', strokeThickness: 8, resolution: 2 })
          .setShadow(0, 4, '#000000', 0, true, true)
          .setOrigin(0.5)
          .setDepth(40)
          .setVisible(false),
      );
    }

    this.cameras.main.setBounds(0, 0, F.width, F.height);
    this.cameras.main.startFollow(this.player, true, 0.14, 0.14);
    this.cameras.main.fadeIn(400, 0, 0, 0);
    this.add.image(W / 2, H / 2, 'vignette').setDisplaySize(W, H).setScrollFactor(0).setDepth(90);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,SPACE,Q,E,R,ESC') as typeof this.keys;
    kb.addCapture('W,A,S,D,SPACE,Q,E,R');
    this.keys.ESC.on('down', () => this.askLeave());
    this.keys.SPACE.on('down', () => this.tryDash());
    // element magic, the heavy blow and the locked E/R are gone (2026-11-30): swing, throw, dash
    this.input.mouse?.disableContextMenu();
    this.touch = isTouchDevice()
      ? new TouchPad(this, {
          dash: () => this.tryDash(),
          throwAim: (dx, dy) => (this.throwDrag = { dx, dy }),
          throwRelease: (dx, dy) => {
            this.throwDrag = null;
            this.throwBlade(Math.hypot(dx, dy) > 24 ? Math.atan2(dy, dx) : this.aim);
          },
        })
      : null;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.ended || this.touch) return;
      if (p.rightButtonDown()) this.throwBlade(this.aim);
      else this.queued = true;
    });

    this.buildHud();
    this.intro();
    if (this.online) this.startDuel(this.online);
    else if (this.stage) this.sendWave(0);
    else this.nd.lineup.forEach((d, i) => this.time.delayedCall(900 + i * DOPPEL_AI.arrivalGap * 1000, () => this.arrive(d, i)));
  }

  // ───────────────────────── each fighter's real weapon (2026-11-20)
  /** The forged weapon itself (the same art as in the forge, glowing with its level). */
  private makeBlade(look: WeaponLook): Phaser.GameObjects.Image | null {
    const key = weaponLookTexture(this, look);
    if (!this.textures.exists(key)) return null;
    const img = this.add.image(0, 0, key).setOrigin(0.12, 0.5);
    img.setData('glow', ELEMENT_INFO[look.element].glow);
    img.setScale((96 + Math.min(50, look.level) * 1.1) / img.width);
    const st = glowStrength(look.level);
    if (st > 0) img.preFX?.addGlow(ELEMENT_INFO[look.element].glow, Math.min(5, st * 0.7), 0, false, 0.1, 10);
    return img;
  }

  /** Slung on the back, tip up behind the shoulder; it turns with the fighter. */
  private placeBlade(img: Phaser.GameObjects.Image | null, sp: Phaser.GameObjects.Sprite, faceLeft: boolean) {
    if (this.rig) {
      this.bob(sp);
      if (!img) return;
      if (!this.bladeBusy.has(img)) img.setRotation(faceLeft ? Math.PI - HOLD_ANGLE : HOLD_ANGLE);
      this.toFist(img, sp);
      return;
    }
    if (!img || this.bladeBusy.has(img)) return;
    img.setPosition(sp.x + (faceLeft ? 12 : -12), sp.y - 26);
    img.setRotation(faceLeft ? -Math.PI * 0.32 : -Math.PI * 0.68);
    img.setDepth(sp.depth - 0.5).setAlpha(sp.alpha);
  }

  /** Where the fighter's front fist is right now (follows flip, lean and bob). */
  private fist(sp: Phaser.GameObjects.Sprite): { x: number; y: number } {
    const f = FIST_BY_TEXTURE[sp.texture.key] ?? FIST;
    const dx = (f.fx - 0.5) * sp.displayWidth * (sp.flipX ? -1 : 1);
    const dy = (f.fy - 0.5) * sp.displayHeight;
    const c = Math.cos(sp.rotation);
    const s = Math.sin(sp.rotation);
    return { x: sp.x + dx * c - dy * s, y: sp.y + dx * s + dy * c };
  }

  private toFist(img: Phaser.GameObjects.Image, sp: Phaser.GameObjects.Sprite) {
    const p = this.fist(sp);
    img.setPosition(p.x, p.y).setDepth(sp.depth + 0.5).setAlpha(sp.alpha);
  }

  /**
   * The body moves in code at full frame rate: a stepping sway and bounce while walking, slow breathing
   * at rest, a lean into a swing. Movement is read from the position change (remote fighters have no velocity).
   */
  private bob(sp: Phaser.GameObjects.Sprite) {
    const k = (sp.getData('k') as number) ?? sp.scaleX;
    const last = (sp.getData('last') as { x: number; y: number }) ?? { x: sp.x, y: sp.y };
    const moved = Math.hypot(sp.x - last.x, sp.y - last.y);
    sp.setData('last', { x: sp.x, y: sp.y });
    const run = Phaser.Math.Linear((sp.getData('run') as number) ?? 0, moved > 0.8 ? 1 : 0, 0.18);
    sp.setData('run', run);
    const t = this.time.now / 1000;
    const lean = (sp.getData('lean') as number) ?? 0;
    const step = Math.sin(t * 15);
    sp.setRotation(lean + run * step * 0.07);
    const sy = 1 + run * Math.abs(step) * 0.05 + (1 - run) * Math.sin(t * 3.2) * 0.015;
    sp.setScale(k * (2 - sy) ** 0.5, k * sy);
  }

  /** The real blade sweeps through the attack. */
  private swingBlade(img: Phaser.GameObjects.Image | null, sp: Phaser.GameObjects.Sprite, ang: number, arcDeg: number, ms: number) {
    if (this.rig) {
      this.rigSwing(img, sp, ang, arcDeg, ms);
      return;
    }
    if (!img) return;
    const half = (arcDeg * Math.PI) / 360;
    this.bladeBusy.add(img);
    this.tweens.killTweensOf(img);
    img.setDepth(sp.depth + 0.5).setPosition(sp.x, sp.y - 10).setRotation(ang - half);
    this.tweens.add({
      targets: img,
      rotation: ang + half,
      duration: ms,
      ease: 'Cubic.easeOut',
      onUpdate: () => img.setPosition(sp.x, sp.y - 10),
      onComplete: () => this.time.delayedCall(90, () => this.bladeBusy.delete(img)),
    });
  }

  /** The wind-up before a blow: the blade pulls back behind the shoulder and the body leans away. */
  private rigWindup(img: Phaser.GameObjects.Image | null, sp: Phaser.GameObjects.Sprite, ang: number, arcDeg: number, ms: number) {
    if (!img) return;
    const half = (arcDeg * Math.PI) / 360;
    const side = Math.cos(ang) < 0 ? -1 : 1;
    this.bladeBusy.add(img);
    this.tweens.killTweensOf(img);
    sp.setData('lean', -0.16 * side);
    this.tweens.add({ targets: img, rotation: ang - half * side - 0.55 * side, duration: ms, ease: 'Sine.easeOut', onUpdate: () => this.toFist(img, sp) });
  }

  /**
   * One blow (2026-11-30): a short pull-back, a fast sweep through the arc with a glowing trail, and an
   * overshoot that settles back into the hold. The body leans into it.
   */
  private rigSwing(img: Phaser.GameObjects.Image | null, sp: Phaser.GameObjects.Sprite, ang: number, arcDeg: number, ms: number) {
    const side = Math.cos(ang) < 0 ? -1 : 1;
    // a wider sweep than the hit arc, so the blow reads clearly (2026-11-30)
    const half = (Math.min(340, arcDeg * 1.35 + 30) * Math.PI) / 360;
    // a small step into the blow
    this.tweens.add({ targets: sp, x: sp.x + Math.cos(ang) * 10, y: sp.y + Math.sin(ang) * 10, duration: 90, ease: 'Quad.easeOut' });
    const from = ang - half * side;
    const to = ang + half * side;
    sp.setData('lean', 0.2 * side);
    this.time.delayedCall(Math.max(140, ms * 0.9), () => sp.setData('lean', 0));
    if (!img) return;
    this.bladeBusy.add(img);
    this.tweens.killTweensOf(img);
    if (Math.abs(Phaser.Math.Angle.Wrap(img.rotation - from)) > 0.9) img.setRotation(from - 0.4 * side);
    const trail = this.add.graphics().setDepth(sp.depth + 0.4).setBlendMode(Phaser.BlendModes.ADD);
    const reach = img.displayWidth * 1.05;
    const col = (img.getData('glow') as number) ?? 0xffc24a;
    let prev = img.rotation;
    let ghostAt = 0;
    const sweep = Math.max(90, ms * 0.42);
    this.tweens.add({
      targets: img,
      rotation: to,
      duration: sweep,
      ease: 'Expo.easeOut',
      onUpdate: () => {
        this.toFist(img, sp);
        const p = this.fist(sp);
        // a ribbon from the last blade angle to this one: the weapon's colour, brightest at the edge
        const a0 = Math.min(prev, img.rotation);
        const a1 = Math.max(prev, img.rotation);
        // only a thin crescent band along the blade's outer half (a full pie slice looked like a flat fan)
        const band = (r0: number, r1: number, alpha: number) => {
          trail.fillStyle(col, alpha);
          trail.beginPath();
          trail.arc(p.x, p.y, r1, a0, a1, false);
          trail.arc(p.x, p.y, r0, a1, a0, true);
          trail.closePath();
          trail.fillPath();
        };
        // the ribbon is off (2026-12-02, user: the round arc round the swinger "없애 달라고, 칼 휘두르는 건 그대로"):
        // only the blade and its after-images show the swing
        if (SWING_RIBBON) {
          band(reach * 0.62, reach * 1.08, 0.18);
          band(reach * 0.86, reach * 1.02, 0.45);
        }
        prev = img.rotation;
        // after-images of the blade itself
        if (this.time.now - ghostAt > 24) {
          ghostAt = this.time.now;
          const gh = this.add.image(img.x, img.y, img.texture.key).setOrigin(img.originX, img.originY).setScale(img.scaleX).setRotation(img.rotation).setTint(col).setAlpha(0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(sp.depth + 0.45);
          this.tweens.add({ targets: gh, alpha: 0, duration: 150, onComplete: () => gh.destroy() });
        }
      },
      onComplete: () => {
        this.tweens.add({ targets: trail, alpha: 0, duration: 160, onComplete: () => trail.destroy() });
        const hold = Math.cos(ang) < 0 ? Math.PI - HOLD_ANGLE : HOLD_ANGLE;
        this.tweens.add({
          targets: img,
          rotation: hold,
          duration: Math.max(160, ms * 0.8),
          ease: 'Back.easeOut',
          onUpdate: () => this.toFist(img, sp),
          onComplete: () => this.bladeBusy.delete(img),
        });
      },
    });
  }

  // ───────────────────────── online duel (2026-11-20)
  /** The other player appears as a rival whose moves come from the network instead of the AI. */
  private startDuel(m: MatchInfo) {
    this.sfx.cue('DUL-06-start');
    const them = m.sides[1 - m.you];
    this.remote = { x: them.x, y: them.y, aim: m.you === 0 ? Math.PI : 0, act: 'idle', held: true };
    this.fightAt = Date.now() + m.countdownMs;
    this.endsAt = this.fightAt + m.fightMs;
    this.aim = m.you === 0 ? 0 : Math.PI;
    const d: Doppelganger = {
      id: them.uid,
      name: them.name,
      temperament: 'challenger',
      weapon: { cls: 'sword' as WeaponClass, element: (them.element as Element) ?? 'fire', level: them.level },
      record: { attempts: 0, great: 0, success: 0, keep: 0, down: 0, destroyedWeapons: 0, lostAttempts: 0, lastStep: null, path: [] },
    };
    this.arrive(d, 0);
    const r = this.rivals[0];
    r.state = 'remote';
    r.revealed = true;
    r.nextTaunt = Infinity;
    r.hp = r.maxHp = DUEL_RULES.hp;
    r.sprite.setPosition(them.x, them.y).setImmovable(true);
    this.updatePlate(r);
    this.countdown = label(this, W / 2, H / 2 - 120, '', 110, C.goldHi, { display: true, weight: 900, origin: [0.5, 0.5] }).setScrollFactor(0).setDepth(115).setStroke('#140a05', 12);
    const off = duel.on((msg) => this.onDuel(msg));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
    // chat with the opponent (2026-11-27): Enter to type; the lines float bottom-left and fade
    new ChatBox(this, PORTRAIT ? { mode: 'battle', x: 20, y: H - 150, w: W - 40, grow: 'up', scale: 1.25 } : { mode: 'battle', x: 20, y: H - 44, w: 440, grow: 'up' });
  }

  private onDuel(m: DuelMsg) {
    if (!this.online || !this.scene.isActive()) return;
    const r = this.rivals[0];
    switch (m.t) {
      case 'opp':
        this.remote = { x: m.x, y: m.y, aim: m.aim, act: m.act, held: m.held !== false };
        break;
      case 'oppFx':
        if (r) this.drawRemoteFx(r, m.fx);
        break;
      case 'hp': {
        const mine = this.online.you;
        const target = m.by === mine ? 1 - mine : mine;
        if (target === mine) {
          // the other player's blow landed (decided by the server)
          this.hp = m.hp[mine];
          this.sfx.hurt();
          this.cameras.main.shake(m.dmg >= 30 ? 200 : 100, m.dmg >= 30 ? 0.012 : 0.006);
          this.player.setTintFill(0xff4a4a);
          this.time.delayedCall(80, () => this.player.clearTint());
          this.number(this.player.x, this.player.y - 40, '-' + m.dmg, 0xff6b6b, m.dmg >= 30 ? 30 : 22);
          this.comboCount = 0;
        } else if (r) {
          r.hp = m.hp[1 - mine];
          this.number(r.sprite.x, r.sprite.y - 30, formatDamage(m.dmg), m.dmg >= 30 ? 0xff5a2a : 0xfff0b8, m.dmg >= 30 ? 30 : 24);
          r.sprite.setTintFill(0xffffff);
          this.time.delayedCall(60, () => this.restTint(r.sprite));
        }
        break;
      }
      case 'end':
        this.endDuel(m.winner, m.reason, m.bet);
        break;
      case 'closed':
        if (!this.ended) this.endDuel(null, 'lost', this.online.bet);
        break;
    }
  }

  /** The other player's attack, drawn where they stand, with their own blade. */
  private drawRemoteFx(r: Rival, fx: DuelFx) {
    const col = ELEMENT_INFO[r.d.weapon.element].glow;
    const x = r.sprite.x;
    const y = r.sprite.y;
    if (fx.kind === 'throw') {
      this.remoteThrow(r, fx);
      return;
    }
    if (fx.kind === 'punch') {
      this.punchFx(x, y, fx.ang);
      return;
    }
    this.sfx.swing(fx.kind === 'heavy');
    this.slashSprite(x, y, fx.ang, fx.range, col, fx.power > 1);
    if (fx.kind === 'heavy' || fx.kind === 'element') {
      this.swingBlade(r.blade, r.sprite, fx.ang, 300, 260);
      return;
    }
    this.swingBlade(r.blade, r.sprite, fx.ang, fx.arcDeg ?? 60, 180);
    if (r.anim) r.sprite.play({ key: 'anim-' + r.anim + '_attack', timeScale: 2 });
  }

  private sendFx(fx: DuelFx) {
    if (this.online) duel.send({ t: 'fx', fx });
  }

  /** The other player moves as the network says, eased so it does not jitter. */
  private followRemote(r: Rival, dt: number) {
    const s = r.sprite;
    const k = Math.min(1, dt * 12);
    const nx = s.x + (this.remote.x - s.x) * k;
    const ny = s.y + (this.remote.y - s.y) * k;
    const moving = Math.hypot(nx - s.x, ny - s.y) > 0.6;
    s.setPosition(nx, ny);
    s.setVelocity(0, 0);
    s.setFlipX(Math.cos(this.remote.aim) < 0);
    s.setAlpha(this.remote.act === 'dash' ? 0.5 : 1);
    // they walked over their weapon and picked it up
    if (r.bladeOut && this.remote.held && r.blade && !this.bladeBusy.has(r.blade)) {
      r.bladeOut = false;
      r.blade.getData('mark')?.destroy();
      this.sfx.cue('DUL-09-pickup');
    }
    if (r.anim && moving && !s.anims.isPlaying) s.play('anim-' + r.anim + '_walk');
    else if (r.anim && !moving && s.anims.isPlaying && !s.anims.currentAnim?.key.endsWith('_attack')) s.anims.stop();
    r.aura.setPosition(s.x, s.y + 20);
    r.sparks.setPosition(s.x, s.y);
    r.plate.setPosition(s.x, s.y - 74 - this.liftOf(s));
    r.levelTag.setPosition(s.x, s.y - 116 - this.liftOf(s));
    if (!r.bladeOut) this.placeBlade(r.blade, s, s.flipX);
    else this.bob(s);
    r.hpBar.clear();
    r.hpBar.fillStyle(0x000000, 0.6);
    r.hpBar.fillRoundedRect(s.x - 40, s.y - 52 - this.liftOf(s), 80, 7, 3);
    r.hpBar.fillStyle(0xff4a4a, 1);
    r.hpBar.fillRoundedRect(s.x - 40, s.y - 52 - this.liftOf(s), Math.max(0, (80 * r.hp) / r.maxHp), 7, 3);
  }

  private endDuel(winner: 0 | 1 | null, reason: string, bet: number) {
    if (this.ended || !this.online) return;
    this.ended = true;
    if (winner !== null) this.sfx.cue(winner === this.online.you ? 'DUL-06-win' : 'DUL-06-lose');
    this.player.setVelocity(0, 0);
    const won = winner === this.online.you;
    const draw = winner === null;
    if (won) this.sfx.dawn();
    else if (!draw) this.sfx.fall();
    const lost = reason === 'lost';
    const rows = this.summaryRows().filter(([k]) => k !== '쓰러뜨린 대장장이' && k !== '획득 경험치');
    rows.unshift(['판돈', lost ? '서버가 정리합니다' : draw ? '그대로' : (won ? '+' : '−') + bet.toLocaleString() + 'G']);
    this.openModal({
      kind: 'result',
      tone: won ? 'victory' : 'defeat',
      title: lost ? '연결이 끊겼다' : draw ? '무승부' : won ? '결투에서 이겼다' : '결투에서 졌다',
      subtitle: lost ? '' : reason === 'ko' ? (won ? '상대를 쓰러뜨렸다' : '쓰러졌다') : reason === 'time' ? '시간 종료 · 남은 체력으로 판정' : won ? '상대가 자리를 떴다' : '기권했다',
      rows,
      buttonLabel: '결투장으로',
      onClose: () => this.scene.start('DuelLobby'),
    });
  }

  /** Scale a sheet sprite to `height` px and give it a feet-level circle body of `radius` px. */
  /** A fighter's colour at rest: the other-world tint, or none for a stage foe in its own picture. */
  private restTint(s: Phaser.GameObjects.Sprite) {
    const t = s.getData('restTint') as number | null | undefined;
    s.clearTint();
    if (t !== null) s.setTint(t ?? RIVAL_TINT);
    return s;
  }

  private shadows: { src: Phaser.GameObjects.Sprite; sh: Phaser.GameObjects.Sprite }[] = [];

  /** A black copy of the body lying flat on the ground from its feet: it walks, swings and fades with it. */
  private addShadow(src: Phaser.GameObjects.Sprite) {
    const sh = this.add.sprite(src.x, src.y, src.texture.key, src.frame.name).setTintFill(0x000000).setAlpha(0).setDepth(4).setFlipY(true);
    this.shadows.push({ src, sh });
  }

  private bladeShadows: { src: Phaser.GameObjects.Image; owner: Phaser.GameObjects.Sprite; sh: Phaser.GameObjects.Image }[] = [];

  /** The sword's shadow (2026-12-02, user: "칼 그림자도"): its picture mirrored about its owner's feet and flattened like the body's. */
  private addBladeShadow(src: Phaser.GameObjects.Image, owner: Phaser.GameObjects.Sprite) {
    const sh = this.add.image(src.x, src.y, src.texture.key, src.frame.name).setTintFill(0x000000).setAlpha(0).setDepth(4);
    this.bladeShadows.push({ src, owner, sh });
  }

  /** Every frame (after the bodies moved): each shadow copies its body's frame, facing, size and fade. */
  private syncShadows() {
    for (let i = this.bladeShadows.length - 1; i >= 0; i--) {
      const { src, owner, sh } = this.bladeShadows[i];
      if (!src.active) {
        sh.destroy();
        this.bladeShadows.splice(i, 1);
        continue;
      }
      // a thrown sword far from its owner: no shadow (it flies or sticks in the ground on its own)
      const feet = owner.y + owner.displayHeight * (1 - owner.originY);
      if (!owner.active || Math.abs(src.x - owner.x) > owner.displayWidth * 1.6 || src.y > feet + 10) {
        sh.setVisible(false);
        continue;
      }
      // mirror about the ground line at the feet, squashed by the same k as the body's shadow
      const k = 0.42;
      const c = Math.cos(src.rotation);
      const sn = Math.sin(src.rotation);
      const along = Math.hypot(c, k * sn);
      const across = Math.hypot(sn, k * c);
      if (sh.texture.key !== src.texture.key || sh.frame.name !== src.frame.name) sh.setTexture(src.texture.key, src.frame.name);
      sh.setOrigin(src.originX, src.originY).setFlipX(src.flipX).setFlipY(!src.flipY);
      sh.setPosition(src.x + owner.displayWidth * 0.06, feet + (feet - src.y) * k);
      sh.setRotation(Math.atan2(-k * sn, c)).setScale(src.scaleX * along, src.scaleY * across);
      sh.setVisible(src.visible && owner.visible).setAlpha(0.55 * src.alpha * owner.alpha);
    }
    for (let i = this.shadows.length - 1; i >= 0; i--) {
      const { src, sh } = this.shadows[i];
      if (!src.active) {
        sh.destroy();
        this.shadows.splice(i, 1);
        continue;
      }
      if (sh.texture.key !== src.texture.key || sh.frame.name !== src.frame.name) sh.setTexture(src.texture.key, src.frame.name);
      const feet = src.y + src.displayHeight * (1 - src.originY);
      // lying back from the feet, squashed flat, a little to the side as if the light came from the front left
      sh.setOrigin(src.originX, 0).setPosition(src.x + src.displayWidth * 0.06, feet - 2);
      sh.setFlipX(src.flipX).setScale(src.scaleX * 1.02, src.scaleY * 0.42).setRotation(-src.rotation * 0.3);
      sh.setVisible(src.visible).setAlpha(0.55 * src.alpha);
    }
  }

  private fitBody(s: Phaser.Physics.Arcade.Sprite, height: number, radius: number) {
    const k = height / s.height;
    s.setScale(k);
    s.setData('k', k);
    const r = radius / k;
    s.setCircle(r, s.width / 2 - r, s.height - r * 2.3);
  }

  private scatterProps() {
    const rnd = new Phaser.Math.RandomDataGenerator([`props-${this.nd.day}`]);
    const keys = Array.from({ length: PROP_COUNT }, (_, i) => `art-prop_${i}`).filter((k) => this.textures.exists(k));
    for (let i = 0; i < 26; i++) {
      const x = rnd.between(60, this.field.width - 60);
      const y = rnd.between(60, this.field.height - 60);
      if (Phaser.Math.Distance.Between(x, y, this.field.width / 2, this.field.height / 2) < 300) continue;
      const img = this.add.image(x, y, rnd.pick(keys)).setOrigin(0.5, 0.9);
      img.setScale(rnd.realInRange(0.32, 0.55)).setFlipX(rnd.frac() < 0.5).setDepth(2).setAlpha(0.95);
    }
  }

  private buildHud() {
    const nw = this.nd.weapon;
    const name = nw.kind === 'weapon' ? `${weaponDisplayName(nw.weapon)} +${nw.weapon.level}` : HAMMER.name;
    const fix = <T extends Phaser.GameObjects.Components.ScrollFactor & Phaser.GameObjects.Components.Depth>(o: T) => o.setScrollFactor(0).setDepth(100);
    const back = fix(this.add.graphics());
    back.fillStyle(0x000000, 0.55);
    back.fillRoundedRect(16, 14, 320, 92, 10);
    back.fillRoundedRect(W / 2 - 130, 10 + TITLE_Y, 260, 56, 10);
    const hpBar = fix(this.add.graphics());
    const hpText = fix(label(this, 32, 22, '', 14, C.text, { weight: 700 }));
    fix(label(this, 32, 66, name, 15, this.glowColor, { weight: 900 }));
    fix(label(this, 32, 86, `기본 피해 ${formatDamage(this.baseDamage)} · ${COMBOS[this.cls].steps.length}연타 콤보`, 12, C.mute, { weight: 700 }));
    fix(label(this, W / 2, 20 + TITLE_Y, this.online ? `온라인 결투 · 판돈 ${this.online.bet.toLocaleString()}G` : this.stage ? `DAY ${this.nd.day} · 돌파하기 · ${this.stage.def.place}` : `DAY ${this.nd.day} · 왕의 투기장`, 12, C.mute, { weight: 700, origin: [0.5, 0] }));
    const rivals = fix(label(this, W / 2, 46 + TITLE_Y, '', 22, C.goldHi, { display: true, weight: 900, origin: [0.5, 0.5] }));
    const combo = fix(label(this, W - 40, 150, '', 40, C.goldHi, { display: true, weight: 900, origin: [1, 0.5] }));
    combo.setStroke('#140a05', 8);
    const xpBar = fix(this.add.graphics());
    const xpText = fix(label(this, W / 2, H - 30, '', 13, C.text, { weight: 700, origin: [0.5, 0.5] }));
    const skills = fix(this.add.graphics());
    const sx = W / 2 + 310;
    if (!isTouchDevice()) {
      [['Space', '대시'], ['우클릭', '던지기']].forEach(([k, n], i) => {
        fix(label(this, sx + i * 62 + 26, H - 64, k, 11, C.text, { weight: 900, origin: [0.5, 0.5] }));
        fix(label(this, sx + i * 62 + 26, H - 16, n, 10, C.mute, { weight: 700, origin: [0.5, 0.5] }));
      });
      fix(label(this, 20, H - 22, `WASD 이동 · 마우스 쪽으로 휘두르기 · 우클릭 던지기(가서 주워야 함) · Esc 포기${this.online ? ' · Enter 채팅' : ''}`, 12, C.dim, { origin: [0, 0.5] }));
    } else {
      // phone: a pause/give-up button instead of Esc, top right
      const quit = fix(label(this, W - 24, 30, '포기', 16, C.text, { weight: 900, origin: [1, 0.5] }));
      quit.setStroke('#140a05', 5).setInteractive().on('pointerdown', () => this.askLeave());
    }
    this.hud = { hpBar, hpText, rivals, combo, xpBar, xpText, skills };
  }

  private intro() {
    if (this.online) {
      const them = this.online.sides[1 - this.online.you];
      const t = label(this, W / 2, H / 2 - 10, `⚔ ${them.name} · +${them.level}`, 30, C.dangerHi, { display: true, weight: 900, origin: [0.5, 0.5], align: 'center', wrap: W - 60 }).setScrollFactor(0).setDepth(110);
      t.setStroke('#140a05', 7);
      this.tweens.add({ targets: t, alpha: 0, delay: 2600, duration: 500, onComplete: () => t.destroy() });
      return;
    }
    if (this.stage) {
      const st = this.stage.def;
      const t = label(this, W / 2, H / 2 - 80, st.id, 64, C.goldHi, { display: true, weight: 900, origin: [0.5, 0.5] }).setScrollFactor(0).setDepth(110);
      const s = label(this, W / 2, H / 2 - 28, `돌파하기 · ${st.place}`, 22, C.text, { weight: 900, origin: [0.5, 0.5] }).setScrollFactor(0).setDepth(110);
      const s2 = label(this, W / 2, H / 2 + 8, st.goal, 15, 0xc9b2ff, { weight: 700, origin: [0.5, 0.5], align: 'center', wrap: W - 60 }).setScrollFactor(0).setDepth(110);
      const shown = [t, s, s2];
      // 살찐 왕: the tax the player paid shows on the king's men
      const fat = this.stage.fat ?? 1;
      if (fat > 1.01) {
        const paid = (this.core.state.taxPaid ?? 0).toLocaleString();
        const who = stageLand(st) === 9 ? '왕이' : '왕의 경비병이';
        shown.push(label(this, W / 2, H / 2 + 44, `💰 ${who} 당신이 낸 ${paid}G로 살쪘다 · 체력 ×${fat.toFixed(1)}`, 17, C.dangerHi, { weight: 900, origin: [0.5, 0.5], align: 'center', wrap: W - 60 }).setScrollFactor(0).setDepth(110));
      }
      for (const o of shown) {
        o.setStroke('#140a05', 6).setAlpha(0);
        this.tweens.add({ targets: o, alpha: 1, duration: 300 });
        this.tweens.add({ targets: o, alpha: 0, delay: 2200, duration: 500, onComplete: () => o.destroy() });
      }
      return;
    }
    const t = label(this, W / 2, H / 2 - 70, `DAY ${this.nd.day} · 밤`, 46, C.goldHi, { display: true, weight: 900, origin: [0.5, 0.5] }).setScrollFactor(0).setDepth(110);
    const s = label(this, W / 2, H / 2 - 22, `왕의 투기장 문이 열린다 — 왕국의 대장장이 ${this.nd.lineup.length}명`, 18, C.text, { weight: 700, origin: [0.5, 0.5], align: 'center', wrap: W - 60 }).setScrollFactor(0).setDepth(110);
    const s2 = label(this, W / 2, H / 2 + 8, this.prologue ? NARRATOR_LINES.prologueNight : '머리 위 숫자가 상대 무기의 강화 단계다', 15, 0xc9b2ff, { weight: 700, origin: [0.5, 0.5], align: 'center', wrap: W - 60 }).setScrollFactor(0).setDepth(110);
    for (const o of [t, s, s2]) {
      o.setAlpha(0);
      this.tweens.add({ targets: o, alpha: 1, duration: 300 });
      this.tweens.add({ targets: o, alpha: 0, delay: 2000, duration: 500, onComplete: () => o.destroy() });
    }
  }

  // ───────────────────────── rivals
  private arrive(d: Doppelganger, i: number, of = this.nd.lineup.length) {
    if (this.ended) return;
    const ang = -Math.PI / 2 + (i - (of - 1) / 2) * 0.8;
    const x = Phaser.Math.Clamp(this.player.x + Math.cos(ang) * 420, 80, this.field.width - 80);
    const y = Phaser.Math.Clamp(this.player.y + Math.sin(ang) * 380, 80, this.field.height - 80);
    // the rift
    this.sfx.boom();

    const anim = !this.rig && this.textures.exists(`anim-hero_${d.weapon.cls}_walk`) ? `hero_${d.weapon.cls}` : '';
    // online: the other player's own character; the night's rivals: 루비's picture in the rival tint
    const foeKey = d.art ? `art-foe_${d.art}` : null;
    const own = !!foeKey && this.textures.exists(foeKey);
    const rigKey = own ? foeKey! : this.online ? fighterOf(this, heroById(this.online.sides[1 - this.online.you].hero)) : 'art-hero_fist';
    const s = this.physics.add.sprite(x, y, this.rig || own ? rigKey : anim ? `anim-${anim}_walk` : 'player', 0).setDepth(9);
    this.addShadow(s);
    // a stage foe in its own colours; the night's smiths in the other-world tint
    s.setData('restTint', own ? null : RIVAL_TINT);
    this.restTint(s);
    // sizes by role (2026-12-02, user: "보스는 기존 몹에 비해 50% 크게, 왕은 120% 크게"): a stage's boss (one that takes
    // 18+ blows) stands 1.5 × a plain foe, the king 2.2 ×; the rest keep their picture's height, never above a boss's
    // 2026-12-03 (user): measured against the player (96 px tall): a stage's boss 1.5 ×, the boss of a whole land
    // (its 4th stage) 2.3 ×, the king himself 4 ×
    const PLAIN = 96;
    const landEnd = !!this.stage && /-4$/.test(this.stage.def.id);
    const role = d.art === 'kingfoe' ? 'king' : (d.hits ?? 0) >= 18 ? (landEnd ? 'landBoss' : 'boss') : 'foe';
    const SIZE = { king: 4, landBoss: 2.3, boss: 1.5 } as const;
    const tall = !own ? PLAIN : role !== 'foe' ? PLAIN * SIZE[role] : Math.min(FOE_ART[d.art as keyof typeof FOE_ART].height, PLAIN * 1.3);
    this.fitBody(s, tall, role === 'king' ? 64 : role === 'landBoss' ? 40 : role === 'boss' ? 26 : own && (d.hits ?? 0) >= 8 ? 22 : 17);
    s.setCollideWorldBounds(true);
    if (anim) s.play({ key: `anim-${anim}_walk`, startFrame: Phaser.Math.Between(0, 8) });
    s.setAlpha(0);
    this.tweens.add({ targets: s, alpha: 1, duration: 500 });

    // clues (spec §3.4): glow and sparks scale with the hidden level, bent by its temperament (bluff)
    const t = TEMPERAMENTS[d.temperament];
    const loud = Phaser.Math.Clamp((d.weapon.level / 30) * (1 + t.glowBias), 0, 1.4);
    const aura = this.add.graphics().setDepth(8).setBlendMode(Phaser.BlendModes.ADD);
    // no glowing oval under a foe any more (2026-12-02, user: "원 모양 연출 삭제"): the layer stays empty
    this.tweens.add({ targets: aura, alpha: 0.4, duration: 600 - loud * 250, yoyo: true, repeat: -1 });
    const sparks = this.add.particles(0, 0, 'spark', {
      speed: { min: 20, max: 60 + loud * 120 },
      lifespan: 500,
      scale: { start: 0.25 + loud * 0.25, end: 0 },
      tint: ELEMENT_INFO[d.weapon.element].glow,
      blendMode: 'ADD',
      frequency: Math.max(40, 600 - loud * 520),
    }).setDepth(9);
    const plate = label(this, x, y - 70, '', 13, C.text, { weight: 900, origin: [0.5, 0.5] }).setDepth(30);
    plate.setStroke('#140a05', 5);
    const levelTag = new LevelBadge(this, x, y - 118, d.weapon.level, Math.round(26 + Math.min(20, d.weapon.level * 0.4))).setDepth(31);
    const bubble = new Bubble(this, RIVAL_STYLE, 40);
    const hpBar = this.add.graphics().setDepth(30);
    const telegraph = this.add.graphics().setDepth(6);
    // the scripted first night cannot be won: rivals take 20× the HP
    // gamble nights (2026-11-19): rival levels are random +1..+50 any day, so strength follows the weapon
    // only (no extra growth per day); the scripted first night cannot be won (20× HP)
    // a stage's foe: HP in blows of the player's own sword (2026-12-01). A sword above the foe's level needs fewer
    // blows (2026-12-03, user: "1-1에 100강 무기로 때리는데 안 죽는대"): ×1.12 fewer per level of the gap — the
    // same rate the foe's blows grow when it is the stronger one — down to a single blow
    // (never with a sword that does not counter the land: the hidden counter stays the way through)
    const counters = (this.stage?.mul ?? 1) >= 1;
    const gap = counters ? Math.max(0, (this.nd.weapon.kind === 'weapon' ? this.nd.weapon.weapon.level : 0) - d.weapon.level) : 0;
    const blows = d.hits ? Math.max(1, d.hits / Math.pow(DOPPEL_COMBAT.damage.growth, gap)) : 0;
    const maxHp = d.hits ? Math.round(blows * this.baseDamage) : Math.round(DOPPEL_COMBAT.hp.base * Math.pow(DOPPEL_COMBAT.hp.levelGrowth, d.weapon.level) * (this.prologue ? 20 : 1));
    const shape = COMBOS[d.weapon.cls].steps[0].shape;
    const r: Rival = {
      d, sprite: s, aura, telegraph, plate, levelTag, bubble, nextTaunt: this.elapsed + 1.5 + i * 1.3, hpBar, sparks, hp: maxHp, maxHp, state: 'arrive', t: 0.6, heavy: false, aim: 0,
      strafeDir: Math.random() < 0.5 ? 1 : -1, dodgeCd: 0, flinch: 0, revealed: REVEAL.openFromStart, engagedAt: this.elapsed, shape, anim,
      blade: this.makeBlade(d.weapon),
    };
    if (r.blade) this.addBladeShadow(r.blade, s);
    this.physics.add.collider(s, this.player);
    for (const o of this.rivals) this.physics.add.collider(s, o.sprite);
    this.rivals.push(r);
    this.updatePlate(r);
  }

  private updatePlate(r: Rival) {
    r.plate.setText(`${r.d.name}\n${weaponLabel(r.d, r.revealed)}`);
    r.plate.setColor(css(r.revealed ? this.tierColor(r.d.weapon.level) : 0xe8dcff));
  }

  private tierColor(level: number): number {
    return level >= 40 ? 0xd86bff : level >= 30 ? 0xff4a3a : level >= 20 ? 0xff9a2a : level >= 10 ? C.goldHi : C.text;
  }

  private rivalDamage(r: Rival): number {
    // hits hurt by how far their weapon is above yours: an even match stays survivable, a +40 gap does not
    const mine = this.nd.weapon.kind === 'weapon' ? this.nd.weapon.weapon.level : 0;
    const gap = Math.max(0, r.d.weapon.level - mine);
    const base = DOPPEL_COMBAT.damage.base * Math.pow(DOPPEL_COMBAT.damage.growth, gap) * (this.prologue ? 1.5 : 1);
    return Math.round(base * (r.heavy ? DOPPEL_COMBAT.damage.heavyMul : 1));
  }

  private windupsActive(): number {
    return this.rivals.filter((o) => o.state === 'windup').length;
  }

  private thinkRival(r: Rival, dt: number) {
    const s = r.sprite;
    const px = this.player.x;
    const py = this.player.y;
    const dist = Phaser.Math.Distance.Between(s.x, s.y, px, py);
    const toward = Math.atan2(py - s.y, px - s.x);
    const temper = TEMPERAMENTS[r.d.temperament];
    r.t -= dt;
    r.dodgeCd = Math.max(0, r.dodgeCd - dt);
    r.flinch = Math.max(0, r.flinch - dt);
    if (!r.revealed && this.elapsed - r.engagedAt > REVEAL.afterSeconds) this.reveal(r, '오래 맞선 끝에 정체가 드러났다');

    // dodge a charging heavy blow (careful smiths more often)
    if (this.charging && r.dodgeCd <= 0 && dist < 220 && (r.state === 'approach' || r.state === 'circle') && Math.random() < (0.6 - temper.aggression * 0.5) * dt * 6) {
      r.state = 'dash';
      r.t = 0.2;
      r.dodgeCd = DOPPEL_AI.dodgeCooldown;
      const side = toward + Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1) + Math.PI * 0.25;
      s.setVelocity(Math.cos(side) * (DOPPEL_AI.dash / 0.2), Math.sin(side) * (DOPPEL_AI.dash / 0.2));
    }

    switch (r.state) {
      case 'arrive':
        s.setVelocity(0, 0);
        if (r.t <= 0) r.state = 'approach';
        break;
      case 'dash':
        if (r.t <= 0) {
          r.state = 'circle';
          r.t = 0.6;
        }
        break;
      case 'stagger':
        s.setVelocity(s.body!.velocity.x * 0.9, s.body!.velocity.y * 0.9);
        if (r.t <= 0) {
          r.state = 'circle';
          r.t = DOPPEL_AI.afterStagger;
          this.restTint(s);
        }
        break;
      case 'recover':
        s.setVelocity(0, 0);
        if (r.t <= 0) {
          r.state = 'circle';
          r.t = Phaser.Math.FloatBetween(...DOPPEL_AI.afterBlow) * (1.2 - temper.aggression * 0.6);
        }
        break;
      case 'approach': {
        const reach = r.shape.range * DOPPEL_AI.keepDistance;
        if (dist > reach) {
          const sp = DOPPEL_AI.approach * (0.85 + temper.aggression * 0.3) * (r.flinch > 0 ? 0.3 : 1);
          s.setVelocity(Math.cos(toward) * sp, Math.sin(toward) * sp);
        } else {
          r.state = 'circle';
          r.t = Phaser.Math.FloatBetween(...DOPPEL_AI.engage) * (1.2 - temper.aggression * 0.7);
        }
        break;
      }
      case 'circle': {
        const reach = r.shape.range * DOPPEL_AI.keepDistance;
        const side = toward + (Math.PI / 2) * r.strafeDir;
        const inward = dist > reach * 1.2 ? 0.7 : dist < reach * 0.6 ? -0.6 : 0;
        const vx = Math.cos(side) * DOPPEL_AI.strafe + Math.cos(toward) * DOPPEL_AI.strafe * inward;
        const vy = Math.sin(side) * DOPPEL_AI.strafe + Math.sin(toward) * DOPPEL_AI.strafe * inward;
        s.setVelocity(vx * (r.flinch > 0 ? 0.3 : 1), vy * (r.flinch > 0 ? 0.3 : 1));
        if (r.t <= 0) {
          if (dist <= reach * 1.25 && this.windupsActive() < DOPPEL_AI.maxSimultaneousWindups) this.startWindup(r, toward);
          else if (dist > reach * 1.25) r.state = 'approach';
          else r.t = 0.15;
          if (Math.random() < 0.3) r.strafeDir *= -1;
        }
        break;
      }
      case 'windup': {
        s.setVelocity(0, 0);
        // the attack locks its direction: what you see is exactly where it will land
        this.drawTelegraph(r, 1 - r.t / (r.heavy ? DOPPEL_COMBAT.windup.heavy : DOPPEL_COMBAT.windup.light));
        if (r.t <= 0) this.strikeRival(r);
        break;
      }
    }
    s.setFlipX(Math.cos(r.state === 'windup' ? r.aim : toward) < 0);
    if (r.anim && (r.state === 'approach' || r.state === 'circle') && !s.anims.isPlaying) s.play(`anim-${r.anim}_walk`);
    // follow-ups
    r.aura.setPosition(s.x, s.y + 20);
    r.sparks.setPosition(s.x, s.y);
    r.plate.setPosition(s.x, s.y - 74 - this.liftOf(s));
    r.levelTag.setPosition(s.x, s.y - 116 - this.liftOf(s));
    r.bubble.setPosition(s.x, s.y - 140 - this.liftOf(s));
    this.placeBlade(r.blade, s, s.flipX);
    // taunts: often on DAY 1, now and then on later nights
    if (this.elapsed >= r.nextTaunt) {
      const day1 = this.nd.day === 1;
      r.nextTaunt = this.elapsed + (day1 ? Phaser.Math.FloatBetween(4, 7) : Phaser.Math.FloatBetween(14, 24));
      if ((day1 || Math.random() < 0.4) && !r.bubble.showing && !this.rivals.some((o) => o !== r && o.bubble.showing)) {
        const fits = this.cls === 'hammer' ? TAUNTS : TAUNTS.filter((t) => !t.includes('망치') && !t.includes('+0'));
        const text = pick(fits);
        void r.bubble.say(text, s.x, s.y - 140 - this.liftOf(s));
      }
    }
    r.hpBar.clear();
    r.hpBar.fillStyle(0x000000, 0.6);
    r.hpBar.fillRoundedRect(s.x - 40, s.y - 52 - this.liftOf(s), 80, 7, 3);
    r.hpBar.fillStyle(0xb35cff, 1);
    r.hpBar.fillRoundedRect(s.x - 40, s.y - 52 - this.liftOf(s), Math.max(0, (80 * r.hp) / r.maxHp), 7, 3);
  }

  /** How much higher a foe's name, level, bubble and HP bar sit than for a plain one (taller bosses, the king). */
  private liftOf(s: Phaser.GameObjects.Sprite): number {
    return Math.max(0, s.displayHeight / 2 - 52);
  }

  private startWindup(r: Rival, toward: number) {
    r.heavy = Math.random() < DOPPEL_AI.heavyChance + TEMPERAMENTS[r.d.temperament].aggression * 0.1;
    r.state = 'windup';
    r.aim = toward;
    r.t = r.heavy ? DOPPEL_COMBAT.windup.heavy : DOPPEL_COMBAT.windup.light;
    r.shape = r.heavy
      ? { ...COMBOS[r.d.weapon.cls].steps[COMBOS[r.d.weapon.cls].steps.length - 1].shape }
      : { ...COMBOS[r.d.weapon.cls].steps[0].shape };
    r.sprite.anims.stop();
    if (r.heavy) {
      r.sprite.setTint(0xff8a8a);
      // SHOWDOWN: its first heavy blow shows what it really forged
      if (!r.revealed) this.reveal(r, '강공격 준비 — 무기가 정체를 드러낸다');
    }
  }

  /** The attack area, filling up over the wind-up so the timing is readable (spec §3.4, §4.5). */
  private drawTelegraph(r: Rival, p: number) {
    const g = r.telegraph;
    const s = r.sprite;
    const shape = r.shape;
    const col = r.heavy ? 0xff3a3a : 0xff9a3a;
    g.clear();
    g.lineStyle(2, col, 0.9);
    g.fillStyle(col, 0.12 + p * 0.28);
    if (shape.kind === 'circle') {
      g.strokeCircle(s.x, s.y, shape.range);
      g.fillCircle(s.x, s.y, shape.range * p);
    } else if (shape.kind === 'arc') {
      const half = ((shape.arcDeg ?? 90) * Math.PI) / 360;
      g.beginPath();
      g.moveTo(s.x, s.y);
      g.arc(s.x, s.y, shape.range, r.aim - half, r.aim + half, false);
      g.closePath();
      g.strokePath();
      g.beginPath();
      g.moveTo(s.x, s.y);
      g.arc(s.x, s.y, shape.range * p, r.aim - half, r.aim + half, false);
      g.closePath();
      g.fillPath();
    } else {
      const wd = (shape.width ?? 40) / 2;
      const c = Math.cos(r.aim), sn = Math.sin(r.aim);
      const pts = (len: number) => [
        new Phaser.Math.Vector2(s.x - sn * wd, s.y + c * wd),
        new Phaser.Math.Vector2(s.x + c * len - sn * wd, s.y + sn * len + c * wd),
        new Phaser.Math.Vector2(s.x + c * len + sn * wd, s.y + sn * len - c * wd),
        new Phaser.Math.Vector2(s.x + sn * wd, s.y - c * wd),
      ];
      g.strokePoints(pts(shape.range), true);
      g.fillPoints(pts(shape.range * p), true);
    }
  }

  private strikeRival(r: Rival) {
    r.telegraph.clear();
    this.restTint(r.sprite);
    if (r.anim) r.sprite.play({ key: `anim-${r.anim}_attack`, timeScale: 2 });
    this.sfx.swing(r.heavy);
    const s = r.sprite;
    this.slashSprite(s.x, s.y, r.aim, r.shape.range, r.heavy ? 0xff5a3a : ELEMENT_INFO[r.d.weapon.element].glow, r.heavy);
    this.swingBlade(r.blade, s, r.aim, r.shape.arcDeg ?? 70, r.heavy ? 260 : 180);
    if (hits(r.shape, s.x, s.y, r.aim, this.player.x, this.player.y, PLAYER_COMBAT.radius) && this.dashT <= 0) {
      const dmg = this.rivalDamage(r);
      this.hurtPlayer(dmg, r.heavy);
      if (!r.revealed && dmg >= this.maxHp * 0.35) this.reveal(r, '이 위력…!');
    }
    r.state = 'recover';
    r.t = DOPPEL_AI.recover * (r.heavy ? 1.4 : 1);
  }

  /** SHOWDOWN (spec §3.5): short, loud, scaled to how high the weapon was forged. Never pauses the fight. */
  private reveal(r: Rival, why: string) {
    r.revealed = true;
    this.updatePlate(r);
    const lv = r.d.weapon.level;
    const tier = Math.min(5, Math.floor(lv / 10));
    const col = this.tierColor(lv);
    this.sfx.strike(Math.max(1, tier));
    if (tier >= 2) this.sfx.awaken(tier);
    if (tier >= 2) this.cameras.main.shake(140 + tier * 60, 0.004 + tier * 0.002);
    if (tier >= 3) this.cameras.main.flash(180, (col >> 16) & 255, (col >> 8) & 255, col & 255);
    const head = label(this, W / 2, 128, 'WEAPON REVEALED!', 20 + tier * 2, C.text, { display: true, weight: 900, origin: [0.5, 0.5] }).setScrollFactor(0).setDepth(120);
    const main = this.add
      .text(W / 2, 176, weaponLabel(r.d, true), { fontFamily: DISPLAY, fontSize: `${40 + tier * 8}px`, fontStyle: '900', color: css(col), stroke: '#140a05', strokeThickness: 10, resolution: 2 })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(120);
    const sub = label(this, W / 2, 218 + tier * 4, `${r.d.name} · ${TEMPERAMENTS[r.d.temperament].name} · ${why}`, 14, C.mute, { weight: 700, origin: [0.5, 0.5] }).setScrollFactor(0).setDepth(120);
    head.setStroke('#140a05', 7);
    for (const o of [head, main, sub]) {
      o.setScale(1.6).setAlpha(0);
      this.tweens.add({ targets: o, scale: 1, alpha: 1, duration: 220, ease: 'Back.easeOut' });
      this.tweens.add({ targets: o, alpha: 0, delay: 1300 + tier * 150, duration: 400, onComplete: () => o.destroy() });
    }
  }

  // ───────────────────────── player
  update(_time: number, deltaMs: number) {
    if (this.ended) return;
    const dt = Math.min(0.05, deltaMs / 1000);
    if (this.freeze > 0) {
      // hit-stop: the world holds its breath for a few frames
      this.freeze -= dt;
      this.physics.world.pause();
      this.anims.pauseAll();
      if (this.freeze > 0) return;
      this.physics.world.resume();
      this.anims.resumeAll();
    }
    this.elapsed += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.heavyCd = Math.max(0, this.heavyCd - dt);
    this.skillCd = Math.max(0, this.skillCd - dt);
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    if (this.comboTimer <= 0) this.comboCount = 0;
    if (this.sk.regen > 0) this.hp = Math.min(this.maxHp, this.hp + this.sk.regen * dt);

    const p = this.input.activePointer;
    if (this.touch) this.aim = this.touchAim();
    else {
      const wp = p.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
      this.aim = Math.atan2(wp.y - this.player.y, wp.x - this.player.x);
    }

    // duel: nobody moves before FIGHT!, and my position goes to the other player 20 times a second
    const waiting = this.online !== null && Date.now() < this.fightAt;
    if (this.countdown) {
      const now = Date.now();
      this.countdown.setText(now < this.fightAt ? String(Math.ceil((this.fightAt - now) / 1000)) : now < this.fightAt + 700 ? 'FIGHT!' : '');
    }
    if (waiting) this.player.setVelocity(0, 0);
    else {
      this.movePlayer(dt);
      this.attackLoop(dt, p);
    }
    if (this.throwDrag && Math.hypot(this.throwDrag.dx, this.throwDrag.dy) > 24) this.aim = Math.atan2(this.throwDrag.dy, this.throwDrag.dx);
    this.updateThrown(dt);
    if (!this.thrown) this.placeBlade(this.myBlade, this.player, this.player.flipX);
    else this.bob(this.player);
    this.drawAim();
    if (this.online && Date.now() - this.lastSend > 50) {
      this.lastSend = Date.now();
      duel.send({ t: 'state', x: Math.round(this.player.x), y: Math.round(this.player.y), aim: +this.aim.toFixed(2), act: this.dashT > 0 ? 'dash' : this.swingT > 0 ? 'swing' : 'idle', held: !this.thrown });
    }
    for (const r of this.rivals) {
      if (r.state === 'remote') this.followRemote(r, dt);
      else if (r.state !== 'dead') this.thinkRival(r, dt);
    }
    this.heroLight.setPosition(this.player.x, this.player.y + 14);
    this.drawCharge();
    this.renderHud();
  }

  /** Keyboard direction plus the touch joystick (length up to 1). */
  private moveDir(): Phaser.Math.Vector2 {
    const k = this.keys;
    const dir = new Phaser.Math.Vector2((k.D.isDown ? 1 : 0) - (k.A.isDown ? 1 : 0), (k.S.isDown ? 1 : 0) - (k.W.isDown ? 1 : 0));
    if (dir.lengthSq() > 0) return dir.normalize();
    if (this.touch && this.touch.move.lengthSq() > 0.04) return this.touch.move.clone();
    return dir;
  }

  /** Touch has no mouse to aim with: face the nearest rival in reach, else the way the thumb is pushing. */
  private touchAim(): number {
    let best: Rival | null = null;
    let bestD = 520;
    for (const r of this.rivals) {
      if (r.state === 'dead' || r.state === 'arrive') continue;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, r.sprite.x, r.sprite.y);
      if (d < bestD) [best, bestD] = [r, d];
    }
    if (best) return Math.atan2(best.sprite.y - this.player.y, best.sprite.x - this.player.x);
    const m = this.touch!.move;
    return m.lengthSq() > 0.04 ? Math.atan2(m.y, m.x) : this.aim;
  }

  private movePlayer(dt: number) {
    const dir = this.moveDir();
    if (this.dashT > 0) {
      this.dashT -= dt;
      const v = this.dashDir.clone().scale(DASH.distance / DASH.time);
      this.player.setVelocity(v.x, v.y);
      if (Math.random() < 0.7) this.ghost();
      return;
    }
    const swinging = this.swingT > 0;
    const mul = (swinging ? COMBOS[this.cls].moveWhileAttacking : 1) * (this.charging ? 0.45 : 1);
    const speed = PLAYER_COMBAT.speed * (1 + this.sk.moveSpeed) * mul;
    this.player.setVelocity(dir.x * speed, dir.y * speed);
    // face the mouse while fighting, the walking direction otherwise
    this.player.setFlipX(Math.cos(this.aim) < 0);
    if (this.heroAnim && !swinging) {
      if (dir.lengthSq() > 0) {
        if (!this.player.anims.isPlaying || this.player.anims.currentAnim?.key.endsWith('_attack')) this.player.play(`anim-${this.heroAnim}_walk`);
      } else if (this.player.anims.isPlaying && !this.player.anims.currentAnim?.key.endsWith('_attack')) this.player.anims.stop();
    }
    this.player.setAlpha(this.invuln > 0 && this.dashT <= 0 ? 0.55 + 0.45 * Math.sin(this.elapsed * 40) : 1);
  }

  private tryDash() {
    if (this.ended || this.dashCd > 0) return;
    const dir = this.moveDir();
    this.dashDir = dir.lengthSq() > 0 ? dir.normalize() :new Phaser.Math.Vector2(Math.cos(this.aim), Math.sin(this.aim));
    this.dashT = DASH.time;
    this.dashCd = DASH.cooldown * (1 - Math.min(0.6, this.sk.dodgeCooldown));
    this.invuln = Math.max(this.invuln, DASH.iframes);
    this.charging = false;
    this.sfx.dodge();
  }

  private ghost() {
    const g = this.add.image(this.player.x, this.player.y, this.player.texture.key, this.player.frame.name).setScale(this.player.scaleX).setFlipX(this.player.flipX).setTint(0x7fc8ff).setAlpha(0.45).setDepth(9).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
  }

  /** Left button: press or hold to chain the combo; each step must finish before the next. */
  private attackLoop(dt: number, p: Phaser.Input.Pointer) {
    const combo = COMBOS[this.cls];
    if (this.swingT > 0) {
      this.swingT -= dt;
      if (this.swingT <= 0) this.comboWindow = combo.window;
      return;
    }
    if (this.comboWindow > 0) {
      this.comboWindow -= dt;
      if (this.comboWindow <= 0) this.comboStep = 0;
    }
    const held = this.touch ? this.touch.attackHeld : p.leftButtonDown();
    if (this.touch?.takeTap()) this.queued = true;
    const wants = this.queued || (held && !this.charging);
    this.queued = false;
    if (!wants || this.charging || this.dashT > 0) return;
    const step = combo.steps[this.comboStep];
    this.swing(step.shape, step.mul, step.time * (1 / (1 + this.sk.attackSpeed)), step.lunge ?? 0, this.comboStep === combo.steps.length - 1);
    this.comboStep = (this.comboStep + 1) % combo.steps.length;
  }

  private swing(shape0: AttackShape, mul0: number, time: number, lunge: number, finisher: boolean) {
    // the weapon is out: a quick punch
    const bare = !!this.thrown;
    const shape: AttackShape = bare ? { ...shape0, kind: 'arc', range: PUNCH.range, arcDeg: PUNCH.arcDeg } : shape0;
    const mul = bare ? PUNCH.mul : mul0;
    this.swingT = time;
    const ang = this.aim;
    // the wind-up pulls the blade into the hand, so never while it is thrown (2026-12-03 bug: punching after a
    // throw brought the sword back from the ground)
    if (this.rig && !bare) this.rigWindup(this.myBlade, this.player, ang, shape.arcDeg ?? 60, time * 400);
    if (this.heroAnim) {
      const key = `anim-${this.heroAnim}_attack`;
      const natural = this.anims.get(key)?.duration ?? 400;
      this.player.play({ key, timeScale: natural / (time * 1000) });
    }
    if (lunge) this.tweens.add({ targets: this.player, x: this.player.x + Math.cos(ang) * lunge, y: this.player.y + Math.sin(ang) * lunge, duration: time * 400, ease: 'Cubic.easeOut' });
    this.time.delayedCall(time * 1000 * 0.4, () => {
      if (this.ended) return;
      this.sfx.swing(finisher || this.cls === 'axe');
      const sh = { ...shape, range: shape.range * (1 + this.sk.area) };
      const power = 0.8 + this.levelGlow * 0.12 + (finisher ? 0.3 : 0);
      if (!bare) {
        this.slashSprite(this.player.x, this.player.y, ang, sh.range, this.glowColor, finisher);
        this.swingBlade(this.myBlade, this.player, ang, sh.arcDeg ?? 60, Math.max(120, time * 600));
      } else this.punchFx(this.player.x, this.player.y, ang);
      this.sendFx({ kind: bare ? 'punch' : (sh.kind as DuelFx['kind']), ang, range: sh.range, arcDeg: sh.arcDeg, width: sh.width, power });
      this.resolveHit(sh, ang, mul, finisher ? 0.25 : 0.1, finisher);
    });
  }

  private drawCharge() {
    const g = this.chargeRing;
    g.clear();
    if (!this.charging) {
      if (this.chargeLit) {
        this.chargeLit = false;
        this.player.clearTint();
      }
      return;
    }
    this.chargeT += this.game.loop.delta / 1000;
    // no ring around her any more (2026-12-01, user: "캐릭터 주변 원형으로 나오는 연출 이상한 게 있는데 빼야"):
    // she glows warm once the heavy blow is ready
    const c = Math.min(1, this.chargeT / HEAVY.chargeTime);
    if (c >= 1 && !this.chargeLit) {
      this.chargeLit = true;
      this.player.setTint(0xffe2a0);
    }
  }

  // ───────────────────────── the thrown weapon (2026-11-30)
  /** Throw the weapon toward `ang`: it spins out to its full range and sticks there. */
  private throwBlade(ang: number) {
    const img = this.myBlade;
    if (this.ended || !img || this.thrown || this.dashT > 0 || (this.online && Date.now() < this.fightAt)) {
      if (this.thrown) this.sfx.denied();
      return;
    }
    this.tweens.killTweensOf(img);
    this.bladeBusy.add(img);
    const p = this.fist(this.player);
    img.setPosition(p.x, p.y).setDepth(15);
    this.thrown = { vx: Math.cos(ang) * THROW.speed, vy: Math.sin(ang) * THROW.speed, left: THROW.range, hit: new Set(), ground: false, mark: null };
    this.aim = ang;
    this.player.setFlipX(Math.cos(ang) < 0);
    this.player.setData('lean', 0.22 * (Math.cos(ang) < 0 ? -1 : 1));
    this.time.delayedCall(180, () => this.player.setData('lean', 0));
    this.swingT = 0.22;
    this.sfx.cue('DUL-07-throw');
    this.sendFx({ kind: 'throw', ang, range: THROW.range, power: 1, x: Math.round(p.x), y: Math.round(p.y) });
  }

  /** Flight, landing and picking it back up. */
  private updateThrown(dt: number) {
    const t = this.thrown;
    const img = this.myBlade;
    if (!t || !img) return;
    if (!t.ground) {
      const step = Math.min(t.left, THROW.speed * dt);
      const k = step / THROW.speed;
      img.x += t.vx * k;
      img.y += t.vy * k;
      img.rotation += THROW.spin * dt;
      t.left -= step;
      // a spinning trail
      if (Math.random() < 0.8) {
        const g = this.add.image(img.x, img.y, img.texture.key).setOrigin(img.originX, img.originY).setScale(img.scaleX).setRotation(img.rotation).setAlpha(0.35).setTint(this.glowColor).setBlendMode(Phaser.BlendModes.ADD).setDepth(14);
        this.tweens.add({ targets: g, alpha: 0, duration: 160, onComplete: () => g.destroy() });
      }
      for (const r of this.living()) {
        if (r.state === 'arrive' || t.hit.has(r)) continue;
        if (Phaser.Math.Distance.Between(img.x, img.y, r.sprite.x, r.sprite.y) > THROW.radius) continue;
        t.hit.add(r);
        this.damageRival(r, this.baseDamage * THROW.mul, 0.3, Math.atan2(t.vy, t.vx), 220, true, 'throw');
        this.hitSprite(img.x, img.y, 1.1);
      }
      const out = img.x < 20 || img.y < 20 || img.x > this.field.width - 20 || img.y > this.field.height - 20;
      if (t.left <= 0 || out) {
        // it sticks in the ground, tip down, with a glowing ring to walk to
        t.ground = true;
        img.x = Phaser.Math.Clamp(img.x, 30, this.field.width - 30);
        img.y = Phaser.Math.Clamp(img.y, 30, this.field.height - 30);
        img.setRotation(Math.PI / 2 - 0.35).setDepth(8);
        this.sfx.cue('DUL-08-stick');
        this.cameras.main.shake(70, 0.003);
        t.mark = this.groundMark(img.x, img.y + 22);
      }
      return;
    }
    if (Phaser.Math.Distance.Between(this.player.x, this.player.y, img.x, img.y) <= THROW.pickup) {
      t.mark?.destroy();
      this.thrown = null;
      this.bladeBusy.delete(img);
      this.sfx.cue('DUL-09-pickup');
    }
  }

  /** A pulsing ring around a weapon lying on the ground. */
  private groundMark(x: number, y: number): Phaser.GameObjects.Graphics {
    const g = this.add.graphics({ x, y }).setDepth(6).setBlendMode(Phaser.BlendModes.ADD);
    g.lineStyle(3, 0xffd34d, 0.9).strokeEllipse(0, 0, 88, 34);
    g.fillStyle(0xffd34d, 0.15).fillEllipse(0, 0, 88, 34);
    this.tweens.add({ targets: g, scale: { from: 0.85, to: 1.15 }, alpha: { from: 1, to: 0.45 }, duration: 600, yoyo: true, repeat: -1 });
    return g;
  }

  /** The other fighter's throw: their blade spins out and lies there until they pick it up. */
  private remoteThrow(r: Rival, fx: DuelFx) {
    const img = r.blade;
    if (!img) return;
    r.bladeOut = true;
    this.tweens.killTweensOf(img);
    this.bladeBusy.add(img);
    const x0 = fx.x ?? r.sprite.x;
    const y0 = fx.y ?? r.sprite.y;
    const tx = Phaser.Math.Clamp(x0 + Math.cos(fx.ang) * fx.range, 30, this.field.width - 30);
    const ty = Phaser.Math.Clamp(y0 + Math.sin(fx.ang) * fx.range, 30, this.field.height - 30);
    img.setPosition(x0, y0).setDepth(15);
    this.sfx.cue('DUL-07-throw');
    this.tweens.add({
      targets: img,
      x: tx,
      y: ty,
      rotation: img.rotation + THROW.spin * (fx.range / THROW.speed),
      duration: (fx.range / THROW.speed) * 1000,
      onComplete: () => {
        img.setRotation(Math.PI / 2 - 0.35).setDepth(8);
        this.sfx.cue('DUL-08-stick');
        if (r.bladeOut) img.setData('mark', this.groundMark(tx, ty + 22));
        this.bladeBusy.delete(img);
      },
    });
  }

  /**
   * Where my next swing or throw goes: a glowing wedge on the ground pointing at the mouse (PC), the nearest
   * rival or the throw drag (phones). Brighter while aiming a throw.
   */
  private drawAim() {
    const g = this.aimMark;
    g.clear();
    if (this.ended) return;
    const x = this.player.x;
    const y = this.player.y + 26;
    const a = this.aim;
    const throwing = !!this.throwDrag;
    // no wedge or arrow under her any more (2026-12-01, user: "이 화살표 연출 … 빼고"): only a throw's path
    if (throwing && !this.thrown) {
      // the throw's path, dashed, to where it will stick
      g.lineStyle(3, 0xffd34d, 0.75);
      for (let d = 30; d < THROW.range; d += 36) g.lineBetween(x + Math.cos(a) * d, y + Math.sin(a) * d, x + Math.cos(a) * (d + 18), y + Math.sin(a) * (d + 18));
      g.strokeCircle(x + Math.cos(a) * THROW.range, y + Math.sin(a) * THROW.range, 22);
    }
  }

  /** A painted crescent slash swept the way the blow goes (Higgsfield fx-slash, 2026-11-30). */
  private slashSprite(x: number, y: number, ang: number, range: number, col: number, big: boolean) {
    // no crescent any more (2026-12-02, user: "반달 모양 연출 삭제"): the blade swing and the hit sparks show the blow
    if (NO_SLASH) return;
    // 2026-12-01 (user: the big purple ring round her "이상해"): a thin white-gold arc (Higgsfield fx-slash2) in
    // FRONT of her, bulging the way the blow goes and sweeping through it, untinted; its arc centre is at the
    // picture's left edge, so that sits on the swinger
    if (this.textures.exists('fx-slash2')) {
      const k = (range * 0.95) / 215;
      const sweep = big ? 0.9 : 0.6;
      const img = this.add.image(x, y, 'fx-slash2').setOrigin(0.04, 0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(12).setScale(k * 0.85).setRotation(ang - sweep / 2);
      if (col === 0xff5a3a) img.setTint(0xff9a7a); // a foe's heavy blow reads red
      this.tweens.add({ targets: img, rotation: ang + sweep / 2, scale: k * (big ? 1.12 : 1), duration: big ? 200 : 150, ease: 'Cubic.easeOut' });
      this.tweens.add({ targets: img, alpha: 0, delay: big ? 120 : 80, duration: big ? 220 : 170, onComplete: () => img.destroy() });
      return;
    }
    if (!this.textures.exists('fx-slash')) return;
    // the art's crescent bulges toward its upper left: turn that toward the blow
    const img = this.add.image(x, y, 'fx-slash').setBlendMode(Phaser.BlendModes.ADD).setDepth(12).setTint(Phaser.Display.Color.ValueToColor(col).brighten(30).color);
    const size = (range * 2.4) / 512;
    img.setScale(size * 0.75).setRotation(ang + (3 * Math.PI) / 4 - 0.35).setAlpha(1);
    this.tweens.add({ targets: img, scale: size * (big ? 1.25 : 1.05), rotation: img.rotation + 0.7, alpha: 0, duration: big ? 340 : 260, ease: 'Cubic.easeOut', onComplete: () => img.destroy() });
  }

  /** A painted impact flash (fx-hit). */
  private hitSprite(x: number, y: number, k = 1) {
    if (!this.textures.exists('fx-hit')) return;
    const img = this.add.image(x, y, 'fx-hit').setBlendMode(Phaser.BlendModes.ADD).setDepth(13).setScale(0.25 * k).setRotation(Math.random() * Math.PI);
    this.tweens.add({ targets: img, scale: 0.55 * k, alpha: 0, duration: 200, ease: 'Cubic.easeOut', onComplete: () => img.destroy() });
  }

  /** A bare-fist jab. */
  private punchFx(x: number, y: number, ang: number) {
    this.sfx.swing(false);
    const g = this.add.graphics().setDepth(12).setBlendMode(Phaser.BlendModes.ADD);
    g.fillStyle(0xffffff, 0.35).fillCircle(x + Math.cos(ang) * 46, y + Math.sin(ang) * 46, 16);
    this.tweens.add({ targets: g, alpha: 0, scale: 1.3, duration: 140, onComplete: () => g.destroy() });
  }

  private living(): Rival[] {
    return this.rivals.filter((r) => r.state !== 'dead');
  }

  private resolveHit(shape: AttackShape, ang: number, mul: number, stagger: number, heavy: boolean, knock: number = DOPPEL_AI.knock) {
    let any = false;
    for (const r of this.living()) {
      if (r.state === 'arrive') continue;
      if (!hits(shape, this.player.x, this.player.y, ang, r.sprite.x, r.sprite.y, 17)) continue;
      any = true;
      this.damageRival(r, this.baseDamage * mul, stagger, Math.atan2(r.sprite.y - this.player.y, r.sprite.x - this.player.x), knock, heavy);
    }
    if (any) this.freeze = Math.max(this.freeze, heavy ? HITSTOP.heavy : HITSTOP.light);
  }

  private damageRival(r: Rival, raw: number, stagger: number, ang: number, knock: number, heavy: boolean, kind?: 'throw') {
    if (r.state === 'dead') return;
    this.hitSprite(r.sprite.x, r.sprite.y, heavy ? 1.2 : 0.9);
    if (r.state === 'remote') {
      // duel: my screen says it connected; the server checks reach and speed and decides the damage
      if (this.remote.act === 'dash' || Date.now() < this.fightAt) return;
      duel.send({ t: 'hit', mul: +(raw / this.baseDamage).toFixed(2), heavy, ...(kind ? { kind } : {}) });
      this.sfx.hit(1);
      this.comboCount++;
      this.comboTimer = COMBO_COUNTER_WINDOW;
      this.bestCombo = Math.max(this.bestCombo, this.comboCount);
      const sp = this.add.particles(r.sprite.x, r.sprite.y, 'spark', { speed: { min: 80, max: 260 }, lifespan: 320, scale: { start: 0.5, end: 0 }, tint: [this.glowColor, 0xffffff], blendMode: 'ADD', emitting: false }).setDepth(12);
      sp.explode(10);
      this.time.delayedCall(400, () => sp.destroy());
      void stagger;
      void ang;
      void knock;
      return;
    }
    const crit = Math.random() < this.sk.critChance;
    // 상성 (never shown): a weapon that does not counter this land's foes only scratches them
    const amount = Math.max(1, Math.round(raw * (crit ? CRIT_BASE + this.sk.critDamage : 1) * (this.stage?.mul ?? 1)));
    r.hp -= amount;
    this.damageDealt += amount;
    if (this.stage) this.checkSummons(r);
    if (crit) this.sfx.crit();
    else this.sfx.hit(1);
    this.comboCount++;
    this.comboTimer = COMBO_COUNTER_WINDOW;
    this.bestCombo = Math.max(this.bestCombo, this.comboCount);
    const killed = r.hp <= 0;
    this.number(r.sprite.x, r.sprite.y - 30, crit ? `${formatDamage(amount)}!` : formatDamage(amount), crit ? 0xff5a2a : killed ? 0xffb21f : 0xfff0b8, crit ? 32 : heavy ? 28 : 24);
    const sparks = this.add.particles(r.sprite.x, r.sprite.y, 'spark', { speed: { min: 80, max: 260 + this.levelGlow * 30 }, lifespan: 320, scale: { start: 0.5, end: 0 }, tint: [this.glowColor, 0xffffff], blendMode: 'ADD', emitting: false }).setDepth(12);
    sparks.explode(8 + Math.round(this.levelGlow * 2));
    this.time.delayedCall(400, () => sparks.destroy());
    if (killed) {
      this.killRival(r);
      return;
    }
    if (!r.revealed && r.hp / r.maxHp < REVEAL.hpBelow) this.reveal(r, '궁지에 몰리자 숨긴 힘이 드러났다');
    r.sprite.setTintFill(0xffffff);
    this.time.delayedCall(60, () => r.state !== 'dead' && (r.state === 'windup' && r.heavy ? r.sprite.setTint(0xff8a8a) : this.restTint(r.sprite)));
    r.sprite.setVelocity(Math.cos(ang) * knock, Math.sin(ang) * knock);
    r.flinch = 0.15;
    // heavy blows and combo finishers break a wind-up: the reward for reading it
    if (stagger >= 0.25 || heavy) {
      r.telegraph.clear();
      r.state = 'stagger';
      r.t = stagger;
    }
  }

  private killRival(r: Rival) {
    r.state = 'dead';
    r.telegraph.clear();
    r.hpBar.clear();
    r.sparks.stop();
    this.kills++;
    this.sfx.kill();
    this.freeze = Math.max(this.freeze, HITSTOP.kill);
    this.cameras.main.shake(120, 0.006);
    if (!r.revealed) this.reveal(r, '쓰러지며 정체가 드러났다');
    r.sprite.disableBody(true, false);
    this.tweens.add({ targets: [r.sprite, r.aura, ...(r.blade ? [r.blade] : [])], alpha: 0, duration: 700, onComplete: () => r.sprite.setVisible(false) });
    this.tweens.add({ targets: [r.plate, r.levelTag, r.bubble], alpha: 0, delay: 1200, duration: 400 });
    const xp = Math.round(DOPPEL_COMBAT.xp * (1 + r.d.weapon.level * 0.1) * (1 + this.sk.xp));
    this.gainXp(xp);
    this.defeated.push(r.d);
    if (!this.stage) this.recordCard(r.d);
    if (this.living().length === 0 && this.rivals.length === this.nd.lineup.length) this.time.delayedCall(900, () => (this.stage ? this.stageClear() : this.dawn()));
    else if (this.stage && this.waveDown()) {
      const next = this.wave + 1;
      this.wave = next; // at once, so a second kill in the same moment cannot send it twice
      this.time.delayedCall(900, () => this.sendWave(next));
    }
  }

  /** Spec §3.6: the honest forge record of the smith you just beat. */
  private recordCard(d: Doppelganger) {
    const rec = d.record;
    const lines = [
      `무기  ${weaponLabel(d, true)}`,
      `강화 시도 ${rec.attempts}회 · 대성공 ${rec.great} · 하락 ${rec.down}`,
      rec.lastStep ? `마지막 강화  +${rec.lastStep[0]} → +${rec.lastStep[1]}` : '강화하지 않은 무기',
      rec.destroyedWeapons ? `이 무기 전에 ${rec.destroyedWeapons}자루를 부쉈다 (${rec.lostAttempts}회)` : `${TEMPERAMENTS[d.temperament].name} · 부순 무기 없음`,
    ];
    const card = this.add.container(W - 20, 220 + this.cards.length * 112).setScrollFactor(0).setDepth(115);
    const g = this.add.graphics();
    g.fillStyle(0x0d0812, 0.88);
    g.fillRoundedRect(-330, 0, 330, 104, 10);
    g.lineStyle(2, this.tierColor(d.weapon.level), 1);
    g.strokeRoundedRect(-329, 1, 328, 102, 10);
    card.add(g);
    card.add(label(this, -316, 10, `DEFEATED  ${d.name}`, 14, this.tierColor(d.weapon.level), { weight: 900 }));
    lines.forEach((l, i) => card.add(label(this, -316, 32 + i * 17, l, 12, i === 0 ? C.text : C.mute, { weight: 700 })));
    card.setAlpha(0).setX(W + 40);
    this.tweens.add({ targets: card, x: W - 20, alpha: 1, duration: 260, ease: 'Cubic.easeOut' });
    this.tweens.add({ targets: card, alpha: 0, delay: 6000, duration: 500, onComplete: () => card.destroy() });
    this.cards.push(card);
  }

  private hurtPlayer(raw: number, heavy: boolean) {
    if (this.invuln > 0 || this.ended || this.online) return;
    const low = this.hp / this.maxHp < LAST_STAND_HP ? this.sk.lastStand : 0;
    const amount = Math.max(1, Math.round(raw * (1 - Math.min(ARMOR_CAP, this.sk.armor + low))));
    this.hp = Math.max(0, this.hp - amount);
    this.invuln = PLAYER_COMBAT.hurtInvuln + this.sk.iframes;
    this.sfx.hurt();
    this.cameras.main.shake(heavy ? 200 : 100, heavy ? 0.012 : 0.006);
    this.player.setTintFill(0xff4a4a);
    this.time.delayedCall(80, () => this.player.clearTint());
    this.number(this.player.x, this.player.y - 40, `-${amount}`, 0xff6b6b, heavy ? 30 : 22);
    this.comboCount = 0;
    if (this.hp <= 0 && !this.revive()) this.fall();
  }

  private revive(): boolean {
    if (this.core.dispatch({ type: 'USE_REVIVE' }).type !== 'revived') return false;
    this.hp = Math.round(this.maxHp * REVIVE.hpFraction);
    this.invuln = REVIVE.invuln;
    this.sfx.revive();
    this.cameras.main.flash(500, 255, 220, 120);
    for (const r of this.living()) {
      const a = Phaser.Math.Angle.Between(this.player.x, this.player.y, r.sprite.x, r.sprite.y);
      r.sprite.setVelocity(Math.cos(a) * 520, Math.sin(a) * 520);
      r.telegraph.clear();
      r.state = 'stagger';
      r.t = 0.8;
    }
    return true;
  }

  private gainXp(v: number) {
    this.xpTotal += v;
    const r = addXp(this.level, this.xp, v);
    this.level = r.level;
    this.xp = r.xp;
    if (r.levelsGained > 0) {
      this.sfx.levelUp();
      const t = label(this, this.player.x, this.player.y - 56, 'LEVEL UP', 22, 0x7fe9ff, { display: true, weight: 900, origin: [0.5, 0.5] }).setDepth(41);
      this.tweens.add({ targets: t, y: t.y - 40, alpha: 0, duration: 900, onComplete: () => t.destroy() });
    }
  }

  // ───────────────────────── numbers and HUD
  private number(x: number, y: number, text: string, color: number, size: number) {
    const t = this.numbers[this.numberIdx++ % this.numbers.length];
    this.tweens.killTweensOf(t);
    const digits = text.replace(/[^0-9]/g, '').length;
    const big = size >= 24;
    const px = Math.round(size * 1.35 + (big ? Math.min(14, digits * 1.6) : 0));
    t.setText(text).setPosition(x + Phaser.Math.Between(-10, 10), y).setColor(css(color)).setFontSize(px).setStroke('#140a05', big ? 9 : 7).setAlpha(1).setScale(big ? 1.9 : 1.5).setDepth(40 + (this.numberIdx % 1000) / 1000).setVisible(true);
    this.tweens.add({ targets: t, scale: 1, duration: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: y - (big ? 62 : 46), duration: 760, ease: 'Cubic.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, delay: big ? 620 : 480, duration: 260, onComplete: () => t.setVisible(false) });
  }

  private renderHud() {
    const h = this.hud;
    const hpw = 288;
    h.hpBar.clear();
    h.hpBar.fillStyle(0x2a1416, 1);
    h.hpBar.fillRoundedRect(32, 42, hpw, 14, 4);
    h.hpBar.fillStyle(this.hp / this.maxHp < 0.3 ? C.dangerHi : C.danger, 1);
    h.hpBar.fillRoundedRect(32, 42, Math.max(0, (hpw * this.hp) / this.maxHp), 14, 4);
    h.hpText.setText(`HP ${Math.ceil(this.hp)} / ${this.maxHp}`);
    if (this.online) {
      const sec = Math.max(0, Math.ceil((this.endsAt - Math.max(Date.now(), this.fightAt)) / 1000));
      h.rivals.setText(`남은 시간 ${sec}초`);
    } else {
      const left = this.nd.lineup.length - this.kills;
      if (this.stage) h.rivals.setText(left > 0 ? `${this.stage.def.id} · ${this.wave + 1}/${this.stage.waves.length} 웨이브 · 남은 경비병 ${left}` : '돌파!');
      else h.rivals.setText(left > 0 ? `남은 대장장이 ${left}` : '새벽이 온다');
    }
    h.combo.setText(this.comboCount >= 3 ? `${this.comboCount} COMBO` : '');
    h.combo.setScale(1 + Math.min(0.4, this.comboCount * 0.01));
    const xw = 460;
    const need = xpToNext(this.level);
    h.xpBar.clear();
    h.xpBar.fillStyle(0x000000, 0.6);
    h.xpBar.fillRoundedRect(W / 2 - xw / 2 - 4, H - 44, xw + 8, 28, 8);
    h.xpBar.fillStyle(0x15303a, 1);
    h.xpBar.fillRoundedRect(W / 2 - xw / 2, H - 40, xw, 20, 6);
    h.xpBar.fillStyle(0x3fc6e8, 1);
    h.xpBar.fillRoundedRect(W / 2 - xw / 2, H - 40, Math.max(4, (xw * this.xp) / need), 20, 6);
    h.xpText.setText(`Lv ${this.level}   ${this.xp} / ${need} XP`);
    // slots: Space (dash) and RMB (throw: empty while the weapon is away) — 2026-11-30
    const g = h.skills;
    g.clear();
    if (this.touch) return; // on phones the touch buttons sit where the skill bar would be
    const sx = W / 2 + 310;
    const fills = [1 - this.dashCd / (DASH.cooldown * (1 - Math.min(0.6, this.sk.dodgeCooldown))), this.thrown ? 0 : 1];
    fills.forEach((f, i) => {
      const x = sx + i * 62;
      g.fillStyle(0x000000, 0.6);
      g.fillRoundedRect(x, H - 82, 52, 52, 8);
      const ready = f >= 1;
      g.fillStyle(ready ? (i === 1 ? this.glowColor : 0x7fe9ff) : 0x3a4a55, 0.85);
      g.fillRoundedRect(x + 4, H - 78 + 44 * (1 - Math.max(0, Math.min(1, f))), 44, 44 * Math.max(0, Math.min(1, f)) || 1, 6);
      g.lineStyle(2, ready ? 0xffffff : 0x4a3c2c, 1);
      g.strokeRoundedRect(x, H - 82, 52, 52, 8);
    });
  }

  // ───────────────────────── endings
  private openModal(data: ModalRequest) {
    const full: ModalData = { ...data, returnTo: 'Night' };
    this.scene.launch('Modal', full);
    this.scene.pause();
  }

  private askLeave() {
    if (this.ended) return;
    if (this.online) {
      const bet = this.online.bet;
      this.openModal({
        kind: 'confirm',
        title: '기권할까요?',
        body: '기권하면 결투에서 집니다.\n판돈 ' + bet.toLocaleString() + 'G를 잃습니다.',
        confirmLabel: '기권하기',
        cancelLabel: '계속 싸우기',
        danger: true,
        onConfirm: () => duel.send({ t: 'leave' }),
      });
      return;
    }
    if (this.stage) {
      this.openModal({
        kind: 'confirm',
        title: '돌파를 포기할까요?',
        body: '포기하면 실패로 처리됩니다.\n들고 온 검이 한 단계 내려가고, 오늘은 다시 도전할 수 없습니다.',
        confirmLabel: '포기하기',
        cancelLabel: '계속 싸우기',
        danger: true,
        onConfirm: () => {
          this.ended = true;
          this.stageFail('abandon');
        },
      });
      return;
    }
    const lives = this.core.state.lives;
    this.openModal({
      kind: 'confirm',
      title: '전투를 포기할까요?',
      body:
        lives <= 1
          ? '포기하면 패배로 처리됩니다.\n마지막 목숨입니다 — 모든 성장이 초기화됩니다.'
          : `포기하면 패배로 처리됩니다 (목숨 −1, 남은 목숨 ${lives - 1}).\n이번 밤의 경험치는 사라지고 같은 날로 돌아갑니다.`,
      confirmLabel: '포기하기',
      cancelLabel: '계속 싸우기',
      danger: true,
      onConfirm: () => {
        this.ended = true;
        this.lose('abandon');
      },
    });
  }

  private summaryRows(): [string, string][] {
    const m = Math.floor(this.elapsed / 60);
    const s = String(Math.floor(this.elapsed % 60)).padStart(2, '0');
    return [
      ['전투 시간', `${m}:${s}`],
      ['쓰러뜨린 대장장이', `${this.kills} / ${this.nd.lineup.length}`],
      ['최고 콤보', `${this.bestCombo}`],
      ['획득 경험치', `${this.xpTotal}`],
    ];
  }

  /** "+43 THUNDER SPEAR — 87회, 대성공 9" for every rival met tonight. */
  private rivalSummary(): string {
    return this.nd.lineup
      .map((d) => `${weaponLabel(d, this.defeated.includes(d) || this.rivals.find((r) => r.d === d)?.revealed === true)} — ${d.name}${this.defeated.includes(d) ? ` · 시도 ${d.record.attempts}회` : ''}`)
      .join('\n');
  }

  private lose(reason: 'death' | 'abandon') {
    if (this.stage) {
      this.stageFail(reason);
      return;
    }
    const r = this.core.dispatch({ type: 'NIGHT_LOST', reason, kills: this.kills, seconds: this.elapsed });
    if (r.type !== 'nightLost') {
      this.scene.start('Forge');
      return;
    }
    if (r.gameOver) {
      this.goGameOver(r.gameOver);
      return;
    }
    if (r.prologue) {
      // the scripted first defeat: last words, a line of narration, then DAY 1 again with new weapons
      void new Bubble(this, SMITH_STYLE, 130).say(pick(LAST_WORDS), this.player.x, this.player.y - 70, 2.2);
      const n = label(this, W / 2, H / 2 + 120, NARRATOR_LINES.prologueDeath, 20, C.goldHi, { weight: 900, origin: [0.5, 0.5], align: 'center', wrap: W - 60 }).setScrollFactor(0).setDepth(130);
      n.setStroke('#140a05', 6).setAlpha(0);
      this.tweens.add({ targets: n, alpha: 1, delay: 1200, duration: 500 });
      this.registry.set('afterPrologue', true);
      this.time.delayedCall(4200, () => {
        this.cameras.main.fadeOut(700, 0, 0, 0);
        this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Forge'));
      });
      return;
    }
    // the gamble is lost: half the gold, and the next morning
    const rows = this.summaryRows();
    if (r.goldBefore !== undefined && r.goldAfter !== undefined) rows.unshift(['골드', `${r.goldBefore.toLocaleString()}G → ${r.goldAfter.toLocaleString()}G`]);
    this.openModal({
      kind: 'result',
      tone: 'defeat',
      title: reason === 'death' ? '밤에 쓰러졌습니다' : '전투를 포기했습니다',
      subtitle: '내기에서 졌다 · 가진 골드의 절반을 잃었습니다',
      rows,
      note: `DAY ${this.core.state.day} 아침이 밝았다.`,
      buttonLabel: `DAY ${this.core.state.day} 시작`,
      onClose: () => this.scene.start('Forge'),
    });
  }

  private goGameOver(summary: GameOverSummary) {
    this.cameras.main.fadeOut(900, 0, 0, 0);
    // the run ended at the next morning's rent visit: the king comes first (2026-11-26)
    const rent = this.core.gameOverRent;
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () =>
      rent
        ? this.scene.start('KingWrath', { summary, rent })
        : this.core.gameOverLoan
          ? this.scene.start('GameOver', { summary, reason: 'debt', loan: this.core.gameOverLoan })
          : this.scene.start('GameOver', { summary, reason: 'died' }),
    );
  }

  // ───────────────────────── 왕성 잠입 stages (2026-12-01)
  /** The next wave: a banner, then its guards one after another. */
  private sendWave(n: number) {
    if (this.ended || !this.stage) return;
    this.wave = n;
    const waves = this.stage.waves;
    const foes = waves[n];
    const boss = foes.some((d) => (d.hits ?? 0) >= 8);
    const txt = boss ? `⚠ ${foes[0].name}` : `${n + 1} / ${waves.length} 웨이브`;
    const t = label(this, W / 2, H / 2 - 120, txt, boss ? 40 : 34, boss ? C.dangerHi : C.goldHi, { display: true, weight: 900, origin: [0.5, 0.5] }).setScrollFactor(0).setDepth(110);
    t.setStroke('#140a05', 7).setAlpha(0);
    const lead = n === 0 ? 2400 : 0;
    this.tweens.add({ targets: t, alpha: 1, duration: 250, delay: lead });
    this.tweens.add({ targets: t, alpha: 0, delay: lead + 1500, duration: 400, onComplete: () => t.destroy() });
    foes.forEach((d, i) => this.time.delayedCall(lead + 300 + i * 700, () => this.arrive(d, i, foes.length)));
  }

  /** The boss calls its reinforcements as its HP falls past each mark (all of them if it falls at once). */
  private checkSummons(r: Rival) {
    const st = this.stage;
    const groups = st?.def.summons;
    if (!st || !groups?.length || !st.summons) return;
    const boss = st.waves[st.waves.length - 1][0];
    if (r.d !== boss) return;
    const frac = Math.max(0, r.hp) / r.maxHp;
    groups.forEach((g, i) => {
      if (this.summoned.has(i) || frac > g.at) return;
      this.summoned.add(i);
      const foes = st.summons![i];
      if (r.hp > 0) {
        void r.bubble.say(g.line.replace(/"/g, ''), r.sprite.x, r.sprite.y - 120, 2.2);
        this.cameras.main.shake(220, 0.008);
      }
      const t = label(this, W / 2, H / 2 - 120, '⚠ 증원이 몰려온다!', 34, C.dangerHi, { display: true, weight: 900, origin: [0.5, 0.5] }).setScrollFactor(0).setDepth(110);
      t.setStroke('#140a05', 7);
      this.tweens.add({ targets: t, alpha: 0, delay: 1300, duration: 400, onComplete: () => t.destroy() });
      foes.forEach((d, k) => this.time.delayedCall(500 + k * 500, () => this.arrive(d, k, foes.length)));
    });
  }

  /** Every foe of the current wave has come and gone down, and another wave is waiting. */
  private waveDown(): boolean {
    if (!this.stage || this.wave + 1 >= this.stage.waves.length) return false;
    const came = this.stage.waves.slice(0, this.wave + 1).reduce((n, w) => n + w.length, 0);
    return this.rivals.length === came && this.living().length === 0;
  }

  private stageRows(): [string, string][] {
    const m = Math.floor(this.elapsed / 60);
    const s = String(Math.floor(this.elapsed % 60)).padStart(2, '0');
    return [
      ['전투 시간', `${m}:${s}`],
      ['쓰러뜨린 경비병', `${this.kills} / ${this.nd.lineup.length}`],
      ['최고 콤보', `${this.bestCombo}`],
    ];
  }

  /** Back to the evening of the same day (the forge opens it again). */
  private backToEvening() {
    this.registry.set('reopenEvening', true);
    this.scene.start('Forge');
  }

  private stageClear() {
    if (this.ended || !this.stage) return;
    this.ended = true;
    this.player.setVelocity(0, 0);
    this.sfx.dawn();
    this.cameras.main.flash(700, 255, 240, 200);
    const st = this.stage.def;
    const t = label(this, W / 2, H / 2 - 40, `${st.id} 클리어!`, 52, C.goldHi, { display: true, weight: 900, origin: [0.5, 0.5] }).setScrollFactor(0).setDepth(110);
    t.setStroke('#140a05', 8).setAlpha(0);
    this.tweens.add({ targets: t, alpha: 1, duration: 400 });
    const r = this.core.dispatch({ type: 'STAGE_CLEAR', id: st.id, weaponId: this.stage.weaponId });
    const reward = r.type === 'stageCleared' ? r.reward : {};
    const gold = r.type === 'stageCleared' ? r.gold : 0;
    const cleared = r.type === 'stageCleared' ? r : null;
    // the rewards on their own card first, big and one by one, until tapped (2026-12-02, user: "스테이지 깬 후 보상
    // 팝업 확실히 보여주기"); then the usual result card
    this.time.delayedCall(1300, () => {
      this.tweens.add({ targets: t, alpha: 0, duration: 250 });
      this.showStageReward(reward, gold, () => (cleared?.kingSlain ? this.kingFalls() : this.stageResult(st, reward, gold, cleared?.canAdvance ?? false, cleared?.streak ?? 1)));
    });
  }

  /** 9-4 cleared (2026-12-07): the king's last words over the arena, then the record of his fall. */
  private kingFalls() {
    const data: StoryData = {
      next: 'Night',
      lines: KING_SLAIN_LINES,
      kingPresent: true,
      noBackdrop: true,
      seenId: 'king-slain',
      then: () => {
        this.scene.resume();
        this.kingRecord();
      },
    };
    this.scene.launch('Story', data);
    this.scene.bringToTop('Story');
    this.scene.pause();
  }

  private kingRecord() {
    const k = this.core.state.kingSlain;
    if (!k) return this.backToEvening();
    this.openModal({
      kind: 'result',
      tone: 'victory',
      title: '👑 탐욕의 왕을 쓰러뜨렸다',
      subtitle: `DAY ${k.day} · 이제 세금은 없다`,
      rows: [
        ['처치한 날', `DAY ${k.day}`],
        ['왕을 벤 검', `+${k.level} ${k.weapon}`],
        ['그동안 낸 세금', `${k.taxPaid.toLocaleString()}G`],
        ['왕의 금고', `+${k.treasury.toLocaleString()}G`],
      ],
      note: `DAY ${k.endDay} 아침까지 세금 없이 검을 올릴 수 있다. 그때 가장 높은 검이 「왕좌의 검」 랭킹에 오른다.`,
      buttonLabel: '저녁으로',
      onClose: () => this.backToEvening(),
    });
  }

  /** 진격: straight on to the next stage of this land with the same sword and the health that is left. */
  private advance() {
    const st = this.stage;
    if (!st) return this.backToEvening();
    const r = this.core.dispatch({ type: 'STAGE_ENTER', weaponId: st.weaponId });
    if (r.type !== 'stageEntered') return this.backToEvening();
    const hp = Math.min(1, this.hp / this.maxHp + THRONE.advanceHeal);
    const data: NightData = {
      weapon: { kind: 'weapon', weapon: { ...r.weapon } },
      day: this.core.state.day,
      lineup: [...r.waves.flat(), ...r.summons.flat()],
      stage: { def: r.stage, waves: r.waves, summons: r.summons, weaponId: r.weapon.id, mul: r.mul, fat: r.fat, hp },
    };
    this.cameras.main.fadeOut(400, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart(data));
  }

  /** The reward card: the gold, then every item with its colour and count; a lucky time stone gets its own shine. */
  private showStageReward(reward: Partial<Record<keyof typeof ITEM_DEFS, number>>, gold: number, next: () => void) {
    const items: { name: string; count: string; color: number; lucky: boolean }[] = [];
    if (gold > 0) items.push({ name: '골드', count: `+${gold.toLocaleString()}G`, color: 0xffd36b, lucky: false });
    for (const [k, n] of Object.entries(reward) as [keyof typeof ITEM_DEFS, number][])
      if (n > 0) items.push({ name: ITEM_DEFS[k].name, count: `×${n}`, color: ITEM_DEFS[k].color, lucky: k === 'timeStone' });
    if (!items.length) return next();
    const tall = W < H;
    const layer = this.add.container(0, 0).setScrollFactor(0).setDepth(130);
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0);
    layer.add(dim);
    this.tweens.add({ targets: dim, fillAlpha: 0.7, duration: 300 });
    const rowH = tall ? 96 : 74;
    const pw = Math.min(W - 60, 560);
    const ph = 150 + items.length * rowH + 60;
    const py = H / 2 - ph / 2;
    const panel = this.add.graphics();
    panel.fillStyle(0x140d08, 0.96).fillRoundedRect(W / 2 - pw / 2, py, pw, ph, 18);
    panel.lineStyle(3, C.gold, 1).strokeRoundedRect(W / 2 - pw / 2, py, pw, ph, 18);
    const title = label(this, W / 2, py + 62, '보상 획득!', tall ? 48 : 40, C.goldHi, { display: true, weight: 900, origin: [0.5, 0.5] }).setStroke('#140a05', 8);
    layer.add([panel, title]);
    for (const o of [panel, title]) {
      o.setAlpha(0);
      this.tweens.add({ targets: o, alpha: 1, duration: 300 });
    }
    title.setScale(1.6);
    this.tweens.add({ targets: title, scale: 1, duration: 350, ease: 'Back.easeOut' });
    items.forEach((def, i) => {
      const y = py + 140 + i * rowH + rowH / 2;
      const lucky = def.lucky;
      const row = this.add.container(W / 2, y).setAlpha(0);
      const gem = this.add.graphics();
      for (let g = 5; g >= 1; g--) gem.fillStyle(def.color, 0.06 * g).fillCircle(-pw / 2 + 60, 0, 14 + g * 5);
      gem.fillStyle(def.color, 1).fillCircle(-pw / 2 + 60, 0, 16);
      const name = label(this, -pw / 2 + 100, lucky ? -12 : 0, def.name, tall ? 32 : 26, C.text, { weight: 900, origin: [0, 0.5] });
      const cnt = label(this, pw / 2 - 40, 0, def.count, tall ? 40 : 32, def.color, { weight: 900, origin: [1, 0.5] }).setStroke('#140a05', 6);
      row.add([gem, name, cnt]);
      if (lucky) row.add(label(this, -pw / 2 + 100, 20, '✨ 행운! 1% 확률로 얻었다', tall ? 20 : 16, def.color, { weight: 900, origin: [0, 0.5] }));
      layer.add(row);
      this.time.delayedCall(350 + i * 280, () => {
        if (i === 0 && gold > 0) this.sfx.coin();
        else this.sfx.click();
        row.setX(W / 2 + 40);
        this.tweens.add({ targets: row, alpha: 1, x: W / 2, duration: 260, ease: 'Cubic.easeOut' });
        if (lucky) {
          this.cameras.main.flash(300, 127, 233, 224);
          this.tweens.add({ targets: row, scale: 1.08, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 260 });
        }
      });
    });
    const tap = label(this, W / 2, py + ph - 34, '탭해서 계속', tall ? 20 : 16, C.mute, { weight: 700, origin: [0.5, 0.5] }).setAlpha(0);
    layer.add(tap);
    const ready = 350 + items.length * 280 + 400;
    this.time.delayedCall(ready, () => {
      tap.setAlpha(1);
      this.tweens.add({ targets: tap, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });
      const go = () => {
        layer.destroy();
        next();
      };
      // any tap on the screen (the night camera scrolls, so not the dim rectangle's own hit area)
      this.input.once('pointerdown', () => layer.active && go());
      this.input.keyboard?.once('keydown-ENTER', () => layer.active && go());
    });
  }

  private stageResult(st: StageDef, reward: Partial<Record<keyof typeof ITEM_DEFS, number>>, gold: number, canAdvance = false, streak = 1) {
    const next = nextStage(this.core.state);
    const rows: [string, string][] = [...this.stageRows(), ...(gold > 0 ? [['보상 · 골드', `+${gold.toLocaleString()}G`] as [string, string]] : []), ...Object.entries(reward).map(([k, n]) => [`보상 · ${ITEM_DEFS[k as keyof typeof ITEM_DEFS].name}`, `×${n}`] as [string, string])];
    if (canAdvance && next) {
      // 진격 or 후퇴 (2026-12-07): the next stage of this land tonight, or home until tomorrow evening
      const left = Math.round((this.hp / this.maxHp) * 100);
      const heal = Math.round(THRONE.advanceHeal * 100);
      this.openModal({
        kind: 'result',
        tone: 'victory',
        title: streak >= 2 ? `${st.id} · ${st.place} 돌파 · ${streak}연승!` : `${st.id} · ${st.place} 돌파`,
        subtitle: st.cleared,
        rows,
        note: `진격하면 지금 바로 ${next.id} · ${next.place} (권장 +${stageRecommended(next)}). 체력 ${left}%에서 ${heal}% 회복 · 이기면 보호석 보너스 · 지면 검 −1`,
        buttonLabel: `⚔ 진격 ${next.id}`,
        onClose: () => this.advance(),
        secondLabel: '후퇴 · 저녁으로',
        onSecond: () => {
          this.core.dispatch({ type: 'STAGE_RETREAT' });
          this.backToEvening();
        },
      });
      return;
    }
    this.openModal({
      kind: 'result',
      tone: 'victory',
      title: `${st.id} · ${st.place} 돌파`,
      subtitle: st.cleared,
      // one row per reward (a single long row ran out of the card)
      rows: [...this.stageRows(), ...(gold > 0 ? [['보상 · 골드', `+${gold.toLocaleString()}G`] as [string, string]] : []), ...Object.entries(reward).map(([k, n]) => [`보상 · ${ITEM_DEFS[k as keyof typeof ITEM_DEFS].name}`, `×${n}`] as [string, string])],
      note: next ? `${/-4$/.test(st.id) ? '지역 돌파! ' : ''}내일 저녁 ${next.id} · ${next.place}에 도전할 수 있다` : '다음 스테이지는 준비 중입니다. 계속 강화해서 더 강한 검을 준비해 두세요.',
      buttonLabel: '저녁으로',
      onClose: () => this.backToEvening(),
    });
  }


  private stageFail(reason: 'death' | 'abandon') {
    if (!this.stage) return;
    const st = this.stage.def;
    const r = this.core.dispatch({ type: 'STAGE_FAIL', weaponId: this.stage.weaponId });
    const rows = this.stageRows();
    if (r.type === 'stageFailed' && r.levelBefore !== null) rows.unshift(['들고 간 검', `+${r.levelBefore} → +${r.levelAfter}`]);
    this.openModal({
      kind: 'result',
      tone: 'defeat',
      title: reason === 'death' ? `${st.id} 실패 · 쓰러졌습니다` : `${st.id} 돌파를 포기했습니다`,
      subtitle: '검이 한 단계 내려갔다 · 내일 다시 도전할 수 있다',
      rows,
      buttonLabel: '저녁으로',
      onClose: () => this.backToEvening(),
    });
  }

  private dawn() {
    if (this.ended) return;
    this.ended = true;
    this.player.setVelocity(0, 0);
    this.sfx.dawn();
    this.cameras.main.flash(700, 255, 240, 200);
    const t = label(this, W / 2, H / 2 - 40, '새벽이 밝았다', 48, C.goldHi, { display: true, weight: 900, origin: [0.5, 0.5] }).setScrollFactor(0).setDepth(110);
    t.setAlpha(0);
    this.tweens.add({ targets: t, alpha: 1, duration: 400 });
    // Save first: the win is kept even if the game closes during the celebration.
    const r = this.core.dispatch({ type: 'NIGHT_WON', kills: this.kills, seconds: this.elapsed, xp: this.xpTotal });
    this.time.delayedCall(1500, () => {
      if (r.type !== 'nightWon') {
        this.scene.start('Forge');
        return;
      }
      if (r.gameOver) {
        this.goGameOver(r.gameOver);
        return;
      }
      const rows = this.summaryRows();
      rows.unshift(['골드', `${r.goldBefore.toLocaleString()}G → ${r.goldAfter.toLocaleString()}G`]);
      const notes = [this.rivalSummary()];
      notes.push(`DAY ${r.day} 아침 · 새 무기 ${r.granted}자루가 도착했습니다`);
      this.openModal({
        kind: 'result',
        tone: 'victory',
        title: '내기에서 이겼습니다',
        subtitle: `골드 ×1.5 · 투기장에서 대장장이 ${this.kills}명을 쓰러뜨렸다`,
        rows,
        note: notes.join('\n'),
        buttonLabel: r.cleared ? '대장간으로' : `DAY ${r.day} 시작`,
        onClose: () => this.scene.start('Forge'),
      });
    });
  }

  private fall() {
    this.ended = true;
    this.player.setVelocity(0, 0);
    this.sfx.fall();
    this.physics.pause();
    this.cameras.main.shake(260, 0.01);
    this.tweens.add({ targets: this.player, angle: 90, alpha: 0.4, duration: 700 });
    const t = label(this, W / 2, H / 2 - 40, '쓰러졌습니다', 48, C.dangerHi, { display: true, weight: 900, origin: [0.5, 0.5] }).setScrollFactor(0).setDepth(110);
    t.setAlpha(0);
    this.tweens.add({ targets: t, alpha: 1, duration: 400 });
    this.time.delayedCall(1500, () => this.lose('death'));
  }
}

/** Kept for other modules that read tiers (e.g. future boss UI). */
export const revealTier = (level: number) => milestoneTier(level);
