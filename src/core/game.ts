// GameStateManager (§24): owns the current state, applies actions, saves after every change,
// then notifies the presentation layer. Phaser never mutates state directly.
import { createRun } from './state/initial';
import type { EnhanceCandidate, GameOverSummary, GameState, Records, RentNotice, Weapon } from './state/types';
import { SaveManager, type LoadSource, type StorageLike } from './save/save';
import { beginSplit, chooseSplit, enhance, type EnhanceOptions, type EnhanceResult, type SplitBlock } from './systems/enhancement';
import { buyWeapon, equip, grantDaily, type GrantResult, type WeaponBuyBlock } from './systems/weapons';
import { drainStamina, fateSplitLeft, staminaLeft } from './systems/forgeSkills';
import { buyNode, resetTree, treeEffects, type NodeBuyBlock, type TreeResetBlock } from './systems/skillTree';
import { collectRent } from './systems/rent';
import { pickPerk, rerollPerks, type PerkBlock } from './systems/rentPerks';
import { markMerchantTalk, merchantTalkDue } from './systems/merchantTalk';
import { godHammer, toggleGodHammer, type GodHammerBlock } from './systems/godHammer';
import { playCard, playWeaponCard, type CardBlock, type CardFace, type WeaponCardBlock } from './systems/cards';
import { buy, consume, itemCount, openMerchant, sell, toggleArmed, undoEnhance, type BuyBlock, type SellBlock, type UndoBlock } from './systems/economy';
import type { EnhanceItem, ItemId } from '../config/economy';
import { learn, resetSkills, type LearnBlock, type ResetBlock } from './systems/skills';
import { completeTutorial, type TutorialId } from './systems/tutorial';
import { loseGamble, sleep, startNight, winGamble, type NightBlock, type NightReport, type NightWeapon } from './systems/daynight';
import { randomSeed } from './rng';
import { codexKey } from '../config/swordNames';
import { SPECIAL_FORMS } from '../config/specialWeapons';
import { NIGHT_ARENA, ROULETTE_FROM_DAY } from '../config/economy';
import { endPrologue, inPrologue } from './systems/prologue';
import { tonightsRivals, type Doppelganger } from './systems/doppelganger';
import { collectLoan, playRescue, takeLoan, type LoanNotice } from './systems/gambler';
import { clearStage, enterStage, failStage, fatMul, retreatStage, stageSummons, stageWaves, type StageBlock, counterMul } from './systems/stages';
import type { StageDef } from '../config/stages';

