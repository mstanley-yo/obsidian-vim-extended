export type JumpDirection = "next" | "previous";

/** Start offset of a match, from the match's index. */
function startOf(match: RegExpMatchArray): number {
  return match.index ?? 0;
}

export function isWithinMatch(match: RegExpMatchArray, index: number): boolean {
  const start = startOf(match);
  return start <= index && index < start + match[0].length;
}

/**
 * Offset of the `repeat`-th match of `regex` from `cursorIdx` in `direction`, wrapping at the document ends.
 * Returns null when nothing matches. Matches under the cursor come last in both directions, as in Vim.
 */
export function findJumpIndex(
  text: string,
  cursorIdx: number,
  repeat: number,
  regex: RegExp,
  direction: JumpDirection,
  filter: (match: RegExpMatchArray) => boolean = () => true,
): number | null {
  const flags = regex.flags.includes("g") ? regex.flags : `${regex.flags}g`;
  const all = [...text.matchAll(new RegExp(regex.source, flags))].filter(filter);
  const previous = all.filter((m) => startOf(m) < cursorIdx && !isWithinMatch(m, cursorIdx));
  const current = all.filter((m) => isWithinMatch(m, cursorIdx));
  const next = all.filter((m) => startOf(m) > cursorIdx);

  const ordered =
    direction === "next"
      ? [...next, ...previous, ...current]
      : [...[...previous].reverse(), ...[...next].reverse(), ...[...current].reverse()];
  if (ordered.length === 0) return null;
  const position = (repeat % ordered.length) || ordered.length;
  return startOf(ordered[position - 1]!);
}
