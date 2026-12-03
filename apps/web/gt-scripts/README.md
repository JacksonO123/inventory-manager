# GT translation scripts

Offline tooling for the app's **General Translation (GT)** i18n. The GT platform
is not reachable from this repo (no API credentials), so the
`public/_gt/[locale].json` dictionaries that the runtime loads are generated
**locally** by the scripts in this directory.

All translation content lives in **one file**: [`translations.json`](./translations.json).
Everything else is a generator, a checker, or a template emitter around it.

---

## Files

| File | What it is |
| --- | --- |
| `translations.json` | **Single source of truth.** The only file you hand-edit. |
| `generate.mjs` | Generator. Reads `translations.json`, validates it, and writes `public/_gt/[locale].json` for every locale. Also writes the `.jsx-manifest.json` coverage manifest. |
| `scan.mjs` | Read-only work-list. Reports every string/JSX message as `COVERED` or `MISSING`, plus `STALE` entries. Exits non-zero if anything is missing. |
| `scaffold.mjs` | Emits a fill-in template (to **stdout**) for every message that is used in source but not yet covered. |
| `scan-core.mjs` | Shared helpers (`walkSource`, `scanGtStrings`, `scanJsxBlocks`, `loadTranslations`, `normalize`). Not a standalone script. |
| `.jsx-manifest.json` | **Build artifact** written by `generate.mjs`. Gitignored, disposable — regenerated on every `generate` run. Never hand-edit. |

`translations.json` shape:

```jsonc
{
  "locales": ["en", "zh", "hi", "es", "fr", "bn", "pt", "ru", "id", "de", "ja", "tr", "vi", "ko", "it", "el", "pl", "nl", "uk", "ro"],
  "str": {
    // gt('text') / useGT() / getGT() messages. Key = the English source text.
    "Sign out": { "en": "Sign out", "zh": "退出登录", "hi": "साइन आउट", /* … */ }
  },
  "jsx": [
    // <T>…</T> messages. One object per distinct <T> block.
    {
      "id": "sign-out",              // human-readable label (your choice)
      "jsx": "<T>Sign out</T>",      // the EXACT <T> source, copied from the component
      "bindings": {},                // optional: values for free identifiers (see below)
      "targets": { "en": "Sign out", "zh": "退出登录", /* … */ }
    }
  ]
}
```

- **`en` is the source of truth and is never translated.** Every other locale
  must provide a value for every message, or `generate.mjs` throws.
- There are two message types:
  - **STRING** — `gt('text')`, `useGT()`, `getGT()`. Looked up with
    `hashMessage(text, { $format: 'ICU' })`.
  - **JSX** — `<T>…</T>` blocks (with `<Var>{x}</Var>` for interpolation). The
    exact JSX is compiled with the real Babel JSX transform (the same one
    Next.js uses) to obtain the real `sourceJsxChildren`, then keyed with
    `hashMessage(sourceJsxChildren, targetOptions)`. Because the key is derived
    from the *compiled structure*, the `jsx` field must be the **exact** `<T>…</T>`
    source copied from the component — whitespace and nesting included.

### JSX `bindings` and `targets`

- `bindings` supplies values for free identifiers inside the `<T>` block so the
  transform can compile it. E.g. `<T><Var>{itemName}</Var>'s org</T>` →
  `"bindings": { "itemName": "X" }`. The value is a placeholder; any string works.
- `targets` mirror the source structure: translated text leaves **plus** the same
  variable placeholders (`{"i":N,"k":"_gt_value_N","v":"v"}`) and element wrappers
  (`{"t":"<tag>","i":N,"c":…}`). A text-only `<T>` uses a plain string. The runtime
  renderer walks the target and re-injects the live variable values.

---

## Workflow

Run from the repo root (paths are `apps/web/gt-scripts/…`). Order matters:
`generate` must run before `scan`/`scaffold`, because those two read the
`.jsx-manifest.json` that `generate` writes.

```bash
# 1. (Re)generate the dictionaries + record coverage. Run first, always.
node apps/web/gt-scripts/generate.mjs

# 2. See what's missing / stale.
node apps/web/gt-scripts/scan.mjs

# 3. If anything is MISSING, get a fill-in template.
node apps/web/gt-scripts/scaffold.mjs

# 4. Fill in the empty translations, then paste:
#      - the STR rows  -> the "str" object of translations.json
#      - the JSX entries -> the "jsx" array of translations.json

# 5. Regenerate the dictionaries.
node apps/web/gt-scripts/generate.mjs

# 6. Confirm the scan is clean (0 missing).
node apps/web/gt-scripts/scan.mjs
```

### Exit codes

| Script | Exit | Meaning |
| --- | --- | --- |
| `scan.mjs` | `0` | Nothing missing. (STALE entries are reported but do **not** fail the scan.) |
| `scan.mjs` | `1` | One or more messages are `MISSING`. |
| `scan.mjs` / `scaffold.mjs` | `2` | `.jsx-manifest.json` not found — run `generate.mjs` first. |
| `generate.mjs` | non-zero | Validation failed (a locale is missing/empty for some message), or the GT runtime couldn't be resolved. |

`scan.mjs` is safe to use as a CI / pre-commit gate: it exits non-zero exactly
when there is untranslated content.

---

## Adding a new translatable string

1. In the component, wrap the text:
   - Plain text → `gt('Your text')` (or `useGT()` / `getGT()`).
   - Text with interpolation / mixed elements → `<T>…<Var>{x}</Var>…</T>`.
2. Run `generate.mjs` then `scan.mjs`. The new message shows up as `MISSING`.
3. Run `scaffold.mjs`, fill in the template, and paste it into `translations.json`.
4. Re-run `generate.mjs` and `scan.mjs` to confirm.

## Removing a string

When you delete or rewrite a `<T>`/`gt()` string in source, its entry becomes
**STALE** (in the tables, not in source). Remove the matching row from
`translations.json` (`str` object or `jsx` array), then re-run `generate.mjs`.
Leaving stale entries is harmless at runtime but clutters the scan.

---

## Notes

- **`en` is never translated.** Don't put a non-English value in the `en` slot.
- **Two `<T>` blocks that differ only in their binding expressions share one
  structure and one key** (e.g. `<Var>{a.name}</Var>` and `<Var>{b.name}</Var>`
  are the same message). Coverage is matched by compiled structure, not by the
  snippet text.
- **Don't hand-edit `public/_gt/*.json` or `.jsx-manifest.json`** — both are
  generated. Edit `translations.json`, then run `generate.mjs`.
- **Capturing `scaffold.mjs` output:** it prints to stdout. The docstring example
  pipes to a file, but prefer keeping the output in context, or write only to the
  approved temp dir (`/tmp/opencode`) — not to a bare `/tmp` path — so the output
  stays inside the sandbox.
