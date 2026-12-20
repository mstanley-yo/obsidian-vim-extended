import type { VimAdapter } from "../core/vim_types";
import { JsConfigError } from "./js_config_error";
import { JsModuleSource, modulePath } from "./js_module_source";
import { JsRequire } from "./js_require";
import { JsRunner } from "./js_runner";
import type { VimJsObject } from "./vim_js_api";

export interface JsConfigLoaderOptions {
  /** Reads a path relative to the vault root; resolves null when the file does not exist. */
  read: (path: string) => Promise<string | null>;
  getAdapter: () => VimAdapter | null;
  /** Builds the `vim` object once an editor is open. */
  vim: () => VimJsObject;
  onErrors: (errors: JsConfigError[]) => void;
}

/**
 * Runs init.js once per session, after the vimrc. An error ends the run for that file; the mappings and
 * options set before it stay. A missing init.js is not an error.
 */
export class JsConfigLoader {
  private done = false;
  private inFlight: Promise<boolean> | null = null;

  constructor(private readonly options: JsConfigLoaderOptions) {}

  /** Resolves true once the config has run (or there is none); false while no editor is open. */
  load(): Promise<boolean> {
    if (this.done) return Promise.resolve(true);
    this.inFlight ??= this.run().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async run(): Promise<boolean> {
    if (!this.options.getAdapter()) return false;
    const errors: JsConfigError[] = [];
    try {
      const sources = await new JsModuleSource(this.options.read).collect();
      if (sources !== null) {
        const requireInit = new JsRequire(sources, new JsRunner(), this.options.vim());
        requireInit.require("init");
      }
    } catch (e) {
      errors.push(toConfigError(e));
    }
    this.done = true;
    if (errors.length > 0) this.options.onErrors(errors);
    return true;
  }
}

function toConfigError(e: unknown): JsConfigError {
  if (e instanceof JsConfigError) return e;
  return new JsConfigError(modulePath("init"), null, e instanceof Error ? e.message : String(e));
}
