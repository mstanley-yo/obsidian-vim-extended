/** Obsidian's Vim engine reports yanks of more than two lines in a notice at the bottom of the editor. */
const YANK_NOTICE = /^\d+ lines? yanked/;

export class YankNotice {
  /**
   * Hides the "N lines yanked" notice. The dialog is hidden, not removed: Obsidian closes it on its own
   * timer, and removing it early would break that.
   */
  hide(root: ParentNode = document): void {
    const messages = Array.from(root.querySelectorAll(".CodeMirror-dialog .cm-vim-message"));
    for (const message of messages) {
      if (!YANK_NOTICE.test(message.textContent ?? "")) continue;
      const dialog = message.closest(".CodeMirror-dialog") as HTMLElement | null;
      if (dialog) dialog.style.display = "none";
    }
  }
}
