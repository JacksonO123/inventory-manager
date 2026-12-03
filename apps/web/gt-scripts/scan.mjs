#!/usr/bin/env node
/**
 * Read-only translation work-list.
 *
 * Scans the app source for every gt()/getGT() string and every <T>…</T> block,
 * then reports each as COVERED (already in the translation tables) or MISSING
 * (needs translating), with the file:line and a context snippet for each use.
 * It also lists STALE entries — strings present in the tables but no longer
 * referenced by the source.
 *
 * Exits non-zero if anything is MISSING, so it can gate CI / pre-commit.
 *
 *   node apps/web/gt-scripts/scan.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import {
  walkSource,
  scanGtStrings,
  scanJsxBlocks,
  loadTranslations,
  normalize
} from './scan-core.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const files = [...walkSource()];
const strFindings = scanGtStrings(files);
const jsxFindings = scanJsxBlocks(files);

const { tables } = loadTranslations(path.join(here, 'translations.json'));
const en = tables.en;

// Coverage for <T> messages comes from the manifest written by the last
// generate.mjs run. If it is missing, tell the user to run generate first.
const manifestPath = path.join(here, '.jsx-manifest.json');
let jsxEntries = [];
try {
  jsxEntries = JSON.parse(readFileSync(manifestPath, 'utf8'));
} catch {
  console.error(
    `No ${path.basename(manifestPath)} found — run "node gt-scripts/generate.mjs" first to record coverage.`
  );
  process.exit(2);
}
// Match JSX by real structure (sourceJsxChildren), not snippet text: two <T>
// blocks that differ only in binding expressions share one structure and one key.
const coveredStructures = new Set(jsxEntries.map((e) => JSON.stringify(e.source)));
const findingStructures = new Set(jsxFindings.map((f) => f.structure));

const missingStr = strFindings.filter((f) => !(f.source in en));
const missingJsx = jsxFindings.filter((f) => !coveredStructures.has(f.structure));
const staleStr = Object.keys(en).filter((s) => !strFindings.some((f) => f.source === s));
const staleJsx = jsxEntries.filter((e) => !findingStructures.has(JSON.stringify(e.source)));

let anyMissing = missingStr.length + missingJsx.length > 0;

const locs = (f) => f.locations.map((l) => `      ${l.file}:${l.line}   ${l.snippet}`).join('\n');

console.log('GT translation scan');
console.log('===================');
console.log('');

console.log(`STRING messages (gt / getGT)  — ${strFindings.length} found`);
console.log('-'.repeat(60));
for (const f of strFindings) {
  const covered = f.source in en;
  console.log(
    `  [${covered ? 'COVERED ' : 'MISSING '}] ${JSON.stringify(f.source)}${f.icu ? '  (icu)' : ''}`
  );
  if (!covered) console.log(locs(f));
}

console.log('');
console.log(`JSX messages (<T>)  — ${jsxFindings.length} found`);
console.log('-'.repeat(60));
for (const f of jsxFindings) {
  const covered = coveredStructures.has(f.structure);
  const one = normalize(f.snippet).slice(0, 60);
  console.log(
    `  [${covered ? 'COVERED ' : 'MISSING '}] ${one}${covered ? '' : '  ' + f.locations.length + ' use(s)'}`
  );
  if (!covered) console.log(locs(f));
}

console.log('');
console.log(`STALE (in tables, not in source)  — ${staleStr.length + staleJsx.length}`);
console.log('-'.repeat(60));
for (const s of staleStr) console.log(`  STR  ${JSON.stringify(s)}`);
for (const e of staleJsx)
  console.log(`  JSX  id=${e.id}  ${JSON.stringify(normalize(e.jsx ?? ''))}`);

console.log('');
console.log('Summary');
console.log('-'.repeat(60));
console.log(
  `  STR  ${strFindings.length - missingStr.length} covered, ${missingStr.length} missing`
);
console.log(
  `  JSX  ${jsxFindings.length - missingJsx.length} covered, ${missingJsx.length} missing`
);
console.log(`  STALE  ${staleStr.length} STR, ${staleJsx.length} JSX`);

process.exit(anyMissing ? 1 : 0);
