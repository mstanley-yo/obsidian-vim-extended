import { describe, expect, it, vi } from "vitest";
import { VimrcLoader, type VimrcError } from "../src/core/vimrc_loader";
import type { VimEngine } from "../src/core/vim_engine";
import type { VimAdapter } from "../src/core/vim_types";

const adapter = {} as VimAdapter;

function fakeEngine(failOn: (line: string) => boolean = () => false) {
  const ran: string[] = [];
  const recorded: string[] = [];
  const engine = {
    available: () => true,
    handleEx: vi.fn((_cm: VimAdapter, line: string) => {
      if (failOn(line)) throw new Error(`bad: ${line}`);
      ran.push(line);
    }),
    recordMapping: (lhs: string) => recorded.push(lhs),
    defineEx: vi.fn(),
    unmap: vi.fn(),
  };
  return { engine: engine as unknown as VimEngine, ran, recorded, raw: engine };
}

function loader(opts: {
  engine: VimEngine;
  text?: string | Error;
  adapter?: VimAdapter | null;
  onErrors?: (e: VimrcError[]) => void;
}) {
  const read = vi.fn(async () => {
    if (opts.text instanceof Error) throw opts.text;
    return opts.text ?? "";
  });
  const l = new VimrcLoader({
    engine: opts.engine,
    read,
    fileName: () => ".obsidian.vimrc",
    getAdapter: () => (opts.adapter === undefined ? adapter : opts.adapter),
    onErrors: opts.onErrors ?? (() => {}),
  });
  return { l, read };
}

describe("VimrcLoader", () => {
  it("runs each non-comment, non-blank line in order and records mapping keys", async () => {
    const f = fakeEngine();
    const { l } = loader({
      engine: f.engine,
      text: '" a comment\n\nset clipboard=unnamed\n  nnoremap go o<Esc>k\r\nnoremap  gO O\n',
    });
    expect(await l.load()).toBe(true);
    expect(f.ran).toEqual(["set clipboard=unnamed", "  nnoremap go o<Esc>k", "noremap  gO O"]);
    expect(f.recorded).toEqual(["go", "gO"]);
  });

  it("keeps going after a bad line and reports it with its line number", async () => {
    const f = fakeEngine((line) => line.includes("broken"));
    const reports: VimrcError[][] = [];
    const { l } = loader({
      engine: f.engine,
      text: "nnoremap a b\nbroken line\nnnoremap c d",
      onErrors: (e) => reports.push(e),
    });
    await l.load();
    expect(f.ran).toEqual(["nnoremap a b", "nnoremap c d"]);
    expect(reports).toEqual([[{ line: 2, text: "broken line", message: "bad: broken line" }]]);
  });

  it("does nothing and stays unloaded until an editor is open", async () => {
    const f = fakeEngine();
    const { l, read } = loader({ engine: f.engine, adapter: null, text: "nnoremap a b" });
    expect(await l.load()).toBe(false);
    expect(read).not.toHaveBeenCalled();
    expect(f.ran).toEqual([]);
  });

  it("treats a missing file as an empty vimrc and runs only once", async () => {
    const f = fakeEngine();
    const onErrors = vi.fn();
    const { l, read } = loader({ engine: f.engine, text: new Error("ENOENT"), onErrors });
    await l.load();
    await l.load();
    expect(read).toHaveBeenCalledTimes(1);
    expect(f.ran).toEqual([]);
    expect(onErrors).not.toHaveBeenCalled();
  });

  it("defines iunmap, nunmap and vunmap that remove the mapping for their mode", () => {
    const f = fakeEngine();
    const { l } = loader({ engine: f.engine });
    l.install();
    const names = f.raw.defineEx.mock.calls.map((c) => c[0]);
    expect(names).toEqual(["iunmap", "nunmap", "vunmap"]);
    const nunmap = f.raw.defineEx.mock.calls[1]![1] as (p: { argString: string }) => void;
    nunmap({ argString: " go " });
    expect(f.raw.unmap).toHaveBeenCalledWith("go", "normal");
  });
});
