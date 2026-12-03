/**
 * Dependency-free source scanner for GT translation strings.
 *
 * Walks the app source tree and reports every translatable string the code
 * actually uses:
 *
 *   - STRING messages:  gt('…') / getGT('…')  (the `const gt = useGT()` form
 *     also resolves to a `gt('…')` call, so it is covered by the same regex).
 *     The source text may contain ICU placeholders, e.g. gt('Hi {name}', …).
 *
 *   - JSX messages:     <T>…</T>  (possibly multi-line, possibly containing
 *     <Var>{…}</Var> bindings or nested elements).
 *
 * Each finding carries its location(s) and a short context snippet so a
 * translator can see *where* and *how* a string is used. Nothing here touches
 * the GT runtime — it is fast and always runs, so it can gate CI.
 *
 * Matching against what is already translated:
 *   - STR  : by exact source text (the `en` table keys are the source of truth).
 *   - JSX  : by normalized snippet text (generate.mjs stores the exact <T>…</T>
 *            source in each entry's `jsx` field, so normalized text matches).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import React from 'react';

const SRC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');

/** Recursively yield every .ts / .tsx file under `dir`. */
export function* walkSource(dir = SRC_DIR) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) yield* walkSource(p);
    else if (/\.(tsx?|jsx?)$/.test(name)) yield p;
  }
}

/** Collapse internal whitespace runs to a single space and trim. */
export function normalize(s) {
  return s.replace(/\s+/g, ' ').trim();
}

// ---------------------------------------------------------------------------
// Runtime JSX structure. Two <T> snippets that differ only in their binding
// expressions (e.g. <Var>{a.b}</Var> vs <Var>{c.d}</Var>) compile to the SAME
// `sourceJsxChildren` and therefore the SAME GT key. So coverage must be judged
// on the real structure, not the snippet text. We reuse the exact same
// machinery generate.mjs uses (real Babel JSX transform + prepareT).
// ---------------------------------------------------------------------------
let _jsx = null;
function jsxRuntime() {
  if (_jsx) return _jsx;
  const req = createRequire(fileURLToPath(import.meta.resolve('gt-next')));
  const { initializeI18nConfig } = req('gt-i18n/internal');
  initializeI18nConfig({ defaultLocale: 'en', locales: ['en'] });
  const pnpmRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../../../node_modules/.pnpm'
  );
  const findPkg = (p) =>
    execSync(`find "${pnpmRoot}" -path "*/node_modules/${p}/package.json" | head -1`, {
      cwd: process.cwd()
    })
      .toString()
      .trim()
      .replace(/package\.json$/, '');
  const RC = execSync(
    `find "${pnpmRoot}" -path "*@generaltranslation+react-core@11.4.24*/node_modules/@generaltranslation/react-core/dist" | head -1`,
    { cwd: process.cwd() }
  )
    .toString()
    .trim();
  const { prepareT } = req(RC + '/utils/translation/prepareT.shared.mjs');
  const { transformSync } = req(findPkg('@babel/core') + '/lib/index.js');
  const jsxPlugin = findPkg('@babel/plugin-transform-react-jsx') + '/lib/index.js';
  const Var = (props) => null;
  Var._gtt = 'variable-variable';
  Var.displayName = 'Var';
  const dummy = new Proxy(function () {}, {
    get: () => dummy,
    apply: () => dummy
  });
  _jsx = {
    structure(jsxSnippet, bindings = {}) {
      const code = transformSync(`const __r = (${jsxSnippet});`, {
        plugins: [[jsxPlugin, { runtime: 'classic' }]]
      }).code;
      const baseNames = ['React', 'T', 'Var', 'gt', ...Object.keys(bindings)];
      const baseArgs = [React, Symbol('T'), Var, (s) => s, ...Object.values(bindings)];
      const extra = {};
      for (let attempt = 0; attempt < 32; attempt++) {
        const names = [...baseNames, ...Object.keys(extra)];
        const args = [...baseArgs, ...Object.values(extra)];
        try {
          const fn = new Function(...names, code + '\nreturn __r;');
          const el = fn(...args);
          return prepareT({
            sourceChildren: el.props.children,
            params: {},
            locale: 'en'
          }).sourceJsxChildren;
        } catch (e) {
          // A free identifier we did not supply (e.g. a raw {foo} not wrapped
          // in <Var>). Feed it the dummy and retry; the value is irrelevant to
          // the structure.
          const m = e instanceof ReferenceError ? e.message.match(/^(\w+) is not defined/) : null;
          if (m && !(m[1] in extra)) {
            extra[m[1]] = dummy;
            continue;
          }
          throw e;
        }
      }
      throw new Error('too many free identifiers in ' + jsxSnippet);
    }
  };
  return _jsx;
}

