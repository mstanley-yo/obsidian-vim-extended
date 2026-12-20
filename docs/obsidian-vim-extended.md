# obsidian-vim-extended (find highlight + relative line numbers + yank highlight)

Status: implemented 2026-10-21 on develop and merged to main; not released.

> The find highlight part of this doc (pending-motion detection, first-occurrence targets) is superseded by
> [find-highlight-after-search.md](find-highlight-after-search.md).

## Problem

The user runs Obsidian in Vim mode (`<vault>/.obsidian/app.json`: `"vimMode": true`) and wants the nvim
experience they already have. Three vim-related behaviours exist or are wanted:

1. **Find highlight (new).** In nvim (LazyVim + `flash.nvim`, `~/.config/nvim/lazy-lock.json:8`, no custom
   config in `~/.config/nvim/lua/plugins/`), pressing `f`/`F`/`t`/`T` marks, in pink, the spots the cursor
   can jump to on the line. Obsidian has nothing like it.
2. **Relative line numbers** - plugin `relative-line-numbers`, 4 KB bundle.
3. **Yank highlight** - plugin `yank-highlight`, 5 KB bundle + 291 B `styles.css`.

Facts found that shape the work:

- **No sources exist.** `~/.obsidian/plugins/obsidian-relative-line-numbers` and `obsidian-yank-highlight` contain only
  the esbuild output (`main.js`, `manifest.json`, `styles.css`). No `.ts`, no `package.json`, no git repo
  anywhere above them. Both are small enough to rewrite from the bundle (read in full).
- **Two copies of the plugins folder.** Obsidian only loads `<vault>/.obsidian/plugins` (the vault). The
  user's `~/.obsidian/plugins` is not a vault; it is a mirror (`diff -rq` shows only `data.json` of
  `execute-code` and `statusbar-organizer` differ). Anything built must land in the vault copy to run.
- **Both existing plugins reach into the same Vim internals independently**
  (`editMode.editor.cm.cm`, `window.CodeMirrorAdapter.Vim`, `vim-keypress` / `vim-command-done` events).
  Yank highlight does it badly: `initialize()` runs once on the first `active-leaf-change`
  (`obsidian-yank-highlight/main.js:117-119`), so editors opened later, split panes, or a vim-mode toggle
  never get listeners; and it finds the yanked range by `indexOf` of the yanked text nearest the cursor
  (`main.js:44-56`), which highlights the wrong occurrence when the text repeats.
- Relative line numbers shows the **absolute** number on the cursor line and distance elsewhere
  (`main.js:117`); it hides Obsidian's own gutter with a `display:none !important` base theme.
- Obsidian installer is 1.12.7 but the running app is the self-updated `obsidian-1.14.4.asar` (CodeMirror 6 editor, `@replit/codemirror-vim` exposed through the CM5-style adapter at
  `view.editor.cm.cm`).

## Requirement

1. One plugin, `vim-extended`, in one git repo with real TypeScript sources, one build, one version, one
   issue/commit history.
2. Three independently switchable features inside it: **find highlight** (new), **relative line numbers**,
   **yank highlight** (the latter two behaviour-preserving ports).
3. Find highlight: while a `f`, `F`, `t` or `T` motion is *pending* (key pressed, target character not yet
   typed), mark in pink on the cursor line the first occurrence of each distinct character in the direction
   of the motion (right for `f`/`t`, left for `F`/`T`). Marks vanish as soon as the motion completes or is
   cancelled. Works in normal, visual and operator-pending (`df`, `ct`, `yF` ...).
4. The old plugin folders/ids are retired after the new one is verified.

## Design

### Architecture

Layering, one concern per layer, one class per file:

```
main.ts (lifecycle, composition)
  -> features/*        (what the user sees; each implements Feature)
       -> core/*       (talking to Obsidian + Vim; no feature knowledge)
```

Features never touch `window.CodeMirrorAdapter`, `editor.cm.cm` or Vim events directly. They consume the
**VimBridge**, which is the one deep module that hides every Obsidian/Vim internal behind a narrow API.

#### core/VimBridge (deep module)

