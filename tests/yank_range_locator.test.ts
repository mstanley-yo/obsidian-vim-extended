import { describe, expect, it } from "vitest";
import { YankRangeLocator } from "../src/features/yank_highlight/yank_range_locator";

const locator = new YankRangeLocator();

describe("YankRangeLocator", () => {
  it("returns null for empty text or no occurrence", () => {
    expect(locator.locate("abc", "", 0)).toBeNull();
    expect(locator.locate("abc", "\n", 0)).toBeNull();
    expect(locator.locate("abc", "zz", 0)).toBeNull();
  });

  it("picks the occurrence that contains the pre-yank cursor", () => {
    // yiw with the cursor inside the second "foo"
    expect(locator.locate("foo bar foo", "foo", 9)).toEqual({ from: 8, to: 11 });
  });

  it("picks the occurrence starting at the cursor over a closer-to-start one", () => {
    // yw from index 4 over "foo foo": both match, the second starts at the cursor
    expect(locator.locate("foo foo", "foo", 4)).toEqual({ from: 4, to: 7 });
  });

  it("handles occurrences that end at the cursor (yb)", () => {
    expect(locator.locate("foo foo bar", "foo", 7)).toEqual({ from: 4, to: 7 });
  });

  it("strips the trailing newline of linewise yanks", () => {
    expect(locator.locate("a\nline\nb", "line\n", 3)).toEqual({ from: 2, to: 6 });
  });
});