export type Action =
  | { type: 'ENHANCE'; weaponId: string; confirmLast?: boolean; rhythm?: boolean }
  | { type: 'EQUIP'; weaponId: string }
  | { type: 'COMPLETE_TUTORIAL'; id: TutorialId }
  | { type: 'START_NIGHT' }
  /** 왕성 잠입 (2026-12-01): enter today's stage, then how it ended. */
  | { type: 'STAGE_ENTER'; weaponId?: string }
  | { type: 'STAGE_CLEAR'; id: string; weaponId?: string }
  /** 후퇴 (2026-12-07): no 진격 tonight after all. */
  | { type: 'STAGE_RETREAT' }
  | { type: 'STAGE_FAIL'; weaponId: string }
  | ({ type: 'NIGHT_WON'; xp: number } & NightReport)
  | ({ type: 'NIGHT_LOST'; reason: 'death' | 'abandon' } & NightReport)
  /** freshStart: the lobby's 처음부터 하기 — every cutscene and tip plays again as on the first run (2026-11-30). */
  | { type: 'NEW_RUN'; seed?: number; freshStart?: boolean }
  /** The character picked at the start of a run (2026-11-30). */
  | { type: 'SET_HERO'; hero: import('../config/heroes').HeroId }
  | { type: 'SELL'; weaponId: string }
  | { type: 'BUY_WEAPON' }
  | { type: 'BUY'; item: ItemId }
  | { type: 'TOGGLE_ITEM'; item: EnhanceItem }
  | { type: 'UNDO_ENHANCE' }
  | { type: 'USE_REVIVE' }
  | { type: 'LEARN_SKILL'; id: string }
  | { type: 'RESET_SKILLS' }
  | { type: 'SLEEP' }
  | { type: 'TOGGLE_SPLIT' }
  /** Arm / disarm 신의 망치 for the next strike (2026-11-27). */
  | { type: 'TOGGLE_GOD_HAMMER' }
  /** The king's Russian roulette ended (2026-12-02): lived = the run comes back with this tax waived. */
  | { type: 'ROULETTE_RESULT'; lived: boolean }
  /** The weapon 불사조의 모루 protects (null: none). */
  | { type: 'SET_PHOENIX_TARGET'; weaponId: string | null }
  | { type: 'CHOOSE_SPLIT'; index: 0 | 1 }
  /** The merchant's visit dialogue has played today (it plays once a visit). */
  | { type: 'MERCHANT_TALKED' }
  /** Time spent playing the run (counted by the game while a run screen is open). */
  | { type: 'PLAY_TIME'; seconds: number }
  /** `evening`: bought from the evening screen. Stars cannot be learned in the forge (user 2026-11-27). */
  | { type: 'BUY_NODE'; id: string; evening?: boolean }
  /** 스킬 초기화 서적: forget every star, get the gold back (from the evening screen, like learning). */
  | { type: 'RESET_TREE'; evening?: boolean }
  /** 운명의 카드: the chosen card and the bet (2026-11-26; replaces paying the rent early). */
  | { type: 'CARD_BET'; pick: 0 | 1; bet: number }
  /** 운명의 무기 카드 (DAY 30+): the chosen weapons at stake. */
  | { type: 'WEAPON_CARD'; pick: 0 | 1; weaponIds: string[] }
  /** Work time passed at the forge: stamina drains (sent about once a second while the forge is open). */
  | { type: 'DRAIN_STAMINA'; seconds: number }
  /** 왕의 하사품: keep card `index` of the offer, or pay for three new ones. */
  | { type: 'PICK_PERK'; index: number }
  | { type: 'REROLL_PERKS' }
  /** The gambler's free rescue card the evening before an unpayable rent (2026-11-30). */
  | { type: 'RESCUE_BET'; pick: 0 | 1 }
  /** Borrow the missing rent from the gambler (once a run). */
  | { type: 'TAKE_LOAN' }
  /** The gambler's card-table talk played this run. */
  | { type: 'GAMBLER_INTRO' }
  /** Online duel settled by the server: the bet won (+) or lost (−). */
  | { type: 'DUEL_GOLD'; delta: number }
  /** A gift from the server (server/gifts.js): 신의 망치 charges into this run, once per id. */
  | { type: 'GIFT'; id: string; godHammer?: number; gold?: number };

export type ActionResult =
  | { type: 'enhanced'; result: EnhanceResult }
  | { type: 'blocked'; reason: SplitBlock | 'split-pending' }
  | { type: 'splitPending'; candidates: [EnhanceCandidate, EnhanceCandidate] }
  | { type: 'nightStarted'; weapon: NightWeapon; lineup: Doppelganger[] }
  | { type: 'nightBlocked'; reason: NightBlock }
  | { type: 'stageEntered'; stage: StageDef; weapon: Weapon; waves: Doppelganger[][]; summons: Doppelganger[][]; mul: number; /** 살찐 왕 */ fat: number }
  | { type: 'stageBlocked'; reason: StageBlock }
  | { type: 'stageCleared'; reward: Partial<Record<ItemId, number>>; gold: number; streak: number; streakStones: number; canAdvance: boolean; kingSlain: boolean }
  | { type: 'stageFailed'; levelBefore: number | null; levelAfter: number | null }
  | { type: 'nightWon'; day: number; levelBefore: number; level: number; levelsGained: number; granted: number; cleared: boolean; goldBefore: number; goldAfter: number; gameOver: GameOverSummary | null }
  | { type: 'nightLost'; livesLeft: number; gameOver: GameOverSummary | null; prologue?: boolean; goldBefore?: number; goldAfter?: number }
  | { type: 'slept'; day: number; rent: RentNotice | null; gameOver: GameOverSummary | null }
  | { type: 'sleepBlocked' }
  | { type: 'nodeBought'; id: string; cost: number }
  | { type: 'nodeBlocked'; reason: NodeBuyBlock }
  | { type: 'cardPlayed'; win: boolean; faces: [CardFace, CardFace]; bet: number; payout: number; goldBefore: number; goldAfter: number }
  | { type: 'cardBlocked'; reason: CardBlock }
  | { type: 'weaponCardPlayed'; win: boolean; faces: [CardFace, CardFace]; count: number }
  | { type: 'rescuePlayed'; win: boolean; faces: [CardFace, CardFace]; gift: number; losses: number; over: boolean }
  | { type: 'loanTaken'; amount: number; dueDay: number }
  | { type: 'weaponCardBlocked'; reason: WeaponCardBlock }
  | { type: 'drained'; left: number; secondWind: number }
  | { type: 'sold'; price: number }
  | { type: 'sellBlocked'; reason: SellBlock | 'prologue' }
  | { type: 'weaponBought'; weapon: Weapon; price: number }
  | { type: 'weaponBuyBlocked'; reason: WeaponBuyBlock | 'prologue' }
  | { type: 'bought'; item: ItemId }
  | { type: 'buyBlocked'; reason: BuyBlock }
  | { type: 'undone'; weapon: Weapon }
  | { type: 'undoBlocked'; reason: UndoBlock }
  | { type: 'revived' }
  | { type: 'noRevive' }
  | { type: 'learned'; id: string }
  | { type: 'learnBlocked'; reason: LearnBlock }
  | { type: 'godHammerBlocked'; reason: GodHammerBlock }
  | { type: 'skillsReset'; refunded: number }
  | { type: 'resetBlocked'; reason: ResetBlock }
  | { type: 'treeReset'; refunded: number }
  | { type: 'treeResetBlocked'; reason: TreeResetBlock }
  | { type: 'perkPicked'; id: string; level: number }
  | { type: 'perksRerolled'; cost: number }
  | { type: 'perkBlocked'; reason: PerkBlock }
  | { type: 'ok' };

