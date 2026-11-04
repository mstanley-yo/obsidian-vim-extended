import type { Text } from "@codemirror/state";
import type { VimPosition } from "./vim_types";

/**
 * Converts between document offsets and Vim {line, ch} positions using the document itself.
 * The adapter's own posFromIndex/indexFromPos disagreed with the document next to hidden markup
 * (an inline-code backtick), so the char search never trusts them.
 */
export class DocumentPosition {
  static fromOffset(doc: Text, offset: number): VimPosition {
    const line = doc.lineAt(offset);
    return { line: line.number - 1, ch: offset - line.from };
  }

  static toOffset(doc: Text, pos: VimPosition): number {
    const line = doc.line(Math.min(Math.max(pos.line + 1, 1), doc.lines));
    return line.from + Math.min(Math.max(pos.ch, 0), line.length);
  }
}
