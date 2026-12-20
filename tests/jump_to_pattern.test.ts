import { describe, expect, it } from "vitest";
import { findJumpIndex } from "../src/features/obsidian_motions/jump_to_pattern";
import { FENCED_CODEBLOCK_REGEX, HEADING_REGEX, LINK_REGEX } from "../src/features/obsidian_motions/markdown_patterns";

const TEXT = "# one\nbody\n## two\nmore [[x]] here\n# three";

describe("findJumpIndex", () => {
  it("jumps to the next match after the cursor, then the one after that", () => {
    expect(findJumpIndex(TEXT, 0, 1, HEADING_REGEX, "next")).toBe(TEXT.indexOf("## two"));
    expect(findJumpIndex(TEXT, 0, 2, HEADING_REGEX, "next")).toBe(TEXT.indexOf("# three"));
  });

  it("wraps around the document end and treats a count larger than the matches with modulo", () => {
    const lastHeading = TEXT.indexOf("# three");
    expect(findJumpIndex(TEXT, lastHeading, 1, HEADING_REGEX, "next")).toBe(0);
    expect(findJumpIndex(TEXT, 0, 4, HEADING_REGEX, "next")).toBe(TEXT.indexOf("## two"));
  });

  it("goes backwards and wraps to the last match from the first", () => {
    expect(findJumpIndex(TEXT, TEXT.indexOf("# three"), 1, HEADING_REGEX, "previous")).toBe(TEXT.indexOf("## two"));
    expect(findJumpIndex(TEXT, 0, 1, HEADING_REGEX, "previous")).toBe(TEXT.indexOf("# three"));
  });

  it("returns null when there is no match", () => {
    expect(findJumpIndex("plain text", 0, 1, HEADING_REGEX, "next")).toBeNull();
  });

  it("skips headings inside fenced code blocks when the filter says so", () => {
    const text = "# a\n```\n# not a heading\n```\n# b";
    const blocks = [...text.matchAll(FENCED_CODEBLOCK_REGEX)];
    const inBlock = (index: number) => blocks.some((b) => b.index <= index && index < b.index + b[0].length);
    const idx = findJumpIndex(text, 0, 1, HEADING_REGEX, "next", (m) => !inBlock(m.index ?? 0));
    expect(idx).toBe(text.indexOf("# b"));
  });

  it("finds wikilinks, markdown links and bare URLs as single targets", () => {
    const text = "see [[a]] and [b](c) and https://x.io/y end";
    expect(findJumpIndex(text, 0, 1, LINK_REGEX, "next")).toBe(text.indexOf("[[a]]"));
    expect(findJumpIndex(text, 0, 2, LINK_REGEX, "next")).toBe(text.indexOf("[b](c)"));
    expect(findJumpIndex(text, 0, 3, LINK_REGEX, "next")).toBe(text.indexOf("https://"));
  });
});
