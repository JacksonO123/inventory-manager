// Polyfill for the `structuredClone` global in the jsdom test environment.
//
// The gt-i18n runtime (used by `gt-next` / `useGT`) calls the global
// `structuredClone` to deep-clone its translation caches and lookup options.
// jsdom does not expose this Node global, so any component that calls `useGT()`
// (or `getGT()`) throws `ReferenceError: structuredClone is not defined` under
// Jest. We supply a polyfill here.
//
// gt-i18n only ever clones plain JSON-serializable data (translation maps keyed
// by hash, and lookup-options objects), so a JSON round-trip is a correct deep
// clone for every value it passes in.
if (typeof globalThis.structuredClone !== 'function') {
  globalThis.structuredClone = (value) =>
    value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}
