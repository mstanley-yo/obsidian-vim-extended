import type { EditorView } from "@codemirror/view";

/** One f/F/t/T/;/, search as the bridge hands it to a resolver. */
export interface CharSearchRequest {
  view: EditorView;
  /** Document offset of the Vim cursor (head). */
  cursor: number;
  char: string;
  forward: boolean;
  /** t/T: stop one character before (forward) or after (backward) the match. */
  till: boolean;
  /** Count typed before the motion; 1 when none. */
  count: number;
}

/** Returns the target offset, or null when there is none (the cursor does not move). */
export type CharSearchResolver = (request: CharSearchRequest) => number | null;
