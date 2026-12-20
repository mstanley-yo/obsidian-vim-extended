import type { VimEngine } from "./vim_engine";

const DEFAULT_TAB_STOP = 4;

/** Implements `set tabstop=N`: the editor's tab size follows the option, for every editor Vim changes it in. */
export class TabStopOption {
  constructor(private readonly engine: VimEngine) {}

  /** Defines the `tabstop` option. Call once. */
  install(): void {
    this.engine.defineOption("tabstop", DEFAULT_TAB_STOP, "number", (value, cm) => {
      if (value && cm) cm.setOption("tabSize", Number(value));
    });
  }
}
