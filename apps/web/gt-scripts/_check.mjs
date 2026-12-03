import { readFileSync } from "node:fs";
import { loadStrTables } from "./scan-core.mjs";

const { locales, tables } = await loadStrTables("/Users/jacksonotto/code/inventory-manager/apps/web/scripts/gt/locales");
const en = tables.en;
const locs = locales.filter((l) => l !== "en");

console.log("=== STR sources where ALL non-en locales equal English (untranslated) ===");
let n = 0;
for (const [src, enVal] of Object.entries(en)) {
  const allEn = locs.every((l) => tables[l] && tables[l][src] === enVal);
  if (allEn) {
    n++;
    console.log("  STR: " + JSON.stringify(src).slice(0, 90));
  }
}
console.log("  STR count:", n);

const manifest = JSON.parse(readFileSync("/Users/jacksonotto/code/inventory-manager/apps/web/scripts/gt/.jsx-manifest.json", "utf8"));
console.log("\n=== JSX entries where ALL non-en locales equal English (untranslated) ===");
let jn = 0;
for (const e of manifest) {
  const t = e.targets;
  if (!t) continue;
  const allEn = locs.every((l) => JSON.stringify(t[l]) === JSON.stringify(t.en));
  if (allEn) {
    jn++;
    console.log("  JSX [" + e.id + "]: " + JSON.stringify(e.jsx).slice(0, 80));
  }
}
console.log("  JSX count:", jn);
