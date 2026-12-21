# Go to the note title, and Vim editing in the title

Status: implemented 2026-12-21 on develop; not merged, not deployed.

## Problem

Two things are wanted:

1. `gt` in normal mode moves the cursor to the title of the current note.
2. Vim motions and edits (`h l w b e 0 $`, `x`, `cw`, `ciw`, `i a`, `Esc`, ...) work while the title is being
   edited.

Facts found in the code and the Obsidian app (checked 2026-12-20):

- **The title is not in the note's editor.** Obsidian's Vim mode and this plugin's engine work on the
  CodeMirror editor of a Markdown note (`src/core/vim_bridge.ts`, `activeAdapter()` reads `view.editor.cm.cm`).
  The title is a separate element, not part of that editor. Obsidian's Vim does not reach it.
- **The public typings do not expose the inline title.** `titleEl` in `node_modules/obsidian/obsidian.d.ts:6566`
  belongs to `Modal` (the class starts at line 6540), not to a view. No typed API gives the inline title.
- **Internal names exist in the installed app.** The V8 code cache of Obsidian (`~/Library/Application Support/
  obsidian/Code Cache/js/`) contains the strings `inline-title`, `show-inline-title`, `showInlineTitle`,
  `onInlineTitleBlur`, `updateInlineTitleDisplay` and `requestProcessRename`. This shows the element has the class
  `inline-title`, a blur handler, and a setting that hides it. It does not show whether the element is a
  `contenteditable` or an `<input>`, or what the setting key is in the vault config. Both are internal and must be
  checked at runtime (see Tests).
- **The rename API is public.** `app.fileManager.renameFile(file, newPath)` (`obsidian.d.ts:4389`, `@since 0.11.0`)
  renames a file and updates links to it. Obsidian's own title edit uses the same kind of rename.
- **`gt` is free.** `@replit/codemirror-vim` 6.2.1 has no `gt` mapping (grep of `dist/`). Vim's `gt` is a tab
  command, not used in an editor.
- **The engine can run a second Vim.** `VimEngine`'s constructor takes `getVim: () => VimApi | undefined`
  (`src/core/vim_engine.ts:18`). Passing a different getter gives a second, independent engine. The engine itself
  needs no change.
- **The Vim module is not bundled today.** `src/` does not import `@replit/codemirror-vim`; it is a devDependency
  used by the tests. The `esbuild.config.mjs` externals are `obsidian`, `electron`, `@codemirror/*`, `@lezer/*`
  and builtin modules, so a runtime import of `@replit/codemirror-vim` would be bundled. Its `dist/index.js` is
  about 308 KB unminified.

Reference case: this plugin and `@replit/codemirror-vim` define no `gt` mapping, so `gt` has no meaning in a note
today. Editing the title means leaving the keyboard for the mouse.

## Requirement

1. `gt` (normal mode, note editor) opens a title editing session at the title of the current note.
2. In that session, Vim normal and insert modes work with the same key behaviour as in a note: motions, operators,
   text objects, `i a`, `x`, `Esc`, `u`, `.`.
3. Leaving the session renames the file to the edited title. Links update, because Obsidian does the rename.
4. A failed rename (illegal characters, empty title, name taken) is reported. The user is not left with a wrong
   title.
5. When the inline title is hidden in Obsidian's settings, `gt` says so and does nothing else.
6. The note editor's Vim behaviour is unchanged. Registers, mappings and the status bar of notes are not touched.
7. One toggle in Settings, Vim Extended, like the other features.

## Design

### Approach

The title is edited in a small CodeMirror editor that this plugin creates. It is placed where the inline title is,
and it runs its own Vim engine. The engine is the same `VimEngine` class the notes use, given a separate Vim module.
This gives the full Vim behaviour the notes have, with no key-by-key reimplementation.

Rejected:

- **Own mini-Vim on a plain element.** Reimplements motions, operators, registers and undo. The part of Vim people
  use most in a title is a fraction of it, but each part is a source of bugs and drift from real Vim.
