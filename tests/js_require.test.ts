import { describe, expect, it } from "vitest";
import { JsConfigError } from "../src/js_config/js_config_error";
import { JsRequire } from "../src/js_config/js_require";
import { JsRunner } from "../src/js_config/js_runner";

describe("JsRequire", () => {
  it("runs each module once and caches its exports", () => {
    const sources = new Map([
      ["init", 'const a = require("counter"); const b = require("counter"); module.exports = a === b;'],
      ["counter", "globalThis.__runs = (globalThis.__runs || 0) + 1; module.exports = { n: 1 };"],
    ]);
    (globalThis as { __runs?: number }).__runs = 0;
    const req = new JsRequire(sources, new JsRunner(), {});
    expect(req.require("init")).toBe(true);
    expect((globalThis as { __runs?: number }).__runs).toBe(1);
  });

  it("gives a cycle the partial exports, as Node does", () => {
    const sources = new Map([
      ["a", 'exports.early = 1; const b = require("b"); exports.fromB = b.sawA;'],
      ["b", 'const a = require("a"); module.exports = { sawA: a.early };'],
    ]);
    const req = new JsRequire(sources, new JsRunner(), {});
    expect(req.require("a")).toMatchObject({ early: 1, fromB: 1 });
  });

  it("throws a not-found error for a module that is not in the folder", () => {
    const req = new JsRequire(new Map([["init", 'require("missing")']]), new JsRunner(), {});
    expect(() => req.require("init")).toThrow(JsConfigError);
    expect(() => req.require("missing")).toThrow(/module "missing" not found/);
  });
});
