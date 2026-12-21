import type { Extension } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";

/** The Vim mode of a title editor. "unknown" when Vim has not initialised the editor yet. */
export type TitleVimMode = "normal" | "insert" | "visual" | "unknown";

/**
 * What a title editor needs from a Vim implementation: the extension that turns Vim on, and the current mode.
 * The session depends on this, not on the Vim module, so tests can supply a fake.
 */
export interface TitleVim {
  extension(): Extension;
  mode(view: EditorView): TitleVimMode;
}
