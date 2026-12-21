# Fence selection: visual g` wraps lines in ``` or inline

Status: implemented 2026-11-04 on develop and merged to main; not released.

> Superseded in layout by [visual-surround.md](visual-surround.md): the fence is now the `g`` entry of the surround table. The g` behaviour described here is unchanged.

## Problem

The user selects text in visual mode and presses `g`` to wrap it. Today this is a vimrc mapping in
`<vault>/.obsidian.vimrc` (line 20):

```
vnoremap g` <Esc>`>a`<Esc>`<i`<Esc>
```

It wraps the selection inline with single backticks. The user wants a multi-line selection to get a ```
fence line above the first selected line and below the last selected line, while a single-line selection keeps
the inline wrap. A vimrc cannot branch on the selection, so the plugin has to own the key.

Facts from the code and the engine:

- The vimrc plugin (`obsidian-vimrc-support`, v0.10.2) supports noremap-style mappings, `exmap` and `obcommand`.
  It has no `jsmap` and no conditionals (`obsidian-vimrc-support/main.js`: `exmap` and `obcommand` only).
- A linewise fence built from Vim marks (`<Esc>'>o```<Esc>'<O```<Esc>`) put the fences in the wrong lines in
  the vendored `@replit/codemirror-vim` engine, in both orders (probe, not committed). Marks are the wrong source
  of truth for this; the document is.
- Obsidian's bundle has no `g`` binding (searched `obsidian-1.15.0.asar` for the keymap form), and the vendored
  engine has no default `g``. The key is free in both.
- The engine exports `Vim.defineAction`, `Vim.mapCommand` and `Vim.exitVisualMode`
  (`node_modules/@replit/codemirror-vim/dist/index.js:1017-1024`, `3324`). Mappings accept `context: 'visual'`
  (`:105`, `:193`). An action is called as `actions[name](cm, actionArgs, vim)` (`:1630`), with visual mode still
  on, so the action has to leave it.
- The page-wide char search already registers a motion and mappings through the bridge
  (`src/core/vim_bridge.ts` `registerCharSearch`, `src/core/vim_char_search_motions.ts`). Obsidian accepts those
  calls (page-wide `f` works in the vault), so the same mechanism is expected to work for actions; this is
  checked by the spike below, not assumed.

## Requirement

1. In visual mode, `g`` (the same key as today) does one of two things, decided by the selection:
   - **Multi-line selection:** insert a fence line ```` ``` ```` above the first selected line and a fence line
     below the last selected line.
   - **Single-line selection:** wrap the selection with single backticks inline, as the vimrc line does today.
2. The fence lines carry the same leading indentation as the first selected line, so a fence inside a list item
   or an indented block stays inside it.
3. The edit is one undo step, and the cursor ends on the first content line (multi-line) or on the opening
   backtick (single-line), as the vimrc line leaves it.
4. Visual mode is left by the action, so the next key is a normal-mode key.
5. The user removes the visual `g`` line from `.obsidian.vimrc`. Until then, which mapping wins is not defined;
   the doc does not rely on it.

## Design

### Where the decision lives

The choice between a fence and an inline wrap is a function of the selection's line span. It is a pure
decision, so it sits in a planner that returns edits, and nothing in it touches the editor or Vim.

```
main.ts                                    (composition)
  -> features/fence_selection/             FenceSelectionFeature: wires the key to the planner
       -> core/vim_bridge.ts               registerVisualAction(keys, handler)
            -> core/vim_visual_action.ts   Vim.defineAction + mapCommand(context: visual) + exitVisualMode
       -> features/fence_selection/*       pure planners (no Vim, no DOM)
```

Features still never touch the Vim engine. The bridge is the only module that registers with the engine, as it
already is for motions.

### Who owns what

| Class | File | Owns | Pure |
|-------|------|------|------|
| `SelectionLines` | `features/fence_selection/selection_lines.ts` | which lines a selection covers: first and last line, with the rule for a selection that ends at column 0 | yes |
| `InlineWrap` | `features/fence_selection/inline_wrap.ts` | the single-backtick wrap edit and its caret | yes |
| `CodeFence` | `features/fence_selection/code_fence.ts` | the fence edit (indentation copied from the first line) and its caret | yes |
| `FenceSelectionFeature` | `features/fence_selection/fence_selection_feature.ts` | picks InlineWrap or CodeFence from SelectionLines, dispatches the change through the view | no (uses view) |
| `VimVisualAction` | `core/vim_visual_action.ts` | registers the action with the engine, reads the selection, exits visual mode, calls the handler | no (engine) |
| `VisualActionRequest` | `core/visual_action.ts` | the type the handler gets: view, selection (anchor/head offsets), linewise flag | type only |

