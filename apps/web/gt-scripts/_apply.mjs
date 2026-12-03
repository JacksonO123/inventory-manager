// One-shot apply script: performs the full th->el swap + new-string fill.
// Run: node scripts/gt/_apply.mjs   (from apps/web)
// NOT idempotent — run once, then verify with scan.mjs.
import { readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(path.join(ROOT, p), "utf8");
const write = (p, s) => writeFileSync(path.join(ROOT, p), s);
const jsonStr = (s) => JSON.stringify(s);

// ---------------------------------------------------------------------------
// Locale set
// ---------------------------------------------------------------------------
const LOCALES = ["en","zh","hi","es","fr","bn","pt","ru","id","de","ja","tr","vi","ko","it","el","pl","nl","uk","ro"];
const NON_EN = LOCALES.filter((l) => l !== "en");
const EXISTING_NON_EL = NON_EN.filter((l) => l !== "el"); // 18 locales with existing tables

// ---------------------------------------------------------------------------
// Load data
// ---------------------------------------------------------------------------
const en = (await import("./locales/en.mjs")).default;
const greekStr = (await import("./data/greek-str.mjs")).default;
const greekJsx = (await import("./data/greek-jsx.mjs")).default;
const pending = await import("./pending/translations.mjs");
const newJsx = (await import("./data/new-jsx.mjs")).default;

const NEW_STR = [
  "Browse what each club and residence hall has to lend, and check its calendar to see when it is free.",
  "Pick a start and end time and send a reservation request. It stays pending until someone reviews it.",
  "An admin of the organization accepts or cancels the request, and the calendar updates for everyone.",
  "Every club and residence hall gets its own space, with its own items, members and admins.",
  "Add members to an organization and give them positions, so only your residents and members can borrow.",
  "Super admins create organizations and appoint admins who run their own organizations.",
  "This does not match the borrower's email"
];

// ---------------------------------------------------------------------------
// Target (de)serialization
// ---------------------------------------------------------------------------
const v1 = { i: 1, k: "_gt_value_1", v: "v" };
const v2 = { i: 2, k: "_gt_value_2", v: "v" };
const isV1 = (o) => o && o.i === 1 && o.k === "_gt_value_1" && o.v === "v";
const isV2 = (o) => o && o.i === 2 && o.k === "_gt_value_2" && o.v === "v";
const isSpan = (o) => o && o.t === "span" && o.i === 1;

function serializeTargetEl(el) {
  if (typeof el === "string") return jsonStr(el);
  if (isV1(el)) return "v1";
  if (isV2(el)) return "v2";
  if (isSpan(el)) return "span(" + serializeInner(el.c) + ")";
  throw new Error("Unexpected target element: " + JSON.stringify(el));
}
function serializeInner(c) {
  // Span content can be a string, a v1/v2 ref (span(v2)), or an array of those.
  if (typeof c === "string") return jsonStr(c);
  if (isV1(c)) return "v1";
  if (isV2(c)) return "v2";
  if (Array.isArray(c)) return "[" + c.map(serializeTargetEl).join(", ") + "]";
  throw new Error("Unexpected span content: " + JSON.stringify(c));
}
function serializeTarget(val) {
  if (typeof val === "string") return jsonStr(val);
  if (Array.isArray(val)) return "[" + val.map(serializeTargetEl).join(", ") + "]";
  throw new Error("Unexpected target type: " + typeof val);
}

function serializeEntry({ id, jsx, bindings, bindingsRaw, targets }) {
  const lines = [];
  lines.push("  {");
  lines.push(`    id: ${jsonStr(id)},`);
  lines.push(`    jsx: \`${jsx}\`,`);
  if (bindingsRaw !== null && bindingsRaw !== undefined) {
    lines.push(`    bindings: ${bindingsRaw},`);
  } else if (bindings && Object.keys(bindings).length) {
    const b = Object.entries(bindings).map(([k, v]) => `${k}: ${jsonStr(v)}`).join(", ");
    lines.push(`    bindings: { ${b} },`);
  }
  lines.push("    targets: {");
  LOCALES.forEach((loc, idx) => {
    const comma = idx < LOCALES.length - 1 ? "," : "";
    lines.push(`      ${loc}: ${serializeTarget(targets[loc])}${comma}`);
  });
  lines.push("    }");
  lines.push("  }");
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Parse the current JSX_MESSAGES array.
// ---------------------------------------------------------------------------
function parseJsxMessages(text) {
  const start = text.indexOf("const JSX_MESSAGES");
  const arrOpen = text.indexOf("[", start);
  let depth = 0, end = -1;
  for (let i = arrOpen; i < text.length; i++) {
    const c = text[i];
    if (c === "[") depth++;
    else if (c === "]") { depth--; if (depth === 0) { end = i; break; } }
  }
  const arrText = text.slice(arrOpen, end + 1);
  const entries = [];
  let i = 0;
  while (i < arrText.length) {
    const objOpen = arrText.indexOf("{", i);
    if (objOpen === -1) break;
    let d = 0, j = objOpen;
    for (; j < arrText.length; j++) {
      const c = arrText[j];
      if (c === "{") d++;
      else if (c === "}") { d--; if (d === 0) { j++; break; } }
    }
    const objText = arrText.slice(objOpen, j);
    const idM = objText.match(/id:\s*"([^"]*)"/);
    const id = idM ? idM[1] : null;
    let jsx = "";
    const bt = objText.indexOf("jsx: `");
    if (bt !== -1) {
      const s = bt + 6;
      const e = objText.indexOf("`", s);
      jsx = objText.slice(s, e);
    } else {
      const qm = objText.match(/jsx:\s*"((?:[^"\\]|\\.)*)"/);
      if (qm) jsx = qm[1];
    }
    // bindings: capture as raw balanced text (may be nested, e.g. { member: { email: "a@b.com" } }).
    let bindingsRaw = null;
    const bOpenIdx = objText.indexOf("bindings:");
    if (bOpenIdx !== -1) {
      const co = objText.indexOf("{", bOpenIdx);
      let dd = 0, k = co;
      for (; k < objText.length; k++) {
        const c = objText[k];
        if (c === "{") dd++;
        else if (c === "}") { dd--; if (dd === 0) { k++; break; } }
      }
      bindingsRaw = objText.slice(co, k);
    }
    const tOpen = objText.indexOf("targets:");
    let targets = {};
    if (tOpen !== -1) {
      const co = objText.indexOf("{", tOpen);
      let dd = 0, k = co;
      for (; k < objText.length; k++) {
        const c = objText[k];
        if (c === "{") dd++;
        else if (c === "}") { dd--; if (dd === 0) { k++; break; } }
      }
      const targetsRaw = objText.slice(co, k);
      const v1 = { i: 1, k: "_gt_value_1", v: "v" };
      const v2 = { i: 2, k: "_gt_value_2", v: "v" };
      const span = (c) => ({ t: "span", i: 1, c });
      targets = new Function("v1", "v2", "span", `return (${targetsRaw});`)(v1, v2, span);
    }
    entries.push({ id, jsx, bindingsRaw, targets });
    i = j;
  }
  return { entries, arrStart: arrOpen, arrEnd: end };
}

