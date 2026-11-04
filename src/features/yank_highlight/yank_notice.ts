/** Obsidian's Vim engine reports yanks of more than two lines in a notice at the bottom of the editor. */
const YANK_NOTICE = /^\d+ lines? yanked/;

/**
 * Hides the "N lines yanked" notice wherever Obsidian shows it. It watches the DOM rather than the yank
 * event, because the notice is not always created in the same tick as the yank. The dialog is hidden,
 * not removed: Obsidian closes it on its own timer, and removing it early would break that.
 */
export class YankNotice {
  private observer: MutationObserver | null = null;

  start(): void {
    this.stop();
    this.observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of Array.from(record.addedNodes)) {
          if (node instanceof HTMLElement) this.hideIn(node);
        }
      }
    });
    this.observer.observe(document.body, { childList: true, subtree: true });
  }

  stop(): void {
    this.observer?.disconnect();
    this.observer = null;
  }

  /** Hides every yank notice inside `root` (the node itself included). */
  hideIn(root: HTMLElement): void {
    const messages = root.matches(".cm-vim-message") ? [root] : Array.from(root.querySelectorAll(".cm-vim-message"));
    for (const message of messages) {
      if (!YANK_NOTICE.test(message.textContent ?? "")) continue;
      const dialog = message.closest(".CodeMirror-dialog") as HTMLElement | null;
      if (dialog) dialog.style.display = "none";
    }
  }
}
