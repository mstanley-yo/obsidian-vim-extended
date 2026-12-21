import { MarkdownView, Notice, Plugin, type TFile } from "obsidian";
import type { Extension } from "@codemirror/state";
import type { Feature, FeatureId } from "./core/feature";
import { VimBridge } from "./core/vim_bridge";
import { VimEngine } from "./core/vim_engine";
import { VimrcLoader, type VimrcError } from "./core/vimrc_loader";
import { ClipboardSync } from "./core/clipboard_sync";
import { TabStopOption } from "./core/tab_stop_option";
import { FindHighlightFeature } from "./features/find_highlight/find_highlight_feature";
import { PageCharSearchFeature } from "./features/page_char_search/page_char_search_feature";
import { VisualSurroundFeature } from "./features/visual_surround/visual_surround_feature";
import { RelativeLineNumbersFeature } from "./features/relative_line_numbers/relative_line_numbers_feature";
import { YankHighlightFeature } from "./features/yank_highlight/yank_highlight_feature";
import { VimModeDisplayFeature } from "./features/vim_mode_status/vim_mode_display_feature";
import { ChordDisplayFeature } from "./features/vim_mode_status/chord_display_feature";
import { ObsidianMotions } from "./features/obsidian_motions/obsidian_motions";
import { NoteTitleFeature } from "./title/note_title_feature";
import { InlineTitleLocator } from "./title/inline_title_locator";
import { NoteRename } from "./title/note_rename";
import { TitleSession } from "./title/title_session";
import { BundledTitleVim } from "./title/bundled_title_vim";
import { JsConfigLoader } from "./js_config/js_config_loader";
import { VimJsApi } from "./js_config/vim_js_api";
import { ObsidianCommandHost } from "./js_config/js_config_types";
import { JsConfigError } from "./js_config/js_config_error";
import { VimExtendedSettingTab } from "./settings/vim_extended_setting_tab";
import { mergeSettings, type VimExtendedSettings } from "./settings/vim_extended_settings";

export default class VimExtendedPlugin extends Plugin {
  private vimSettings!: VimExtendedSettings;
  private bridge!: VimBridge;
  private engine!: VimEngine;
  private clipboard!: ClipboardSync;
  private tabStop!: TabStopOption;
  private vimrc!: VimrcLoader;
  private jsConfig!: JsConfigLoader;
  private noteTitle!: NoteTitleFeature;
  private features: Feature[] = [];
  private vimInstalled = false;
  // Mutated in place and re-applied with workspace.updateOptions(); Obsidian keeps this reference.
  private readonly editorExtensions: Extension[] = [];

