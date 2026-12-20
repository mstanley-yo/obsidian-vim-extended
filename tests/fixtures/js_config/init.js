// The surround loop from the vimrc, as one loop. Same keys and results as nnoremap g"iw ciw"<C-r>""<Esc>.
const pairs = { '"': ['"', '"'], "(": ["(", ")"] };
for (const [key, [open, close]] of Object.entries(pairs)) {
  vim.keymap.set("n", `g${key}iw`, `ciw${open}<C-r>"${close}<Esc>`);
}
