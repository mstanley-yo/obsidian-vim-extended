# obsidian-vim-extended

Obsidian plugin (id `vim-extended`) with three Vim features, each switchable in Settings -> Vim Extended:

- **Find highlight** - after a character search (`fo`, `Fo`, `to`, `To`, also with counts/operators), every `o` on screen is marked in pink so you can see where `f`, `;` and `,` can reach. Marks stay while you keep using `fFtT ; ,` and clear on any other command, edit, or when you leave the line. Pressing `f` alone shows nothing. Override the colour with `--vim-ext-find-color` in a CSS snippet.
- **Page-wide f, F, t, T, ; and ,** - the character search looks at the characters on screen, not only the cursor line. Counts, operators (`dfo`, `d;`) and visual mode use it too. Off restores Vim's line-bound search. Design: [docs/page-wide-char-search.md](docs/page-wide-char-search.md).
- **Visual surround** - in visual mode, `g`` `g"` `g'` `g(` `g{` `g<` `g[` wrap the selection in that delimiter pair (`g[` wraps each line in `[[ ]]`). Multi-line and linewise selections follow each key's rule; `g`` puts ``` lines above and below. Replaces the visual surround lines in `.obsidian.vimrc`. Design: [docs/visual-surround.md](docs/visual-surround.md).
- **Relative line numbers** - Vim style gutter: absolute number on the cursor line, distance elsewhere.
- **Yank highlight** - orange flash on yanked text.
- **Vimrc** - loads `.obsidian.vimrc` from the vault root once per session (name is configurable; restart after editing). Runs `map`/`noremap`/`unmap` lines, `set clipboard=unnamed|unnamedplus` (yank and paste with the system clipboard) and `set tabstop=N`. A bad line is reported with its number and the rest still loads. Replaces `obsidian-vimrc-support`, which must be disabled: running both doubles every mapping. Design: [docs/vimrc-support.md](docs/vimrc-support.md).
- **Vim mode and key chord in the status bar** - the mode text (`-- NORMAL --` ...) and the keys of a half-typed command (` g o-`). Texts and each item are in settings.
- **Obsidian motions** - `]]` `[[` next/previous heading, `gl` `gL` next/previous link, `zj` `zk` move over folds, `gf` follow the link under the cursor. Always on, as before.

Design: [docs/obsidian-vim-extended.md](docs/obsidian-vim-extended.md).

## JavaScript config

After `.obsidian.vimrc`, the plugin runs `<vault>/.obsidian/vim-extended/init.js` once per session (restart
after editing). Files it `require`s are read from the same folder (`require("keys")` loads `keys.js`; names
must be string literals). The config sees a `vim` object:

```js
vim.opt.clipboard = "unnamedplus";        // any option: set name=value
vim.opt.number = false;                    // booleans: set nonumber
vim.keymap.set("n", "go", "o<Esc>k");      // non-recursive; mode "n", "i", "v" or an array
vim.keymap.set("i", "jk", () => { ... });  // a function runs for the key
vim.cmd("nunmap Q");                        // any Ex line
vim.obsidian.command("editor:toggle-bold"); // any Obsidian command id
```

Errors show the file and line in a notice; mappings defined before the error stay. Trust: the config runs with
full plugin access. Use only code you wrote or have read. Design: [docs/js-config.md](docs/js-config.md).

## Develop

```sh
npm install
npm test          # unit + real-Vim-engine integration tests
npm run lint
npm run build     # tsc --noEmit + production bundle -> main.js
npm run deploy    # build, then copy main.js/manifest.json/styles.css into <vault>/.obsidian/plugins/vim-extended
```

Set `VIM_EXTENDED_DEPLOY_DIR` to deploy into another vault. Reload Obsidian (or toggle the plugin) after deploying.

## Manual checklist (Obsidian cannot be driven headlessly)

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
