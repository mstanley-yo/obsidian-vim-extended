# obsidian-vim-extended

Obsidian plugin (id `vim-extended`) with three Vim features, each switchable in Settings -> Vim Extended:

- **Find highlight** - after a character search (`fo`, `Fo`, `to`, `To`, also with counts/operators), every `o` on the cursor line is marked in pink so you can see where `;` and `,` will jump. Marks stay while you keep using `fFtT ; ,` and clear on any other command, edit, or when you leave the line. Pressing `f` alone shows nothing. Override the colour with `--vim-ext-find-color` in a CSS snippet.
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

1. Normal mode: `f` alone shows nothing; `fo` marks every `o` on the line except under the cursor; `;` / `,` keep and refresh the marks; `F`, `t`, `T` the same.
2. `w`, `j`, `x`, `i` clear the marks; `dfo` / `2fo` / visual `vfo` mark afterwards; `f<Space>` marks spaces; `f` then `Esc` shows nothing.
3. Two split panes and a newly opened note both work; toggling Vim mode off and on keeps working.
4. Each feature toggle takes effect without a reload; relative numbers and yank flash look like the old plugins.
5. The old `relative-line-numbers` and `yank-highlight` plugins are disabled (they would double the gutter and the flash).
