// Extracts every Korean string literal and template literal from src/ (used by the i18n coverage test
// and to build the English dictionary). Template literals become keys with {0}, {1}… placeholders.
// Usage: node tools/i18n/extract.mjs [--json out.json]
import { parseAst } from 'rolldown/parseAst';
import fs from 'node:fs';
import path from 'node:path';

const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;

export function walkFiles(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(p, out);
    else if (/\.ts$/.test(e.name) && !/\.d\.ts$/.test(e.name)) out.push(p);
  }
  return out;
}

/** Literal call sites that are not shown to the player (console messages, comments-as-strings…). */
function skipCall(node) {
  const c = node?.callee;
  if (!c) return false;
  if (c.type === 'MemberExpression' && c.object?.name === 'console') return true;
  return false;
}

export function extractFile(file) {
  const src = fs.readFileSync(file, 'utf8');
  const ast = parseAst(src, { lang: 'ts' }, file);
  const found = [];
  const visit = (node, parent) => {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'CallExpression' && skipCall(node)) return;
    // import specifiers and type-only positions never reach the screen
    if (node.type === 'ImportDeclaration' || node.type === 'TSLiteralType' || node.type === 'TSEnumMember') return;
    if (node.type === 'Literal' && typeof node.value === 'string') {
      if (HANGUL.test(node.value)) found.push({ key: node.value, kind: 'str' });
    } else if (node.type === 'TemplateLiteral') {
      const parts = node.quasis.map((q) => q.value.cooked ?? q.value.raw);
      if (parts.some((p) => HANGUL.test(p))) {
        let key = parts[0];
        for (let i = 1; i < parts.length; i++) key += `{${i - 1}}` + parts[i];
        found.push({ key, kind: node.expressions.length ? 'tpl' : 'str' });
      }
    }
    for (const k of Object.keys(node)) {
      if (k === 'parent') continue;
      const v = node[k];
      if (Array.isArray(v)) v.forEach((x) => x && typeof x === 'object' && visit(x, node));
      else if (v && typeof v === 'object' && typeof v.type === 'string') visit(v, node);
    }
  };
  visit(ast.program ?? ast, null);
  return found;
}

export function extractAll(root = 'src', skip = /[\\/]i18n[\\/]/) {
  const map = new Map();
  for (const f of walkFiles(root)) {
    if (skip.test(f)) continue;
    for (const e of extractFile(f)) {
      const cur = map.get(e.key);
      if (cur) cur.files.add(path.relative('.', f));
      else map.set(e.key, { ...e, files: new Set([path.relative('.', f)]) });
    }
  }
  return map;
}

if (process.argv[1] && process.argv[1].endsWith('extract.mjs')) {
  const map = extractAll();
  const outIdx = process.argv.indexOf('--json');
  const list = [...map.values()].map((e) => ({ key: e.key, kind: e.kind, files: [...e.files] }));
  if (outIdx > 0) fs.writeFileSync(process.argv[outIdx + 1], JSON.stringify(list, null, 1));
  const tpl = list.filter((e) => e.kind === 'tpl').length;
  console.log('unique', list.length, 'templates', tpl, 'chars', list.reduce((n, e) => n + e.key.length, 0));
}