Hides: finding every Markdown editor (all panes, not just the active leaf), attaching/detaching adapter
listeners idempotently (WeakSet of adapters), re-attaching when Obsidian recreates the adapter (vim-mode
toggle, new leaf, `layout-change`, `file-open`, `active-leaf-change`), reading `cm.state.vim` internals,
event ordering quirks.

Interface (what features see):

```ts
class VimBridge {
  start(): void; stop(): void;
  onModeChange(cb: (e: { view: EditorView; mode: VimMode }) => void): Unsubscribe;
  onPendingCharMotion(cb: (e: { view: EditorView; motion: "f"|"F"|"t"|"T"|null }) => void): Unsubscribe;
  onYank(cb: (e: { view: EditorView; text: string; from: number; to: number }) => void): Unsubscribe;
}
```

`onPendingCharMotion` is derived from the Vim input state after each keypress (evaluated in a
microtask/`setTimeout(0)` so it is independent of the order of `vim-keypress` vs. internal state update):
non-null when the pending key buffer ends in `f|F|t|T` and no target char has been typed. Emits `null` on
completion, `Esc`, mode change or editor blur. The exact fields of `cm.state.vim.inputState` are
verified by a spike first (see Tests); the interface above does not change if the source of truth does.

`onYank` replaces yank-highlight's `indexOf` heuristic with the real range if the spike shows the adapter
exposes it (the pre-yank selection / `'[` `']` marks); until then it keeps the current text-based lookup.
Decision 4: use the real range, fall back to the old lookup if the spike shows it is unavailable.

Per-editor state shared with CM6 extensions goes through a CM6 `StateField` + `StateEffect`
(`core/vim_mode_field.ts`), not through globals: the bridge dispatches effects to the `EditorView`, the
feature extensions read the field. This keeps the CM6 side pure and testable.

#### Feature interface

```ts
interface Feature {
  readonly id: "findHighlight" | "relativeLineNumbers" | "yankHighlight";
  extensions(): Extension[];            // registered via registerEditorExtension
  enable(bridge: VimBridge): void;      // subscribe to bridge
  disable(): void;                      // unsubscribe, clear timers
}
```

`VimExtendedPlugin.onload` loads settings, builds the three features, starts the bridge, and for each
enabled feature calls `enable`. Disabling a feature in settings calls `disable()` and reconfigures its
extension through a CM6 `Compartment` (no reload needed).

#### Find highlight

- `FindTargetFinder` (pure, no Obsidian/CM imports): `find(lineText, cursorCol, motion): number[]` returns
  the column offsets of the first occurrence of each distinct, non-whitespace character strictly after the
  cursor (`f`,`t`) or strictly before it (`F`,`T`). Case-sensitive (Vim `f` is). Same-line only (Vim `f`
  never crosses lines). Skips whitespace to avoid a pink wall on prose.
  `t`/`T`: marks the same target character as `f`/`F` (what the user types), per Decision 2.
- `FindHighlightExtension`: a CM6 `StateField<DecorationSet>`; on the `setPendingMotion` effect it computes
  targets for the cursor line and builds `Decoration.mark({class: "vim-ext-find-target"})`; on
  `null` effect, selection change, doc change or mode change it clears. Decorations are rebuilt, never
  mutated, so no stale marks.
- `FindHighlightFeature`: wires `bridge.onPendingCharMotion` -> dispatch effect.
- Style: `.vim-ext-find-target { background: var(--vim-ext-find-color, #ff4fa3); color: #fff; border-radius: 2px }`.
  Theme-independent pink by default; user can override the CSS variable in a snippet. No colour setting UI.

#### Relative line numbers (port)

`RelativeLineNumberGutter` builds the gutter and `RelativeLineNumberMarker` is the `GutterMarker`; the
old inline `ViewPlugin` that just calls `requestMeasure()` on selection change is dropped if the gutter
already refreshes on `selectionSet` (verify; otherwise kept inside the gutter file). Number logic is
extracted to a pure `relativeLineNumber(line, cursorLine)` so it is unit-testable. Behaviour preserved:
absolute number on the cursor line (bold), distance elsewhere, Obsidian's default gutter hidden.
The `console.log` load/unload noise is removed.