`VimBridge` gets `registerVisualAction(keys: string, handler: VisualActionHandler): Unsubscribe`, which delegates
to `VimVisualAction`. It is the same shape as `registerCharSearch`.

### Selection lines (the rule)

For a selection `[from, to)` in the document:

- The span is taken over **all** selection ranges: `from` is the smallest range start and `to` the largest range end.
  A block selection (Ctrl+V) is several ranges in CodeMirror, one per line; the span still covers its lines.
- `first = lineAt(from)`, `last = lineAt(to)`.
- If `to` is at column 0 and `to > from` and `last` is after `first`, the last line is not selected (a selection
  that stops at the start of the next line does not include that line). Otherwise `last` is selected.
- A linewise visual selection (`V`) is always whole lines: `from` is the start of the first line and `to` the end
  of the last line, so the rule above gives the same answer.
- Multi-line means `first.number !== last.number` after that rule. Single-line means the same line.
- **Linewise (V) always fences, even on one line** (decision 10). The engine reports it through the action's
  engine state (`visualLine`), passed to the planner as `linewise`.

### Edits

`CodeFence` for multi-line, with `indent` = leading whitespace of the first selected line:

- insert `indent + "```\n"` at the start of the first selected line;
- insert `"\n" + indent + "```"` at the end of the last selected line.

Both are in one transaction, so undo is one step. The end-of-document case works because the closing fence is
appended to the last line, not put on a new line after it. Caret: the start of the first content line (after the
opening fence).

`InlineWrap` for single-line: insert `` ` `` at `to` and `` ` `` at `from` (in one transaction, so the second
insert is at the right place). Caret: `from + 0` (the opening backtick), matching the vimrc line's `<i` at the
start.

### Action flow

