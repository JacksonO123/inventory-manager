#!/usr/bin/env node
/**
 * Offline GT translation-file generator.
 *
 * The General Translation (GT) platform is not reachable from this repo (no
 * API credentials), so the `public/_gt/[locale].json` dictionaries are produced
 * locally. Keys are computed with the *real* GT runtime (`prepareT` +
 * `hashMessage`) so they match exactly what the client/server runtime looks up.
 *
 *   - STRING messages (gt('text'))
 *       gt()/useGT()/getGT() look up with $format 'ICU' (createLookupOptions),
 *       so key = hashMessage(text, { $format: 'ICU' })
 *       value = the translated string
 *
 *   - JSX  <T> messages
 *       The exact <T>…</T> JSX is compiled with the real Babel JSX transform
 *       (same one Next.js uses) to obtain the real `sourceJsxChildren`, then
 *       key = hashMessage(sourceJsxChildren, targetOptions).
 *       value = the translated value: a plain string for text-only <T>, or an
 *       array that mirrors `sourceJsxChildren` (translated text leaves plus
 *       `{"i":N,"k":"_gt_value_N","v":"v"}` variable placeholders, and
 *       `{"t":"<tag>","i":N,"c":…}` wrappers for nested elements). The runtime
 *       renderer walks the target and re-injects the live variable values.
 *
 * All translation content lives in ONE file: ./translations.json
 *   {
 *     "locales": ["en", "zh", …],            // en = source of truth
 *     "str":  { "<source>": { en, zh, … } }, // gt()/getGT() strings
 *     "jsx":  [ { id, jsx, bindings?, targets: { en, zh, … } } ]  // <T>…</T>
 *   }
 * The generator validates that every locale covers every source, then writes
 * public/_gt/<locale>.json for all of them. `en` is the default locale and
 * always renders the source text.
 *
 * Run from anywhere via:  node apps/web/gt-scripts/generate.mjs
 */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import React from "react";

const req = createRequire(fileURLToPath(await import.meta.resolve("gt-next")));
const { initializeI18nConfig, hashMessage } = req("gt-i18n/internal");

const DEFAULT_LOCALE = "en";

// ---------------------------------------------------------------------------
// Load the single source of truth: ./translations.json
// ---------------------------------------------------------------------------
const DATA = JSON.parse(
  readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "translations.json"), "utf8")
);
const LOCALES = DATA.locales;
initializeI18nConfig({ defaultLocale: DEFAULT_LOCALE, locales: LOCALES });

// Per-locale string tables: { loc: { source: translation } }.
// `en` is the source of truth (key = source text).
const STR = Object.fromEntries(
  LOCALES.map((loc) => [
    loc,
    Object.fromEntries(Object.keys(DATA.str).map((source) => [source, DATA.str[source][loc]]))
  ])
);
const en = STR.en;

// ---------------------------------------------------------------------------
// JSX compilation helpers: compile exact <T>…</T> JSX to obtain the real
// `sourceJsxChildren` (and therefore the correct lookup key).
// ---------------------------------------------------------------------------
const pnpmRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../node_modules/.pnpm"
);
const findPkg = (pkgPath) =>
  execSync(`find "${pnpmRoot}" -path "*/node_modules/${pkgPath}/package.json" | head -1`, {
    cwd: process.cwd()
  })
    .toString()
    .trim()
    .replace(/package\.json$/, "");

const RC = execSync(
  `find "${pnpmRoot}" -path "*@generaltranslation+react-core@11.4.24*/node_modules/@generaltranslation/react-core/dist" | head -1`,
  { cwd: process.cwd() }
)
  .toString()
  .trim();

const { prepareT } = req(RC + "/utils/translation/prepareT.shared.mjs");
const { renderPreparedT } = req(RC + "/utils/rendering/renderPipeline.mjs");
const { transformSync } = req(findPkg("@babel/core") + "/lib/index.js");
const jsxPlugin = findPkg("@babel/plugin-transform-react-jsx") + "/lib/index.js";

// Faithful stand-in for gt-next's <Var> (real one: `function({children}){return children}`,
// `_gtt = 'variable-variable'`).
const Var = (props) => null;
Var._gtt = "variable-variable";
Var.displayName = "Var";

/**
 * Compile an exact `<T>…</T>` snippet (classic runtime) and return the real
 * `sourceJsxChildren` that the GT runtime computes for it. `bindings` supplies
 * values for free identifiers (children, memberName, member, adminType, …).
 */
