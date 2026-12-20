// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Vim, getCM, vim } from "@replit/codemirror-vim";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VimEngine } from "../src/core/vim_engine";
import type { VimAdapter, VimApi } from "../src/core/vim_types";
import { JsConfigLoader } from "../src/js_config/js_config_loader";
import { JsConfigError } from "../src/js_config/js_config_error";
import { VimJsApi } from "../src/js_config/vim_js_api";

const INIT = ".obsidian/vim-extended/init.js";
let view: EditorView | null = null;

afterEach(() => {
  view?.destroy();
  view = null;
});

function editor(doc: string, cursor: number) {
  view = new EditorView({ state: EditorState.create({ doc, extensions: [vim()] }), parent: document.body });
  view.dispatch({ selection: { anchor: cursor } });
  const cm = getCM(view) as unknown as VimAdapter;
  const press = (...keys: string[]) => keys.forEach((k) => Vim.handleKey(cm as never, k, "user"));
  return { cm, press, doc: () => view!.state.doc.toString() };
}

async function runConfig(cm: VimAdapter, files: Record<string, string>) {
  const engine = new VimEngine(() => Vim as unknown as VimApi);
  const onErrors = vi.fn();
  const api = new VimJsApi({
    engine,
    activeAdapter: () => cm,
    commands: { executeCommandById: () => true },
    onMapError: () => {},
  });
  const loader = new JsConfigLoader({
    read: async (p) => files[p] ?? null,
    getAdapter: () => cm,
    vim: () => api.build(),
    onErrors,
  });
  await loader.load();
  return { onErrors, errors: () => onErrors.mock.calls.flatMap((c) => c[0] as JsConfigError[]) };
}

describe("init.js in the real engine", () => {
  it("the looped surround keys wrap the word the same way as the vimrc lines", async () => {
    const config = readFileSync("tests/fixtures/js_config/init.js", "utf8");
    const { cm, press, doc } = editor('say hello now', 4);
    await runConfig(cm, { [INIT]: config });
    press("g", '"', "i", "w");
    expect(doc()).toBe('say "hello" now');
  });

  it("a looped key for the paren pair works too", async () => {
    const config = readFileSync("tests/fixtures/js_config/init.js", "utf8");
    const { cm, press, doc } = editor("say hello now", 4);
    await runConfig(cm, { [INIT]: config });
    press("g", "(", "i", "w");
    expect(doc()).toBe("say (hello) now");
  });

  it("a function mapped in normal and insert mode runs for each key press", async () => {
    const { cm, press } = editor("abc", 0);
    const normal = vi.fn();
    const insert = vi.fn();
    const cfg = `vim.keymap.set("n", "gq", () => globalThis.__normal());
vim.keymap.set("i", "jk", () => globalThis.__insert());`;
    (globalThis as Record<string, unknown>).__normal = normal;
    (globalThis as Record<string, unknown>).__insert = insert;
    await runConfig(cm, { [INIT]: cfg });
    press("g", "q");
    expect(normal).toHaveBeenCalledTimes(1);
    press("i", "j", "k", "<Esc>");
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("a throw midway keeps the earlier mapping and reports the file and line", async () => {
    const { cm, press, doc } = editor("say hello now", 4);
    const cfg = `vim.keymap.set("n", "g\\"iw", "ciw\\"<C-r>\\"\\"<Esc>");
throw new Error("config stopped here");`;
    const { errors } = await runConfig(cm, { [INIT]: cfg });
    expect(errors()).toEqual([expect.objectContaining({ file: INIT, line: 2, message: "config stopped here" })]);
    press("g", '"', "i", "w");
    expect(doc()).toBe('say "hello" now');
  });
});
