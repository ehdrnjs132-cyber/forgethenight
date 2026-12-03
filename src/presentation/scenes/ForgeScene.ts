// Day-time forge (§3 DAY, §6, §7): inventory, the anvil, enhancement odds and the enhance button.
import { heroOf, sheetHero } from '../../config/heroes';
import Phaser from 'phaser';
import type { SpecialLine } from '../../config/specialWeapons';
import { bindMusic, setMusic } from '../audio/bank';
import type { GameCore } from '../../core/game';
import type { Weapon } from '../../core/state/types';
import { collectEnhanceMods, effectiveRow, type EnhanceResult } from '../../core/systems/enhancement';
import { daily, drainRate, fateSplitLeft, greatConversionChance, overheatBonus, phoenixLeft, phoenixLevel, staminaLeft, staminaMax, staminaStarted } from '../../core/systems/forgeSkills';
import { godHammer, godHammerCap, godHammerUnlocked } from '../../core/systems/godHammer';
import { GOD_HAMMER } from '../../config/forgeSkills';
import { DIVINE_STEP } from '../../config/forgeSkills';
import { cheapestOpenNode, ownedCount, treeEffects } from '../../core/systems/skillTree';
import { DIRECTION_INFO, RHYTHM_SECONDS, TREE } from '../../config/skillTree';
import { rentDueDay, rentPaidLine, rentTotal } from '../../core/systems/rent';
import { KING_GRADE, bestWeapon, findWeapon, freeWeaponsLeft, freshLevel, weaponPrice } from '../../core/systems/weapons';
import { OUTCOMES, OUTCOME_INFO, ENHANCE_TABLE_STATUS, type Outcome } from '../../config/enhancement';
import { APPEARANCE_STAGES, MILESTONES, WEAPON_SIZE, appearanceStage, weaponSizeScale } from '../../config/appearance';
import { ELEMENT_INFO, INVENTORY_CAP, MAX_LEVEL } from '../../config/weapons';
import { START_LIVES } from '../../config/rules';
import { C, DISPLAY, EXTRA, H, W, css, label, panel } from '../theme';
import { Button } from '../ui/button';
import { skinBox } from '../ui/skin';
import { WeaponView } from '../ui/weaponView';
import { BakedLayer, bakeGraphics } from '../ui/bake';
import { busyFrames, calmFrames } from '../perf';
import { drawWeapon, glowStrength, weaponLookTexture } from '../weaponArt';
import { Sfx } from '../audio/sfx';
import { EnhancementPresentation, HAMMER_IDLE, type Swing } from '../fx/EnhancementPresentation';
import type { ModalData, ModalRequest } from './ModalScene';
import { weaponDisplayName } from '../../config/swordNames';
import { needsGoogle, openRanking } from '../../online/ui';
import { inPrologue } from '../../core/systems/prologue';
import { COACH, SMITH_LINES, pick, type CoachStep } from '../../config/dialogue';
import { Bubble, SMITH_STYLE } from '../ui/speech';
import { LevelBadge } from '../ui/levelBadge';
import { PORTRAIT } from '../layout';
import { WORTHLESS_UP_TO, canUndo, enhanceCostFor, firstSaleBonus, itemCount, isArmed, merchantHere, sellPrice, sellPriceNow } from '../../core/systems/economy';
import { isTutorialDone } from '../../core/systems/tutorial';
import { DAILY_WEAPON_LIMIT, ENHANCE_ITEMS, ITEMS, MERCHANT, SALE_CONFIRM_LEVEL, WEALTH, type EnhanceItem } from '../../config/economy';
import { StoneChip } from '../ui/stoneChip';
import { formatDamage, weaponDamage } from '../../combat/rules';
import { merchantGreeting, merchantTalkDue, merchantVisitNo } from '../../core/systems/merchantTalk';
import { goldRecovery, goldRecoveryText } from '../../core/systems/recovery';
import { gamblerLoanPaidLines, KING_CURSED_SEEN_ID, KING_GRADE_LINES, KING_GRADE_SEEN_ID, kingCursedLines, KING_PERK_FIRST, KING_PERK_SEEN_ID, KING_PERK_SHORT, MERCHANT_FIRST, MERCHANT_FIRST_SEEN_ID, MERCHANT_GREETINGS, MERCHANT_PLOT } from '../../config/story';
import type { StoryData } from './StoryScene';
import type { PerkData } from './PerkScene';

// Portrait (720×1280, phones) stacks everything: top bar → rack strip → smith and anvil → weapon card →
// odds row → big enhance button → equip / sell / night. Landscape keeps the original 1280×720 layout.
const RIGHT = { x: 940, y: 84, w: 316, h: 612 };
/** Landscape odds list: distance between outcome rows. */
const ODDS_ROW = 36;
/** Weapon rack: 2 × 4 planks on the left wall (landscape) or a 4 × 2 strip under the top bar (portrait). */
// portrait: below the taller top bar (2026-11-20, bigger buttons for phones)
/** Short phones (16:9-ish, canvas under 1400 tall): rack, card and odds are slimmer so the forge picture gets the room (2026-11-30). */
const SHORT = PORTRAIT && EXTRA < 120;
const RACK = PORTRAIT ? { x: 14, y: SHORT ? 202 : 210, cols: 4, slotW: 165, slotH: SHORT ? 56 : 70, gapX: 9, gapY: 10 } : { x: 24, y: 96, cols: 2, slotW: 236, slotH: 74, gapX: 12, gapY: 8 };
/** Selected-weapon card (name, level badge, next milestone, damage). */
// landscape: the rack has only its top two painted rows now (4 slots, 2026-11-27), so the card sits on a
// plaque over the two lower painted shelves
/**
 * Portrait (phones), 2026-11-27: the controls are a dock anchored to the bottom with a safe margin (they
 * used to end 5 px above the edge, in the home-indicator / gesture area). Everything above the dock moved
 * up by LIFT to make room.
 */
const LIFT = PORTRAIT ? 118 : 0;
/** Clear space under the dock (iPhone home indicator, Android gesture bar). */
const SAFE_BOTTOM = 44;
// phones: 30 px lower since 2026-11-30, so the forge picture above has more room
const CARD = PORTRAIT ? (SHORT ? { x: 40, y: 756 + EXTRA, w: 640, h: 134 } : { x: 40, y: 792 + EXTRA - LIFT, w: 640, h: 160 }) : { x: 48, y: 300, w: 500, h: 226 };
/**
 * The blacksmith behind the anvil (one Higgsfield image or sprite sheet). `fx/fy` locate the anvil face
 * inside each texture (fractions of its width/height), so the weapon lies exactly where the hammer lands.
 */
// on a taller phone the smith grows into part of the extra room and the lower block moves down
// Side view (2026-11-19): smith on the left, anvil on the right, so the stage is wider than tall.
// portrait: the camera sits further back (user feedback 2026-11-19: the smith felt too big for the room)
/** Portrait top bar height (two rows of thumb-sized buttons). */
const TOP_BAR_H = 152;
// (a little smaller than before the dock moved up, so the smith stays clear of the rack strip)
/** Strike sheets the forge picks from at random (tools/art/anims.ts, box group 'smith'). */
// spin and double-tap were dropped on 2026-11-30 (user: "대성공시에만 점프, 나머지는 기본")
const STRIKE_VARIANTS = ['forge_strike_side', 'forge_strike_jump'];
/** How long each variant's wind-up plays (ms): the twirl, the crouch-and-jump and the two taps need longer. */
/**
 * Where each character's rest and exhausted clips start (the frames before swing the hammer toward the anvil
 * or raise it again), by sheet suffix: measured on the sheets (2026-11-30).
 */
const HERO_CLIP_FROM: Record<string, Record<'rest' | 'tired', number>> = { '': { rest: 7, tired: 9 }, _sera: { rest: 10, tired: 4 }, _mio: { rest: 8, tired: 5 }, _rei: { rest: 6, tired: 6 } };
const WINDUP_MS: Record<string, number> = { forge_strike_side: 200, forge_strike_spin: 380, forge_strike_jump: 440, forge_strike_double: 520 };
// phones: bigger since 2026-11-30 ("그림이 너무 작아") — the smith stands right on the weapon card
const STAGE = PORTRAIT ? { x: 350, bottom: CARD.y - 4, height: SHORT ? 470 : 440 + EXTRA * 0.25 } : { x: 600, bottom: 702, height: 420 };
/**
 * Portrait dock, measured up from the bottom edge: odds, stones / skills, the action row
 * (판매 · 강화) and 다음 날 on its own row so a fast run of 강화 taps never ends the day by mistake.
 */
// 2026-11-30: the 다음 날 row is gone (a small one sits in the top bar, a big one appears when worn out);
// its room went to a taller odds panel and bigger 판매 · 강화
const PB = {
  oddsY: H - SAFE_BOTTOM - (SHORT ? 300 : 340),
  stonesY: H - SAFE_BOTTOM - 162,
  enhanceY: H - SAFE_BOTTOM - 74,
};
/** Portrait action row: side buttons and the gap between them and 강화. */
const ACT = { side: 200, gap: 12, h: 132 };
/** Portrait odds rows, measured down from PB.oddsY: names, percentages, bars, the speed line. */
const OD = SHORT ? { name: 28, pct: 60, bar: 80, stats: 98, nameSize: 19, pctSize: 28 } : { name: 38, pct: 80, bar: 108, stats: 136, nameSize: 21, pctSize: 32 };

/**
 * Shelf centres and sizes measured on the painted rack in forge_rack_bg (1280×720 screen space),
 * in slot order: left column top to bottom = 0,2,4,6 … laid out row by row (0 1 / 2 3 / 4 5 / 6 7).
 */
const PAINTED_SLOTS: { x: number; y: number; w: number; h: number }[] = [172, 257, 340, 422].flatMap((y) => [
  { x: 200, y, w: 206, h: 72 },
  { x: 417, y, w: 180, h: 72 },
]);

function rackSlot(i: number): { x: number; y: number; w: number; h: number } {
  const p = PORTRAIT ? undefined : PAINTED_SLOTS[i];
  if (p) return p;
  const col = i % RACK.cols;
  const row = Math.floor(i / RACK.cols);
  return {
    x: RACK.x + col * (RACK.slotW + RACK.gapX) + RACK.slotW / 2,
    y: RACK.y + row * (RACK.slotH + RACK.gapY) + RACK.slotH / 2,
    w: RACK.slotW,
    h: RACK.slotH,
  };
}
const ANVIL_FACE: Record<string, { fx: number; fy: number }> = {
  // shared 'smith' crop box since 2026-11-30 (the spin variant made it taller): anvil top at 281/440, x 296..496 of 502
  'anim-forge_strike_side': { fx: 0.75, fy: 0.639 },
  'art-smith_anvil': { fx: 0.62, fy: 0.585 },
  'anim-forge_strike': { fx: 0.5, fy: 0.625 },
};
/** Anvil centre and the blacksmith standing to its right (hammer comes down from his right). */
const ANVIL_X = 600;
/**
 * He stands a little further back in the room (feet at y 548) so that his strike pose brings the hammer
 * head down onto the anvil face. `strikeOriginX` keeps his body in place when the wider strike pose swaps in.
 */
const SMITH = { x: 838, y: 548, scale: 0.78, strikeOriginX: 0.61 };
const IMPACT = { x: 672, y: 462 };
/** Fallback tail tip of the smith's speech bubble, when the stage art has no HEAD entry. */
const SMITH_BUBBLE = PORTRAIT ? { x: 450, y: 520 + EXTRA * 0.8 - LIFT } : { x: 720, y: 360 };
/**
 * Top of the smith's head inside each stage image (fraction of the frame), so the bubble rises from
 * his head (user request 2026-11-19). The box is shifted right so it never covers the raised hammer.
 */
const SMITH_HEAD: Record<string, { fx: number; fy: number }> = {
  'anim-forge_strike_side': { fx: 0.472, fy: 0.448 },
};
const BUBBLE_SHIFT = PORTRAIT ? 90 : 80;
/** Records id: the first enhancement stones bought light up their chips until one is used (2026-11-30). */
const STONE_HINT_ID = 'stone-hint';
/**
 * The shared crop box also holds the spin variant's hammer ring above his head, so the smith fills less of the
 * cell: zoom the sheet back to the size he had (frame 0 content 401 px tall before, 337 px now).
 */
const STAGE_ZOOM: Record<string, number> = { 'anim-forge_strike_side': 401 / 337 };
/**
 * Where things are in the smith strike VIDEOS (shares of the video frame; the camera never moves, so they hold
 * for every variant). With the crop box from the sheet manifest the forge places the anvil, the weapon, the
 * bubble and the resting poses by these, so a new variant that widens the shared box needs no re-tuning.
 * frame0H: the smith's height with the hammer raised (frame 0), kept at its old on-screen size.
 */
// re-measured 2026-11-30 for the apprentice girl (anvil and its face landed in the same place as before)
const SMITH_VIDEO = { anvilX0: 0.51, faceX: 0.643, faceY: 0.613, headX: 0.4, headY: 0.42, smithX: 0.31, frame0H: 0.57, frame0Screen: 401 / 440 };
/** Toast line position. */
const TOAST = PORTRAIT ? { x: 360, y: 730 + EXTRA - LIFT } : { x: 640, y: 676 };

const weaponName = (w: Weapon) => `${w.golden ? '황금 ' : ''}${weaponDisplayName(w)}`;

export class ForgeScene extends Phaser.Scene {
  private core!: GameCore;
  private sfx = new Sfx();
  /** Where the smith's speech bubble points (his head once the stage is built). */
  private bubbleAt = { ...SMITH_BUBBLE, shift: 0 };
  private fx!: EnhancementPresentation;
  private selectedId: string | null = null;
  private animating = false;
  /** Weapon the player already confirmed risking as their last one (asked once, §7.5 / §21.4). */
  private lastConfirmedId: string | null = null;
  /** 연속 강화: the 강화 button is held down, and the repeat has started. */
  private holding = false;
  private holdStarted = false;
  /** When the last hammer landed (리듬). */
  private lastEnhanceAt = 0;

  private dayText!: Phaser.GameObjects.Text;
  private goldText!: Phaser.GameObjects.Text;
  private livesG!: Phaser.GameObjects.Graphics;
  private rackTitle!: Phaser.GameObjects.Text;
  /** The rack is part of the background painting (forge_rack_bg). */
  private painted = false;
  private rack!: Phaser.GameObjects.Container;
  /** Where the weapon lies on the anvil (and where the hammer lands). */
  private face = { x: 640, y: 450 };
  private weaponView!: WeaponView;
  private hammer!: Phaser.GameObjects.Container;
  private swing!: Swing;
  private damageText!: Phaser.GameObjects.Text;
  private nameText!: Phaser.GameObjects.Text;
  private levelText!: LevelBadge;
  private nextText!: Phaser.GameObjects.Text;
  private emptyText!: Phaser.GameObjects.Text;
  private starterHammer!: Phaser.GameObjects.Image;
  private leaving = false;
  private oddsTexts: Record<string, Phaser.GameObjects.Text> = {};
  private oddsBars!: BakedLayer;
  private stageText!: Phaser.GameObjects.Text;
  private statsText!: Phaser.GameObjects.Text;
  /** "−1" next to 하락 in the odds list; at +0 it reads "최저 유지" (landscape only). */
  private downDelta: Phaser.GameObjects.Text | null = null;
  private enhanceBtn!: Button;
  private sellBtn!: Button;
  private buyBtn!: Button;
  private buyPulse: Phaser.Tweens.Tween | null = null;
  private buyGlow: Phaser.FX.Glow | null = null;
  private sleepBtn!: Button;
  private splitBtn!: Button;
  /** 신의 망치 (chosen one-shot, from the second rent): arms the next strike. */
  private godBtn!: Button;
  /** 불사조의 모루: protect the selected weapon. */
  private phoenixBtn!: Button;
  private rentText!: Phaser.GameObjects.Text;
  /** The rent D-day painted big and red on the forge's middle wall (2026-12-02). */
  private rentWall: { box: Phaser.GameObjects.Container; big: Phaser.GameObjects.Text; small: Phaser.GameObjects.Text } | null = null;
  /** DAY 1 lines over the blacksmith's head. */
  private bubble!: Bubble;
  private undoBtn!: Button;
  private shopBtn!: Button;
  private skillBtn!: Button;
  private skillPulse: Phaser.Tweens.Tween | null = null;
  private stoneTitle!: Phaser.GameObjects.Text;
  private stoneChips: StoneChip[] = [];
  private toastBox!: Phaser.GameObjects.Container;

  constructor() {
    super('Forge');
  }

  /** The chosen character's sheets: only 루비's come with the boot (2026-11-30, three heroes). */
  preload() {
    const core = this.registry.get('core') as GameCore;
    const hero = heroOf(core.state).id;
    const manifest = this.cache.json.get('anim-manifest') as { key: string; frameW: number; frameH: number }[] | undefined;
    if (!Array.isArray(manifest)) return;
    for (const a of manifest)
      if (sheetHero(a.key) === hero && !this.textures.exists(`anim-${a.key}`))
        this.load.spritesheet(`anim-${a.key}`, `assets/anim/${a.key}.png`, { frameWidth: a.frameW, frameHeight: a.frameH });
  }

