// Extract the current JSX_MESSAGES entries from generate.mjs into structured
// data: { id, jsx, bindings, targetsRaw } where targetsRaw is the raw text of
// the targets object (so we can see v1/v2/span usage and the th: line).
import { readFileSync } from "node:fs";

const text = readFileSync(
  "/Users/jacksonotto/code/inventory-manager/apps/web/scripts/gt/generate.mjs",
  "utf8"
);
const start = text.indexOf("const JSX_MESSAGES");
const arrOpen = text.indexOf("[", start);
// find matching close
let depth = 0,
  end = -1;
for (let i = arrOpen; i < text.length; i++) {
  const c = text[i];
  if (c === "[") depth++;
  else if (c === "]") {
    depth--;
    if (depth === 0) {
      end = i;
      break;
    }
  }
}
const arrText = text.slice(arrOpen, end + 1);

// Walk top-level objects.
const entries = [];
let i = 0;
while (i < arrText.length) {
  const objOpen = arrText.indexOf("{", i);
  if (objOpen === -1) break;
  let d = 0,
    j = objOpen;
  for (; j < arrText.length; j++) {
    const c = arrText[j];
    if (c === "{") d++;
    else if (c === "}") {
      d--;
      if (d === 0) {
        j++;
        break;
      }
    }
  }
  const objText = arrText.slice(objOpen, j);
  // extract id
  const idM = objText.match(/id:\s*"([^"]*)"/);
  // extract jsx (backtick or quoted)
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
  // extract targets raw
  const tOpen = objText.indexOf("targets:");
  let targetsRaw = "";
  if (tOpen !== -1) {
    // find the { after targets:
    const co = objText.indexOf("{", tOpen);
    let dd = 0,
      k = co;
    for (; k < objText.length; k++) {
      const c = objText[k];
      if (c === "{") dd++;
      else if (c === "}") {
        dd--;
        if (dd === 0) {
          k++;
          break;
        }
      }
    }
    targetsRaw = objText.slice(co, k);
  }
  entries.push({ id: idM ? idM[1] : "?", jsx, targetsRaw });
  i = j;
}

// Classify each entry's structure by looking at the en target.
function classify(targetsRaw) {
  // get the en: line
  const lines = targetsRaw.split("\n");
  const enLine = lines.find((l) => /^\s*en:\s/.test(l));
  if (!enLine) return "unknown";
  const val = enLine.slice(enLine.indexOf(":") + 1).trim().replace(/,$/, "");
  if (val.startsWith('["') || val.startsWith('["')) return "array";
  if (val.startsWith('"')) return "string";
  if (val.startsWith("[")) return "array";
  return "other:" + val.slice(0, 20);
}

import { writeFileSync } from "node:fs";
const out = entries.map((e) => ({
  id: e.id,
  jsx: e.jsx,
  kind: classify(e.targetsRaw),
  en: (e.targetsRaw.match(/\ben:\s*(.*)/m) || [])[1]?.trim().replace(/,$/, ""),
  th: (e.targetsRaw.match(/\bth:\s*(.*)/m) || [])[1]?.trim().replace(/,$/, ""),
}));
writeFileSync(
  "/Users/jacksonotto/code/inventory-manager/apps/web/scripts/gt/_entries.json",
  JSON.stringify(out, null, 2)
);
console.log("entries:", out.length);
// print a compact view: index, id, kind, en (trunc), th (trunc)
out.forEach((e, idx) => {
  console.log(
    `${idx}\t${e.id}\t[${e.kind}]\tEN=${JSON.stringify(e.en || "").slice(0, 55)}\tTH=${JSON.stringify(e.th || "").slice(0, 40)}`
  );
});
