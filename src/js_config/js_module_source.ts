/** Folder inside the vault config dir that holds init.js and the modules it requires. */
export const CONFIG_DIR = ".obsidian/vim-extended";
const ENTRY = "init";
// Only string literals: `require("keys")`, `require('a/b')`, `require "c"`. A computed name is not found.
const REQUIRE_PATTERN = /\brequire\s*\(?\s*(["'])([^"']*)\1/g;
// Plain names with "/" between segments. No dots, no "..", no leading "/", no backslashes.
const VALID_NAME = /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/;

export function modulePath(name: string): string {
  return `${CONFIG_DIR}/${name}.js`;
}

/**
 * Reads init.js and every module it requires, before anything runs: require() is synchronous, the vault
 * adapter is not. Returns module name -> source. A missing required module is simply absent; the runtime
 * reports it at the require call.
 */
export class JsModuleSource {
  constructor(private readonly read: (path: string) => Promise<string | null>) {}

  /** Null when init.js does not exist (no config at all). */
  async collect(): Promise<Map<string, string> | null> {
    const entry = await this.read(modulePath(ENTRY));
    if (entry === null) return null;
    const sources = new Map<string, string>([[ENTRY, entry]]);
    const queue = [entry];
    while (queue.length > 0) {
      const text = queue.pop()!;
      for (const name of requiredNames(text)) {
        if (sources.has(name)) continue;
        const source = await this.read(modulePath(name));
        if (source === null) continue;
        sources.set(name, source);
        queue.push(source);
      }
    }
    return sources;
  }
}

/** The module names a source requires. Throws on a name that cannot map to a file in the config folder. */
export function requiredNames(text: string): string[] {
  const names: string[] = [];
  for (const match of text.matchAll(REQUIRE_PATTERN)) {
    const name = match[2]!;
    if (!VALID_NAME.test(name)) {
      throw new Error(`invalid module name "${name}": use plain names with "/" between folders`);
    }
    names.push(name);
  }
  return names;
}
