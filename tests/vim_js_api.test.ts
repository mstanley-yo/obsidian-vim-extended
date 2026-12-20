import { describe, expect, it, vi } from "vitest";
import type { VimEngine } from "../src/core/vim_engine";
import type { VimAdapter, VimMode } from "../src/core/vim_types";
import { VimJsApi } from "../src/js_config/vim_js_api";

const adapter = { id: "cm" } as unknown as VimAdapter;

function setup(opts: { adapter?: VimAdapter | null } = {}) {
  const engine = {
    handleEx: vi.fn(),
    mapNonRecursive: vi.fn(),
    registerAction: vi.fn(),
    mapAction: vi.fn(),
  };
  const commands = { executeCommandById: vi.fn(() => true) };
  const onMapError = vi.fn();
  const api = new VimJsApi({
    engine: engine as unknown as VimEngine,
    activeAdapter: () => (opts.adapter === undefined ? adapter : opts.adapter),
    commands,
    onMapError,
  });
  return { vim: api.build(), engine, commands, onMapError };
}

describe("VimJsApi", () => {
  it("maps a string rhs non-recursively, once per mode", () => {
    const { vim, engine } = setup();
    vim.keymap.set(["n", "v"], "go", "o<Esc>k");
    expect(engine.mapNonRecursive.mock.calls.map((c) => c.slice(1))).toEqual([
      ["go", "o<Esc>k", "normal"],
      ["go", "o<Esc>k", "visual"],
    ]);
  });

  it("maps a function rhs through a registered action in the given mode", () => {
    const { vim, engine } = setup();
    const fn = vi.fn();
    vim.keymap.set("i", "jk", fn);
    expect(engine.registerAction).toHaveBeenCalledTimes(1);
    const name = engine.registerAction.mock.calls[0]![0] as string;
    expect(engine.mapAction).toHaveBeenCalledWith("jk", name, "insert" satisfies VimMode);
    (engine.registerAction.mock.calls[0]![1] as () => void)();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("reports an error thrown inside a function mapping instead of losing it", () => {
    const { vim, engine, onMapError } = setup();
    vim.keymap.set("n", "x", () => {
      throw new Error("inside map");
    });
    (engine.registerAction.mock.calls[0]![1] as () => void)();
    expect(onMapError).toHaveBeenCalledWith("inside map");
  });

  it("rejects an unknown mode name", () => {
    const { vim } = setup();
    expect(() => vim.keymap.set("c", "x", "y")).toThrow(/unknown mode "c"/);
  });

  it("runs cmd and opt lines through handleEx on the active editor", () => {
    const { vim, engine } = setup();
    vim.cmd("nunmap go");
    vim.opt.tabstop = 2;
    expect(engine.handleEx.mock.calls.map((c) => c[1])).toEqual(["nunmap go", "set tabstop=2"]);
  });

  it("throws a clear error when no editor is open", () => {
    const { vim } = setup({ adapter: null });
    expect(() => vim.cmd("set wrap")).toThrow(/no editor is open/);
  });

  it("calls Obsidian commands by id", () => {
    const { vim, commands } = setup();
    expect(vim.obsidian.command("editor:follow-link")).toBe(true);
    expect(commands.executeCommandById).toHaveBeenCalledWith("editor:follow-link");
  });
});
