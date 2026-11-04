export interface TextSegment {
  /** Document offset of text[0]. */
  from: number;
  text: string;
}

/** Every occurrence of a character in some text segments. Pure: no editor, no DOM. */
export class CharOccurrenceFinder {
  /** Absolute offsets in ascending order, case-sensitive, whitespace included. */
  find(segments: readonly TextSegment[], char: string): number[] {
    if (!char) return [];
    const offsets: number[] = [];
    for (const segment of segments) {
      for (let at = segment.text.indexOf(char); at !== -1; at = segment.text.indexOf(char, at + 1)) {
        offsets.push(segment.from + at);
      }
    }
    return offsets;
  }
}
