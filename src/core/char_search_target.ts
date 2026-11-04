export interface CharSearchSpec {
  forward: boolean;
  /** t/T: the target sits one character before (forward) or after (backward) the match. */
  till: boolean;
  count: number;
}

/**
 * Picks the destination of a char search from the occurrences it can reach. Pure.
 * A till target that would not move the cursor (an adjacent match) is skipped, so the first press
 * and ";" behave the same.
 */
export class CharSearchTarget {
  /** `offsets` must be ascending. Returns the count-th target in the search direction, or null. */
  select(offsets: readonly number[], cursor: number, spec: CharSearchSpec): number | null {
    const step = spec.till ? (spec.forward ? -1 : 1) : 0;
    const targets = spec.forward
      ? offsets.map((o) => o + step).filter((t) => t > cursor)
      : offsets.map((o) => o + step).filter((t) => t < cursor).reverse();
    return targets[spec.count - 1] ?? null;
  }
}
