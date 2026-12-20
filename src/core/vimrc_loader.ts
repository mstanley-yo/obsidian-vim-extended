import type { VimEngine } from "./vim_engine";
import type { VimAdapter, VimMode } from "./vim_types";

export interface VimrcError {
  line: number;
  text: string;
  message: string;
}

export interface VimrcLoaderOptions {
  engine: VimEngine;
  /** Reads a path relative to the vault root. Rejects when the file does not exist. */
  read: (path: string) => Promise<string>;
  fileName: () => string;
  /** The adapter to run Ex lines on, or null while no Markdown editor is open. */
  getAdapter: () => VimAdapter | null;
  onErrors: (errors: VimrcError[]) => void;
}

/**
 * Ex commands that define or remove a mapping; the second word is the key sequence. Every mode variant is
 * listed: obsidian-vimrc-support only knew map/nmap/noremap, so chords from nnoremap never cleared the chord display.
 */
const MAPPING_COMMANDS = new Set([
  "map", "nmap", "imap", "vmap", "noremap", "nnoremap", "inoremap", "vnoremap",
  "unmap", "nunmap", "iunmap", "vunmap",
]);

const UNMAP_COMMANDS: Array<[name: string, mode: VimMode]> = [
  ["iunmap", "insert"],
  ["nunmap", "normal"],
  ["vunmap", "visual"],
];

/**
 * Runs `.obsidian.vimrc` through the engine, one Ex line at a time. Once the file has run, the loader does
 * nothing else: the mappings it defined stay in the engine until Obsidian restarts.
 */
export class VimrcLoader {
  private done = false;
  private inFlight: Promise<boolean> | null = null;

  constructor(private readonly options: VimrcLoaderOptions) {}

  /** Defines the Ex commands the vimrc may use that the engine does not provide. Call once. */
  install(): void {
    const { engine } = this.options;
    for (const [name, mode] of UNMAP_COMMANDS) {
      engine.defineEx(name, ({ argString }) => {
        const lhs = argString.trim();
        if (lhs) engine.unmap(lhs, mode);
      });
    }
  }

  /** Loads the file if it has not been loaded yet and an editor is open. Returns true once loaded. */
  load(): Promise<boolean> {
    if (this.done) return Promise.resolve(true);
    this.inFlight ??= this.run().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async run(): Promise<boolean> {
    const { engine, getAdapter } = this.options;
    const adapter = getAdapter();
    if (!adapter || !engine.available()) return false;

    const fileName = this.options.fileName();
    let text = "";
    try {
      text = await this.options.read(fileName);
    } catch (e) {
      // A missing file is normal: the user may not have a vimrc. Anything else is worth a line in the console.
      console.warn(`[vim-extended] could not read ${fileName}:`, e);
    }

    const errors = this.runLines(adapter, text);
    this.done = true;
    if (errors.length > 0) this.options.onErrors(errors);
    return true;
  }

  private runLines(adapter: VimAdapter, text: string): VimrcError[] {
    const { engine } = this.options;
    const errors: VimrcError[] = [];
    text.split("\n").forEach((raw, index) => {
      const line = raw.replace(/\r$/, "");
      const trimmed = line.trim();
      if (trimmed === "" || trimmed.startsWith('"')) return;
      const [command, lhs] = trimmed.split(/\s+/);
      if (command && lhs && MAPPING_COMMANDS.has(command)) engine.recordMapping(lhs);
      try {
        engine.handleEx(adapter, line);
      } catch (e) {
        // One bad line must not drop the rest of the file (the old plugin stopped at the first throw).
        errors.push({ line: index + 1, text: trimmed, message: e instanceof Error ? e.message : String(e) });
      }
    });
    return errors;
  }
}