- **Obsidian's own Vim.** The public API does not expose the extension that creates a Vim-enabled editor, only the
  `Vim` object. Not reachable without internals. Not chosen.

### Layers

```
main.ts                         composition: registers the feature under the toggle
  -> feature/NoteTitleFeature   owns `gt` and the one open session; asks the locator and the session
       -> dom/InlineTitleLocator   finds the inline title of the active note; says whether it is shown
       -> title/TitleSession       one editing session: CodeMirror editor, its Vim engine, commit and cancel
            -> core/VimEngine      second instance, getVim = bundled Vim module (unchanged class)
       -> title/NoteRename         validates a title, builds the new path, calls the rename
```

Each layer knows only the one below it. The feature knows nothing about CodeMirror; the session knows nothing about
Obsidian's rename rules; the rename knows nothing about the DOM.

### Classes and their jobs

- **`InlineTitleLocator`** (DOM). `find(view): HTMLElement | null` returns the element with class `inline-title`
  inside the active `MarkdownView`'s container, or null. `isShown(): boolean` reads the vault config key for the
  setting (cast, since it is internal) and falls back to "shown if the element exists". One responsibility: the
  DOM and config lookup for the title. Failure: a missing element or a changed class name returns null and the
  feature shows a notice. It never throws into Obsidian.
- **`TitleSession`** (editor). Constructed with the `TFile`, the current title text, the title element and a
  `VimEngine` for the title. `start()` inserts a single-line `EditorView` with `vim()` in the element's place,
  hides the element, copies its font size and colour to the editor, and focuses the editor in normal mode with the
  cursor on the last character. `end(reason)` runs the commit or cancel, removes the editor and shows the element.
  A newline in the text is removed by a transaction filter (a title is one line; `p` of a multi-line register is
  reduced to its first line). The session emits one outcome: `committed(newTitle)`, `cancelled`, or
  `failed(message)`.
- **`NoteRename`** (title rules). `rename(file: TFile, title: string): Promise<RenameResult>`. Trims the title. Rejects
  an empty title. Rejects the characters `* " \ / < > : | ?`, which Obsidian does not allow in a file name. Builds
  `<folder>/<title>.<extension>` from the file's `parent.path` and `extension`. Checks that no file has the target
  path (`app.vault.getAbstractFileByPath`). Calls `app.fileManager.renameFile`. Returns `{ ok: true }` or
  `{ ok: false, reason }`. It is the only class that renames.
- **`NoteTitleFeature`** (feature). Implements the existing `Feature` interface (`extensions()`, `enable(bridge)`,
  `disable()`), with `id: "noteTitle"`. `enable` defines the action `gt` with `engine.defineAction("noteTitle",
  fn, "gt")`, following `ObsidianMotions.install()`. The action: finds the active view, asks the locator; if there is
  no title element or the title is hidden, shows a notice; otherwise starts a `TitleSession`. Only one session at a
  time: a second `gt` focuses the open one.
- **`TitleVim`** (not a class; a factory in `main.ts`). Holds the bundled `Vim` module and builds the title's
  `VimEngine` as `new VimEngine(() => Vim)`. The bundled module is `import { Vim, vim } from "@replit/codemirror-vim"`.

### Commit and cancel rules

The session ends on exactly one of these events. Each ends the session once.

| Event | Result |
|---|---|
| `Esc` in normal mode | Commit, then focus the note body. |
| `Enter` | Ignored (see Decisions). |
| Editor loses focus (click elsewhere, switch note, close the view) | Commit. |
| Commit fails on `Esc` | Keep the session open, show the reason. The user fixes the title or presses `Esc` again. |
| Commit fails on blur | Revert to the original title, end the session, show the reason. A blur cannot wait for a fix. |

Rename happens only at the end of a session, never per keystroke. Renaming on each keystroke would create many
renames, each updating links.

### State, idempotency and failure

- One session at a time, held by the feature. `end()` is idempotent: the second call does nothing.
- The session holds the `TFile` it was opened for. If the note is switched during editing, the blur commit renames
  that file, not the new note.