export interface GameEvents {
  changed: GameState;
  enhanced: EnhanceResult;
}

/** Something the forge should tell the player once after loading. */
export type LoadNotice = { kind: 'abandoned'; livesLeft: number } | { kind: 'gameOver'; summary: GameOverSummary };

type Listener<K extends keyof GameEvents> = (payload: GameEvents[K]) => void;
type AnyListener = (payload: unknown) => void;

export class GameCore {
  state: GameState;
  records: Records;
  readonly loadedFrom: LoadSource;
  /** True once after loading from the backup save; the UI clears it after telling the player. */
  recoveredFromCorruption: boolean;
  /** Weapons handed out by the most recent daily grant in this session (for a "you received" notice). */
  lastGrant: Weapon[] = [];
  /** Deliveries that did not fit this morning and were sold at the +0 price. */
  lastOverflow = { count: 0, gold: 0 };
  notice: LoadNotice | null = null;
  private readonly save: SaveManager;
  private listeners = new Map<keyof GameEvents, Set<AnyListener>>();

  constructor(storage: StorageLike, seed: number = randomSeed()) {
    this.save = new SaveManager(storage);
    const loaded = this.save.loadRun();
    this.loadedFrom = loaded.source;
    this.recoveredFromCorruption = loaded.recovered;
    this.records = this.save.loadRecords();
    this.state = loaded.state ?? this.startRun(seed);
    // The arena was removed (2026-11-27): a save left in the middle of a fight goes back to that evening,
    // with nothing lost, instead of counting as a lost night.
    if (this.state.phase === 'night' && !NIGHT_ARENA.enabled && !inPrologue(this.state)) {
      const snap = this.state.nightSnapshot;
      this.state = snap ? { ...(snap as GameState), nightSnapshot: null } : { ...this.state, phase: 'day', nightSnapshot: null };
      this.commit(this.state);
    }
    // §25: closing the game during a night must not dodge the outcome. It counts as a lost night.
    if (this.state.phase === 'night') {
      if (inPrologue(this.state)) {
        const g = endPrologue(this.state);
        this.commit(g.state);
        return;
      }
      const r = this.loseNight({ kills: 0, seconds: 0 });
      this.notice = r.gameOver ? { kind: 'gameOver', summary: r.gameOver } : { kind: 'abandoned', livesLeft: this.state.lives };
      return;
    }
    // 진격 lives only inside one sitting: a reload ends the night's run of stages (2026-12-07)
    if (this.state.stages?.advanceDay !== undefined) this.commit(retreatStage(this.state));
    // Today's weapons (once per day), Morr, and the king's rent (once per visit).
    const over = this.morning(this.state);
    if (over) this.notice = { kind: 'gameOver', summary: over };
  }

  /** Morning: today's free weapons (once per day), Morr's shelf on visiting days, the king's rent. */
  private beginDay(state: GameState): GrantResult & { rent: RentNotice | null; loan: LoanNotice | null } {
    const newDay = !state.grantedDays.includes(state.day);
    const grant = grantDaily(state);
    // 아침 보호석 (skill tree): stones every new morning
    const stones = newDay ? treeEffects(grant.state).morningStones : 0;
    if (stones > 0) grant.state = { ...grant.state, items: { ...grant.state.items, protect: (grant.state.items.protect ?? 0) + stones } };
    // 이웃의 덤 (왕의 하사품): gold every new morning
    const gift = newDay ? treeEffects(grant.state).morningGold : 0;
    if (gift > 0) grant.state = { ...grant.state, gold: grant.state.gold + gift };
    const rent = collectRent(openMerchant(grant.state));
    // the gambler's loan comes due (2026-11-30)
    const loan = collectLoan(rent.state);
    this.lastLoanNotice = loan.notice;
    return { ...grant, state: loan.state, rent: rent.notice, loan: loan.notice };
  }

