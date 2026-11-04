import type { Surround } from "./surround";

/** Every visual surround key. Adding a key is one entry here. */
export const SURROUNDS: readonly Surround[] = [
  { key: "g`", open: "`", close: "`", multiline: "block", block: { open: "```", close: "```" } },
  { key: 'g"', open: '"', close: '"', multiline: "region" },
  { key: "g'", open: "'", close: "'", multiline: "region" },
  { key: "g(", open: "(", close: ")", multiline: "region" },
  { key: "g{", open: "{", close: "}", multiline: "region" },
  { key: "g<", open: "<", close: ">", multiline: "region" },
  { key: "g[", open: "[[", close: "]]", multiline: "lines" },
];