- Failures inside the editor (CodeMirror or the bundled Vim throws) end the session as `failed`, show a notice, and
  restore the element. They do not reach the note's engine.
- If Obsidian's title element is not found, `gt` shows a notice and does nothing. Nothing is cached.
- The note's engine, registers and status bar are separate objects and are not changed by a session.

### Settings

One toggle, `noteTitle`, labelled "Go to note title (gt)", default on. Added to `FeatureId`, `FEATURE_IDS` and the
settings tab, like the other features (`src/settings/vim_extended_settings.ts`, `vim_extended_setting_tab.ts`).

### Dependency and build

- Move `@replit/codemirror-vim` from `devDependencies` to `dependencies`. The version stays `6.2.1` (pinned, as
  `obsidian` was in the publish-readiness work).
- Its imports of `@codemirror/state` and `@codemirror/view` stay external, so the editor and the Vim module share
  Obsidian's CodeMirror. A version mismatch between the bundled Vim and Obsidian's CodeMirror is the main risk; see
  Tests.
- `main.js` grows by the size of the bundled Vim module. Phase 3 measures the size before and after and records it.

### Decisions this design takes without asking

- The title editor is one line. Newlines are removed.
- Rename on session end only.
- `gt` puts the cursor on the last character, in normal mode, which is what `$` then `i` would give.
- A hidden inline title is not turned on by the plugin. The user turns it on in Obsidian.
- Obsidian's own title-edit behaviour (blur renames) is matched, not extended.

## Files (one class per file)

```
src/title/inline_title_locator.ts      InlineTitleLocator (DOM and config lookup)
src/title/title_session.ts             TitleSession (editor, Vim, commit/cancel)
src/title/note_rename.ts               NoteRename (rules, path, rename call)
src/title/note_title_feature.ts        NoteTitleFeature (gt action, one session)
src/title/title_result.ts              RenameResult (type only; used by note_rename and title_session)
src/title/title_vim.ts                 TitleVim (interface the session depends on)
src/title/bundled_title_vim.ts         BundledTitleVim (the bundled @replit vim, behind TitleVim)
src/core/feature.ts                    (extended) FeatureId adds "noteTitle"
src/settings/vim_extended_settings.ts  (extended) default and FEATURE_IDS
src/settings/vim_extended_setting_tab.ts (extended) label and description
src/main.ts                            (wired) builds the title Vim engine, registers the feature
package.json                           @replit/codemirror-vim moved to dependencies
```

`RenameResult` is a type used by two classes; it lives in its own file. `TitleOutcome` (committed, cancelled,
failed) is also a type and sits in `title_session.ts` because only that file produces it.

## Tests

Unit (vitest, `node` or `jsdom` as needed):

- `NoteRename`: trims; rejects empty and whitespace-only; rejects each forbidden character; builds the path keeping
  the folder and `.md`; rejects a taken target; calls `renameFile` once with the new path; returns the error reason
  when `renameFile` throws.
- `InlineTitleLocator` (jsdom): finds `.inline-title` in the view's container; returns null when absent; returns null
  when the config says hidden.
- `NoteTitleFeature` (fake locator and fake session): no element shows the notice and starts no session; an element
  starts one; a second `gt` does not start another; `disable()` ends an open session.

Integration (jsdom with the real bundled Vim, same setup as `tests/vimrc_integration.test.ts`):

- `TitleSession` with text `say hello now`: `$` then `dw` leaves `say hello`; `0` `cw` on the first word, type
  `x`, `Esc` commits `x hello now`; `ciw` works; `u` undoes in the session; a `p` of multi-line text leaves one
  line; `Esc` in normal mode calls commit once; a blur calls commit once; a second `end()` does nothing.
- The title engine does not change the note engine: a mapping defined on the note engine does not fire in the title
  session.

Manual (Obsidian cannot be driven headlessly; add to the checklist in `CONTRIBUTING.md`):

1. Open a note. `gt` moves into the title; the title shows in the same font and size; the cursor is on its last
   character.
