import type { Unsubscribe } from "./emitter";
import type { VimAdapter } from "./vim_types";

type OpenNotification = NonNullable<VimAdapter["openNotification"]>;

/**
 * Drops Vim notices whose text matches a registered pattern. Obsidian's Vim engine shows every notice
 * through the adapter's openNotification, so wrapping that call stops the notice before it is drawn.
 */
export class VimNoticeFilter {
  private readonly patterns = new Set<RegExp>();

  add(pattern: RegExp): Unsubscribe {
    this.patterns.add(pattern);
    return () => {
      this.patterns.delete(pattern);
    };
  }

  /** Wraps the adapter's openNotification. Returns a function that restores the original. */
  wrap(adapter: VimAdapter): () => void {
    const original: OpenNotification | undefined = adapter.openNotification;
    adapter.openNotification = (template, options) => {
      if (this.matches(template)) return () => {};
      return original ? original.call(adapter, template, options) : () => {};
    };
    return () => {
      adapter.openNotification = original;
    };
  }

  private matches(template: HTMLElement | string): boolean {
    const text = typeof template === "string" ? template : (template.textContent ?? "");
    for (const pattern of this.patterns) {
      if (pattern.test(text)) return true;
    }
    return false;
  }
}
