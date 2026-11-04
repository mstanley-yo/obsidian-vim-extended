import type { Extension } from "@codemirror/state";
import type { Unsubscribe } from "../../core/emitter";
import type { Feature, FeatureId } from "../../core/feature";
import type { VimBridge } from "../../core/vim_bridge";
import { FenceSelectionPlanner } from "./fence_selection_planner";

/** Visual g`: a ``` fence around a multi-line selection, an inline wrap around a single line. */
export class FenceSelectionFeature implements Feature {
  readonly id: FeatureId = "fenceSelection";
  private readonly planner = new FenceSelectionPlanner();
  private unsubscribe: Unsubscribe | null = null;

  extensions(): Extension[] {
    return [];
  }

  enable(bridge: VimBridge): void {
    this.disable();
    this.unsubscribe = bridge.registerVisualAction("g`", ({ view, ranges, linewise }) => {
      if (!view.dom.isConnected) return;
      const edit = this.planner.plan(view.state.doc, ranges, linewise);
      view.dispatch({ changes: edit.changes, selection: { anchor: edit.caret } });
    });
  }

  disable(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }
}
