import type { EditorView } from "@codemirror/view";
import type { TextRange } from "./text_range";

export interface VisualActionRequest {
  view: EditorView;
  /** The selection ranges as they were before visual mode was left. */
  ranges: TextRange[];
  /** True for V (whole lines), false for v and Ctrl+V. */
  linewise: boolean;
}

/** Runs the edit for a visual-mode key. Visual mode is already left when it runs. */
export type VisualActionHandler = (request: VisualActionRequest) => void;