/**
 * Real `sourceJsxChildren` structure for an exact <T> snippet. Binding
 * expressions are irrelevant to the structure (they only supply values), so we
 * feed every free identifier a self-returning dummy that never throws on
 * `a.b.c` paths. Returns a JSON string suitable for a structural key.
 */
export function jsxStructure(jsxSnippet, bindings = {}) {
  const dummy = new Proxy(function () {}, {
    get: () => dummy,
    apply: () => dummy
  });
  const values = {};
  for (const k of Object.keys(bindings)) values[k] = dummy;
  return JSON.stringify(jsxRuntime().structure(jsxSnippet, values));
}

/**
 * Split source text into lines, returning 1-based line numbers. Used to map a
 * character offset back to a line for reporting.
 */
function lineIndex(text) {
  const lines = text.split('\n');
  const starts = [0];
  for (let i = 0; i < lines.length; i++) starts.push(starts[i] + lines[i].length + 1);
  return { lines, starts };
}

function lineOf(starts, idx) {
  let lo = 0,
    hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= idx) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1; // 1-based
}

/** A one-line context snippet for the line containing `idx`, trimmed. */
function ctxSnippet(lines, lineNo) {
  const line = lines[lineNo - 1] ?? '';
  const clean = line.replace(/\s+/g, ' ').trim();
  return clean.length > 90 ? clean.slice(0, 87) + '…' : clean;
}

/**
 * Extract every gt('…') / getGT('…') literal.
 * Returns [{ source, icu, locations: [{file,line,snippet}] }].
 */
export function scanGtStrings(files) {
  const map = new Map(); // source -> {icu, locations:[]}
  const re = /\b(?:gt|getGT)\(\s*(['"])((?:\\.|(?!\1).)*)\1/g;
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    const { lines, starts } = lineIndex(text);
    const rel = path.relative(process.cwd(), file);
    let m;
    re.lastIndex = 0;
    while ((m = re.exec(text))) {
      const source = m[2];
      const entry = map.get(source) ?? {
        source,
        icu: /\{[a-zA-Z_][\w.]*\}/.test(source),
        locations: []
      };
      entry.locations.push({
        file: rel,
        line: lineOf(starts, m.index),
        snippet: ctxSnippet(lines, lineOf(starts, m.index))
      });
      map.set(source, entry);
    }
  }
  return [...map.values()];
}

/**
 * Extract every <T>…</T> block, nested-tag aware.
 * Returns [{ snippet, bindings, locations: [{file,line,snippet}] }].
 *
 * `bindings` are the free identifiers referenced inside <Var>{…}</Var>
 * (the values generate.mjs must supply when it compiles the snippet).
 */
export function scanJsxBlocks(files) {
  const map = new Map(); // normalized snippet -> {snippet, bindings:Set, locations:[]}
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    const { lines, starts } = lineIndex(text);
    const rel = path.relative(process.cwd(), file);
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf('<T>', i);
      if (open === -1) break;
      const close = text.indexOf('</T>', open);
      if (close === -1) break;
      const inner = text.slice(open + 3, close);
      const snippet = text.slice(open, close + 4);
      const bindings = extractBindings(inner);
      const key = normalize(snippet);
      const entry = map.get(key) ?? {
        snippet,
        bindings: new Set(bindings),
        locations: []
      };
      for (const b of bindings) entry.bindings.add(b);
      entry.locations.push({
        file: rel,
        line: lineOf(starts, open),
        snippet: ctxSnippet(lines, lineOf(starts, open))
      });
      map.set(key, entry);
      i = close + 4;
    }
  }
  return [...map.values()].map((e) => {
    const bindings = [...e.bindings];
    return {
      snippet: e.snippet,
      bindings,
      structure: jsxStructure(e.snippet, Object.fromEntries(bindings.map((b) => [b, 0]))),
      locations: e.locations
    };
  });
}

