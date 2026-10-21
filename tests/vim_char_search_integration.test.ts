// @vitest-environment jsdom
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Vim, getCM, vim } from "@replit/codemirror-vim";
import { afterEach, describe, expect, it } from "vitest";

// Real Vim engine (the one Obsidian embeds) driven through handleKey: verifies the global
// state contract that VimBridge relies on.
let view: EditorView | null = null;

function setup(doc: string) {
  view = new EditorView({ state: EditorState.create({ doc, extensions: [vim()] }), parent: document.body });
  const cm = getCM(view);
  if (!cm) throw new Error("no vim adapter");
  const keys = (...ks: string[]) => ks.forEach((k) => Vim.handleKey(cm, k, "user"));
  const searched = () =>
    (Vim as unknown as { getVimGlobalState_(): { lastCharacterSearch: { selectedCharacter: string } } })
      .getVimGlobalState_().lastCharacterSearch.selectedCharacter;
  const head = () => cm.indexFromPos(cm.getCursor("head"));
  return { cm, keys, searched, head };
}

afterEach(() => {
  view?.destroy();
  view = null;
});

describe("last character search in the real Vim engine", () => {
  it.each(["f", "F", "t", "T"])("%s<char> stores the target character", (m) => {
    const { keys, searched } = setup("a-b-c-d");
    if (m === "F" || m === "T") keys(..."llllll");
    keys(m, "-");
    expect(searched()).toBe("-");
  });

  it("; and , keep the stored character and move the cursor", () => {
    const { keys, searched, head } = setup("a-b-c-d");
    keys("f", "-");
    expect(head()).toBe(1);
    keys(";");
    expect(head()).toBe(3);
    expect(searched()).toBe("-");
    keys(",");
    expect(head()).toBe(1);
    expect(searched()).toBe("-");
  });

  it("a bare f does not change the stored character until its target arrives", () => {
    const { keys, searched } = setup("a-b-c");
    keys("f", "-");
    keys("f");
    expect(searched()).toBe("-");
    keys("c");
    expect(searched()).toBe("c");
  });

  it("an operator search stores the character too", () => {
    const { keys, searched } = setup("ab-cd-ef");
    keys("d", "f", "-");
    expect(searched()).toBe("-");
  });

  it("the key shape the bridge parses: space arrives as <Space>", () => {
    const { keys, searched } = setup("a b c");
    keys("f", "<Space>");
    expect(searched()).toBe(" ");
  });
});
