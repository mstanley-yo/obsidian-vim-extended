import { describe, expect, it } from "vitest";
import { relativeLineNumber } from "../src/features/relative_line_numbers/relative_line_number";

describe("relativeLineNumber", () => {
  it("shows the absolute number on the cursor line", () => {
    expect(relativeLineNumber(7, 7)).toBe(7);
  });

  it("shows the distance on other lines, above and below", () => {
    expect(relativeLineNumber(5, 7)).toBe(2);
    expect(relativeLineNumber(10, 7)).toBe(3);
  });
});
