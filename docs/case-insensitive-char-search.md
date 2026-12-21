# Case-insensitive f/F/t/T

Status: implemented 2026-11-04 on develop and merged to main; not released.

## Problem

`fk` only reaches a lowercase `k`; a capital `K` on screen is skipped, and the find highlight marks only the
lowercase letter. The user wants both cases treated as the same character, so `fk` reaches `K` and `k`.

Facts from the code and docs:

- `CharOccurrenceFinder.find` uses `indexOf`, which is case-sensitive (`src/core/char_occurrence_finder.ts:14`).
  The find highlight and the page-wide search both use this one finder, so they agree today and will keep
  agreeing after the change.
- `docs/page-wide-char-search.md` and `docs/find-highlight-after-search.md` both record "case-sensitive" as a
  decision. This design replaces that decision.
- Real Vim keeps `f`/`t` case-sensitive whatever `ignorecase` is set to, and the vendored engine has no case
  handling for them (`node_modules/@replit/codemirror-vim/dist/index.js`, no `ignorecase` match). So this is a
  deliberate departure from Vim, not a missing feature in the engine. The doc records it so it is not mistaken
  for a bug fix.

## Requirement

1. `f<c>`, `F<c>`, `t<c>`, `T<c>` match `c` in either case when `c` is an ASCII letter: `fk`, `fK` reach `K`
   and `k`. Every other character (accented letters, `ß`, digits, punctuation, space) matches only itself.
2. The find highlight marks both cases, so the marks show every place `f`, `;` and `,` can reach.
3. `;` and `,` use the same rule as the search that set them.
4. Non-letters (digits, punctuation, space) are unaffected.
5. Everything else stays as now: whole code points, the cursor cell is still excluded, counts, `t` skipping
   an adjacent match, and the on-screen scope.

## Design

### Where the rule lives

The rule is "do these two characters match" and it belongs in one place: a pure class `CharMatcher` that builds
the matching predicate for a searched character. `CharOccurrenceFinder` asks it; nothing else compares characters.
That keeps the find highlight and the page-wide search on one rule.

```ts
class CharMatcher {
  /** Returns a function that tells whether a code point matches the searched character. */
  forChar(char: string): (candidate: string) => boolean;
}
```

Matching folds ASCII letters only: `a`-`z` and `A`-`Z` are the same character, every other code point is
compared exactly. So `é` does not match `É`, and `ß` does not match `ẞ`. Folding only ASCII keeps the rule a
single line of code with no locale or Unicode tables, and it is what the user asked for. A non-ASCII letter
can be added later as a second rule without changing the callers.

### Finder

`CharOccurrenceFinder.find(segments, char)` changes from `indexOf` to a scan over code points using the
predicate from `CharMatcher`. Offsets stay UTF-16 offsets, whole code points, ascending. The signature does not
change, so callers (`LineCharSearch`, `PageCharSearch`, the find highlight) do not change.

### Motion and repeats

`;` and `,` read `lastCharacterSearch.selectedCharacter` (the typed character) and go through the same finder,
so they follow the same rule with no extra state. The stored character stays the typed one (`k`), which keeps
the engine's last-search state unchanged.

### State, idempotency, failure

- Stateless: the matcher is built per search from the typed character.
- Failure mode: none new. A character with no case (digit, space) matches only itself.

## Files

One class per file:

```
src/core/char_matcher.ts                  new   CharMatcher
src/core/char_occurrence_finder.ts        edit  scan with CharMatcher instead of indexOf
tests/char_matcher.test.ts                new
tests/char_occurrence_finder.test.ts      edit  case cases
tests/char_search_motions_integration.test.ts  edit  fk reaches K, ;/, repeat with mixed case
tests/find_highlight_extension.test.ts    edit  marks both cases
docs/page-wide-char-search.md             edit  replace the case-sensitive decision (note)
docs/find-highlight-after-search.md       edit  same note
README.md                                 edit  feature line and checklist item
```

## Tests

- `CharMatcher`: `k` matches `k` and `K`; `K` matches both; digits and space match only themselves; `é` does not
  match `É`; `ß` does not match `ẞ` or `SS`; a surrogate-pair emoji matches only itself.
- `CharOccurrenceFinder`: mixed-case occurrences on several segments, ascending, UTF-16 offsets; unchanged
  behaviour for non-letters.
- Integration (real engine, jsdom): `fk` reaches `K` on another line; `;` and `,` keep reaching both cases;
  `3fk` counts both cases; `tk` stops before `K`; the cursor cell is still excluded.
- Find highlight: `k` marks `K` and `k`.
- `npm test`, `npm run lint`, `npm run build` clean.

## Rollout

- Merge to `main` is not a deploy. Deploy is `npm run deploy`, then reload Obsidian.
- No data or settings change.
- Rollback: revert the commit; behaviour returns to case-sensitive.

## Decisions

| # | Question | Decision | Why |
|---|----------|----------|-----|
| 1 | One rule for the finder, the highlight and the repeats | One `CharMatcher` used by `CharOccurrenceFinder` | The highlight and the search must agree; one place to change the rule |
| 2 | Matching method | ASCII letters fold together; every other code point is exact | User chose ASCII only; no Unicode tables; keeps one character for one character |
| 3 | Typed character stored in the engine | Unchanged (the typed case) | `;`/`,` and the find highlight read it; no new state |
| 4 | Always both cases, or smartcase? | Always: `fk` and `fK` both reach `K` and `k` | User chose it; one rule with no case to remember |
| 5 | Which letters fold? | ASCII letters only (`a`-`z`, `A`-`Z`) | User chose it; accented capitals stay separate |
| 6 | Vim's behaviour | Deliberate departure: real Vim keeps `f` case-sensitive | Requested behaviour; recorded so it is not mistaken for a bug |

## Open questions

None.
