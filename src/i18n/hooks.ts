// Where translated text reaches the screen: Phaser texts and the page's HTML (login, ranking, chat,
// install help, invitations). Installed once at boot, only when English is on.
import Phaser from 'phaser';
import { getLang, t } from './index';

const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;

/** Texts that show what players typed (names, chat): never translated. */
const raw = new WeakSet<object>();
export function keepRaw<T extends object>(o: T): T {
  raw.add(o);
  return o;
}

let hooked = false;

export function installTextHook() {
  if (hooked || getLang() === 'ko') return;
  hooked = true;
  const proto = Phaser.GameObjects.Text.prototype as unknown as { setText: (v: string | string[]) => unknown };
  const orig = proto.setText;
  proto.setText = function (this: object, value: string | string[]) {
    if (!raw.has(this)) {
      if (typeof value === 'string') value = t(value);
      else if (Array.isArray(value)) value = value.map((v) => (typeof v === 'string' ? t(v) : v));
    }
    return orig.call(this, value);
  };
}

const ATTRS = ['placeholder', 'title', 'aria-label'];

function skip(node: Node): boolean {
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  if (!el) return false;
  if (el.closest('style,script,[data-raw],textarea,input')) return true;
  return false;
}

function fixText(node: Text) {
  const v = node.data;
  if (!HANGUL.test(v) || skip(node)) return;
  const out = t(v);
  if (out !== v) node.data = out;
}

function fixAttrs(el: Element) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v && HANGUL.test(v) && !skip(el)) {
      const out = t(v);
      if (out !== v) el.setAttribute(a, out);
    }
  }
}

function fixTree(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return fixText(root as Text);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  fixAttrs(root as Element);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) fixText(n as Text);
    else fixAttrs(n as Element);
  }
}

/** Translates the page's HTML as it appears and changes. */
export function installDomHook() {
  if (getLang() === 'ko' || typeof document === 'undefined') return;
  document.title = t(document.title);
  fixTree(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') fixText(m.target as Text);
      else if (m.type === 'attributes') fixAttrs(m.target as Element);
      else m.addedNodes.forEach((n) => fixTree(n));
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
