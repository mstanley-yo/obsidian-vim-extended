# Vimrc support: port obsidian-vimrc-support into vim-extended

Status: implemented 2026-12-20 on develop and merged to main; not released.

## Problem

`<vault>/.obsidian/plugins/obsidian-vimrc-support` (v0.10.2, "Auto-load a startup file with Obsidian Vim commands")
is a second Vim plugin next to `vim-extended`. The user wants one plugin for all Vim extensions in Obsidian.

What the old plugin is (read from its bundled `main.js`, 1 143 lines, no TypeScript sources in the folder):

1. Loads `.obsidian.vimrc` from the vault root on the first active leaf and runs every non-comment line through
   CodeMirror-Vim's `handleEx` (`main.js:725-739`, `788-804`). Keeps `loadedVimrc` on the shared Vim object so it
   runs once per session; changing the file name needs a restart (settings description).
2. Adds Ex commands: `noremap`, `iunmap`/`nunmap`/`vunmap`, `exmap`, `obcommand`, `sendkeys`, `surround`,
   `pasteinto`, `jscommand`, `jsfile`, `source` (`main.js:824-1115`).
3. Adds options `clipboard` (yank goes to the system clipboard, `main.js:806-818`, `1005-1032`) and `tabstop`.
4. Adds built-in mappings, always on: `]]` `[[` `gl` `gL` `zj` `zk` `gf` (`main.js:862-868`) and the
   `<A-y>s` surround operator (`main.js:999-1003`).
5. Status bar: vim mode text (`-- NORMAL --` ...) and a key-chord display (`main.js:1033-1059`, `579-598`).
6. Keyboard layout remap for normal mode (`fixedNormalModeLayout`, `capturedKeyboardMap`, `main.js:603-619`,
   `625-642`) and JS execution (`supportJsCommands`).

What the user actually uses (checked, not assumed):

