import type { Extension } from "@codemirror/state";
import type { Feature } from "../../core/feature";
import type { Unsubscribe } from "../../core/emitter";
import type { VimBridge } from "../../core/vim_bridge";
import { findHighlightExtension, setPendingFind } from "./find_highlight_extension";

export class FindHighlightFeature implements Feature {
  readonly id = "findHighlight" as const;
  private unsubscribe: Unsubscribe | null = null;

  extensions(): Extension[] {
    return [findHighlightExtension()];
  }

  enable(bridge: VimBridge): void {
    this.disable();
    this.unsubscribe = bridge.onPendingCharMotion(({ view, motion, cursor }) => {
      view.dispatch({ effects: setPendingFind.of(motion ? { motion, cursor } : null) });
    });
  }

  disable(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }
}
