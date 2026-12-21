// @vitest-environment jsdom
import type { App, MarkdownView } from "obsidian";
import { describe, expect, it } from "vitest";
import { InlineTitleLocator } from "../src/title/inline_title_locator";

function view(html: string): MarkdownView {
  const containerEl = document.createElement("div");
  containerEl.innerHTML = html;
  return { containerEl } as unknown as MarkdownView;
}

function app(getConfig?: (key: string) => unknown): App {
  return { vault: getConfig ? { getConfig } : {} } as unknown as App;
}

describe("InlineTitleLocator", () => {
  it("finds the inline title inside the note view", () => {
    const el = new InlineTitleLocator(app()).find(view('<div class="other"></div><div class="inline-title">x</div>'));
    expect(el?.textContent).toBe("x");
  });

  it("returns null when there is no inline title", () => {
    expect(new InlineTitleLocator(app()).find(view("<div></div>"))).toBeNull();
  });

  it("reports hidden only when Obsidian's setting is false", () => {
    expect(new InlineTitleLocator(app((key) => (key === "showInlineTitle" ? false : undefined))).isShown()).toBe(false);
    expect(new InlineTitleLocator(app((key) => (key === "showInlineTitle" ? true : undefined))).isShown()).toBe(true);
    expect(new InlineTitleLocator(app(() => undefined)).isShown()).toBe(true);
    expect(new InlineTitleLocator(app()).isShown()).toBe(true);
  });
});
