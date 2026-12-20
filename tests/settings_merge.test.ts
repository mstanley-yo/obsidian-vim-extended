import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, mergeSettings } from "../src/settings/vim_extended_settings";

describe("mergeSettings", () => {
  it("keeps the old flat feature flags and fills in the vimrc and status settings", () => {
    const merged = mergeSettings({ findHighlight: false, yankHighlight: false });
    expect(merged.findHighlight).toBe(false);
    expect(merged.yankHighlight).toBe(false);
    expect(merged.pageCharSearch).toBe(true);
    expect(merged.vimrcFileName).toBe(".obsidian.vimrc");
    expect(merged.vimStatusPromptMap).toEqual(DEFAULT_SETTINGS.vimStatusPromptMap);
  });

  it("reads the vimrc-support status texts the user already has", () => {
    const merged = mergeSettings({
      vimStatusPromptMap: { normal: "-- NORMAL --", insert: "-- INSERT --", visual: "-- VISUAL --", replace: "-- REPLACE --" },
      vimrcFileName: "  my.vimrc ",
      displayChord: true,
    });
    expect(merged.vimStatusPromptMap.normal).toBe("-- NORMAL --");
    expect(merged.vimrcFileName).toBe("my.vimrc");
    expect(merged.chordDisplay).toBe(true);
  });

  it("ignores wrong types and falls back to defaults", () => {
    const merged = mergeSettings({ findHighlight: "yes", vimrcFileName: "   ", vimStatusPromptMap: 3 });
    expect(merged.findHighlight).toBe(true);
    expect(merged.vimrcFileName).toBe(".obsidian.vimrc");
    expect(mergeSettings(null).chordDisplay).toBe(true);
  });
});
