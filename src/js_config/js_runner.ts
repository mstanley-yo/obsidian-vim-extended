import { JsConfigError } from "./js_config_error";

export interface ModuleScope {
  vim: unknown;
  require: (name: string) => unknown;
  module: { exports: unknown };
}

/**
 * Runs one config file. The source is compiled with a `//# sourceURL` so V8 stack traces name the file, which
 * is how an error gets its file and line. Errors are rethrown as JsConfigError.
 */
export class JsRunner {
  /** `new Function` adds this many lines before the file's first line. */
  private static readonly HEADER_LINES = 2;

  run(path: string, source: string, scope: ModuleScope): void {
    try {
      const fn = new Function("vim", "require", "module", "exports", `${source}\n//# sourceURL=${path}`);
      fn(scope.vim, scope.require, scope.module, scope.module.exports);
    } catch (e) {
      if (e instanceof JsConfigError) throw e;
      throw this.toConfigError(path, e);
    }
  }

  private toConfigError(path: string, e: unknown): JsConfigError {
    const message = e instanceof Error ? e.message : String(e);
    const stack = e instanceof Error && e.stack ? e.stack : "";
    const at = new RegExp(`${escapeRegExp(path)}:(\\d+):\\d+`).exec(stack);
    const line = at ? Math.max(1, Number(at[1]) - JsRunner.HEADER_LINES) : null;
    return new JsConfigError(path, line, message);
  }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
