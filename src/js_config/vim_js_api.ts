import type { VimAdapter, VimMode } from "../core/vim_types";
import type { VimEngine } from "../core/vim_engine";
import { VimOptProxy } from "./vim_opt_proxy";
import type { ObsidianCommandHost } from "./js_config_types";

export interface VimJsApiDeps {
  engine: VimEngine;
  /** The adapter of the active editor, or null when none is open. */
  activeAdapter: () => VimAdapter | null;
  commands: ObsidianCommandHost;
  /** Receives errors thrown by a function mapped to a key (they cannot reach the loader). */
  onMapError: (message: string) => void;
}

/** Vim mode names used by keymap.set, to the engine's. */
const MODES: Record<string, VimMode> = { n: "normal", i: "insert", v: "visual" };

export interface VimJsObject {
  keymap: { set(mode: string | string[], lhs: string, rhs: string | (() => void)): void };
  cmd(line: string): void;
  opt: Record<string, unknown>;
  obsidian: { command(id: string): boolean };
}

/** Builds the `vim` object the config sees. The only place where the config layer meets the engine. */
export class VimJsApi {
  private actionCount = 0;

  constructor(private readonly deps: VimJsApiDeps) {}

  build(): VimJsObject {
    return {
      keymap: { set: (mode, lhs, rhs) => this.keymapSet(mode, lhs, rhs) },
      cmd: (line) => this.cmd(line),
      opt: VimOptProxy.create((line) => this.cmd(line)),
      obsidian: { command: (id) => this.deps.commands.executeCommandById(id) },
    };
  }

  private cmd(line: string): void {
    this.deps.engine.handleEx(this.adapter(), line);
  }

  private adapter(): VimAdapter {
    const adapter = this.deps.activeAdapter();
    if (!adapter) throw new Error("no editor is open");
    return adapter;
  }

  private keymapSet(mode: string | string[], lhs: string, rhs: string | (() => void)): void {
    const modes = Array.isArray(mode) ? mode : [mode];
    for (const name of modes) {
      const vimMode = MODES[name];
      if (!vimMode) throw new Error(`unknown mode "${name}" (use "n", "i" or "v")`);
      if (typeof rhs === "string") {
        this.deps.engine.mapNonRecursive(this.adapter(), lhs, rhs, vimMode);
      } else {
        const action = `jsMap_${++this.actionCount}`;
        this.deps.engine.registerAction(action, () => this.runFunction(rhs));
        this.deps.engine.mapAction(lhs, action, vimMode);
      }
    }
  }

  private runFunction(fn: () => void): void {
    try {
      fn();
    } catch (e) {
      this.deps.onMapError(e instanceof Error ? e.message : String(e));
    }
  }
}
