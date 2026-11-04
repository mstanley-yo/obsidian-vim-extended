import type { TextRange } from "../../core/text_range";

/** Maps yanked register text back to a document range. Vim does not expose the yanked range. */
export class YankRangeLocator {
  /**
   * Among all occurrences of the text, picks the one closest to `headBeforeCommand`.
   * A yank range always contains or touches the cursor position the command started from,
   * so distance is measured to the occurrence's interval, not to its start.
   */
  locate(doc: string, yankedText: string, headBeforeCommand: number): TextRange | null {
    const needle = yankedText.replace(/\n$/, "");
    if (!needle) return null;
    let best: TextRange | null = null;
    let bestDistance = Infinity;
    for (let at = doc.indexOf(needle); at !== -1; at = doc.indexOf(needle, at + 1)) {
      const to = at + needle.length;
      const distance = headBeforeCommand < at ? at - headBeforeCommand : Math.max(0, headBeforeCommand - to);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { from: at, to };
      }
    }
    return best;
  }
}