// ---------------------------------------------------------------------------
// PART 1: STR tables
// ---------------------------------------------------------------------------
function formatStrTable(obj, keyOrder) {
  const lines = ["export default {"];
  for (const k of keyOrder) lines.push(`  ${jsonStr(k)}: ${jsonStr(obj[k])},`);
  lines.push("};");
  return lines.join("\n") + "\n";
}

{
  const enObj = { ...en };
  for (const s of NEW_STR) enObj[s] = s;
  write("locales/en.mjs", formatStrTable(enObj, [...Object.keys(en), ...NEW_STR]));
  console.log("Wrote locales/en.mjs (", Object.keys(enObj).length, "entries )");
}

{
  const keyOrder = [...Object.keys(en), ...NEW_STR];
  for (const k of keyOrder) {
    if (typeof greekStr[k] !== "string" || greekStr[k].trim() === "")
      throw new Error("Greek STR missing/empty for: " + k);
  }
  write("locales/el.mjs", formatStrTable(greekStr, keyOrder));
  console.log("Wrote locales/el.mjs (", keyOrder.length, "entries )");
}

for (const loc of EXISTING_NON_EL) {
  const table = (await import(`./locales/${loc}.mjs`)).default;
  const obj = { ...table };
  for (const s of NEW_STR) {
    const p = pending.STR[s];
    if (!p) throw new Error("pending STR missing for: " + s);
    const val = p[loc];
    if (typeof val !== "string" || val.trim() === "") throw new Error(`pending STR ${loc} empty for: ${s}`);
    obj[s] = val;
  }
  write(`locales/${loc}.mjs`, formatStrTable(obj, [...Object.keys(table), ...NEW_STR]));
  console.log(`Wrote locales/${loc}.mjs ( +7 )`);
}

// ---------------------------------------------------------------------------
// PART 2: JSX in generate.mjs
// ---------------------------------------------------------------------------
let genText = read("generate.mjs");
const { entries: curEntries, arrStart, arrEnd } = parseJsxMessages(genText);
console.log("Parsed", curEntries.length, "current JSX entries");

// Greek target lookup by id (first non-remove match).
const greekById = {};
for (const g of greekJsx) {
  if (g.remove) continue;
  if (!(g.id in greekById)) greekById[g.id] = g.target;
}

// pending lookup by EN text.
const pendingByEn = {};
for (const p of pending.JSX) {
  const t = p.targets.en;
  const enText = typeof t === "string" ? t : t.filter((x) => typeof x === "string").join("");
  pendingByEn[enText] = p;
}

