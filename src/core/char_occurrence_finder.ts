import { CharMatcher } from "./char_matcher";

export interface TextSegment {
  /** Document offset of text[0]. */
  from: number;
  text: string;
}

/** Every occurrence of a character in some text segments. Pure: no editor, no DOM. */
export class CharOccurrenceFinder {
  private readonly matcher = new CharMatcher();

  /**
   * Absolute offsets in ascending order. Whole code points are compared, so a surrogate pair is one
   * character. ASCII letters match in either case; whitespace matches only itself.
   */
  find(segments: readonly TextSegment[], char: string): number[] {
    if (!char) return [];
    const matches = this.matcher.forChar(char);
    const offsets: number[] = [];
    for (const segment of segments) {
      let at = 0;
      for (const codePoint of segment.text) {
        if (matches(codePoint)) offsets.push(segment.from + at);
        at += codePoint.length;
      }
    }
    return offsets;
  }
}
