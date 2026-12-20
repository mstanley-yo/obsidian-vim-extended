import { describe, expect, it } from "vitest";
import { JsConfigError } from "../src/js_config/js_config_error";
import { JsRunner } from "../src/js_config/js_runner";

const PATH = ".obsidian/vim-extended/bad.js";

describe("JsRunner", () => {
  it("runs the source with vim, require and module in scope", () => {
    const module = { exports: {} as unknown };
    new JsRunner().run("x.js", "module.exports = vim.value + 1;", {
      vim: { value: 41 },
      require: () => undefined,
      module,
    });
    expect(module.exports).toBe(42);
  });

  it("reports the file and the line of a throw, not the wrapper's line", () => {
    const source = "const a = 1;\nconst b = 2;\nthrow new Error('boom');";
    let caught: unknown;
    try {
      new JsRunner().run(PATH, source, { vim: {}, require: () => undefined, module: { exports: {} } });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(JsConfigError);
    expect(caught).toMatchObject({ file: PATH, line: 3, message: "boom" });
  });
});
