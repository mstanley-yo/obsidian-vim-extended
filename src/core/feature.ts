import type { Extension } from "@codemirror/state";
import type { VimBridge } from "./vim_bridge";

export type FeatureId =
  | "findHighlight"
  | "pageCharSearch"
  | "visualSurround"
  | "relativeLineNumbers"
  | "yankHighlight"
  | "vimModeDisplay"
  | "chordDisplay"
  | "noteTitle";

export interface Feature {
  readonly id: FeatureId;
  /** CodeMirror extensions to register while the feature is enabled. */
  extensions(): Extension[];
  /** Subscribe to the bridge. Called after the plugin started it. */
  enable(bridge: VimBridge): void;
  /** Unsubscribe and clear timers. Must be safe to call repeatedly. */
  disable(): void;
}
