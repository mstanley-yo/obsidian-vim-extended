import type { Unsubscribe } from "./emitter";
import type { VimBridge } from "./vim_bridge";
import type { VimEngine } from "./vim_engine";

const OPTION_VALUES = ["unnamed", "unnamedplus"];
const UNSUPPORTED =
  "Unrecognized clipboard option, supported are 'unnamed' and 'unnamedplus' (and they do the same)";

/**
 * Implements `set clipboard=unnamed`: a yank is written to the system clipboard, and when an Obsidian
 * window gains focus the clipboard is read back into the unnamed register if it changed elsewhere.
 */
export class ClipboardSync {
  private enabled = false;
  /** What the clipboard held the last time this class wrote or read it. */
  private lastClipboard = "";
  private unsubscribeYank: Unsubscribe | null = null;
  private readonly onFocus = () => {
    void this.pullFromClipboard();
  };

  constructor(
    private readonly engine: VimEngine,
    private readonly bridge: VimBridge,
  ) {}

  /** Defines the `clipboard` option. Call once. */
  install(): void {
    this.engine.defineOption("clipboard", "", "string", (value) => {
      const text = String(value).trim();
      if (text === "") return this.setEnabled(false);
      if (!OPTION_VALUES.includes(text)) throw new Error(UNSUPPORTED);
      this.setEnabled(true);
    });
  }

  /** Removes the listeners. Safe to call repeatedly. */
  stop(): void {
    this.setEnabled(false);
  }

  private setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    if (on) {
      this.unsubscribeYank = this.bridge.onYank(({ text }) => void this.pushToClipboard(text));
      window.addEventListener("focus", this.onFocus);
    } else {
      this.unsubscribeYank?.();
      this.unsubscribeYank = null;
      window.removeEventListener("focus", this.onFocus);
    }
  }

  private async pushToClipboard(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.lastClipboard = text;
    } catch {
      // Clipboard access can be refused (for example when the document is not focused). The yank still happened.
    }
  }

  private async pullFromClipboard(): Promise<void> {
    if (!this.enabled) return;
    try {
      const text = await navigator.clipboard.readText();
      if (text === this.lastClipboard) return;
      this.engine.writeRegister(text);
      this.lastClipboard = text;
    } catch {
      // Same as above: refused reads are ignored.
    }
  }
}
