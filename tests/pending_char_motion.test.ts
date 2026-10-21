import { describe, expect, it } from "vitest";
import { pendingCharMotion } from "../src/core/pending_char_motion";

describe("pendingCharMotion", () => {
  it.each(["f", "F", "t", "T"] as const)("detects a pending %s", (key) => {
    expect(pendingCharMotion([key])).toBe(key);
  });

  it("allows a count prefix", () => {
    expect(pendingCharMotion(["2", "f"])).toBe("f");
    expect(pendingCharMotion(["1", "2", "T"])).toBe("T");
  });

  it("is null for an empty buffer, other keys and incomplete non-find commands", () => {
    expect(pendingCharMotion([])).toBeNull();
    expect(pendingCharMotion(["g"])).toBeNull();
    expect(pendingCharMotion(["2"])).toBeNull();
    expect(pendingCharMotion(["f", "x"])).toBeNull();
    expect(pendingCharMotion(["<Esc>"])).toBeNull();
  });
});