const FILL_IDS = new Set([
  "inventory-manager-keeps-track-of-every-item-your-c",
  "sign-in-with-your-google-account-to-see-the-items",
  "thats-a-bummer-looks-like-you-just-might-have-to",
  "ask-an-admin-of-a-club-or-residence-hall-to-add-yo",
  "this-reservation-belongs-to-someone-else-the-borr"
]);
const REMOVE = new Set(["try-again", "manage-admins"]);
const seen = new Set();

const newEntries = [];
for (const e of curEntries) {
  if (REMOVE.has(e.id) && seen.has(e.id)) continue; // drop the later duplicate
  if (REMOVE.has(e.id)) seen.add(e.id);

  const targets = {};
  for (const loc of LOCALES) {
    if (loc === "el") targets.el = greekById[e.id];
    else targets[loc] = e.targets[loc];
  }
  if (targets.el === undefined) throw new Error("Greek JSX missing for id: " + e.id);

  if (FILL_IDS.has(e.id)) {
    const enText = typeof e.targets.en === "string"
      ? e.targets.en
      : e.targets.en.filter((x) => typeof x === "string").join("");
    const p = pendingByEn[enText];
    if (!p) throw new Error("pending fill missing for id: " + e.id);
    for (const loc of EXISTING_NON_EL) {
      const val = p.targets[loc];
      if (typeof val !== "string" && !Array.isArray(val)) throw new Error(`pending fill ${loc} bad type for ${e.id}`);
      targets[loc] = val;
    }
  }

  newEntries.push({ id: e.id, jsx: e.jsx, bindingsRaw: e.bindingsRaw, targets });
}

// Append the 7 new JSX entries: 4 Checkout (from pending) + 3 (from new-jsx.mjs).
const NEW_JSX_IDS = new Set(["check-out-item", "type-borrower-email-name", "type-borrower-email-generic", "borrower-email-label"]);
// Greek targets for the 4 new Checkout entries (the pending file only has `th`, not `el`).
const NEW_CHECKOUT_EL = {
  "check-out-item": ["Εκδίδετε ", v1, "?"],
  "type-borrower-email-name": ["Καταγράψτε το email του δανειζόμενου για να επιβεβαιώσετε ότι πρόκειται για ", v1, "."],
  "type-borrower-email-generic": "Καταγράψτε το email του δανειζόμενου για να επιβεβαιώσετε ότι είναι το σωστό άτομο.",
  "borrower-email-label": "Email δανειζόμενου"
};
for (const p of pending.JSX) {
  if (!NEW_JSX_IDS.has(p.id)) continue;
  const targets = {};
  for (const loc of LOCALES) {
    if (loc === "th") continue;
    if (loc === "el") targets.el = NEW_CHECKOUT_EL[p.id];
    else targets[loc] = p.targets[loc];
  }
  newEntries.push({ id: p.id, jsx: p.jsx, bindings: p.bindings, targets });
}
for (const p of newJsx) {
  newEntries.push({ id: p.id, jsx: p.jsx, bindings: p.bindings, targets: { ...p.targets } });
}

console.log("New JSX entries total:", newEntries.length);

const serialized = newEntries.map(serializeEntry).join(",\n");
const newArrText = "[\n" + serialized + "\n]";
genText = genText.slice(0, arrStart) + newArrText + genText.slice(arrEnd + 1);

// ---------------------------------------------------------------------------
// PART 3: wiring in generate.mjs (import, LOCALES, STR)
// ---------------------------------------------------------------------------
genText = genText.replace('import th from "./locales/th.mjs";', 'import el from "./locales/el.mjs";');
genText = genText.replace('  "th",\n', '  "el",\n');
genText = genText.replace(
  /const STR = \{ en, zh, hi, es, fr, bn, pt, ru, id, de, ja, tr, vi, ko, it, th, pl, nl, uk, ro \};/,
  "const STR = { en, zh, hi, es, fr, bn, pt, ru, id, de, ja, tr, vi, ko, it, el, pl, nl, uk, ro };"
);
write("generate.mjs", genText);
console.log("Wrote generate.mjs");

// ---------------------------------------------------------------------------
// PART 4: wiring in gt.config.json and build-all.mjs
// ---------------------------------------------------------------------------
write("../../gt.config.json", read("../../gt.config.json").replace(/"th"/g, '"el"'));
console.log("Wrote gt.config.json");
write("build-all.mjs", read("build-all.mjs").replace(/"th"/g, '"el"'));
console.log("Wrote build-all.mjs");

// ---------------------------------------------------------------------------
// PART 5: delete th.mjs and th.json
// ---------------------------------------------------------------------------
if (existsSync(path.join(ROOT, "locales/th.mjs"))) { rmSync(path.join(ROOT, "locales/th.mjs")); console.log("Deleted locales/th.mjs"); }
const thJson = path.resolve(ROOT, "../../../public/_gt/th.json");
if (existsSync(thJson)) { rmSync(thJson); console.log("Deleted public/_gt/th.json"); }

console.log("\nDONE.");
