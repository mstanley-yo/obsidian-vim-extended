import type { Text } from "@codemirror/state";
import type { TextRange } from "../../core/text_range";
import type { LineSpan } from "./line_span";

/** The lines a set of selection ranges covers. Pure. */
export class SelectionLines {
  /** `ranges` must not be empty. Covers all ranges, so a block selection (one range per line) spans its lines. */
  of(doc: Text, ranges: readonly TextRange[]): LineSpan {
    const from = Math.min(...ranges.map((range) => range.from));
    const to = Math.max(...ranges.map((range) => range.to));
    const first = doc.lineAt(from).number;
    let last = doc.lineAt(to).number;
    // A selection that stops at the start of a line does not include that line.
    if (to > from && last > first && doc.lineAt(to).from === to) last -= 1;
    return { first, last };
  }
}
