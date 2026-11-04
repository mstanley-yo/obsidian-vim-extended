import type { CharSearchRequest } from "./char_search_request";
import { CharOccurrenceFinder } from "./char_occurrence_finder";
import { CharSearchTarget } from "./char_search_target";

/** Vim's own behaviour: a char search only sees the cursor line. Used when no feature overrides it. */
export class LineCharSearch {
  private readonly finder = new CharOccurrenceFinder();
  private readonly target = new CharSearchTarget();

  resolve({ view, cursor, char, forward, till, count }: CharSearchRequest): number | null {
    if (cursor < 0 || cursor > view.state.doc.length) return null;
    const line = view.state.doc.lineAt(cursor);
    const offsets = this.finder.find([{ from: line.from, text: line.text }], char);
    return this.target.select(offsets, cursor, { forward, till, count });
  }
}
