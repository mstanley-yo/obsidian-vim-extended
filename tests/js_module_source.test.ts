import { describe, expect, it } from "vitest";
import { JsModuleSource, requiredNames } from "../src/js_config/js_module_source";

const files: Record<string, string> = {
  ".obsidian/vim-extended/init.js": 'const k = require("keys");\nconst s = require(\'surround\');',
  ".obsidian/vim-extended/keys.js": 'require("util/strings")',
  ".obsidian/vim-extended/util/strings.js": "module.exports = 1;",
  ".obsidian/vim-extended/surround.js": "module.exports = 2;",
};
const read = async (path: string) => files[path] ?? null;

describe("requiredNames", () => {
  it("finds string-literal requires with and without parentheses", () => {
    expect(requiredNames(`require("a"); require 'b'; require( "c/d" )`)).toEqual(["a", "b", "c/d"]);
  });

  it("rejects names that cannot be a file in the config folder", () => {
    expect(() => requiredNames('require("../etc")')).toThrow(/invalid module name/);
    expect(() => requiredNames('require("a.b")')).toThrow(/invalid module name/);
    expect(() => requiredNames('require("/abs")')).toThrow(/invalid module name/);
  });
});

describe("JsModuleSource.collect", () => {
  it("reads init.js and every module it requires, transitively", async () => {
    const sources = await new JsModuleSource(read).collect();
    expect([...sources!.keys()].sort()).toEqual(["init", "keys", "surround", "util/strings"]);
  });

  it("returns null when there is no init.js", async () => {
    expect(await new JsModuleSource(async () => null).collect()).toBeNull();
  });

  it("leaves out a missing module so require reports it at the call", async () => {
    const only = async (p: string) => (p.endsWith("init.js") ? 'require("nope")' : null);
    const sources = await new JsModuleSource(only).collect();
    expect([...sources!.keys()]).toEqual(["init"]);
  });
});
