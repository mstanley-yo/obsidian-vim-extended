import type { Extension } from "@codemirror/state";
import type { Feature, FeatureId } from "../../core/feature";
import type { Unsubscribe } from "../../core/emitter";
import type { VimBridge } from "../../core/vim_bridge";
import { PageCharSearch } from "./page_char_search";

export class PageCharSearchFeature implements Feature {
  readonly id: FeatureId = "pageCharSearch";
  private readonly search = new PageCharSearch();
  private unsubscribe: Unsubscribe | null = null;

  extensions(): Extension[] {
    return [];
  }

  enable(bridge: VimBridge): void {
    this.disable();
    this.unsubscribe = bridge.registerCharSearch((request) => this.search.resolve(request));
  }

  disable(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }
}
