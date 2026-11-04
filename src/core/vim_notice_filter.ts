import type { Unsubscribe } from "./emitter";
import type { VimAdapter } from "./vim_types";

type OpenNotification = NonNullable<VimAdapter["openNotification"]>;

/** How a matching notice is shown: not at all, or as normal text instead of Vim's red. */
export type NoticeLook = "hidden" | "plain";

const PLAIN_COLOR = "var(--text-normal)";

interface Rule {
  pattern: RegExp;
  look: NoticeLook;
}

/**
 * Changes Vim notices whose text matches a registered pattern. Obsidian's Vim engine shows every notice
 * through the adapter's openNotification, so wrapping that call changes the notice before it is drawn.
 */
export class VimNoticeFilter {
  private readonly rules = new Set<Rule>();

  add(pattern: RegExp, look: NoticeLook): Unsubscribe {
    const rule: Rule = { pattern, look };
    this.rules.add(rule);
    return () => {
      this.rules.delete(rule);
    };
  }

  /** Wraps the adapter's openNotification. Returns a function that restores the original. */
  wrap(adapter: VimAdapter): () => void {
    const original: OpenNotification | undefined = adapter.openNotification;
    adapter.openNotification = (template, options) => {
      const look = this.lookFor(template);
      if (look === "hidden") return () => {};
      if (look === "plain" && typeof template !== "string") template.style.color = PLAIN_COLOR;
      return original ? original.call(adapter, template, options) : () => {};
    };
    return () => {
      adapter.openNotification = original;
    };
  }

  private lookFor(template: HTMLElement | string): NoticeLook | null {
    const text = typeof template === "string" ? template : (template.textContent ?? "");
    for (const rule of this.rules) {
      if (rule.pattern.test(text)) return rule.look;
    }
    return null;
  }
}
