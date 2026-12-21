import type { App, MarkdownView } from "obsidian";

/** Obsidian's class name for the inline title above a note's editor. Internal: checked at runtime, see the design doc. */
const INLINE_TITLE_CLASS = ".inline-title";

/**
 * Finds the inline title of a note and says whether Obsidian shows it. Both rely on internal names. A missing
 * element returns null; nothing here throws into Obsidian.
 */
export class InlineTitleLocator {
  constructor(private readonly app: App) {}

  /** The inline title element inside the note view, or null when there is none. */
  find(view: MarkdownView): HTMLElement | null {
    return view.containerEl.querySelector<HTMLElement>(INLINE_TITLE_CLASS);
  }

  /** False only when Obsidian's "Show inline title" setting is off. An unknown key counts as shown (Obsidian's default). */
  isShown(): boolean {
    const vault = this.app.vault as unknown as { getConfig?: (key: string) => unknown };
    return vault.getConfig?.("showInlineTitle") !== false;
  }
}
