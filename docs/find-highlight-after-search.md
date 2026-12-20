# Find highlight: mark the searched character after f/F/t/T (not before)

Status: implemented 2026-10-21 on develop and merged to main; not released.

> Scope superseded by [page-wide-char-search.md](page-wide-char-search.md): the marks now cover every occurrence on screen (the visible ranges), not only the cursor line.

Supersedes the "find highlight" behaviour in [obsidian-vim-extended.md](obsidian-vim-extended.md)
(Decisions 1 and 2 there, and the `onPendingCharMotion` part of the bridge).

## Problem

The first version marks, as soon as `f/F/t/T` is pressed, the first occurrence of every distinct
character on the line (`FindTargetFinder`, `pendingCharMotion`). The user wants the opposite timing and
meaning: nothing while the motion is pending; once the target character is typed (`fo`), mark **every
`o` on the line**, so it is visible where `;` / `,` will jump next. The earlier inference from
flash.nvim was wrong for what the user actually wants.

## Requirement

1. Pressing `f/F/t/T` alone shows nothing.
2. After a completed char search (`fo`, `Fo`, `to`, `To`, with counts and operators such as `2fo`, `dfo`, `vfo`),
   mark in pink every occurrence of that character on the cursor line, in both directions, except the cell
   under the cursor (the block cursor already shows it).
3. `;` and `,` keep the marks (the searched character is unchanged) and refresh them for the new cursor.
4. Marks disappear after any completed command that is not a char search (`w`, `j`, `x`, `i`, ...), and always when the document changes or the cursor leaves the line.
5. `t/T` mark the searched character itself (as before), including an adjacent one that `;` will skip.
6. Whitespace is a valid searched character (`f<space>`): it is marked like any other.

## Design

### Where the information comes from

Verified in Obsidian 1.14.4 (`lib/codemirror/vim.js:3756-3758`, `getVimGlobalState_` at the same file):
every completed `f/F/t/T` (also inside an operator) stores `{increment, forward, selectedCharacter}` in
`Vim.getVimGlobalState_().lastCharacterSearch`; `;` and `,` read it without changing it. That is the
authoritative "searched character", so the plugin never re-derives it from keystrokes (works for vimrc
mappings and counts too). The state is global across editors; the bridge only reports it for the editor
whose command just completed.

What the state cannot tell is *whether the command that just completed was a char search* (it also holds
the last search long after). That is decided from the completed key sequence the bridge already collects
(`keys` between two `vim-command-done`): a pure `CharSearchCommand.isCharSearch(keys)` accepts
`[register] [count] [operator] [count] (f|F|t|T)<char>` and the same prefix followed by `;` or `,`.

### Layers

```
FindHighlightFeature  --subscribes-->  VimBridge.onCharSearch({view, char|null, cursor})
        |                                      |
        v                                      v
 setCharSearch effect                  CharSearchCommand (pure) + global-state read
        |
 findHighlightExtension (StateField<DecorationSet>)  <--  FindTargetFinder (pure)
```

- **VimBridge** (core, the only module that knows Vim internals): replaces `onPendingCharMotion` with
  `onCharSearch(listener)`. After each completed command (existing microtask `flush`), emits
  `{view, char, cursor}`: `char` = `selectedCharacter` when the completed keys are a char search, else `null`
  (clear). `cursor` = `indexFromPos(getCursor("head"))`. Deduplicated per editor (no repeat `null`s).
  Skipped in insert mode. If `getVimGlobalState_` is missing: one `console.warn`, feature inert.
- **CharSearchCommand** (`core/char_search_command.ts`, pure): the key-sequence predicate above.
- **FindTargetFinder** (pure): `find(lineText, cursorCol, char): TextRange[]` returns all occurrences of
  `char` on the line except the one at `cursorCol`. Whole-code-point matching (a searched emoji is two UTF-16
  units). Case: superseded by docs/case-insensitive-char-search.md (ASCII letters match in either case).
