// The kingdom map (user 2026-12-01, with the team's idea): two views.
// 1. The kingdom: the ten lands from the forge to the palace. Only the lands reached so far are clear; the rest
//    lie under a fog that lifts as worlds are cleared. Drag up and down (and pinch / wheel / ＋－ to zoom).
// 2. Tap a land: its own stage map, Super-Mario style — the stage dots on a dotted road, the apprentice standing
//    on the next one. Closing goes back to whoever opened the map.
import Phaser from 'phaser';
import type { GameCore } from '../../core/game';
import { KINGDOM_MAP, currentLand, type LandArt, type MapLand } from '../../config/worldMap';
import { STAGES, STAGE_UNLOCK_DAY } from '../../config/stages';
import { stageBlock, stageRecommended } from '../../core/systems/stages';
import { KINGDOM_MAP_FIRST, KINGDOM_MAP_SEEN_ID, STAGE_CUTSCENES } from '../../config/story';
import type { StoryData } from './StoryScene';
import { heroOf } from '../../config/heroes';
import { C, H, W, label } from '../theme';
import { Button } from '../ui/button';
import { Sfx } from '../audio/sfx';
import { PORTRAIT } from '../layout';

export interface WorldMapData {
  /** The scene to resume when the map closes. */
  returnTo: string;
  /** Set by the evening: tapping the next stage dot closes the map and starts the 잠입 (2026-12-01). */
  onStage?: () => void;
}

const MAX_ZOOM = 2.2;

export class WorldMapScene extends Phaser.Scene {
  private data0!: WorldMapData;
  private core!: GameCore;
  private sfx = new Sfx();
  private layer!: Phaser.GameObjects.Container;
  private hud!: Phaser.GameObjects.Container;
  private title!: Phaser.GameObjects.Text;
  private sub!: Phaser.GameObjects.Text;
  private info!: Phaser.GameObjects.Text;
  private backBtn!: Button;
  private closeBtn!: Button;
  private zoomBtns: Button[] = [];
  private minZoom = 0.2;
  private maxZoom = MAX_ZOOM;
  private canDrag = true;
  private drag: { x: number; y: number; moved: number } | null = null;
  private pinch: number | null = null;

  constructor() {
    super('WorldMap');
  }

  init(data: WorldMapData) {
    this.data0 = data ?? { returnTo: 'Forge' };
    this.drag = null;
    this.pinch = null;
  }