  /** The gambler took his loan back this morning (for the forge to tell once). */
  lastLoanNotice: LoanNotice | null = null;

  /** The last run that ended with the king slain (the ranking keeps its final record). */
  lastThrone: GameOverSummary['throne'] | null = null;

  /** The king's visit this morning, if he came (for the forge to announce once). */
  lastRentNotice: RentNotice | null = null;
  /**
   * The unpaid visit that just ended the run (for the king's wrath scene), else null. Kept apart from
   * lastRentNotice, which is cleared so the new run starts clean (bug 2026-11-26: the wrath never played).
   */
  gameOverRent: RentNotice | null = null;
  /** The gambler's loan that went unpaid and ended the run (its own game-over screen, 2026-11-30), else null. */
  gameOverLoan: LoanNotice | null = null;
  /**
   * The king's Russian roulette (2026-12-02): when an unpaid tax ends a run on DAY 20 or later (once a run),
   * the run as it stood that morning, lives back and the tax waived, waiting for the roulette's result.
   * Kept in memory only: closing the game on the game-over screen gives the chance up.
   */
  rouletteOffer: { revive: GameState } | null = null;

  /**
   * Start a morning and save it. Unpaid rent can take the last life: then the run ends here and a fresh
   * one begins; the summary is returned so the caller can show the game-over screen.
   */
  private morning(state: GameState): GameOverSummary | null {
    const g = this.beginDay(state);
    this.lastGrant = g.granted;
    this.lastOverflow = { count: g.overflow, gold: g.overflowGold };
    this.lastRentNotice = g.rent;
    this.gameOverRent = null;
    this.gameOverLoan = null;
    this.rouletteOffer = null;
    // the king is dead and the tax-free days are over: the run ends in triumph with its final record (2026-12-07)
    const ks = g.state.kingSlain;
    if (ks && g.state.day >= ks.endDay) {
      this.gameOverRent = null;
      const s = g.state.stats;
      const summary: GameOverSummary = {
        day: g.state.day,
        bestLevel: s.bestLevel,
        kills: s.kills,
        bossesKilled: s.bossesKilled,
        nightSeconds: s.nightSeconds,
        playSeconds: Math.round(g.state.playSeconds ?? 0),
        goldEarned: s.goldEarned,
        // never below the sword that slew the king
        throne: { killDay: ks.day, level: Math.max(s.bestLevel, ks.level), weapon: ks.weapon },
      };
      this.lastThrone = summary.throne!;
      this.save.clearRun();
      this.lastRentNotice = null;
      const fresh = this.beginDay(this.startRun(randomSeed(), g.state.tutorials));
      this.lastGrant = fresh.granted;
      this.commit(fresh.state);
      return summary;
    }
    if (g.state.lives <= 0) {
      this.gameOverRent = g.rent?.lifeLost ? g.rent : null;
      if (this.gameOverRent && g.state.day >= ROULETTE_FROM_DAY && !g.state.rouletteUsed) {
        const waived: RentNotice = { ...this.gameOverRent, lifeLost: false, mercy: true };
        this.rouletteOffer = { revive: { ...g.state, lives: Math.max(1, state.lives), rouletteUsed: true, lastRent: waived } };
      }
      // the king first: an unpaid rent the same morning is his scene
      this.gameOverLoan = !this.gameOverRent && g.loan && !g.loan.paid ? g.loan : null;
      const s = g.state.stats;
      const summary: GameOverSummary = {
        day: g.state.day,
        bestLevel: s.bestLevel,
        kills: s.kills,
        bossesKilled: s.bossesKilled,
        nightSeconds: s.nightSeconds,
        playSeconds: Math.round(g.state.playSeconds ?? 0),
        goldEarned: s.goldEarned,
      };
      this.save.clearRun();
      this.lastRentNotice = null; // the game-over screen tells it; the new run starts clean
      const fresh = this.beginDay(this.startRun(randomSeed(), g.state.tutorials));
      this.lastGrant = fresh.granted;
      this.commit(fresh.state);
      return summary;
    }
    this.commit(g.state);
    return null;
  }

  /** Lost (or abandoned) night gamble: half the gold, then the next morning. */
  private loseNight(report: NightReport): { goldBefore: number; goldAfter: number; gameOver: GameOverSummary | null } {
    const r = loseGamble(this.state, report);
    this.addRecords({ kills: report.kills, deaths: 1 });
    return { goldBefore: r.goldBefore, goldAfter: r.goldAfter, gameOver: this.morning(r.state) };
  }

