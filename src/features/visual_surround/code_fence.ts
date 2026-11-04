import type { Text } from "@codemirror/state";
import type { LineSpan } from "./line_span";
import type { SelectionEdit } from "./selection_edit";

/** Puts a block pair (e.g. ``` lines) above the first line and below the last line of a span. Pure. */
export class CodeFence {
  plan(doc: Text, span: LineSpan, block: { open: string; close: string }): SelectionEdit {
    const first = doc.line(span.first);
    const last = doc.line(span.last);
    // The fence copies the first line's indentation, so a fence inside a list item stays inside it.
    const indent = /^\s*/.exec(first.text)?.[0] ?? "";
    const opening = `${indent}${block.open}\n`;
    return {
      changes: [
        { from: first.from, insert: opening },
        { from: last.to, insert: `\n${indent}${block.close}` },
      ],
      // The caret goes to the start of the first content line, inside the new block.
      caret: first.from + opening.length,
    };
  }
}