/** Free identifiers referenced inside <Var>{…}</Var> (the binding names). */
function extractBindings(inner) {
  const out = new Set();
  const re = /<Var>\s*\{([^}]+)\}\s*<\/Var>/g;
  let m;
  while ((m = re.exec(inner))) {
    const expr = m[1].trim();
    // `a.b` -> a ; `a` -> a ; skip literals/keywords.
    const ident = expr.split(/[.[\s]/)[0];
    if (/^[a-zA-Z_$][\w$]*$/.test(ident)) out.add(ident);
  }
  return out;
}

/**
 * Load the per-locale STR tables. `en` keys are the source strings.
 * Returns { locales: [..], tables: {loc: {source: translation}} }.
 */
export async function loadStrTables(localesDir) {
  const locales = readdirSync(localesDir)
    .filter((f) => f.endsWith('.mjs'))
    .map((f) => f.replace(/\.mjs$/, ''))
    .sort();
  const tables = {};
  for (const loc of locales) {
    tables[loc] = (await import(path.join(localesDir, loc + '.mjs'))).default;
  }
  return { locales, tables };
}

/**
 * Parse the JSX_MESSAGES entries out of generate.mjs *textually* (no import,
 * so we never execute the runtime just to read the list). Returns
 * [{ id, jsx, bindings, targets }] where `jsx` is the exact <T> source string.
 */
export function parseJsxMessages(generatePath) {
  const text = readFileSync(generatePath, 'utf8');
  const start = text.indexOf('const JSX_MESSAGES');
  if (start === -1) return [];
  // Find the array literal that follows.
  const arrOpen = text.indexOf('[', start);
  let depth = 0;
  let end = -1;
  for (let i = arrOpen; i < text.length; i++) {
    const c = text[i];
    if (c === '[') depth++;
    else if (c === ']') {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  const arrText = text.slice(arrOpen, end + 1);
  const entries = [];
  // Walk top-level objects in the array.
  let i = 0;
  while (i < arrText.length) {
    const objOpen = arrText.indexOf('{', i);
    if (objOpen === -1) break;
    // find matching close for this object
    let d = 0,
      j = objOpen;
    for (; j < arrText.length; j++) {
      const c = arrText[j];
      if (c === '{') d++;
      else if (c === '}') {
        d--;
        if (d === 0) break;
      }
    }
    const objText = arrText.slice(objOpen, j + 1);
    entries.push(parseEntry(objText));
    i = j + 1;
  }
  return entries;
}

/** Pull the `id`, `jsx`, and `bindings` fields out of one entry object. */
function parseEntry(objText) {
  const id = objText.match(/id:\s*['"]([^'"]*)['"]/)?.[1] ?? '';
  const jsx = objText.match(/jsx:\s*`([^`]*)`/s)?.[1] ?? null;
  let bindings = {};
  const bMatch = objText.match(/bindings:\s*\{([\s\S]*?)\}\s*,/);
  if (bMatch) {
    // crude: capture top-level `name: value` pairs (values are strings/numbers)
    const re = /(\w+)\s*:\s*(['"]([^'"]*)['"]|\d+)/g;
    let m;
    while ((m = re.exec(bMatch[1]))) {
      bindings[m[1]] = m[3] ?? m[2];
    }
  }
  return { id, jsx, bindings };
}
