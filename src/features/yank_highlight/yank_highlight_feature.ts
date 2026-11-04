import type { Extension } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { Feature } from "../../core/feature";
import type { Unsubscribe } from "../../core/emitter";
import type { VimBridge } from "../../core/vim_bridge";
import { setYankRange, yankHighlightExtension } from "./yank_highlight_extension";
import { YankNotice } from "./yank_notice";
import { YankRangeLocator } from "./yank_range_locator";

const FLASH_MS = 500;

export class YankHighlightFeature implements Feature {
  readonly id = "yankHighlight" as const;
  private readonly locator = new YankRangeLocator();
  private readonly notice = new YankNotice();
  private unsubscribe: Unsubscribe | null = null;
  private timer: number | null = null;
  private lastView: EditorView | null = null;

  extensions(): Extension[] {
    return [yankHighlightExtension()];
  }

  enable(bridge: VimBridge): void {
    this.disable();
    this.notice.start();
    this.unsubscribe = bridge.onYank(({ view, text, headBeforeCommand }) => {
      const range = this.locator.locate(view.state.doc.toString(), text, headBeforeCommand);
      if (!range) return;
      this.clear();
      view.dispatch({ effects: setYankRange.of(range) });
      this.lastView = view;
      this.timer = window.setTimeout(() => this.clear(), FLASH_MS);
    });
  }

  disable(): void {
    this.notice.stop();
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.clear();
  }

  private clear(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
    const view = this.lastView;
    this.lastView = null;
    try {
      view?.dispatch({ effects: setYankRange.of(null) });
    } catch {
      // The editor was destroyed while the flash was showing.
    }
  }
}
