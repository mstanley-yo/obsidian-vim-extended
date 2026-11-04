import type { SelectionEdit } from "./selection_edit";

/** Wraps a single-line selection in single backticks, as the vimrc mapping did. Pure. */
export class InlineWrap {
  plan(from: number, to: number): SelectionEdit {
    return {
      changes: [
        { from: to, insert: "`" },
        { from, insert: "`" },
      ],
      caret: from,
    };
  }
}