  /** A fresh run. Tutorial progress is knowledge, not run state, so it carries over. */
  private startRun(seed: number, tutorials: GameState['tutorials'] = {}): GameState {
    this.records = { ...this.records, runs: this.records.runs + 1 };
    this.save.saveRecords(this.records);
    return { ...createRun(seed), tutorials: { ...tutorials } };
  }

  on<K extends keyof GameEvents>(event: K, fn: Listener<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) this.listeners.set(event, (set = new Set()));
    const f = fn as AnyListener;
    set.add(f);
    return () => {
      set.delete(f);
    };
  }

  private emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]) {
    this.listeners.get(event)?.forEach((fn) => fn(payload));
  }

  /** Replace state and persist immediately (§6.4 step 5, §25). */
  private commit(next: GameState) {
    this.state = next;
    this.save.saveRun(next);
    this.noteForged(next);
    if (next.stats.bestLevel > this.records.bestLevel || next.day > this.records.bestDay) {
      this.records = {
        ...this.records,
        bestLevel: Math.max(this.records.bestLevel, next.stats.bestLevel),
        bestDay: Math.max(this.records.bestDay, next.day),
      };
      this.save.saveRecords(this.records);
    }
  }

  /** 무기 도감: every sword form held is remembered for good (records survive game over). */
  private noteForged(s: GameState) {
    const have = new Set(this.records.forged ?? []);
    // the king's cursed weapons have a form per level, kept as "dog:12" (2026-11-30)
    const add = s.weapons
      .filter((w) => w.cls === 'sword')
      .map((w) => (w.special ? `${w.special}:${Math.min(SPECIAL_FORMS[w.special].length - 1, w.level)}` : codexKey(w.element, w.level)))
      .filter((k) => !have.has(k));
    if (!add.length) return;
    this.records = { ...this.records, forged: [...have, ...new Set(add)] };
    this.save.saveRecords(this.records);
  }

  /** Remember a watched cutscene (records survive game over, like the intro flag). */
  markSeen(id: string) {
    if (this.records.seen.includes(id)) return;
    this.records = { ...this.records, seen: [...this.records.seen, id] };
    this.save.saveRecords(this.records);
  }

  hasSeen(id: string): boolean {
    return this.records.seen.includes(id);
  }

  private addRecords(p: Partial<Pick<Records, 'kills' | 'deaths'>>) {
    this.records = { ...this.records, kills: this.records.kills + (p.kills ?? 0), deaths: this.records.deaths + (p.deaths ?? 0) };
    this.save.saveRecords(this.records);
  }

  dispatch(action: Action): ActionResult {
    switch (action.type) {
      case 'ENHANCE': {
        if (this.state.phase !== 'day') return { type: 'ok' };
        if (this.state.pendingSplit) return { type: 'blocked', reason: 'split-pending' };
        const opts: EnhanceOptions = { confirmLast: action.confirmLast, rhythm: action.rhythm, force: inPrologue(this.state) ? 'destroy' : undefined };
        // 운명 분열 switched on: pay, roll two, and wait for the pick
        if (this.state.splitArmed && !opts.force) {
          const s = beginSplit(this.state, action.weaponId, opts);
          if (!s.ok) return { type: 'blocked', reason: s.blocked };
          this.commit(s.state);
          this.emit('changed', this.state);
          return { type: 'splitPending', candidates: s.candidates };
        }
        const attempt = enhance(this.state, action.weaponId, opts);
        if (!attempt.ok) return { type: 'blocked', reason: attempt.blocked };
        this.commit(attempt.state); // saved before any animation starts
        this.emit('enhanced', attempt.result);
        this.emit('changed', this.state);
        return { type: 'enhanced', result: attempt.result };
      }
      case 'EQUIP': {
        this.commit(equip(this.state, action.weaponId));
        this.emit('changed', this.state);
        return { type: 'ok' };
      }
      case 'COMPLETE_TUTORIAL': {
        this.commit(completeTutorial(this.state, action.id));
        this.emit('changed', this.state);
        return { type: 'ok' };
      }
      case 'STAGE_ENTER': {
        if (this.state.pendingSplit) return { type: 'stageBlocked', reason: 'night' };
        const r = enterStage({ ...this.state, lastEnhance: null }, action.weaponId);
        if (!r.ok) return { type: 'stageBlocked', reason: r.reason };
        this.commit(r.state);
        this.emit('changed', this.state);
        const fat = fatMul(this.state, r.stage);
        return { type: 'stageEntered', stage: r.stage, weapon: r.weapon, waves: stageWaves(r.stage, fat), summons: stageSummons(r.stage, fat), mul: counterMul(r.stage, r.weapon), fat };
      }
      case 'STAGE_CLEAR': {
        const r = clearStage(this.state, action.id, action.weaponId);
        this.commit(r.state);
        this.emit('changed', this.state);
        return { type: 'stageCleared', reward: r.reward, gold: r.gold, streak: r.streak, streakStones: r.streakStones, canAdvance: r.canAdvance, kingSlain: r.kingSlain };
      }
      case 'STAGE_RETREAT': {
        this.commit(retreatStage(this.state));
        this.emit('changed', this.state);
        return { type: 'ok' };
      }
      case 'STAGE_FAIL': {
        const r = failStage(this.state, action.weaponId);
        this.commit(r.state);
        this.emit('changed', this.state);
        return { type: 'stageFailed', levelBefore: r.levelBefore, levelAfter: r.levelAfter };
      }
      case 'START_NIGHT': {
        if (this.state.pendingSplit) return { type: 'nightBlocked', reason: 'not-day' };
        // Night is a new action: the time stone can no longer undo the day's last attempt.
        const r = startNight({ ...this.state, lastEnhance: null });
        if (!r.ok) return { type: 'nightBlocked', reason: r.reason };
        // Tonight's rivals come from the saved RNG (after the snapshot): the same ones the preview showed.
        const g = tonightsRivals(r.state);
        this.commit({ ...r.state, rng: g.rng }); // phase 'night' is on disk before the fight begins
        return { type: 'nightStarted', weapon: r.weapon, lineup: g.lineup };
      }
      case 'NIGHT_WON': {
        if (this.state.phase !== 'night') return { type: 'ok' };
        const r = winGamble(this.state, action);
        this.addRecords({ kills: action.kills });
        const over = this.morning(r.state);
        this.emit('changed', this.state);
        return {
          type: 'nightWon',
          day: this.state.day,
          levelBefore: r.levelBefore,
          level: this.state.player.level,
          levelsGained: r.levelsGained,
          granted: this.lastGrant.length,
          cleared: r.cleared,
          goldBefore: r.goldBefore,
          goldAfter: r.state.gold,
          gameOver: over,
        };
      }
      case 'SLEEP': {
        // the night is optional: go straight to the next morning
        if (this.state.phase !== 'day' || this.state.pendingSplit) return { type: 'ok' };
        if (inPrologue(this.state)) return { type: 'sleepBlocked' };
        const over = this.morning(sleep(this.state));
        this.emit('changed', this.state);
        // a run ended by unpaid rent reports that visit (the wrath scene shows it)
        return { type: 'slept', day: this.state.day, rent: over ? this.gameOverRent : this.lastRentNotice, gameOver: over };
      }
      case 'GIFT': {
        const taken = this.records.gifts ?? [];
        if (!action.id || taken.includes(action.id)) return { type: 'ok' };
        const n = Math.max(0, Math.min(99, Math.floor(action.godHammer ?? 0)));
        const g = godHammer(this.state);
        this.records = { ...this.records, gifts: [...taken, action.id] };
        this.save.saveRecords(this.records);
        const gold = Math.max(0, Math.min(1e13, Math.floor(action.gold ?? 0)));
        if (n > 0 || gold > 0) this.commit({ ...this.state, gold: this.state.gold + gold, godHammer: n > 0 ? { ...g, charges: g.charges + n } : this.state.godHammer });
        this.emit('changed', this.state);
        return { type: 'ok' };
      }
      case 'DUEL_GOLD': {
        const delta = Math.trunc(action.delta);
        if (!Number.isFinite(delta) || delta === 0) return { type: 'ok' };
        this.commit({ ...this.state, gold: Math.max(0, this.state.gold + delta) });
        this.emit('changed', this.state);
        return { type: 'ok' };
      }
      case 'DRAIN_STAMINA': {
        if (this.state.phase !== 'day') return { type: 'drained', left: staminaLeft(this.state), secondWind: 0 };
        const d = drainStamina(this.state, action.seconds);
        // saved, but no 'changed': the forge animates the bar itself and must not rebuild every second
        if (d.state !== this.state) this.commit(d.state);
        return { type: 'drained', left: staminaLeft(this.state), secondWind: d.secondWind };
      }
      case 'CARD_BET': {
        const goldBefore = this.state.gold;
        const r = playCard(this.state, action.pick, action.bet);
        if (!r.ok) return { type: 'cardBlocked', reason: r.reason };
        this.commit(r.state); // saved before the card turns
        this.emit('changed', this.state);
        return { type: 'cardPlayed', win: r.win, faces: r.faces, bet: action.bet, payout: r.payout, goldBefore, goldAfter: this.state.gold };
      }
      case 'RESCUE_BET': {
        const r = playRescue(this.state, action.pick);
        if (!r.ok) return { type: 'ok' };
        this.commit(r.state); // saved before the card turns
        this.emit('changed', this.state);
        return { type: 'rescuePlayed', win: r.win, faces: r.faces, gift: r.gift, losses: r.losses, over: r.over };
      }
      case 'GAMBLER_INTRO': {
        this.commit({ ...this.state, gamblerIntro: true });
        return { type: 'ok' };
      }
      case 'TAKE_LOAN': {
        const r = takeLoan(this.state);
        if (!r.ok) return { type: 'ok' };
        this.commit(r.state);
        this.emit('changed', this.state);
        return { type: 'loanTaken', amount: r.amount, dueDay: r.dueDay };
      }
      case 'WEAPON_CARD': {
        if (this.state.pendingSplit) return { type: 'weaponCardBlocked', reason: 'night' };
        const r = playWeaponCard(this.state, action.pick, action.weaponIds);
        if (!r.ok) return { type: 'weaponCardBlocked', reason: r.reason };
        this.commit(r.state); // saved before the card turns
        this.emit('changed', this.state);
        return { type: 'weaponCardPlayed', win: r.win, faces: r.faces, count: r.count };
      }
      case 'TOGGLE_SPLIT': {
        if (this.state.phase !== 'day' || this.state.pendingSplit) return { type: 'ok' };
        if (!this.state.splitArmed && fateSplitLeft(this.state) <= 0) return { type: 'ok' };
        // 운명 분열 and 신의 망치 never share a strike: arming one disarms the other
        const g = this.state.godHammer;
        this.commit({ ...this.state, splitArmed: !this.state.splitArmed, ...(g?.armed && !this.state.splitArmed ? { godHammer: { ...g, armed: false } } : {}) });
        this.emit('changed', this.state);
        return { type: 'ok' };
      }
      case 'ROULETTE_RESULT': {
        const offer = this.rouletteOffer;
        this.rouletteOffer = null;
        if (!offer || !action.lived) return { type: 'noRevive' };
        // the fresh run started at the game over is dropped; the old one goes on, the tax forgiven
        this.lastRentNotice = null;
        this.gameOverRent = null;
        this.commit(offer.revive);
        this.emit('changed', this.state);
        return { type: 'revived' };
      }
      case 'TOGGLE_GOD_HAMMER': {
        if (this.state.pendingSplit) return { type: 'godHammerBlocked', reason: 'split' };
        const r = toggleGodHammer(this.state);
        if (!r.ok) return { type: 'godHammerBlocked', reason: r.reason };
        this.commit(r.state);
        this.emit('changed', this.state);
        return { type: 'ok' };
      }
      case 'SET_PHOENIX_TARGET': {
        const id = action.weaponId;
        if (id !== null && !this.state.weapons.some((w) => w.id === id)) return { type: 'ok' };
        this.commit({ ...this.state, phoenixTarget: id });
        this.emit('changed', this.state);
        return { type: 'ok' };
      }
      case 'CHOOSE_SPLIT': {
        const r = chooseSplit(this.state, action.index);
        if (!r.ok) return { type: 'ok' };
        this.commit(r.state);
        this.emit('enhanced', r.result);
        this.emit('changed', this.state);
        return { type: 'enhanced', result: r.result };
      }
      case 'PLAY_TIME': {
        // at most a minute per report, so a sleeping tab or a clock jump cannot add hours
        const sec = Math.max(0, Math.min(60, Number(action.seconds) || 0));
        if (sec > 0) this.commit({ ...this.state, playSeconds: (this.state.playSeconds ?? 0) + sec });
        return { type: 'ok' };
      }
      case 'MERCHANT_TALKED': {
        if (!merchantTalkDue(this.state)) return { type: 'ok' };
        this.commit(markMerchantTalk(this.state));
        return { type: 'ok' };
      }
      case 'PICK_PERK': {
        const r = pickPerk(this.state, action.index);
        if (!r.ok) return { type: 'perkBlocked', reason: r.reason };
        this.commit(r.state);
        this.emit('changed', this.state);
        return { type: 'perkPicked', id: r.id, level: r.level };
      }
      case 'REROLL_PERKS': {
        const r = rerollPerks(this.state);
        if (!r.ok) return { type: 'perkBlocked', reason: r.reason };
        this.commit(r.state);
        this.emit('changed', this.state);
        return { type: 'perksRerolled', cost: r.cost };
      }
      case 'RESET_TREE': {
        const r = resetTree(this.state, action.evening === true);
        if (!r.ok) return { type: 'treeResetBlocked', reason: r.reason };
        this.commit(r.state);
        this.emit('changed', this.state);
        return { type: 'treeReset', refunded: r.refunded };
      }
      case 'BUY_NODE': {
        const r = buyNode(this.state, action.id, action.evening === true);
        if (!r.ok) return { type: 'nodeBlocked', reason: r.reason };
        this.commit(r.state);
        this.emit('changed', this.state);
        return { type: 'nodeBought', id: action.id, cost: r.cost };
      }
      case 'NIGHT_LOST': {
        if (this.state.phase !== 'night') return { type: 'ok' };
        if (inPrologue(this.state)) {
          // the scripted first defeat: no life lost, DAY 1 again with three new weapons
          const g = endPrologue(this.state);
          this.lastGrant = g.granted;
          this.lastOverflow = { count: g.overflow, gold: g.overflowGold };
          this.commit(g.state);
          this.emit('changed', this.state);
          return { type: 'nightLost', livesLeft: this.state.lives, gameOver: null, prologue: true };
        }
        const r = this.loseNight(action);
        this.emit('changed', this.state);
        return { type: 'nightLost', livesLeft: this.state.lives, gameOver: r.gameOver, goldBefore: r.goldBefore, goldAfter: r.goldAfter };
      }
      case 'SET_HERO': {
        this.commit({ ...this.state, hero: action.hero });
        this.emit('changed', this.state);
        return { type: 'ok' };
      }
      case 'NEW_RUN': {
        this.save.clearRun();
        if (action.freshStart) {
          this.records = { ...this.records, seen: [] };
          this.save.saveRecords(this.records);
        }
        const fresh = this.startRun(action.seed ?? randomSeed(), action.freshStart ? {} : this.state.tutorials);
        this.morning(fresh);
        this.emit('changed', this.state);
        return { type: 'ok' };
      }
      case 'BUY_WEAPON': {
        // the first-day prologue is scripted: no shopping your way out of it
        if (inPrologue(this.state)) return { type: 'weaponBuyBlocked', reason: 'prologue' };
        const r = buyWeapon(this.state);
        if (!r.ok) return { type: 'weaponBuyBlocked', reason: r.reason };
        this.commit(r.state);
        this.emit('changed', this.state);
        return { type: 'weaponBought', weapon: r.weapon, price: r.price };
      }
      case 'SELL': {
        if (inPrologue(this.state)) return { type: 'sellBlocked', reason: 'prologue' };
        const r = sell(this.state, action.weaponId);
        if (!r.ok) return { type: 'sellBlocked', reason: r.reason };
        this.commit(r.state);
        this.emit('changed', this.state);
        return { type: 'sold', price: r.price };
      }
      case 'BUY': {
        const r = buy(this.state, action.item);
        if (!r.ok) return { type: 'buyBlocked', reason: r.reason };
        this.commit(r.state);
        this.emit('changed', this.state);
        return { type: 'bought', item: action.item };
      }
      case 'TOGGLE_ITEM': {
        if (this.state.phase !== 'day') return { type: 'ok' };
        this.commit(toggleArmed(this.state, action.item));
        this.emit('changed', this.state);
        return { type: 'ok' };
      }
      case 'UNDO_ENHANCE': {
        const r = undoEnhance(this.state);
        if (!r.ok) return { type: 'undoBlocked', reason: r.reason };
        const weapon = this.state.lastEnhance!.weaponBefore;
        this.commit(r.state);
        this.emit('changed', this.state);
        return { type: 'undone', weapon };
      }
      case 'USE_REVIVE': {
        // Spent during the night. If the night is still lost later, the snapshot gives it back
        // together with everything else from the start of the night (decision #4).
        if (this.state.phase !== 'night' || itemCount(this.state, 'revive') <= 0) return { type: 'noRevive' };
        this.commit(consume(this.state, 'revive'));
        return { type: 'revived' };
      }
      case 'LEARN_SKILL': {
        const r = learn(this.state, action.id);
        if (!r.ok) return { type: 'learnBlocked', reason: r.reason };
        this.commit(r.state);
        this.emit('changed', this.state);
        return { type: 'learned', id: action.id };
      }
      case 'RESET_SKILLS': {
        const r = resetSkills(this.state);
        if (!r.ok) return { type: 'resetBlocked', reason: r.reason };
        this.commit(r.state);
        this.emit('changed', this.state);
        return { type: 'skillsReset', refunded: r.refunded };
      }
    }
  }
}
