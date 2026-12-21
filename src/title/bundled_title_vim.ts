import type { Extension } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { getCM, vim } from "@replit/codemirror-vim";
import type { TitleVim, TitleVimMode } from "./title_vim";

/**
 * The bundled copy of @replit/codemirror-vim, separate from the Vim that Obsidian ships. Its registers and
 * mappings are its own, so the title does not share state with the note editors.
 */
export class BundledTitleVim implements TitleVim {
  extension(): Extension {
    return vim();
  }

  mode(view: EditorView): TitleVimMode {
    const state = getCM(view)?.state.vim;
    if (!state) return "unknown";
    if (state.insertMode) return "insert";
    if (state.visualMode) return "visual";
    return "normal";
  }
}
