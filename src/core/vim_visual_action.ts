import type { EditorView } from "@codemirror/view";
import type { Unsubscribe } from "./emitter";
import type { VisualActionHandler } from "./visual_action";
import type { VimAdapter, VimApi } from "./vim_types";

/**
 * Maps a visual-mode key to an action in the engine. The action leaves visual mode first, then hands the
 * selection to the handler, so the handler's edit does not fight the engine's selection.
 */
export class VimVisualAction {
  private readonly handlers = new Map<string, VisualActionHandler>();
  private readonly installed = new Set<string>();

  constructor(private readonly viewOf: (cm: VimAdapter) => EditorView | null) {}

  /** Returns null when the engine lacks the API. Unsubscribing makes the key do nothing. */
  register(vim: VimApi, keys: string, handler: VisualActionHandler): Unsubscribe | null {
    if (!vim.defineAction || !vim.mapCommand || !vim.exitVisualMode) return null;
    if (!this.installed.has(keys)) {
      const name = `vimExtendedVisual ${keys}`;
      vim.defineAction(name, (cm, _args, engine) => this.run(cm, keys, vim, engine?.visualLine === true));
      vim.mapCommand(keys, "action", name, {}, { context: "visual" });
      this.installed.add(keys);
    }
    this.handlers.set(keys, handler);
    return () => {
      this.handlers.delete(keys);
    };
  }

  private run(cm: VimAdapter, keys: string, vim: VimApi, linewise: boolean): void {
    const handler = this.handlers.get(keys);
    const view = this.viewOf(cm);
    if (!handler || !view) return;
    // Capture the ranges before the exit collapses the selection.
    const ranges = view.state.selection.ranges.map((range) => ({ from: range.from, to: range.to }));
    vim.exitVisualMode!(cm);
    handler({ view, ranges, linewise });
  }
}
