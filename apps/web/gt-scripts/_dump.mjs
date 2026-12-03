import { readFileSync, writeFileSync } from "node:fs";
import { loadStrTables, parseJsxMessages } from "./scan-core.mjs";

const ROOT = "/Users/jacksonotto/code/inventory-manager/apps/web/scripts/gt";
const { locales, tables } = await loadStrTables(ROOT + "/locales");
const en = tables.en;
const sources = Object.keys(en);

const manifest = JSON.parse(readFileSync(ROOT + "/.jsx-manifest.json", "utf8"));
// manifest entries: { id, jsx, bindings, source }
const jsxList = manifest.map((e) => ({ id: e.id, jsx: e.jsx }));

writeFileSync(
  ROOT + "/_sources.json",
  JSON.stringify({ sources, jsx: jsxList }, null, 2)
);
console.log("STR sources:", sources.length);
console.log("JSX entries:", jsxList.length);
console.log("\n--- STR sources ---");
sources.forEach((s) => console.log(JSON.stringify(s)));
console.log("\n--- JSX (id | jsx) ---");
jsxList.forEach((e) => console.log(e.id + "  ||  " + JSON.stringify(e.jsx)));
