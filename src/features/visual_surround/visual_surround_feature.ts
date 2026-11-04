import type { Extension } from "@codemirror/state";
import type { Unsubscribe } from "../../core/emitter";
import type { Feature, FeatureId } from "../../core/feature";
import type { VimBridge } from "../../core/vim_bridge";
import { SURROUNDS } from "./surround_table";
import { SurroundPlanner } from "./surround_planner";

/** Visual surround keys: each wraps the selection in its delimiter pair, with the multi-line rules of its entry. */
export class VisualSurroundFeature implements Feature {
  readonly id: FeatureId = "visualSurround";
  private readonly planner = new SurroundPlanner();
  private unsubscribers: Unsubscribe[] = [];

  extensions(): Extension[] {
    return [];
  }

  enable(bridge: VimBridge): void {
    this.disable();
    this.unsubscribers = SURROUNDS.map((surround) =>
      bridge.registerVisualAction(surround.key, ({ view, ranges, linewise }) => {
        if (!view.dom.isConnected) return;
        const edit = this.planner.plan(view.state.doc, ranges, linewise, surround);
        view.dispatch({ changes: edit.changes, selection: { anchor: edit.caret } });
      }),
    );
  }

  disable(): void {
    for (const unsubscribe of this.unsubscribers) unsubscribe();
    this.unsubscribers = [];
  }
}