  preload() {
    // the chosen apprentice's walk (tools/art anims map_walk<suffix>), when it has been made
    const core = this.registry.get('core') as GameCore;
    const walk = `map_walk${heroOf(core.state).suffix}`;
    const sheets = this.cache.json.get('anim-manifest') as { key: string; frameW: number; frameH: number; frames: number; fps: number }[] | undefined;
    const sheet = Array.isArray(sheets) ? sheets.find((a) => a.key === walk) : undefined;
    if (sheet && !this.textures.exists(`anim-${walk}`)) this.load.spritesheet(`anim-${walk}`, `assets/anim/${walk}.png`, { frameWidth: sheet.frameW, frameHeight: sheet.frameH });
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      if (sheet && this.textures.exists(`anim-${walk}`) && !this.anims.exists(`anim-${walk}`))
        this.anims.create({ key: `anim-${walk}`, frames: this.anims.generateFrameNumbers(`anim-${walk}`, { start: 0, end: sheet.frames - 1 }), frameRate: sheet.fps, repeat: -1 });
    });
    const imgs = [KINGDOM_MAP.image, ...(PORTRAIT ? [KINGDOM_MAP.tall.image] : []), ...KINGDOM_MAP.lands.flatMap((l) => (l.detail ? [this.art(l.detail).image, ...(this.art(l.detail).mended ? [this.art(l.detail).mended!.image] : [])] : []))];
    for (const k of imgs) if (!this.textures.exists(`art-${k}`)) this.load.image(`art-${k}`, `assets/world/${k}.jpg`);
  }

  create() {
    this.core = this.registry.get('core') as GameCore;
    this.layer = this.add.container(0, 0);
    this.buildHud();
    const ui = this.cameras.add(0, 0, W, H);
    ui.ignore(this.layer);
    this.cameras.main.ignore(this.hud);
    this.bindInput();
    // always the kingdom first, even from 돌파하기 (2026-12-07, user: "왕국 지도부터 나오게"); tap the land, then the red dot
    this.showKingdom();
    this.cameras.main.fadeIn(350, 0, 0, 0);
    // the first time: a few lines over the map (the player looks at Morr's map for the first time)
    if (!this.core.hasSeen(KINGDOM_MAP_SEEN_ID))
      this.time.delayedCall(700, () => {
        if (!this.scene.isActive() || this.core.hasSeen(KINGDOM_MAP_SEEN_ID)) return;
        const data: StoryData = { next: 'WorldMap', overlay: true, noBackdrop: true, lines: KINGDOM_MAP_FIRST, seenId: KINGDOM_MAP_SEEN_ID };
        this.scene.launch('Story', data);
        this.scene.bringToTop('Story');
        this.scene.pause();
      });
  }

  private get cleared(): number {
    return this.core.state.stages?.cleared ?? 0;
  }

  // ───────────────────────── 1. the kingdom
  private showKingdom() {
    this.layer.removeAll(true);
    // phones: the tall picture at the screen's width (scrolls up and down only)
    const tall = PORTRAIT && this.textures.exists(`art-${KINGDOM_MAP.tall.image}`);
    const img = this.add.image(0, 0, `art-${tall ? KINGDOM_MAP.tall.image : KINGDOM_MAP.image}`).setOrigin(0);
    const MW = img.width;
    const MH = img.height;
    const at = ([x, y]: [number, number]) => ({ x: x * MW, y: y * MH });
    const spot = (l: MapLand): [number, number] => (tall ? KINGDOM_MAP.tall.at[l.n] ?? l.at : l.at);
    const forgeAt = tall ? KINGDOM_MAP.tall.forge : KINGDOM_MAP.forge;
    this.layer.add(img);
    const here = currentLand(this.cleared);
    const lands = KINGDOM_MAP.lands;

    // the road walked so far: forge → each reached land
    const road = this.add.graphics();
    const reached = [at(forgeAt), ...lands.filter((l) => l.n <= here).map((l) => at(spot(l)))];
    road.lineStyle(9, 0xffd27a, 0.95);
    for (let i = 1; i < reached.length; i++) this.dashed(road, reached[i - 1], reached[i], 30);
    this.layer.add(road);

    // the fog over every land not reached yet: dark from the top down to just above the current land
    const next = lands.find((l) => l.n === here + 1);
    if (next) {
      const edge = ((spot(next)[1] + spot(lands[here - 1])[1]) / 2) * MH;
      const fog = this.add.graphics();
      fog.fillStyle(0x0b0614, 0.88).fillRect(0, 0, MW, edge - 120);
      for (let i = 0; i < 12; i++) fog.fillStyle(0x0b0614, 0.88 * (1 - i / 12)).fillRect(0, edge - 120 + i * 20, MW, 20);
      this.layer.add(fog);
      // drifting clouds along the fog's edge
      for (let i = 0; i < 7; i++) {
        const c = this.add.ellipse((i + 0.5) * (MW / 7), edge - 60, MW / 4, 140, 0x2a1d3a, 0.55);
        this.tweens.add({ targets: c, x: c.x + 40, duration: 4000 + i * 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        this.layer.add(c);
      }
      // over the current land (phones see only part of the width when zoomed in), and smaller there
      const qx = MW / 2;
      const q = label(this, qx, edge - 220, '??? · 아직 가 보지 못한 땅', PORTRAIT ? 30 : 40, 0xc9b2ff, { display: true, weight: 900, origin: [0.5, 0.5] }).setStroke('#140a05', 10);
      this.layer.add(q);
    }

    // the forge and the reached lands
    const home = at(forgeAt);
    this.layer.add([this.add.circle(home.x, home.y, 26, 0xffd27a).setStrokeStyle(5, 0x2a1606), label(this, home.x, home.y - 52, '대장간', 34, C.goldHi, { weight: 900, origin: [0.5, 0.5] }).setStroke('#140a05', 9)]);
    for (const l of lands) {
      if (l.n > here) continue;
      const p = at(spot(l));
      const now = l.n === here;
      const done = l.n < here;
      if (now) {
        const ring = this.add.circle(p.x, p.y, 70, 0xff5a3a, 0.4);
        this.tweens.add({ targets: ring, scale: 1.6, alpha: 0, duration: 1200, repeat: -1 });
        this.layer.add(ring);
      }
      const dot = this.add.circle(p.x, p.y, 44, done ? 0xe9b65c : 0xff5a3a).setStrokeStyle(6, 0x1a0c04);
      const num = label(this, p.x, p.y + 1, done ? '✓' : String(l.n), 40, done ? 0x2a1606 : 0xffffff, { display: true, weight: 900, origin: [0.5, 0.5] });
      const name = label(this, p.x, p.y + 82, `${l.n} · ${l.name}`, 38, 0xfff1d0, { display: true, weight: 900, origin: [0.5, 0.5] }).setStroke('#140a05', 10);
      dot.setInteractive({ useHandCursor: true }).on('pointerup', () => this.tapLand(l));
      this.layer.add([dot, num, name]);
    }

    // the camera: fit the width, start at the current land, drag up and down
    const cam = this.cameras.main;
    cam.setBounds(0, 0, MW, MH);
    // fit the width: on phones the tall picture then scrolls up and down only, and never sideways or zoomed
    this.minZoom = tall ? W / MW : Math.max(W / MW, H / MH);
    this.maxZoom = tall ? this.minZoom : MAX_ZOOM;
    cam.setZoom(this.minZoom);
    const focus = at(spot(lands[here - 1]));
    // PC shows less of the tall map: look a little higher, so the fog's line sits clear of the title
    cam.centerOn(focus.x, focus.y - (PORTRAIT ? 80 : 150));
    this.canDrag = true;
    this.zoomBtns.forEach((b) => b.setVisible(!tall));
    this.backBtn.setVisible(false);
    this.closeBtn.x = W / 2; // alone in the middle
    this.title.setText('🗺 왕국 지도');
    this.sub.setText(`가면을 쓰고 왕궁까지 · 지역 ${here} / ${lands.length}`);
    this.say(this.data0.onStage && !stageBlock(this.core.state) ? '빛나는 지역을 누르고, 빨간 점을 누르면 돌파한다' : '지역을 누르면 스테이지 지도가 열린다');
  }

  private tapLand(l: MapLand) {
    if ((this.drag?.moved ?? 0) > 14) return;
    this.sfx.click();
    if (!l.detail) {
      this.say(`${l.n} · ${l.name} — 아직 갈 수 없는 땅 (준비 중)`);
      return;
    }
    this.cameras.main.fadeOut(200, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.showLand(l);
      this.cameras.main.fadeIn(250, 0, 0, 0);
    });
  }

  /** The land's picture for this screen: the wide one on PC when drawn, else the tall one. */
  private art(d: NonNullable<MapLand['detail']>): LandArt {
    return !PORTRAIT && d.wide ? d.wide : d;
  }

  // ───────────────────────── 2. one land's stages, Super-Mario style
  private showLand(l: MapLand) {
    const d = this.art(l.detail!);
    this.layer.removeAll(true);
    const img = this.add.image(0, 0, `art-${d.image}`).setOrigin(0);
    const MW = img.width;
    const MH = img.height;
    this.layer.add(img);
    // mended once its stage is cleared (land 2's bridge after 2-2); the first look plays the repair
    // from the day after the clear (2026-12-02, user: "2-2 클리어 이후 다음 날 밤에 들어가면 투명화 연출로 고쳐진 다리로, 대화 컷신")
    const clearedOn = d.mended ? this.core.state.stages?.clearedOn?.[d.mended.after] : undefined;
    const mend = d.mended && this.textures.exists(`art-${d.mended.image}`) && STAGES.findIndex((x) => x.id === d.mended!.after) < this.cleared && (clearedOn === undefined || this.core.state.day > clearedOn) ? d.mended : null;
    if (mend) {
      const fixed = this.add.image(0, 0, `art-${mend.image}`).setOrigin(0).setDisplaySize(MW, MH);
      this.layer.add(fixed);
      const seen = `mended-${mend.image}`;
      if (!this.core.hasSeen(seen)) {
        this.core.markSeen(seen);
        fixed.setAlpha(0);
        this.time.delayedCall(900, () => {
          this.sfx.cue('ENH-03');
          // the mended picture fades in over the broken one, then the short scene plays over the map
          this.tweens.add({
            targets: fixed,
            alpha: 1,
            duration: 2200,
            ease: 'Sine.easeInOut',
            onComplete: () => {
              const lines = STAGE_CUTSCENES[mend.after];
              if (!lines || !this.scene.isActive()) return;
              const data: StoryData = { next: 'WorldMap', overlay: true, noBackdrop: true, lines, seenId: `stage-scene-${mend.after}` };
              this.scene.launch('Story', data);
              this.scene.bringToTop('Story');
              this.scene.pause();
            },
          });
          this.say('무너진 다리가 수리되었다! 이제 건너갈 수 있다');
        });
      }
    }
    const at = (p: { x: number; y: number }) => ({ x: p.x * MW, y: p.y * MH });
    // the picture fills the whole screen (phone: the tall one, PC: the wide one; 2026-12-01 "정확하게 맞춰서 꽉차게");
    // marks are sized for the screen (u = one screen px)
    const z = Math.max(W / MW, H / MH);
    const u = (PORTRAIT ? 1.5 : 1.2) / z;
    const first = (l.n - 1) * 4;
    const ids = [0, 1, 2, 3].map((i) => `${l.n}-${i + 1}`);
    // the painted road (or straight lines between the stops when a land has none traced)
    const stops = ids.map((id) => at(d.points[id]));
    const road = (d.road ?? [d.start, ...ids.map((id) => d.points[id])]).map(at);
    const near = (q: { x: number; y: number }) => road.reduce((bi, r, i) => (Math.hypot(r.x - q.x, r.y - q.y) < Math.hypot(road[bi].x - q.x, road[bi].y - q.y) ? i : bi), 0);
    const stopAt = stops.map(near);
    const doneHere = Math.max(0, Math.min(4, this.cleared - first));
    const walkedTo = doneHere > 0 ? stopAt[doneHere - 1] : 0;
    const g = this.add.graphics();
    this.layer.add(g);
    for (let i = 1; i < road.length; i++) {
      const walked = i <= walkedTo;
      g.lineStyle((walked ? 7 : 5) * u, walked ? 0xffd27a : 0x1a0c04, walked ? 1 : 0.55);
      this.dashed(g, road[i - 1], road[i], 12 * u);
    }
    const home = road[0];
    // where the camera will look (the picture covers the screen, centred on the dots): name tags are placed inside it,
    // clear of the title above and the buttons below, and clear of each other (2026-12-02: on phones 2-2 and 2-3
    // overlapped under the title)
    const vw = W / z;
    const vh = H / z;
    const cxs = [home, ...stops].map((p) => p.x);
    const cys = [home, ...stops].map((p) => p.y);
    const vx = Phaser.Math.Clamp((Math.min(...cxs) + Math.max(...cxs)) / 2 - vw / 2, 0, Math.max(0, MW - vw));
    const vy = Phaser.Math.Clamp((Math.min(...cys) + Math.max(...cys)) / 2 - vh / 2, 0, Math.max(0, MH - vh));
    const safe = new Phaser.Geom.Rectangle(vx + 10 / z, vy + (PORTRAIT ? 160 : 110) / z, vw - 20 / z, vh - (PORTRAIT ? 360 : 250) / z);
    const taken: Phaser.Geom.Rectangle[] = stops.map((p) => new Phaser.Geom.Rectangle(p.x - 24 * u, p.y - 24 * u, 48 * u, 48 * u));
    const placeTag = (t: Phaser.GameObjects.Text, p: { x: number; y: number }, r: number) => {
      const tw = t.width * t.scaleX;
      const th = t.height * t.scaleY;
      const gap = r + 10 * u;
      const spots = [
        { x: p.x + gap, y: p.y - th / 2 },
        { x: p.x - gap - tw, y: p.y - th / 2 },
        { x: p.x - tw / 2, y: p.y + gap },
        { x: p.x - tw / 2, y: p.y - gap - th },
      ];
      const fits = (q: { x: number; y: number }) => {
        const box = new Phaser.Geom.Rectangle(q.x, q.y, tw, th);
        return Phaser.Geom.Rectangle.ContainsRect(safe, box) && !taken.some((o) => Phaser.Geom.Intersects.RectangleToRectangle(o, box));
      };
      const q = spots.find(fits) ?? { x: Phaser.Math.Clamp(spots[2].x, safe.x, safe.right - tw), y: spots[2].y };
      t.setOrigin(0, 0).setPosition(q.x, q.y);
      taken.push(new Phaser.Geom.Rectangle(q.x, q.y, tw, th));
    };
    this.layer.add([this.add.circle(home.x, home.y, 12 * u, 0xffd27a).setStrokeStyle(3 * u, 0x2a1606), label(this, home.x + 46 * u, home.y + 4 * u, '대장간', 16 * u, C.goldHi, { weight: 900, origin: [0.5, 0.5] }).setStroke('#140a05', 5 * u)]);
    ids.forEach((id, i) => {
      const p = stops[i];
      const k = first + i;
      const done = k < this.cleared;
      const next = k === this.cleared;
      const st = STAGES.find((x) => x.id === id);
      const boss = i === 3;
      const r = (boss ? 22 : 17) * u;
      if (next && st) {
        const ring = this.add.circle(p.x, p.y, r + 9 * u, 0xff5a3a, 0.45);
        this.tweens.add({ targets: ring, scale: 1.6, alpha: 0, duration: 1100, repeat: -1 });
        this.layer.add(ring);
      }
      const dot = this.add.circle(p.x, p.y, r, done ? 0xe9b65c : next ? 0xff5a3a : st ? 0xc7b08a : 0x5a5048).setStrokeStyle(4 * u, 0x1a0c04);
      const num = label(this, p.x, p.y + 1, done ? '✓' : boss ? '👑' : id, (boss ? 18 : 13) * u, done ? 0x2a1606 : 0xffffff, { weight: 900, origin: [0.5, 0.5] }).setStroke('#140a05', done ? 0 : 4 * u);
      const name = label(this, p.x, p.y, `${id} ${st?.place ?? '준비 중'}`, 15 * u, done ? C.goldHi : 0xfff1d0, { weight: 900, origin: [0, 0] }).setStroke('#140a05', 5 * u);
      placeTag(name, p, r);
      dot.setInteractive({ useHandCursor: true }).on('pointerup', () => {
        if ((this.drag?.moved ?? 0) > 14) return;
        this.sfx.click();
        const day = this.core.state.day;
        const block = stageBlock(this.core.state);
        if (next && st && !block && this.data0.onStage) {
          this.close(this.data0.onStage);
          return;
        }
        this.say(
          !st
            ? `${id} · 준비 중`
            : done
              ? `${id} ${st.place} · 돌파!`
              : next
                ? `${id} ${st.place} · 권장 +${stageRecommended(st)} · ${day < STAGE_UNLOCK_DAY ? `DAY ${STAGE_UNLOCK_DAY}부터 돌파할 수 있다` : block === 'today' ? '오늘 돌파는 끝 · 내일 저녁에' : block === 'no-weapon' ? '들고 갈 검이 없다' : '저녁에 지도를 열고 이 점을 눌러 돌파하기'}`
                : `${id} ${st.place} · 권장 +${stageRecommended(st)} · 앞 스테이지부터`,
        );
      });
      this.layer.add([dot, num, name]);
    });
    // the apprentice walks the road from the last stage cleared to the next one, feet on the ground
    const target = doneHere < 4 ? stopAt[doneHere] : stopAt[3];
    this.walkHero(road, walkedTo, target, u);

    // the camera: the picture covers the screen, centred on the stage dots; drag to see the rest
    const cam = this.cameras.main;
    cam.setBounds(0, 0, MW, MH);
    this.minZoom = z;
    this.maxZoom = MAX_ZOOM;
    cam.setZoom(z);
    const xs = [home, ...stops].map((p) => p.x);
    const ys = [home, ...stops].map((p) => p.y);
    cam.centerOn((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2);
    this.canDrag = true;
    this.zoomBtns.forEach((b) => b.setVisible(false));
    this.backBtn.setVisible(true);
    this.closeBtn.x = W / 2 + (PORTRAIT ? 160 : 125);
    this.title.setText(`${l.n} · ${l.name}`);
    this.sub.setText(`스테이지 ${doneHere} / 4 돌파`);
    this.say(this.data0.onStage && !stageBlock(this.core.state) ? '빨간 점을 누르면 돌파한다' : '스테이지를 누르면 정보가 나온다');
  }

  /**
   * The apprentice on the road: her fighter picture standing with its feet on the path (origin at the feet),
   * walking from road point `from` to `to` with a stepping sway and a small squash — never lifted off the
   * ground — then breathing in place. She turns to face the way she walks, with a soft shadow under her.
   */
  private walkHero(road: { x: number; y: number }[], from: number, to: number, u: number) {
    const hero = heroOf(this.core.state);
    // a real walk cycle (12 frames) when made for this apprentice; else her fighter picture, swayed
    const walk = `anim-map_walk${hero.suffix}`;
    const frames = this.anims.exists(walk);
    const key = frames ? walk : this.textures.exists(`art-hero_fist${hero.suffix}`) ? `art-hero_fist${hero.suffix}` : 'art-hero_fist';
    if (!this.textures.exists(key)) return;
    const shadow = this.add.ellipse(0, 0, 40 * u, 12 * u, 0x000000, 0.35);
    const me = this.add.sprite(0, 0, key, 0).setOrigin(0.5, 1);
    const k = ((frames ? 74 : 66) * u) / me.height;
    me.setScale(k);
    this.layer.add([shadow, me]);
    // the route, as lengths along the road
    const pts = road.slice(Math.min(from, to), Math.max(from, to) + 1);
    if (from > to) pts.reverse();
    const lens = [0];
    for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const total = lens[lens.length - 1];
    const place = (dist: number) => {
      let i = 1;
      while (i < lens.length - 1 && lens[i] < dist) i++;
      const a = pts[i - 1] ?? pts[0];
      const b = pts[i] ?? pts[0];
      const seg = Math.max(1e-6, lens[i] - lens[i - 1]);
      const t = Phaser.Math.Clamp((dist - lens[i - 1]) / seg, 0, 1);
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      if (Math.abs(b.x - a.x) > 0.5) me.setFlipX(b.x < a.x);
      me.setPosition(x, y);
      shadow.setPosition(x, y);
    };
    place(0);
    let walking = total > 1;
    if (frames && walking) this.time.delayedCall(450, () => me.active && me.play(walk));
    const step = { d: 0 };
    if (walking)
      this.tweens.add({
        targets: step,
        d: total,
        delay: 450,
        duration: Math.min(6500, Math.max(1800, (total / u) * 24)), // a calm pace that matches her steps
        ease: 'Linear', // an even pace, so the feet never slide
        onUpdate: () => place(step.d),
        onComplete: () => {
          walking = false;
          if (frames) me.stop().setFrame(3); // the most upright step, to stand on
        },
      });
    // every frame: the stepping sway while walking, slow breathing at rest; the feet stay on the road
    const tick = () => {
      if (!me.active) return;
      const t = this.time.now / 1000;
      if (walking && frames) {
        me.setRotation(0).setScale(k); // the frames do the walking
      } else if (walking) {
        const sw = Math.sin(t * 13);
        me.setRotation(sw * 0.07);
        const sq = 1 - Math.abs(sw) * 0.05;
        me.setScale(k * (2 - sq) ** 0.5, k * sq);
      } else {
        me.setRotation(0);
        const br = 1 + Math.sin(t * 3) * 0.015;
        me.setScale(k * (2 - br) ** 0.5, k * br);
      }
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, tick);
    me.once(Phaser.GameObjects.Events.DESTROY, () => this.events.off(Phaser.Scenes.Events.UPDATE, tick));
  }

  // ───────────────────────── shared
  private dashed(g: Phaser.GameObjects.Graphics, a: { x: number; y: number }, b: { x: number; y: number }, step: number) {
    const n = Math.max(4, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let j = 0; j < n; j += 2) g.lineBetween(a.x + ((b.x - a.x) * j) / n, a.y + ((b.y - a.y) * j) / n, a.x + ((b.x - a.x) * (j + 1)) / n, a.y + ((b.y - a.y) * (j + 1)) / n);
  }

  private buildHud() {
    const big = PORTRAIT ? 1.2 : 1;
    const bar = this.add.graphics();
    bar.fillGradientStyle(0x07050a, 0x07050a, 0x07050a, 0x07050a, 0.9, 0.9, 0, 0).fillRect(0, 0, W, PORTRAIT ? 170 : 120);
    this.title = label(this, W / 2, PORTRAIT ? 52 : 36, '', 30 * big, C.goldHi, { display: true, weight: 900, origin: [0.5, 0.5] }).setStroke('#140a05', 7);
    this.sub = label(this, W / 2, PORTRAIT ? 100 : 74, '', 15 * big, C.text, { weight: 700, origin: [0.5, 0.5], align: 'center', wrap: W - 60 });
    this.info = label(this, W / 2, H - (PORTRAIT ? 150 : 100), '', 18 * big, 0xfff1d0, { weight: 900, origin: [0.5, 0.5], align: 'center', wrap: W - 60 }).setStroke('#140a05', 6);
    const bw = PORTRAIT ? 300 : 230;
    const by = H - (PORTRAIT ? 70 : 46);
    const close = (this.closeBtn = new Button(this, W / 2 + (PORTRAIT ? 160 : 125), by, bw, PORTRAIT ? 72 : 56, '지도 접기', { variant: 'gold', size: 22 * big, onClick: () => this.close() }));
    this.backBtn = new Button(this, W / 2 - (PORTRAIT ? 160 : 125), by, bw, PORTRAIT ? 72 : 56, '← 왕국 지도', { variant: 'dark', size: 22 * big, onClick: () => this.toKingdom() });
    const zx = W - (PORTRAIT ? 64 : 52);
    this.zoomBtns = [
      new Button(this, zx, H / 2 - 50, 76, 76, '＋', { variant: 'dark', size: 34, onClick: () => this.zoomBy(1.35) }),
      new Button(this, zx, H / 2 + 40, 76, 76, '－', { variant: 'dark', size: 34, onClick: () => this.zoomBy(1 / 1.35) }),
    ];
    this.hud = this.add.container(0, 0, [bar, this.title, this.sub, this.info, close, this.backBtn, ...this.zoomBtns]);
  }

  private toKingdom() {
    this.sfx.click();
    this.cameras.main.fadeOut(200, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.showKingdom();
      this.cameras.main.fadeIn(250, 0, 0, 0);
    });
  }

  private bindInput() {
    const cam = this.cameras.main;
    this.input.addPointer(1);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => (this.drag = { x: p.x, y: p.y, moved: 0 }));
    this.input.on('pointerup', () => {
      if (!this.input.pointer1.isDown && !this.input.pointer2.isDown) this.time.delayedCall(0, () => (this.drag = null));
      this.pinch = null;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.canDrag) return;
      const p1 = this.input.pointer1;
      const p2 = this.input.pointer2;
      if (p1.isDown && p2.isDown) {
        const d = Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y);
        if (this.pinch) this.zoomBy(d / this.pinch, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
        this.pinch = d;
        if (this.drag) this.drag.moved = 99;
        return;
      }
      if (!p.isDown || !this.drag) return;
      const dx = p.x - this.drag.x;
      const dy = p.y - this.drag.y;
      this.drag.moved += Math.abs(dx) + Math.abs(dy);
      this.drag.x = p.x;
      this.drag.y = p.y;
      cam.scrollX -= dx / cam.zoom;
      cam.scrollY -= dy / cam.zoom;
    });
    // PC (2026-12-01, user: "피시에서 클릭 드래그, 스크롤이 안 되네"): the wheel scrolls the map up and down
    // (shift: sideways); ctrl + wheel (and a trackpad pinch) zooms. The page itself never scrolls under it.
    if (this.input.mouse) this.input.mouse.preventDefaultWheel = true;
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, dx: number, dy: number) => {
      if (!this.canDrag) return;
      const ev = p.event as WheelEvent | undefined;
      if (ev?.ctrlKey) {
        this.zoomBy(dy > 0 ? 1 / 1.15 : 1.15, p.x, p.y);
        return;
      }
      const step = ev?.deltaMode === 1 ? 40 : 1; // lines → px
      if (ev?.shiftKey) cam.scrollX += ((dy || dx) * step) / cam.zoom;
      else {
        cam.scrollX += (dx * step) / cam.zoom;
        cam.scrollY += (dy * step) / cam.zoom;
      }
    });
    // arrow keys move the map too
    const keys = this.input.keyboard?.createCursorKeys();
    if (keys)
      this.events.on(Phaser.Scenes.Events.UPDATE, (_t: number, dt: number) => {
        if (!this.canDrag) return;
        const v = (0.9 * dt) / cam.zoom;
        if (keys.up.isDown) cam.scrollY -= v;
        if (keys.down.isDown) cam.scrollY += v;
        if (keys.left.isDown) cam.scrollX -= v;
        if (keys.right.isDown) cam.scrollX += v;
      });
    this.input.keyboard?.on('keydown-ESC', () => this.close());
  }

  /** Zoom by a factor, keeping the map point under (sx, sy) in place. */
  private zoomBy(f: number, sx = W / 2, sy = H / 2) {
    const cam = this.cameras.main;
    const before = cam.getWorldPoint(sx, sy);
    cam.setZoom(Phaser.Math.Clamp(cam.zoom * f, this.minZoom, this.maxZoom));
    const after = cam.getWorldPoint(sx, sy);
    cam.scrollX += before.x - after.x;
    cam.scrollY += before.y - after.y;
  }

  private say(t: string) {
    this.info.setText(t).setAlpha(1);
    this.tweens.killTweensOf(this.info);
    this.tweens.add({ targets: this.info, alpha: 0, delay: 3200, duration: 600 });
  }

  private close(then?: () => void) {
    const back = this.data0.returnTo;
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.stop();
      this.scene.resume(back);
      then?.();
    });
  }
}
