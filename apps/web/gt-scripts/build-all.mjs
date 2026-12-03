// Generates the complete new JSX_MESSAGES array as JavaScript code and
// updates the STR locale tables. Writes:
//   /tmp/opencode/new-jsx-messages.js  – the new JSX_MESSAGES entries (JS code)
//   ./locales/<loc>.mjs               – updated STR tables (in place)
//
// Run: node scripts/gt/build-all.mjs
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readdirSync, statSync } from "node:fs";

const LOCALES = [
  "en",
  "zh",
  "hi",
  "es",
  "fr",
  "bn",
  "pt",
  "ru",
  "id",
  "de",
  "ja",
  "tr",
  "vi",
  "ko",
  "it",
  "el",
  "pl",
  "nl",
  "uk",
  "ro"
];
const tables = {};
for (const loc of LOCALES) tables[loc] = (await import("./locales/" + loc + ".mjs")).default;
const en = tables.en;

const groups = JSON.parse(readFileSync("/tmp/opencode/t-groups.json", "utf8"));
const textMsgs = groups.filter((g) => typeof g.source === "string");
const varMsgs = groups.filter((g) => typeof g.source !== "string");

// --- gt() literal detection (both quote styles) ---
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src");
function* walk(dir) {
  for (const e of readdirSync(dir)) {
    const p = path.join(dir, e);
    const s = statSync(p);
    if (s.isDirectory()) yield* walk(p);
    else if (e.endsWith(".tsx") || e.endsWith(".ts")) yield p;
  }
}
const gtSingle = /\bgt\(\s*'((?:[^'\\]|\\.)*)'/g;
const gtDouble = /\bgt\(\s*"((?:[^"\\]|\\.)*)"/g;
const gtLiterals = new Set();
for (const file of walk(root)) {
  const src = readFileSync(file, "utf8");
  let m;
  gtSingle.lastIndex = 0;
  while ((m = gtSingle.exec(src))) gtLiterals.add(m[1]);
  gtDouble.lastIndex = 0;
  while ((m = gtDouble.exec(src))) gtLiterals.add(m[1]);
}

// --- Identify STR removals ---
const strRemovals = new Set();
for (const g of textMsgs) {
  const text = g.source;
  if (text in en && !gtLiterals.has(text)) strRemovals.add(text);
}
const varIcuSources = [
  "{name}'s org",
  "Add {name}",
  "Add {type}",
  "Item {id}",
  "Reservations longer than {hours} hours need an admin to approve them.",
  "Status: {status}"
];
for (const s of varIcuSources) {
  if (s in en && !gtLiterals.has(s)) strRemovals.add(s);
}

// --- Helper: escape a string for use in a JS template literal ---
function jsStr(s) {
  return JSON.stringify(s);
}

// --- Build text-only JSX entries ---
const textEntries = [];
for (const g of textMsgs) {
  const text = g.source;
  const inStr = text in en;
  const inGt = gtLiterals.has(text);
  const targets = {};
  for (const loc of LOCALES) {
    targets[loc] = inStr ? tables[loc][text] : text;
  }
  textEntries.push({ text, targets, inStr, inGt });
}

// --- Build VAR JSX entries ---
// For each new VAR message, derive targets from ICU translations.
const varDefs = [
  {
    icuSource: "{name}'s org",
    varName: "name",
    jsxId: "names-org",
    jsx: "<T>\n              <Var>{itemName}</Var>'s org\n            </T>",
    bindings: { itemName: "X" }
  },
  {
    icuSource: "Add {name}",
    varName: "name",
    jsxId: "add-var",
    jsx: "<T>\n                      Add <Var>{memberName}</Var>\n                    </T>",
    bindings: { memberName: "X" }
  },
  {
    icuSource: "Item {id}",
    varName: "id",
    jsxId: "item-id",
    jsx: "<T>\n                      Item <Var>{reservation.itemId}</Var>\n                    </T>",
    bindings: { reservation: { itemId: "X" } }
  },
  {
    icuSource: "Reservations longer than {hours} hours need an admin to approve them.",
    varName: "hours",
    jsxId: "reservations-longer",
    jsx: "<T>\n                      Reservations longer than <Var>{MAX_FREE_RESERVE_HOURS}</Var> hours need an admin to approve them.\n                    </T>",
    bindings: { MAX_FREE_RESERVE_HOURS: 48 }
  },
  {
    icuSource: "Status: {status}",
    varName: "status",
    jsxId: "status-label",
    jsx: "<T>\n                      Status: <Var>{reservation.status}</Var>\n                    </T>",
    bindings: { reservation: { status: "X" } }
  }
];

