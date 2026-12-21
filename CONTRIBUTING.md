# Contributing

Developer notes for Vim Extended. User documentation is in [README.md](README.md) and
[docs/init-js-guide.md](docs/init-js-guide.md).

## Develop

```sh
npm install
npm test          # unit and real-Vim-engine integration tests
npm run lint
npm run build     # tsc --noEmit + production bundle -> main.js
```

Deploy copies `main.js`, `manifest.json` and `styles.css` into a vault's plugin folder. The folder is required:

```sh
VIM_EXTENDED_DEPLOY_DIR=<vault>/.obsidian/plugins/vim-extended npm run deploy
```

Reload Obsidian (or toggle the plugin) after deploying.

## Environment variables

| Variable | Used by | Meaning |
|---|---|---|
| `VIM_EXTENDED_DEPLOY_DIR` | `npm run deploy` | Required. The plugin folder to copy into. The script exits with an error if it is unset. |
| `VIM_EXTENDED_TEST_VAULT` | `npm test` | Optional. A vault whose `.obsidian.vimrc` and `.obsidian/vim-extended/init.js` the port-check test compares. Unset, the test is skipped. |

## Tests that need Obsidian

Obsidian cannot be driven headlessly, so these are checked by hand. The list is the same as before the
publish-readiness work, with vault paths written as `<vault>`.

1. Normal mode: `f` alone shows nothing; `fo` marks every `o` on screen except under the cursor; `;` / `,` keep and refresh the marks; `F`, `t`, `T` the same.
2. Page-wide: `fo` jumps to an `o` on another line that is on screen; `3fo` the third one; `;` / `,` cross lines; `dfo` deletes across lines; `vfo` extends; an `o` that is off screen is not reached and the cursor stays. Turning the feature off restores line-bound `f`.
3. `w`, `j`, `x`, `i` clear the marks; `dfo` / `2fo` / visual `vfo` mark afterwards; `f<Space>` marks spaces; `f` then `Esc` shows nothing.
4. Two split panes and a newly opened note both work; toggling Vim mode off and on keeps working.
5. Each feature toggle takes effect without a reload; relative numbers and yank flash look like the old plugins.
6. `f` and `F` onto a character right after an inline-code backtick land on the character, not the backtick; `t`/`T` still stop on the backtick, one before the match.
7. `fk` reaches both `K` and `k`, and the pink marks show both; `fK` does the same; `;` / `,` keep both cases; accented letters stay exact (`fé` does not reach `É`).
8. Visual surround: each key wraps a single charwise selection with its pair; `V` on one line and multi-line selections follow the key's rule (`g`` fences them, `g[` wraps each line, the others wrap the whole region); Ctrl+V blocks get one fence with `g``. Remove the visual surround lines (`vnoremap g[`, `g"`, `g'`, `g(`, `g{`, `g<`) from `.obsidian.vimrc` after checking each key.
9. The old `relative-line-numbers` and `yank-highlight` plugins are disabled (they would double the gutter and the flash).
10. Vimrc: `obsidian-vimrc-support` is disabled (not both). Restart Obsidian. Every line of `<vault>/.obsidian.vimrc` runs (no notice appears); `go` opens a line below without moving; `g`` on a word wraps it in backticks; `set clipboard=unnamed` then `yy` in Obsidian and paste in another app works, and copying in another app then `p` in Obsidian pastes it.
11. Vimrc errors: add a line `set nosuchoption=1` to a scratch vimrc, restart: one notice lists the line number and the lines after it still work.
12. Status bar: mode text changes with `i`, `Esc`, `v`, `R`; typing `g` shows ` g-` and `go` (a vimrc mapping) clears it; the texts in settings change the labels.
13. Obsidian motions: on a note with a `# heading`, a `[[link]]` and a fenced code block with `# not a heading`, `]]` and `[[` skip the code-block line; `gl` reaches the link; `gf` on a link opens it and the cursor returns to its place; `zj` / `zk` skip a folded section.

14. `gt` in a note: the cursor moves into the title, the title has the same font and size, and the cursor is on its
    last character.
15. In the title: `0`, `w`, `b`, `e`, `$`, `x`, `cw`, `i`, `Esc`, `u` behave as in a note.
16. `Esc` in normal mode: the note is renamed, the tab title changes, a link to the note from another note is
    updated, and the focus is back in the note body.
17. Type `a/b` in the title, then `Esc`: a notice names the forbidden character; the title stays open.
18. Rename to the name of another note, then `Esc`: a notice says the name is taken; the title stays open.
19. Click into the note body during a title session: the note is renamed.
20. Turn off Show inline title in Obsidian's settings, press `gt`: a notice says so; no title session starts.
21. Turn the "Go to note title (gt)" toggle off: `gt` does nothing.
22. Runtime check of the internal names (`src/title/inline_title_locator.ts`): in the developer console (Ctrl+Shift+I
    or Cmd+Option+I), run `document.querySelector(".inline-title")` in a note. Expect an element. Then check its
    `tagName` and `isContentEditable` and record them in `docs/note-title-vim.md`. If it is null, the selector is
    wrong for this Obsidian version: fix `INLINE_TITLE_CLASS` and report it.

23. In the `gt` title: the normal-mode cell is the same accent colour as the cell in a note; in insert mode the
    line cursor blinks while the title has focus, as in a note. Switch the theme (light and dark) and check both.

## Dot-folder check for init.js

Needed once before the release. It confirms that `app.vault.adapter` reads `.obsidian/vim-extended/init.js`, which
`docs/js-config.md` lists as unproven. The plugin's own `data.json` already uses the same adapter, but only this
check covers `init.js`.

1. Create a new empty vault folder, for example `<test-vault>`. Open it in Obsidian as a new vault.
2. Turn on Obsidian's Vim key bindings. Do not install `obsidian-vimrc-support`.
3. Deploy the plugin into the test vault, then enable Vim Extended:
   `VIM_EXTENDED_DEPLOY_DIR=<test-vault>/.obsidian/plugins/vim-extended npm run deploy`
4. Create `<test-vault>/.obsidian/vim-extended/init.js` with one line:
   `vim.keymap.set("n", "gq", "A!<Esc>");`
5. Restart Obsidian. Open a note, type `hello`, press Esc, then `gq`. Expect `hello!`.
6. Add a line `vim.cmd("nosuchcommand");` to `init.js`, restart. Expect a notice `init.js failed` naming
   `.obsidian/vim-extended/init.js` and a line number. Remove the line.

If step 5 does not work, stop. Record the result in `docs/js-config.md` (Risks) and follow the fallback there.

## Release

1. `npm test`, `npm run lint` and `npm run build` pass. The version test fails if `manifest.json`,
   `package.json` and `versions.json` disagree.
2. Bump the version in `manifest.json`, `package.json` and `versions.json` together. Add the new version's
   `minAppVersion` to `versions.json`.
3. Merge `develop` into `main` with `--no-ff` (git-flow). Do not release from `develop`.
4. Tag `main` with the version exactly, without a `v` prefix: `git tag 0.1.0`.
5. Create the GitHub release for that tag. Attach `main.js` (from `npm run build`), `manifest.json` and
   `styles.css`. The release title and tag must both be the version.

Making the repository public, and submitting the plugin to Obsidian's community list, are separate steps that
need the owner's decision.
