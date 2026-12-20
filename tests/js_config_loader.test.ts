import { describe, expect, it, vi } from "vitest";
import { JsConfigError } from "../src/js_config/js_config_error";
import { JsConfigLoader } from "../src/js_config/js_config_loader";
import type { VimAdapter } from "../src/core/vim_types";

const adapter = {} as VimAdapter;

function loader(files: Record<string, string>, opts: { adapter?: VimAdapter | null } = {}) {
  const vim = { keymap: { set: vi.fn() }, cmd: vi.fn(), opt: {}, obsidian: { command: vi.fn() } };
  const onErrors = vi.fn<(errors: JsConfigError[]) => void>();
  const l = new JsConfigLoader({
    read: async (p) => files[p] ?? null,
    getAdapter: () => (opts.adapter === undefined ? adapter : opts.adapter),
    vim: () => vim,
    onErrors,
  });
  return { l, vim, onErrors };
}

const INIT = ".obsidian/vim-extended/init.js";

describe("JsConfigLoader", () => {
  it("runs init.js with the vim object", async () => {
    const { l, vim } = loader({ [INIT]: 'vim.cmd("set wrap");' });
    expect(await l.load()).toBe(true);
    expect(vim.cmd).toHaveBeenCalledWith("set wrap");
  });

  it("is a no-op when there is no init.js", async () => {
    const { l, onErrors } = loader({});
    expect(await l.load()).toBe(true);
    expect(onErrors).not.toHaveBeenCalled();
  });

  it("waits, without reading, until an editor is open", async () => {
    const { l, vim } = loader({ [INIT]: 'vim.cmd("set wrap");' }, { adapter: null });
    expect(await l.load()).toBe(false);
    expect(vim.cmd).not.toHaveBeenCalled();
  });

  it("reports an error with its file and line and keeps what ran before it", async () => {
    const files = { [INIT]: 'vim.cmd("set wrap");\nvim.cmd("set nosuch");\nthrow new Error("later");' };
    const { l, vim, onErrors } = loader(files);
    await l.load();
    expect(vim.cmd).toHaveBeenCalledWith("set wrap");
    expect(onErrors).toHaveBeenCalledTimes(1);
    const reported = onErrors.mock.calls[0]![0];
    expect(reported[0]).toMatchObject({ file: INIT, line: 3, message: "later" });
  });

  it("runs only once", async () => {
    const { l, vim } = loader({ [INIT]: 'vim.cmd("set wrap");' });
    await l.load();
    await l.load();
    expect(vim.cmd).toHaveBeenCalledTimes(1);
  });
});
