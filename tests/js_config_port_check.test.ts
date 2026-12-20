// @vitest-environment jsdom
// Read-only check: the ported init.js must give the same surround results as the user's real vimrc.
// Skipped when the vault files are absent, so CI without the vault still passes.
import { existsSync, readFileSync } from "node:fs";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Vim, getCM, vim } from "@replit/codemirror-vim";
import { describe, expect, it } from "vitest";
import { VimEngine } from "../src/core/vim_engine";
import { VimrcLoader } from "../src/core/vimrc_loader";
import type { VimAdapter, VimApi } from "../src/core/vim_types";
import { JsConfigLoader } from "../src/js_config/js_config_loader";
import { VimJsApi } from "../src/js_config/vim_js_api";

const VIMRC = "<vault>/.obsidian.vimrc";
const PORT = "tests/fixtures/js_config/init.js";
const KEYS: Array<[string, string]> = [['"', 'g"iw'], ["(", "g(iw"]];

describe.skipIf(!existsSync(VIMRC))("init.js port matches the real vimrc", () => {
  it.each(KEYS)("key %s on a word gives the same result", async (_char, sequence) => {
    const engine = new VimEngine(() => Vim as unknown as VimApi);
    const doc = "say hello now";
    const results: string[] = [];
    for (const source of ["vimrc", "js"] as const) {
      // Both runs share the one Vim object. The JS run is second and sets the same keys, so its result comes
      // from its own mapping (it overrides the vimrc's).
      const view = new EditorView({ state: EditorState.create({ doc, extensions: [vim()] }), parent: document.body });
      view.dispatch({ selection: { anchor: 4 } });
      const cm = getCM(view) as unknown as VimAdapter;
      if (source === "vimrc") {
        const loader = new VimrcLoader({
          engine,
          read: async () => readFileSync(VIMRC, "utf8"),
          fileName: () => ".obsidian.vimrc",
          getAdapter: () => cm,
          onErrors: () => {},
        });
        loader.install();
        await loader.load();
      } else {
        const api = new VimJsApi({ engine, activeAdapter: () => cm, commands: { executeCommandById: () => true }, onMapError: () => {} });
        const cfg = readFileSync(PORT, "utf8");
        await new JsConfigLoader({
          read: async (p) => (p === ".obsidian/vim-extended/init.js" ? cfg : null),
          getAdapter: () => cm,
          vim: () => api.build(),
          onErrors: () => {},
        }).load();
      }
      const press = (...keys: string[]) => keys.forEach((k) => Vim.handleKey(cm as never, k, "user"));
      press(...sequence.split(""));
      results.push(view.state.doc.toString());
      view.destroy();
    }
    expect(results[0]).not.toBe(doc);
    expect(results[1]).toBe(results[0]);
  });
});