function sourceJsxChildren(jsxSnippet, bindings = {}) {
  const code = transformSync(`const __result = (${jsxSnippet});`, {
    plugins: [[jsxPlugin, { runtime: "classic" }]]
  }).code;
  const names = ["React", "T", "Var", "gt", ...Object.keys(bindings)];
  const fn = new Function(...names, code + "\nreturn __result;");
  const el = fn(React, Symbol("T"), Var, (s) => s, ...Object.values(bindings));
  const p = prepareT({ sourceChildren: el.props.children, params: {}, locale: DEFAULT_LOCALE });
  return p.sourceJsxChildren;
}

// gt()/useGT()/getGT() all look up with $format 'ICU' (createLookupOptions).
const strKey = (text) => hashMessage(text, { $format: "ICU" });
// Verified: the hash is locale-independent and equals
// hashMessage(sourceJsxChildren, targetOptions) from prepareT.
const jsxKey = (source) => hashMessage(source, { $format: "JSX" });

// ---------------------------------------------------------------------------
// Completeness validation: every locale must translate every source string.
// ---------------------------------------------------------------------------
const SOURCES = Object.keys(en);
for (const [loc, table] of Object.entries(STR)) {
  const missing = SOURCES.filter((s) => !(s in table));
  const extra = Object.keys(table).filter((s) => !(s in en));
  if (missing.length)
    throw new Error(`[${loc}] missing ${missing.length} source(s): ${missing.join(" | ")}`);
  if (extra.length)
    throw new Error(`[${loc}] has ${extra.length} unknown source(s): ${extra.join(" | ")}`);
  const empty = Object.entries(table).filter(([, v]) => typeof v !== "string" || v.trim() === "");
  if (empty.length) throw new Error(`[${loc}] has ${empty.length} empty translation(s)`);
}

// ---------------------------------------------------------------------------
// JSX <T> messages — from translations.json (single source of truth).
//
// Each entry: { id, jsx (exact <T> source), bindings?, targets: { <locale>: target } }.
// `jsx` is the EXACT <T>…</T> source (copied from the component) so the real
// Babel JSX transform yields the same `sourceJsxChildren` the runtime computes.
// Targets mirror that structure: translated text leaves plus the same variable
// placeholders (`{"i":N,"k":"_gt_value_N","v":"v"}`) and element wrappers
// (`{"t":"<tag>","i":N,"c":…}`). Text-only <T> use a plain string.
// ---------------------------------------------------------------------------
const JSX_MESSAGES = DATA.jsx;

// Every locale must have a non-empty target for every JSX message.
for (const { id, targets } of JSX_MESSAGES) {
  const empty = LOCALES.filter(
    (loc) => targets[loc] === undefined || targets[loc] === null || targets[loc] === ""
  );
  if (empty.length) throw new Error(`[JSX ${id}] empty target(s) for: ${empty.join(", ")}`);
}

// ---------------------------------------------------------------------------
// Build the dictionaries and write them out.
// ---------------------------------------------------------------------------
const dicts = Object.fromEntries(LOCALES.map((l) => [l, {}]));

for (const source of SOURCES) {
  const key = strKey(source);
  for (const loc of LOCALES) dicts[loc][key] = STR[loc][source];
}

const jsxManifest = [];
for (const { id, jsx, bindings, targets } of JSX_MESSAGES) {
  const source = sourceJsxChildren(jsx, bindings);
  const key = jsxKey(source);
  for (const loc of LOCALES) dicts[loc][key] = targets[loc];
  jsxManifest.push({ id, jsx, bindings, source });
  console.log(`JSX  ${id.padEnd(20)} key=${key}  source=${JSON.stringify(source)}`);
}

// Manifest of the JSX messages this run covered. Consumed by scan.mjs /
// scaffold.mjs so they can tell "already translated" from "needs work" without
// re-parsing this file or re-running the runtime.
writeFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), ".jsx-manifest.json"),
  JSON.stringify(jsxManifest, null, 2) + "\n"
);

const outDir = path.resolve(fileURLToPath(import.meta.url), "../../public/_gt");
for (const loc of LOCALES) {
  writeFileSync(path.join(outDir, `${loc}.json`), JSON.stringify(dicts[loc], null, 2) + "\n");
  console.log(`Wrote ${loc}.json (${Object.keys(dicts[loc]).length} entries)`);
}
console.log(`\nTotal distinct messages: ${Object.keys(dicts.en).length}`);