  create() {
    // no forge without a Google account (2026-11-20): the lobby shows the sign-in card
    if (needsGoogle()) {
      this.scene.start('Lobby');
      return;
    }
    this.core = this.registry.get('core') as GameCore;
    this.animating = false;
    // back from a 왕성 잠입 stage: the same evening again (2026-12-01)
    if (this.registry.get('reopenEvening')) {
      this.registry.set('reopenEvening', false);
      this.time.delayedCall(450, () => this.openEvening());
    }
    // The scene object is reused: the worn-out 다음 날 from the last visit was destroyed with it, but the flags
    // said it was still up, so after the lobby and back it never came again (user 2026-12-01: "진행이 안돼")
    this.restBig = null;
    this.rentWall = null;
    this.restCalling = false;
    this.dayBest = null;
    this.buyPulse = null;
    this.buyGlow = null;
    this.stoneChips = [];
    this.skillPulse = null;
    // back from a menu over the forge: look again at once (the scene object is reused, so drop it on shutdown)
    const onResume = () => this.callRest();
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.RESUME, onResume));
    this.buildBackground();
    this.buildRentWall();
    this.buildTopBar();
    this.buildRack();
    this.buildAnvil();
    this.buildOdds();
    this.buildStamina();
    this.setupHoldRepeat();
    this.buildToast();

    const staged = this.stageKey() !== null;
    this.fx = new EnhancementPresentation(this, {
      weapon: this.weaponView,
      swing: this.swing,
      impact: staged ? { x: this.face.x, y: this.face.y - 6 } : this.textures.exists('art-anvil') ? IMPACT : { x: 686, y: 432 },
      bannerAt: staged ? { x: STAGE.x, y: PORTRAIT ? 390 : 140 } : { x: 640, y: 292 },
      sfx: this.sfx,
    });

    const off = this.core.on('changed', () => this.refresh());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);

    const kb = this.input.keyboard!;
    kb.addCapture('SPACE,UP,DOWN');
    // shortcuts never fire while typing in a text box (chat, names), and selling has none any more
    // (2026-12-01, user: the "이 무기를 치울까요?" box kept popping up — every S / ㄴ typed opened it)
    const typing = () => {
      const el = document.activeElement as HTMLElement | null;
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    };
    const key = (k: string, fn: () => void) => kb.on(`keydown-${k}`, () => !typing() && fn());
    key('SPACE', () => this.tryEnhance());
    key('UP', () => this.step(-1));
    key('DOWN', () => this.step(1));
    key('N', () => this.openEvening());
    key('Z', () => this.openEvening());
    key('M', () => this.openShop());
    key('K', () => this.openSkills());

    // the king's theme holds through his whole visit (rent → 하사품 → cursed weapon); the forge briefly resumes
    // between those screens and used to cut it each time (user 2026-11-30: "3번씩 음악이 끊겨")
    bindMusic(this, () => (this.kingVisit ? 'BGM-05' : rentDueDay(this.core.state) - this.core.state.day <= 1 ? 'BGM-03' : 'BGM-02'), 'AMB-01');
    this.leaving = false;
    this.refresh();
    const notice = this.core.notice;
    if (this.core.recoveredFromCorruption) this.toast('저장 데이터가 손상되어 직전 백업에서 복구했습니다.', C.dangerHi);
    else if (notice?.kind === 'abandoned') this.toast(`전투 도중 종료되어 패배로 처리했습니다 · 남은 목숨 ${notice.livesLeft}`, C.dangerHi);
    else {
      const ov = this.core.lastOverflow;
      const got = this.core.lastGrant.length;
      const parts: string[] = [];
      if (got) parts.push(`오늘의 무기 ${got}자루 도착`);
      if (ov.count) parts.push(`보관함이 가득 차 ${ov.count}자루는 ${ov.gold}G에 팔았습니다`);
      if ((got || ov.count) && merchantHere(this.core.state)) parts.push(`상인 ${MERCHANT.name} 방문 중`);
      if (parts.length) this.toast(`DAY ${this.core.state.day} · ${parts.join(' · ')}`, ov.count ? C.text : C.goldHi);
    }
    // §8.5 첫 스킬 포인트: a short hint once, after the day's own message.
    // the king's rent this morning, and a 운명 분열 pick left waiting (it survives a reload)
    // the merchant's visit talk (2026-11-27): after the rent notice when there is one
    if (merchantTalkDue(this.core.state) && !this.core.state.pendingSplit) {
      // after the rent notice, the king's talk and the 하사품 pick: wait for the forge to be free again
      const later = () =>
        this.events.once(Phaser.Scenes.Events.RESUME, () =>
          this.time.delayedCall(250, () => (this.scene.isActive('Story') || this.scene.isActive('Perk') || this.core.state.perkOffer ? later() : this.merchantTalk())),
        );
      if (this.core.lastRentNotice || this.core.state.perkOffer) later();
      else this.time.delayedCall(450, () => this.merchantTalk());
    }
    const kingNext = () => {
      if (this.core.lastRentNotice) this.time.delayedCall(400, () => this.announceRent());
      else if (this.core.state.perkOffer) this.time.delayedCall(400, () => this.openPerks()); // a pick left waiting (reload)
    };
    // the gambler collects his loan first, then the king (2026-11-30)
    const loan = this.core.lastLoanNotice;
    this.core.lastLoanNotice = null;
    if (loan?.paid) {
      this.time.delayedCall(400, () => {
        const data: StoryData = { next: 'Forge', lines: gamblerLoanPaidLines(loan.amount), overlay: true, morning: true, onDone: () => { this.refresh(); kingNext(); } };
        this.scene.launch('Story', data);
        this.scene.bringToTop('Story');
        this.scene.pause();
      });
    } else kingNext();
    if (this.core.state.pendingSplit) this.time.delayedCall(300, () => this.showSplitChoice());
    this.core.notice = null;
    this.core.recoveredFromCorruption = false;
    this.core.lastGrant = [];
    this.core.lastOverflow = { count: 0, gold: 0 };

    // DAY 1 guide: the first morning of a run explains the day, step by step as things happen
    this.bubble = new Bubble(this, SMITH_STYLE, 70);
    this.time.delayedCall(900, () => this.coach('coachArrive'));
  }

  // ───────────────────────── DAY 1 guide
  /** Play a guide step once (day 1 only); returns true if it played. */
  private coach(step: CoachStep): boolean {
    const s = this.core.state;
    if (s.day !== 1 || isTutorialDone(s, step)) return false;
    this.core.dispatch({ type: 'COMPLETE_TUTORIAL', id: step });
    void this.sayAll(COACH[step]);
    if (step === 'coachDay') this.tweens.add({ targets: this.sleepBtn, scale: 1.06, duration: 480, yoyo: true, repeat: 7, ease: 'Sine.easeInOut' });
    return true;
  }

  private afterEnhanceLine(outcome: Outcome) {
    if (this.coach('coachEnhance')) return;
    this.say(SMITH_LINES[outcome]);
    // after a few attempts, point at the end of the day
    if (this.core.state.stats.enhanceAttempts >= 4) this.time.delayedCall(2500, () => this.coach('coachDay'));
  }

  /** One line over the smith's head (DAY 1 only unless `always`). */
  private say(lines: readonly string[] | string, always = false) {
    if (!always && this.core.state.day !== 1) return;
    const b = this.bubbleAt;
    void this.bubble.say(typeof lines === 'string' ? lines : pick(lines), b.x, b.y, undefined, b.shift);
  }

  /** Several lines in a row. */
  private async sayAll(lines: readonly string[], delayMs = 0) {
    if (delayMs) await new Promise((r) => this.time.delayedCall(delayMs, r));
    for (const l of lines) {
      // a popup (tutorial, shop, skills) pauses the forge: wait for it instead of dropping the line
      while (this.scene.isPaused()) await new Promise((r) => setTimeout(r, 300));
      if (!this.scene.isActive()) return;
      await this.bubble.say(l, this.bubbleAt.x, this.bubbleAt.y, undefined, this.bubbleAt.shift);
    }
  }

  // ───────────────────────── layout
  /**
   * The king's next visit, big and red on the middle wall over the furnace, where the player always looks
   * (2026-12-02, user: "대장간 안에 세금 디데이 빨간색으로 중앙 벽에 플레이어가 잘 보이게 크게").
   */
  private buildRentWall() {
    // the picture's top-left corner (2026-12-02, user: "디데이를 배경 그림 왼쪽 상단에 표시하는 게 더 깔끔할 거 같아"):
    // on phones only, under the stamina bar; PC keeps it big in the middle of the wall over the furnace (user: "PC 버전은 원래 그대로")
    const at = PORTRAIT ? { x: 26, y: ForgeScene.SB.y + 30 } : { x: 740, y: 178 };
    const box = this.add.container(at.x, at.y).setDepth(3);
    const big = PORTRAIT
      ? label(this, 0, 0, '', 40, 0xff3b30, { display: true, weight: 900, origin: [0, 0] }).setStroke('#1a0604', 9)
      : label(this, 0, 0, '', 40, 0xff3b30, { display: true, weight: 900, origin: [0.5, 0.5] }).setStroke('#1a0604', 9);
    const small = PORTRAIT
      ? label(this, 2, 48, '', 17, 0xffd0c8, { weight: 900, origin: [0, 0] }).setStroke('#1a0604', 5)
      : label(this, 0, 34, '', 15, 0xffd0c8, { weight: 900, origin: [0.5, 0.5] }).setStroke('#1a0604', 5);
    box.add([big, small]);
    this.rentWall = { box, big, small };
  }

  /** The wall's D-day: amount under it; it beats on the last day. */
  private paintRentWall() {
    const w = this.rentWall;
    if (!w) return;
    const st = this.core.state;
    const due = rentDueDay(st);
    const left = due - st.day;
    // shown always (2026-12-02, user: "핸드폰 화면에서 D-day가 안 보여"): the big 다음 날 now sits under it
    const hide = left <= 0;
    w.box.setVisible(!hide);
    if (hide) return;
    w.big.setText(`세금 D-${left}`);
    w.small.setText(st.rentPrepaid ? '선납 완료' : `${rentTotal(st, due).toLocaleString()}G · DAY ${due}`);
    const urgent = left <= 1;
    if (urgent && !w.box.getData('beat')) {
      w.box.setData('beat', true);
      this.tweens.add({ targets: w.box, scale: 1.08, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  private buildBackground() {
    // portrait: the plain forge painting (the rack painting's shelves only fit the landscape layout)
    const bgKey = PORTRAIT
      ? this.textures.exists('art-forge_bg_portrait') ? 'art-forge_bg_portrait' : 'art-forge_bg'
      : this.textures.exists('art-forge_rack_bg') ? 'art-forge_rack_bg' : 'art-forge_bg';
    if (this.textures.exists(bgKey)) {
      // Higgsfield forge interior (with the weapon rack painted on the wall); the furnace glow breathes on top.
      const bg = this.add.image(W / 2, H / 2, bgKey);
      if (PORTRAIT) bg.setScale(Math.max(W / bg.width, H / bg.height) * 1.12).setY(H * 0.42);
      else bg.setDisplaySize(W, H);
      const glowG = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
      const fc = PORTRAIT ? { x: W / 2, y: 470 + EXTRA * 0.5, w: 70, h: 40, w0: 160, h0: 120 } : bgKey === 'art-forge_rack_bg' ? { x: 740, y: 330, w: 60, h: 36, w0: 120, h0: 90 } : { x: W / 2, y: 250, w: 70, h: 40, w0: 160, h0: 120 };
      for (let i = 5; i >= 1; i--) glowG.fillStyle(0xff7a2a, 0.02 * i).fillEllipse(fc.x, fc.y, fc.w0 + i * fc.w, fc.h0 + i * fc.h);
      // drawn once (Phaser re-triangulates a Graphics every frame), then only the picture breathes
      const fw = fc.w0 + 5 * fc.w + 4;
      const fh = fc.h0 + 5 * fc.h + 4;
      const fire = bakeGraphics(glowG, fc.x - fw / 2, fc.y - fh / 2, fw, fh);
      this.tweens.add({ targets: fire, alpha: 0.35, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const shade = this.add.graphics();
      shade.fillStyle(0x000000, 0.28);
      shade.fillRect(0, 0, W, H);
    } else {
      const g = this.add.graphics();
      g.fillGradientStyle(C.bgTop, C.bgTop, C.bgBottom, C.bgBottom, 1);
      g.fillRect(0, 0, W, H);
    }
    if (PORTRAIT) {
      // darker bands behind the rack strip and the controls so text stays readable on the painting
      const band = this.add.graphics();
      // the rack strip and the stamina bar right under it
      band.fillStyle(0x000000, 0.42).fillRect(0, TOP_BAR_H, W, RACK.y + RACK.slotH + 52 - TOP_BAR_H);
      band.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0, 0.85, 0.85).fillRect(0, CARD.y - 40, W, 50);
      band.fillStyle(0x000000, 0.85).fillRect(0, CARD.y + 10, W, H - CARD.y - 10);
      // the control dock (2026-11-30 redesign): the odds sit on a carved wood panel with gold corners; the
      // drawn panel stays as the fallback without the skin art
      const dockTop = PB.oddsY - 30;
      const oddsH = PB.stonesY - (SHORT ? 22 : 34) - dockTop;
      const odds = skinBox(this, 'panel', W / 2, dockTop + oddsH / 2, W - 16, oddsH, 40);
      if (odds) odds.setTint(0x6a4c38);
      else {
        band.fillStyle(0x17110c, 0.96).fillRoundedRect(8, dockTop, W - 16, H - dockTop - 10, { tl: 22, tr: 22, bl: 14, br: 14 });
        band.lineStyle(1.5, 0x6a4a26, 0.9).strokeRoundedRect(8, dockTop, W - 16, H - dockTop - 10, { tl: 22, tr: 22, bl: 14, br: 14 });
        band.lineStyle(1, 0xffd27a, 0.25).lineBetween(40, dockTop + 1, W - 40, dockTop + 1);
      }
      // the weapon's name, level and damage on a matching plaque
      const plaque = skinBox(this, 'panel', CARD.x + CARD.w / 2, CARD.y + CARD.h / 2 - 2, CARD.w + 40, CARD.h + 16, 34);
      plaque?.setTint(0x5a4030).setAlpha(0.94);
    }
    this.add.particles(0, 0, 'ember', {
      x: PORTRAIT ? { min: 80, max: 640 } : { min: 260, max: 1020 },
      y: H + 6,
      lifespan: { min: 3200, max: 6400 },
      speedY: { min: -70, max: -24 },
      speedX: { min: -14, max: 14 },
      scale: { start: 1, end: 0 },
      alpha: { start: 0.85, end: 0 },
      tint: [0xff7a2a, 0xffb347, 0xff4a1a],
      frequency: 140,
      blendMode: 'ADD',
    });
  }

  private buildTopBar() {
    if (PORTRAIT) return this.buildTopBarPortrait();
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.45);
    g.fillRect(0, 0, W, 64);
    g.lineStyle(1, C.edge, 1);
    g.lineBetween(0, 64.5, W, 64.5);
    new Button(this, 90, 32, 150, 42, '🏠 로비', { variant: 'dark', size: 17, onClick: () => this.toLobby() });
    // left to right (2026-11-27, the merchant's button used to cover the day): 로비 · DAY · 스킬 · 랭킹 · 상인 … gold
    this.dayText = label(this, 236, 32, '', 26, C.text, { display: true, weight: 900, origin: [0.5, 0.5] });
    this.livesG = this.add.graphics();
    this.goldText = label(this, W - 24, 26, '', 20, C.goldHi, { weight: 900, origin: [1, 0.5] });
    this.rentText = label(this, W - 24, 50, '', 11, C.mute, { weight: 700, origin: [1, 0.5] });
    this.skillBtn = new Button(this, 412, 32, 170, 42, '강화 스킬', { variant: 'dark', size: 15, sub: 'K', onClick: () => this.openSkills() });
    new Button(this, 572, 32, 120, 40, '🏆 랭킹', { variant: 'gold', size: 16, onClick: () => void openRanking() });
    this.shopBtn = new Button(this, 742, 32, 190, 42, `상인 ${MERCHANT.name}`, { variant: 'gold', size: 15, sub: '오늘 방문 중 · M', onClick: () => this.openShop() });
  }

  /** Back to the lobby (the run is saved after every action, so nothing is lost). */
  private toLobby() {
    this.input.enabled = false;
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Lobby'));
  }

  /** Portrait top bar, two rows: title · DAY · gold, then the menu buttons and the hearts. */
  private buildTopBarPortrait() {
    // big enough to read and hit on a phone (user 2026-11-20): row 1 lobby · DAY · gold and rent, row 2 menu
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.7).fillRect(0, 0, W, TOP_BAR_H);
    g.lineStyle(2, C.edge, 1).lineBetween(0, TOP_BAR_H + 0.5, W, TOP_BAR_H + 0.5);
    // a carved plank under the gold and the tax (2026-11-30 redesign)
    skinBox(this, 'panel', W - 132, 44, 250, 80, 22)?.setTint(0x4e3828);
    new Button(this, 86, 40, 156, 64, '🏠 로비', { variant: 'dark', size: 24, onClick: () => this.toLobby() });
    this.dayText = label(this, 262, 40, '', 32, C.text, { display: true, weight: 900, origin: [0.5, 0.5] });
    this.goldText = label(this, W - 16, 26, '', 32, C.goldHi, { weight: 900, origin: [1, 0.5] }).setStroke('#140a05', 6);
    this.rentText = label(this, W - 16, 62, '', 19, 0xffb08a, { weight: 900, origin: [1, 0.5] }).setStroke('#140a05', 5);
    this.livesG = this.add.graphics();
    // row 2: one grid of equal buttons — 스킬트리 · 랭킹 · ＋ 새 무기, and the merchant on his days. No 다음 날 on
    // phones since 2026-11-30 (user): the day ends when the stamina is gone (the big see-through button)
    const shopHere = merchantHere(this.core.state);
    const cols = shopHere ? 4 : 3;
    const cw = (W - 32 - (cols - 1) * 10) / cols;
    const cx = (i: number) => 16 + cw / 2 + i * (cw + 10);
    this.skillBtn = new Button(this, cx(0), 116, cw, 62, '스킬트리', { variant: 'dark', size: 22, sub: ' ', subSize: 13, onClick: () => this.openSkills() });
    new Button(this, cx(1), 116, cw, 62, '🏆 랭킹', { variant: 'dark', size: 22, onClick: () => void openRanking() });
    this.buyBtn = new Button(this, cx(2), 116, cw, 62, '＋ 새 무기', { variant: 'gold', size: 22, sub: ' ', subSize: 13, onClick: () => this.buyWeapon() });
    this.portraitDayAt = null;
    // the merchant, on visiting days: the fourth cell
    this.shopBtn = new Button(this, cx(3), 116, cw, 62, `상인 ${MERCHANT.name}`, { variant: 'gold', size: 22, sub: '오늘 방문', subSize: 13, onClick: () => this.openShop() });
    this.shopBtn.setVisible(shopHere);
  }

  /** Phones: where 다음 날 sits in the top grid (set by the top bar, used by the action row). */
  private portraitDayAt: { x: number; w: number } | null = null;

  private drawLives(lives: number) {
    const g = this.livesG;
    g.clear();
    // no lives any more (2026-11-20): unpaid rent ends the run
    if (lives >= 0) return;
    for (let i = 0; i < START_LIVES; i++) {
      const x = PORTRAIT ? 538 + i * 17 : 948 + i * 16;
      const y = PORTRAIT ? 80 : 32;
      const alive = i < lives;
      g.fillStyle(alive ? C.danger : 0x2a1d1d, 1);
      g.fillCircle(x - 3, y - 2, 4);
      g.fillCircle(x + 3, y - 2, 4);
      g.fillTriangle(x - 7, y, x + 7, y, x, y + 8);
    }
  }

  /** The weapon rack hangs on the forge wall: no list window, the weapons themselves are the buttons. */
  private buildRack() {
    this.painted = !PORTRAIT && this.textures.exists('art-forge_rack_bg');
    if (!this.painted) {
      // no painted rack yet: a plain timber board stands in for it
      const g = this.add.graphics();
      const w = RACK.cols * RACK.slotW + (RACK.cols - 1) * RACK.gapX + 20;
      const h = (INVENTORY_CAP / RACK.cols) * (RACK.slotH + RACK.gapY) - RACK.gapY + 44;
      g.fillStyle(0x1a110b, 0.82);
      g.fillRoundedRect(RACK.x - 10, RACK.y - 34, w, h, 10);
    }
    // the rack belongs to the painting: only a small carved-sign style caption, no window
    const t = rackSlot(0);
    const titleY = t.y - t.h / 2 - (PORTRAIT ? 26 : 22);
    this.rackTitle = label(this, t.x - t.w / 2, titleY, '', PORTRAIT ? 17 : 15, C.goldHi, { weight: 900, origin: [0, 0.5] });
    this.rackTitle.setStroke('#140a05', 6);
    // buy a fresh weapon to enhance (price doubles with every purchase), at the end of the title row
    const end = rackSlot(1);
    const bw = 190;
    // phones: the buy button lives in the top grid (2026-11-30)
    if (!PORTRAIT) this.buyBtn = new Button(this, end.x + end.w / 2 - bw / 2, titleY, bw, 34, '＋ 무기 구매', { variant: 'gold', size: 13, onClick: () => this.buyWeapon() });
    this.rack = this.add.container(0, 0);
    if (this.painted) {
      // a dark timber plaque hides the two lower painted shelves (the rack has 4 slots now) and carries the readout
      const g = this.add.graphics();
      const px = 90;
      const py = 298;
      const pw = 418;
      const ph = 186;
      g.fillStyle(0x000000, 0.35).fillRoundedRect(px + 4, py + 6, pw, ph, 14);
      g.fillGradientStyle(0x2a1a10, 0x2a1a10, 0x170e08, 0x170e08, 1).fillRoundedRect(px, py, pw, ph, 14);
      g.lineStyle(3, 0x6a4526, 1).strokeRoundedRect(px, py, pw, ph, 14);
      g.lineStyle(1, 0xe9b65c, 0.25).strokeRoundedRect(px + 6, py + 6, pw - 12, ph - 12, 10);
      for (const [rx, ry] of [[px + 14, py + 14], [px + pw - 14, py + 14], [px + 14, py + ph - 14], [px + pw - 14, py + ph - 14]]) g.fillStyle(0x8a6a3a, 1).fillCircle(rx, ry, 4);
    } else {
      // soft shadow behind the selected-weapon readout instead of a panel
      const shade = this.add.graphics();
      for (let i = 0; i < 8; i++) {
        shade.fillStyle(0x000000, 0.07);
        shade.fillRoundedRect(CARD.x - 10 + i * 6, CARD.y + 8 + i * 4, CARD.w + 20 - i * 12, CARD.h - 16 - i * 8, 30);
      }
      bakeGraphics(shade, CARD.x - 12, CARD.y + 6, CARD.w + 24, CARD.h);
    }
  }

  private stageKey(): string | null {
    // the chosen character's own strike sheet (2026-11-30)
    const hs = heroOf(this.core.state).suffix;
    if (hs && this.textures.exists(`anim-forge_strike_side${hs}`)) return `anim-forge_strike_side${hs}`;
    if (this.textures.exists('anim-forge_strike_side')) return 'anim-forge_strike_side';
    if (this.textures.exists('anim-forge_strike')) return 'anim-forge_strike';
    if (this.textures.exists('art-smith_anvil')) return 'art-smith_anvil';
    return null;
  }

  private buildAnvil() {
    const key = this.stageKey();
    if (key) {
      this.buildStage(key);
      this.buildAnvilTexts();
      return;
    }
    const g = this.add.graphics();
    const cx = ANVIL_X;
    // shadow under anvil and smith
    if (this.textures.exists('art-anvil')) {
      g.fillStyle(0x000000, 0.4);
      g.fillEllipse(SMITH.x + 10, SMITH.y - 4, 200, 26);
      g.fillEllipse(cx, 706, 330, 34);
      this.add.image(cx, 714, 'art-anvil').setOrigin(0.5, 1).setScale(0.7);
      this.weaponView = new WeaponView(this, cx - 8, 454, 360);
      this.buildSmith();
      this.buildAnvilTexts();
      return;
    }
    // base, waist, body
    g.fillStyle(0x1b1b20, 1);
    g.fillRoundedRect(cx - 150, 590, 300, 44, 8);
    g.fillStyle(0x24242b, 1);
    g.fillRoundedRect(cx - 80, 520, 160, 76, 6);
    g.fillStyle(0x2c2c34, 1);
    g.beginPath();
    g.moveTo(cx - 200, 448);
    g.lineTo(cx + 170, 448);
    g.lineTo(cx + 150, 494);
    g.lineTo(cx + 92, 522);
    g.lineTo(cx - 92, 522);
    g.lineTo(cx - 150, 494);
    g.closePath();
    g.fillPath();
    // horn
    g.beginPath();
    g.moveTo(cx - 200, 448);
    g.lineTo(cx - 290, 456);
    g.lineTo(cx - 200, 478);
    g.closePath();
    g.fillPath();
    // working face highlight and hot spot
    g.fillStyle(0x4b4b57, 1);
    g.fillRect(cx - 200, 446, 370, 6);
    g.fillStyle(C.ember, 0.18);
    g.fillEllipse(cx + 40, 452, 220, 16);

    this.weaponView = new WeaponView(this, cx, 426, 440);

    // hammer pivots at the end of its handle (bottom right); angle 0 = striking the weapon
    this.hammer = this.add.container(906, 524);
    const hg = this.add.graphics();
    const hx = -214;
    const hy = -92;
    hg.lineStyle(13, 0x5a3a22, 1);
    hg.lineBetween(0, 0, hx, hy);
    hg.lineStyle(4, 0x7a5333, 1);
    hg.lineBetween(-4, -6, hx - 4, hy - 6);
    const a = Math.atan2(hy, hx);
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const px = -uy;
    const py = ux;
    const half = 50;
    const thick = 24;
    const corner = (s: number, t: number): [number, number] => [hx + px * s + ux * t, hy + py * s + uy * t];
    const pts = [corner(-half, -thick), corner(half, -thick), corner(half, thick), corner(-half, thick)];
    hg.fillStyle(0x3a3a44, 1);
    hg.fillPoints(pts.map(([x, y]) => new Phaser.Math.Vector2(x, y)), true);
    hg.fillStyle(0x6a6a78, 1);
    hg.fillPoints([corner(-half, -thick), corner(half, -thick), corner(half, -thick + 7), corner(-half, -thick + 7)].map(([x, y]) => new Phaser.Math.Vector2(x, y)), true);
    this.hammer.add(hg);
    this.hammer.setAngle(HAMMER_IDLE);
    this.swing = {
      raise: () => new Promise((r) => this.tweens.add({ targets: this.hammer, angle: 58, duration: 160, ease: 'Cubic.easeOut', onComplete: () => r() })),
      strike: () => new Promise((r) => this.tweens.add({ targets: this.hammer, angle: 0, duration: 95, ease: 'Cubic.easeIn', onComplete: () => r() })),
      recover: () => this.tweens.add({ targets: this.hammer, angle: HAMMER_IDLE, duration: 340, ease: 'Back.easeOut' }),
    };
    this.buildAnvilTexts();
  }

  /**
   * Front view: the blacksmith stands behind the anvil, so the weapon lies in front of him.
   * With the Higgsfield strike sheet the hammer is a real animation (lift = the strike played backwards);
   * with only the still image the pose squashes and stretches.
   */
  private buildStage(key: string) {
    const isAnim = key.startsWith('anim-');
    const shadow = this.add.graphics();
    shadow.fillStyle(0x000000, 0.45);
    shadow.fillEllipse(STAGE.x, STAGE.bottom - 6, 300, 36);
    const s = isAnim ? this.add.sprite(STAGE.x, STAGE.bottom, key) : this.add.image(STAGE.x, STAGE.bottom, key);
    s.setOrigin(0.5, 1);
    // Real frame count from the sheet manifest: the grid has empty trailing cells (14 frames in 4×4),
    // and playing those made the blacksmith vanish at the end of the strike.
    const manifest = (this.cache.json.get('anim-manifest') as { key: string; frames: number }[] | undefined) ?? [];
    // idle: hammer raised and ready (frame 0), so the weapon on the anvil is fully visible
    if (isAnim) (s as Phaser.GameObjects.Sprite).setFrame(0);
    const box = (manifest.find((m) => `anim-${m.key}` === key) as { box?: { x0: number; y0: number; x1: number; y1: number; vw: number; vh: number } } | undefined)?.box;
    /** A point of the video as a share of the sheet cell. */
    const inCell = (vx: number, vy: number) =>
      box ? { fx: (vx * box.vw - box.x0) / (box.x1 - box.x0 + 1), fy: (vy * box.vh - box.y0) / (box.y1 - box.y0 + 1) } : null;
    const k = box
      ? ((STAGE.height * SMITH_VIDEO.frame0Screen) / (SMITH_VIDEO.frame0H * box.vh)) * ((box.y1 - box.y0 + 1) / s.height)
      : (STAGE.height / s.height) * (STAGE_ZOOM[key] ?? 1);
    s.setScale(k);
    const f = inCell(SMITH_VIDEO.faceX, SMITH_VIDEO.faceY) ?? ANVIL_FACE[key] ?? { fx: 0.6, fy: 0.58 };
    this.face = { x: STAGE.x + (f.fx - 0.5) * s.width * k, y: STAGE.bottom - (1 - f.fy) * s.height * k };
    const head = inCell(SMITH_VIDEO.headX, SMITH_VIDEO.headY) ?? SMITH_HEAD[key];
    if (head) this.bubbleAt = { x: STAGE.x + (head.fx - 0.5) * s.width * k, y: STAGE.bottom - (1 - head.fy) * s.height * k - 6, shift: BUBBLE_SHIFT };
    // the weapon lies on the anvil, in front of the smith
    // sized so a +50 blade (1.7×) still fits: across the 720-wide portrait screen, and short of the
    // landscape odds panel
    // bigger since 2026-11-30 (user: "모루 위 칼이 너무 작아, 핸드폰은 더"): phones 215 → 300; landscape keeps 260
    // so a +50 (×2.0) still stops short of the odds panel, and grows at the low end through WEAPON_SIZE.min
    this.weaponView = new WeaponView(this, this.face.x - 6, this.face.y - 4, PORTRAIT ? 300 : 260);
    // above the stage and the enhancement paintings (depth 16–17), so nothing covers the weapon
    this.weaponView.setDepth(18);
    const breathe = this.tweens.add({ targets: s, scaleY: k * 1.008, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    if (isAnim) {
      const sp = s as Phaser.GameObjects.Sprite;
      const cellW = sp.width;
      const cellH = sp.height;
      // Strike variants (2026-11-30: "랜덤으로"): every sheet of the smith box group that is loaded. They share
      // one crop box (tools/art/process-anims.ts), so the anvil sits on the same spot in each.
      // the character's sheets carry her suffix ('' for 루비)
      const hs = /_(sera|mio|rei)$/.exec(key)?.[0] ?? '';
      const variants = STRIKE_VARIANTS.map((v) => `anim-${v}${hs}`).filter((v) => v === key || (this.textures.exists(v) && this.textures.get(v).get(0).width === cellW));
      const info = (v: string) => manifest.find((m) => `anim-${m.key}` === v) as { frames: number; slamAt?: number } | undefined;
      for (const v of variants) {
        const n = info(v)?.frames ?? this.textures.get(v).frameTotal - 1;
        const slam = Math.max(1, Math.min(n - 2, Math.round(n * (info(v)?.slamAt ?? 9 / 14))));
        const mk = (name: string, from: number, to: number) => {
          if (!this.anims.exists(name)) this.anims.create({ key: name, frames: this.anims.generateFrameNumbers(v, { start: from, end: to }), frameRate: 30 });
        };
        mk(`windup-${v}`, 0, slam - 1);
        mk(`slam-${v}`, slam, n - 1);
        // back to the ready pose: the clip backwards (it used to snap to frame 0)
        mk(`lift-${v}`, n - 1, 0);
      }
      let cur = key;
      const play = (name: string, ms: number) =>
        new Promise<void>((resolve) => {
          sp.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => resolve());
          const n = this.anims.get(name).frames.length;
          sp.play({ key: name, frameRate: Math.max(8, (n * 1000) / ms) });
        });

      // ── resting (no strike for a while) and exhausted (no stamina): the smith steps away from the anvil
      const ANVIL_FROM = inCell(SMITH_VIDEO.anvilX0, 0)?.fx ?? 0.585; // the anvil's left edge in the sheet cell (frame 0 has nothing else right of it)
      const tex = this.textures.get(key);
      if (!tex.has('anvil-only')) tex.add('anvil-only', 0, Math.round(cellW * ANVIL_FROM), 0, cellW - Math.round(cellW * ANVIL_FROM), cellH);
      const anvilOnly = this.add.image(STAGE.x + (ANVIL_FROM - 0.5) * cellW * k, STAGE.bottom, key, 'anvil-only').setOrigin(0, 1).setScale(k).setVisible(false);
      // The anvil-only picture was made after the weapon, so it drew OVER it while the smith rested or lay
      // exhausted: the blade hid behind the anvil (user 2026-11-30). It goes right under the weapon instead.
      anvilOnly.setDepth(sp.depth);
      this.children.moveBelow(anvilOnly as never, this.weaponView as never);
      const pose = (art: string, h: number) => {
        if (!this.textures.exists(art)) return null;
        const img = this.add.image(STAGE.x + ((inCell(SMITH_VIDEO.smithX, 0)?.fx ?? 0.33) - 0.5) * cellW * k, STAGE.bottom, art).setOrigin(0.5, 1).setVisible(false);
        img.setScale((cellH * k * h) / img.height);
        return img;
      };
      const restImg = pose('art-smith_rest', 0.74);
      const tiredImg = pose('art-smith_tired', 0.66);
      let mode: 'work' | 'rest' | 'tired' = 'work';
      let lastWork = this.time.now;
      let idleTween: Phaser.Tweens.Tween | null = null;
      // The poses as clips of the same video crop as the strikes (2026-11-30): the smith lowers his hammer and
      // leans on it, or drops it and slumps down; then the last frames breathe back and forth. Same size,
      // colour and anvil as the strikes. The painted stills stay as the fallback.
      // The tired clip's first frames raise the hammer overhead and leap (user 2026-11-30: "강화하려 하고
      // 부자연스러워"): it starts at the slump instead, cross-faded from whatever pose he is in.
      // (the girl's tired clip: frame 9 is where she starts to put the hammer down)
      // rest from frame 7: before it the redone clip swings the hammer toward the anvil (user: "쉴때 부자연스러워")
      const CLIP_FROM = HERO_CLIP_FROM[hs] ?? HERO_CLIP_FROM[''];
      const clip = (m: 'rest' | 'tired') => {
        const k2 = `anim-forge_${m}${hs}`;
        if (!this.textures.exists(k2) || this.textures.get(k2).get(0).width !== cellW) return null;
        const n = info(k2)?.frames ?? this.textures.get(k2).frameTotal - 1;
        const from = Math.min(CLIP_FROM[m], n - 1);
        if (!this.anims.exists(`enter-${k2}`)) {
          this.anims.create({ key: `enter-${k2}`, frames: this.anims.generateFrameNumbers(k2, { start: from, end: n - 1 }), frameRate: m === 'tired' ? 12 : 20 });
          this.anims.create({ key: `idle-${k2}`, frames: this.anims.generateFrameNumbers(k2, { start: Math.max(from, n - 6), end: n - 1 }), frameRate: 6, yoyo: true, repeat: -1 });
          this.anims.create({ key: `leave-${k2}`, frames: this.anims.generateFrameNumbers(k2, { start: n - 1, end: from }), frameRate: 60 });
        }
        return k2;
      };
      /** A fading copy of the current frame over the sprite, so a pose change blends instead of popping. */
      const crossFade = (ms: number) => {
        const gh = this.add.image(sp.x, sp.y, sp.texture.key, sp.frame.name).setOrigin(sp.originX, sp.originY).setScale(sp.scaleX, sp.scaleY).setDepth(sp.depth + 0.01);
        this.tweens.add({ targets: gh, alpha: 0, duration: ms, ease: 'Sine.easeIn', onComplete: () => gh.destroy() });
      };
      const clips = { rest: clip('rest'), tired: clip('tired') };
      // Now and then she blinks while she waits at the anvil, hammer up (user 2026-11-30: "가끔 눈 깜빡이는 것도").
      // The blink sheet starts and ends on the strike's first frame (same key frame and crop box).
      const bk = `anim-forge_blink${hs}`;
      if (this.textures.exists(bk) && this.textures.get(bk).get(0).width === cellW) {
        const bn = info(bk)?.frames ?? this.textures.get(bk).frameTotal - 1;
        const blinkKey = `blink-${bk}`;
        if (!this.anims.exists(blinkKey)) this.anims.create({ key: blinkKey, frames: this.anims.generateFrameNumbers(bk, { start: 0, end: bn - 1 }), frameRate: 24 });
        const blinkSoon = () =>
          this.time.delayedCall(Phaser.Math.Between(2800, 6500), () => {
            const ready = mode === 'work' && !this.animating && !lifting && !sp.anims.isPlaying && sp.texture.key === key && Number(sp.frame.name) === 0;
            if (ready) {
              sp.play(blinkKey);
              sp.once(Phaser.Animations.Events.ANIMATION_COMPLETE, (a: Phaser.Animations.Animation) => {
                if (a.key === blinkKey && mode === 'work' && !sp.anims.isPlaying) sp.setTexture(key, 0);
              });
            }
            blinkSoon();
          });
        blinkSoon();
      }
      /** Getting up from a pose before the strike: the clip backwards, quickly. */
      const standUp = (): Promise<void> => {
        if (mode === 'work' || !clips[mode]) return Promise.resolve();
        const from = mode;
        mode = 'work';
        return new Promise((resolve) => {
          sp.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
            // the clip no longer runs back to the strike pose: blend the last of it into the wind-up
            crossFade(180);
            resolve();
          });
          sp.play(`leave-${clips[from]}`);
        });
      };
      const setMode = (m: 'work' | 'rest' | 'tired') => {
        if (m === mode) return;
        const c = m === 'work' ? null : clips[m];
        if (c || (m === 'work' && clips[mode as 'rest' | 'tired'])) {
          mode = m;
          if (!c) {
            sp.stop();
            sp.setTexture(key, 0).setScale(k);
            breathe.resume();
            return;
          }
          breathe.pause();
          crossFade(m === 'tired' ? 420 : 360);
          sp.setScale(k);
          sp.play(`enter-${c}`);
          sp.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => mode === m && sp.play(`idle-${c}`));
          return;
        }
        mode = m;
        idleTween?.stop();
        idleTween = null;
        for (const o of [restImg, tiredImg]) o?.setVisible(false).setAngle(0);
        const img = m === 'rest' ? restImg : m === 'tired' ? tiredImg : null;
        sp.setVisible(!img);
        anvilOnly.setVisible(!!img);
        if (!img) return;
        const base = img.scaleY;
        img.setVisible(true).setAlpha(0);
        this.tweens.add({ targets: img, alpha: 1, duration: 260 });
        idleTween =
          m === 'rest'
            ? this.tweens.add({ targets: img, scaleY: base * 1.015, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', onStop: () => img.setScale(img.scaleX, base) })
            : this.tweens.add({ targets: img, angle: { from: -2.5, to: 2.5 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      };
      // check twice a second: worn out → exhausted; 7 s without a strike → a seat and a mug
      this.time.addEvent({
        delay: 500,
        loop: true,
        callback: () => {
          // also wait while the hammer is still on the anvil or lifting back: a pose change there used to
          // be undone by the lift (the smith rose as if to strike again)
          if (this.animating || lifting) return;
          const empty = this.core.state.phase === 'day' && this.staminaNow() <= 0;
          if (empty) setMode('tired');
          else if (mode === 'tired') setMode('work');
          // before the day's first strike he sits with his mug ("강화 시작 전 쉬고 있는 대장장이"); later, after 7 s idle
          else if (mode === 'work' && !sp.anims.isPlaying && (!staminaStarted(this.core.state) || this.time.now - lastWork > 7000)) setMode('rest');
        },
      });

      let back: Phaser.Time.TimerEvent | null = null;
      let liftDone: (() => void) | null = null;
      let lifting = false;
      this.swing = {
        raise: async (great?: boolean) => {
          lastWork = this.time.now;
          await standUp();
          setMode('work');
          breathe.pause();
          back?.remove();
          // a strike during the lift back: drop the lift's ending so it cannot fire after this wind-up
          if (liftDone) sp.off(Phaser.Animations.Events.ANIMATION_COMPLETE, liftDone);
          liftDone = null;
          lifting = false;
          // the jump-slam only for a great success (user 2026-11-30), the plain strike for everything else
          const jump = variants.find((v) => v.includes('_jump'));
          cur = great && jump ? jump : key;
          sp.setTexture(cur, 0).setScale(k);
          // the showy variants take a little longer to wind up
          return play(`windup-${cur}`, WINDUP_MS[cur.replace('anim-', '').replace(hs, '')] ?? 380);
        },
        strike: () => play(`slam-${cur}`, 110),
        recover: () => {
          lastWork = this.time.now;
          lifting = true;
          // hold the blow on the anvil for a beat, then lift back to the ready pose
          back = this.time.delayedCall(650, () => {
            // that blow used the last of the stamina: no lift back to the ready pose (it read as another
            // strike coming), he slumps straight from the hammer on the anvil (user 2026-11-30)
            if (this.core.state.phase === 'day' && this.staminaNow() <= 0) {
              lifting = false;
              setMode('tired');
              return;
            }
            liftDone = () => {
              liftDone = null;
              lifting = false;
              sp.setTexture(key, 0).setScale(k * 1.02, k * 0.97);
              this.tweens.add({ targets: sp, scaleX: k, scaleY: k, duration: 220, ease: 'Back.easeOut', onComplete: () => breathe.resume() });
            };
            sp.once(Phaser.Animations.Events.ANIMATION_COMPLETE, liftDone);
            // every variant ends with the hammer on the anvil: lift back with the plain swing reversed
            // (a reversed twirl or jump looks wrong)
            const n = this.anims.get(`lift-${key}`).frames.length;
            sp.play({ key: `lift-${key}`, frameRate: Math.max(12, (n * 1000) / 320) });
          });
        },
      };
      return;
    }
    this.swing = {
      raise: () => {
        breathe.pause();
        return new Promise((r) => this.tweens.add({ targets: s, y: STAGE.bottom - 12, scaleY: k * 1.03, scaleX: k * 0.98, duration: 160, ease: 'Cubic.easeOut', onComplete: () => r() }));
      },
      strike: () => new Promise((r) => this.tweens.add({ targets: s, y: STAGE.bottom + 4, scaleY: k * 0.95, scaleX: k * 1.03, duration: 80, ease: 'Cubic.easeIn', onComplete: () => r() })),
      recover: () => this.tweens.add({ targets: s, y: STAGE.bottom, scaleX: k, scaleY: k, duration: 360, ease: 'Back.easeOut', onComplete: () => breathe.resume() }),
    };
  }

  /** The blacksmith himself swings the hammer: two Higgsfield poses swapped on the beat. */
  private buildSmith() {
    const hasStrike = this.textures.exists('art-smith_strike');
    const strikeKey = hasStrike ? 'art-smith_strike' : 'art-smith_raise';
    const strikeOx = hasStrike ? SMITH.strikeOriginX : 0.5;
    const s = this.add.image(SMITH.x, SMITH.y, strikeKey).setOrigin(strikeOx, 1).setScale(SMITH.scale);
    const breathe = this.tweens.add({ targets: s, scaleY: SMITH.scale * 1.012, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.swing = {
      raise: () => {
        breathe.pause();
        s.setTexture('art-smith_raise').setOrigin(0.5, 1).setScale(SMITH.scale);
        return new Promise((r) =>
          this.tweens.add({ targets: s, y: SMITH.y - 10, scaleX: SMITH.scale * 0.97, scaleY: SMITH.scale * 1.03, duration: 160, ease: 'Cubic.easeOut', onComplete: () => r() }),
        );
      },
      strike: () => {
        s.setTexture(strikeKey).setOrigin(strikeOx, 1);
        return new Promise((r) =>
          this.tweens.add({ targets: s, y: SMITH.y + 4, x: SMITH.x - 14, scaleX: SMITH.scale * 1.04, scaleY: SMITH.scale * 0.96, duration: 80, ease: 'Cubic.easeIn', onComplete: () => r() }),
        );
      },
      recover: () =>
        this.tweens.add({
          targets: s,
          x: SMITH.x,
          y: SMITH.y,
          scaleX: SMITH.scale,
          scaleY: SMITH.scale,
          duration: 380,
          ease: 'Back.easeOut',
          onComplete: () => breathe.resume(),
        }),
    };
  }

  private buildAnvilTexts() {
    // With the staged smith the readout lives in the card under the rack; otherwise above the anvil.
    const staged = this.stageKey() !== null;
    const cx = staged ? CARD.x + CARD.w / 2 : 640;
    const y0 = staged ? CARD.y + (SHORT ? 18 : 26) : 104;
    const gap = PORTRAIT
      ? SHORT ? { lv: 44, next: 86, dmg: 112, undo: 44 } : { lv: 54, next: 100, dmg: 134, undo: 54 }
      : staged
        ? { lv: 50, next: 98, dmg: 130, undo: 176 }
        : { lv: 64, next: 118, dmg: 152, undo: 196 };
    this.nameText = label(this, cx, y0, '', PORTRAIT ? 27 : 22, C.text, { weight: 900, origin: [0.5, 0.5] });
    this.nameText.setStroke('#140a05', 6);
    this.levelText = new LevelBadge(this, cx, y0 + gap.lv, 0, PORTRAIT ? (SHORT ? 40 : 50) : staged ? 46 : 54);
    this.nextText = label(this, cx, y0 + gap.next, '', PORTRAIT ? 17 : 14, C.text, { weight: 700, origin: [0.5, 0.5] });
    this.nextText.setStroke('#140a05', 5);
    // How hard this weapon hits: the direct, readable payoff of every enhancement.
    this.damageText = this.add
      .text(cx, y0 + gap.dmg, '', { fontFamily: DISPLAY, fontSize: PORTRAIT ? (SHORT ? '28px' : '32px') : '26px', fontStyle: '900', color: '#ffe9a8', stroke: '#140a05', strokeThickness: 7, resolution: 2 })
      .setOrigin(0.5);
    this.starterHammer = this.add.image(staged ? this.face.x : ANVIL_X, staged ? this.face.y - 10 : 410, 'weapon-hammer').setScale(PORTRAIT ? 0.46 : staged ? 0.62 : 0.9).setVisible(false);
    this.emptyText = label(this, cx, y0 + gap.dmg, '', 14, C.text, { weight: 700, align: 'center', origin: [0.5, 0.5], wrap: CARD.w - 30, lineSpacing: 6 });
    // portrait: beside the level badge, since the rows below belong to the odds and buttons
    this.undoBtn = PORTRAIT
      ? new Button(this, W - 130, y0 + gap.undo, 220, 36, '시간 역행석 사용', { variant: 'ghost', size: 13, sub: '', onClick: () => this.undo() })
      : new Button(this, cx, y0 + gap.undo, 250, 36, '시간 역행석 사용', { variant: 'ghost', size: 15, sub: '', onClick: () => this.undo() });
    // 불사조의 모루 guards the weapon the player picks (QA 2026-11-27)
    this.phoenixBtn = PORTRAIT
      ? new Button(this, 130, y0 + gap.undo, 220, 36, '', { variant: 'ghost', size: 13, onClick: () => this.togglePhoenix() })
      : new Button(this, cx, y0 + gap.undo + 40, 250, 32, '', { variant: 'ghost', size: 14, onClick: () => this.togglePhoenix() });
  }

  /** Portrait: odds as one row of five columns, then stones, the big enhance button and the action row. */
  private buildOddsPortrait() {
    const colW = (W - 40) / OUTCOMES.length;
    label(this, 20, PB.oddsY - 4, '강화 확률', 18, C.gold, { weight: 900, origin: [0, 0.5] });
    // appearance stage: not shown on phones (it crowded the damage line); kept as a hidden text object
    this.stageText = label(this, W / 2 + 40, PB.oddsY - 4, '', 13, C.mute, { weight: 700, origin: [0.5, 0.5] }).setVisible(false);
    new Button(this, W - 40, PB.oddsY - 4, 44, 32, '?', { variant: 'ghost', onClick: () => this.openModal({ kind: 'tutorial', replay: true }) });
    this.oddsBars = new BakedLayer(this, 0, PB.oddsY + OD.bar - 2, W, 14);
    OUTCOMES.forEach((o, i) => {
      const cx = 20 + colW * i + colW / 2;
      const dot = this.add.graphics();
      dot.fillStyle(OUTCOME_INFO[o].color, 1).fillCircle(cx - 36, PB.oddsY + OD.name, 8);
      const nameT = label(this, cx - 25, PB.oddsY + OD.name, OUTCOME_INFO[o].name, OD.nameSize, o === 'destroy' ? C.dangerHi : C.text, { weight: 900, origin: [0, 0.5] });
      // the column's room (English names are wider than the Korean ones)
      const room = colW / 2 + 25 - 6;
      if (nameT.width > room) nameT.setScale(room / nameT.width);
      this.oddsTexts[o] = label(this, cx, PB.oddsY + OD.pct, '', OD.pctSize, o === 'destroy' ? C.dangerHi : C.text, { weight: 900, origin: [0.5, 0.5] });
    });
    this.statsText = label(this, W / 2, PB.oddsY + OD.stats, '', 13, C.dim, { origin: [0.5, 0.5], wrap: W - 40, align: 'center' });
    this.stoneTitle = label(this, 20, PB.stonesY, '사용', 13, C.mute, { weight: 700, origin: [0, 0.5] });
    ENHANCE_ITEMS.forEach((item, i) => {
      const chip = new StoneChip(this, 64 + i * 100, PB.stonesY - 16, 94, 32, item, () => this.toggleStone(item));
      this.stoneChips.push(chip);
    });
    // the time stone in the third place (where the old 장인석 was; 2026-12-02, user: "시간 역행석 샀는데 사용을 못 해")
    this.stoneChips.push(new StoneChip(this, 64 + ENHANCE_ITEMS.length * 100, PB.stonesY - 16, 94, 32, 'timeStone', () => this.useTimeStone()));
    // sub: ' ' so the sub line exists (cost, price, weapon) and can be filled in by renderOdds
    // the action row (2026-11-27): 판매 · [ 강화 ] — the big button on the right, under the thumb;
    // no 장착 (the best weapon always goes into a fight)
    const wide = W - 32 - ACT.side - ACT.gap;
    this.sellBtn = new Button(this, 16 + ACT.side / 2, PB.enhanceY, ACT.side, ACT.h, '판매', { variant: 'dark', size: 32, sub: ' ', subSize: 25, onClick: () => this.trySell() });
    this.enhanceBtn = new Button(this, W - 16 - wide / 2, PB.enhanceY, wide, ACT.h, '강화', { variant: 'gold', size: 54, sub: ' ', subSize: 27, onClick: () => this.clickEnhance() });
    // 다음 날: small, up in the top bar between DAY and the gold, far from the 강화 thumb (2026-11-30)
    // kept (code refers to it) but never shown on phones since 2026-11-30
    this.sleepBtn = new Button(this, this.portraitDayAt?.x ?? 620, 116, this.portraitDayAt?.w ?? 164, 62, '다음 날 ▶', { variant: 'dark', size: 22, onClick: () => this.openEvening() });
    this.sleepBtn.setVisible(false);
    this.splitBtn = new Button(this, W - 16 - 80 - 168, PB.stonesY, 160, 36, '운명 분열', { variant: 'ghost', size: 14, onClick: () => this.toggleSplit() });
    this.godBtn = new Button(this, W - 16 - 80, PB.stonesY, 160, 36, '신의 망치', { variant: 'ghost', size: 14, onClick: () => this.toggleGodHammer() });
  }

  private buildOdds() {
    if (PORTRAIT) return this.buildOddsPortrait();
    const g = this.add.graphics();
    panel(g, RIGHT.x, RIGHT.y, RIGHT.w, RIGHT.h);
    label(this, RIGHT.x + 20, RIGHT.y + 18, '강화 확률', 16, C.gold, { weight: 900 });
    new Button(this, RIGHT.x + RIGHT.w - 34, RIGHT.y + 28, 40, 30, '?', {
      variant: 'ghost',
      onClick: () => this.openModal({ kind: 'tutorial', replay: true }),
    });
    this.oddsBars = new BakedLayer(this, RIGHT.x, RIGHT.y, RIGHT.w, 62 + OUTCOMES.length * ODDS_ROW + 40);
    OUTCOMES.forEach((o, i) => {
      const y = RIGHT.y + 62 + i * ODDS_ROW;
      const dot = this.add.graphics();
      dot.fillStyle(OUTCOME_INFO[o].color, 1);
      dot.fillCircle(RIGHT.x + 28, y + 9, 6);
      const nameT = label(this, RIGHT.x + 42, y, OUTCOME_INFO[o].name, 16, o === 'destroy' ? C.dangerHi : C.text, { weight: 700 });
      const delta = o === 'great' ? '+2' : o === 'success' ? '+1' : o === 'keep' ? '±0' : o === 'down' ? '−1' : '영구 소멸';
      // after the name (English names are wider than the Korean ones)
      const d = label(this, Math.max(RIGHT.x + 100, nameT.x + nameT.width + 8), y + 2, delta, 13, o === 'destroy' ? C.danger : C.dim, { weight: 700 });
      if (o === 'down') this.downDelta = d;
      this.oddsTexts[o] = label(this, RIGHT.x + RIGHT.w - 20, y, '', 18, o === 'destroy' ? C.dangerHi : C.text, { weight: 900, origin: [1, 0] });
    });
    // QA 2026-11-20: the skill status used to run under the 운명 분열 button. Now each has its own line:
    // warning → stage → skill status (wraps to two lines) → 운명 분열 → stones → enhance.
    const warnY = RIGHT.y + 62 + OUTCOMES.length * ODDS_ROW + 2;
    label(this, RIGHT.x + 20, warnY, '파괴된 무기는 영구히 사라집니다', 13, C.danger, { weight: 700 });
    this.stageText = label(this, RIGHT.x + 20, warnY + 20, '', 12, C.mute, { weight: 700 });
    this.statsText = label(this, RIGHT.x + 20, warnY + 38, '', 12, C.dim, { wrap: RIGHT.w - 40, lineSpacing: 2 });
    if (ENHANCE_TABLE_STATUS !== 'confirmed') label(this, RIGHT.x + RIGHT.w - 20, warnY + 20, '확률표 임시안', 12, C.dim, { origin: [1, 0] });
    // 운명 분열 and 신의 망치 share the row (each shows once it exists)
    const half = (RIGHT.w - 48) / 2;
    this.splitBtn = new Button(this, RIGHT.x + 20 + half / 2, warnY + 88, half, 28, '운명 분열', { variant: 'ghost', size: 13, onClick: () => this.toggleSplit() });
    this.godBtn = new Button(this, RIGHT.x + RIGHT.w - 20 - half / 2, warnY + 88, half, 28, '신의 망치', { variant: 'ghost', size: 13, onClick: () => this.toggleGodHammer() });
    // Stones switched on for the next attempt (§15). Hidden until the player owns any.
    this.stoneTitle = label(this, RIGHT.x + 20, warnY + 106, '다음 강화에 사용', 12, C.mute, { weight: 700 });
    ENHANCE_ITEMS.forEach((item, i) => {
      const chip = new StoneChip(this, RIGHT.x + 20 + i * 94, warnY + 122, 88, 34, item, () => this.toggleStone(item));
      this.stoneChips.push(chip);
    });
    this.stoneChips.push(new StoneChip(this, RIGHT.x + 20 + ENHANCE_ITEMS.length * 94, warnY + 122, 88, 34, 'timeStone', () => this.useTimeStone()));

    this.enhanceBtn = new Button(this, RIGHT.x + RIGHT.w / 2, RIGHT.y + 444, 276, 72, '강화', {
      variant: 'gold',
      size: 28,
      sub: '무료',
      subSize: 18,
      onClick: () => this.clickEnhance(),
    });
    this.sellBtn = new Button(this, RIGHT.x + RIGHT.w / 2, RIGHT.y + 522, 276, 50, '판매', { variant: 'dark', size: 20, sub: ' ', subSize: 17, onClick: () => this.trySell() });
    // "다음 날" ends the day; the evening screen then offers the night gamble or paying rent early
    this.sleepBtn = new Button(this, RIGHT.x + RIGHT.w / 2, RIGHT.y + 580, 276, 52, '다음 날 ▶', { variant: 'gold', size: 24, onClick: () => this.openEvening() });
  }

  // ───────────────────────── stamina (2026-11-26): drains slowly from the first strike of the day
  private staminaBar!: Phaser.GameObjects.Graphics;
  private staminaText!: Phaser.GameObjects.Text;
  /** Work seconds not yet handed to the core (it saves once a second; the bar moves every frame). */
  private drainPending = 0;
  /** "체력이 바닥났다" already shown for today. */
  private emptyShown = false;
  /** The strike being played is the first one today (the drain starts with it). */
  private firstStrikeToday = false;
  /** The day's very first strike, until its blow lands: no stamina drain yet. */
  private drainHold = false;
  // landscape: right of the rack's buy button, left of the odds panel
  // a little bigger on 2026-11-27 ("HP 칸 좀만 더 크게")
  // portrait (user 2026-11-27): right under the rack — one row of 4 slots now — instead of over the smith
  private static readonly SB = PORTRAIT ? { x: W / 2, y: RACK.y + RACK.slotH + 26, w: 560, h: 28 } : { x: 722, y: 100, w: 400, h: 26 };

  private buildStamina() {
    const b = ForgeScene.SB;
    this.staminaBar = this.add.graphics().setDepth(12);
    this.staminaText = label(this, b.x, b.y, '', PORTRAIT ? 17 : 15, 0xffffff, { weight: 900, origin: [0.5, 0.5] }).setStroke('#0b0705', 4).setDepth(13);
    this.drainPending = 0;
    this.emptyShown = staminaLeft(this.core.state) <= 0;
    this.drainHold = false; // a scene restart never inherits a hold
    // hand the last fraction of a second to the core whenever the forge stops (menus, evening, lobby)
    this.events.on(Phaser.Scenes.Events.PAUSE, () => this.flushDrain());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.flushDrain());
  }

  update(_t: number, dt: number) {
    this.tickStamina(dt / 1000);
    this.callRest();
  }

  /** Phones: a big see-through 다음 날 over the forge picture once the stamina is gone. */
  private restBig: Button | null = null;
  private restCalling = false;

  /** Stamina gone: 다음 날 glows; on phones a big one fades in over the forge as well (user 2026-11-30). */
  private callRest() {
    const s = this.core.state;
    const call = s.phase === 'day' && staminaStarted(s) && this.staminaNow() <= 0 && !this.animating;
    if (call === this.restCalling) return;
    this.restCalling = call;
    this.refresh(); // the 강화 button turns into 다음 날 (and back)
    if (!PORTRAIT) {
      this.sleepBtn?.setHighlight(call);
      return;
    }
    if (call && !this.restBig) {
      // over the fireplace, above the smith's head: big but see-through
      // sized to the room the forge picture has: short screens (Safari bars, small phones) get a smaller one
      // right under the stamina bar, so the smith and the anvil stay visible (2026-11-30)
      const room = CARD.y - ForgeScene.SB.y;
      const bh = Math.round(Math.min(112, Math.max(80, room * 0.2)));
      // under the wall's D-day (which stays), then the day's best sword under it
      const y = (PORTRAIT ? ForgeScene.SB.y + 128 : ForgeScene.SB.y + 34) + bh / 2 + (room > 640 ? 40 : 0);
      this.restBig = new Button(this, W / 2, y, Math.round(bh * 3.8), bh, '다음 날 ▶', {
        variant: 'gold',
        size: Math.round(bh * 0.38),
        sub: '체력이 바닥났다',
        subSize: 19,
        onClick: () => this.openEvening(),
      }).setDepth(40);
      this.restBig.setAlpha(0);
      this.tweens.add({ targets: this.restBig, alpha: 0.66, duration: 400 });
      this.restBig.setHighlight(true);
      this.showDayBest(y + bh / 2);
    } else if (!call && this.restBig) {
      this.tweens.killTweensOf(this.restBig);
      this.restBig.setHighlight(false).destroy();
      this.restBig = null;
      this.dayBest?.destroy();
      this.dayBest = null;
    }
  }

  /** The day's best sword, shown see-through under the big 다음 날 (phones, user 2026-11-30). */
  private dayBest: Phaser.GameObjects.Container | null = null;

  private showDayBest(top: number) {
    const b = daily(this.core.state).log?.best;
    if (!b || b.level <= 0) return;
    const key = weaponLookTexture(this, { cls: b.cls, element: b.element, level: b.level });
    if (!this.textures.exists(key)) return;
    // the caption between the button and the sword, so nothing reaches the weapon on the anvil
    const c = this.add.container(W / 2, top + 92).setDepth(39).setAlpha(0);
    const img = this.add.image(0, 0, key);
    img.setScale(Math.min(360 / img.width, 80 / img.height));
    img.preFX?.addGlow(ELEMENT_INFO[b.element].glow, 4, 0, false, 0.1, 12);
    const t = label(this, 0, -52, `오늘의 최고  +${b.level}`, 24, C.goldHi, { weight: 900, origin: [0.5, 0.5] }).setStroke('#140a05', 6);
    c.add([img, t]);
    this.dayBest = c;
    this.tweens.add({ targets: c, alpha: 0.7, y: top + 82, duration: 700, delay: 250, ease: 'Cubic.easeOut' });
    this.tweens.add({ targets: img, y: -6, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 900 });
  }

  /** Stamina on screen right now: the saved value minus the work since the last save. */
  private staminaNow(): number {
    return Math.max(0, staminaLeft(this.core.state) - drainRate(this.core.state) * this.drainPending);
  }

  /** Every frame: let work time pass, move the bar, and save about once a second. */
  private tickStamina(sec: number) {
    const s = this.core.state;
    // held: only until the day's first blow lands. Menus over the forge pause the whole scene.
    // no drain while a big result plays or while a sword is being picked on the rack (2026-12-02, user: "대성공 연출,
    // 무기걸이 바꿀 때 체력바가 계속 줄어들고 있음")
    if (this.drainHold || s.phase !== 'day' || !staminaStarted(s) || staminaLeft(s) <= 0) {
      this.drawStamina();
      return;
    }
    // real time, not the forge's sped-up animation clock
    this.drainPending += Math.min(sec, 0.25);
    if (this.drainPending >= 1 || this.staminaNow() <= 0) this.flushDrain();
    this.drawStamina(this.staminaNow());
  }

  private flushDrain() {
    if (this.drainPending <= 0) return;
    const r = this.core.dispatch({ type: 'DRAIN_STAMINA', seconds: this.drainPending });
    this.drainPending = 0;
    if (r.type !== 'drained') return;
    const b = ForgeScene.SB;
    if (r.secondWind > 0) this.floatText(b.x, b.y - 26, `두 번째 바람 · 체력 +${r.secondWind}`, 0x7dff8a);
    if (r.left <= 0 && !this.emptyShown && this.sys.isActive()) {
      this.emptyShown = true;
      this.staminaEmpty();
      this.toast('체력이 바닥났습니다 · 「다음 날」로 쉬면 아침에 회복됩니다', C.dangerHi);
    }
  }

  /**
   * The bar: the fill shrinks smoothly; behind it a dark-red trail shows what drained since the last
   * second, so the loss reads as "slowly going". Low stamina turns it orange, then red.
   */
  private drawStamina(value = this.staminaNow()) {
    const b = ForgeScene.SB;
    const s = this.core.state;
    const max = staminaMax(s);
    const saved = staminaLeft(s);
    const t = Math.max(0, Math.min(1, value / max));
    const col = t < 0.2 ? 0xd11f2a : t < 0.4 ? 0xff9a3c : 0x5fd86a;
    const g = this.staminaBar;
    g.clear();
    g.fillStyle(0x000000, 0.6).fillRoundedRect(b.x - b.w / 2 - 3, b.y - b.h / 2 - 3, b.w + 6, b.h + 6, (b.h + 6) / 2);
    const ts = Math.max(0, Math.min(1, saved / max));
    if (ts > t) g.fillStyle(0x8a1a1a, 1).fillRoundedRect(b.x - b.w / 2, b.y - b.h / 2, Math.max(b.h, b.w * ts), b.h, b.h / 2);
    if (t > 0) g.fillStyle(col, 1).fillRoundedRect(b.x - b.w / 2, b.y - b.h / 2, Math.max(b.h, b.w * t), b.h, b.h / 2);
    if (t > 0) g.fillStyle(0xffffff, 0.18).fillRoundedRect(b.x - b.w / 2 + 2, b.y - b.h / 2 + 2, Math.max(b.h - 4, b.w * t - 4), b.h * 0.4, b.h * 0.2);
    const rate = drainRate(s);
    const tail = !staminaStarted(s) ? '첫 망치질부터 줄어듭니다' : value <= 0 ? '오늘은 끝 · 내일 아침 회복' : `초당 −${rate % 1 ? rate.toFixed(1) : rate} · ${Math.ceil(value / rate)}초 남음`;
    this.staminaText.setText(`♥ 체력 ${Math.ceil(value)} / ${max}  ·  ${tail}`);
  }

  /** The hammer landed: a lucky strike wins some stamina back; the first strike starts the clock. */
  private staminaHit(r: EnhanceResult, firstToday: boolean) {
    const b = ForgeScene.SB;
    if (firstToday) this.floatText(b.x, b.y + 24, '체력이 서서히 줄어들기 시작한다', 0xffb08a);
    if (r.staminaRefund > 0) {
      this.floatText(b.x + b.w / 2 + 8, b.y, `+${Math.round(r.staminaRefund)} 되찾음`, 0x7dff8a);
      this.staminaText.setScale(1.15);
      this.tweens.add({ targets: this.staminaText, scale: 1, duration: 240 });
    }
  }

  /** Out of stamina: shake and redden the bar so the reason is impossible to miss. */
  private staminaEmpty() {
    this.sfx.cue('ECO-05');
    const b = ForgeScene.SB;
    this.drawStamina();
    for (const o of [this.staminaBar, this.staminaText]) {
      this.tweens.add({ targets: o, x: { from: o.x - 8, to: o.x }, duration: 260, ease: 'Elastic.easeOut' });
    }
    this.floatText(b.x, b.y + 24, '체력이 바닥났다', 0xff6b6b);
  }

  private floatText(x: number, y: number, s: string, color: number) {
    const t = label(this, x, y, s, PORTRAIT ? 18 : 15, color, { weight: 900, origin: [x > ForgeScene.SB.x ? 0 : 0.5, 0.5] }).setStroke('#0b0705', 5).setDepth(14);
    this.tweens.add({ targets: t, y: y - 26, alpha: 0, delay: 500, duration: 500, onComplete: () => t.destroy() });
  }

  private buildToast() {
    this.toastBox = this.add.container(TOAST.x, TOAST.y).setDepth(40).setAlpha(0);
  }

  private toast(msg: string, color: number = C.text) {
    this.toastBox.removeAll(true);
    const t = label(this, 0, 0, msg, 15, color, { weight: 700, origin: [0.5, 0.5] });
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.75);
    g.fillRoundedRect(-t.width / 2 - 18, -18, t.width + 36, 36, 18);
    g.lineStyle(1, C.edge, 1);
    g.strokeRoundedRect(-t.width / 2 - 18, -18, t.width + 36, 36, 18);
    this.toastBox.add([g, t]);
    this.tweens.killTweensOf(this.toastBox);
    this.toastBox.setAlpha(0);
    this.tweens.add({ targets: this.toastBox, alpha: 1, duration: 160 });
    this.tweens.add({ targets: this.toastBox, alpha: 0, delay: 2600, duration: 400 });
  }

  // ───────────────────────── state → screen
  private selected(): Weapon | undefined {
    return this.selectedId ? findWeapon(this.core.state, this.selectedId) : undefined;
  }

  private refresh() {
    if (this.animating) return;
    const s = this.core.state;
    if (!this.selected()) this.selectedId = bestWeapon(s)?.id ?? null;
    this.dayText.setText(`DAY ${s.day}`);
    this.goldText.setText(`${s.gold.toLocaleString()} G`);
    this.drawLives(s.lives);
    this.renderRack();
    this.renderCenter();
    this.renderOdds();
    this.drawStamina();
  }

  /** 8 planks: weapons hang on the open ones in order, the rest are padlocked until a key is bought. */
  private renderRack() {
    const s = this.core.state;
    // landscape: short, so the buy button fits on the same row
    this.rackTitle.setText(`무기걸이 ${s.weapons.length} / ${s.inventoryCap}`);
    const price = weaponPrice(s);
    // free supply: show how many are left today, and say so plainly once they are gone (QA 2026-11-20)
    const left = freeWeaponsLeft(s);
    if (PORTRAIT) this.buyBtn.setLabel('＋ 새 무기', left <= 0 ? '오늘 소진' : price > 0 ? `${price.toLocaleString()}G · ${left}회` : `무료 ${left}회`);
    else
      this.buyBtn.setLabel(
        left <= 0 ? '오늘 보급 소진 · 내일 다시' : price > 0 ? `＋ 무기 구매 · ${price.toLocaleString()}G (${left}회)` : `＋ 새 무기 받기 (무료 ${left}회)`,
      );
    const canBuy = !this.animating && !inPrologue(s) && left > 0 && s.weapons.length < s.inventoryCap && s.gold >= price;
    this.buyBtn.setEnabled(canBuy);
    // every weapon gone: the new-weapon button pulses and glows so the way forward is obvious
    const empty = s.weapons.length === 0 && canBuy && freeWeaponsLeft(s) > 0;
    if (empty && !this.buyPulse) {
      this.buyPulse = this.tweens.add({ targets: this.buyBtn, scale: 1.12, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.buyGlow?.destroy();
      this.buyGlow = this.buyBtn.postFX?.addGlow(0xffe08a, 6, 0, false, 0.1, 14) ?? null;
    } else if (!empty && this.buyPulse) {
      this.buyPulse.remove();
      this.buyPulse = null;
      this.buyBtn.setScale(1);
      if (this.buyGlow) this.buyBtn.postFX?.remove(this.buyGlow);
      this.buyGlow = null;
    }
    this.rack.removeAll(true);
    const plank = !this.painted && this.textures.exists('art-rack_slot');
    for (let i = 0; i < INVENTORY_CAP; i++) {
      const r = rackSlot(i);
      const SW = r.w;
      const SH = r.h;
      const slot = this.add.container(r.x, r.y);
      const locked = i >= s.inventoryCap;
      const w = locked ? undefined : s.weapons[i];
      const sel = !!w && w.id === this.selectedId;
      const parts: Phaser.GameObjects.GameObject[] = [];
      /** The painted selection frame goes on top of the plank and the weapon. */
      let topFx: Phaser.GameObjects.GameObject | null = null;

      if (sel && this.textures.exists('fx-rack_select')) {
        // a painted fire frame around the chosen slot (user 2026-11-30: "하이라이트 연출이 약해, 힉스필드에서"),
        // breathing (the painted frame only, no glow drawn in code)
        const frame = this.add.image(0, 0, 'fx-rack_select').setOrigin(0.5, 0.53).setBlendMode(Phaser.BlendModes.ADD);
        // the frame line spans ~93% × 56% of the picture
        const fx = (SW + 12) / (frame.width * 0.93);
        const fy = (SH + 8) / (frame.height * 0.56);
        frame.setScale(fx, fy);
        topFx = frame;
        this.tweens.add({ targets: frame, alpha: { from: 1, to: 0.7 }, scaleX: fx * 1.025, scaleY: fy * 1.05, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      } else if (sel) {
        // firelight on the chosen weapon instead of a selection box
        const glow = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
        for (let k = 4; k >= 1; k--) {
          glow.fillStyle(C.goldHi, 0.06 * k);
          glow.fillEllipse(0, -8, SW * (0.7 + k * 0.12), SH * (0.5 + k * 0.18));
        }
        parts.push(glow);
        this.tweens.add({ targets: glow, alpha: 0.55, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      if (plank) {
        const p = this.add.image(0, 10, 'art-rack_slot');
        p.setScale(SW / p.width).setTint(locked ? 0x5a5048 : 0xffffff);
        parts.push(p);
      } else if (!this.painted) {
        const p = this.add.graphics();
        p.fillStyle(locked ? 0x2a2018 : 0x4a3220, 1);
        p.fillRoundedRect(-SW / 2, -6, SW, 30, 6);
        parts.push(p);
      }

      if (locked) {
        // the painted shelf sinks into shadow, and a padlock hangs from its hooks
        const dark = this.add.graphics();
        dark.fillStyle(0x000000, 0.45);
        dark.fillRoundedRect(-SW / 2, -SH / 2 + 6, SW, SH - 4, 8);
        const chain = this.add.graphics();
        chain.lineStyle(3, 0x1e1a17, 1);
        chain.lineBetween(-SW / 2 + 14, -6, -16, 2);
        chain.lineBetween(SW / 2 - 14, -6, 16, 2);
        parts.push(dark, chain);
        if (this.textures.exists('art-padlock')) parts.push(this.add.image(0, 0, 'art-padlock').setScale(0.42));
        if (i === s.inventoryCap) {
          const t = label(this, 0, SH / 2 - 2, '상인의 열쇠로 열기', 11, C.text, { weight: 700, origin: [0.5, 0.5] });
          t.setStroke('#140a05', 4);
          parts.push(t);
        }
      } else if (w) {
        // the king's cursed weapons wear their line's painted frame (dog / snake), breathing softly
        // (2026-12-03, user: "왕의 저주받은 무기들은 테두리 붙여서 특별하게 보이게")
        const fk = w.special ? `fx-frame-${w.special}` : '';
        if (fk && this.textures.exists(fk)) {
          const border = this.add.image(0, 0, fk).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(SW + 4, SH + 2);
          const bx = border.scaleX;
          const by = border.scaleY;
          this.tweens.add({ targets: border, alpha: { from: 1, to: 0.6 }, scaleX: bx * 1.02, scaleY: by * 1.03, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
          parts.push(border);
        }
        const tex = weaponLookTexture(this, w);
        if (this.textures.exists(tex)) {
          // hangs on the painted hooks, resting just above the shelf
          const img = this.add.image(0, -10, tex);
          // bigger with level: 60% of the shelf at +0, spilling past it at +50
          const grow = 0.6 + (0.55 * (weaponSizeScale(w.level) - WEAPON_SIZE.min)) / (WEAPON_SIZE.max - WEAPON_SIZE.min);
          img.setScale(Math.min((SW - 8) / img.width, 50 / img.height) * grow * (sel ? 1.06 : 1));
          const strength = glowStrength(w.level);
          if (strength > 0) img.preFX?.addGlow(ELEMENT_INFO[w.element].glow, Math.min(5, strength * 0.6), 0, false, 0.1, 10);
          parts.push(img);
        } else {
          const g = this.add.graphics({ x: -6, y: -4 });
          drawWeapon(g, w, 170);
          parts.push(g);
        }
        parts.push(new LevelBadge(this, SW / 2 - 26, -SH / 2 + 14, w.level, 17));
        // the weapon 불사조의 모루 guards
        if (w.id === s.phoenixTarget && treeEffects(s).phoenix.perDay > 0) parts.push(label(this, SW / 2 - 62, -SH / 2 + 14, '🔥', 16, 0xffffff, { origin: [0.5, 0.5] }));
        if (w.golden) {
          const t = label(this, -SW / 2 + 4, SH / 2 - 4, '황금', 13, 0xffd34d, { weight: 900, origin: [0, 1] });
          t.setStroke('#3a2208', 5);
          parts.push(t);
        }
      } else if (!this.painted) {
        parts.push(label(this, 0, -4, '빈 걸이', 12, C.dim, { weight: 700, origin: [0.5, 0.5] }));
      }

      const hit = this.add.zone(0, 0, SW, SH).setInteractive({ useHandCursor: !!w || locked });
      hit.on('pointerup', () => {
        if (w) this.select(w.id);
        else if (locked) {
          this.sfx.denied();
          this.toast(`잠긴 걸이입니다 · 상인 ${MERCHANT.name}에게서 무기보관함 열쇠를 사면 한 칸씩 열립니다`, C.mute);
        }
      });
      hit.on('pointerover', () => w && slot.setScale(1.03));
      hit.on('pointerout', () => slot.setScale(1));
      parts.push(hit);
      if (topFx) parts.push(topFx);
      slot.add(parts);
      this.rack.add(slot);
    }
  }

  /** Name, level and next-milestone line above the anvil. */
  private renderHeader(w: Weapon | null | undefined) {
    this.nameText.setText(w ? weaponName(w) : '').setColor(w ? css(ELEMENT_INFO[w.element].glow) : css(C.text));
    this.levelText.setVisible(!!w);
    if (w) this.levelText.setLevel(w.level);
    if (w) {
      const next = MILESTONES.find((m) => m.level > w.level);
      this.nextText.setText(w.level >= MAX_LEVEL ? `${MILESTONES[MILESTONES.length - 1].name} · 더 이상 강화할 수 없습니다` : next ? `다음 각성  +${next.level} ${next.name}  ·  ${next.level - w.level}단계 남음` : '');
    } else this.nextText.setText('');
    this.damageText.setText(w ? `한 방 피해  ${formatDamage(weaponDamage(w.level, w.cls))}` : '');
  }

  /** On a level change, pop the damage readout and float the old → new numbers. */
  private damagePop(before: Weapon, after: Weapon) {
    const d0 = weaponDamage(before.level, before.cls);
    const d1 = weaponDamage(after.level, after.cls);
    if (d0 === d1) return;
    const up = d1 > d0;
    const col = up ? '#ffd34d' : '#ff6b6b';
    this.damageText.setColor(col).setScale(up ? 1.5 : 1.25);
    this.tweens.add({ targets: this.damageText, scale: 1, duration: 420, ease: 'Back.easeOut', onComplete: () => this.damageText.setColor('#ffe9a8') });
    const pct = Math.round((d1 / d0 - 1) * 100);
    const t = this.add
      .text(this.face.x, this.face.y - 110, `${up ? '▲' : '▼'} ${formatDamage(d0)} → ${formatDamage(d1)}  (${up ? '+' : ''}${pct}%)`, {
        fontFamily: DISPLAY,
        fontSize: up ? '30px' : '24px',
        fontStyle: '900',
        color: col,
        stroke: '#140a05',
        strokeThickness: 8,
        resolution: 2,
      })
      .setOrigin(0.5)
      .setDepth(31)
      .setScale(0.6);
    // only one at a time: a quick next attempt replaces the old line instead of stacking on it
    if (this.lastPop?.active) {
      this.tweens.killTweensOf(this.lastPop);
      this.lastPop.destroy();
    }
    this.lastPop = t;
    this.tweens.add({ targets: t, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: t.y - 40, alpha: 0, delay: 800, duration: 400, onComplete: () => t.destroy() });
  }
  private lastPop: Phaser.GameObjects.Text | null = null;

  private renderCenter() {
    const w = this.selected();
    const none = !w;
    this.weaponView.setLook(w ? { cls: w.cls, element: w.element, level: w.level, special: w.special } : null);
    this.renderHeader(w);
    this.levelText.setScale(1);
    if (none) {
      this.nameText.setText('기본 대장장이 망치').setColor(css(C.text));
      this.nextText.setText('보유한 무기가 없습니다');
    }
    this.emptyText.setText(none ? '강화·판매 불가 · 무기가 없을 때만 사용합니다\n이 망치로 밤을 버티면 내일 아침 새 무기 2자루가 도착합니다' : '');
    this.starterHammer.setVisible(none);
  }

  private renderOdds() {
    const w = this.selected();
    const g = this.oddsBars.g;
    g.clear();
    const row = w && w.level < MAX_LEVEL ? effectiveRow(w.level, collectEnhanceMods(this.core.state, w)) : null;
    OUTCOMES.forEach((o, i) => {
      const y = RIGHT.y + 62 + i * ODDS_ROW + 24;
      const pct = row ? row[o] : 0;
      const shielded = row && (o === 'down' || o === 'destroy') && isArmed(this.core.state, 'protect');
      this.oddsTexts[o].setText(row ? `${shielded ? '→유지 ' : ''}${pct.toFixed(1)}%` : '—');
      this.oddsTexts[o].setColor(css(shielded ? ITEMS.protect.color : o === 'destroy' ? C.dangerHi : C.text));
      // landscape: one long bar per row; portrait: a short bar under each column
      const colW = (W - 40) / OUTCOMES.length;
      const bx = PORTRAIT ? 20 + colW * i + 10 : RIGHT.x + 20;
      const by = PORTRAIT ? PB.oddsY + OD.bar : y;
      const bw = PORTRAIT ? colW - 20 : RIGHT.w - 40;
      const bh = PORTRAIT ? 9 : 6;
      g.fillStyle(0x0a0807, 1);
      g.fillRoundedRect(bx, by, bw, bh, bh / 2);
      if (pct > 0) {
        g.fillStyle(OUTCOME_INFO[o].color, 1);
        g.fillRoundedRect(bx, by, Math.max(bh, (bw * pct) / 100), bh, bh / 2);
      }
    });
    this.oddsBars.commit();
    // at +0 a 하락 cannot go lower: the level stays (QA 2026-11-20)
    this.downDelta?.setText(w && w.level === 0 ? '최저 유지' : '−1');
    const st = this.core.state.stats;
    this.stageText.setText(w ? `외형 단계 ${appearanceStage(w.level) + 1} / ${APPEARANCE_STAGES.length}` : '');
    // learned enhancement skills and what they do right now; otherwise the run totals
    const sk = this.core.state;
    const parts: string[] = [];
    const te = treeEffects(sk);
    if (te.speed !== 1) parts.push(`속도 ×${te.speed.toFixed(2).replace(/0$/, '')}`);
    // 기적의 불꽃 / 과열 단조 act only after a SUCCESS is rolled: shown apart from the table's 대성공 % (QA 2026-11-27)
    if ((te.miracle || te.overheat.per) && w) {
      const heat = overheatBonus(sk, w);
      parts.push(`성공 시 대성공 전환 ${greatConversionChance(sk, w)}%${heat ? ` (과열 +${heat}%p 포함)` : ''}`);
    }
    if (te.phoenix.perDay) {
      const target = sk.weapons.find((x) => x.id === sk.phoenixTarget);
      parts.push(`불사조 ${phoenixLeft(sk)}회 · ${target ? `보호 +${target.level}` : '보호 무기 없음'}`);
    }
    // 운명 분열's uses are on its own button, right under this line
    if (sk.freeEnhance) parts.push('다음 강화 무료');
    this.statsText.setText(parts.length ? parts.join(' · ') : `누적 강화 ${st.enhanceAttempts}회 · 파괴 ${st.destroyed}자루 · 최고 +${st.bestLevel}`);
    this.statsText.setColor(css(parts.length ? 0xffd27a : C.dim));
    // never more than two lines: the 운명 분열 button sits right below (QA 2026-11-20)
    this.statsText.setFontSize(12);
    if (this.statsText.getWrappedText().length > 2) this.statsText.setFontSize(10.5);
    const canEnhance = !!w && w.level < MAX_LEVEL && !this.animating;
    this.enhanceBtn.setEnabled(canEnhance);
    const cost = w ? enhanceCostFor(this.core.state, w.level) : 0;
    // keyboard hints only where there is a keyboard
    const key = (k: string) => (PORTRAIT ? '' : ` · ${k}`);
    // worn out (2026-12-02 bug: after the lobby and back the big 다음 날 never came and the day could not end):
    // the 강화 button itself becomes 다음 날
    this.enhanceBtn.setLabel(
      w && w.level >= MAX_LEVEL ? '최대 단계' : '강화',
      w && w.level >= MAX_LEVEL ? `+${MAX_LEVEL} 도달` : !w ? (PORTRAIT ? '' : 'Space') : cost === 0 ? `무료${key('Space')}` : `${cost.toLocaleString()}G${this.core.state.gold < cost ? ' · 골드 부족' : ''}${key('Space')}`,
    );
    this.sellBtn.setEnabled(!!w && !this.animating);
    // with today's 첫 손님 bonus when it is still there (2026-12-03: the +30% was paid but never shown)
    const first = w && sellPrice(this.core.state, w.level, w.golden, !!w.special) > 0 ? firstSaleBonus(this.core.state) : 0;
    this.sellBtn.setLabel(first > 0 ? `판매 +${Math.round(first * 100)}%` : '판매', w ? `${sellPriceNow(this.core.state, w).toLocaleString()}G${key('S')}` : PORTRAIT ? '' : 'S');
    this.renderItems();
    const st0 = this.core.state;
    this.sleepBtn.setEnabled(!this.animating && !st0.pendingSplit);
    // 운명 분열 toggle: only once learned; shows today's uses left
    const splitLv = treeEffects(st0).fateSplit;
    this.splitBtn.setVisible(splitLv > 0);
    if (splitLv > 0) {
      const left = fateSplitLeft(st0);
      this.splitBtn.setLabel(st0.splitArmed ? `운명 분열 ON · ${left}회` : `운명 분열 · ${left}회`);
      this.splitBtn.setAlpha(st0.splitArmed ? 1 : 0.7);
      this.splitBtn.setEnabled(!this.animating && (st0.splitArmed || left > 0));
    }
    // 신의 망치: shown from the second paid rent; charges and whether the next strike uses one
    const gh = godHammer(st0);
    const ghOpen = godHammerUnlocked(st0);
    this.godBtn.setVisible(ghOpen);
    if (ghOpen) {
      this.godBtn.setLabel(gh.armed ? `⚡ 신의 망치 ON · ${gh.charges}` : `⚡ 신의 망치 · ${gh.charges}/${godHammerCap(st0)}`);
      this.godBtn.setAlpha(gh.armed ? 1 : 0.75);
      this.godBtn.setEnabled(!this.animating && !st0.pendingSplit && (gh.armed || gh.charges > 0));
    }
    // 불사조의 모루: protect the selected weapon (one weapon at a time)
    const ph = treeEffects(st0).phoenix.perDay > 0 && !!w;
    this.phoenixBtn.setVisible(ph);
    if (ph) {
      const on = st0.phoenixTarget === w!.id;
      this.phoenixBtn.setLabel(on ? '🔥 불사조가 지키는 중 · 해제' : '🔥 이 무기를 불사조로 보호');
      this.phoenixBtn.setAlpha(on ? 1 : 0.75);
      this.phoenixBtn.setEnabled(!this.animating);
    }
    // the king's next visit
    const due = rentDueDay(st0);
    this.paintRentWall();
    this.rentText.setText(due <= st0.day ? '' : `세금 D-${due - st0.day} · ${st0.rentPrepaid ? '선납 완료' : `${rentTotal(st0, due).toLocaleString()}G`}`);
  }

  /** Stone chips, the time-stone button and the merchant button. */
  private renderItems() {
    const s = this.core.state;
    const anyStone = ENHANCE_ITEMS.some((i) => itemCount(s, i) > 0) || itemCount(s, 'timeStone') > 0;
    this.stoneTitle.setVisible(anyStone);
    this.stoneChips.forEach((chip) => {
      const n = itemCount(s, chip.item);
      chip.setVisible(anyStone);
      if (chip.item === 'timeStone') {
        // shows how many are owned; it can be tapped (and glows) only right after a weapon broke, and then asks
        // "시간을 역행하겠습니까?" (2026-12-02, user: "무기 파괴된 후 시간역행석 누르면 시간 역행하겠습니까 창")
        const broke = this.rewindable();
        chip.set(n, false, !this.animating && broke);
        chip.setHighlight(broke);
        return;
      }
      chip.set(n, isArmed(s, chip.item), !this.animating && n > 0);
      chip.setHighlight(n > 0 && !this.core.hasSeen(STONE_HINT_ID));
    });
    // the old one-line button under the anvil is replaced by the chip
    this.undoBtn.setVisible(false);
    this.shopBtn.setVisible(merchantHere(s));
    const pts = s.player.skillPoints;
    // stars are learned only after sunset (user 2026-11-27): in the forge the tree is a preview, so no "buy now" pulse
    const affordable = false;
    // the short PC top-bar button shows only the count (2026-11-30: the longer line was too small to read)
    this.skillBtn.setLabel('스킬트리', PORTRAIT ? `${ownedCount(s)} / ${TREE.length - 1} · 밤에 배움` : `${ownedCount(s)} / ${TREE.length - 1}`);
    void pts;
    if (affordable && !this.skillPulse) this.skillPulse = this.tweens.add({ targets: this.skillBtn, scale: 1.06, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    else if (!affordable && this.skillPulse) {
      this.skillPulse.remove();
      this.skillPulse = null;
      this.skillBtn.setScale(1);
    }
  }

  private toggleSplit() {
    if (this.animating) return;
    this.sfx.click();
    this.core.dispatch({ type: 'TOGGLE_SPLIT' });
    this.toast(this.core.state.splitArmed ? '운명 분열: 다음 강화에서 결과 두 개를 보고 고릅니다' : '운명 분열을 쓰지 않습니다', DIRECTION_INFO.insure.color);
  }

  /** A line for the morning rent notice: 신의 망치 just opened, or got its charge. */
  private godHammerNote(): string {
    const s = this.core.state;
    const g = godHammer(s);
    if (!godHammerUnlocked(s)) {
      const more = GOD_HAMMER.unlockRents - g.rentsPaid;
      return more > 0 ? `\n\n세금을 ${more}번 더 내면 「신의 망치」가 열린다.` : '';
    }
    if (g.rentsPaid === GOD_HAMMER.unlockRents) return `\n\n⚡ 「신의 망치」가 열렸다! 고른 강화 한 번은 절대 실패·파괴되지 않고 +1, 40% 확률로 단숨에 +5.\n충전 ${g.charges}/${godHammerCap(s)} · 세금을 낼 때마다 1회 충전`;
    return `\n\n⚡ 신의 망치 충전 ${g.charges}/${godHammerCap(s)}`;
  }

  /** 신의 망치: arm the next strike (or take it back). */
  private toggleGodHammer() {
    if (this.animating) return;
    const r = this.core.dispatch({ type: 'TOGGLE_GOD_HAMMER' });
    if (r.type === 'godHammerBlocked') {
      this.sfx.denied();
      const why = {
        locked: `${GOD_HAMMER.unlockRents}번째 세금을 내면 열립니다`,
        empty: '충전이 없습니다 · 다음 세금을 내면 1회 충전됩니다',
        night: '밤에는 쓸 수 없습니다',
        split: '운명 분열 선택을 먼저 끝내세요',
      }[r.reason];
      this.toast(`신의 망치 · ${why}`, C.dangerHi);
      return;
    }
    this.sfx.click();
    const armed = godHammer(this.core.state).armed;
    this.toast(armed ? '신의 망치: 다음 강화는 실패·파괴 없이 +1 · 40% 확률로 +5 · 충전 1회 사용' : '신의 망치를 쓰지 않습니다', armed ? DIRECTION_INFO.odds.color : C.mute);
  }

  /** 불사조의 모루: this weapon is the one revived if it breaks (or stop protecting it). */
  private togglePhoenix() {
    const w = this.selected();
    if (this.animating || !w) return;
    const on = this.core.state.phoenixTarget === w.id;
    this.core.dispatch({ type: 'SET_PHOENIX_TARGET', weaponId: on ? null : w.id });
    this.sfx.click();
    this.toast(on ? '불사조의 모루가 아무 무기도 지키지 않습니다' : `불사조의 모루가 ${weaponName(w)} +${w.level}을(를) 지킵니다 · 하루 ${treeEffects(this.core.state).phoenix.perDay}회`, DIRECTION_INFO.insure.color);
  }

  private openSkills() {
    if (this.animating || this.leaving) return;
    this.sfx.click();
    this.scene.launch('Skills', { from: 'Forge' });
    this.scene.pause();
  }

  private toggleStone(item: EnhanceItem) {
    this.sfx.cue('ECO-08');
    if (this.animating) return;
    // the first-stone hint has done its job
    if (!this.core.hasSeen(STONE_HINT_ID)) {
      this.core.markSeen(STONE_HINT_ID);
      this.stoneChips.forEach((c) => c.setHighlight(false));
    }
    this.sfx.click();
    this.core.dispatch({ type: 'TOGGLE_ITEM', item });
    const on = isArmed(this.core.state, item);
    this.toast(on ? `${ITEMS[item].name}: 다음 강화 한 번에 쓰고 사라집니다` : `${ITEMS[item].name}: 사용하지 않습니다`, on ? ITEMS[item].color : C.mute);
  }

  /** The last strike broke a weapon and a time stone can bring it back. */
  private rewindable(): boolean {
    const s = this.core.state;
    const last = s.lastEnhance;
    return canUndo(s) === null && !!last && last.outcome === 'destroy' && !s.weapons.some((w) => w.id === last.weaponBefore.id);
  }

  /** The time-stone chip: only after a weapon broke, and then it asks first. */
  private useTimeStone() {
    if (this.animating || !this.rewindable()) return;
    this.askRewind();
  }

  /** "시간을 역행하겠습니까?" — the broken weapon comes back on yes (the chip and the moment it breaks). */
  private askRewind() {
    const last = this.core.state.lastEnhance;
    if (!last || !this.rewindable()) return;
    this.openModal({
      kind: 'confirm',
      title: '시간을 역행하겠습니까?',
      body: `${weaponName(last.weaponBefore)} +${last.weaponBefore.level}이(가) 부서졌습니다.\n시간 역행석을 쓰면 방금 강화를 되돌려 무기가 돌아옵니다.\n(보유 ${itemCount(this.core.state, 'timeStone')}개)`,
      confirmLabel: '네',
      cancelLabel: '아니오',
      onConfirm: () => this.time.delayedCall(0, () => this.undo()),
    });
  }

  private undo() {
    this.sfx.cue('ECO-07');
    if (this.animating) return;
    const r = this.core.dispatch({ type: 'UNDO_ENHANCE' });
    if (r.type !== 'undone') return;
    this.selectedId = r.weapon.id;
    this.sfx.click();
    this.cameras.main.flash(380, 120, 240, 230);
    this.toast(`시간이 거꾸로 흐릅니다 · ${weaponName(r.weapon)} +${r.weapon.level}(으)로 되돌렸습니다`, ITEMS.timeStone.color);
    this.refresh();
  }

  private trySell() {
    if (this.animating || this.leaving) return;
    const w = this.selected();
    if (!w) return;
    if (inPrologue(this.core.state)) {
      this.sfx.denied();
      this.say(SMITH_LINES.sellPrologue, true);
      return;
    }
    const price = sellPriceNow(this.core.state, w);
    const bonus = price > 0 ? firstSaleBonus(this.core.state) : 0;
    const name = `${weaponName(w)} +${w.level}${bonus > 0 ? ` · 첫 손님 +${Math.round(bonus * 100)}%` : ''}`;
    if (!isTutorialDone(this.core.state, 'firstSale')) {
      // §8.5 첫 무기 판매: one short explanation, then it never asks just for being a sale again.
      this.openModal({
        kind: 'confirm',
        title: '첫 무기 판매',
        body: `무기를 팔면 골드를 받고 무기는 보관함에서 영구히 사라집니다.\n골드는 ${MERCHANT.every}일마다 찾아오는 상인 ${MERCHANT.name}에게서 강화 보조 아이템을 사는 데, 그리고 스킬트리와 왕의 세금에 씁니다.\n강화 단계가 높을수록 값이 크게 오릅니다.${price > 0 ? '' : `\n(${this.worthlessWhy(w.level)})`}\n\n${name} → ${price.toLocaleString()}G`,
        confirmLabel: `${price.toLocaleString()}G에 판매`,
        onConfirm: () => {
          this.core.dispatch({ type: 'COMPLETE_TUTORIAL', id: 'firstSale' });
          this.sell(w.id, name);
        },
      });
      return;
    }
    const last = this.core.state.weapons.length === 1;
    if (w.level >= SALE_CONFIRM_LEVEL || last) {
      // (2026-11-27: no more "fight with the hammer" — there is no night battle unless the player chooses it)
      const refill = '팔고 나면 「새 무기 받기」나 내일 아침 배달로 다시 채워야 합니다.';
      const why = [w.level >= SALE_CONFIRM_LEVEL ? `+${w.level}까지 키운 무기입니다.` : '', last ? `마지막 남은 무기입니다. ${refill}` : ''].filter(Boolean);
      this.openModal({
        kind: 'confirm',
        danger: last && price > 0,
        title: price > 0 ? `${price.toLocaleString()}G에 판매할까요?` : '이 무기를 치울까요?',
        body: `${name}\n${why.join('\n')}\n${price > 0 ? '판매한 무기는 되돌릴 수 없습니다.' : `${this.worthlessWhy(w.level)} 걸이 한 칸을 비우는 것뿐입니다.`}`,
        confirmLabel: price > 0 ? '판매' : '치우기',
        onConfirm: () => this.sell(w.id, name),
      });
      return;
    }
    this.sell(w.id, name);
  }

  private sell(id: string, name: string) {
    const r = this.core.dispatch({ type: 'SELL', weaponId: id });
    if (r.type !== 'sold') return;
    this.selectedId = null;
    if (r.price > 0) {
      // a big sale (+10 and up, or doubled by 동전 주머니) has its own sound
      if (r.price >= 1000) this.sfx.either('ECO-02', () => this.sfx.coin());
      else this.sfx.coin();
      this.coinBurst(r.price);
      this.toast(`${name} 판매 · +${r.price.toLocaleString()}G`, C.goldHi);
      if (!this.coach('coachSell')) this.say(SMITH_LINES.sell);
    } else {
      // a +0 weapon: no coins, no "money" line — the hook is simply free again
      this.sfx.click();
      this.toast(`${name}을(를) 치웠다 · 0G · 걸이 한 칸이 비었다`, C.mute);
      this.say(SMITH_LINES.sellZero);
    }
    this.refresh();
    // enough gold for the first skill: point at the skill tree once
    if (this.core.state.gold >= cheapestOpenNode(this.core.state)) this.time.delayedCall(4500, () => this.coach('coachSkill'));
  }

  /** Coins fly from the anvil to the gold counter. */
  private coinBurst(price: number) {
    const n = Phaser.Math.Clamp(Math.round(Math.log10(price) * 3), 3, 16);
    for (let i = 0; i < n; i++) {
      const from = this.face ?? { x: 640, y: 330 };
      const c = this.add.image(from.x + Phaser.Math.Between(-60, 60), from.y - 30 + Phaser.Math.Between(-20, 20), 'spark').setTint(0xffd36b).setScale(0.9).setDepth(50).setBlendMode('ADD');
      this.tweens.add({
        targets: c,
        x: W - 60,
        y: 32,
        scale: 0.4,
        delay: i * 35,
        duration: 520 + Phaser.Math.Between(0, 160),
        ease: 'Cubic.easeIn',
        onComplete: () => c.destroy(),
      });
    }
    this.goldText.setScale(1.25);
    this.tweens.add({ targets: this.goldText, scale: 1, delay: 520, duration: 260, ease: 'Back.easeOut' });
  }

  private buyWeapon() {
    if (this.animating || this.leaving) return;
    const r = this.core.dispatch({ type: 'BUY_WEAPON' });
    if (r.type === 'weaponBought') {
      this.sfx.cue('ECO-03');
      this.sfx.coin();
      // keep working on the weapon already chosen (QA 2026-11-27); only an empty choice takes the new one
      if (!this.selected()) this.selectedId = r.weapon.id;
      this.toast(r.price > 0 ? `${weaponName(r.weapon)} 구매 · −${r.price.toLocaleString()}G · 다음 구매 ${weaponPrice(this.core.state).toLocaleString()}G` : `새 무기: ${weaponName(r.weapon)}`, C.goldHi);
      this.say(SMITH_LINES.buy);
      this.refresh();
      return;
    }
    if (r.type !== 'weaponBuyBlocked') return;
    this.sfx.denied();
    const why = {
      full: '무기걸이가 가득 찼습니다 · 무기를 팔거나 상인에게서 열쇠를 사세요',
      gold: `골드가 부족합니다 (${weaponPrice(this.core.state).toLocaleString()}G)`,
      night: '밤에는 받을 수 없습니다',
      prologue: '오늘은 받은 무기로 강화해야 합니다',
      daily: `오늘 받을 수 있는 무기를 다 받았습니다 (하루 ${DAILY_WEAPON_LIMIT}자루) · 내일 다시 오세요`,
    }[r.reason];
    this.toast(why, C.dangerHi);
  }

  private openShop() {
    if (this.animating || this.leaving || !merchantHere(this.core.state)) return;
    this.sfx.click();
    this.scene.launch('Shop');
    this.scene.pause();
  }

  /** Why a sword sells for nothing: a fresh +0, or (with the king's +10 swords) +10 to +15. */
  private worthlessWhy(level: number): string {
    return level <= 0 ? '+0 무기는 값이 붙지 않습니다 (0G). +1부터 값이 붙습니다.' : `왕이 +${KING_GRADE.level} 무기를 나눠 준 뒤로는 +${KING_GRADE.level}~+${WORTHLESS_UP_TO} 무기는 값이 붙지 않습니다 (0G).`;
  }

  // ───────────────────────── input
  private select(id: string) {
    if (id !== this.selectedId) this.sfx.cue('ECO-04');
    if (this.animating || id === this.selectedId) return;
    this.flushDrain();
    // (picking a sword no longer pauses the drain: switching swords between strikes kept stopping it, 2026-12-03)
    this.selectedId = id;
    this.sfx.click();
    this.refresh();
    this.say(SMITH_LINES.select);
  }

  private step(dir: number) {
    const ws = this.core.state.weapons;
    if (!ws.length || this.animating) return;
    const i = Math.max(0, ws.findIndex((w) => w.id === this.selectedId));
    const ni = Phaser.Math.Clamp(i + dir, 0, ws.length - 1);
    this.select(ws[ni].id);
  }


  private openModal(data: ModalRequest) {
    const full: ModalData = { ...data, returnTo: 'Forge' };
    this.scene.launch('Modal', full);
    this.scene.pause();
  }

  /** The 강화 button was released: one attempt, unless the hold already started repeating. */
  private clickEnhance() {
    if (this.holdStarted) {
      this.holdStarted = false;
      return;
    }
    this.tryEnhance();
  }

  /** Holding the 강화 button repeats the attempt until it is let go or the weapon breaks (built in since 2026-11-27). */
  private setupHoldRepeat() {
    this.holding = false;
    this.holdStarted = false;
    this.enhanceBtn.on('pointerdown', () => {
      this.holding = true;
      this.holdStarted = false;
      this.time.delayedCall(380, () => {
        // built in for everyone since 2026-11-27 (QA): no skill needed to hold the button
        if (!this.holding || this.animating) return;
        this.holdStarted = true;
        this.tryEnhance();
      });
    });
    this.input.on('pointerup', () => (this.holding = false));
    this.input.on('gameout', () => (this.holding = false));
  }

  /** Today's strength is spent (the strikes are over until morning). */
  private wornOut(): boolean {
    const s = this.core.state;
    return s.phase === 'day' && staminaStarted(s) && this.staminaNow() <= 0;
  }

  private tryEnhance(confirmLast = false) {
    if (this.animating) return;
    // worn out: no strike; the big 다음 날 (or the top bar's) ends the day
    if (this.wornOut()) {
      this.sfx.denied();
      this.toast('체력이 바닥났습니다 · 「다음 날」로 쉬면 아침에 회복됩니다', C.dangerHi);
      if (this.restBig) this.tweens.add({ targets: this.restBig, scale: 1.08, duration: 160, yoyo: true, repeat: 1 });
      return;
    }
    const w = this.selected();
    if (!w) return;
    // Lock the screen before dispatching: the core announces the new state synchronously,
    // and the inventory and odds must not reveal the result before the hammer lands.
    // the strike is judged on the stamina left right now
    this.flushDrain();
    this.firstStrikeToday = !staminaStarted(this.core.state);
    this.animating = true;
    const rhythm = treeEffects(this.core.state).rhythm > 0 && Date.now() - this.lastEnhanceAt < RHYTHM_SECONDS * 1000;
    const res = this.core.dispatch({ type: 'ENHANCE', weaponId: w.id, rhythm, confirmLast: confirmLast || this.lastConfirmedId === w.id });
    if (res.type !== 'enhanced') this.animating = false;
    if (res.type === 'blocked') {
      if (res.reason === 'tutorial') {
        this.openModal({
          kind: 'tutorial',
          onComplete: () => {
            this.core.dispatch({ type: 'COMPLETE_TUTORIAL', id: 'firstEnhance' });
            this.toast('준비되었습니다. 강화 버튼을 다시 눌러 첫 강화를 시작하세요.', C.goldHi);
          },
        });
      } else if (res.reason === 'confirm-last') {
        const row = effectiveRow(w.level, collectEnhanceMods(this.core.state, w));
        this.openModal({
          kind: 'confirm',
          danger: true,
          title: '마지막 남은 무기입니다',
          body: `${weaponName(w)} +${w.level}이(가) 파괴되면 보유한 무기가 하나도 남지 않습니다.\n이번 강화의 파괴 확률은 ${row.destroy.toFixed(1)}%입니다.`,
          confirmLabel: '그래도 강화',
          onConfirm: () => {
            this.lastConfirmedId = w.id;
            this.tryEnhance(true);
          },
        });
      } else if (res.reason === 'stamina') {
        this.sfx.denied();
        this.staminaEmpty();
        this.toast('체력이 바닥났습니다 · 「다음 날」로 쉬면 아침에 회복됩니다', C.dangerHi);
      } else if (res.reason === 'max-level') this.toast(`+${MAX_LEVEL}에 도달한 무기는 더 강화할 수 없습니다`);
      else if (res.reason === 'gold') {
        this.sfx.denied();
        // what the player can actually do about it (QA 2026-11-27: every weapon +0 → nothing sells)
        this.toast(`골드가 부족합니다 (강화 ${enhanceCostFor(this.core.state, w.level).toLocaleString()}G) · ${goldRecoveryText(this.core.state)}`, C.dangerHi);
        if (goldRecovery(this.core.state) === 'sell') this.say(SMITH_LINES.noGold); // "뭐라도 팔아야겠군" only when something sells
      } else if (res.reason === 'no-uses') this.toast('오늘은 운명 분열을 더 쓸 수 없습니다', C.dangerHi);
      else if (res.reason === 'split-pending' || res.reason === 'pending') this.showSplitChoice();
      return;
    }
    if (res.type === 'splitPending') {
      // 운명 분열: paid and rolled; the weapon waits for the pick
      this.sfx.raise();
      this.refresh();
      this.showSplitChoice();
      return;
    }
    if (res.type !== 'enhanced') return;
    this.animating = true;
    this.playResult(res.result);
  }

  /** Play an enhancement that the core already decided (normal attempt or a 운명 분열 pick). */
  private playResult(r: EnhanceResult) {
    this.animating = true;
    // hammer speed (속도 branch, prepaid rent): the whole forge plays faster while the hammer works
    const speed = treeEffects(this.core.state).speed;
    this.tweens.timeScale = speed;
    this.time.timeScale = speed;
    this.anims.globalTimeScale = speed;
    // the strike and its effects at full frame rate (phones idle at 30)
    busyFrames(this.game);
    this.say(SMITH_LINES.enhanceStart);
    this.enhanceBtn.setEnabled(false);
    this.sellBtn.setEnabled(false);
    this.renderItems();
    // the day's drain starts when the first blow lands, not while he gets up and raises the hammer; after
    // that it never pauses for a strike or an awakening (user 2026-11-30: "중간에 자꾸 멈춰")
    this.drainHold = this.firstStrikeToday;
    void this.fx
      .play(r, {
        onImpact: () => {
          // a big result (great success, awakening, destruction, the 신의 망치 / 기적 / 불사조) plays its show for free;
          // a plain strike keeps the drain running (2026-11-30: "중간에 자꾸 멈춰")
          const awake = !!r.weaponAfter && Math.floor(r.weaponAfter.level / 10) > Math.floor(r.weaponBefore.level / 10);
          this.drainHold = r.outcome === 'great' || r.outcome === 'destroy' || awake || !!r.divine || !!r.miracle || r.phoenix !== null;
          if (this.drainHold) this.flushDrain();
          this.staminaHit(r, this.firstStrikeToday);
          this.firstStrikeToday = false;
          this.renderHeader(r.weaponAfter);
          if (r.weaponAfter) {
            this.weaponView.setLook({ cls: r.weaponAfter.cls, element: r.weaponAfter.element, level: r.weaponAfter.level, special: r.weaponAfter.special });
            if (r.outcome === 'great' || r.outcome === 'success') {
              this.levelText.setScale(r.outcome === 'great' ? 1.5 : 1.22);
              this.tweens.add({ targets: this.levelText, scale: 1, duration: 360, ease: 'Back.easeOut' });
            }
            this.damagePop(r.weaponBefore, r.weaponAfter);
          }
        },
        // the awakening's extra wait does not cost stamina; the drain resumes when the input unlocks
      })
      .then(() => {
        this.drainHold = false;
        this.tweens.timeScale = 1;
        this.time.timeScale = 1;
        this.anims.globalTimeScale = 1;
        calmFrames(this.game);
        this.lastEnhanceAt = Date.now();
        this.animating = false;
        this.refresh();
        // 연속 강화: keep going while the button is held and the weapon survived
        if (this.holding && this.holdStarted && r.weaponAfter) this.time.delayedCall(80, () => this.tryEnhance());
        this.afterEnhanceLine(r.outcome);
        // destroyed with a time stone at hand: offer it right away (2026-12-02, user: "역행석 유지한 채로 무기 파괴되면
        // 역행석을 사용할까요? 네, 아니오")
        if (!r.weaponAfter && this.rewindable())
          this.time.delayedCall(450, () => {
            if (!this.animating) this.askRewind();
          });
        if (r.protectedFrom)
          this.toast(`강화 보호석 발동 · ${r.protectedFrom === 'destroy' ? '파괴' : '하락'}을 막았습니다`, ITEMS.protect.color);
        else if (r.phoenix !== null) this.toast(`불사조의 모루 · 무기가 +${r.phoenix}으로 되살아났습니다 (오늘 남은 복구 ${phoenixLeft(this.core.state)}회)`, DIRECTION_INFO.insure.color);
        else if (r.divine) this.toast(`신의 망치 발동 · +${DIVINE_STEP}!`, DIRECTION_INFO.odds.color);
        else if (r.godHammer) this.toast('신의 망치 · +1 (이번엔 +5가 터지지 않았다)', DIRECTION_INFO.odds.color);
        else if (r.miracle) this.toast('기적의 불꽃 · 성공이 대성공으로 바뀌었습니다', DIRECTION_INFO.odds.color);
        else if (r.refund > 0) this.toast(`파편 줍기 · ${r.refund.toLocaleString()}G를 돌려받았습니다`, DIRECTION_INFO.insure.color);
        else if (r.nextFree) this.toast('몰아치기 · 3연속 성공! 다음 강화는 무료', DIRECTION_INFO.speed.color);
        else if (r.doubled) this.toast('두 번 내려치기 · 더 좋은 결과를 골랐습니다', DIRECTION_INFO.speed.color);
        else if (r.used.length) this.toast(`${r.used.map((i) => ITEMS[i].name).join(', ')} 사용`, C.mute);
      });
  }

  // ───────────────────────── 운명 분열 (Fate Split)
  private splitLayer: Phaser.GameObjects.Container | null = null;

  /** Two possible results side by side; the pick is final (no cancel, no reroll). */
  private showSplitChoice() {
    this.sfx.cue('ENH-14');
    const pending = this.core.state.pendingSplit;
    if (!pending || this.splitLayer) return;
    this.animating = true;
    const layer = this.add.container(0, 0).setDepth(80);
    this.splitLayer = layer;
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x05030a, 0.82).setInteractive();
    layer.add(dim);
    const cy = H / 2;
    const title = label(this, W / 2, cy - (PORTRAIT ? 330 : 230), '운명 분열', PORTRAIT ? 40 : 34, DIRECTION_INFO.insure.color, { display: true, weight: 900, origin: [0.5, 0.5] });
    const sub = label(this, W / 2, cy - (PORTRAIT ? 280 : 188), `${weaponName(pending.before)} +${pending.before.level} · 두 운명 중 하나를 고르세요 (취소할 수 없습니다)`, PORTRAIT ? 17 : 15, C.text, { weight: 700, origin: [0.5, 0.5], align: 'center', wrap: W - 60 });
    layer.add([title, sub]);
    const phoenixOk = phoenixLeft(this.core.state) > 0;
    const phoenixLv = phoenixLevel(this.core.state, pending.before.level);
    const cw = PORTRAIT ? 320 : 300;
    const ch = PORTRAIT ? 400 : 300;
    pending.candidates.forEach((c, i) => {
      const x = W / 2 + (i === 0 ? -1 : 1) * (cw / 2 + 14);
      const card = this.add.container(x, cy + 30);
      const info = OUTCOME_INFO[c.outcome];
      const g = this.add.graphics();
      g.fillStyle(0x15101c, 1).fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 18);
      g.lineStyle(4, info.color, 1).strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 18);
      const name = label(this, 0, -ch / 2 + 54, c.divine ? '신의 망치!' : info.name, PORTRAIT ? 40 : 34, info.color, { display: true, weight: 900, origin: [0.5, 0.5] });
      const lv = c.level === null ? '파괴' : `+${pending.before.level} → +${c.level}`;
      const lvText = label(this, 0, -ch / 2 + 120, lv, PORTRAIT ? 30 : 26, c.level === null ? C.dangerHi : C.text, { weight: 900, origin: [0.5, 0.5] });
      const tags: string[] = [];
      if (c.divine) tags.push(`신의 망치 +${DIVINE_STEP}`);
      if (c.miracle) tags.push('기적의 불꽃 → 대성공');
      if (c.level === null) tags.push(phoenixOk ? `불사조의 모루로 +${phoenixLv} 복구` : '무기가 영원히 사라집니다');
      if (c.outcome === 'down' && isArmed(this.core.state, 'protect')) tags.push('강화 보호석이 막아 줍니다');
      const tagText = label(this, 0, -ch / 2 + 190, tags.join('\n'), PORTRAIT ? 17 : 15, C.mute, { weight: 700, origin: [0.5, 0], align: 'center', wrap: cw - 30, lineSpacing: 6 });
      const pick = new Button(this, 0, ch / 2 - 50, cw - 40, PORTRAIT ? 66 : 56, '이 운명으로', { variant: c.level === null && !phoenixOk ? 'danger' : 'gold', size: PORTRAIT ? 22 : 18, onClick: () => this.chooseSplit(i as 0 | 1) });
      card.add([g, name, lvText, tagText, pick]);
      card.setScale(0.8).setAlpha(0);
      this.tweens.add({ targets: card, scale: 1, alpha: 1, delay: 150 + i * 220, duration: 320, ease: 'Back.easeOut' });
      layer.add(card);
    });
  }

  private chooseSplit(index: 0 | 1) {
    const r = this.core.dispatch({ type: 'CHOOSE_SPLIT', index });
    this.splitLayer?.destroy(true);
    this.splitLayer = null;
    if (r.type !== 'enhanced') {
      this.animating = false;
      this.refresh();
      return;
    }
    this.selectedId = r.result.weaponBefore.id;
    this.playResult(r.result);
  }

  // ───────────────────────── end of the day
  /** End the day: the evening screen (night gamble, paying rent early, or sleeping). */
  private openEvening() {
    if (this.animating || this.leaving || this.core.state.pendingSplit) return;
    this.sfx.click();
    // the evening screen explains the night itself: no need for the "next day" hint any more
    if (!isTutorialDone(this.core.state, 'coachDay')) this.core.dispatch({ type: 'COMPLETE_TUTORIAL', id: 'coachDay' });
    this.scene.launch('Evening');
    this.scene.pause();
  }

  /** The king's visit this morning, announced once. */
  /**
   * 상인 모르의 방문 대화 (user 2026-11-27): the shop introduction on his first visit ever, a short
   * greeting on every visit after that. Plays over the paused forge; the shop button glows afterwards.
   */
  private merchantTalk() {
    const s = this.core.state;
    if (this.leaving || !merchantTalkDue(s)) return;
    this.sfx.cue('MRC-01');
    const first = !this.core.hasSeen(MERCHANT_FIRST_SEEN_ID);
    // visits 4–7: the secret passage to the king (2026-12-01); the first visit still introduces the shop
    const plot = first ? undefined : MERCHANT_PLOT[merchantVisitNo(s)];
    const lines = first ? MERCHANT_FIRST : plot ?? MERCHANT_GREETINGS[merchantGreeting(s)];
    this.core.dispatch({ type: 'MERCHANT_TALKED' }); // once a visit, even if the page is closed mid-talk
    const data: StoryData = {
      next: 'Forge',
      lines,
      overlay: true,
      morning: true,
      seenId: first ? MERCHANT_FIRST_SEEN_ID : undefined,
      onDone: () =>
        this.time.delayedCall(350, () => {
          if (!this.shopBtn.visible) return;
          this.tweens.add({ targets: this.shopBtn, scale: 1.12, duration: 300, yoyo: true, repeat: 3, ease: 'Sine.easeInOut', onComplete: () => this.shopBtn.setScale(1) });
        }),
    };
    this.scene.launch('Story', data);
    this.scene.bringToTop('Story');
    this.scene.pause();
  }

  /** The cursed weapon the last rent brought, told after the 하사품 pick. */
  private cursedGift: { line: SpecialLine; waits: boolean } | null = null;
  /** The king is here (his rent notice, the 하사품 and the cursed weapon): his music keeps playing. */
  private kingVisit = false;

  /** The king has left: the forge's own music again. */
  private kingGone() {
    if (!this.kingVisit) return;
    // the 5th paid visit: before he leaves, the king's mercy — fresh weapons at +10 from now on (once a save)
    if (freshLevel(this.core.state) > 0 && !this.core.hasSeen(KING_GRADE_SEEN_ID) && !this.leaving) {
      this.core.markSeen(KING_GRADE_SEEN_ID);
      const data: StoryData = { next: 'Forge', lines: KING_GRADE_LINES, overlay: true, morning: true, kingPresent: true, onDone: () => {
        this.refresh();
        this.kingGone();
      } };
      this.scene.launch('Story', data);
      this.scene.bringToTop('Story');
      this.scene.pause();
      return;
    }
    this.kingVisit = false;
    setMusic(rentDueDay(this.core.state) - this.core.state.day <= 1 ? 'BGM-03' : 'BGM-02');
  }

  private announceRent() {
    const n = this.core.lastRentNotice;
    if (!n) return;
    if (!n.mercy && !n.lifeLost) this.sfx.cue('KNG-03');
    this.core.lastRentNotice = null;
    this.cursedGift = n.cursed ? { line: n.cursed, waits: !!n.cursedWaits } : null;
    if (!n.lifeLost) {
      this.kingVisit = true;
      setMusic('BGM-05');
    }
    this.openModal({
      kind: 'confirm',
      danger: !!n.mercy,
      title: '왕이 세금을 걷으러 왔다',
      body: n.mercy
        ? `DAY ${n.day} 세금 ${n.amount.toLocaleString()}G를 낼 골드가 없었다.\n왕의 자비로 이번 한 번만 넘어간다. 다음엔 없다.\n다음 방문: DAY ${rentDueDay(this.core.state)} · ${rentTotal(this.core.state, rentDueDay(this.core.state)).toLocaleString()}G`
        : `${rentPaidLine(n)}\n못 내는 날엔 대장간을 잃는다.${n.day >= WEALTH.fromDay ? '\n(재산세는 기본 세금의 2배까지, 가진 만큼만 걷는다)' : ''}\n다음 방문: DAY ${rentDueDay(this.core.state)} · ${rentTotal(this.core.state, rentDueDay(this.core.state)).toLocaleString()}G${this.godHammerNote()}`,
      confirmLabel: '알겠다',
      cancelLabel: '닫기',
      onConfirm: () => this.time.delayedCall(150, () => this.kingPerkTalk()),
      onCancel: () => this.time.delayedCall(150, () => this.kingPerkTalk()),
    });
  }

  /**
   * 왕의 하사품 (user 2026-11-27): after a paid rent the king talks (the full explanation the first time,
   * a short line after that), then the three cards come up.
   */
  private kingPerkTalk() {
    const o = this.core.state.perkOffer;
    if (this.leaving) return;
    // no cards this visit: the cursed weapon (if any) came at once
    if (!o) return this.kingCursedTalk();
    const first = !this.core.hasSeen(KING_PERK_SEEN_ID);
    const data: StoryData = {
      next: 'Forge',
      lines: first ? KING_PERK_FIRST : KING_PERK_SHORT[o.rentNo % KING_PERK_SHORT.length],
      overlay: true,
      morning: true,
      seenId: first ? KING_PERK_SEEN_ID : undefined,
      onDone: () => this.time.delayedCall(120, () => this.openPerks()),
    };
    this.scene.launch('Story', data);
    this.scene.bringToTop('Story');
    this.scene.pause();
  }

  /** The king's cursed weapon of this visit, now on the rack (or waiting for room). */
  private kingCursedTalk() {
    const gift = this.cursedGift;
    this.cursedGift = null;
    if (!gift || this.leaving) return this.kingGone();
    const first = !this.core.hasSeen(KING_CURSED_SEEN_ID);
    if (first) this.core.markSeen(KING_CURSED_SEEN_ID);
    const waits = (this.core.state.cursedPending ?? []).length > 0;
    const data: StoryData = { next: 'Forge', lines: kingCursedLines(gift.line, first, waits), overlay: true, morning: true, onDone: () => {
      this.refresh();
      this.kingGone();
    } };
    this.scene.launch('Story', data);
    this.scene.bringToTop('Story');
    this.scene.pause();
  }

  /** The three 하사품 cards over the blurred forge. */
  private openPerks() {
    if (!this.core.state.perkOffer || this.leaving || this.scene.isActive('Perk')) return;
    const data: PerkData = {
      returnTo: 'Forge',
      onDone: () => {
        this.refresh();
        // 왕의 저주받은 무기 (odd-numbered rents): handed over after the 하사품 pick (user 2026-11-30)
        this.time.delayedCall(150, () => this.kingCursedTalk());
      },
    };
    this.scene.launch('Perk', data);
    this.scene.bringToTop('Perk');
    this.scene.pause();
  }
}
