// 설정 (user 2026-12-02: English version, picked in the settings' 언어 tab). Opens over the paused lobby.
//   🌐 언어 — 한국어 / English (saved in this browser; the page reloads in the new language)
//   🔊 소리 — sound on / off (same switch as the lobby's)
import Phaser from 'phaser';
import { C, H, W, label, panel } from '../theme';
import { PORTRAIT } from '../layout';
import { Button } from '../ui/button';
import { Sfx } from '../audio/sfx';
import { getLang, setLang, type Lang } from '../../i18n';

export interface SettingsData {
  returnTo: string;
}

type Tab = 'lang' | 'sound';

export class SettingsScene extends Phaser.Scene {
  private opts: SettingsData = { returnTo: 'Lobby' };
  private tab: Tab = 'lang';
  private body: Phaser.GameObjects.GameObject[] = [];
  private sfx = new Sfx();

  constructor() {
    super('Settings');
  }

  init(data: SettingsData) {
    this.opts = data ?? { returnTo: 'Lobby' };
    this.tab = 'lang';
  }

  create() {
    this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.72).setInteractive();
    const pw = PORTRAIT ? W - 48 : 720;
    const ph = PORTRAIT ? 640 : 500;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;
    const g = this.add.graphics();
    panel(g, px, py, pw, ph, 0x120d09, 0x8a6430, 18);
    label(this, px + 32, py + 44, '⚙ 설정', PORTRAIT ? 34 : 30, C.goldHi, { weight: 900, origin: [0, 0.5] });
    new Button(this, px + pw - 32 - 60, py + 44, 120, PORTRAIT ? 54 : 46, '닫기', { variant: 'dark', size: PORTRAIT ? 20 : 18, onClick: () => this.close() });

    const tabY = py + 120;
    const lineG = this.add.graphics();
    lineG.lineStyle(2, C.gold, 0.4).lineBetween(px + 32, tabY + 44, px + pw - 32, tabY + 44);

    this.input.keyboard?.on('keydown-ESC', () => this.close());
    this.show(this.tab, px, py + 200, pw);
  }

  private area = { x: 0, y: 0, w: 0 };

  private show(tab: Tab, x = this.area.x, y = this.area.y, w = this.area.w) {
    if (this.tab !== tab) this.sfx.click();
    this.tab = tab;
    this.area = { x, y, w };
    for (const o of this.body) o.destroy();
    this.body = [];
    // tabs (the picked one in gold)
    const tabW = (w - 64 - 16) / 2;
    const tabs: [Tab, string][] = [
      ['lang', '🌐 언어 · Language'],
      ['sound', '🔊 소리'],
    ];
    tabs.forEach(([key, text], i) => {
      this.body.push(
        new Button(this, x + 32 + tabW / 2 + i * (tabW + 16), y - 80, tabW, PORTRAIT ? 64 : 54, text, {
          variant: key === tab ? 'gold' : 'dark',
          size: PORTRAIT ? 22 : 20,
          onClick: () => this.show(key),
        }),
      );
    });
    const cx = x + w / 2;
    const bw = Math.min(w - 64, 520);
    const bh = PORTRAIT ? 92 : 76;
    if (tab === 'lang') {
      this.body.push(label(this, cx, y + 10, '게임에 쓰는 언어를 고르세요.\nChoose the game language.', PORTRAIT ? 20 : 18, C.mute, { weight: 700, align: 'center', origin: [0.5, 0] }));
      const langs: [Lang, string, string][] = [
        ['ko', '한국어', 'Korean'],
        ['en', 'English', '영어'],
      ];
      langs.forEach(([l, name, sub], i) => {
        const on = getLang() === l;
        const b = new Button(this, cx, y + 110 + i * (bh + 20), bw, bh, (on ? '✔ ' : '') + name, {
          variant: on ? 'gold' : 'dark',
          size: PORTRAIT ? 32 : 28,
          sub: on ? '사용 중' : sub,
          subSize: 15,
          onClick: () => {
            if (getLang() === l) return;
            this.sfx.click();
            setLang(l);
          },
        });
        this.body.push(b);
      });
    } else {
      const btn = new Button(this, cx, y + 110, bw, bh, '', { variant: 'dark', size: PORTRAIT ? 30 : 26, onClick: () => {
        Sfx.setGlobalMuted(!Sfx.globalMuted);
        refresh();
      } });
      const refresh = () => btn.setLabel(Sfx.globalMuted ? '🔇 소리 꺼짐' : '🔊 소리 켜짐', '눌러서 바꾸기');
      refresh();
      this.body.push(btn);
    }
  }

  private close() {
    this.sfx.click();
    this.scene.stop();
    this.scene.resume(this.opts.returnTo);
    this.events.emit('closed');
  }
}
