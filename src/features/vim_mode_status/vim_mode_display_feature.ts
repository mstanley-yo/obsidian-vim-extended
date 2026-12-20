import type { Extension } from "@codemirror/state";
import type { Plugin } from "obsidian";
import type { Feature } from "../../core/feature";
import type { Unsubscribe } from "../../core/emitter";
import type { VimBridge } from "../../core/vim_bridge";
import type { VimStatusTexts } from "../../settings/vim_extended_settings";

const MODES = ["normal", "insert", "visual", "replace"] as const;
type Mode = (typeof MODES)[number];

function isMode(name: string): name is Mode {
  return (MODES as readonly string[]).includes(name);
}

/** Shows the Vim mode of the active editor in the status bar, using the texts from the settings. */
export class VimModeDisplayFeature implements Feature {
  readonly id = "vimModeDisplay" as const;
  private item: HTMLElement | null = null;
  private unsubscribe: Unsubscribe | null = null;

  constructor(
    private readonly plugin: Plugin,
    private readonly texts: () => VimStatusTexts,
  ) {}

  extensions(): Extension[] {
    return [];
  }

  enable(bridge: VimBridge): void {
    this.disable();
    this.item = this.plugin.addStatusBarItem();
    this.show("normal");
    this.unsubscribe = bridge.onModeChange(({ mode }) => this.show(mode));
  }

  disable(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.item?.remove();
    this.item = null;
  }

  private show(mode: string): void {
    if (!this.item || !isMode(mode)) return;
    this.item.setText(this.texts()[mode]);
    this.item.dataset.vimMode = mode;
  }
}
