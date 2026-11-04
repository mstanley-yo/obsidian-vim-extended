import type { CharSearchRequest } from "../../core/char_search_request";
import { CharOccurrenceFinder, type TextSegment } from "../../core/char_occurrence_finder";
import { CharSearchTarget } from "../../core/char_search_target";

/** f/F/t/T/;/, over the text on screen: the visible ranges of the editor. */
export class PageCharSearch {
  private readonly finder = new CharOccurrenceFinder();
  private readonly target = new CharSearchTarget();

  resolve({ view, cursor, char, forward, till, count }: CharSearchRequest): number | null {
    const segments: TextSegment[] = view.visibleRanges.map((range) => ({
      from: range.from,
      text: view.state.sliceDoc(range.from, range.to),
    }));
    return this.target.select(this.finder.find(segments, char), cursor, { forward, till, count });
  }
}
