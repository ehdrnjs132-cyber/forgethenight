// Language (user 2026-12-02: English version, chosen in the settings' 언어 tab).
//
// The game is written in Korean. English is applied where text reaches the screen: every Phaser Text
// (`setText`, see installTextHook), the page's own HTML (installDomHook) and the share card. The
// dictionary (en.json) maps each Korean string literal of src/ to English; template literals are keys
// with {0}, {1}… for their runtime values (tools/i18n/extract.mjs lists them, tests/i18n.test.ts checks
// that none is missing).
//
// A displayed string is looked up as: the whole string → the string without its outer spaces → a template
// pattern (values translated in turn) → line by line → known phrases inside it → known words.

export type Lang = 'ko' | 'en';

const KEY = 'ftn-lang';
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;
const HANGUL_WORD = /[ᄀ-ᇿ㄰-㆏가-힯]+/g;

function storedLang(): Lang | null {
  try {
    const v = globalThis.localStorage?.getItem(KEY);
    return v === 'ko' || v === 'en' ? v : null;
  } catch {
    return null;
  }
}

/** First launch: Korean for Korean browsers, English for everyone else. */
function detectLang(): Lang {
  const stored = storedLang();
  if (stored) return stored;
  const nav = globalThis.navigator;
  if (!nav) return 'ko';
  const langs = nav.languages?.length ? nav.languages : [nav.language];
  return langs.some((l) => /^ko\b/i.test(l ?? '')) ? 'ko' : langs.length && langs[0] ? 'en' : 'ko';
}

let current: Lang = detectLang();

export function getLang(): Lang {
  return current;
}

/** Save the choice and reload so every screen is drawn again in the new language. */
export function setLang(l: Lang, reload = true) {
  try {
    globalThis.localStorage?.setItem(KEY, l);
  } catch {
    /* private mode: the choice lasts until the page closes */
  }
  current = l;
  if (reload && typeof location !== 'undefined') location.reload();
}

interface Template {
  re: RegExp;
  /** English with {0}, {1}… */
  en: string;
  /** Number of placeholders. */
  n: number;
}

let dict: Record<string, string> | null = null;
let templates: Template[] = [];
let phraseRe: RegExp | null = null;
const cache = new Map<string, string>();

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Load a dictionary (Korean → English). `null` turns translation off. */
export function installDictionary(d: Record<string, string> | null) {
  dict = d;
  cache.clear();
  templates = [];
  phraseRe = null;
  if (!d) return;
  d = withHtmlPieces(d);
  dict = d;
  const tpls: { key: string; lit: number }[] = [];
  const phrases: string[] = [];
  for (const key of Object.keys(d)) {
    if (/\{\d+\}/.test(key)) tpls.push({ key, lit: key.replace(/\{\d+\}/g, '').length });
    else if (key.length >= 2 && key.length <= 80 && !key.includes('\n')) {
      const ko = (key.match(HANGUL_WORD) ?? []).join('').length;
      // two Korean letters at least, or one with an icon in front ("🐍 뱀")
      if (ko >= 2 || (ko === 1 && /^\p{Extended_Pictographic}/u.test(key))) phrases.push(key.trim());
    }
  }
  // the template with the most fixed text wins
  tpls.sort((a, b) => b.lit - a.lit);
  for (const { key } of tpls) {
    const order: number[] = [];
    let src = '';
    let last = 0;
    for (const m of key.matchAll(/\{(\d+)\}/g)) {
      src += escapeRe(key.slice(last, m.index));
      src += '([\\s\\S]*?)';
      order.push(Number(m[1]));
      last = (m.index ?? 0) + m[0].length;
    }
    src += escapeRe(key.slice(last));
    // a pattern made only of placeholders would match anything
    if (!HANGUL.test(key.replace(/\{\d+\}/g, ''))) continue;
    const en = d[key];
    // values come back in placeholder order: rename {k} in the English to the capture position
    const mapped = en.replace(/\{(\d+)\}/g, (_, k) => `{${order.indexOf(Number(k))}}`);
    templates.push({ re: new RegExp('^' + src + '$'), en: mapped, n: order.length });
  }
  const uniq = [...new Set(phrases.filter((p) => p && d[p] !== undefined))].sort((a, b) => b.length - a.length);
  phraseRe = uniq.length ? new RegExp(uniq.map(escapeRe).join('|'), 'g') : null;
}

/**
 * HTML templates (innerHTML) reach the page as separate text nodes, one per piece between tags: each
 * Korean piece also gets its own entry, paired with the English piece in the same place.
 */
function withHtmlPieces(d: Record<string, string>): Record<string, string> {
  const out = { ...d };
  const TAG = /<[^>]*>/;
  for (const [k, v] of Object.entries(d)) {
    if (!TAG.test(k) || !TAG.test(v)) continue;
    const ks = k.split(TAG);
    const vs = v.split(TAG);
    if (ks.length !== vs.length) continue;
    ks.forEach((piece, i) => {
      const key = piece.trim();
      if (key && HANGUL.test(key) && out[key] === undefined) out[key] = vs[i].trim();
    });
  }
  return out;
}

export function hasDictionary() {
  return dict !== null;
}

function lookup(s: string, depth: number): string {
  const d = dict!;
  const hit = d[s];
  if (hit !== undefined) return hit;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s)!;
  if (m[2] !== s) {
    const inner = d[m[2]];
    if (inner !== undefined) return m[1] + inner + m[3];
  }
  if (depth < 4) {
    for (const tp of templates) {
      const r = tp.re.exec(s);
      if (!r) continue;
      return tp.en.replace(/\{(\d+)\}/g, (_, i) => {
        const v = r[Number(i) + 1] ?? '';
        return HANGUL.test(v) ? lookup(v, depth + 1) : v;
      });
    }
    if (s.includes('\n')) return s.split('\n').map((line) => (HANGUL.test(line) ? lookup(line, depth + 1) : line)).join('\n');
  }
  // composed text: known phrases inside it, then single known words ("불 창")
  let out = phraseRe ? s.replace(phraseRe, (p) => d[p] ?? p) : s;
  if (HANGUL.test(out)) out = out.replace(HANGUL_WORD, (w) => d[w] ?? w);
  return out;
}

/** The text in the current language (Korean source text in, English out when English is on). */
export function t(s: string): string {
  if (current === 'ko' || !dict || !s || !HANGUL.test(s)) return s;
  const c = cache.get(s);
  if (c !== undefined) return c;
  const out = lookup(s, 0);
  if (cache.size > 4000) cache.clear();
  cache.set(s, out);
  return out;
}

/** For tests: switch without touching storage or reloading. */
export function forceLang(l: Lang) {
  current = l;
  cache.clear();
}

/** Loads the English dictionary when English is on (Korean needs nothing). */
export async function loadLanguage() {
  if (current !== 'en') return;
  const m = await import('./en.json');
  installDictionary((m.default ?? m) as Record<string, string>);
  if (typeof document !== 'undefined') document.documentElement.lang = 'en';
}