#### Yank highlight (port)

`YankHighlightExtension` (CM6 `ViewPlugin` + decorations, class `yank-highlight`, 500 ms fade, orange as
today) driven by `bridge.onYank`. Timer owned by the feature and cleared in `disable()`. The bridge's
per-editor listener attachment fixes the "only the first editor ever works" bug regardless of the range
decision.

### State, idempotency, failure

- Everything is per `EditorView`; no module-level mutable state besides the bridge's WeakSet.
- `start()`/attach is idempotent; `stop()` removes every listener it added (old yank plugin only removed
  from the active editor on unload).
- If the Vim adapter is absent (Vim mode off, Obsidian internals changed), the bridge attaches nothing and
  features are inert; a single `console.warn` on the first failure, no per-keystroke logging.
- Settings (`data.json`): `{ findHighlight: true, relativeLineNumbers: true, yankHighlight: true }`.
  Unknown/missing keys fall back to defaults. The old plugins stored no data, so nothing to migrate.

## Files

Repo root: `~/projects/obsidian-vim-extended` (Decision 3). Deployed to
`<vault>/.obsidian/plugins/vim-extended/` (`main.js`, `manifest.json`, `styles.css`).

```
manifest.json            id "vim-extended", name "Vim Extended"
package.json  tsconfig.json  esbuild.config.mjs  vitest.config.ts  .gitignore  README.md
styles.css               find + yank + gutter styles
scripts/deploy.mjs       copies the three build artifacts into the vault plugin folder
docs/obsidian-vim-extended.md
src/main.ts                                   VimExtendedPlugin
src/settings/vim_extended_settings.ts         settings type + defaults (data only)
src/settings/vim_extended_setting_tab.ts      VimExtendedSettingTab
src/core/vim_bridge.ts                        VimBridge
src/core/vim_types.ts                         minimal typings of the Vim adapter we use
src/core/vim_mode_field.ts                    StateField + effects shared with CM6
src/core/feature.ts                           Feature interface
src/features/find_highlight/find_target_finder.ts
src/features/find_highlight/find_highlight_extension.ts
src/features/find_highlight/find_highlight_feature.ts
src/features/relative_line_numbers/relative_line_number.ts        pure number logic
src/features/relative_line_numbers/relative_line_number_marker.ts
src/features/relative_line_numbers/relative_line_number_gutter.ts
src/features/relative_line_numbers/relative_line_numbers_feature.ts
src/features/yank_highlight/yank_highlight_extension.ts
src/features/yank_highlight/yank_highlight_feature.ts
tests/find_target_finder.test.ts
tests/relative_line_number.test.ts
tests/find_highlight_extension.test.ts        CM6 state only (EditorState, no DOM)
```

## Tests

- **Unit (vitest):** `FindTargetFinder` - first occurrences only, direction, cursor at line start/end,
  duplicates, whitespace skipped, case sensitivity, unicode/emoji (surrogate pairs; offsets are UTF-16
  code units as CM6 uses), empty line. `relativeLineNumber`. `FindHighlightExtension` via
  `EditorState` + effects: set pending -> decorations on cursor line only; clear on `null`/selection/doc
  change; `F` marks left side only.
- **Spike (first implementation step, result recorded in this doc):** in the real Obsidian 1.12.7, log
  `cm.state.vim.inputState` after `f`, `df`, `vf`, `Esc` and after the target char to confirm the pending
  signal and whether the yank range is available.
- **Manual in the vault (checklist in README):** `f` shows pink on the line; `F` left; `t`/`T`; `df`;
  visual `vt`; `Esc` clears; marks follow cursor line after `j`; two split panes; toggling Vim mode off/on;
  each feature toggle; relative numbers and yank flash unchanged from the old plugins. Obsidian cannot be
  driven headlessly here, so this part is done by the user (I run build + unit tests + lint + typecheck
  and report what is not live-verified).
- `npm run build`, `tsc --noEmit`, `eslint` clean.

## Rollout