1. The engine calls the action (visual context, the key `g``).
2. `VimVisualAction` reads the selection from the adapter's document offsets (through the view, not Vim marks),
   then calls `Vim.exitVisualMode(cm)`. The captured offsets are used after this point, so the cursor move done by
   the exit does not matter.
3. The handler (`FenceSelectionFeature`) computes the edit with `SelectionLines` and `InlineWrap` or
   `CodeFence`, and dispatches it with the caret.

Exiting before the edit keeps the engine from applying its own selection over our caret.

### State, idempotency, failure

- Stateless: nothing is kept between presses.
- Pressing `g`` again on a fenced block fences again (it wraps the selection, which now includes nothing new).
  That is the same as today's inline wrap and is accepted; it is not a special case.
- If `Vim.defineAction` / `mapCommand` / `exitVisualMode` are missing in Obsidian, the bridge logs one warning and
  the key stays with the vimrc (or does nothing). Same rule as `registerCharSearch`.
- If the view is detached when the action runs, the handler does nothing.

## Files

One class per file, named after the class:

```
src/core/visual_action.ts                              new   VisualActionRequest, VisualActionHandler (types only)
src/core/vim_visual_action.ts                          new   VimVisualAction
src/core/vim_bridge.ts                                 edit  registerVisualAction
src/core/vim_types.ts                                  edit  defineAction, exitVisualMode, visual state in the action args
src/features/fence_selection/selection_lines.ts        new   SelectionLines
src/features/fence_selection/inline_wrap.ts            new   InlineWrap
src/features/fence_selection/selection_edit.ts         new   SelectionEdit (changes and caret; type only)
src/features/fence_selection/code_fence.ts             new   CodeFence
src/features/fence_selection/fence_selection_feature.ts  new FenceSelectionFeature
src/core/feature.ts                                    edit  FeatureId "fenceSelection"
src/settings/vim_extended_settings.ts                  edit  default
src/settings/vim_extended_setting_tab.ts               edit  label
src/main.ts                                            edit  add feature
tests/selection_lines.test.ts                          new
tests/inline_wrap.test.ts                              new
tests/code_fence.test.ts                               new
tests/fence_selection_integration.test.ts              new   real engine + EditorView, keys V j g`
README.md, docs/obsidian-vim-extended.md               edit  describe the feature, checklist item
```

`CodeFence` and `InlineWrap` each return the same small edit shape (`SelectionEdit`: changes and caret). It is used by
both and by the feature, so it lives in its own file.

## Tests

- **`SelectionLines`:** single line; charwise over two lines; selection ending at column 0 of the next line
  (last line not selected); linewise `V` over several lines; selection on the last line of the document; empty
  selection (`from === to`) counts as single-line.
- **`CodeFence`:** no indentation; indentation copied from the first line (list item); fence on the last line of
  the document (no trailing newline there); caret on the first content line; one transaction.
- **`InlineWrap`:** wraps `from..to`; caret on the opening backtick; empty selection inserts two backticks.
- **Block selection:** two ranges (one per line) give the span of the first to the last line, and one fence pair.
- **Integration (real engine, jsdom, as the other char-search tests):** register the action through the same
  mechanism as the bridge; `V j g``  fences two lines; `v` on one line then `g``  wraps inline; after the key the
  mode is normal (`cm.state.vim.visualMode` false); undo of the fence restores the text in one step.
- **Spike (first implementation step, result recorded in this doc):** in Obsidian 1.15, confirm (a)
  `window.CodeMirrorAdapter.Vim` exposes `defineAction`, `exitVisualMode`, and that `mapCommand` with
  `context: 'visual'` works, (b) after the key the vault shows the fence and the mode is normal. Done by the
  user; Obsidian is not driven here.
- `npm test`, `npm run lint`, `npm run build` clean.

## Rollout

- Merge to `main` is not a deploy. Deploy is `npm run deploy`, then reload Obsidian.
- The user removes line 20 (`vnoremap g``) from `<vault>/.obsidian.vimrc` after the feature is deployed and
  checked, so the two mappings never race. Keep the normal-mode `g`` lines in the vimrc.
- No data migration. The new feature defaults to on.
- Rollback: toggle the feature off in settings, then restore the vimrc line.

## Decisions

| # | Question | Decision | Why |
|---|----------|----------|-----|
| 1 | Which key | Visual `g`` (today's key) | User asked for it; Obsidian and the engine have no binding on it |
| 2 | Who decides fence vs inline | The plugin, from the selection's line span | A vimrc cannot branch; the document is the source of truth, not marks |
| 3 | Single-line behaviour | Plugin keeps the inline wrap, same caret; the vimrc line is removed | One key, one place; the user keeps today's behaviour for single lines |
| 4 | Fence indentation | Copy the first selected line's leading whitespace | Keeps a fence inside a list item or indented block |
| 5 | How the engine is reached | Through the bridge (`registerVisualAction`), like the char motions | Only the bridge touches the engine |
| 6 | Visual mode after the key | The action exits it with `Vim.exitVisualMode` before the edit | The edit must not fight the engine's selection |
| 7 | Selection ending at column 0 | The next line is not selected | Matches what the user sees as the selected lines |
| 10 | Linewise (V) on one line | Fenced, not inline-wrapped | V selects whole lines by definition; the first test on the deployed build showed a one-line V wrapping inline and reading as broken. Charwise one-line selections still wrap inline |
| 8 | Block selection (Ctrl+V) | Fenced like a multi-line selection, over the lines of all its ranges | User chose it; the lines are what a block means to a reader |
| 9 | Caret after a multi-line fence | First content line | User chose it: type straight into the block |

None.

## Implementation notes

- The pure layer (`SelectionLines`, `CodeFence`, `InlineWrap`, `FenceSelectionPlanner`) has no Vim or editor
  dependency and is tested by applying the planned edit with CodeMirror's own `update`, so the text and caret
  checks use real change semantics.
- The engine layer is `VimVisualAction` (`src/core/vim_visual_action.ts`), reached through
  `VimBridge.registerVisualAction`. The action captures the selection ranges, calls `Vim.exitVisualMode`, then runs
  the handler.
- Off: the visual key does nothing. The engine has no default for the key, so there is nothing to fall back to.
  Turning the feature off while the vimrc line is still present leaves the vimrc mapping in charge.
- Tests use horizontal visual motions (`v w e`). Vertical motions (`j`, `k`) in visual mode depend on layout, and
  jsdom has none, so they moved the selection to the end of the document in the engine test. This is a test
  environment limit, not a plugin behaviour; the real Obsidian check is in the README checklist.
- Not verified in Obsidian: that `window.CodeMirrorAdapter.Vim` exposes `defineAction` and `exitVisualMode`,
  and that the mapping fires for the key in visual mode. The spike in Tests is the check.
- **Changed after the first deploy:** linewise (V) on one line now fences (decision 10). Found because the vimrc
  mapping still in `.obsidian.vimrc` took over the key in the engine (probe: the inline wrap ran across the whole
  linewise selection), and the plugin's one-line V wrapped inline. The vimrc line must be removed for the plugin to
  own the key.
