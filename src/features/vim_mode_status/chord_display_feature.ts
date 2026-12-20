import type { Extension } from "@codemirror/state";
import type { Plugin } from "obsidian";
import type { Feature } from "../../core/feature";
import type { Unsubscribe } from "../../core/emitter";
import type { VimBridge } from "../../core/vim_bridge";
import type { VimEngine } from "../../core/vim_engine";
import { ChordBuffer } from "./chord_buffer";

/** Shows the keys of a half-typed command (" g o-") in the status bar, left of the mode text. */
export class ChordDisplayFeature implements Feature {
  readonly id = "chordDisplay" as const;
  private item: HTMLElement | null = null;
  private unsubscribes: Unsubscribe[] = [];

  constructor(
    private readonly plugin: Plugin,
    private readonly engine: VimEngine,
  ) {}

  extensions(): Extension[] {
    return [];
  }

  enable(bridge: VimBridge): void {
    this.disable();
    this.item = this.plugin.addStatusBarItem();
    // Keep the chord text to the left of the mode text, which is added first at the right of the bar.
    this.item.style.marginRight = "auto";
    const chord = new ChordBuffer((text) => this.engine.isMappedKey(text));
    this.unsubscribes = [
      bridge.onKeypress(({ key }) => {
        chord.press(key);
        this.item?.setText(chord.text());
      }),
      bridge.onCommandDone(() => {
        chord.clear();
        this.item?.setText("");
      }),
    ];
  }

  disable(): void {
    for (const off of this.unsubscribes) off();
    this.unsubscribes = [];
    this.item?.remove();
    this.item = null;
  }
}