- **findHighlightExtension**: effect `setCharSearch: {char, cursor} | null`; builds the decorations for
  the cursor line from the post-edit document. Field clears on `docChanged`, and on a selection change
  whose head is on another line than the one it was built for (mouse click). Selection changes that stay on
  the line keep the marks (the next flush re-dispatches anyway).
- **FindHighlightFeature**: subscribes and dispatches the effect. Unchanged shape.
- Removed (now dead): `core/char_motion.ts`, `core/pending_char_motion.ts`, the pending-state code in the
  bridge, the pending effect/`PendingFind` type and their tests.
- Styling: `.vim-ext-find-target` (pink). While marks are showing the extension adds the class
  `vim-ext-find-active` to the editor (via `EditorView.editorAttributes`, derived from the same field, so
  it follows the marks' lifetime exactly) and `styles.css` sets `animation: none !important` on
  `.cm-cursorLayer` so the cursor stops blinking (Obsidian's Vim cursor layer is a `cm-cursorLayer`
  animated by `cm-blink`). Always on with the feature; no separate setting.

### State, failure

Stateless apart from per-editor decorations and the bridge's last emitted value. Nothing is cached across
editors. A stale mark can only survive until the next completed command, doc change, or line change.

## Files

```
src/core/char_search_command.ts          new   CharSearchCommand
src/core/vim_bridge.ts                   edit  onCharSearch replaces onPendingCharMotion; reads global state
src/core/vim_types.ts                    edit  getVimGlobalState_ typing
src/core/char_motion.ts                  del
src/core/pending_char_motion.ts          del
src/features/find_highlight/find_target_finder.ts           edit  find(line, cursor, char)
src/features/find_highlight/find_highlight_extension.ts     edit  setCharSearch effect, line-leave clearing
src/features/find_highlight/find_highlight_feature.ts       edit  new subscription
tests/char_search_command.test.ts        new
tests/find_target_finder.test.ts         rewrite
tests/find_highlight_extension.test.ts   rewrite
tests/vim_pending_integration.test.ts    rename vim_char_search_integration.test.ts, rewrite
tests/pending_char_motion.test.ts        del
README.md, docs/obsidian-vim-extended.md edit  describe the new behaviour; mark superseded decisions
```

## Tests

- `CharSearchCommand`: `fo`, `Fo`, `to`, `To`, `2fo`, `dfo`, `d2fo`, `"ayfo`, `;`, `,`, `d;`, `3;` are char
  searches; `ff`, `f<Space>`; not: `rf` (replace with f), `"fy`, `w`, `dd`, `fo` cancelled (`f<Esc>`), `ciw`.
- `FindTargetFinder`: all occurrences both sides, cursor cell excluded, none when only the cursor cell
  matches, emoji/surrogate char, case sensitivity, space as char, empty line.
- Extension (EditorState only): marks all `o` on the cursor line only, excluding the cursor; clears on
  null effect, doc change, selection to another line; keeps on a selection change within the line.
- Integration with the real Vim engine (`@replit/codemirror-vim` in jsdom, as before): after `f`, `o` the
  global `lastCharacterSearch.selectedCharacter` is `"o"`; `;` and `,` leave it; `f` alone leaves the previous
  value (hence the key-sequence predicate); `dfo` sets it.
- `npm test`, `tsc --noEmit`, `eslint`, `npm run build` clean. Not live-verifiable in Obsidian here; the
  README checklist is updated.

## Rollout

Merge is not a deploy. After implementing on `develop`: `npm run deploy` (copies into
`<vault>/.obsidian/plugins/vim-extended`) and reload Obsidian. No data/settings migration (the feature toggle
and key are unchanged).

## Decisions

| # | Question | Decision | Why |
|---|----------|----------|-----|
| 1 | When do marks go away? | After any completed command that is not a char search | Marks are only useful while `; ,` are in play; nothing lingers |

## Open questions

None.
