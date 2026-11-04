import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { DocumentPosition } from "../src/core/document_position";
import { VimCharSearchMotions } from "../src/core/vim_char_search_motions";
import type { VimAdapter, VimApi, VimPosition } from "../src/core/vim_types";

const doc = EditorState.create({ doc: "a-b\nc`d`e\nf" }).doc;

describe("DocumentPosition", () => {
  it("converts offsets to 0-based line and column, and back", () => {
    for (let offset = 0; offset <= doc.length; offset++) {
      expect(DocumentPosition.toOffset(doc, DocumentPosition.fromOffset(doc, offset))).toBe(offset);
    }
    expect(DocumentPosition.fromOffset(doc, 8)).toEqual({ line: 1, ch: 4 }); // offset 8 is the e after c, backtick, d, backtick;
  });

  it("clamps positions outside the document", () => {
    expect(DocumentPosition.toOffset(doc, { line: 99, ch: 0 })).toBe(doc.line(doc.lines).from);
    expect(DocumentPosition.toOffset(doc, { line: 0, ch: 99 })).toBe(3);
  });
});

describe("VimCharSearchMotions position mapping", () => {
  it("returns the document's position even when the adapter's conversion is wrong", () => {
    let motion: ((cm: VimAdapter, head: VimPosition, args: object) => VimPosition) | null = null;
    const vim = {
      defineMotion: (_: string, fn: typeof motion) => (motion = fn),
      mapCommand: () => {},
      getVimGlobalState_: () => ({ lastCharacterSearch: { increment: 0, forward: true, selectedCharacter: "" } }),
    } as unknown as VimApi;
    // A detached editor: the caret correction must not run for it.
    const view = { state: EditorState.create({ doc: doc.toString() }), dom: { isConnected: false } } as never;
    const cm = {
      indexFromPos: () => 0,
      posFromIndex: () => ({ line: 0, ch: 0 }),
    } as unknown as VimAdapter;
    new VimCharSearchMotions(
      () => view,
      () => () => 6,
    ).install(vim);
    const result = motion!(cm, { line: 0, ch: 0 }, { forward: true, selectedCharacter: "d" });
    expect(result).toEqual(DocumentPosition.fromOffset(doc, 6));
  });
});