- New local git repo: `main` (design doc + scaffolding) and `develop` (all work). No remote, no push.
- Merge to `main` is **not** a deploy: deploy is `npm run deploy` (copy into the vault) and is the user's step.
- Retiring the old plugins (user step, after verifying): remove `relative-line-numbers` and
  `yank-highlight` and add `vim-extended` in `<vault>/.obsidian/community-plugins.json`; delete
  `<vault>/.obsidian/plugins/obsidian-{relative-line-numbers,yank-highlight}` and the mirror copies in
  `~/.obsidian/plugins`. Keep them until `vim-extended` is confirmed working (both can't coexist: the
  two gutters would stack and two yank listeners would double-flash).
- Rollback: re-enable the old ids; their folders are untouched until the user deletes them.

## Decisions

| # | Question | Decision | Why |
|---|----------|----------|-----|
| 1 | When are find marks shown? | ~~Only while `f/F/t/T` is pending~~ superseded by [find-highlight-after-search.md](find-highlight-after-search.md): after the target char is typed, mark every occurrence | The flash.nvim inference was wrong for the intended use (seeing where `;` jumps) |
| 2 | `t`/`T` pink cell | The character you type (same as `f`/`F`) | Consistent with flash; it is the letter you look for |
| 3 | Repo location | `~/projects/obsidian-vim-extended` | User choice; deploy script copies into the vault |
| 3b | Standalone find-highlight plugin? | No, feature of `vim-extended` only | One bridge, no throwaway migration |
| 4 | Yank port | Real yank range, fall back to old nearest-match lookup | Fixes wrong-occurrence bug; fallback recorded if adapter lacks the range |

Consequence of Decision 3: the "plugin folder" `~/.obsidian/plugins` is only touched at retirement time
(deleting the two mirror folders, a user step), never by the build.

## Implementation notes (deviations and spike results)

Spike result (run against `@replit/codemirror-vim` 6.2.1 source and the real engine in
`tests/vim_pending_integration.test.ts`; Obsidian 1.14.4 embeds the same adapter, seen in its `app.asar`):

- A pending `f/F/t/T` (also `2f`, `df`, `ct`, visual `vf`) leaves `cm.state.vim.inputState.keyBuffer`
  ending in that key; the buffer is emptied when the target char arrives; `Esc` clears it through
  `clearInputState`, which signals `vim-command-done`. `vim-keypress` is signalled after Vim handled the
  key, so state is already current. The bridge still reads state in a microtask to avoid dispatching inside
  Vim's `cm.operation`.
- `EditorView.cm` is the adapter; `getCursor("head")` + `indexFromPos` give the Vim cursor offset (in visual
  mode this differs from the CM selection head, hence it is used for find targets).
- **Yank range is not exposed** (the `yank` operator receives it but the operator table is private; wrapping it
  would mean re-implementing core Vim). Decision 4 fallback applies, improved: the bridge records the
  selection head on `keydown` (capture phase) and `YankRangeLocator` picks the occurrence nearest to that
  pre-command head, measured to the occurrence interval, instead of nearest to the post-yank cursor.
  Yank detection also ignores insert mode and reads the unnamed register `"` (as the old plugin effectively did).

Deviations from the draft design:

- Dropped `core/vim_mode_field.ts` and `onModeChange`: marks exist only while a motion is pending, and every
  way out of Vim states clears the pending buffer, so mode tracking is unnecessary.
- Added `core/char_motion.ts`, `core/pending_char_motion.ts` (pure keyBuffer -> motion), `core/emitter.ts`,
  `core/text_range.ts`, `yank_range_locator.ts` (own class file) and `tests/pending_char_motion.test.ts`,
  `tests/yank_range_locator.test.ts`, `tests/vim_pending_integration.test.ts`.
- Feature toggles re-apply by mutating the registered extension array and `workspace.updateOptions()`, not
  Compartments.
- Relative gutter: the old no-op `ViewPlugin` is replaced by the gutter's own `lineMarkerChange`
  (selection/viewport changes).
- Yank flash highlights the yanked text without its trailing newline (the old plugin extended one char past it).
- Counts (`2fx`) are not modelled: the marks show first occurrences, the count target is not marked specially.
- Not live-verified in Obsidian (cannot be driven headlessly here): the bridge's adapter discovery and the CSS.
  The manual checklist in the README covers it.
