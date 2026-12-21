# Page-wide f/F/t/T and ; ,

Status: implemented 2026-11-04 on develop and merged to main; not released.

## Problem

In Vim, and in Obsidian's vim mode, `f`/`F`/`t`/`T` only search the cursor line. The user wants the nvim
experience they know from flash.nvim, where a character search reaches any matching character on screen,
not only on the current line. The user asked for `f` itself to be page-wide, not a new key.

Facts from the code and engine that shape the design:

- The vendored engine defines `f<character>`, `F<character>`, `;` and `,` as motions that call
  `moveToCharacter`, which is bounded to the line (`node_modules/@replit/codemirror-vim/dist/index.js:153-158`,
  `2342-2346`, `2512-2519`, `4232`).
- `Vim.mapCommand` puts a mapping at the front of the default keymap, so a user mapping for `f<character>`
  takes priority over the built-in one (`dist/index.js:5574`, `6322`). `Vim.defineMotion` registers a motion
  by name (`dist/index.js:2530`). A custom motion receives `motionArgs.selectedCharacter` and `repeat`, the
  same fields the built-in `f` uses (`dist/index.js:1865-1868`, `2334`).
- Because the replacement is a motion, the operators (`d`, `c`, `y`, and visual mode) use it automatically.
  No separate operator code is needed.
- The engine records the last search in `vimGlobalState.lastCharacterSearch`
  (`dist/index.js:3946-3948`). The existing find highlight and `CharSearchCommand` read that state, so the
  replacement motion must write it too, or `;`/`,` and the find highlight would disagree with the new `f`.
- `VimBridge` already keeps the editor for each adapter (`src/core/vim_bridge.ts:68-83`) and has a
  capture-phase keydown hook on every editor (`:127`). Visible ranges come from the `EditorView`.

## Requirement

1. `f<c>` moves to the next occurrence of `c` on screen (visible ranges of the editor), not only on the cursor
   line. `F<c>` moves to the previous one. `t<c>`/`T<c>` stop one character before/after it.
2. `;` and `,` repeat the last search in the same page-wide way; `,` reverses direction.
3. Counts work: `3fc` is the third occurrence on screen in the direction of the motion.
4. Operators and visual mode work through the same motion: `dfc`, `ct c`, `vfc`, `d;`.
5. Nothing changes for a character search whose target is off screen: it fails, and the cursor stays put, as
   Vim does when a search fails.
6. The find highlight (`docs/find-highlight-after-search.md`) keeps working; its marks follow the new search
   (Decision 7).
7. Turning the feature off restores Vim's line-bound motions without a reload.

## Design

### Who owns what

| Layer | Owns | Does not know |
|-------|------|---------------|
| `core/vim_bridge.ts` (edit) | Registering the replacement motions with the engine; translating Vim's `motionArgs` into a typed request; writing the last search to `lastCharacterSearch`; mapping the returned offset to a Vim position | what "page" means, occurrences, scope |
| `features/page_char_search/` pure classes | Which occurrences are candidates; which one a request selects | Vim, DOM, CodeMirror |
| `features/page_char_search/page_char_search_feature.ts` | Wiring: the resolver the bridge calls, using the editor's visible ranges | Vim internals |

`PageCharSearchFeature` implements `Feature`. It only passes a resolver to the bridge; it does not touch
`window.CodeMirrorAdapter` or the Vim adapter.

### Bridge contract

```ts
export interface CharSearchRequest {
  view: EditorView;
  /** Document offset of the Vim cursor (head). */
  cursor: number;
  char: string;
  forward: boolean;
  /** t/T: stop one character before (forward) or after (backward) the match. */
  till: boolean;
  /** 1 for a plain search, n for "n" before the key. */
  count: number;
}

/** Returns the target offset, or null when there is none (the cursor does not move). */
export type CharSearchResolver = (req: CharSearchRequest) => number | null;

// VimBridge
registerCharSearch(resolver: CharSearchResolver): Unsubscribe;
```

`registerCharSearch` installs, once, these mappings in the engine:

- `f<character>`, `F<character>`, `t<character>`, `T<character>` -> the custom motion `pageCharSearch` with
  `{ forward, till }` taken from the key.
- `;` and `,` -> the same motion with `repeat: true`. The bridge fills `char`, `forward` and `till` from the
  engine's `lastCharacterSearch` (the engine's own repeat semantics), so the resolver does not know about keys.

The motion does: build the request (the editor comes from the adapter-to-view map), call the resolver, write
`lastCharacterSearch` for a real search (`{ increment: till ? 1 : 0, forward, selectedCharacter: char }`), and
return the position of the offset, or the current head when the resolver returns null.

The mappings are never removed. The engine only unmaps through its ex-command dispatcher, and Obsidian's access
to that is not verified, so turning the feature off replaces the resolver with a line-only one (Decision 5).

### Pure classes

