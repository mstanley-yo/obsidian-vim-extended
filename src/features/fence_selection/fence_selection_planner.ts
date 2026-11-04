import type { Text } from "@codemirror/state";
import type { TextRange } from "../../core/text_range";
import { CodeFence } from "./code_fence";
import { InlineWrap } from "./inline_wrap";
import type { SelectionEdit } from "./selection_edit";
import { SelectionLines } from "./selection_lines";

/** Chooses the fence (multi-line) or the inline wrap (single line) for a selection. Pure. */
export class FenceSelectionPlanner {
  private readonly lines = new SelectionLines();
  private readonly fence = new CodeFence();
  private readonly inline = new InlineWrap();

  plan(doc: Text, ranges: readonly TextRange[]): SelectionEdit {
    const span = this.lines.of(doc, ranges);
    if (span.first !== span.last) return this.fence.plan(doc, span);
    const from = Math.min(...ranges.map((range) => range.from));
    const to = Math.max(...ranges.map((range) => range.to));
    return this.inline.plan(from, to);
  }
}
