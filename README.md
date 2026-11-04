# obsidian-vim-extended

Obsidian plugin (id `vim-extended`) with three Vim features, each switchable in Settings -> Vim Extended:

- **Find highlight** - after a character search (`fo`, `Fo`, `to`, `To`, also with counts/operators), every `o` on screen is marked in pink so you can see where `f`, `;` and `,` can reach. Marks stay while you keep using `fFtT ; ,` and clear on any other command, edit, or when you leave the line. Pressing `f` alone shows nothing. Override the colour with `--vim-ext-find-color` in a CSS snippet.
- **Page-wide f, F, t, T, ; and ,** - the character search looks at the characters on screen, not only the cursor line. Counts, operators (`dfo`, `d;`) and visual mode use it too. Off restores Vim's line-bound search. Design: [docs/page-wide-char-search.md](docs/page-wide-char-search.md).
- **Visual surround** - in visual mode, `g`` `g"` `g'` `g(` `g{` `g<` `g[` wrap the selection in that delimiter pair (`g[` wraps each line in `[[ ]]`). Multi-line and linewise selections follow each key's rule; `g`` puts ``` lines above and below. Replaces the visual surround lines in `.obsidian.vimrc`. Design: [docs/visual-surround.md](docs/visual-surround.md).
- **Relative line numbers** - Vim style gutter: absolute number on the cursor line, distance elsewhere.
- **Yank highlight** - orange flash on yanked text.

Design: [docs/obsidian-vim-extended.md](docs/obsidian-vim-extended.md).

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