2. In the title: `0`, `w`, `b`, `e`, `$`, `x`, `cw`, `i`, `Esc`, `u` behave as in a note.
3. `Esc` in normal mode: the file is renamed, the tab title changes, a link to the note elsewhere is updated, and the
   focus is back in the note body.
4. Type `a/b`, `Esc`: a notice says the title has a forbidden character; the session stays open.
5. Rename to the name of another note, `Esc`: a notice says the name is taken; the session stays open.
6. Click into the note body during a session: the title is committed.
7. Hide the inline title in Obsidian's settings, press `gt`: a notice says the inline title is hidden; no session.
8. Turn the `noteTitle` toggle off: `gt` does nothing.
9. Runtime probe (first implementation step): the element found by `InlineTitleLocator` reports its tag name and
   `isContentEditable`. Record the result in this doc. If the element is an `<input>`, `TitleSession` mounts over it
   the same way; no change to the other classes.

## Rollout

1. Phase 3 (this work): implement on `develop` only, commits and tests. No push, no merge into `main`, no release.
2. User: run the manual checklist above in a test vault.
3. User: merge `develop` into `main` and release. Bundle size grows; the release notes must say so.

Rollback: turn the `noteTitle` toggle off (no code path runs), or revert the commits on `develop`. No data migration:
nothing is stored.

## Deviations found during implementation

- **The title does not use `VimEngine`.** The design said the title gets a second `VimEngine`. The engine adds the
  plugin's own mappings, char search and vimrc, and the decisions exclude all of them from the title. The session
  uses the bundled `vim()` extension directly, through the `TitleVim` interface (`src/title/title_vim.ts`,
  `src/title/bundled_title_vim.ts`). The planned test that a note mapping does not fire in the title is therefore
  moot and was not written.
- **Undo needs `history()`.** Without CodeMirror's history extension, Vim's `u` does nothing in the title (found by
  a test). `history()` from `@codemirror/commands` is added to the session. That package is now a devDependency:
  Obsidian provides it at runtime, as it does `@codemirror/state` and `@codemirror/view`.
- **A newline is refused, not trimmed.** A change that would add a line is dropped by a transaction filter. The
  design said the first line is kept; refusing is simpler and loses nothing typed.
- **Two outcomes, not three.** `TitleOutcome` is `committed` or `cancelled`. A failed rename is reported through
  `notify`; on `Esc` the session stays open, on blur it reverts and ends as `cancelled`.
- **`gt` is installed once.** The engine cannot remove an action, so the action is installed in `startVim` and the
  toggle is a flag that `go` checks. `disable()` closes an open session as a blur does.
- **Size.** The bundle grows from 31,062 bytes to 153,611 bytes minified (about 120 KB). The "308 KB" in the Problem
  section is the unminified source size, not what ships.
- **Styles.** `styles.css` gets rules for `.vim-extended-title`, so the editor takes the title's font.
- **Runtime checks not run.** No Obsidian GUI was available. The selector `.inline-title`, the setting key
  `showInlineTitle` and the element's type are unverified. Manual item 22 in `CONTRIBUTING.md` checks them. The
  session works for an `<input>` or a `contenteditable` element, since it reads either and hides whichever it is given.

## Decisions

| Question | Decision | Why |
|---|---|---|
| Which Vim runs in the title | Bundled `@replit/codemirror-vim` 6.2.1, separate from Obsidian's, running the existing `VimEngine` | Full Vim behaviour without reimplementing it. Accepts the bundle size and the version risk, which the tests and the manual checklist cover. |
| Registers | Separate from the note's registers | Simplest; touches nothing in the note engine. Shared registers stay possible later as their own design. |
| Vimrc in the title | Not applied; the title uses Vim defaults | Note-only mappings (`go`, `g"`) do not belong in a one-line title. |
| Leaving the title | `Esc` in normal mode commits and returns focus to the note body; clicking elsewhere also commits; `Enter` is ignored | Matches Vim's `Esc` and Obsidian's blur rename. An accidental `Esc` can rename a note; the rename is one step to undo in Obsidian. |

## Open questions

None.
