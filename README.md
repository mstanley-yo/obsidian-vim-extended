# obsidian-vim-extended

Obsidian plugin (id `vim-extended`) with three Vim features, each switchable in Settings -> Vim Extended:

- **Find highlight** - after `f`, `F`, `t` or `T`, the first occurrence of each distinct character the motion can reach on the line is marked in pink (right for `f`/`t`, left for `F`/`T`). Marks disappear when the motion completes or is cancelled. Override the colour with `--vim-ext-find-color` in a CSS snippet.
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

1. Normal mode: `f` shows pink on the cursor line, `F` the left side, `t`/`T` the same characters; typing the target char or `Esc` clears.
2. `df`, `ct`, `2f`, visual `vf` show the marks too; `j`/`k` while pending is not expected to keep them.
3. Two split panes and a newly opened note both work; toggling Vim mode off and on keeps working.
4. Each feature toggle takes effect without a reload; relative numbers and yank flash look like the old plugins.
5. The old `relative-line-numbers` and `yank-highlight` plugins are disabled (they would double the gutter and the flash).
