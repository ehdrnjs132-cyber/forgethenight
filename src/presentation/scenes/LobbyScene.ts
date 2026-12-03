// Lobby (user request 2026-11-19): the screen after loading, before the forge.
// Title, account, the current run at a glance, the best weapon held, and the menu:
// continue / ranking / rules / sound / install app. (The intro video was removed on 2026-11-27.)
import Phaser from 'phaser';
import { bindMusic } from '../audio/bank';
import type { GameCore } from '../../core/game';
import { weaponDisplayName } from '../../config/swordNames';
import { ELEMENT_INFO } from '../../config/weapons';
import { STORY_SEEN_ID } from '../../config/story';
import { heroOf, needsHeroChoice } from '../../config/heroes';
import { C, H, W, label } from '../theme';
import { Button } from '../ui/button';
import { LevelBadge } from '../ui/levelBadge';
import { PORTRAIT } from '../layout';
import { glowStrength, weaponLookTexture } from '../weaponArt';
import { Sfx } from '../audio/sfx';
import { account } from '../../online/account';
import { needsGoogle, openLogin, openRanking } from '../../online/ui';
import { canOfferInstall, installApp } from '../../install';
import { ChatBox } from '../ui/chat';
import { duel } from '../../online/duel';
import { myDuelInfo } from './DuelLobbyScene';
import { hasUnseenChanges, openChangelog } from '../../online/patch';

export class LobbyScene extends Phaser.Scene {
  private core!: GameCore;
  private accountText!: Phaser.GameObjects.Text;
  private accountBtn!: Button;
  private soundBtn!: Button;
  private readonly onAccount = () => this.refreshAccount();
  /** Leaving for the duel lobby says "duel"; anywhere else says "game" (the connection stays open). */
  private toDuels = false;

  constructor() {
    super('Lobby');
  }

  create() {
    bindMusic(this, 'BGM-01', 'AMB-03');
    this.core = this.registry.get('core') as GameCore;
    this.cameras.main.fadeIn(350, 0, 0, 0);
    this.drawBackground();

    const s = this.core.state;
    // a run nobody has touched yet: "게임 시작", and nothing to restart
    const fresh = s.day === 1 && s.weapons.every((w) => w.level === 0) && (s.stats.enhanceAttempts ?? 0) === 0;

    // layout: one centred column in portrait, title+weapon left / menu right in landscape
    const colX = PORTRAIT ? W / 2 : 380;
    const menuX = PORTRAIT ? W / 2 : 960;
    const titleY = PORTRAIT ? H * 0.13 : 120;

    const title = label(this, colX, titleY, 'FORGE THE NIGHT', PORTRAIT ? 54 : 58, C.gold, { display: true, weight: 900, origin: [0.5, 0.5] });
    title.setStroke('#140a05', 8).setShadow(0, 4, '#000', 12, true, true);
    label(this, colX, titleY + (PORTRAIT ? 52 : 56), '무기를 강화하는 대장장이', PORTRAIT ? 20 : 20, C.text, { weight: 700, origin: [0.5, 0.5] }).setAlpha(0.85);

    // settings (top left; user 2026-12-02: 언어 tab for the English version)
    new Button(this, 24 + 64, 40, 128, 48, '⚙ 설정', { variant: 'dark', size: 18, onClick: () => this.openSettings() });
    // update notes by day and time (2026-12-03); they open by themselves once when there is something new
    const unseen = hasUnseenChanges();
    new Button(this, 24 + 128 + 12 + 70, 40, 140, 48, '📜 업데이트', { variant: unseen ? 'gold' : 'dark', size: 18, onClick: () => openChangelog() });
    if (unseen) this.time.delayedCall(700, () => this.scene.isActive() && openChangelog());

    // account (top right)
    this.accountBtn = new Button(this, W - 86, 40, 148, 48, '로그인', { variant: 'dark', size: 18, onClick: () => this.accountAction() });
    this.accountText = label(this, W - 176, 40, '', PORTRAIT ? 17 : 15, C.text, { weight: 700, origin: [1, 0.5] });
    account.onChange(this.onAccount);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => account.offChange(this.onAccount));
    this.refreshAccount();

