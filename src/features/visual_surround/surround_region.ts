import type { Text } from "@codemirror/state";
import type { TextRange } from "../../core/text_range";
import { SelectionLines } from "./selection_lines";

/**
 * The character region a wrap covers. Charwise: the selection as selected, ending at the last selected line.
 * Linewise: the first line's start to the last line's end, so the wrap never depends on Vim marks. Pure.
 */
export class SurroundRegion {
  private readonly lines = new SelectionLines();

  of(doc: Text, ranges: readonly TextRange[], linewise: boolean): TextRange {
    const span = this.lines.of(doc, ranges);
    if (linewise) return { from: doc.line(span.first).from, to: doc.line(span.last).to };
    const from = Math.min(...ranges.map((range) => range.from));
    const to = Math.max(...ranges.map((range) => range.to));
    return { from, to: Math.min(to, doc.line(span.last).to) };
  }
}