  override async onload(): Promise<void> {
    this.vimSettings = mergeSettings(await this.loadData());
    this.engine = new VimEngine(() => window.CodeMirrorAdapter?.Vim);
    this.bridge = new VimBridge(this.app, this);
    this.clipboard = new ClipboardSync(this.engine, this.bridge);
    this.tabStop = new TabStopOption(this.engine);
    this.vimrc = new VimrcLoader({
      engine: this.engine,
      read: (path) => this.app.vault.adapter.read(path),
      fileName: () => this.vimSettings.vimrcFileName,
      getAdapter: () => this.bridge.activeAdapter(),
      onErrors: (errors) => this.reportVimrcErrors(errors),
    });
    const adapter = this.app.vault.adapter;
    this.jsConfig = new JsConfigLoader({
      read: async (path) => ((await adapter.exists(path)) ? adapter.read(path) : null),
      getAdapter: () => this.bridge.activeAdapter(),
      vim: () =>
        new VimJsApi({
          engine: this.engine,
          activeAdapter: () => this.bridge.activeAdapter(),
          commands: (this.app as unknown as { commands: ObsidianCommandHost }).commands,
          onMapError: (message) => new Notice(`vim-extended: mapped function failed: ${message}`, 15000),
        }).build(),
      onErrors: (errors) => this.reportJsConfigErrors(errors),
    });
    const rename = new NoteRename({ vault: this.app.vault, fileManager: this.app.fileManager });
    this.noteTitle = new NoteTitleFeature({
      activeNote: () => this.activeNote(),
      locator: new InlineTitleLocator(this.app),
      vim: new BundledTitleVim(),
      rename: (file, title) => rename.rename(file, title),
      notify: (message) => new Notice(message, 8000),
      createSession: (options) => new TitleSession(options),
    });
    this.features = [
      this.noteTitle,
      new FindHighlightFeature(),
      new PageCharSearchFeature(),
      new VisualSurroundFeature(),
      new RelativeLineNumbersFeature(),
      new YankHighlightFeature(),
      new VimModeDisplayFeature(this, () => this.vimSettings.vimStatusPromptMap),
      new ChordDisplayFeature(this, this.engine),
    ];

    this.registerEditorExtension(this.editorExtensions);
    this.rebuildExtensions();
    this.bridge.start();
    for (const feature of this.features) {
      if (this.vimSettings[feature.id]) feature.enable(this.bridge);
    }
    this.addSettingTab(
      new VimExtendedSettingTab(
        this.app,
        this,
        this.vimSettings,
        (id, enabled) => this.setFeatureEnabled(id, enabled),
        () => this.saveData(this.vimSettings),
      ),
    );

    // Vim mode may not be ready at layout time, so retry on every leaf change until it is.
    this.app.workspace.onLayoutReady(() => this.startVim());
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.startVim()));
  }

  override onunload(): void {
    for (const feature of this.features) feature.disable();
    this.clipboard.stop();
    this.bridge.stop();
  }

  /** Installs the Vim commands once the engine exists, then loads the vimrc (retried until an editor is open). */
  private startVim(): void {
    if (!this.vimInstalled && this.engine.available()) {
      this.vimInstalled = true;
      this.vimrc.install();
      this.clipboard.install();
      this.tabStop.install();
      new ObsidianMotions(this.engine, this.app).install();
      this.noteTitle.install(this.engine);
    }
    if (this.vimInstalled) void this.loadConfigs();
  }

  /** The note in the active pane, for `gt`. Null when the active pane is not a Markdown note. */
  private activeNote(): { file: TFile; view: MarkdownView } | null {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    return view?.file ? { file: view.file, view } : null;
  }

  /** The vimrc first, then init.js, so a mapping defined in both is the JS one. */
  private async loadConfigs(): Promise<void> {
    if (await this.vimrc.load()) await this.jsConfig.load();
  }

  private reportJsConfigErrors(errors: JsConfigError[]): void {
    const lines = errors.map((e) => `${e.file}:${e.line ?? "?"}: ${e.message}`);
    for (const line of lines) console.error(`[vim-extended] ${line}`);
    new Notice(`init.js failed\n${lines.join("\n")}`, 15000);
  }

  private reportVimrcErrors(errors: VimrcError[]): void {
    const lines = errors.map((e) => `line ${e.line}: ${e.message}`);
    for (const line of lines) console.error(`[vim-extended] ${this.vimSettings.vimrcFileName} ${line}`);
    new Notice(`${this.vimSettings.vimrcFileName}: ${errors.length} line(s) failed\n${lines.join("\n")}`, 15000);
  }

  private async setFeatureEnabled(id: FeatureId, enabled: boolean): Promise<void> {
    const feature = this.features.find((f) => f.id === id);
    if (!feature) return;
    if (enabled) feature.enable(this.bridge);
    else feature.disable();
    this.rebuildExtensions();
    await this.saveData(this.vimSettings);
  }

  private rebuildExtensions(): void {
    this.editorExtensions.length = 0;
    for (const feature of this.features) {
      if (this.vimSettings[feature.id]) this.editorExtensions.push(...feature.extensions());
    }
    this.app.workspace.updateOptions();
  }
}
