import { JsConfigError } from "./js_config_error";
import { JsRunner } from "./js_runner";
import { CONFIG_DIR, modulePath } from "./js_module_source";

/**
 * CommonJS-style require over the sources collected up front. Each module runs once; a cycle gets the
 * partial exports, as in Node.
 */
export class JsRequire {
  private readonly cache = new Map<string, unknown>();

  constructor(
    private readonly sources: Map<string, string>,
    private readonly runner: JsRunner,
    private readonly vim: unknown,
  ) {}

  /** Bound so it can be passed to the config as `require`. */
  readonly require = (name: string): unknown => {
    if (this.cache.has(name)) return this.cache.get(name);
    const source = this.sources.get(name);
    if (source === undefined) {
      throw new JsConfigError(
        modulePath(name),
        null,
        `module "${name}" not found in ${CONFIG_DIR} (dynamic require() names are not supported)`,
      );
    }
    const module = { exports: {} as unknown };
    this.cache.set(name, module.exports);
    this.runner.run(modulePath(name), source, { vim: this.vim, require: this.require, module });
    this.cache.set(name, module.exports);
    return module.exports;
  };
}
