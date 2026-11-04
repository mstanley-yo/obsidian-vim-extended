import { Plugin } from "obsidian";
import type { Extension } from "@codemirror/state";
import type { Feature, FeatureId } from "./core/feature";
import { VimBridge } from "./core/vim_bridge";
import { FindHighlightFeature } from "./features/find_highlight/find_highlight_feature";
import { PageCharSearchFeature } from "./features/page_char_search/page_char_search_feature";
import { FenceSelectionFeature } from "./features/fence_selection/fence_selection_feature";
import { RelativeLineNumbersFeature } from "./features/relative_line_numbers/relative_line_numbers_feature";
import { YankHighlightFeature } from "./features/yank_highlight/yank_highlight_feature";
import { VimExtendedSettingTab } from "./settings/vim_extended_setting_tab";
import { mergeSettings, type VimExtendedSettings } from "./settings/vim_extended_settings";

export default class VimExtendedPlugin extends Plugin {
  private featureSettings!: VimExtendedSettings;
  private bridge!: VimBridge;
  private readonly features: Feature[] = [
    new FindHighlightFeature(),
    new PageCharSearchFeature(),
    new FenceSelectionFeature(),
    new RelativeLineNumbersFeature(),
    new YankHighlightFeature(),
  ];
  // Mutated in place and re-applied with workspace.updateOptions(); Obsidian keeps this reference.
  private readonly editorExtensions: Extension[] = [];

  override async onload(): Promise<void> {
    this.featureSettings = mergeSettings(await this.loadData());
    this.bridge = new VimBridge(this.app, this);
    this.registerEditorExtension(this.editorExtensions);
    this.rebuildExtensions();
    this.bridge.start();
    for (const feature of this.features) {
      if (this.featureSettings[feature.id]) feature.enable(this.bridge);
    }
    this.addSettingTab(
      new VimExtendedSettingTab(this.app, this, this.featureSettings, (id, enabled) => this.setFeatureEnabled(id, enabled)),
    );
  }

  override onunload(): void {
    for (const feature of this.features) feature.disable();
    this.bridge.stop();
  }

  private async setFeatureEnabled(id: FeatureId, enabled: boolean): Promise<void> {
    const feature = this.features.find((f) => f.id === id);
    if (!feature) return;
    if (enabled) feature.enable(this.bridge);
    else feature.disable();
    this.rebuildExtensions();
    await this.saveData(this.featureSettings);
  }

  private rebuildExtensions(): void {
    this.editorExtensions.length = 0;
    for (const feature of this.features) {
      if (this.featureSettings[feature.id]) this.editorExtensions.push(...feature.extensions());
    }
    this.app.workspace.updateOptions();
  }
}
