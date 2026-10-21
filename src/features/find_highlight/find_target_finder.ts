import type { CharMotion } from "../../core/char_motion";
import type { TextRange } from "../../core/text_range";

const WHITESPACE = /\s/u;

/** Finds the characters on a line that a single f/F/t/T keystroke can reach. Offsets are UTF-16 units. */
export class FindTargetFinder {
  /**
   * First occurrence of each distinct non-whitespace character strictly right of `cursor`
   * (f, t) or strictly left of it (F, T). t/T mark the typed character, like f/F.
   */
  find(lineText: string, cursor: number, motion: CharMotion): TextRange[] {
    const forward = motion === "f" || motion === "t";
    const ranges = forward ? this.scanRight(lineText, cursor) : this.scanLeft(lineText, cursor);
    return ranges.sort((a, b) => a.from - b.from);
  }

  private scanRight(text: string, cursor: number): TextRange[] {
    const seen = new Set<string>();
    const ranges: TextRange[] = [];
    let i = Math.max(cursor + 1, 0);
    while (i < text.length) {
      const char = String.fromCodePoint(text.codePointAt(i) as number);
      this.collect(seen, ranges, char, i);
      i += char.length;
    }
    return ranges;
  }

  private scanLeft(text: string, cursor: number): TextRange[] {
    const seen = new Set<string>();
    const ranges: TextRange[] = [];
    let end = Math.min(cursor, text.length);
    while (end > 0) {
      let start = end - 1;
      if (this.isLowSurrogate(text, start) && start > 0 && this.isHighSurrogate(text, start - 1)) start--;
      this.collect(seen, ranges, text.slice(start, end), start);
      end = start;
    }
    return ranges;
  }

  private collect(seen: Set<string>, ranges: TextRange[], char: string, from: number): void {
    if (WHITESPACE.test(char) || seen.has(char)) return;
    seen.add(char);
    ranges.push({ from, to: from + char.length });
  }

  private isHighSurrogate(text: string, i: number): boolean {
    const code = text.charCodeAt(i);
    return code >= 0xd800 && code <= 0xdbff;
  }

  private isLowSurrogate(text: string, i: number): boolean {
    const code = text.charCodeAt(i);
    return code >= 0xdc00 && code <= 0xdfff;
  }
}
