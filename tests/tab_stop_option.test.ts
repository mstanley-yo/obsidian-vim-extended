import { describe, expect, it, vi } from "vitest";
import { TabStopOption } from "../src/core/tab_stop_option";
import type { VimEngine } from "../src/core/vim_engine";
import type { VimAdapter } from "../src/core/vim_types";

describe("TabStopOption", () => {
  it("sets the editor tab size when tabstop is set, and ignores zero", () => {
    let onSet: ((value: string | number, cm?: VimAdapter) => void) | null = null;
    const engine = {
      defineOption: vi.fn((_n: string, _d: unknown, _t: string, cb: typeof onSet) => {
        onSet = cb;
      }),
    } as unknown as VimEngine;
    new TabStopOption(engine).install();
    const setOption = vi.fn();
    const cm = { setOption } as unknown as VimAdapter;

    onSet!(2, cm);
    expect(setOption).toHaveBeenCalledWith("tabSize", 2);
    onSet!(0, cm);
    expect(setOption).toHaveBeenCalledTimes(1);
  });
});
