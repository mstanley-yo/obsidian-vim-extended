import type { SelectionEdit } from "./selection_edit";

/** Wraps a region in one pair of delimiters. The caret goes on the opening delimiter. Pure. */
export class InlineWrap {
  plan(from: number, to: number, open: string, close: string): SelectionEdit {
    return {
      // Opening first: when the region is empty both inserts share a position, and their order decides the result.
      changes: [
        { from, insert: open },
        { from: to, insert: close },
      ],
      caret: from,
    };
  }
}
