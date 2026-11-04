import type { FeatureId } from "../core/feature";

export type VimExtendedSettings = Record<FeatureId, boolean>;

export const DEFAULT_SETTINGS: VimExtendedSettings = {
  findHighlight: true,
  pageCharSearch: true,
  fenceSelection: true,
  relativeLineNumbers: true,
  yankHighlight: true,
};

export function mergeSettings(saved: unknown): VimExtendedSettings {
  const result = { ...DEFAULT_SETTINGS };
  if (typeof saved !== "object" || saved === null) return result;
  for (const id of Object.keys(DEFAULT_SETTINGS) as FeatureId[]) {
    const value = (saved as Record<string, unknown>)[id];
    if (typeof value === "boolean") result[id] = value;
  }
  return result;
}
