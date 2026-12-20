# f/F land on the backtick in front of the target (Obsidian only)

Status: implemented 2026-11-04 on develop and merged to main; not released. Deployed to a vault for a manual check only.

## Diagnostic result (Obsidian 1.15, run by the user)

Twenty-odd `f` presses logged `target` and the head after the motion. Every line matched except one: `target: 41`
(the `a` after an inline-code backtick at 40) gave `head after motion 40`, which is the backtick. So the engine
and the document disagree on the cursor position, the third row of the table above: the adapter's
`posFromIndex` / `indexFromPos` are off near hidden markup. Fix: row 2 (see Implementation notes below).

## Problem

In an Obsidian note, `f<c>` / `F<c>` where the target `c` directly follows an inline-code backtick lands the
cursor on the backtick, not on `c`. The user's report, after checking: `t`/`T` also land on the backtick, and
that is correct (`t` stops one character before the match, which is the backtick). The unexpected case is
`f`/`F`.

What is verified and what is not:

- **jsdom, real Vim engine, backticks hidden with `Decoration.replace` and `EditorView.atomicRanges`:** `f x` in
  `a \`x\` b` lands on offset 3, the `x`. The same run puts `t x` on offset 2, the backtick (intended). So jsdom
  does **not** reproduce the `f` bug. The cause is specific to Obsidian's rendering or its Vim adapter.
- **Obsidian 1.15.0 bundle** (`~/Library/Application Support/Obsidian/obsidian-1.15.0.asar`): uses
  `EditorView.atomicRanges` in several places; one is limited to image embeds. Whether live preview registers
  atomic ranges for inline-code delimiters is not verified.
- **Not verified:** whether the engine's cursor (`view.state.selection.main.head`) is on the backtick after `f`,
  or whether the cursor is on `c` and only the drawn caret or Obsidian's markup reveal is off. The two need
  different fixes, so the design starts with a diagnostic.

## Requirement

1. `f` and `F` land the cursor on the target character, also when a hidden backtick sits next to it.
2. `t` and `T` keep their current behaviour (stop one character before the match, even if that is a hidden
   backtick). They are not changed.
3. Plain text and all existing tests keep passing unchanged.

## Design

### Step 1: diagnostic (temporary, not committed)

Log, for every `f`/`F` in Obsidian's developer console (Cmd+Option+I), the values that the motion sees and returns:

- `cursor` (offset from `indexFromPos(head)`), `target` (offset the resolver chose), `char`, `forward`;
- the position the motion returns (`posFromIndex(target)`), and `view.state.selection.main.head` after the
  dispatch in the next tick;
- the character at `target` and the character at `target - 1` in `view.state.doc`.

Reading the result decides the fix:

| Diagnostic result | Meaning | Fix location |
|-------------------|---------|--------------|
| `target` is the `c` offset, head after the motion is the `c` offset, but the caret is drawn on the backtick | Engine and state are right; the drawing or Obsidian's reveal of hidden markup moves the caret | Obsidian-side: set the selection's `assoc` or the cursor-width/atomic handling; needs a design after the log |
| `target` is the `c` offset, but the head after the motion is `target - 1` | The engine or the adapter converts the position wrongly (`posFromIndex` / `indexFromPos` across hidden text) | `VimCharSearchMotions`: return a position computed from the document, not from the adapter |
| `target` is `c - 1` | The resolver is wrong: `f` is treating the backtick as the occurrence | `CharOccurrenceFinder` / `PageCharSearch`: the candidate offset is off by one for this input |

The diagnostic is removed before the fix is committed.

### Step 2: fix (after the diagnostic)

Only the row that the diagnostic matches gets a fix. The design for each row is kept short here; it is written
once the log is read, because a fix written now would be a guess.

- Row 1 (drawing): not a Vim-state bug. The fix is a separate, Obsidian-specific adjustment and needs its own
  design doc.
- Row 2 (position mapping): fix in `VimCharSearchMotions.move`. The returned position is built from
  `view.state.doc.lineAt(target)` (line and column computed on the document), not from `cm.posFromIndex`.
- Row 3 (resolver): fix in `CharOccurrenceFinder`/`PageCharSearch`, with a red test first.

### Reproduction test

Whichever row the diagnostic points to, the failing test is written first, in the jsdom integration suite
(`tests/char_search_motions_integration.test.ts`). If row 1 holds, jsdom cannot reproduce it; the test then only
guards the state (`head === target`), and the Obsidian check stays manual.

## Files

Depends on the diagnostic result. Expected for row 2:

```
src/core/vim_char_search_motions.ts           edit  position from the document
tests/char_search_motions_integration.test.ts edit  f lands on the target after a hidden backtick
```

## Tests

- Red first (row 2 or 3): an integration test that fails before the fix.
- `npm test`, `npm run lint`, `npm run build` clean.
- Manual (Obsidian, user): `f` and `F` onto a character after an inline-code backtick land on the character;
  `t`/`T` unchanged; the diagnostic lines are gone after the fix.

## Rollout

- Merge to `main` is not a deploy. Deploy is `npm run deploy`, then reload Obsidian.
- No data or settings change.

## Decisions

| # | Question | Decision | Why |
|---|----------|----------|-----|
| 1 | Does `t`/`T` change? | No. Landing on the backtick is the intended `t` behaviour | User: `t`/`T` work correctly |
| 2 | Skip hidden characters? | No. Keep landing on them where the motion says so | User chose today's behaviour; a skip rule would hide the target from `t` |
| 3 | Which key shows the bug? | `f`/`F` (plus `t`/`T` that are correct) | User answer, Open question 1 |
| 4 | Run the diagnostic in Obsidian? | Yes: temporary `console.debug` in the motion, not committed; deployed to the vault for one reproduction | User chose it; three causes need three fixes and jsdom cannot tell them apart |

## Implementation notes

- `DocumentPosition` (`src/core/document_position.ts`) converts offsets and Vim positions with the document itself.
  `VimCharSearchMotions` uses it for the cursor it reads and the position it returns; `VimBridge` uses it for the
  cursor on each char search event (find highlight).
- The jsdom integration tests cannot reproduce the mismatch (the adapter is correct there), so
  `tests/document_position.test.ts` uses a stub adapter whose conversions are wrong and checks that the motion
  still returns the document's position. That guards the mechanism, not the Obsidian symptom; the manual check does
  the rest.
- The temporary diagnostic logging was reverted before the commit.
- **Caret correction (the fix that worked in Obsidian):** the diagnostic showed `f` ending one character back on
  the backtick while the motion returned the right offset (`target: 41, head after motion: 40`). The engine's
  position was not the cause; Obsidian moved the caret after the engine set it. The motion now sets the target
  again once the engine has finished (`VimCharSearchMotions.settle`), but only for a plain normal-mode motion:
  not when an operator is pending (`d`, `c`, `y` would otherwise land on the wrong offset after the text
  changed) and not in visual mode (where the selection's anchor must be kept). The regression test simulates the
  caret being moved back once and checks both the plain motion and the operator case.
- The exact Obsidian mechanism that moves the caret is not identified; `settle` works around it. If Obsidian
  changes, or a plugin changes this behaviour, `settle` may become unnecessary.

## Open questions

None.