- `CharOccurrenceFinder` (pure): `find(segments: Array<{ from: number; text: string }>, char): number[]`
  returns the absolute offsets of every occurrence of `char`, in ascending order, whole code points only
  (a surrogate pair is one character), whitespace included (same rule as the find highlight). ASCII letters match in either case since docs/case-insensitive-char-search.md; this line was case-sensitive before.
  The feature gives it one segment per visible range (`doc.sliceString(range.from, range.to)` with
  `range.from` as the base), so segments never overlap.
- `CharSearchTarget` (pure): `select(offsets, cursor, { forward, till, count }): number | null`
  - Forward: candidates are offsets `> cursor`, nearest first. With `till`, the target is `offset - 1`, and only
    offsets whose target is still `> cursor` qualify, so an adjacent occurrence is skipped (Decision 4).
  - Backward: candidates are offsets `< cursor`, nearest first. With `till`, the target is `offset + 1`, and
    only targets `< cursor` qualify.
  - Returns the `count`-th candidate's target, or `null` if there are fewer candidates.

Both are plain functions of numbers and strings, so they are unit-tested without an editor.

### Feature wiring

```ts
class PageCharSearchFeature implements Feature {
  readonly id = "pageCharSearch" as const;
  extensions(): Extension[] { return []; }          // no CodeMirror state of its own
  enable(bridge: VimBridge): void;                  // registerCharSearch(req => resolve(req))
  disable(): void;                                  // registers the line-only resolver instead
}
```

`resolve(req)`: segments from `req.view.visibleRanges`, `CharOccurrenceFinder.find`, `CharSearchTarget.select`.
Visible ranges are the rendered ranges, so `f` only reaches what is on screen. The feature has no state.

`disable()` registers `resolveLineOnly(req)` instead: the same two classes, with the segment limited to the
cursor line. That is Vim's default behaviour, so turning the feature off restores line-bound `f`/`t`/`;`
without a reload (`CharSearchTarget` is the same code path; only the segment changes).

### Find highlight

The find highlight marks what a search can reach: every occurrence in the visible ranges (Decision 7). It is
driven by the same `lastCharacterSearch` as now, so `CharSearchCommand` needs no change: the completed key
sequence is still a char search. `FindTargetFinder` (line-only) is replaced by `CharOccurrenceFinder` over the
visible ranges, so the two features share one occurrence rule.

### State, idempotency, failure

- The feature is stateless. The bridge holds the resolver reference; `enable` replaces it (idempotent), and
  `disable` removes it.
- If the engine lacks `defineMotion`/`mapCommand` (Obsidian changed), `registerCharSearch` logs one warning and
  the feature is inert, the same rule as the bridge's other warnings.
- A count larger than the candidates returns null, so the cursor does not move; the operator (if any) is
  cancelled by the engine, as Vim does for a failed search.
- Offsets come from the visible text of one editor at the moment of the keypress, so there is no stale state.

## Files

One class per file, named after the class:

```
src/core/vim_bridge.ts                                       edit   registerCharSearch; motion install; lastCharacterSearch write
src/core/vim_types.ts                                        edit   defineMotion/mapCommand/defineAction typings; motion args
src/core/char_search_request.ts                              new    CharSearchRequest, CharSearchResolver (types only; used by bridge and feature)
src/features/page_char_search/char_occurrence_finder.ts      new    CharOccurrenceFinder (pure)
src/features/page_char_search/char_search_target.ts          new    CharSearchTarget (pure)
src/features/page_char_search/page_char_search_feature.ts    new    PageCharSearchFeature
src/features/find_highlight/find_target_finder.ts            replace  superseded by CharOccurrenceFinder over the visible ranges (Decision 7)
src/features/find_highlight/find_highlight_extension.ts      edit   build marks from visible ranges, not the cursor line
src/settings/vim_extended_settings.ts                        edit   pageCharSearch default
src/settings/vim_extended_setting_tab.ts                     edit   toggle row
src/core/feature.ts                                          edit   FeatureId union
src/main.ts                                                  edit   add feature to list
tests/char_occurrence_finder.test.ts                         new
tests/char_search_target.test.ts                             new
tests/page_char_search_integration.test.ts                   new    real engine + EditorView: f/F/t/T/;/, with counts, operators, visual
README.md, docs/obsidian-vim-extended.md                     edit   describe the feature; checklist item
```

`CharSearchRequest` and `CharSearchResolver` go in one file because they are the contract between two modules
and nothing else (type-only, no logic); they are not a dataclass used in one place.

## Tests

- **`CharOccurrenceFinder`**: several segments with gaps; surrogate pairs; whitespace; empty segments; no
  matches; ascending order; case sensitivity.
- **`CharSearchTarget`**: forward/backward nearest-first; counts (`3`, beyond the candidates -> null); `till`
  targets `offset -/+ 1`; adjacent occurrence skipped by `till`; cursor cell excluded; cursor at document
  edges; empty candidate list.
