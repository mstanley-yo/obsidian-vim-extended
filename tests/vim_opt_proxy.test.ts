import { describe, expect, it } from "vitest";
import { VimOptProxy } from "../src/js_config/vim_opt_proxy";

describe("VimOptProxy", () => {
  it("turns assignments into set lines", () => {
    const lines: string[] = [];
    const opt = VimOptProxy.create((line) => lines.push(line)) as Record<string, unknown>;
    opt.tabstop = 2;
    opt.clipboard = "unnamedplus";
    opt.wrap = true;
    opt.number = false;
    expect(lines).toEqual(["set tabstop=2", "set clipboard=unnamedplus", "set wrap", "set nonumber"]);
  });
});