const varEntries = [];
for (const vd of varDefs) {
  const targets = {};
  for (const loc of LOCALES) {
    const trans = tables[loc][vd.icuSource];
    if (trans === undefined) {
      console.error(`MISSING: ${vd.icuSource} in ${loc}`);
      targets[loc] = vd.icuSource;
      continue;
    }
    const placeholder = `{${vd.varName}}`;
    const parts = trans.split(placeholder);
    if (parts.length !== 2) {
      console.error(`UNEXPECTED: ${vd.icuSource} in ${loc}: ${JSON.stringify(trans)}`);
      targets[loc] = trans;
      continue;
    }
    targets[loc] = [parts[0], "v1", parts[1]];
  }
  varEntries.push({ ...vd, targets });
}

// --- Generate JavaScript code for the new JSX_MESSAGES entries ---
const lines = [];

// Text-only entries
for (const e of textEntries) {
  const id =
    e.text
      .slice(0, 50)
      .replace(/[^a-z0-9]/gi, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || "text";
  lines.push(`  {`);
  lines.push(`    id: '${id}',`);
  lines.push(`    jsx: ${jsStr("<T>" + e.text + "</T>")},`);
  lines.push(`    targets: {`);
  for (const loc of LOCALES) {
    lines.push(`      ${loc}: ${jsStr(e.targets[loc])},`);
  }
  lines.push(`    },`);
  lines.push(`  },`);
}

// VAR entries
for (const e of varEntries) {
  lines.push(`  {`);
  lines.push(`    id: '${e.jsxId}',`);
  lines.push(`    jsx: ${jsStr(e.jsx)},`);
  // bindings – emit as a JS object literal
  const bParts = Object.entries(e.bindings).map(([k, v]) => {
    if (typeof v === "object" && v !== null) {
      const inner = Object.entries(v)
        .map(([ik, iv]) => `${ik}: ${jsStr(String(iv))}`)
        .join(", ");
      return `${k}: { ${inner} }`;
    }
    return `${k}: ${jsStr(String(v))}`;
  });
  lines.push(`    bindings: { ${bParts.join(", ")} },`);
  lines.push(`    targets: {`);
  for (const loc of LOCALES) {
    const t = e.targets[loc];
    if (typeof t === "string") {
      lines.push(`      ${loc}: ${jsStr(t)},`);
    } else {
      // Array: [text, 'v1', text] → [text, v1, text]
      const parts = t.map((p) => (p === "v1" ? "v1" : jsStr(p)));
      lines.push(`      ${loc}: [${parts.join(", ")}],`);
    }
  }
  lines.push(`    },`);
  lines.push(`  },`);
}

writeFileSync("/tmp/opencode/new-jsx-entries.js", lines.join("\n"));
console.log(`Wrote /tmp/opencode/new-jsx-entries.js (${lines.length} lines)`);
console.log(`Text entries: ${textEntries.length}, VAR entries: ${varEntries.length}`);

// --- Update STR tables ---
for (const loc of LOCALES) {
  const table = tables[loc];
  const kept = [];
  for (const [k, v] of Object.entries(table)) {
    if (!strRemovals.has(k)) kept.push([k, v]);
  }
  const out = [
    "export default {",
    ...kept.map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`),
    "};"
  ];
  writeFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), "locales", `${loc}.mjs`),
    out.join("\n") + "\n"
  );
  console.log(`Updated ${loc}.mjs: ${Object.keys(table).length} → ${kept.length} entries`);
}

console.log(`\nSTR removals: ${strRemovals.size}`);
