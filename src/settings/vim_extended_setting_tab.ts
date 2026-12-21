import { PluginSettingTab, Setting, type App, type Plugin } from "obsidian";
import type { FeatureId } from "../core/feature";
import { DEFAULT_VIMRC_FILE, type VimExtendedSettings, type VimStatusTexts } from "./vim_extended_settings";

const LABELS: Record<FeatureId, { name: string; desc: string }> = {
  findHighlight: {
    name: "Find highlight",
    desc: "After f, F, t or T, mark in pink every matching character on screen.",
  },
  pageCharSearch: {
    name: "Page-wide f, F, t, T, ; and ,",
    desc: "Search the characters on screen, not only the cursor line. Off restores Vim's line-bound search.",
  },
  visualSurround: {
    name: "Visual surround (g` g\" g' g( g{ g< g[)",
    desc: "Wrap the selection in a delimiter pair. Multi-line and linewise selections follow each key's rule (g` fences them).",
  },
  relativeLineNumbers: {
    name: "Relative line numbers",
    desc: "Replace the line number gutter with Vim-style relative numbers.",
  },
  yankHighlight: {
    name: "Yank highlight",
    desc: "Flash the yanked text.",
  },
  vimModeDisplay: {
    name: "Vim mode in status bar",
    desc: "Show the current Vim mode of the active editor. Texts are set below.",
  },
  chordDisplay: {
    name: "Key chord in status bar",
    desc: "Show the keys of a half-typed command, such as g o-.",
  },
  noteTitle: {
    name: "Go to note title (gt)",
    desc: "gt in a note opens its title for Vim editing. Leaving the title renames the note. Needs Show inline title on.",
  },
};

const MODE_LABELS: Record<keyof VimStatusTexts, string> = {
  normal: "Normal mode text",
  insert: "Insert mode text",
  visual: "Visual mode text",
  replace: "Replace mode text",
};

export class VimExtendedSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    plugin: Plugin,
    private readonly settings: VimExtendedSettings,
    private readonly onToggle: (id: FeatureId, enabled: boolean) => Promise<void>,
    private readonly save: () => Promise<void>,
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
            await this.onToggle(id, value);
          }),
        );
    }

    new Setting(this.containerEl)
      .setName("Vimrc file name")
      .setDesc("Relative to the vault root. Read once per session: restart Obsidian after changing the file.")
      .addText((text) =>
        text
          .setPlaceholder(DEFAULT_VIMRC_FILE)
          .setValue(this.settings.vimrcFileName)
          .onChange(async (value) => {
            this.settings.vimrcFileName = value.trim() || DEFAULT_VIMRC_FILE;
            await this.save();
          }),
      );

    for (const mode of Object.keys(MODE_LABELS) as Array<keyof VimStatusTexts>) {
      new Setting(this.containerEl)
        .setName(MODE_LABELS[mode])
        .addText((text) =>
          text.setValue(this.settings.vimStatusPromptMap[mode]).onChange(async (value) => {
            this.settings.vimStatusPromptMap[mode] = value;
            await this.save();
          }),
        );
    }
  }
}
