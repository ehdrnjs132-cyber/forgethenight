// English version (user 2026-12-02): every Korean string the game can show has an English entry.
import fs from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain JS tool without types
import { extractAll, extractFile } from '../tools/i18n/extract.mjs';
import en from '../src/i18n/en.json';
import { forceLang, installDictionary, t } from '../src/i18n';
import { SWORD_FORMS, weaponDisplayName } from '../src/config/swordNames';
import { WEAPON_CLASSES, ELEMENTS } from '../src/config/weapons';
import { STORY } from '../src/config/story';
import { STAGES } from '../src/config/stages';
import { KINGDOM_MAP } from '../src/config/worldMap';
import { PERKS } from '../src/config/rentPerks';

const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;
const dict = en as Record<string, string>;
/** Not shown to players: the sound catalog's Korean notes. */
const NOT_SHOWN = /[\\/]config[\\/]sounds\.ts$/;
/** English values that keep Korean on purpose (the language picker shows both). */
const KOREAN_OK = new Set(['한국어', '게임에 쓰는 언어를 고르세요.\nChoose the game language.']);

const placeholders = (s: string) => [...s.matchAll(/\{(\d+)\}/g)].map((m) => m[1]).sort().join(',');

describe('English dictionary', () => {
  it('has an entry for every Korean string in src/', () => {
    const map = extractAll('src') as Map<string, { files: Set<string> }>;
    const missing: string[] = [];
    for (const [key, e] of map) {
      if ([...e.files].every((f) => NOT_SHOWN.test(f))) continue;
      if (dict[key] === undefined) missing.push(`${[...e.files][0]}: ${JSON.stringify(key)}`);
    }
    expect(missing).toEqual([]);
  });

  it('covers the page (index.html) and the messages the server sends', () => {
    const html = fs.readFileSync('index.html', 'utf8');
    const texts = [...html.matchAll(/>([^<>]*[가-힯][^<>]*)</g)].map((m) => m[1].trim());
    const server = fs.readdirSync('server').filter((f) => f.endsWith('.js')).flatMap((f) => (extractFile('server/' + f) as { key: string }[]).map((e) => e.key));
    for (const k of [...texts, ...server]) expect(dict[k], k).toBeDefined();
  });

  it('has English values with the same placeholders', () => {
    for (const [k, v] of Object.entries(dict)) {
      if (!KOREAN_OK.has(k)) expect(HANGUL.test(v), `${k} → ${v}`).toBe(false);
      expect(placeholders(v), k).toBe(placeholders(k));
    }
  });
});

describe('translating what the game builds', () => {
  beforeAll(() => {
    installDictionary(dict);
    forceLang('en');
  });
  afterAll(() => {
    forceLang('ko');
    installDictionary(null);
  });

  it('translates templates with their values', () => {
    const k = Object.keys(dict).find((x) => x === '세금 D-{0}');
    if (k) expect(t('세금 D-3')).toBe(dict[k].replace('{0}', '3'));
    expect(HANGUL.test(t('세금 D-3'))).toBe(false);
  });

  it('names every weapon in English', () => {
    for (const el of ELEMENTS) {
      for (let lv = 0; lv <= 100; lv += 2) expect(HANGUL.test(t(weaponDisplayName({ cls: 'sword', element: el, level: lv }))), `${el} ${lv}`).toBe(false);
      for (const cls of WEAPON_CLASSES) expect(HANGUL.test(t(weaponDisplayName({ cls, element: el, level: 0 }))), `${cls} ${el}`).toBe(false);
      expect(SWORD_FORMS[el].length).toBeGreaterThan(0);
    }
  });

  it('tells the story, names the stages, lands and royal gifts in English', () => {
    for (const line of STORY) expect(HANGUL.test(t(line.text)), line.text).toBe(false);
    for (const s of STAGES) for (const x of [s.place, s.goal, s.cleared]) expect(HANGUL.test(t(x)), x).toBe(false);
    for (const l of KINGDOM_MAP.lands) expect(HANGUL.test(t(l.name)), l.name).toBe(false);
    for (const p of PERKS) expect(HANGUL.test(t(p.name)), p.name).toBe(false);
  });

  it('leaves Korean alone when Korean is on', () => {
    forceLang('ko');
    expect(t('세금 D-3')).toBe('세금 D-3');
    forceLang('en');
  });
});
