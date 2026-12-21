# Vim Extended

Vim Extended adds Vim features to Obsidian's built-in Vim key bindings: character search that works across the
whole screen, highlights for search targets, visual-mode surround, a Vim-style gutter, and your own key mappings
from a vimrc file or a JavaScript config.

It is **desktop only**. Mobile has not been tested.

## Requirements

- Obsidian desktop. Turn on Obsidian's own Vim key bindings first (Settings, Editor, Vim key bindings). This plugin
  adds to that mode; it does not replace it.
- Disable `obsidian-vimrc-support` if it is on. Both plugins load the same vimrc, so every mapping would run twice.
- Internal Obsidian objects. Vim Extended reads `window.CodeMirrorAdapter.Vim` and calls
  `app.commands.executeCommandById`. Obsidian does not document either. An Obsidian update can remove them. If the
  Vim object is missing, key mappings and the yank highlight stop working and a warning is written to the developer
  console. Developed against the Obsidian 1.14.4 typings.

## Install

1. Open the GitHub release of this plugin and download `main.js`, `manifest.json` and `styles.css`.
2. Create the folder `<vault>/.obsidian/plugins/vim-extended/` and copy the three files into it.
3. Restart Obsidian, then turn on Vim Extended under Settings, Community plugins.

## Features

Each feature has a switch under Settings, Vim Extended. Changes take effect without a restart, except the vimrc
file name and the JavaScript config, which are read once per session.

- **Find highlight.** After `f`, `F`, `t` or `T`, every matching character on screen is marked in pink, so you can
  see where `;` and `,` can go. Marks clear on the next command, an edit, or when you leave the line. The colour
  can be changed with `--vim-ext-find-color` in a CSS snippet.
- **Page-wide f, F, t, T, ; and ,.** The search looks at every character on screen, not only the cursor line.
  Counts, operators (`dfo`, `d;`) and visual mode use it too. Turn it off to get Vim's line-bound search back.
- **Visual surround.** In visual mode, `g`` `g"` `g'` `g(` `g{` `g<` and `g[` wrap the selection in that pair.
  Multi-line and linewise selections follow each key's rule; `g`` puts a fence line above and below.
- **Relative line numbers.** The cursor line shows its absolute number, other lines show their distance.
- **Yank highlight.** A short orange flash on the yanked text.
- **Vim mode and key chord in the status bar.** The mode (`-- NORMAL --` and so on) and the keys of a half-typed
  command (for example `g o-`). The texts are set in the settings.
- **Go to note title (gt).** `gt` in a note opens the note's title for Vim editing: motions, operators, `i`, `x`,
  `u` work there. `Esc` in normal mode (or clicking elsewhere) leaves the title and renames the note; links are
  updated. Needs Obsidian's "Show inline title" setting on. Illegal characters and taken names are reported and the
  title stays open.
- **Obsidian motions.** `]]` and `[[` move to the next and previous heading; `gl` and `gL` move to the next and
  previous link; `zj` and `zk` move over folds; `gf` follows the link under the cursor. These are always on.

## Custom mappings

Two ways to add your own mappings. Both run once per Obsidian session, when the first editor opens.

- **Vimrc.** The file `.obsidian.vimrc` in the vault root is read as Vim commands: `map`, `noremap`, `unmap`,
  `set clipboard=unnamed|unnamedplus` and `set tabstop=N`. The file name is set in the settings. A bad line is
  reported with its number and the lines after it still load.
- **JavaScript config.** The file `.obsidian/vim-extended/init.js` in the vault. It runs after the vimrc, so a
  mapping defined in both is the JavaScript one. Full guide: [docs/init-js-guide.md](docs/init-js-guide.md).

Both files run with full access to Obsidian. Only use code you wrote or have read.

## Settings

- Feature switches: find highlight, page-wide search, visual surround, relative line numbers, yank highlight, Vim
  mode in the status bar, key chord in the status bar.
- Status bar texts for normal, insert, visual and replace mode.
- Vimrc file name (default `.obsidian.vimrc`).

## Troubleshooting

- **A key does nothing.** Check that Obsidian's Vim key bindings are on, and that `obsidian-vimrc-support` is off.
- **A notice says the vimrc or `init.js` failed.** The notice names the line and the problem. Fix that line and
  restart Obsidian. Mappings before the error still work.
- **Mappings from the vimrc run twice.** Turn off `obsidian-vimrc-support`.
- **Nothing works after an Obsidian update.** See the requirement about internal objects. Report the version of
  Obsidian and the message in the developer console (`Ctrl+Shift+I` on Windows and Linux, `Cmd+Option+I` on macOS).

## Design notes

Design records for each feature are in [docs/](docs/). They explain why the code is written the way it is.

## License

MIT. See [LICENSE](LICENSE).

Developers: see [CONTRIBUTING.md](CONTRIBUTING.md).
