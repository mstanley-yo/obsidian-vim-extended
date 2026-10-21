import { PluginSettingTab, Setting, type App, type Plugin } from "obsidian";
import type { FeatureId } from "../core/feature";
import type { VimExtendedSettings } from "./vim_extended_settings";

const LABELS: Record<FeatureId, { name: string; desc: string }> = {
  findHighlight: {
    name: "Find highlight",
    desc: "After f, F, t or T, mark in pink the characters the motion can jump to.",
  },
  relativeLineNumbers: {
    name: "Relative line numbers",
    desc: "Replace the line number gutter with Vim-style relative numbers.",
  },
  yankHighlight: {
    name: "Yank highlight",
    desc: "Flash the yanked text.",
  },
};

export class VimExtendedSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    plugin: Plugin,
    private readonly settings: VimExtendedSettings,
    private readonly onChange: (id: FeatureId, enabled: boolean) => Promise<void>,
  ) {
    super(app, plugin);
  }

  override display(): void {
    this.containerEl.empty();
    for (const id of Object.keys(LABELS) as FeatureId[]) {
      const { name, desc } = LABELS[id];
      new Setting(this.containerEl)
        .setName(name)
        .setDesc(desc)
        .addToggle((toggle) =>
          toggle.setValue(this.settings[id]).onChange(async (value) => {
            this.settings[id] = value;
            await this.onChange(id, value);
          }),
        );
    }
  }
}