    // best weapon held right now
    const best = [...s.weapons].sort((a, b) => b.level - a.level)[0];
    const heroY = PORTRAIT ? H * 0.33 : 330;
    const heroW = PORTRAIT ? 560 : 560;
    const glowG = this.add.graphics();
    glowG.fillStyle(best ? ELEMENT_INFO[best.element].glow : C.ember, 0.12).fillEllipse(colX, heroY, heroW * 1.1, 200);
    if (best) {
      const key = weaponLookTexture(this, best);
      if (this.textures.exists(key)) {
        const img = this.add.image(colX, heroY, key);
        img.setScale(heroW / img.width);
        const st = glowStrength(best.level);
        if (st > 0) img.preFX?.addGlow(ELEMENT_INFO[best.element].glow, Math.min(6, st), 0, false, 0.1, 14);
        this.tweens.add({ targets: img, y: heroY - 8, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      new LevelBadge(this, colX + heroW / 2 - 40, heroY - 70, best.level, 30);
      label(this, colX, heroY + (PORTRAIT ? 110 : 100), `${weaponDisplayName(best)} +${best.level}`, PORTRAIT ? 24 : 22, C.goldHi, { weight: 900, origin: [0.5, 0.5] }).setStroke('#140a05', 6);
    } else if (this.textures.exists('art-hero_fist') || this.textures.exists('art-hero_sword')) {
      // no weapon yet: the apprentice the player chose (2026-12-02 bug: 미오 with no sword showed 루비)
      const own = `art-hero_fist${heroOf(this.core.state).suffix}`;
      const img = this.add.image(colX, heroY, this.textures.exists(own) ? own : this.textures.exists('art-hero_fist') ? 'art-hero_fist' : 'art-hero_sword');
      img.setScale(Math.min(heroW / img.width, 240 / img.height));
    }

    // the run card
    const cardY = PORTRAIT ? H * 0.52 : 540;
    const cw = PORTRAIT ? 600 : 560;
    const ch = 132;
    const g = this.add.graphics();
    g.fillStyle(0x0b0806, 0.78).fillRoundedRect(colX - cw / 2, cardY - ch / 2, cw, ch, 16);
    g.lineStyle(2, 0x8a6430, 1).strokeRoundedRect(colX - cw / 2, cardY - ch / 2, cw, ch, 16);
    const r = this.core.records;
    label(this, colX, cardY - 34, fresh ? '새로운 대장간' : `DAY ${s.day}  ·  ${s.gold.toLocaleString()}G`, PORTRAIT ? 28 : 26, C.text, { weight: 900, origin: [0.5, 0.5] });
    label(this, colX, cardY + 12, `최고 강화 +${r.bestLevel}  ·  최장 생존 DAY ${Math.max(r.bestDay, s.day)}`, PORTRAIT ? 18 : 17, C.goldHi, { weight: 700, origin: [0.5, 0.5] });
    label(this, colX, cardY + 42, `도전 ${Math.max(1, r.runs)}회차`, PORTRAIT ? 15 : 14, C.mute, { weight: 700, origin: [0.5, 0.5] });

    // menu
    const bw = PORTRAIT ? 520 : 420;
    let y = PORTRAIT ? H * 0.64 : 290;
    const start = new Button(this, menuX, y, bw, PORTRAIT ? 104 : 92, fresh ? '게임 시작 ▶' : '이어하기 ▶', {
      variant: 'gold',
      size: PORTRAIT ? 36 : 32,
      sub: fresh ? '대장간 문을 연다' : `DAY ${s.day}부터 계속`,
      subSize: 16,
      onClick: () => this.enterForge(),
    });
    this.tweens.add({ targets: start, scale: 1.03, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    y += PORTRAIT ? 118 : 96;
    const gap = 16;
    const half = (bw - gap) / 2;
    const bh = PORTRAIT ? 76 : 64;
    // (🎬 인트로 was here until 2026-11-27; the intro video is gone)
    // 랭킹 · 도감 (user 2026-11-27: 하사품 and 무기 tabs) · 강화 규칙
    const third = (bw - gap * 2) / 3;
    new Button(this, menuX - third - gap, y, third, bh, '🏆 랭킹', { variant: 'dark', size: 20, onClick: () => void openRanking() });
    new Button(this, menuX, y, third, bh, '📚 도감', { variant: 'gold', size: 20, onClick: () => this.openCodex() });
    new Button(this, menuX + third + gap, y, third, bh, '📖 강화 규칙', { variant: 'dark', size: 20, onClick: () => this.openRules() });
    y += bh + gap;
    const install = canOfferInstall();
    this.soundBtn = new Button(this, install ? menuX - half / 2 - gap / 2 : menuX, y, install ? half : bw, bh, '', { variant: 'dark', size: 22, onClick: () => this.toggleSound() });
    this.refreshSound();
    if (install) new Button(this, menuX + half / 2 + gap / 2, y, half, bh, '📲 앱 설치', { variant: 'dark', size: 22, onClick: () => void installApp() });
    y += bh + gap;
    new Button(this, menuX, y, bw, bh, '⚔ 온라인 결투', { variant: 'danger', size: 24, sub: '로비에 있는 사람과 골드를 걸고 실시간 대결', subSize: 13, onClick: () => this.openDuels() });
    if (!fresh) {
      y += bh + gap;
      new Button(this, menuX, y, bw, bh, '↺ 처음부터 하기', { variant: 'ghost', size: 22, onClick: () => this.confirmRestart() });
    }

    // Enter is the chat now (user 2026-11-27); Space still starts
    this.input.keyboard?.on('keydown-SPACE', () => this.enterForge());
    this.buildPresence();
  }

  /**
   * Who is online, and the lobby chat (user 2026-11-27: "로비에 누가 있는지 알려주고 enter 치면 채팅").
   * Signed-in players join the online room as "in the lobby" (not challengeable until the duel lobby).
   */
  private buildPresence() {
    this.toDuels = false;
    new ChatBox(this, PORTRAIT ? { mode: 'lobby', x: 24, y: 72, w: W - 48, grow: 'down', scale: 1.25 } : { mode: 'lobby', x: 24, y: H - 18, w: 600, grow: 'up' });
    // leaving the lobby keeps the player online: the room lists them as "게임 중" (user 2026-11-27),
    // so friends in the duel room can still invite them
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (!this.toDuels) duel.setWhere('game');
    });
    if (needsGoogle()) return;
    duel.connect(myDuelInfo(this.core), 'lobby').catch(() => undefined); // offline: the pill says so
  }

  private drawBackground() {
    const key = PORTRAIT && this.textures.exists('art-forge_bg_portrait') ? 'art-forge_bg_portrait' : 'art-forge_bg';
    if (this.textures.exists(key)) {
      const bg = this.add.image(W / 2, H / 2, key);
      bg.setScale(Math.max(W / bg.width, H / bg.height));
    } else this.add.rectangle(W / 2, H / 2, W, H, C.bg);
    const shade = this.add.graphics();
    shade.fillStyle(0x000000, 0.55).fillRect(0, 0, W, H);
    shade.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.6, 0.6, 0, 0).fillRect(0, 0, W, H * 0.25);
    // drifting embers
    this.add.particles(0, 0, 'ember', {
      x: { min: 0, max: W },
      y: H + 10,
      speedY: { min: -90, max: -40 },
      speedX: { min: -15, max: 15 },
      lifespan: 6000,
      scale: { start: 1.4, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint: [0xff7a2a, 0xffb347, 0xffe08a],
      frequency: 160,
      blendMode: 'ADD',
    });
  }

  private refreshAccount() {
    if (!this.accountText?.active) return;
    const u = account.user;
    const signedIn = !needsGoogle();
    this.accountText.setText(u?.google ? `👤 ${u.name} · 구글` : signedIn ? '테스트 슬롯' : '구글 로그인이 필요합니다');
    this.accountText.setColor(signedIn ? '#f1e6d2' : '#ff9a7a');
    this.accountBtn.setLabel(u?.google ? '내 계정' : '로그인');
  }

  private accountAction() {
    if (needsGoogle()) openLogin();
    else void openRanking();
  }

  private toggleSound() {
    Sfx.setGlobalMuted(!Sfx.globalMuted);
    this.refreshSound();
  }

  private refreshSound() {
    this.soundBtn.setLabel?.(Sfx.globalMuted ? '🔇 소리 꺼짐' : '🔊 소리 켜짐');
  }

  private openCodex() {
    this.scene.launch('Codex', { returnTo: 'Lobby' });
    this.scene.pause();
  }

  private openSettings() {
    this.scene.launch('Settings', { returnTo: 'Lobby' });
    this.scene.pause();
  }

  private openRules() {
    this.scene.pause();
    this.scene.launch('Modal', { kind: 'tutorial', replay: true, returnTo: 'Lobby' });
  }

  /** Abandon the current run and start again from DAY 1 (records and the ranking best stay). */
  private confirmRestart() {
    const s = this.core.state;
    this.scene.pause();
    this.scene.launch('Modal', {
      kind: 'confirm',
      danger: true,
      title: '처음부터 다시 할까요?',
      body: `지금 진행 중인 DAY ${s.day}의 무기 ${s.weapons.length}자루, ${s.gold.toLocaleString()}G, 배운 강화 스킬이 모두 사라지고 DAY 1부터 다시 시작합니다.\n최고 기록과 랭킹 기록은 그대로 남습니다.\n\n되돌릴 수 없습니다.`,
      confirmLabel: '처음부터 시작',
      cancelLabel: '취소',
      returnTo: 'Lobby',
      onConfirm: () => {
        // every line and tip as on the very first run (user 2026-11-30: "모든 대사 처음인것처럼 초기화")
        this.core.dispatch({ type: 'NEW_RUN', freshStart: true });
        // a fresh start replays the first-time story, then DAY 1 (user 2026-11-27)
        if (needsGoogle()) this.scene.restart();
        // pick who forges this run first (2026-11-30), then the story
        else this.scene.start('HeroSelect', { next: 'Story' });
      },
    });
  }

  private openDuels() {
    if (needsGoogle()) {
      openLogin();
      return;
    }
    this.toDuels = true;
    this.input.enabled = false;
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('DuelLobby'));
  }

  private enterForge() {
    // Google sign-in is required to play (2026-11-20)
    if (needsGoogle()) {
      openLogin();
      return;
    }
    this.input.enabled = false;
    this.cameras.main.fadeOut(300, 0, 0, 0);
    // the first time ever: the dialogue cutscene (why the king collects, and how the forge works) first
    const first = !this.core.hasSeen(STORY_SEEN_ID);
    // a brand-new run picks its character first (2026-11-30)
    const choose = needsHeroChoice(this.core.state);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () =>
      choose
        ? this.scene.start('HeroSelect', { next: first ? 'Story' : 'Forge' })
        : first
          ? this.scene.start('Story', { next: 'Forge' })
          : this.scene.start('Forge'),
    );
  }
}
