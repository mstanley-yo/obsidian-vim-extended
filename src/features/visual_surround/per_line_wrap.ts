import type { Text } from "@codemirror/state";
import type { TextRange } from "../../core/text_range";
import type { LineSpan } from "./line_span";
import type { SelectionEdit } from "./selection_edit";

/**
 * Wraps each line of a span in its own pair, within the region: a charwise region contributes only the
 * selected part of its first and last lines. Blank parts are skipped (a [[]] links nothing). Pure.
 */
export class PerLineWrap {
  plan(doc: Text, span: LineSpan, region: TextRange, open: string, close: string): SelectionEdit {
    const changes: Array<{ from: number; insert: string }> = [];
    let caret = region.from;
    for (let number = span.first; number <= span.last; number++) {
      const line = doc.line(number);
      const from = Math.max(region.from, line.from);
      const to = Math.min(region.to, line.to);
      if (from >= to || doc.sliceString(from, to).trim() === "") continue;
      if (changes.length === 0) caret = from;
      changes.push({ from, insert: open }, { from: to, insert: close });
    }
    return { changes, caret };
  }
}
