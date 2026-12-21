// @vitest-environment jsdom
// Read-only check of the real vault files: every normal-mode key the user's vimrc maps must give the same
// result after init.js is loaded instead. Runs only when VIM_EXTENDED_TEST_VAULT names a vault; otherwise skipped.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Vim, getCM, vim } from "@replit/codemirror-vim";
import { describe, expect, it } from "vitest";
import { ClipboardSync } from "../src/core/clipboard_sync";
import { TabStopOption } from "../src/core/tab_stop_option";
import { VimEngine } from "../src/core/vim_engine";
import { VimrcLoader, type VimrcError } from "../src/core/vimrc_loader";
import type { VimAdapter, VimApi } from "../src/core/vim_types";
import type { VimBridge } from "../src/core/vim_bridge";
import { JsConfigError } from "../src/js_config/js_config_error";
import { JsConfigLoader } from "../src/js_config/js_config_loader";
import { VimJsApi } from "../src/js_config/vim_js_api";

// jsdom has no layout; CodeMirror measures lines for vertical motions (k, j). Same stubs as the visual-surround tests.
(Range.prototype as unknown as { getClientRects: () => unknown[] }).getClientRects = () => [];
(Range.prototype as unknown as { getBoundingClientRect: () => object }).getBoundingClientRect = () => ({
  top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0,
});

// The vault whose .obsidian.vimrc and .obsidian/vim-extended/init.js are compared. Unset means skipped.
const VAULT = process.env.VIM_EXTENDED_TEST_VAULT ?? "";
const VIMRC = join(VAULT, ".obsidian.vimrc");
const INIT = join(VAULT, ".obsidian", "vim-extended", "init.js");
const INIT_PATH = ".obsidian/vim-extended/init.js";
const DOC = "say hello now";
const CURSOR = 4;

/** Splits a key sequence into Vim key tokens: "<BS>" is one token, "g`iw" is four. */
const tokens = (keys: string) => keys.match(/<[^>]+>|./g) ?? [];

describe.skipIf(!VAULT || !existsSync(VIMRC) || !existsSync(INIT))("init.js matches the real vimrc", () => {
  it("every vimrc normal-mode key gives the same result from init.js", async () => {
    const vimrcText = readFileSync(VIMRC, "utf8");
    const lhs = [
      ...new Set(
        vimrcText
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => /^nnoremap\s/.test(l))
          .map((l) => l.split(/\s+/)[1]!),
      ),
    ];
    expect(lhs.length).toBeGreaterThan(100);

    const engine = new VimEngine(() => Vim as unknown as VimApi);
    const bridge = { onYank: () => () => {} } as unknown as VimBridge;
    new ClipboardSync(engine, bridge).install();
    new TabStopOption(engine).install();

    // Every run starts with the same register and a fresh editor, so results depend only on the mapping.
    const sweep = () => {
      const out: Record<string, string> = {};
      for (const keys of lhs) {
        engine.writeRegister("hello");
        const view = new EditorView({ state: EditorState.create({ doc: DOC, extensions: [vim()] }), parent: document.body });
        view.dispatch({ selection: { anchor: CURSOR } });
        const cm = getCM(view) as unknown as VimAdapter;
        // A key can throw inside the engine (Q = @@ with no macro recorded does). Record it as a result: both runs must throw alike.
        let thrown = "";
        try {
          for (const t of tokens(keys)) Vim.handleKey(cm as never, t, "user");
        } catch (e) {
          thrown = ` threw ${e instanceof Error ? e.constructor.name : "value"}`;
        }
        out[keys] = view.state.doc.toString() + thrown;
        view.destroy();
      }
      return out;
    };

    // 1. The vimrc, as the plugin loads it.
    const probe = new EditorView({ state: EditorState.create({ doc: DOC, extensions: [vim()] }), parent: document.body });
    const probeAdapter = getCM(probe) as unknown as VimAdapter;
    const vimrcErrors: VimrcError[][] = [];
    const vimrc = new VimrcLoader({
      engine,
      read: async () => vimrcText,
      fileName: () => ".obsidian.vimrc",
      getAdapter: () => probeAdapter,
      onErrors: (e) => vimrcErrors.push(e),
    });
    vimrc.install();
    await vimrc.load();
    probe.destroy();
    const fromVimrc = sweep();

    // 2. Remove exactly the vimrc's mappings, so a key init.js forgot cannot pass by inheriting the vimrc's.
    for (const keys of lhs) engine.unmap(keys, "normal");

    // 3. init.js, as the plugin loads it.
    const jsErrors: JsConfigError[][] = [];
    const probe2 = new EditorView({ state: EditorState.create({ doc: DOC, extensions: [vim()] }), parent: document.body });
    const probe2Adapter = getCM(probe2) as unknown as VimAdapter;
    const api = new VimJsApi({
      engine,
      activeAdapter: () => probe2Adapter,
      commands: { executeCommandById: () => true },
      onMapError: () => {},
    });
    const initText = readFileSync(INIT, "utf8");
    await new JsConfigLoader({
      read: async (p) => (p === INIT_PATH ? initText : null),
      getAdapter: () => probe2Adapter,
      vim: () => api.build(),
      onErrors: (e) => jsErrors.push(e),
    }).load();
    probe2.destroy();
    const fromJs = sweep();

    expect(vimrcErrors).toEqual([]);
    expect(jsErrors).toEqual([]);
    // Non-vacuous: the surround keys really change the text.
    expect(fromVimrc['g"iw']).not.toBe(DOC);
    expect(fromVimrc["g`iw"]).not.toBe(DOC);
    expect(fromJs).toEqual(fromVimrc);
  });
});
