import type { FeatureId } from "../core/feature";

export type VimStatusTexts = Record<"normal" | "insert" | "visual" | "replace", string>;

/** Feature toggles (flat booleans, as saved by earlier versions) plus the vimrc and status bar settings. */
export type VimExtendedSettings = Record<FeatureId, boolean> & {
  vimrcFileName: string;
  vimStatusPromptMap: VimStatusTexts;
};

export const DEFAULT_VIM_STATUS_TEXTS: VimStatusTexts = {
  normal: "-- NORMAL --",
  insert: "-- INSERT --",
  visual: "-- VISUAL --",
  replace: "-- REPLACE --",
};

export const DEFAULT_VIMRC_FILE = ".obsidian.vimrc";

export const DEFAULT_SETTINGS: VimExtendedSettings = {
  findHighlight: true,
  pageCharSearch: true,
  visualSurround: true,
  relativeLineNumbers: true,
  yankHighlight: true,
  vimModeDisplay: true,
  chordDisplay: true,
  noteTitle: true,
  vimrcFileName: DEFAULT_VIMRC_FILE,
  vimStatusPromptMap: { ...DEFAULT_VIM_STATUS_TEXTS },
};

const FEATURE_IDS = [
  "findHighlight",
  "pageCharSearch",
  "visualSurround",
  "relativeLineNumbers",
  "yankHighlight",
  "vimModeDisplay",
  "chordDisplay",
  "noteTitle",
] as const satisfies readonly FeatureId[];

export function mergeSettings(saved: unknown): VimExtendedSettings {
  const result: VimExtendedSettings = {
    ...DEFAULT_SETTINGS,
    vimStatusPromptMap: { ...DEFAULT_VIM_STATUS_TEXTS },
  };
  if (typeof saved !== "object" || saved === null) return result;
  const data = saved as Record<string, unknown>;
  for (const id of FEATURE_IDS) {
    if (typeof data[id] === "boolean") result[id] = data[id];
  }
  if (typeof data.vimrcFileName === "string" && data.vimrcFileName.trim() !== "") {
    result.vimrcFileName = data.vimrcFileName.trim();
  }
  const texts = data.vimStatusPromptMap;
  if (typeof texts === "object" && texts !== null) {
    for (const mode of Object.keys(DEFAULT_VIM_STATUS_TEXTS) as Array<keyof VimStatusTexts>) {
      const value = (texts as Record<string, unknown>)[mode];
      if (typeof value === "string") result.vimStatusPromptMap[mode] = value;
    }
  }
  return result;
}