- **Integration (real Vim engine in jsdom, as `vim_char_search_integration.test.ts` does)**: `f<c>` reaches a
  match on a different line that is in the visible range; does not reach one outside the range (cursor
  stays); `F`, `t`, `T`; `3f<c>`; `;` and `,` cross lines and keep the same character; `d f <c>` deletes
  across lines; visual `vf<c>` extends the selection; `lastCharacterSearch` is written so `CharSearchCommand`
  consumers still see the char; with the feature disabled, `f` stays on the line.
  - Visible ranges in jsdom: the test sets the viewport through a short document or a stubbed
    `visibleRanges`; the test states which.
- **Spike (first implementation step, result recorded in this doc):** in Obsidian 1.14.4, confirm (a) the
  motion table and `mapCommand` are exposed on `window.CodeMirrorAdapter.Vim`, (b) a user mapping for
  `f<character>` overrides the built-in one, (c) the adapter exposes the `EditorView` (`cm6`) or the bridge's
  adapter-to-view map is enough, (d) `visibleRanges` in a real note matches what is on screen with the reading
  view closed.
- **Manual in the vault (README checklist):** `f<c>` jumps to a match on another line on screen; `;`/`,`
  cross lines; `3f<c>`; `d f <c>` across lines; `vf<c>`; a match off screen does nothing; disabling the feature
  restores line-bound `f`. Done by the user (Obsidian is not driven here).
- `npm test`, `npm run lint`, `npm run build` (includes `tsc --noEmit`) clean.

## Rollout

- Merge to `main` is not a deploy. Deploy is `npm run deploy`, then reload Obsidian.
- No data migration. The new settings key takes its default (see Decisions).
- Rollback: toggle the feature off in settings (line-bound `f` again). No file state to undo.

## Decisions

| # | Question | Decision | Why |
|---|----------|----------|-----|
| 1 | Separate key or page-wide `f`? | Page-wide `f/F/t/T`, `;`, `,` (the user's request) | Matches the request. Keeping `f` line-bound would need a second key that is not in the request |
| 2 | Scope of the search | Visible ranges of the editor, not the whole document | Off-screen targets would scroll the view on every search |
| 3 | Operators and visual mode | Work automatically: the replacement is a Vim motion | Costs nothing extra, and it is what the engine does with its own `f`. Earlier "no operators" answer was for the dropped label design |
| 4 | `t` next to a match | `t`/`T` skip an adjacent occurrence on the first press too | Makes `;` after `t` behave the same as the first press. Vim's default cpo also skips it on `;` but not on the first `t`, so this is a small, deliberate difference |
| 5 | Feature off | The feature registers a line-only resolver; the mappings stay | Turning the feature off restores line-bound Vim without a reload. Removing the mappings needs an unverified ex-command path |
| 6 | Where the motion lives | Registered by the bridge, which is the only module that knows the engine | Keeps Vim internals in one module, as the design principles require |
| 7 | What the find highlight marks | Every occurrence in the visible ranges, the same set the search reaches | The user chose this; one occurrence rule shared with the search |
| 8 | Operators with page-wide motions | Span lines, as any motion does (`d f c` deletes across lines) | The user chose this; no special case in the bridge |

## Open questions

None.

## Implementation notes (deviations)

Status: implemented 2026-11-04 on develop; not merged, not deployed.

- **Engine check:** the vendored engine (`@replit/codemirror-vim` 6.2.1) accepts a user mapping that overrides
  `f<character>` (`mapCommand` unshifts into the default keymap, `dist/index.js:5574`, `6322`). Obsidian 1.14.4 is
  not checked here; `defineMotion`/`mapCommand` are optional and the feature logs one warning and stays line-bound
  if they are missing.
- **Where the pure classes live:** `CharOccurrenceFinder`, `CharSearchTarget` and the line-only fallback
  `LineCharSearch` are in `src/core/`, not `src/features/`. The bridge needs the line-only fallback when the
  feature is off or the plugin unloads, so the core cannot depend on a feature.
- **Fallback:** the bridge owns the default resolver (`LineCharSearch`). `disable()` and `stop()` restore it, so
  no mapping is removed. This replaces the "call the built-in motion" idea in the draft.
- **Motion file:** `VimCharSearchMotions` (`src/core/vim_char_search_motions.ts`) installs the single motion and
  its six mappings. The bridge owns the adapter-to-view map it needs.
- **Find highlight:** `FindTargetFinder` is removed. The marks are a `ViewPlugin` that rebuilds over
  `view.visibleRanges` on doc, viewport and search changes, so they follow scrolling. The `StateField` keeps only
  the search, the cursor line, and the rule that clears the marks when the selection leaves the line.
- **Tests:** `tests/find_target_finder.test.ts` is removed; `char_occurrence_finder`, `char_search_target`,
  `char_search_motions_integration` (real engine, jsdom) and a rewritten `find_highlight_extension` (rendered DOM)
  replace them. 79 tests pass.
- **Not verified in Obsidian:** whether Obsidian's visible ranges and the adapter's `posFromIndex` match the
  engine's behaviour in a real note; the README checklist covers this.
