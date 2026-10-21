import type { TextRange } from "../../core/text_range";

/** Finds the occurrences of a searched character on a line. Offsets are UTF-16 units. */
export class FindTargetFinder {
  /**
   * Every occurrence of `char` on the line (both directions, case-sensitive), except the one at
   * `cursor`: the block cursor already shows that cell.
   */
  find(lineText: string, cursor: number, char: string): TextRange[] {
    if (!char) return [];
    const ranges: TextRange[] = [];
    for (let at = lineText.indexOf(char); at !== -1; at = lineText.indexOf(char, at + 1)) {
      if (at !== cursor) ranges.push({ from: at, to: at + char.length });
    }
    return ranges;
  }
}
