# Writing init.js

`init.js` is a JavaScript file that sets up your Vim mappings and options in Obsidian. Use it when a vimrc is
awkward: loops over many keys, shared helper files, or mappings that call Obsidian commands.

## Where it goes

```
<vault>/.obsidian/vim-extended/init.js
<vault>/.obsidian/vim-extended/keys.js      (optional, loaded with require("keys"))
```

The folder is fixed. Create it if it does not exist.

## When it runs

- Once per Obsidian session, when the first editor opens.
- After your vimrc (`.obsidian.vimrc`). If both map the same key, the `init.js` mapping wins.
- Edits take effect after you restart Obsidian.
- If the file does not exist, nothing happens.

## Your first file

```js
// init.js
vim.opt.clipboard = "unnamedplus";        // yank and paste with the system clipboard
vim.opt.tabstop = 4;

vim.keymap.set("n", "go", "o<Esc>k");     // open a line below and stay on this line
vim.keymap.set("n", "<C-b>", () => vim.obsidian.command("editor:toggle-bold"));
```

Restart Obsidian. If `go` opens a line below and the cursor stays put, the file loaded.

## The `vim` object

| Call | What it does |
|---|---|
| `vim.opt.NAME = value` | Same as `:set NAME=value`. `true` runs `set NAME`, `false` runs `set noNAME`. |
| `vim.keymap.set(mode, lhs, rhs)` | Maps `lhs` in `mode`. Non-recursive: keys in `rhs` are not remapped. |
| `vim.cmd("line")` | Runs one Ex command line, as a vimrc line would. |
| `vim.obsidian.command("id")` | Runs an Obsidian command by its id, such as `editor:toggle-bold`. Returns `true` if the command ran. |

**Modes** for `keymap.set`: `"n"` (normal), `"i"` (insert), `"v"` (visual), or an array such as `["n", "v"]`.
Any other mode name is an error.

**`rhs`** is one of:

- A string in Vim key notation, such as `"o<Esc>k"` or `"ciw\"<C-r>\"\"<Esc>"`. It runs as if typed.
- A function, such as `() => vim.obsidian.command("editor:toggle-bold")`. It runs each time the key is pressed.
  If the function throws, Obsidian shows a notice with the message. The mapping stays in place.

**`vim.opt`** can only be set. Reading `vim.opt.tabstop` returns `undefined`.

## Splitting code across files

`require("name")` loads `name.js` from the same folder. `require("a/b")` loads `a/b.js`.

- Names may use letters, digits, `_` and `-`, with `/` between folders. Dots and `..` are not allowed.
- The name must be a string literal. `require(variable)` is an error, because the plugin finds the files to read
  before it runs `init.js`.
- Each file runs once, and `module.exports` is what `require` returns.

`keys.js`:

```js
// keys.js
module.exports = {
  surroundKeys: { '"': ['"', '"'], "(": ["(", ")"] },
};
```

`init.js`:

```js
// init.js
const { surroundKeys } = require("keys");

for (const [key, [open, close]] of Object.entries(surroundKeys)) {
  vim.keymap.set("n", `g${key}iw`, `ciw${open}<C-r>"${close}<Esc>`);
}
```

## Errors

If `init.js` throws, or a `vim.cmd` line fails, Obsidian shows a notice:

```
init.js failed
.obsidian/vim-extended/init.js:3: unknown mode "x" (use "n", "i" or "v")
```

The line number is the line in the file where the error was thrown. The same message is written to the developer
console. Mappings and options set before the error stay in place; the lines after it do not run. Fix the file and
restart Obsidian.

A missing module shows the same notice with `module "name" not found`.

## Not supported

- TypeScript (`.ts`) files. Only `.js`.
- Reading option values (`vim.opt` reads return `undefined`).
- Reloading without a restart.
- Loading files from outside `.obsidian/vim-extended/`.

## Trust

`init.js` is JavaScript with full access to Obsidian, your notes and the plugin. Only run code you wrote or have read
in full. Do not paste a config from someone else without reading every line.
