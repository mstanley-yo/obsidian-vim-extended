// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClipboardSync } from "../src/core/clipboard_sync";
import type { Unsubscribe } from "../src/core/emitter";
import type { VimBridge, YankEvent } from "../src/core/vim_bridge";
import type { VimEngine } from "../src/core/vim_engine";

let clipboardText = "";
const writeText = vi.fn(async (t: string) => {
  clipboardText = t;
});
const readText = vi.fn(async () => clipboardText);
let yankListener: ((e: YankEvent) => void) | null = null;
let optionCallback: ((value: string | number) => void) | null = null;
let register = "";

function setup() {
  const engine = {
    defineOption: vi.fn((_n: string, _d: string, _t: string, cb: (v: string | number) => void) => {
      optionCallback = cb;
    }),
    writeRegister: vi.fn((text: string) => {
      register = text;
    }),
  } as unknown as VimEngine;
  const bridge = {
    onYank: (l: (e: YankEvent) => void): Unsubscribe => {
      yankListener = l;
      return () => {
        yankListener = null;
      };
    },
  } as unknown as VimBridge;
  const sync = new ClipboardSync(engine, bridge);
  sync.install();
  return { sync, engine };
}

const focus = () => window.dispatchEvent(new Event("focus"));
const yank = (text: string) => yankListener?.({ view: {} as never, text, headBeforeCommand: 0 });

beforeEach(() => {
  clipboardText = "";
  register = "";
  writeText.mockClear();
  readText.mockClear();
  vi.stubGlobal("navigator", { clipboard: { writeText, readText } });
});

afterEach(() => {
  optionCallback?.("");
  vi.unstubAllGlobals();
});

describe("ClipboardSync", () => {
  it("writes each yank to the system clipboard once set to unnamed", async () => {
    const { sync } = setup();
    expect(yankListener).toBeNull();
    optionCallback!("unnamed");
    yank("hello");
    expect(writeText).toHaveBeenCalledWith("hello");
    sync.stop();
  });

  it("reads the clipboard on focus and sets the register only when it changed", async () => {
    setup();
    optionCallback!("unnamedplus");
    yank("mine");
    await vi.waitFor(() => expect(writeText).toHaveBeenCalled());

    focus();
    await vi.waitFor(() => expect(readText).toHaveBeenCalledTimes(1));
    expect(register).toBe("");

    clipboardText = "from another app";
    focus();
    await vi.waitFor(() => expect(register).toBe("from another app"));
    optionCallback!("");
  });

  it("does nothing when turned off, and rejects other values", () => {
    setup();
    optionCallback!("unnamed");
    optionCallback!("");
    expect(yankListener).toBeNull();
    focus();
    expect(readText).not.toHaveBeenCalled();
    expect(() => optionCallback!("bogus")).toThrow(/Unrecognized clipboard option/);
  });
});