- `<vault>/.obsidian.vimrc` (about 200 lines) uses only: `set clipboard=unnamed` (line 2), `nnoremap` / `vnoremap`
  lines, and the normal-mode `g` surround mappings that run `ci...` plus `<C-r>"`. It uses none of `obcommand`,
  `sendkeys`, `surround`, `pasteinto`, `jscommand`, `jsfile`, `source`, `exmap`, `tabstop`. The visual surround
  lines were already removed from it (replaced by `vim-extended`'s visual surround).
- `<vault>/.obsidian/plugins/obsidian-vimrc-support/data.json`: `vimrcFileName` default, `displayChord: true`,
  `displayVimMode: true`, `vimStatusPromptMap` = `-- NORMAL -- / -- INSERT -- / -- VISUAL -- / -- REPLACE --`,
  `supportJsCommands: false`, `fixedNormalModeLayout: false`, `capturedKeyboardMap: {}`.
- `<vault>/.obsidian/community-plugins.json` enables both `obsidian-vimrc-support` and `vim-extended`.

Facts that shape the port:

- **Two plugins loading the vimrc double every mapping and Ex definition**, because both write to the same
  shared Vim object. The old plugin must be disabled when the new one is enabled (Rollout).
- **Bug in the old loader**: `loadVimCommands` calls `handleEx` inside `forEach`, and a throw from one bad line
  aborts the rest of the file with no message to the user (`main.js:792-802`).
- The old chord display needs a hack: it keeps its own `customVimKeybinds` list because `vim-command-done`
  does not fire for mapped keys (`main.js:797`, comment at `795`).
- Old clipboard sync polls the register on `click`, `keyup` and `focusin` (`main.js:666-675`, `1005-1032`).
  Obsidian's Vim adapter is recreated on layout changes, so the listeners are attached per window.
- The user's `ObsidianVim` status text is customised in `data.json`; the defaults in `main.js:523-528` use
  emoji. The port keeps the user's text as the default.
- The user said `/Users/<user>/src/obsidian-vim-extended`. That checkout is on `main`. Per the git-flow
  rule the work happens on `develop`, in the worktree `/Users/<user>/src/dev-obsidian-vim-extended`.
  This doc was written there.

## Requirement

1. `.obsidian.vimrc` (file name configurable) is loaded once per session, and each line runs through the same
   Vim engine path as the old plugin, so the user's current file works without edits.
2. `set clipboard=unnamed` / `unnamedplus` syncs yank and paste with the system clipboard; `set tabstop=N` sets the
   editor tab size.
3. Vim mode status bar and key-chord display, with the old texts as defaults and the same on/off settings.
4. The built-in motions and actions the old plugin always provided keep working.
5. One plugin, id `vim-extended`, so the enabled state and existing `data.json` (feature toggles) survive. The
   old plugin is retired after the new one is verified.
6. A bad line in `.obsidian.vimrc` is reported with its line number and does not stop the rest of the file.

## Design

### Layers

```
main.ts                          lifecycle, composition, settings
  -> features/*                  user-visible toggles (implement Feature)
       -> core/VimBridge         editor discovery and events (existing; deep module)
       -> core/VimEngine         the Vim API: Ex, options, mappings, registers (new; deep module)
  -> core/VimrcLoader            startup file loading (uses VimEngine)
```

`VimBridge` stays the only code that finds editors and listens to events. `VimEngine` is the only code that
touches `window.CodeMirrorAdapter.Vim`. Splitting them keeps one responsibility per class: the bridge answers
"which editor, what happened", the engine answers "run this Ex line, define this option".

#### core/VimEngine (deep module)

Interface:

```ts
class VimEngine {
  constructor(bridge: VimBridge);
  available(): boolean;                              // Vim API present
  handleEx(view: EditorView, line: string): void;    // throws on a bad line
  defineEx(name: string, run: (args: string[], argString: string) => void): void;
  defineOption(name: string, def: string | number, type: "string" | "number", onSet: (value: string | number) => void): void;
  defineMotion(name: string, fn: MotionFn, mapping: string): void;   // map a key to a motion
  defineAction(name: string, fn: ActionFn, mapping: string): void;  // map a key to an action
  mapKey(lhs: string, rhs: string, mode: "normal" | "insert" | "visual"): void;
  unmapKey(lhs: string, mode: "normal" | "insert" | "visual"): void;
  readRegister(name: '"'): string;
  writeRegister(name: '"', text: string): void;
  onKeypress(cb): Unsubscribe;   // pending keys for the chord display
  onModeChange(cb): Unsubscribe; // "normal" | "insert" | "visual" | "replace"
  onCommandDone(cb): Unsubscribe;
}
```

It hides: the `CodeMirrorAdapter.Vim` global, the difference between `map`/`noremap`/`unmap` by mode, the
`getRegisterController()` path, and the `handleEx(cm, line)` argument shape. Missing API => `available()` is
false and features warn once (same pattern as `VimBridge.warnOnce`).

Keypress/mode/command-done events come from the bridge (`VimBridge` already attaches to the adapter per editor).
The engine re-exposes them so the status feature does not depend on the bridge's internals.

#### core/VimrcLoader

Interface: `load(fileName: string): Promise<LoadReport>`, where `LoadReport = { lines: number; errors: {line: number; text: string; message: string}[] }`.

- Reads the file through `app.vault.adapter.read`. Missing file: no error (same as the old plugin; a notice
  "no .obsidian.vimrc" only if the user sets a non-default name).
- Skips blank lines and lines whose first non-space character is `"` (same rule as the old plugin).
- Calls `engine.handleEx` line by line inside `try`. On error it records `{line, text, message}` and continues
  (fixes the old bug).
- Runs once per session: a flag on the loader. A failed read is retried on the next `active-leaf-change`
  until a Markdown editor exists (the engine needs an editor to run `handleEx`), then the flag is set.
- Shows one `Notice` listing the failing line numbers when `errors.length > 0`.
- Ex commands defined by the vimrc are not undone when the plugin unloads (same as the old plugin). The
  loader does not register anything that needs cleanup.

#### core/ClipboardSync (implements the `clipboard` option)

- `engine.defineOption("clipboard", "", "string", on)`: `on("unnamed" | "unnamedplus")` turns sync on, an empty
  value turns it off. Any other value throws (same message as the old plugin).
- When on: `bridge.onYank` writes the yanked text to `navigator.clipboard` (decision 2). On `focusin` of
  any window, reads the clipboard and, if it changed since the last write and is not what we last wrote, sets
  the `"` register. No `click`/`keyup` polling.
- Uses `win.navigator.clipboard` of the window that fired the event (multi-window).

#### features/vim_mode_status (implements Feature)

- Two status bar items, each only when its setting is on: `displayVimMode` (text from `vimStatusPromptMap`,
  updated on `onModeChange`) and `displayChord` (pending keys from `onKeypress`, cleared on `onCommandDone`).
- Chord display: the old `customVimKeybinds` hack is dropped. Chord text is the engine's pending key buffer. If
  manual checks show mapped keys leave stale text, the clear-on-next-keypress rule is the fallback.
- Both are status bar items, so `enable` creates them and `disable` removes them.

#### features/obsidian_motions (always on, not a Feature toggle)

Vim mappings cannot be unregistered, so this does not implement `Feature`. It is registered once at startup through
`VimEngine`, like the vimrc loader. The old built-ins, one class per concern in one file each:

- `FollowLinkUnderCursor` (`gf`): moves past a leading `[` before `editor:follow-link`, moves back after (`main.js:302-318`).
- `JumpToLink` (`gl`, `gL`) and `JumpToHeading` (`]]`, `[[`): move to next/previous link or heading outside code
  blocks (`main.js:428-505`). Pure functions over the document text, unit-tested without Obsidian.
- `MoveSkippingFolds` (`zj`, `zk`): repeats `goDown`/`goUp` until the cursor stops (`main.js:320-345`).

The `<A-y>s` surround operator is not ported (see decision 1; the user does not use it).

#### Settings (src/settings/vim_extended_settings.ts)

Keys stay flat and additive, so the existing `data.json` still loads:

```ts
interface VimExtendedSettings {
  findHighlight: boolean; pageCharSearch: boolean; visualSurround: boolean;
  relativeLineNumbers: boolean; yankHighlight: boolean;   // existing
  vimrcFileName: string;                                  // default ".obsidian.vimrc"
  displayVimMode: boolean;                                // default true
  displayChord: boolean;                                  // default true
  vimStatusPromptMap: Record<"normal"|"insert"|"visual"|"replace", string>; // user's current texts
}
```

The settings tab gets a text field (file name, "requires restart"), two toggles, and four text fields for the
status texts. The vimrc loader has no toggle: it is part of the plugin and always runs.

#### Wiring (main.ts)

`onload`: merge settings, build `VimEngine(bridge)`, define the `clipboard` and `tabstop` options, register
the built-in motions, start the bridge, enable features, then call `VimrcLoader.load` once the first editor
exists. `onunload`: disable features and stop the bridge (unchanged).

### Behaviour kept on purpose

- Ex lines from the vimrc have full engine semantics (`map`, `noremap`, `nmap`, `vnoremap`, `set`), because we
  call `handleEx` and do not re-implement them. The only Ex commands the plugin defines are the ones the engine
  lacks: `iunmap`, `nunmap`, `vunmap` (same as the old plugin).
- `set tabstop=N` sets the editor's tab size, as before.

### Dropped (decision 1)

`sendkeys` (keyboard event builder for Electron accelerators, about 300 lines in the old plugin),
`jscommand`/`jsfile` (run arbitrary JS), `surround`/`pasteinto`/`<A-y>s`, `fixedNormalModeLayout` with the
captured keyboard map, `supportJsCommands`. The old `data.json` keys for these are ignored.

## Files (one class per file, snake_case)

```
src/core/vim_engine.ts                       VimEngine (the only code that calls the Vim API)
src/core/vimrc_loader.ts                     VimrcLoader (+ VimrcError type)
src/core/clipboard_sync.ts                   ClipboardSync (`clipboard` option)
src/core/tab_stop_option.ts                  TabStopOption (`tabstop` option)
src/core/vim_types.ts                        (extended) Ex, option, map and status-adapter types
src/core/vim_bridge.ts                       (extended) onModeChange, onKeypress, onCommandDone, activeAdapter
src/core/feature.ts                          (extended) two new FeatureIds
src/features/vim_mode_status/vim_mode_display_feature.ts
src/features/vim_mode_status/chord_display_feature.ts
src/features/vim_mode_status/chord_buffer.ts        pure: keys typed, " g o-" text, mapping check
src/features/obsidian_motions/obsidian_motions.ts   registers the seven keys (not a Feature)
src/features/obsidian_motions/jump_to_pattern.ts    pure: next/previous match with wrap and count
src/features/obsidian_motions/markdown_patterns.ts  heading, fenced code block and link patterns
src/features/obsidian_motions/move_skipping_folds.ts
src/features/obsidian_motions/follow_link_under_cursor.ts
src/features/obsidian_motions/editor_like.ts        the Editor members used, plus exec
src/settings/vim_extended_settings.ts        (extended) texts, vimrc file name, mergeSettings
src/settings/vim_extended_setting_tab.ts     (extended) two toggles, file name, four texts
src/main.ts                                  (wired) startVim once the engine exists
```

## Tests

- Unit (vitest, no Obsidian): `VimrcLoader` with a fake engine: order, comment and blank-line skipping,
  continue-after-error with the line number, retry until an editor exists.
- Unit: `ClipboardSync` with fake clipboard: unnamed/unnamedplus on, empty value off, bad value throws, write
  on yank, read on focusin only when changed.
- Unit: `markdown_positions` (headings, links, skipping code blocks), `move_skipping_folds` logic.
- Integration with the real CodeMirror-Vim engine (the same jsdom setup the char-search tests use): a sample
  vimrc with `nnoremap go o<Esc>k`, `set tabstop=2`, `set clipboard=unnamed`, `noremap` and an `iunmap`. Assert
  `go` on a document produces the expected text, and that a bad line 3 is reported while line 4 still runs.
- Manual (Obsidian cannot be driven headless): copy the user's real `.obsidian.vimrc` into a scratch vault and
  check every `g`` / `g[` / `g"` / `g(` / `g{` / `g<` / `g'` surround key on a word, a selection and an
  empty line; `gf`, `gl`, `]]` on a note with a link and a heading; status text and chord text update; yank
  in Obsidian then paste in another app; copy in another app then `p` in Obsidian.

## Rollout

1. Merge `develop` to `main` only after the user approves (not done by this skill).
2. `npm run deploy` copies the plugin into `<vault>/.obsidian/plugins/vim-extended`. Restart Obsidian.
3. Disable `obsidian-vimrc-support` in Settings -> Community plugins (or remove it from
   `<vault>/.obsidian/community-plugins.json`) in the same session. Never run both: they double every mapping.
4. The vimrc is read once at startup, so restart after editing `.obsidian.vimrc`.
5. After one week of normal use, delete `<vault>/.obsidian/plugins/obsidian-vimrc-support` (the old `data.json`
   is then gone too; it holds only the settings listed above, which the new defaults match).
6. No data migration code: the new defaults equal the user's current `data.json` values.

## Implementation notes (deviations from the design above)

- **Chord display** keeps its own `ChordBuffer` (the keys the plugin saw) instead of asking the engine for its
  pending buffer, which the engine does not expose. Clear rules are the old ones: Esc, a finished command, or a
  key sequence that a vimrc mapping completes.
- **Mapping list widened.** The old plugin recorded only `map`, `nmap`, `noremap` for that clear rule, so chords
  from `nnoremap` (which the user's vimrc uses throughout) never cleared. Every map-family command is recorded now.
- **Clipboard** reads the clipboard on the main window's `focus` event only. Popout windows are not covered.
- **Status text** is updated by mode changes. The old plugin also reset it to Normal when the active pane changed;
  that reset is not ported.
- **Two toggles** for the status bar (`vimModeDisplay`, `chordDisplay`), default on, so the old `displayVimMode`
  and `displayChord` settings map one to one.
- **`set tabstop`** is kept (the design listed it under the requirement; it is small).
- **Unmap commands** (`iunmap`, `nunmap`, `vunmap`) are kept; they are the mapping family, not a dropped feature.
- **Bad line** is also written to the console, and the notice stays for 15 seconds.
- **Motions are not a Feature.** The design said so; the file list above names the real modules.

## Decisions

| Question | Decision | Why |
|---|---|---|
| Which unused features to drop | Drop `sendkeys`, `jscommand`, `jsfile`, `surround`, `pasteinto`, `<A-y>s`, `obcommand`, `exmap`, `source`, `fixedNormalModeLayout`, `supportJsCommands`. Keep `noremap`, `iunmap`/`nunmap`/`vunmap`, `clipboard`, `tabstop`. | Your vimrc uses none of the dropped ones, and JS execution is an arbitrary-code path. Kept items are small, and mapping/option commands are what a vimrc is for. |
| Clipboard sync | Event-driven: write on each yank (`onYank`), read the clipboard on window focus only when it changed. No click/keyup polling. | Fewer timers and reads. A copy made in another app is seen after you focus Obsidian. |
| Bad vimrc line | Report and continue: one Notice lists the failing line numbers, later lines still load. | The old loader drops every line after a bad one silently (`main.js:792-802`). |
| Built-in motions | Keep all of `gf`, `gl`, `gL`, `]]`, `[[`, `zj`, `zk` in `obsidian_motions`. | Behaviour preserved for anything you already rely on. |

## Open questions

None.
